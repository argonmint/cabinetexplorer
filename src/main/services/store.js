/**
 * Persistent app state: settings + recent-workbook history.
 * Both files are written atomically (temp file + rename) and are tolerant of
 * corruption (fall back to defaults instead of crashing the app).
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const paths = require('./paths');

const DEFAULT_SETTINGS = {
  language: 'en',
  theme: 'dark',
  gridFontSize: 13,
  backupsEnabled: true,
  backupRetention: 20,
  backupDir: '',
  showFillColors: true,
};

let settings = null;
let history = null;

async function readJson(file, fallback) {
  try {
    const text = await fsp.readFile(file, 'utf8');
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(file, obj) {
  paths.ensureDir(path.dirname(file));
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fsp.writeFile(tmp, JSON.stringify(obj, null, 2), 'utf8');
  try {
    await fsp.rename(tmp, file);
  } catch (e) {
    try { await fsp.unlink(tmp); } catch { /* noop */ }
    throw e;
  }
}

async function init() {
  const storedSettings = await readJson(paths.settingsFile(), {});
  settings = { ...DEFAULT_SETTINGS, ...(storedSettings || {}) };
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (!(key in settings)) settings[key] = DEFAULT_SETTINGS[key];
  }
  const storedHistory = await readJson(paths.historyFile(), { entries: [] });
  history = storedHistory && Array.isArray(storedHistory.entries) ? storedHistory : { entries: [] };
}

function getSettings() {
  return settings;
}

async function setSettings(patch) {
  const allowed = Object.keys(DEFAULT_SETTINGS);
  const next = { ...settings };
  for (const k of Object.keys(patch || {})) {
    if (allowed.includes(k)) next[k] = patch[k];
  }
  settings = next;
  await writeJsonAtomic(paths.settingsFile(), settings);
  return settings;
}

function getHistory() {
  return history;
}

async function addHistory(entry) {
  const key = String(entry.path).toLowerCase();
  const idx = history.entries.findIndex((e) => String(e.path).toLowerCase() === key);
  let merged;
  if (idx >= 0) {
    const prev = history.entries.splice(idx, 1)[0];
    merged = { ...prev, ...entry, lastOpened: Date.now(), openedCount: (prev.openedCount || 1) + 1, pinned: !!prev.pinned };
  } else {
    merged = { ...entry, lastOpened: Date.now(), openedCount: 1, pinned: false };
  }
  history.entries.unshift(merged);
  if (history.entries.length > 80) {
    const pinned = history.entries.filter((e) => e.pinned);
    const rest = history.entries.filter((e) => !e.pinned).slice(0, 80 - pinned.length);
    history.entries = [...pinned, ...rest].sort(
      (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.lastOpened - a.lastOpened
    );
  }
  await writeJsonAtomic(paths.historyFile(), history);
  return history;
}

async function removeHistory(p) {
  const key = String(p).toLowerCase();
  history.entries = history.entries.filter((e) => String(e.path).toLowerCase() !== key);
  await writeJsonAtomic(paths.historyFile(), history);
  return history;
}

async function clearHistory(keepPinned) {
  history.entries = keepPinned ? history.entries.filter((e) => e.pinned) : [];
  await writeJsonAtomic(paths.historyFile(), history);
  return history;
}

async function pinHistory(p, pinned) {
  const key = String(p).toLowerCase();
  const entry = history.entries.find((e) => String(e.path).toLowerCase() === key);
  if (entry) entry.pinned = !!pinned;
  await writeJsonAtomic(paths.historyFile(), history);
  return history;
}

module.exports = { init, getSettings, setSettings, getHistory, addHistory, removeHistory, clearHistory, pinHistory };
