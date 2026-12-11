# Egobas Task Manager

An offline-first desktop task manager built with **Electron** + **SQLite**
(better-sqlite3). No server, no account, no network calls.

## Features

- **Board view** — Kanban board (To Do / In Progress / Review / Done) with
  drag-and-drop between and within columns, quick add per column, and an
  inline task editor (double-click any card).
- **List view** — project detail form (status, priority, dates, description)
  with a dense task list; every field edit persists immediately.
- **Timeline view** — Gantt-style bars per project with progress fill,
  weekend shading and a today marker.
- Multiple projects with live progress tracking.
- Data stored locally in SQLite (`egobas.db` in the OS user-data directory).

## Getting Started

```bash
npm install
npx electron-rebuild -f -w better-sqlite3
npm start
```

### Verifying your install

```bash
npm run selftest   # database migration self-test (temp DB; never touches real data)
npm run smoke      # boots the UI, exits non-zero on any renderer error
npm run verify     # read-only check that live data matches the latest backup
```

## Project Structure

```
main/                     Main (Node) process
  main.js                 App bootstrap, window lifecycle, app:// protocol
  database.js             Schema, additive migrations, backup, repository
  ipc.js                  IPC channel registration
preload.js                Secure context bridge (renderer ↔ main)
scripts/
  migration-test.js       Migration/data-integrity self-test
src/                      Renderer process
  index.html              App shell
  styles/                 base / board / list / timeline stylesheets
  js/
    app.js                Render cycle + all mutation action handlers
    state.js              Central store (single source of truth)
    api.js                IPC client wrapper
    utils.js              Pure helpers (dates, escaping, progress)
    components/
      sidebar.js           Project list
      modal.js             Task editor modal
    views/
      board.js             Kanban view (drag & drop)
      list.js              Project detail + task list view
      timeline.js          Gantt view
```

The renderer is written as ES modules and served through a privileged
`app://` protocol registered by the main process, so module loading works
without disabling web security. The renderer never touches Node or SQL
directly; everything goes through the preload bridge.

## Data Safety & Migrations

The database lives at `%APPDATA%\egobas-task-manager\egobas.db` (Windows) or
the equivalent user-data directory elsewhere. It is the same file across
versions — upgrading the app keeps all projects and tasks.

Schema changes are **additive only** (e.g. `status` and `sort_order` columns
added to `tasks` for the board view). Before any migration runs, the app
checkpoints the WAL and writes a timestamped backup
(`egobas.backup-<timestamp>.db`) next to the live database. Completed tasks
map to the `done` board column; everything else maps to `to do`; ordering
falls back to insertion order.

To restore from a backup: quit the app, delete `egobas.db`, copy the backup
file to that name, and start the app again.

## Tech Stack

- [Electron](https://www.electronjs.org/) — desktop shell
- [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) — embedded SQLite database
- Vanilla HTML/CSS/ES modules — no framework, no build step
