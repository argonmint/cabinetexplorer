/**
 * Cabinet Explorer - Workbook Engine (main process).
 *
 * Responsibilities:
 *  - Open .xlsx/.xlsm workbooks and build a display snapshot (auto header-row
 *    detection, ragged rows, fill colours, merged-cell awareness).
 *  - Perform permission-gated mutations: cell edits, row add/delete/restore,
 *    column add/rename/delete/restore, previewed find & replace.
 *  - Persist every committed change with the full safety pipeline:
 *      lock check -> external-change check -> timestamped backup ->
 *      atomic temp write + fsync + rename -> read-back verification ->
 *      automatic restore from backup on any verification failure ->
 *      audit log entry.
 *
 * This module is deliberately free of any Electron imports (except nothing)
 * so it can be unit-tested in plain Node.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const ExcelJS = require('exceljs');
const { IPCError } = require('./validate');
const backup = require('./backup');
const audit = require('./audit');

const MAX_SIZE = 250 * 1024 * 1024;
const MAX_CELLS = 1200000;
const EXTS = ['.xlsx', '.xlsm'];
const NUM_RE = /^-?\d{1,15}(\.\d+)?$/;
const REPLACE_PREVIEW_CAP = 2000;

// Session state for the currently open workbook (single-workbook model).
let S = null;

function err(code, extra) {
  return Object.assign(new IPCError(code), extra || {});
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/* ------------------------------------------------------------------ */
/* A1 / range helpers                                                  */
/* ------------------------------------------------------------------ */

