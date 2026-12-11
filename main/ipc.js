'use strict';

/**
 * IPC layer (main process).
 *
 * Registers every renderer-invokable channel in one place and routes it to the
 * database repository. The renderer never touches SQL or node APIs directly.
 */

const { ipcMain } = require('electron');
const { createRepository } = require('./database.js');

function registerIpc(db) {
  const repo = createRepository(db);

  // Projects
  ipcMain.handle('projects:getAll', () => repo.getAllProjects());
  ipcMain.handle('projects:create', (_e, p) => repo.createProject(p));
  ipcMain.handle('projects:update', (_e, p) => repo.updateProject(p));
  ipcMain.handle('projects:delete', (_e, id) => repo.deleteProject(id));

  // Tasks
  ipcMain.handle('tasks:create', (_e, t) => repo.createTask(t));
  ipcMain.handle('tasks:update', (_e, t) => repo.updateTask(t));
  ipcMain.handle('tasks:move', (_e, m) => repo.moveTask(m));
  ipcMain.handle('tasks:toggle', (_e, { id, done }) => repo.toggleTask(id, done));
  ipcMain.handle('tasks:delete', (_e, id) => repo.deleteTask(id));
}

module.exports = { registerIpc };
