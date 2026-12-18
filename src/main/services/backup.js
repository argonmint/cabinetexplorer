/**
 * Timestamped safety backups taken before every write to a workbook.
 * Layout: <fileDir>/_backups/<basename-without-ext>/<basename>_<stamp>.<ext>
 * or a user-configured root directory. Old backups are pruned automatically.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

function pad(n) {
  return String(n).padStart(2, '0');
}

function timestamp(d = new Date()) {
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}` +
    `-${String(d.getMilliseconds()).padStart(3, '0')}`
  );
}

function baseNameOf(filePath) {
  return path.basename(filePath).replace(/\.(xlsx|xlsm)$/i, '');
}

function extOf(filePath) {
  const m = /\.(xlsx|xlsm)$/i.exec(filePath);
  return m ? m[1].toLowerCase() : 'xlsx';
}

function backupDirFor(filePath, dirOverride) {
  const root =
    typeof dirOverride === 'string' && dirOverride.trim()
      ? dirOverride.trim()
      : path.join(path.dirname(filePath), '_backups');
  return path.join(root, baseNameOf(filePath));
}

async function createBackup(filePath, { retention = 20, dirOverride = '' } = {}) {
  const dir = backupDirFor(filePath, dirOverride);
  await fsp.mkdir(dir, { recursive: true });
  const ext = extOf(filePath);
  let target;
  let attempt = 0;
  do {
    const suffix = attempt === 0 ? '' : `-${attempt + 1}`;
    target = path.join(dir, `${baseNameOf(filePath)}_${timestamp()}${suffix}.${ext}`);
    attempt++;
  } while (fs.existsSync(target) && attempt < 50);
  await fsp.copyFile(filePath, target);
  await prune(dir, retention);
  return target;
}

async function prune(dir, retention) {
  const keep = Math.max(1, Number(retention) || 20);
  let files;
  try {
    files = await fsp.readdir(dir);
  } catch {
    return;
  }
  files = files
    .filter((f) => /\.(xlsx|xlsm)$/i.test(f))
    .sort(); // timestamp embedded in name => lexical order is chronological
  while (files.length > keep) {
    const oldest = files.shift();
    try {
      await fsp.unlink(path.join(dir, oldest));
    } catch {
      /* best effort */
    }
  }
}

async function listBackups(filePath, dirOverride) {
  try {
    const dir = backupDirFor(filePath, dirOverride);
    const files = await fsp.readdir(dir);
    return files.filter((f) => /\.(xlsx|xlsm)$/i.test(f)).sort().reverse().map((f) => path.join(dir, f));
  } catch {
    return [];
  }
}

module.exports = { createBackup, listBackups, backupDirFor, timestamp };
