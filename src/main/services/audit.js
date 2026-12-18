/**
 * Append-only audit trail per workbook, stored as JSONL under the user data
 * directory. One line per committed change batch. Never crashes the app:
 * logging failures are swallowed.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const paths = require('./paths');

function fileFor(workbookPath) {
  const hash = crypto
    .createHash('sha256')
    .update(String(workbookPath).toLowerCase())
    .digest('hex')
    .slice(0, 16);
  return path.join(paths.auditDir(), `audit-${hash}.jsonl`);
}

async function log(workbookPath, entry) {
  try {
    const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n';
    await fsp.appendFile(fileFor(workbookPath), line, 'utf8');
  } catch {
    /* audit must never break the write path */
  }
}

async function readLast(workbookPath, limit = 200) {
  try {
    const text = await fsp.readFile(fileFor(workbookPath), 'utf8');
    const lines = text.split('\n').filter(Boolean);
    return lines.slice(-Math.max(1, limit)).map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return { ts: null, action: 'unreadable', raw: l.slice(0, 200) };
      }
    }).reverse();
  } catch {
    return [];
  }
}

function auditFileFor(workbookPath) {
  return fileFor(workbookPath);
}

module.exports = { log, readLast, auditFileFor, fs, fsp };
