'use strict';

/**
 * Preload bridge.
 *
 * Exposes only the named IPC methods the renderer needs. No node APIs, no
 * raw ipcRenderer, and no SQL ever cross the context boundary.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Projects
  getAllProjects: () => ipcRenderer.invoke('projects:getAll'),
  createProject: (p) => ipcRenderer.invoke('projects:create', p),
  updateProject: (p) => ipcRenderer.invoke('projects:update', p),
  deleteProject: (id) => ipcRenderer.invoke('projects:delete', id),

  // Tasks
  createTask: (t) => ipcRenderer.invoke('tasks:create', t),
  updateTask: (t) => ipcRenderer.invoke('tasks:update', t),
  moveTask: (m) => ipcRenderer.invoke('tasks:move', m),
  toggleTask: (id, done) => ipcRenderer.invoke('tasks:toggle', { id, done }),
  deleteTask: (id) => ipcRenderer.invoke('tasks:delete', id),
});
