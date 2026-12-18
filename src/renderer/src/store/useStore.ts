/**
 * Central application store (zustand). Orchestrates: opening workbooks,
 * permission-gated writes, session change log with revert, settings,
 * history, toasts and dialog state. All Excel mutations funnel through
 * `runWrite` which manages save-state and error mapping.
 */
import { create } from 'zustand';
import {
  cabinet,
  AppSettings,
  WorkbookSnapshot,
  HistoryEntry,
  ChangeRec,
  WriteResult,
  ReplacePreviewItem,
  IpcErrorShape,
} from '../types';
import { translate } from '../i18n';

export interface PermLine {
  label: string;
  value: string;
  mono?: boolean;
}

export interface PermListItem {
  sheet?: string;
  addr?: string;
  old?: string;
  new?: string;
}

export interface PermissionPayload {
  mode: string;
  title: string;
  danger?: boolean;
  lines: PermLine[];
  old?: string;
  new?: string;
  list?: PermListItem[];
  listTotal?: number;
  filePath?: string;
  confirmLabel: string;
  resolve: (ok: boolean) => void;
}

export interface InputPayload {
  title: string;
  label: string;
  initial: string;
  resolve: (value: string | null) => void;
}

export interface EditPayload {
  sheetIndex: number;
  rowIndex: number;
  colIndex: number;
  colName: string;
  addr: string;
  rowLabel: string;
  current: string;
  hadFormula: boolean;
}

export interface SessionChange {
  id: number;
  ts: number;
  rec: ChangeRec;
  backup: string | null;
  label: string;
}

export interface Toast {
  id: number;
  kind: 'ok' | 'err' | 'info';
  msg: string;
  detail?: string;
}

