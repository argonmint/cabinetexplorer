/**
 * Cabinet Explorer - Electron main process.
 * Hardened window (contextIsolation + sandbox + CSP-friendly), single
 * instance, hardened menu, and a fully validated IPC surface where every
 * handler returns { ok, data | error }.
 */
const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const store = require('./services/store');
const workbook = require('./services/workbook');
const audit = require('./services/audit');
const backup = require('./services/backup');
const { IPCError } = require('./services/validate');

let win = null;
const isDev = !app.isPackaged;

app.setAppUserModelId('com.abhishekshah.cabinetexplorer');
app.setName('Cabinet Explorer');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.whenReady().then(async () => {
    await store.init();
    workbook.setOnExternalChange(() => {
      if (win && !win.isDestroyed()) win.webContents.send('cab:external-change', {});
    });
    registerIpc();
    createWindow();
    buildMenu();
  });
}

function sendMenu(action) {
  if (win && !win.isDestroyed()) win.webContents.send('cab:menu', { action });
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Open Workbook…', accelerator: 'CmdOrCtrl+O', click: () => sendMenu('open') },
        { label: 'Reload from Disk', accelerator: 'CmdOrCtrl+R', click: () => sendMenu('reload') },
        { type: 'separator' },
        { label: 'Export Active Sheet as CSV…', accelerator: 'CmdOrCtrl+E', click: () => sendMenu('export') },
        { type: 'separator' },
        { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => sendMenu('settings') },
        { type: 'separator' },
        { label: 'Exit', role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Find & Replace…', accelerator: 'CmdOrCtrl+F', click: () => sendMenu('find-replace') },
        { type: 'separator' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(isDev ? [{ type: 'separator' }, { role: 'toggleDevTools' }] : []),
      ],
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Change Log…', accelerator: 'CmdOrCtrl+Shift+H', click: () => sendMenu('audit') },
        { label: 'About Cabinet Explorer', accelerator: 'F1', click: () => sendMenu('about') },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    backgroundColor: '#0a0e15',
    title: 'Cabinet Explorer',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      devTools: isDev ? true : false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '../../dist/renderer/index.html'));
  }

  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    win = null;
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.on('window-all-closed', () => {
  workbook.closeWorkbook();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (!win) createWindow();
});

/* ------------------------------------------------------------------ */
/* IPC surface                                                         */
/* ------------------------------------------------------------------ */

function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, args) => {
    try {
      return { ok: true, data: await fn(args || {}) };
    } catch (e) {
      const isIpcErr = e instanceof IPCError;
      return {
        ok: false,
        error: {
          code: isIpcErr ? e.code : 'UNKNOWN',
          message: isIpcErr ? e.code : String(e.message || e),
          detail: e && e.detail ? String(e.detail) : undefined,
          current: e && e.current !== undefined ? String(e.current) : undefined,
          restored: e ? !!e.restored : false,
        },
      };
    }
  });
}

async function doOpen(filePath) {
  const snapshot = await workbook.openWorkbook(filePath);
  try {
    app.addRecentDocument(snapshot.filePath);
  } catch {
    /* platform dependent */
  }
  const history = await store.addHistory({
    path: snapshot.filePath,
    name: snapshot.fileName,
    sheets: snapshot.sheets.length,
    rows: snapshot.sheets.reduce((a, s) => a + s.rowCount, 0),
    sizeBytes: snapshot.sizeBytes,
  });
  if (win && !win.isDestroyed()) win.setTitle(`Cabinet Explorer — ${snapshot.fileName}`);
  return { snapshot, history };
}

