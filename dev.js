/**
 * Cabinet Explorer - development orchestrator.
 * Starts the Vite dev server, waits for it to be reachable, then launches
 * Electron with VITE_DEV_SERVER_URL set. Works on Windows, macOS and Linux.
 */
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const electron = require('electron');

const ROOT = __dirname;
const VITE_URL = 'http://127.0.0.1:5173';
const viteJs = require('path').resolve(__dirname, 'node_modules/vite/bin/vite.js');

let viteProc = null;
let electronProc = null;
let shuttingDown = false;

function pipe(child, tag) {
  child.stdout && child.stdout.on('data', (d) => process.stdout.write(`[${tag}] ${d}`));
  child.stderr && child.stderr.on('data', (d) => process.stderr.write(`[${tag}] ${d}`));
}

function poll(url, timeoutMs = 90000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) return resolve();
        retry();
      });
      req.on('error', retry);
      req.setTimeout(2000, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) return reject(new Error('Vite dev server did not start in time.'));
      setTimeout(attempt, 350);
    };
    attempt();
  });
}

function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  try { viteProc && viteProc.kill(); } catch { /* noop */ }
  try { electronProc && electronProc.kill(); } catch { /* noop */ }
  process.exit(code);
}

async function main() {
  viteProc = spawn(process.execPath, [viteJs, '--config', path.join(ROOT, 'vite.config.ts'), '--host', '127.0.0.1'], {
    cwd: ROOT,
    env: process.env,
  });
  pipe(viteProc, 'vite');
  viteProc.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[dev] Vite exited unexpectedly (code ${code}).`);
      shutdown(code ?? 1);
    }
  });

  await poll(VITE_URL);
  console.log('[dev] Renderer dev server is up, launching Electron...');

  electronProc = spawn(electron, ['.'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, VITE_DEV_SERVER_URL: VITE_URL },
  });
  electronProc.on('exit', (code) => shutdown(code ?? 0));
  electronProc.on('error', (e) => {
    console.error('[dev] Failed to launch Electron:', e);
    shutdown(1);
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

main().catch((e) => {
  console.error('[dev]', e);
  shutdown(1);
});