export interface Versions {
  electron: string;
  chrome: string;
  node: string;
  app: string;
  platform: string;
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface AppState {
  booted: boolean;
  settings: AppSettings;
  history: HistoryEntry[];
  workbook: WorkbookSnapshot | null;
  opening: boolean;
  versions: Versions | null;

  activeSheet: number;
  query: string;
  searchOpts: { caseSensitive: boolean; wholeCell: boolean; regex: boolean };
  sort: { col: number; dir: 'asc' | 'desc' } | null;
  hiddenCols: number[];
  selectedRow: number | null;
  drawerOpen: boolean;

  saving: SaveState;
  lastSavedAt: number | null;
  saveErrDetail: string | null;
  externalChange: boolean;
  sessionChanges: SessionChange[];

  toasts: Toast[];
  permission: PermissionPayload | null;
  inputDialog: InputPayload | null;
  editDialog: EditPayload | null;
  findReplaceOpen: boolean;
  aboutOpen: boolean;
  settingsOpen: boolean;
  auditOpen: boolean;
  columnMenu: { x: number; y: number; colIndex: number } | null;
  columnsPanelOpen: boolean;

  boot(): Promise<void>;
  applySettings(patch: Partial<AppSettings>): void;
  refreshHistory(): Promise<void>;
  openWorkbookDialog(): Promise<void>;
  openWorkbook(path: string, opts?: { fromHistory?: boolean }): Promise<void>;
  confirmOpenReplace(path: string): Promise<void>;
  reload(): Promise<void>;
  closeWorkbook(): Promise<void>;

  selectSheet(index: number): void;
  setQuery(q: string): void;
  setSearchOpts(patch: Partial<AppState['searchOpts']>): void;
  toggleSort(col: number): void;
  toggleHideCol(col: number): void;
  showAllCols(): void;
  selectRow(index: number | null): void;
  setDrawerOpen(open: boolean): void;
  setColumnMenu(menu: AppState['columnMenu']): void;
  setColumnsPanel(open: boolean): void;

  pushToast(kind: Toast['kind'], msg: string, detail?: string): void;
  dismissToast(id: number): void;

  requestPermission(p: Omit<PermissionPayload, 'resolve'>): Promise<boolean>;
  confirmPermission(ok: boolean): void;
  requestInput(p: Omit<InputPayload, 'resolve'>): Promise<string | null>;
  resolveInput(value: string | null): void;

  openEditDialog(payload: EditPayload): void;
  closeEditDialog(): void;
  commitEditValue(newValue: string): Promise<void>;

  addRowFlow(): Promise<void>;
  deleteRowFlow(): Promise<void>;
  addColumnFlow(): Promise<void>;
  renameColumnFlow(colIndex: number): Promise<void>;
  deleteColumnFlow(colIndex: number): Promise<void>;

  commitReplaceFlow(changes: ReplacePreviewItem[], total: number): Promise<void>;
  revertTopChange(): Promise<void>;

  exportCsv(sheetIndex: number): Promise<void>;
  externalReload(): Promise<void>;
  externalOverwrite(): Promise<void>;
  clearHistoryFlow(): Promise<void>;
  pinToggle(path: string, pinned: boolean): Promise<void>;
  removeHistoryEntry(path: string): Promise<void>;

  setFindReplace(open: boolean): void;
  setAbout(open: boolean): void;
  setSettingsOpen(open: boolean): void;
  setAuditOpen(open: boolean): void;
  loadVersions(): Promise<void>;
}

let permResolve: ((ok: boolean) => void) | null = null;
let inputResolve: ((v: string | null) => void) | null = null;
let changeId = 1;
let toastId = 1;

const SETTINGS_KEY = 'cabexplorer.settings';

function readMirror(): Partial<AppSettings> {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeMirror(s: AppSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* private mode etc */
  }
}

export const useStore = create<AppState>()((set, get) => {
  const T = (key: string, params?: Record<string, string | number>) =>
    translate(get().settings.language, key, params);

  async function runWrite(fn: () => Promise<WriteResult>, opts?: { silent?: boolean }): Promise<boolean> {
    set({ saving: 'saving', saveErrDetail: null });
    try {
      const res = await fn();
      applyWriteResult(res);
      if (!opts?.silent) set({ saving: 'saved', lastSavedAt: Date.now(), externalChange: false });
      return true;
    } catch (e) {
      handleWriteError(e);
      return false;
    }
  }

  function applyWriteResult(res: WriteResult) {
    const prev = get();
    const newChanges: SessionChange[] = res.changes.map((rec) => ({
      id: changeId++,
      ts: Date.now(),
      rec,
      backup: res.backup,
      label: describeChange(rec),
    }));
    let selectedRow = prev.selectedRow;
    if (selectedRow !== null && res.snapshot.sheets[prev.activeSheet]) {
      if (selectedRow >= res.snapshot.sheets[prev.activeSheet].rowCount) selectedRow = null;
    }
    const structural = res.changes.some((c) => c.kind !== 'cell');
    set({
      workbook: res.snapshot,
      sessionChanges: [...newChanges, ...prev.sessionChanges].slice(0, 300),
      selectedRow: structural ? null : selectedRow,
      drawerOpen: structural ? false : prev.drawerOpen,
    });
  }

  function describeChange(rec: ChangeRec): string {
    switch (rec.kind) {
      case 'cell':
        return `${rec.sheetName}!${rec.addr} · ${rec.colName}`;
      case 'rowAdd':
        return `${rec.sheetName} · row ${rec.rowIndex !== undefined ? rec.rowIndex + 1 : ''}`;
      case 'rowDelete':
        return `${rec.sheetName} · row ${rec.rowIndex !== undefined ? rec.rowIndex + 1 : ''} (${rec.rowLabel ?? ''})`;
      case 'rowRestore':
        return `${rec.sheetName} · row restore`;
      case 'colAdd':
        return `${rec.sheetName} · + ${rec.name}`;
      case 'colRename':
        return `${rec.sheetName} · ${rec.colName} → ${rec.newText ?? ''}`;
      case 'colDelete':
        return `${rec.sheetName} · - ${rec.name}`;
      case 'colRestore':
        return `${rec.sheetName} · column restore`;
      default:
        return rec.sheetName;
    }
  }

  function handleWriteError(e: unknown) {
    const shape: IpcErrorShape =
      e && typeof e === 'object' && 'code' in e
        ? (e as IpcErrorShape)
        : { code: 'UNKNOWN', message: String(e) };
    const detail = shape.detail ? `${shape.detail}` : undefined;
    set({ saving: 'error', saveErrDetail: detail ?? shape.code });
    if (shape.code === 'EXTERNAL_CHANGE') {
      set({ externalChange: true });
      get().pushToast('err', T('err.EXTERNAL_CHANGE'), detail);
      return;
    }
    if (shape.code === 'VERIFY_FAILED') {
      get().pushToast('err', T('err.VERIFY_FAILED'), detail);
      if (shape.restored) get().pushToast('info', T('toasts.restored'));
      return;
    }
    const label = T(`err.${shape.code}`) ?? shape.code;
    get().pushToast('err', label, detail);
  }

  return {
    booted: false,
    settings: { language: 'en', theme: 'dark', gridFontSize: 13, backupsEnabled: true, backupRetention: 20, backupDir: '', showFillColors: true },
    history: [],
    workbook: null,
    opening: false,
    versions: null,

    activeSheet: 0,
    query: '',
    searchOpts: { caseSensitive: false, wholeCell: false, regex: false },
    sort: null,
    hiddenCols: [],
    selectedRow: null,
    drawerOpen: false,

    saving: 'idle',
    lastSavedAt: null,
    saveErrDetail: null,
    externalChange: false,
    sessionChanges: [],

    toasts: [],
    permission: null,
    inputDialog: null,
    editDialog: null,
    findReplaceOpen: false,
    aboutOpen: false,
    settingsOpen: false,
    auditOpen: false,
    columnMenu: null,
    columnsPanelOpen: false,

    async boot() {
      const mirror = readMirror();
      set({ settings: { ...get().settings, ...mirror } });
      try {
        const s = await cabinet.getSettings();
        const versions = await cabinet.versions();
        set({ settings: { ...get().settings, ...s }, versions, booted: true });
        writeMirror(get().settings);
      } catch {
        set({ booted: true });
      }
      await get().refreshHistory();
    },

    applySettings(patch: Partial<AppSettings>) {
      const next = { ...get().settings, ...patch };
      set({ settings: next });
      writeMirror(next);
      cabinet.setSettings(patch).catch(() => {
        get().pushToast('err', T('err.UNKNOWN'));
      });
    },

    async refreshHistory() {
      try {
        const h = await cabinet.listHistory();
        set({ history: h.entries });
      } catch {
        /* keep current */
      }
    },

    async openWorkbookDialog() {
      set({ opening: true });
      try {
        const res = await cabinet.openWorkbookDialog();
        if (res.canceled || !res.snapshot) {
          set({ opening: false });
          return;
        }
        adoptSnapshot(res.snapshot);
        if (res.history) set({ history: res.history.entries });
        get().pushToast('ok', T('toasts.opened', { name: res.snapshot.fileName }));
      } catch (e) {
        handleOpenError(e);
      } finally {
        set({ opening: false });
      }
    },

    async openWorkbook(path, opts) {
      set({ opening: true });
      try {
        const res = await cabinet.openWorkbook(path);
        adoptSnapshot(res.snapshot);
        set({ history: res.history.entries });
        get().pushToast('ok', T('toasts.opened', { name: res.snapshot.fileName }));
      } catch (e) {
        if (opts?.fromHistory && codeOf(e) === 'FILE_MISSING') {
          await cabinet.removeHistory(path);
          await get().refreshHistory();
          get().pushToast('err', T('toasts.fileMissing'));
        } else {
          handleOpenError(e);
        }
      } finally {
        set({ opening: false });
      }
    },

    async confirmOpenReplace(path) {
      const ok = await get().requestPermission({
        mode: 'openReplace',
        title: T('perm.openReplaceTitle'),
        lines: [{ label: T('perm.name'), value: path, mono: true }],
        filePath: path,
        confirmLabel: T('perm.confirmOpen'),
      });
      if (ok) await get().openWorkbook(path);
    },

    async reload() {
      try {
        const res = await cabinet.reloadWorkbook();
        adoptSnapshot(res.snapshot);
        set({ externalChange: false });
        get().pushToast('ok', T('toasts.reloaded'));
      } catch (e) {
        handleOpenError(e);
      }
    },

    async closeWorkbook() {
      try {
        await cabinet.closeWorkbook();
      } catch {
        /* noop */
      }
      set({
        workbook: null,
        activeSheet: 0,
        query: '',
        sort: null,
        hiddenCols: [],
        selectedRow: null,
        drawerOpen: false,
        externalChange: false,
        sessionChanges: [],
        saving: 'idle',
        lastSavedAt: null,
      });
    },

    selectSheet(index) {
      set({ activeSheet: index, selectedRow: null, drawerOpen: false, sort: null, hiddenCols: [], columnMenu: null, columnsPanelOpen: false });
    },

    setQuery(q) {
      set({ query: q });
    },

    setSearchOpts(patch) {
      set({ searchOpts: { ...get().searchOpts, ...patch } });
    },

    toggleSort(col) {
      const cur = get().sort;
      if (!cur || cur.col !== col) {
        set({ sort: { col, dir: 'asc' } });
      } else if (cur.dir === 'asc') {
        set({ sort: { col, dir: 'desc' } });
      } else {
        set({ sort: null });
      }
    },

    toggleHideCol(col) {
      const cur = get().hiddenCols;
      set({ hiddenCols: cur.includes(col) ? cur.filter((c) => c !== col) : [...cur, col], columnMenu: null });
    },

    showAllCols() {
      set({ hiddenCols: [], columnsPanelOpen: false });
    },

    selectRow(index) {
      set({ selectedRow: index, drawerOpen: index !== null, columnMenu: null });
    },

    setDrawerOpen(open) {
      if (!open) set({ drawerOpen: false });
    },

    setColumnMenu(menu) {
      set({ columnMenu: menu });
    },

    setColumnsPanel(open) {
      set({ columnsPanelOpen: open });
    },

    pushToast(kind, msg, detail) {
      const id = toastId++;
      set({ toasts: [...get().toasts, { id, kind, msg, detail }].slice(-6) });
      window.setTimeout(() => get().dismissToast(id), kind === 'err' ? 9000 : 5000);
    },

    dismissToast(id) {
      set({ toasts: get().toasts.filter((t) => t.id !== id) });
    },

    requestPermission(p) {
      return new Promise<boolean>((resolve) => {
        permResolve = resolve;
        set({ permission: { ...p, resolve: () => undefined } });
      });
    },

    confirmPermission(ok) {
      const p = get().permission;
      set({ permission: null });
      if (permResolve) {
        const r = permResolve;
        permResolve = null;
        r(ok);
      }
      void p;
    },

    requestInput(p) {
      return new Promise<string | null>((resolve) => {
        inputResolve = resolve;
        set({ inputDialog: { ...p, resolve: () => undefined } });
      });
    },

    resolveInput(value) {
      set({ inputDialog: null });
      if (inputResolve) {
        const r = inputResolve;
        inputResolve = null;
        r(value);
      }
    },

    openEditDialog(payload) {
      set({ editDialog: payload, columnMenu: null });
    },

    closeEditDialog() {
      set({ editDialog: null });
    },

    async commitEditValue(newValue) {
      const ed = get().editDialog;
      if (!ed) return;
      set({ editDialog: null });
      const ok = await get().requestPermission({
        mode: 'cell',
        title: T('perm.cellTitle'),
        lines: [
          { label: T('perm.sheet'), value: sheetNameOf(get(), ed.sheetIndex) },
          { label: T('perm.cell'), value: ed.addr, mono: true },
          { label: T('perm.column'), value: ed.colName },
          { label: T('perm.row'), value: ed.rowLabel || String(ed.rowIndex + 1) },
        ],
        old: ed.current === '' ? T('common.empty') : ed.current,
        new: newValue === '' ? T('common.empty') : newValue,
        filePath: get().workbook?.filePath,
        confirmLabel: T('perm.confirmUpdate'),
      });
      if (!ok) return;
      await runWrite(() =>
        cabinet.updateCell({
          sheetIndex: ed.sheetIndex,
          rowIndex: ed.rowIndex,
          colIndex: ed.colIndex,
          value: newValue,
          expectedOld: ed.current,
        })
      );
    },

    async addRowFlow() {
      const st = get();
      const wb = st.workbook;
      if (!wb) return;
      const after = st.selectedRow !== null && st.selectedRow < sheetOf(st).rowCount ? st.selectedRow : null;
      const position = after !== null ? String(after + 2) : String(sheetOf(st).rowCount + 1);
      const ok = await st.requestPermission({
        mode: 'rowAdd',
        title: T('perm.rowAddTitle'),
        lines: [
          { label: T('perm.sheet'), value: sheetNameOf(st, st.activeSheet) },
          { label: T('perm.position'), value: `${T('perm.row')} ${position}` },
        ],
        filePath: wb.filePath,
        confirmLabel: T('perm.confirmUpdate'),
      });
      if (!ok) return;
      await runWrite(() => cabinet.addRow({ sheetIndex: st.activeSheet, afterRowIndex: after }));
      if (get().saving === 'saved') get().pushToast('ok', T('toasts.rowAdded'));
    },

    async deleteRowFlow() {
      const st = get();
      const wb = st.workbook;
      if (!wb || st.selectedRow === null) return;
      const sheet = sheetOf(st);
      const rowIndex = st.selectedRow;
      const row = sheet.data[rowIndex];
      const label = row?.find((v) => v !== null && v !== '') ?? String(rowIndex + 1);
      const preview = (row ?? []).filter((v) => v !== null && v !== '').slice(0, 6).join(' | ');
      const ok = await st.requestPermission({
        mode: 'rowDelete',
        title: T('perm.rowDeleteTitle'),
        danger: true,
        lines: [
          { label: T('perm.sheet'), value: sheet.name },
          { label: T('perm.row'), value: String(rowIndex + 1) },
          { label: T('perm.name'), value: label },
          { label: T('common.value'), value: preview || T('common.empty') },
        ],
        filePath: wb.filePath,
        confirmLabel: T('perm.confirmDelete'),
      });
      if (!ok) return;
      await runWrite(() => cabinet.deleteRow({ sheetIndex: st.activeSheet, rowIndex }));
      if (get().saving === 'saved') get().pushToast('ok', T('toasts.rowDeleted'));
    },

    async addColumnFlow() {
      const st = get();
      const wb = st.workbook;
      if (!wb) return;
      const name = await st.requestInput({
        title: T('perm.colAddTitle'),
        label: T('perm.name'),
        initial: '',
      });
      if (name === null) return;
      const ok = await st.requestPermission({
        mode: 'colAdd',
        title: T('perm.colAddTitle'),
        lines: [
          { label: T('perm.sheet'), value: sheetNameOf(st, st.activeSheet) },
          { label: T('perm.name'), value: name || `Column ${sheetOf(st).columns.length + 1}` },
        ],
        filePath: wb.filePath,
        confirmLabel: T('perm.confirmUpdate'),
      });
      if (!ok) return;
      await runWrite(() => cabinet.addColumn({ sheetIndex: st.activeSheet, name }));
      if (get().saving === 'saved') get().pushToast('ok', T('toasts.colAdded'));
    },

    async renameColumnFlow(colIndex) {
      const st = get();
      const wb = st.workbook;
      if (!wb) return;
      const current = sheetOf(st).columns[colIndex]?.name ?? '';
      const name = await st.requestInput({
        title: T('perm.colRenameTitle'),
        label: T('perm.name'),
        initial: current,
      });
      if (name === null || name === current) return;
      const ok = await st.requestPermission({
        mode: 'colRename',
        title: T('perm.colRenameTitle'),
        lines: [
          { label: T('perm.sheet'), value: sheetNameOf(st, st.activeSheet) },
          { label: T('perm.column'), value: current },
        ],
        old: current,
        new: name,
        filePath: wb.filePath,
        confirmLabel: T('perm.confirmUpdate'),
      });
      if (!ok) return;
      await runWrite(() => cabinet.renameColumn({ sheetIndex: st.activeSheet, colIndex, name, expectedOld: current }));
      if (get().saving === 'saved') get().pushToast('ok', T('toasts.colRenamed'));
    },

    async deleteColumnFlow(colIndex) {
      const st = get();
      const wb = st.workbook;
      if (!wb) return;
      const col = sheetOf(st).columns[colIndex];
      if (!col) return;
      const ok = await st.requestPermission({
        mode: 'colDelete',
        title: T('perm.colDeleteTitle'),
        danger: true,
        lines: [
          { label: T('perm.sheet'), value: sheetNameOf(st, st.activeSheet) },
          { label: T('perm.column'), value: col.name },
          { label: T('perm.row'), value: `${sheetOf(st).rowCount}` },
        ],
        filePath: wb.filePath,
        confirmLabel: T('perm.confirmDelete'),
      });
      if (!ok) return;
      await runWrite(() => cabinet.deleteColumn({ sheetIndex: st.activeSheet, colIndex }));
      if (get().saving === 'saved') {
        set({ hiddenCols: [] });
        get().pushToast('ok', T('toasts.colDeleted'));
      }
    },

    async commitReplaceFlow(changes, total) {
      const st = get();
      const wb = st.workbook;
      if (!wb || !changes.length) return;
      const ok = await st.requestPermission({
        mode: 'replaceAll',
        title: T('perm.replaceAllTitle'),
        lines: [{ label: T('perm.writeTo'), value: wb.filePath, mono: true }],
        list: changes.slice(0, 300),
        listTotal: total,
        filePath: wb.filePath,
        confirmLabel: T('perm.confirmReplace'),
      });
      if (!ok) return;
      const done = await runWrite(() => cabinet.commitReplace({ changes }));
      if (done) {
        set({ findReplaceOpen: false });
        get().pushToast('ok', T('toasts.replaced', { n: total }));
      }
    },

    async revertTopChange() {
      const st = get();
      const wb = st.workbook;
      const entry = st.sessionChanges[0];
      if (!wb || !entry) return;
      const rec = entry.rec;
      const perm = async (extra: { old?: string; new?: string; danger?: boolean }) =>
        st.requestPermission({
          mode: 'revert',
          title: T('perm.revertTitle'),
          lines: [{ label: T('perm.writeTo'), value: wb.filePath, mono: true }],
          filePath: wb.filePath,
          confirmLabel: T('perm.confirmRevert'),
          ...extra,
        });
      switch (rec.kind) {
        case 'cell': {
          const ok = await perm({ old: rec.newText, new: rec.oldText });
          if (!ok) return;
          await runWrite(() =>
            cabinet.updateCell({
              sheetIndex: rec.sheetIndex,
              rowIndex: rec.rowIndex!,
              colIndex: rec.colIndex!,
              value: rec.oldText ?? '',
              expectedOld: rec.newText ?? '',
            })
          );
          break;
        }
        case 'rowAdd': {
          const ok = await perm({ danger: true });
          if (!ok) return;
          await runWrite(() => cabinet.deleteRow({ sheetIndex: rec.sheetIndex, rowIndex: rec.rowIndex! }));
          break;
        }
        case 'rowDelete': {
          const ok = await perm({});
          if (!ok) return;
          await runWrite(() => cabinet.restoreRow({ sheetIndex: rec.sheetIndex, rowIndex: rec.rowIndex!, values: rec.values ?? [] }));
          break;
        }
        case 'colRename': {
          const ok = await perm({ old: rec.newText, new: rec.oldText });
          if (!ok) return;
          await runWrite(() =>
            cabinet.renameColumn({
              sheetIndex: rec.sheetIndex,
              colIndex: rec.colIndex!,
              name: rec.oldText ?? '',
              expectedOld: rec.newText ?? '',
            })
          );
          break;
        }
        case 'colAdd': {
          const ok = await perm({ danger: true });
          if (!ok) return;
          await runWrite(() => cabinet.deleteColumn({ sheetIndex: rec.sheetIndex, colIndex: rec.colIndex! }));
          break;
        }
        case 'colDelete': {
          const ok = await perm({});
          if (!ok) return;
          await runWrite(() =>
            cabinet.restoreColumn({
              sheetIndex: rec.sheetIndex,
              excelCol: rec.excelCol!,
              name: rec.name,
              values: (rec.values as unknown as { excelRow: number; text: string }[]) ?? [],
            })
          );
          break;
        }
        default:
          return;
      }
      if (get().saving === 'saved') {
        set({ sessionChanges: get().sessionChanges.slice(1) });
        get().pushToast('ok', T('toasts.reverted'));
      }
    },

    async exportCsv(sheetIndex) {
      try {
        const res = await cabinet.exportCsvSheet(sheetIndex);
        if (!res.canceled && res.path) {
          get().pushToast('ok', T('toasts.exported', { path: res.path }));
        }
      } catch (e) {
        handleWriteError(e);
      }
    },

    async externalReload() {
      await get().reload();
    },

    async externalOverwrite() {
      const done = await runWrite(() => cabinet.forceSave(), { silent: true });
      if (done) {
        set({ externalChange: false, saving: 'saved', lastSavedAt: Date.now() });
        get().pushToast('ok', T('toasts.forceSaved'));
      }
    },

    async clearHistoryFlow() {
      const ok = await get().requestPermission({
        mode: 'clearHistory',
        title: T('perm.clearHistoryTitle'),
        lines: [],
        confirmLabel: T('perm.confirmClear'),
      });
      if (!ok) return;
      const h = await cabinet.clearHistory(true);
      set({ history: h.entries });
    },

    async pinToggle(path, pinned) {
      const h = await cabinet.pinHistory(path, pinned);
      set({ history: h.entries });
    },

    async removeHistoryEntry(path) {
      const h = await cabinet.removeHistory(path);
      set({ history: h.entries });
    },

    setFindReplace(open) {
      set({ findReplaceOpen: open });
    },
    setAbout(open) {
      set({ aboutOpen: open });
    },
    setSettingsOpen(open) {
      set({ settingsOpen: open });
    },
    setAuditOpen(open) {
      set({ auditOpen: open });
    },

    async loadVersions() {
      try {
        set({ versions: await cabinet.versions() });
      } catch {
        /* noop */
      }
    },
  };

  /* ---- helpers over state ---- */

  function sheetOf(st: AppState): WorkbookSnapshot['sheets'][number] {
    const wb = st.workbook!;
    const sheet = wb.sheets[st.activeSheet];
    return sheet ?? wb.sheets[0];
  }

  function sheetNameOf(st: AppState, sheetIndex: number): string {
    return st.workbook?.sheets[sheetIndex]?.name ?? '';
  }

  function adoptSnapshot(snapshot: WorkbookSnapshot) {
    set({
      workbook: snapshot,
      activeSheet: 0,
      query: '',
      sort: null,
      hiddenCols: [],
      selectedRow: null,
      drawerOpen: false,
      externalChange: false,
      saving: 'idle',
      columnMenu: null,
      columnsPanelOpen: false,
    });
  }

  function codeOf(e: unknown): string {
    return e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : 'UNKNOWN';
  }

  function handleOpenError(e: unknown) {
    const shape: IpcErrorShape =
      e && typeof e === 'object' && 'code' in e
        ? (e as IpcErrorShape)
        : { code: 'UNKNOWN', message: String(e) };
    const label = T(`err.${shape.code}`) ?? shape.code;
    get().pushToast('err', label, shape.detail);
  }
});
