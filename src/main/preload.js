/**
 * Cabinet Explorer - preload bridge.
 * Exposes a minimal, promise-based API via contextBridge. No filesystem or
 * Node primitives leak into the renderer; every capability is an explicit,
 * validated IPC call.
 */
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const MENU_CHANNEL = 'cab:menu';
const EXTERNAL_CHANNEL = 'cab:external-change';

function invoke(channel, args) {
  return ipcRenderer.invoke(channel, args);
}

contextBridge.exposeInMainWorld('cabinet', {
  /* workbook */
  openWorkbookDialog: () => invoke('cab:open-dialog'),
  openWorkbook: (path) => invoke('cab:open', { path }),
  reloadWorkbook: () => invoke('cab:reload'),
  closeWorkbook: () => invoke('cab:close'),
  forceSave: () => invoke('cab:force-save'),

  /* mutations (each performs backup + atomic save + verify) */
  updateCell: (a) => invoke('cab:update-cell', a),
  addRow: (a) => invoke('cab:add-row', a),
  deleteRow: (a) => invoke('cab:delete-row', a),
  restoreRow: (a) => invoke('cab:restore-row', a),
  addColumn: (a) => invoke('cab:add-column', a),
  renameColumn: (a) => invoke('cab:rename-column', a),
  deleteColumn: (a) => invoke('cab:delete-column', a),
  restoreColumn: (a) => invoke('cab:restore-column', a),
  previewReplace: (a) => invoke('cab:preview-replace', a),
  commitReplace: (a) => invoke('cab:commit-replace', a),

  /* export */
  exportCsvSheet: (sheetIndex) => invoke('cab:export-csv-sheet', { sheetIndex }),

  /* history */
  listHistory: () => invoke('cab:history:list'),
  removeHistory: (path) => invoke('cab:history:remove', { path }),
  clearHistory: (keepPinned) => invoke('cab:history:clear', { keepPinned }),
  pinHistory: (path, pinned) => invoke('cab:history:pin', { path, pinned }),

  /* settings */
  getSettings: () => invoke('cab:settings:get'),
  setSettings: (patch) => invoke('cab:settings:set', patch),

  /* audit + files */
  listAudit: (limit) => invoke('cab:audit:list', { limit }),
  revealAuditFile: () => invoke('cab:audit:reveal'),
  revealWorkbook: () => invoke('cab:reveal-workbook'),
  listBackups: () => invoke('cab:list-backups'),
  versions: () => invoke('cab:versions'),

  /* drag & drop path resolution (Electron >= 29 removed File.path) */
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return file && file.path ? file.path : null;
    }
  },

  /* events */
  onMenu: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on(MENU_CHANNEL, handler);
    return () => ipcRenderer.removeListener(MENU_CHANNEL, handler);
  },
  onExternalChange: (cb) => {
    const handler = () => cb({});
    ipcRenderer.on(EXTERNAL_CHANNEL, handler);
    return () => ipcRenderer.removeListener(EXTERNAL_CHANNEL, handler);
  },
});