function colToLetters(c) {
  let s = '';
  let n = c;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function parseA1(s) {
  const m = /^([A-Za-z]+)(\d+)$/.exec(String(s).trim());
  if (!m) return null;
  let c = 0;
  for (const ch of m[1].toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return { c, r: parseInt(m[2], 10) };
}

function parseRange(s) {
  const parts = String(s).split(':');
  if (parts.length !== 2) return null;
  const a = parseA1(parts[0]);
  const b = parseA1(parts[1]);
  if (!a || !b) return null;
  return {
    c1: Math.min(a.c, b.c),
    r1: Math.min(a.r, b.r),
    c2: Math.max(a.c, b.c),
    r2: Math.max(a.r, b.r),
  };
}

function addr(col, row) {
  return `${colToLetters(col)}${row}`;
}

function mergeAt(merges, r, c) {
  for (const m of merges) {
    if (r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2) return m;
  }
  return null;
}

function sheetMerges(ws) {
  const out = [];
  const merges = ws.model && ws.model.merges;
  if (merges) {
    for (const key of Object.keys(merges)) {
      const m = parseRange(key);
      if (m) out.push(m);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Cell display                                                        */
/* ------------------------------------------------------------------ */

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDate(d, numFmt) {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  let f =
    typeof numFmt === 'string' && numFmt
      ? numFmt.replace(/\[\$?[^\]]*\]/g, '').split(';')[0]
      : 'yyyy-mm-dd';
  f = f.trim() || 'yyyy-mm-dd';
  if (!f || !/m/i.test(f) || !/d/i.test(f)) {
    f = 'yyyy-mm-dd';
  }
  return f
    .replace(/yyyy/gi, String(y))
    .replace(/yy/gi, pad2(y % 100))
    .replace(/mm/g, pad2(m))
    .replace(/(^|[^m])m($|[^m])/gi, (w, a, b) => `${a}${m}${b}`)
    .replace(/dd/gi, pad2(day))
    .replace(/(^|[^d])d($|[^d])/gi, (w, a, b) => `${a}${day}${b}`)
    .replace(/hh/gi, pad2(d.getHours()))
    .replace(/h/gi, String(d.getHours()))
    .replace(/ss/gi, pad2(d.getSeconds()))
    .replace(/s/gi, String(d.getSeconds()))
    .trim();
}

/** Human-readable display text for any exceljs cell value. */
function cellDisplay(cell) {
  if (!cell || cell.value === null || cell.value === undefined) return '';
  const v = cell.value;
  if (v instanceof Date) return formatDate(v, cell.numFmt);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if (typeof v.formula === 'string' || typeof v.sharedFormula === 'string') {
      const r = v.result;
      if (r === null || r === undefined) return '';
      if (r instanceof Date) return formatDate(r, cell.numFmt);
      return String(r);
    }
    if (v.text !== undefined && v.text !== null) return String(v.text); // hyperlink
    if (v.error) return `[${v.error}]`;
    return String(v);
  }
  return String(v);
}

/** Solid non-white fill colour of a cell as "#RRGGBB", else null. */
function fillInfo(cell) {
  const f = cell && cell.style && cell.style.fill;
  if (!f || !f.fgColor) return null;
  const solid = f.pattern === 'solid' || f.patternType === 'solid';
  if (!solid) return null;
  const fg = f.fgColor;
  let rgb = null;
  if (typeof fg.argb === 'string' && /^[0-9A-Fa-f]{8}$/.test(fg.argb)) {
    rgb = fg.argb.slice(2).toUpperCase();
  } else if (typeof fg.rgb === 'string' && /^[0-9A-Fa-f]{8}$/.test(fg.rgb)) {
    rgb = fg.rgb.slice(2).toUpperCase();
  }
  if (!rgb || rgb === 'FFFFFF') return null;
  return `#${rgb}`;
}

/* ------------------------------------------------------------------ */
/* Structure detection                                                 */
/* ------------------------------------------------------------------ */

function detectHeaderRow(ws) {
  const probe = Math.min(ws.rowCount || 1, 12);
  const counts = [];
  for (let r = 1; r <= probe; r++) {
    let c = 0;
    const row = ws.getRow(r);
    if (row) {
      row.eachCell({ includeEmpty: false }, (cell) => {
        if (cellDisplay(cell).trim() !== '') c++;
      });
    }
    counts.push({ r, c });
  }
  const max = counts.reduce((a, b) => Math.max(a, b.c), 0);
  if (max < 2) return 1;
  const hit = counts.find((x) => x.c === max);
  return hit ? hit.r : 1;
}

/**
 * Extract a sheet's structure + data snapshot.
 * Rows are kept when they contain at least one non-empty cell below the
 * header; trailing all-empty columns are trimmed away.
 */
function extractSheet(ws, meta) {
  const headerRow = meta.headerRow || detectHeaderRow(ws);
  let maxCol = 0;
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (n >= headerRow && row.cellCount > maxCol) maxCol = row.cellCount;
  });
  const headerRowObj = ws.getRow(headerRow);
  const rawCols = [];
  const colUpper = Math.max(maxCol, headerRowObj ? headerRowObj.cellCount : 0);
  for (let c = 1; c <= colUpper; c++) {
    const h = headerRowObj && c <= headerRowObj.cellCount ? cellDisplay(headerRowObj.getCell(c)).trim() : '';
    rawCols.push({ c, name: h });
  }

  const rowsExcel = [];
  const data = [];
  const rowAccents = [];
  const cellFills = [];

  for (let r = headerRow + 1; r <= (ws.rowCount || headerRow); r++) {
    const row = ws.findRow(r);
    if (!row) continue;
    const vals = new Array(rawCols.length).fill(null);
    let accent = null;
    const fillsRow = {};
    for (let ci = 0; ci < rawCols.length; ci++) {
      const cell = row.getCell(rawCols[ci].c);
      const t = cellDisplay(cell);
      if (t !== '') {
        vals[ci] = t;
      }
      const f = fillInfo(cell);
      if (f) {
        fillsRow[ci] = f;
        if (!accent) accent = f;
      }
    }
    // include the row even when valueless — appended empty rows anchor on an
    // empty-string cell so they persist in the file and stay editable
    rowsExcel.push(r);
    data.push(vals);
    rowAccents.push(accent);
    cellFills.push(Object.keys(fillsRow).length ? fillsRow : null);
  }

  // Trim trailing columns that have neither header text nor data.
  let lastUsed = -1;
  for (let ci = 0; ci < rawCols.length; ci++) {
    if (rawCols[ci].name || data.some((v) => v[ci] !== null)) lastUsed = ci;
  }
  const columns = rawCols
    .slice(0, lastUsed + 1)
    .map((cd, i) => ({ index: i, excelCol: cd.c, name: cd.name || `Column ${cd.c}` }));
  const trimmed = data.map((v) => v.slice(0, lastUsed + 1));
  const fillsTrim = cellFills.map((m) => {
    if (!m) return null;
    const o = {};
    for (const k of Object.keys(m)) {
      if (Number(k) <= lastUsed) o[k] = m[k];
    }
    return Object.keys(o).length ? o : null;
  });

  return {
    name: ws.name,
    headerRow,
    columns,
    rowCount: trimmed.length,
    data: trimmed,
    rowAccents,
    cellFills: fillsTrim,
    merges: sheetMerges(ws),
    rowsExcel,
  };
}

function refreshMeta(sheetIndex) {
  const meta = S.sheetsMeta[sheetIndex];
  const ws = S.wb.worksheets[meta.wsIndex];
  const ex = extractSheet(ws, meta);
  meta.columns = ex.columns;
  meta.rowsExcel = ex.rowsExcel;
  meta.rowCount = ex.rowCount;
}

function ensureMeta(sheetIndex) {
  const meta = S.sheetsMeta[sheetIndex];
  if (!meta.columns || !meta.rowsExcel) refreshMeta(sheetIndex);
  return meta;
}

function buildSnapshot() {
  if (!S) throw err('NO_WORKBOOK');
  const sheets = S.sheetsMeta.map((meta) => {
    const ex = extractSheet(S.wb.worksheets[meta.wsIndex], meta);
    meta.columns = ex.columns;
    meta.rowsExcel = ex.rowsExcel;
    meta.rowCount = ex.rowCount;
    return ex;
  });
  return {
    filePath: S.filePath,
    fileName: path.basename(S.filePath),
    sizeBytes: S.sizeBytes,
    mtimeMs: S.mtimeMs,
    sheets,
  };
}

/* ------------------------------------------------------------------ */
/* Open / reload / close / watch                                       */
/* ------------------------------------------------------------------ */

async function openWorkbook(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) throw err('INVALID_ARGS');
  closeWorkbook();
  let target = path.resolve(filePath.trim());
  const ext = path.extname(target).toLowerCase();
  if (!EXTS.includes(ext)) {
    throw err('BAD_TYPE', { detail: `Unsupported file type "${ext}". Cabinet Explorer opens .xlsx and .xlsm workbooks.` });
  }
  let st;
  try {
    st = await fsp.stat(target);
  } catch {
    throw err('FILE_MISSING', { detail: 'The file could not be found on disk.' });
  }
  if (!st.isFile()) throw err('FILE_MISSING', { detail: 'The selected path is not a file.' });
  if (st.size > MAX_SIZE) throw err('TOO_LARGE', { detail: 'The file exceeds the 250 MB safety limit.' });

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.readFile(target);
  } catch (e) {
    throw err('PARSE_FAILED', { detail: `The file could not be read as an Excel workbook. (${e && e.message ? e.message : e})` });
  }

  let cellCount = 0;
  for (const ws of wb.worksheets) {
    cellCount += (ws.rowCount || 0) * Math.max(ws.columnCount || 1, 1);
  }
  if (cellCount > MAX_CELLS) {
    throw err('TOO_LARGE', { detail: `The workbook has roughly ${cellCount.toLocaleString()} cells, above the 1.2M safety limit.` });
  }

  S = {
    filePath: target,
    wb,
    sheetsMeta: wb.worksheets.map((ws, wsIndex) => ({ wsIndex, name: ws.name })),
    mtimeMs: st.mtimeMs,
    sizeBytes: st.size,
    pending: [],
    watcher: null,
    onExternalChange: null,
  };
  for (const m of S.sheetsMeta) {
    m.headerRow = detectHeaderRow(wb.worksheets[m.wsIndex]);
  }
  const snapshot = buildSnapshot();
  startWatch();
  return snapshot;
}

