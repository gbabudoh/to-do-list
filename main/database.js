'use strict';

/**
 * Database layer (main process).
 *
 * Owns the SQLite schema, additive migrations and the query repository.
 * Every migration is additive-only: columns are added, never dropped or
 * rewritten destructively. A timestamped backup of the database file is
 * written next to it before any migration touches the schema.
 */

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const TASK_STATUSES = new Set(['todo', 'in-progress', 'review', 'done']);

const TABLE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS projects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL DEFAULT 'New Project',
    description TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'active',
    priority    TEXT NOT NULL DEFAULT 'medium',
    start_date  TEXT,
    due_date    TEXT,
    created_at  TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id         TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    done       INTEGER NOT NULL DEFAULT 0,
    status     TEXT NOT NULL DEFAULT 'todo',
    sort_order REAL NOT NULL DEFAULT 0,
    priority   TEXT NOT NULL DEFAULT 'medium',
    due_date   TEXT,
    created_at TEXT NOT NULL
  );
`;

// Indexes are created only after migration so they never reference columns a
// legacy tasks table has not gained yet.
const INDEX_SCHEMA = `
  CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
  CREATE INDEX IF NOT EXISTS idx_tasks_sort ON tasks(project_id, sort_order);
`;

/* -------------------------------------------------------------------------- */
/* Open + migrate                                                             */
/* -------------------------------------------------------------------------- */

function openDatabase(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  let db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(TABLE_SCHEMA);
  db = migrateTasksTable(db, dbPath);
  db.exec(INDEX_SCHEMA);
  seedIfEmpty(db);

  return db;
}

/**
 * Upgrades legacy `tasks` tables (pre-board schema: no `status` / `sort_order`
 * columns) in place. Existing rows keep every value they already had:
 *   - completed tasks (done = 1) map to status 'done'
 *   - open tasks map to status 'todo'
 *   - ordering falls back to insertion order (rowid)
 */
function migrateTasksTable(db, dbPath) {
  const columns = new Set(
    db.prepare('PRAGMA table_info(tasks)').all().map((c) => c.name)
  );

  if (columns.has('status') && columns.has('sort_order')) {
    return db; // current schema, nothing to do
  }

  // Flush WAL so the backup file is a complete snapshot, then back it up.
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    /* checkpoint is best-effort; copy WAL sidecar files below as well */
  }
  db.close();

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(path.dirname(dbPath), `egobas.backup-${stamp}.db`);
  fs.copyFileSync(dbPath, backupPath);
  for (const ext of ['-wal', '-shm']) {
    if (fs.existsSync(dbPath + ext)) fs.copyFileSync(dbPath + ext, backupPath + ext);
  }
  console.log(`[database] tasks table migrated; backup written to ${backupPath}`);

  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  if (!columns.has('status')) {
    db.exec("ALTER TABLE tasks ADD COLUMN status TEXT NOT NULL DEFAULT 'todo'");
  }
  if (!columns.has('sort_order')) {
    db.exec('ALTER TABLE tasks ADD COLUMN sort_order REAL NOT NULL DEFAULT 0');
  }

  db.exec("UPDATE tasks SET status = 'done' WHERE done = 1");
  db.exec('UPDATE tasks SET sort_order = CAST(rowid AS REAL) WHERE sort_order = 0');

  return db;
}

/* -------------------------------------------------------------------------- */
/* Seed (only ever runs on an empty database)                                 */
/* -------------------------------------------------------------------------- */

function seedIfEmpty(db) {
  const count = db.prepare('SELECT COUNT(*) AS count FROM projects').get().count;
  if (count > 0) return;

  const today = new Date().toISOString().slice(0, 10);
  const inTwoWeeks = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const inThreeDays = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const projId = 'proj-welcome';

  db.prepare(`
    INSERT INTO projects (id, name, description, status, priority, start_date, due_date, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(projId, '🚀 Welcome to Egobas',
    'Sample project to help you explore the board, list and timeline views.',
    'active', 'high', today, inTwoWeeks, now);

  const insertTask = db.prepare(`
    INSERT INTO tasks (id, project_id, title, done, status, sort_order, priority, due_date, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertTask.run('task-1', projId, 'Drag cards between board columns to change status', 0, 'todo', 1, 'high', today, now);
  insertTask.run('task-2', projId, 'Double-click a card to edit it', 0, 'in-progress', 2, 'medium', inThreeDays, now);
  insertTask.run('task-3', projId, 'Switch to Timeline view to see Gantt bars', 0, 'review', 3, 'low', inThreeDays, now);
  insertTask.run('task-4', projId, 'Click the ＋ button in the sidebar to create a project', 1, 'done', 4, 'low', today, now);
}

/* -------------------------------------------------------------------------- */
/* Repository                                                                 */
/* -------------------------------------------------------------------------- */

function mapTask(t) {
  return {
    id: t.id,
    projectId: t.project_id,
    title: t.title,
    done: t.done === 1 || t.status === 'done',
    status: TASK_STATUSES.has(t.status) ? t.status : (t.done === 1 ? 'done' : 'todo'),
    sortOrder: typeof t.sort_order === 'number' ? t.sort_order : 0,
    priority: t.priority,
    dueDate: t.due_date,
    createdAt: t.created_at,
  };
}

function mapProject(p, tasks) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    status: p.status,
    priority: p.priority,
    startDate: p.start_date,
    dueDate: p.due_date,
    createdAt: p.created_at,
    tasks,
  };
}

function createRepository(db) {
  const nextSortOrder = (projectId) =>
    (db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM tasks WHERE project_id = ?')
      .get(projectId).next);

  return {
    /* Projects */

    getAllProjects() {
      const projects = db.prepare('SELECT * FROM projects ORDER BY created_at ASC').all();
      const getTasks = db.prepare(
        'SELECT * FROM tasks WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC'
      );
      return projects.map((p) => mapProject(p, getTasks.all(p.id).map(mapTask)));
    },

    createProject(p) {
      db.prepare(`
        INSERT INTO projects (id, name, description, status, priority, start_date, due_date, created_at)
        VALUES (@id, @name, @description, @status, @priority, @startDate, @dueDate, @createdAt)
      `).run(p);
      return true;
    },

    updateProject(p) {
      db.prepare(`
        UPDATE projects SET
          name        = @name,
          description = @description,
          status      = @status,
          priority    = @priority,
          start_date  = @startDate,
          due_date    = @dueDate
        WHERE id = @id
      `).run(p);
      return true;
    },

    deleteProject(id) {
      // tasks are cascade-deleted via foreign key
      db.prepare('DELETE FROM projects WHERE id = ?').run(id);
      return true;
    },

    /* Tasks */

    createTask(t) {
      const status = TASK_STATUSES.has(t.status) ? t.status : 'todo';
      db.prepare(`
        INSERT INTO tasks (id, project_id, title, done, status, sort_order, priority, due_date, created_at)
        VALUES (@id, @projectId, @title, @done, @status, @sortOrder, @priority, @dueDate, @createdAt)
      `).run({
        id: t.id,
        projectId: t.projectId,
        title: t.title,
        done: status === 'done' ? 1 : (t.done ? 1 : 0),
        status,
        sortOrder: typeof t.sortOrder === 'number' ? t.sortOrder : nextSortOrder(t.projectId),
        priority: t.priority || 'medium',
        dueDate: t.dueDate ?? null,
        createdAt: t.createdAt,
      });
      return true;
    },

    updateTask({ id, title, priority, dueDate, status }) {
      const nextStatus = TASK_STATUSES.has(status) ? status : 'todo';
      db.prepare(`
        UPDATE tasks SET
          title    = ?,
          priority = ?,
          due_date = ?,
          status   = ?,
          done     = ?
        WHERE id = ?
      `).run(title, priority || 'medium', dueDate ?? null, nextStatus, nextStatus === 'done' ? 1 : 0, id);
      return true;
    },

    moveTask({ id, status, sortOrder }) {
      const nextStatus = TASK_STATUSES.has(status) ? status : 'todo';
      db.prepare(`
        UPDATE tasks SET status = ?, sort_order = ?, done = ? WHERE id = ?
      `).run(nextStatus, sortOrder ?? nextSortOrderInColumn(db, id, nextStatus),
        nextStatus === 'done' ? 1 : 0, id);
      return true;
    },

    toggleTask(id, done) {
      db.prepare(`
        UPDATE tasks SET
          done   = ?,
          status = CASE
                     WHEN ? = 1 THEN 'done'
                     WHEN status = 'done' THEN 'todo'
                     ELSE status
                   END
        WHERE id = ?
      `).run(done ? 1 : 0, done ? 1 : 0, id);
      return true;
    },

    deleteTask(id) {
      db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
      return true;
    },
  };
}

function nextSortOrderInColumn(db, taskId, status) {
  const projectId = db.prepare('SELECT project_id FROM tasks WHERE id = ?').get(taskId);
  if (!projectId) return 1;
  return db.prepare(
    "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM tasks WHERE project_id = ? AND status = ?"
  ).get(projectId.project_id, status).next;
}

module.exports = { openDatabase, createRepository, TASK_STATUSES };