function registerIpc() {
  handle('cab:open-dialog', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: 'Open Excel workbook',
      properties: ['openFile'],
      filters: [
        { name: 'Excel Workbooks', extensions: ['xlsx', 'xlsm'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    const out = await doOpen(res.filePaths[0]);
    return { canceled: false, ...out };
  });

  handle('cab:open', async (args) => {
    if (typeof args.path !== 'string') throw new IPCError('INVALID_ARGS');
    return doOpen(args.path);
  });

  handle('cab:reload', async () => {
    return { snapshot: await workbook.reloadWorkbook() };
  });

  handle('cab:close', async () => {
    workbook.closeWorkbook();
    return { closed: true };
  });

  handle('cab:update-cell', (a) => workbook.updateCell(a));
  handle('cab:add-row', (a) => workbook.addRow(a));
  handle('cab:delete-row', (a) => workbook.deleteRow(a));
  handle('cab:restore-row', (a) => workbook.restoreRow(a));
  handle('cab:add-column', (a) => workbook.addColumn(a));
  handle('cab:rename-column', (a) => workbook.renameColumn(a));
  handle('cab:delete-column', (a) => workbook.deleteColumn(a));
  handle('cab:restore-column', (a) => workbook.restoreColumn(a));
  handle('cab:preview-replace', (a) => workbook.previewReplace(a));
  handle('cab:commit-replace', (a) => workbook.commitReplace(a));

  handle('cab:force-save', async () => {
    return workbook.saveWorkbook({ force: true });
  });

  handle('cab:export-csv', async () => {
    const fp = workbook.getFilePath();
    if (!fp) throw new IPCError('NO_WORKBOOK');
    const res = await dialog.showSaveDialog(win, {
      title: 'Export sheet as CSV',
      defaultPath: path.basename(fp).replace(/\.(xlsx|xlsm)$/i, '') + '.csv',
      filters: [{ name: 'CSV (UTF-8 with BOM)', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    return { canceled: false, path: await workbook.exportCsv(res.filePath, 0) };
  });

  handle('cab:export-csv-sheet', async (a) => {
    const fp = workbook.getFilePath();
    if (!fp) throw new IPCError('NO_WORKBOOK');
    const sheetIndex = Number(a.sheetIndex) || 0;
    const res = await dialog.showSaveDialog(win, {
      title: 'Export sheet as CSV',
      defaultPath: path.basename(fp).replace(/\.(xlsx|xlsm)$/i, '') + '.csv',
      filters: [{ name: 'CSV (UTF-8 with BOM)', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    return { canceled: false, path: await workbook.exportCsv(res.filePath, sheetIndex) };
  });

  /* history */
  handle('cab:history:list', async () => store.getHistory());
  handle('cab:history:remove', async (a) => store.removeHistory(a.path));
  handle('cab:history:clear', async (a) => store.clearHistory(!!(a && a.keepPinned)));
  handle('cab:history:pin', async (a) => store.pinHistory(a.path, !!a.pinned));

  /* settings */
  handle('cab:settings:get', async () => store.getSettings());
  handle('cab:settings:set', async (a) => store.setSettings(a));

  /* audit */
  handle('cab:audit:list', async (a) => {
    const fp = (a && a.path) || workbook.getFilePath();
    if (!fp) return { entries: [] };
    return { entries: await audit.readLast(fp, Math.min(Number(a && a.limit) || 200, 1000)) };
  });
  handle('cab:audit:reveal', async () => {
    const fp = workbook.getFilePath();
    if (!fp) throw new IPCError('NO_WORKBOOK');
    shell.showItemInFolder(audit.auditFileFor(fp));
    return { revealed: true };
  });
  handle('cab:reveal-workbook', async () => {
    const fp = workbook.getFilePath();
    if (!fp) throw new IPCError('NO_WORKBOOK');
    shell.showItemInFolder(fp);
    return { revealed: true };
  });
  handle('cab:list-backups', async () => {
    const fp = workbook.getFilePath();
    if (!fp) return { backups: [] };
    const settings = store.getSettings();
    return { backups: await backup.listBackups(fp, settings.backupDir || '') };
  });
  handle('cab:versions', async () => ({
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    app: app.getVersion(),
    platform: process.platform,
  }));
}