async function reloadInternal() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(S.filePath);
  S.wb = wb;
  S.sheetsMeta = wb.worksheets.map((ws, wsIndex) => ({ wsIndex, name: ws.name }));
  for (const m of S.sheetsMeta) {
    m.headerRow = detectHeaderRow(wb.worksheets[m.wsIndex]);
    m.columns = null;
    m.rowsExcel = null;
  }
}

async function reloadWorkbook() {
  requireOpen();
  await reloadInternal();
  await refreshStat();
  S.pending = [];
  return buildSnapshot();
}

function closeWorkbook() {
  if (S) {
    try {
      if (S.watcher) S.watcher.close();
    } catch {
      /* noop */
    }
  }
  S = null;
}

function startWatch() {
  try {
    let timer = null;
    S.watcher = fs.watch(S.filePath, { persistent: false }, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const st = await fsp.stat(S.filePath);
          if (S && S.onExternalChange && st.mtimeMs !== S.mtimeMs) {
            S.onExternalChange();
          }
        } catch {
          /* file may be temporarily locked by a sync tool; ignore */
        }
      }, 700);
    });
    S.watcher.on('error', () => {
      /* watching can fail on exotic paths - degrade silently */
    });
  } catch {
    /* fs.watch unsupported for this path - degrade silently */
  }
}

