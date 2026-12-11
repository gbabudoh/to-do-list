'use strict';

/**
 * App bootstrap (main process).
 *
 * Window lifecycle, the privileged `app://` protocol that serves the renderer
 * (lets the renderer use ES modules over file contents without disabling web
 * security), and startup modes:
 *   electron .            — normal run
 *   electron . --dev      — normal run with DevTools
 *   electron . --smoke    — load the UI, fail on any renderer console error
 *   electron . --selftest — run the database migration self-test, no window
 */

const { app, BrowserWindow, protocol, net } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const { openDatabase } = require('./database.js');
const { registerIpc } = require('./ipc.js');

const SRC_ROOT = path.normalize(path.join(__dirname, '..', 'src'));

let mainWindow = null;
let db = null;

/* ----------------------------- Protocol ----------------------------------- */

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

function registerAppProtocol() {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const filePath = path.normalize(path.join(SRC_ROOT, rel));

    if (!filePath.startsWith(SRC_ROOT + path.sep) && filePath !== SRC_ROOT) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });
}

/* ----------------------------- Window ------------------------------------ */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#eef1f7',
    title: 'Egobas Task Manager',
    icon: path.join(SRC_ROOT, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadURL('app://./index.html');

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  if (process.argv.includes('--smoke')) armSmokeMode();
}

function armSmokeMode() {
  let failed = false;
  mainWindow.webContents.on('console-message', (_e, level, message) => {
    if (level === 3) {
      failed = true;
      console.error('[smoke] renderer error:', message);
    }
  });
  mainWindow.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      if (db) db.close();
      app.exit(failed ? 1 : 0);
    }, 1500);
  });
}

/* ----------------------------- Startup ----------------------------------- */

app.whenReady().then(async () => {
  registerAppProtocol();

  if (process.argv.includes('--selftest')) {
    const { runMigrationSelfTest } = require('../scripts/migration-test.js');
    const code = await runMigrationSelfTest();
    app.exit(code);
    return;
  }

  if (process.argv.includes('--verify')) {
    const { runDbVerify } = require('../scripts/db-verify.js');
    const code = runDbVerify(app.getPath('userData'));
    app.exit(code);
    return;
  }

  db = openDatabase(path.join(app.getPath('userData'), 'egobas.db'));
  registerIpc(db);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (db) db.close();
  if (process.platform !== 'darwin') app.quit();
});
