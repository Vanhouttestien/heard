import { spawnSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sttPort = process.env.STT_PORT || '9180';
const sttHealthUrl = `http://127.0.0.1:${sttPort}/health`;
const sttPython = process.env.HEARD_STT_PYTHON || join(homedir(), '.local/share/heard-stt-venv/bin/python');
const sttScript = join(root, 'scripts', 'stt-server.py');

for (const dir of ['server', 'client']) {
  const cwd = join(root, dir);
  if (!existsSync(join(cwd, 'node_modules'))) {
    console.log(`[heard] Installing ${dir} dependencies...`);
    const install = spawnSync('npm', ['install'], { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
    if (install.status !== 0) process.exit(install.status ?? 1);
  }
}

const children = [];
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(code), 300).unref();
}

function pipeOutput(child, name, color) {
  const prefix = `${color}[${name}]\x1b[0m `;
  for (const stream of [child.stdout, child.stderr]) {
    let buffer = '';
    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) process.stdout.write(prefix + line + '\n');
    });
    stream.on('end', () => { if (buffer) process.stdout.write(prefix + buffer + '\n'); });
  }
}

async function isSttRunning() {
  try {
    const res = await fetch(sttHealthUrl, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function startStt() {
  if (await isSttRunning()) {
    console.log(`[heard] Local STT already listening at ${sttHealthUrl}`);
    return;
  }
  if (!existsSync(sttPython) || !existsSync(sttScript)) {
    console.log('[heard] Local STT not installed; skipping (see README.md)');
    return;
  }
  console.log(`[heard] Starting local STT (${sttHealthUrl})...`);
  const child = spawn(sttPython, [sttScript], {
    env: { ...process.env, HF_HUB_DISABLE_XET: process.env.HF_HUB_DISABLE_XET || '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  pipeOutput(child, 'stt', '\x1b[33m');
  child.on('exit', (code) => {
    if (!stopping) console.log(`[heard] stt exited with code ${code}`);
  });
}

await startStt();

for (const [name, color] of [['server', '\x1b[36m'], ['client', '\x1b[35m']]) {
  const child = spawn('npm', ['run', 'dev'], {
    cwd: join(root, name),
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
    env: { ...process.env, FORCE_COLOR: '1' },
  });
  children.push(child);
  pipeOutput(child, name, color);
  child.on('exit', (code) => {
    if (!stopping) {
      console.log(`[heard] ${name} exited with code ${code}`);
    }
    stop(stopping ? 0 : (code ?? 0));
  });
}

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => stop(0));
console.log('[heard] Starting server (http://localhost:3001) and client (http://localhost:5173)');
console.log('[heard] Press Ctrl+C to stop started services.');