function setOnExternalChange(fn) {
  if (S) S.onExternalChange = fn;
}

/* ------------------------------------------------------------------ */
/* Safety pipeline                                                     */
/* ------------------------------------------------------------------ */

function requireOpen() {
  if (!S) throw err('NO_WORKBOOK');
  return S;
}

function ctx(sheetIndex) {
  const S0 = requireOpen();
  const meta = S0.sheetsMeta[sheetIndex];
  if (!meta) throw err('INVALID_ARGS', { detail: 'Sheet index out of range.' });
  return { S0, meta, ws: S0.wb.worksheets[meta.wsIndex] };
}

async function refreshStat() {
  const st = await fsp.stat(S.filePath);
  S.mtimeMs = st.mtimeMs;
  S.sizeBytes = st.size;
}

async function assertNotLocked(fp) {
  for (let i = 0; i < 2; i++) {
    try {
      const fh = await fsp.open(fp, 'r+');
      await fh.close();
      return;
    } catch (e) {
      if (i === 1) {
        throw err('FILE_LOCKED', {
          detail: `The workbook appears to be open in Excel or another program (${e.code || e.message}). Close it and try again - your change is still safe in memory.`,
        });
      }
      await sleep(400);
    }
  }
}

async function assertNotExternallyChanged() {
  const st = await fsp.stat(S.filePath);
  if (st.mtimeMs !== S.mtimeMs || st.size !== S.sizeBytes) {
    throw err('EXTERNAL_CHANGE', {
      detail: 'The file changed outside the app after it was opened. Reload to see the latest data, or force-save to keep your change (the outside version will be backed up first).',
    });
  }
}

async function verifyPending(fp) {
  try {
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(fp);
    const mismatches = [];
    for (const rec of S.pending) {
      if (rec.kind !== 'cell') continue;
      const ws2 = wb2.worksheets[rec.sheetIndex];
      if (!ws2) {
        mismatches.push(`${rec.sheetName}: sheet missing`);
        continue;
      }
      const t = cellDisplay(ws2.getRow(rec.excelRow).getCell(rec.excelCol));
      if (t !== rec.newText) {
        mismatches.push(`${rec.sheetName}!${rec.addr}: expected "${cut(rec.newText, 40)}" but found "${cut(t, 40)}"`);
      }
    }
    return { ok: mismatches.length === 0, mismatches };
  } catch (e) {
    return { ok: false, mismatches: [`verification reload failed: ${e && e.message ? e.message : e}`] };
  }
}

function cut(s, n) {
  const t = String(s);
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

/**
 * Persist all pending changes with the full safety pipeline.
 * Returns { saved, snapshot, changes, backup }.
 */
async function saveWorkbook(opts = {}) {
  const S0 = requireOpen();
  if (!S0.pending.length) {
    return { saved: false, snapshot: buildSnapshot(), changes: [], backup: null };
  }
  await assertNotLocked(S0.filePath);
  if (!opts.force) await assertNotExternallyChanged();

  const settings = store.getSettings();
  let backupPath = null;
  if (settings && settings.backupsEnabled) {
    try {
      backupPath = await backup.createBackup(S0.filePath, {
        retention: settings.backupRetention || 20,
        dirOverride: settings.backupDir || '',
      });
    } catch (e) {
      throw err('BACKUP_FAILED', {
        detail: `Could not create the safety backup (${e && e.message ? e.message : e}). Nothing was written to the file.`,
      });
    }
  }

  const tmp = `${S0.filePath}.cabtmp-${process.pid}`;
  try {
    await S0.wb.xlsx.writeFile(tmp);
    const fh = await fsp.open(tmp, 'r+');
    try {
      await fh.sync();
    } finally {
      await fh.close();
    }
    let renamed = false;
    for (let i = 0; i < 4; i++) {
      try {
        await fsp.rename(tmp, S0.filePath);
        renamed = true;
        break;
      } catch (e) {
        if (i === 3) throw e;
        await sleep(250 * (i + 1));
      }
    }
    if (!renamed) throw new Error('rename failed');
  } catch (e) {
    fsp.unlink(tmp).catch(() => {});
    throw err('WRITE_FAILED', { detail: String(e && e.message ? e.message : e) });
  }

  const vres = await verifyPending(S0.filePath);
  if (!vres.ok) {
    if (backupPath) {
      await fsp.copyFile(backupPath, S0.filePath);
      await reloadInternal();
    }
    throw err('VERIFY_FAILED', {
      detail: vres.mismatches.join(' | ').slice(0, 500),
      restored: !!backupPath,
    });
  }

  await refreshStat();
  const changes = S0.pending.splice(0, S0.pending.length);
  audit.log(S0.filePath, {
    action: 'write',
    count: changes.length,
    changes: changes.map((c) => ({
      kind: c.kind,
      sheet: c.sheetName,
      addr: c.addr || null,
      column: c.colName || null,
      old: c.oldText !== undefined ? c.oldText : undefined,
      new: c.newText !== undefined ? c.newText : undefined,
    })),
    backup: backupPath,
  });
  return { saved: true, snapshot: buildSnapshot(), changes, backup: backupPath };
}

/* ------------------------------------------------------------------ */
/* Value writing rules                                                 */
/* ------------------------------------------------------------------ */

function validateValue(v) {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'string') throw err('INVALID_ARGS', { detail: 'Values must be text.' });
  if (v.length > 32767) throw err('VALUE_TOO_LONG', { detail: 'Value exceeds the 32767 character Excel limit.' });
  if (v.startsWith('=')) {
    throw err('FORMULA_REJECTED', {
      detail: 'Values starting with "=" are rejected for safety (they would be stored as formulas).',
    });
  }
  return v;
}

