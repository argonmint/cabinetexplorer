/**
 * Shared types for the renderer, including the typed contract for the
 * `window.cabinet` preload bridge.
 */
export interface ColDef {
  index: number;
  excelCol: number;
  name: string;
}

export interface SheetSnapshot {
  name: string;
  headerRow: number;
  columns: ColDef[];
  rowCount: number;
  data: (string | null)[][];
  rowAccents: (string | null)[];
  cellFills: (Record<number, string> | null)[];
  merges: unknown[];
}

export interface WorkbookSnapshot {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  mtimeMs: number;
  sheets: SheetSnapshot[];
}

export interface HistoryEntry {
  path: string;
  name: string;
  sheets: number;
  rows: number;
  sizeBytes: number;
  lastOpened: number;
  openedCount: number;
  pinned: boolean;
}

export interface AppSettings {
  language: 'en' | 'ne';
  theme: 'dark' | 'light';
  gridFontSize: number;
  backupsEnabled: boolean;
  backupRetention: number;
  backupDir: string;
  showFillColors: boolean;
}

export interface ChangeRec {
  kind: 'cell' | 'rowAdd' | 'rowDelete' | 'rowRestore' | 'colAdd' | 'colRename' | 'colDelete' | 'colRestore';
  sheetIndex: number;
  sheetName: string;
  rowIndex?: number;
  colIndex?: number;
  colName?: string;
  excelRow?: number;
  excelCol?: number;
  addr?: string;
  oldText?: string;
  newText?: string;
  values?: (string | null)[];
  rowLabel?: string | null;
  name?: string;
}

export interface WriteResult {
  saved: boolean;
  snapshot: WorkbookSnapshot;
  changes: ChangeRec[];
  backup: string | null;
}

export interface ReplacePreviewItem {
  sheetIndex: number;
  sheetName: string;
  rowIndex: number;
  colIndex: number;
  colName: string;
  addr: string;
  old: string;
  new: string;
}

export interface AuditEntry {
  ts: string | null;
  action?: string;
  count?: number;
  changes?: { kind: string; sheet: string; addr?: string | null; column?: string | null; old?: string; new?: string }[];
  backup?: string | null;
  raw?: string;
}

export interface IpcErrorShape {
  code: string;
  message: string;
  detail?: string;
  current?: string;
  restored?: boolean;
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcErrorShape };

export interface CabinetAPI {
  openWorkbookDialog(): Promise<{ canceled: boolean; snapshot?: WorkbookSnapshot; history?: { entries: HistoryEntry[] } }>;
  openWorkbook(path: string): Promise<{ snapshot: WorkbookSnapshot; history: { entries: HistoryEntry[] } }>;
  reloadWorkbook(): Promise<{ snapshot: WorkbookSnapshot }>;
  closeWorkbook(): Promise<{ closed: boolean }>;
  forceSave(): Promise<WriteResult>;
  updateCell(a: { sheetIndex: number; rowIndex: number; colIndex: number; value: string; expectedOld?: string }): Promise<WriteResult>;
  addRow(a: { sheetIndex: number; afterRowIndex?: number | null; values?: (string | null)[] | null }): Promise<WriteResult>;
  deleteRow(a: { sheetIndex: number; rowIndex: number }): Promise<WriteResult>;
  restoreRow(a: { sheetIndex: number; rowIndex: number; values: (string | null)[] }): Promise<WriteResult>;
  addColumn(a: { sheetIndex: number; name?: string; afterColIndex?: number | null }): Promise<WriteResult>;
  renameColumn(a: { sheetIndex: number; colIndex: number; name: string; expectedOld?: string }): Promise<WriteResult>;
  deleteColumn(a: { sheetIndex: number; colIndex: number }): Promise<WriteResult>;
  restoreColumn(a: { sheetIndex: number; excelCol: number; name?: string; values?: { excelRow: number; text: string }[] }): Promise<WriteResult>;
  previewReplace(a: {
    sheetIndex?: number | null;
    find: string;
    replace?: string;
    matchCase?: boolean;
    wholeCell?: boolean;
    regex?: boolean;
  }): Promise<{ total: number; changes: ReplacePreviewItem[]; truncated: boolean }>;
  commitReplace(a: { changes: ReplacePreviewItem[] }): Promise<WriteResult>;
  exportCsvSheet(sheetIndex: number): Promise<{ canceled: boolean; path?: string }>;
  listHistory(): Promise<{ entries: HistoryEntry[] }>;
  removeHistory(path: string): Promise<{ entries: HistoryEntry[] }>;
  clearHistory(keepPinned: boolean): Promise<{ entries: HistoryEntry[] }>;
  pinHistory(path: string, pinned: boolean): Promise<{ entries: HistoryEntry[] }>;
  getSettings(): Promise<AppSettings>;
  setSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  listAudit(limit?: number): Promise<{ entries: AuditEntry[] }>;
  revealAuditFile(): Promise<{ revealed: boolean }>;
  revealWorkbook(): Promise<{ revealed: boolean }>;
  listBackups(): Promise<{ backups: string[] }>;
  versions(): Promise<{ electron: string; chrome: string; node: string; app: string; platform: string }>;
  pathForFile(file: File): string | null;
  onMenu(cb: (payload: { action: string }) => void): () => void;
  onExternalChange(cb: () => void): () => void;
}

declare global {
  interface Window {
    cabinet: CabinetAPI;
  }
}

export const cabinet: CabinetAPI = window.cabinet;
