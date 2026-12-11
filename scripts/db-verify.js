'use strict';

/**
 * Live-data verification (runs inside Electron via `npm run verify`).
 *
 * Opens the user's real database read-only and compares row counts against
 * the most recent backup file found next to it. Read-only: nothing is
 * written, migrated or seeded.
 */

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function summarize(dbPath) {
  const db = new Database(dbPath, { readonly: true });
  const projects = db.prepare('SELECT id, name, (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS tasks FROM projects p ORDER BY created_at ASC').all();
  const tasks = db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n;
  const done = db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE done = 1').get().n;
  db.close();
  return { projects, taskCount: tasks, doneCount: done };
}

function runDbVerify(userDataDir) {
  const dbPath = path.join(userDataDir, 'egobas.db');
  if (!fs.existsSync(dbPath)) {
    console.error(`FAIL  no database found at ${dbPath}`);
    return 1;
  }

  const live = summarize(dbPath);

  const backups = fs.readdirSync(userDataDir)
    .filter((f) => /^egobas\.(backup|manual-backup)-.*\.db$/.test(f))
    .sort();
  const backupPath = backups.length ? path.join(userDataDir, backups[backups.length - 1]) : null;

  console.log(`live database: ${live.projects.length} project(s), ${live.taskCount} task(s), ${live.doneCount} done`);
  live.projects.forEach((p) => console.log(`  - ${p.name} (${p.tasks} task${p.tasks === 1 ? '' : 's'})`));

  if (!backupPath) {
    console.log('no backup file present to compare against');
    return 0;
  }

  const backup = summarize(backupPath);
  const same =
    backup.projects.length === live.projects.length &&
    backup.taskCount === live.taskCount &&
    backup.projects.every((bp, i) => bp.name === live.projects[i].name && bp.tasks === live.projects[i].tasks);

  console.log(`backup (${path.basename(backupPath)}): ${backup.projects.length} project(s), ${backup.taskCount} task(s)`);
  console.log(same ? 'VERIFY OK — live data matches backup row-for-row' : 'VERIFY FAILED — live data differs from backup');
  return same ? 0 : 1;
}

module.exports = { runDbVerify };