/** Write a value mirroring the existing cell type where sensible. */
function writeValue(cell, raw) {
  const value = validateValue(raw);
  const old = cell.value;
  if (value === '') {
    cell.value = null;
    return;
  }
  if (typeof old === 'number') {
    const n = Number(value);
    cell.value = Number.isFinite(n) ? n : value;
    return;
  }
  if (old instanceof Date) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      cell.value = d;
      return;
    }
    cell.value = value;
    return;
  }
  if ((old === null || old === undefined) && NUM_RE.test(value) && !/^0\d/.test(value)) {
    cell.value = Number(value);
    return;
  }
  cell.value = value;
}

function firstNonEmpty(arr) {
  for (const v of arr) if (v !== null && v !== '') return v;
  return null;
}

/* ------------------------------------------------------------------ */
/* Mutations                                                           */
/* ------------------------------------------------------------------ */

async function updateCell({ sheetIndex, rowIndex, colIndex, value, expectedOld }) {
  const { S0, meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  const excelRow = meta.rowsExcel[rowIndex];
  const col = meta.columns[colIndex];
  if (excelRow === undefined || !col) throw err('INVALID_ARGS', { detail: 'Cell position out of range.' });
  const raw = validateValue(value ?? '');

  const cell = ws.getRow(excelRow).getCell(col.excelCol);
  const m = mergeAt(sheetMerges(ws), excelRow, col.excelCol);
  if (m && !(m.r1 === excelRow && m.c1 === col.excelCol)) {
    throw err('MERGED_CELL', {
      detail: `Cell ${addr(col.excelCol, excelRow)} belongs to merged range ${addr(m.c1, m.r1)}:${addr(m.c2, m.r2)}. Edit the top-left cell instead.`,
    });
  }
  const oldText = cellDisplay(cell);
  if (expectedOld !== null && expectedOld !== undefined && expectedOld !== oldText) {
    throw err('CONFLICT', { current: oldText });
  }
  writeValue(cell, raw);
  const rec = {
    kind: 'cell',
    sheetIndex,
    sheetName: meta.name,
    rowIndex,
    colIndex,
    colName: col.name,
    excelRow,
    excelCol: col.excelCol,
    addr: addr(col.excelCol, excelRow),
    oldText,
    newText: cellDisplay(cell),
  };
  S0.pending.push(rec);
  return saveWorkbook();
}

function applyRowValues(ws, excelRow, meta, values) {
  if (!Array.isArray(values)) return;
  const row = ws.getRow(excelRow);
  for (let ci = 0; ci < Math.min(values.length, meta.columns.length); ci++) {
    const v = values[ci];
    if (v !== null && v !== undefined && v !== '') {
      writeValue(row.getCell(meta.columns[ci].excelCol), String(v));
    }
  }
  row.commit();
}

async function addRow({ sheetIndex, afterRowIndex = null, values = null }) {
  const { S0, meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  let excelAt;
  if (afterRowIndex === null || afterRowIndex === undefined) {
    excelAt = (meta.rowsExcel.length ? meta.rowsExcel[meta.rowsExcel.length - 1] : meta.headerRow) + 1;
  } else {
    const r = meta.rowsExcel[afterRowIndex];
    if (r === undefined) throw err('INVALID_ARGS', { detail: 'Row index out of range.' });
    excelAt = r + 1;
  }
  if (excelAt <= (ws.rowCount || 0)) {
    ws.spliceRows(excelAt, 0, []);
  }
  const hasContent = Array.isArray(values) && values.some((v) => v !== null && v !== undefined && v !== '');
  if (hasContent) {
    applyRowValues(ws, excelAt, meta, values);
  } else {
    // anchor the empty row with an empty-string cell so it survives save/load
    const firstCol = meta.columns.length ? meta.columns[0].excelCol : 1;
    const newRow = ws.getRow(excelAt);
    newRow.getCell(firstCol).value = '';
    newRow.commit();
  }
  const rec = {
    kind: 'rowAdd',
    sheetIndex,
    sheetName: meta.name,
    rowIndex: afterRowIndex === null ? meta.rowsExcel.length : afterRowIndex + 1,
    excelRow: excelAt,
    addr: addr(1, excelAt),
  };
  S0.pending.push(rec);
  return saveWorkbook();
}

async function deleteRow({ sheetIndex, rowIndex }) {
  const { S0, meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  const excelRow = meta.rowsExcel[rowIndex];
  if (excelRow === undefined) throw err('INVALID_ARGS', { detail: 'Row index out of range.' });
  const rowObj = ws.getRow(excelRow);
  const captured = meta.columns.map((col) => cellDisplay(rowObj.getCell(col.excelCol)));
  ws.spliceRows(excelRow, 1);
  const rec = {
    kind: 'rowDelete',
    sheetIndex,
    sheetName: meta.name,
    rowIndex,
    excelRow,
    values: captured,
    rowLabel: firstNonEmpty(captured),
  };
  S0.pending.push(rec);
  return saveWorkbook();
}

async function restoreRow({ sheetIndex, rowIndex, values }) {
  const { S0, meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  if (typeof rowIndex !== 'number' || rowIndex < 0) throw err('INVALID_ARGS');
  const excelAt =
    rowIndex >= meta.rowsExcel.length
      ? (meta.rowsExcel.length ? meta.rowsExcel[meta.rowsExcel.length - 1] : meta.headerRow) + 1
      : meta.rowsExcel[rowIndex];
  if (excelAt <= (ws.rowCount || 0)) {
    ws.spliceRows(excelAt, 0, []);
  }
  applyRowValues(ws, excelAt, meta, values || []);
  const rec = {
    kind: 'rowRestore',
    sheetIndex,
    sheetName: meta.name,
    excelRow: excelAt,
    addr: addr(1, excelAt),
  };
  S0.pending.push(rec);
  return saveWorkbook();
}

async function addColumn({ sheetIndex, name, afterColIndex = null }) {
  const { S0, meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  const cols = meta.columns;
  let excelAt;
  if (afterColIndex === null || afterColIndex === undefined) {
    excelAt = (cols.length ? cols[cols.length - 1].excelCol : 0) + 1;
  } else {
    const cc = cols[afterColIndex];
    if (!cc) throw err('INVALID_ARGS', { detail: 'Column index out of range.' });
    excelAt = cc.excelCol + 1;
  }
  if (excelAt <= (ws.columnCount || 0)) {
    ws.spliceColumns(excelAt, 0, []);
  }
  const nm = validateValue(name || '');
  ws.getRow(meta.headerRow).getCell(excelAt).value = nm || `Column ${excelAt}`;
  const rec = {
    kind: 'colAdd',
    sheetIndex,
    sheetName: meta.name,
    colIndex: afterColIndex === null ? cols.length : afterColIndex + 1,
    excelCol: excelAt,
    name: nm || `Column ${excelAt}`,
    addr: addr(excelAt, meta.headerRow),
  };
  S0.pending.push(rec);
  return saveWorkbook();
}

async function renameColumn({ sheetIndex, colIndex, name, expectedOld }) {
  const { S0, meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  const col = meta.columns[colIndex];
  if (!col) throw err('INVALID_ARGS', { detail: 'Column index out of range.' });
  const nm = validateValue(name);
  if (!nm) throw err('INVALID_ARGS', { detail: 'Column name cannot be empty.' });
  const hCell = ws.getRow(meta.headerRow).getCell(col.excelCol);
  const cur = cellDisplay(hCell).trim();
  if (expectedOld !== null && expectedOld !== undefined && cur !== expectedOld) {
    throw err('CONFLICT', { current: cur });
  }
  hCell.value = nm;
  const rec = {
    kind: 'colRename',
    sheetIndex,
    sheetName: meta.name,
    colIndex,
    colName: cur,
    excelRow: meta.headerRow,
    excelCol: col.excelCol,
    addr: addr(col.excelCol, meta.headerRow),
    oldText: cur,
    newText: nm,
  };
  S0.pending.push(rec);
  return saveWorkbook();
}

async function deleteColumn({ sheetIndex, colIndex }) {
  const { S0, meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  const col = meta.columns[colIndex];
  if (!col) throw err('INVALID_ARGS', { detail: 'Column index out of range.' });
  const values = [];
  for (const er of meta.rowsExcel) {
    values.push({ excelRow: er, text: cellDisplay(ws.getRow(er).getCell(col.excelCol)) });
  }
  ws.spliceColumns(col.excelCol, 1);
  const rec = {
    kind: 'colDelete',
    sheetIndex,
    sheetName: meta.name,
    colIndex,
    excelCol: col.excelCol,
    name: col.name,
    values,
  };
  S0.pending.push(rec);
  return saveWorkbook();
}

async function restoreColumn({ sheetIndex, excelCol, name, values }) {
  const { S0, meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  if (typeof excelCol !== 'number' || excelCol < 1) throw err('INVALID_ARGS');
  if (excelCol <= (ws.columnCount || 0)) {
    ws.spliceColumns(excelCol, 0, []);
  }
  ws.getRow(meta.headerRow).getCell(excelCol).value = name || `Column ${excelCol}`;
  if (Array.isArray(values)) {
    for (const v of values) {
      if (v && typeof v.excelRow === 'number' && v.text) {
        writeValue(ws.getRow(v.excelRow).getCell(excelCol), v.text);
      }
    }
  }
  const rec = {
    kind: 'colRestore',
    sheetIndex,
    sheetName: meta.name,
    excelCol,
    addr: addr(excelCol, meta.headerRow),
  };
  S0.pending.push(rec);
  return saveWorkbook();
}

/* ------------------------------------------------------------------ */
/* Find & replace                                                      */
/* ------------------------------------------------------------------ */

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildMatcher({ find, matchCase, wholeCell, regex }) {
  const needleStr = String(find ?? '');
  if (needleStr === '') throw err('INVALID_ARGS', { detail: 'Search text is empty.' });
  let re = null;
  if (regex) {
    try {
      re = new RegExp(needleStr, matchCase ? '' : 'i');
    } catch (e) {
      throw err('INVALID_ARGS', { detail: `Invalid regular expression: ${e && e.message ? e.message : e}` });
    }
  }
  const needle = matchCase ? needleStr : needleStr.toLowerCase();
  return (text) => {
    if (!text) return false;
    if (regex) {
      if (wholeCell) return new RegExp(`^(?:${needleStr})$`, matchCase ? '' : 'i').test(text);
      return re.test(text);
    }
    if (wholeCell) return (matchCase ? text : text.toLowerCase()) === needle;
    return matchCase ? text.includes(needleStr) : text.toLowerCase().includes(needle);
  };
}

function computeReplacement(text, { find, replace, matchCase, wholeCell, regex }) {
  const rep = String(replace ?? '');
  if (regex) {
    return text.replace(new RegExp(find, matchCase ? 'g' : 'gi'), rep);
  }
  if (wholeCell) return rep;
  if (matchCase) return text.split(find).join(rep);
  return text.replace(new RegExp(escapeRegExp(find), 'gi'), rep);
}

async function previewReplace({ sheetIndex = null, find, replace = '', matchCase = false, wholeCell = false, regex = false }) {
  requireOpen();
  const match = buildMatcher({ find, matchCase, wholeCell, regex });
  const out = [];
  let total = 0;
  const indices = sheetIndex === null || sheetIndex === undefined ? S.sheetsMeta.map((_, i) => i) : [sheetIndex];
  for (const si of indices) {
    const meta = ensureMeta(si);
    const ws = S.wb.worksheets[meta.wsIndex];
    for (let ri = 0; ri < meta.rowsExcel.length; ri++) {
      const rowObj = ws.getRow(meta.rowsExcel[ri]);
      for (let ci = 0; ci < meta.columns.length; ci++) {
        const col = meta.columns[ci];
        const t = cellDisplay(rowObj.getCell(col.excelCol));
        if (t && match(t)) {
          total++;
          if (out.length < REPLACE_PREVIEW_CAP) {
            out.push({
              sheetIndex: si,
              sheetName: meta.name,
              rowIndex: ri,
              colIndex: ci,
              colName: col.name,
              addr: addr(col.excelCol, meta.rowsExcel[ri]),
              old: t,
              new: computeReplacement(t, { find, replace, matchCase, wholeCell, regex }),
            });
          }
        }
      }
    }
  }
  return { total, changes: out, truncated: total > out.length };
}

async function commitReplace({ changes }) {
  const S0 = requireOpen();
  if (!Array.isArray(changes) || !changes.length) throw err('INVALID_ARGS', { detail: 'No changes to apply.' });
  if (changes.length > 20000) throw err('INVALID_ARGS', { detail: 'Too many changes in a single batch (max 20000).' });

  const applied = [];
  try {
    for (const ch of changes) {
      const meta = ensureMeta(ch.sheetIndex);
      const ws = S.wb.worksheets[meta.wsIndex];
      const excelRow = meta.rowsExcel[ch.rowIndex];
      const col = meta.columns[ch.colIndex];
      if (excelRow === undefined || !col) {
        throw err('CONFLICT', { current: '<position moved>' });
      }
      const cell = ws.getRow(excelRow).getCell(col.excelCol);
      const cur = cellDisplay(cell);
      if (cur !== ch.old) {
        throw err('CONFLICT', { current: cur });
      }
      const oldRaw = cell.value;
      writeValue(cell, ch.new);
      applied.push({
        kind: 'cell',
        sheetIndex: ch.sheetIndex,
        sheetName: meta.name,
        rowIndex: ch.rowIndex,
        colIndex: ch.colIndex,
        colName: col.name,
        excelRow,
        excelCol: col.excelCol,
        addr: ch.addr || addr(col.excelCol, excelRow),
        oldText: ch.old,
        newText: cellDisplay(cell),
        oldRaw,
      });
    }
  } catch (e) {
    // Transactional rollback of in-memory writes (disk untouched).
    for (const a of applied) {
      try {
        const ws = S.wb.worksheets[S.sheetsMeta[a.sheetIndex].wsIndex];
        ws.getRow(a.excelRow).getCell(a.excelCol).value = a.oldRaw === undefined ? null : a.oldRaw;
      } catch {
        /* best effort */
      }
    }
    throw e;
  }
  S0.pending.push(...applied);
  return saveWorkbook();
}

/* ------------------------------------------------------------------ */
/* CSV export                                                          */
/* ------------------------------------------------------------------ */

async function exportCsv(outPath, sheetIndex) {
  const { meta, ws } = ctx(sheetIndex);
  ensureMeta(sheetIndex);
  const esc = (s) => {
    const t = String(s ?? '');
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const lines = [meta.columns.map((c) => esc(c.name)).join(',')];
  for (const er of meta.rowsExcel) {
    const rowObj = ws.getRow(er);
    lines.push(meta.columns.map((col) => esc(cellDisplay(rowObj.getCell(col.excelCol)))).join(','));
  }
  const tmp = `${outPath}.cabtmp-${process.pid}`;
  await fsp.writeFile(tmp, `\uFEFF${lines.join('\r\n')}`, 'utf8');
  await fsp.rename(tmp, outPath);
  return outPath;
}

function getFilePath() {
  return S ? S.filePath : null;
}

/* store is required lazily at call time to avoid a load-order cycle */
const store = require('./store');

module.exports = {
  openWorkbook,
  reloadWorkbook,
  closeWorkbook,
  setOnExternalChange,
  updateCell,
  addRow,
  deleteRow,
  restoreRow,
  addColumn,
  renameColumn,
  deleteColumn,
  restoreColumn,
  previewReplace,
  commitReplace,
  exportCsv,
  saveWorkbook,
  buildSnapshot,
  getFilePath,
  // exported for tests
  _internal: { cellDisplay, detectHeaderRow, extractSheet, fillInfo, formatDate, parseRange, addr },
};
