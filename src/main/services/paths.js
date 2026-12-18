/**
 * Centralised path management for app data (settings, history, audit logs).
 */
const { app } = require('electron');
const path = require('path');
const fs = require('fs');

function userDataDir() {
  return app.getPath('userData');
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function settingsFile() {
  return path.join(userDataDir(), 'settings.json');
}

function historyFile() {
  return path.join(userDataDir(), 'history.json');
}

function auditDir() {
  return ensureDir(path.join(userDataDir(), 'audit'));
}

module.exports = { userDataDir, ensureDir, settingsFile, historyFile, auditDir };
