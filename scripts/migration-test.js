'use strict';

/**
 * Database migration self-test (runs inside Electron via `npm run selftest`).
 *
 * Builds a legacy-schema database in a temp directory (projects + tasks
 * without `status` / `sort_order`), runs the real migration code against it,
 * and asserts that all existing data survives and maps to the new columns.
 * The user's real database is never opened.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const Database = require('better-sqlite3');
const { openDatabase, createRepository } = require('../main/database.js');

const LEGACY_SCHEMA = `
  CREATE TABLE projects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL DEFAULT 'New Project',
    description TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'active',
    priority    TEXT NOT NULL DEFAULT 'medium',
    start_date  TEXT,
    due_date    TEXT,
    created_at  TEXT NOT NULL
  );

  CREATE TABLE tasks (
    id         TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    done       INTEGER NOT NULL DEFAULT 0,
    priority   TEXT NOT NULL DEFAULT 'medium',
    due_date   TEXT,
    created_at TEXT NOT NULL
  );
`;

function runMigrationSelfTest() {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push(ok);
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  };

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'egobas-mig-'));
  const dbPath = path.join(dir, 'egobas.db');

  try {
    // 1. Build a legacy database with known data.
    const legacy = new Database(dbPath);
    legacy.pragma('journal_mode = WAL');
    legacy.exec(LEGACY_SCHEMA);
    legacy.prepare(`INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run('p1', 'Legacy Project', 'kept', 'active', 'high', '2026-01-01', '2026-02-01', '2026-01-01T00:00:00Z');
    legacy.prepare(`INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run('t1', 'p1', 'Legacy completed task', 1, 'high', '2026-01-05', '2026-01-02T00:00:00Z');
    legacy.prepare(`INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run('t2', 'p1', 'Legacy open task', 0, 'medium', '2026-01-09', '2026-01-03T00:00:00Z');
    legacy.close();

    // 2. Run the real startup path (schema + migration + seed check).
    const db = openDatabase(dbPath);

    const cols = new Set(db.prepare('PRAGMA table_info(tasks)').all().map((c) => c.name));
    check('tasks.status column added', cols.has('status'));
    check('tasks.sort_order column added', cols.has('sort_order'));

    const t1 = db.prepare('SELECT * FROM tasks WHERE id = ?').get('t1');
    const t2 = db.prepare('SELECT * FROM tasks WHERE id = ?').get('t2');
    check('done task migrated to status=done', t1.status === 'done', `got '${t1.status}'`);
    check('open task migrated to status=todo', t2.status === 'todo', `got '${t2.status}'`);
    check('task titles preserved', t1.title === 'Legacy completed task' && t2.title === 'Legacy open task');
    check('task priorities preserved', t1.priority === 'high' && t2.priority === 'medium');
    check('task due dates preserved', t1.due_date === '2026-01-05' && t2.due_date === '2026-01-09');
    check('legacy done flags preserved', t1.done === 1 && t2.done === 0);
    check('sort_order populated', Number.isFinite(t1.sort_order) && t1.sort_order > 0 && t2.sort_order > t1.sort_order);

    const proj = db.prepare('SELECT * FROM projects WHERE id = ?').get('p1');
    check('project row preserved untouched',
      proj && proj.name === 'Legacy Project' && proj.description === 'kept' && proj.priority === 'high');

    const backups = fs.readdirSync(dir).filter((f) => f.startsWith('egobas.backup-'));
    check('pre-migration backup written', backups.length === 1, backups.join(', ') || 'none');
    check('seed did not run on existing data',
      db.prepare('SELECT COUNT(*) AS n FROM projects').get().n === 1);

    // 3. Exercise the repository write paths the board depends on.
    const repo = createRepository(db);

    repo.createTask({
      id: 't3', projectId: 'p1', title: 'New board task', done: false,
      status: 'in-progress', sortOrder: 50, priority: 'low',
      dueDate: null, createdAt: '2026-01-04T00:00:00Z',
    });
    repo.moveTask({ id: 't3', status: 'review', sortOrder: 75 });
    repo.toggleTask('t3', true);
    repo.updateTask({ id: 't3', title: 'Edited task', priority: 'high', dueDate: '2026-01-20', status: 'todo' });

    const projects = repo.getAllProjects();
    const task3 = projects[0].tasks.find((t) => t.id === 't3');
    check('repository create/move/toggle/update round-trip',
      task3 && task3.title === 'Edited task' && task3.status === 'todo' &&
      task3.priority === 'high' && task3.dueDate === '2026-01-20' && task3.done === false);

    const order = projects[0].tasks.map((t) => t.id);
    check('tasks ordered by sort_order', order[0] === 't1' && order[1] === 't2' && order[2] === 't3',
      order.join(','));

    db.close();
  } catch (err) {
    console.error('FAIL  migration self-test threw:', err);
    results.push(false);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp cleanup */ }
  }

  const failed = results.filter((r) => !r).length;
  console.log(failed === 0 ? 'SELFTEST OK' : `SELFTEST FAILED (${failed} checks)`);
  return failed === 0 ? 0 : 1;
}

module.exports = { runMigrationSelfTest };
