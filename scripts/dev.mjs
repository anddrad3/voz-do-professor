import { spawn } from 'node:child_process';
const env = {
  ...process.env,
  NODE_ENV: 'development',
  DATABASE_PATH: process.env.DATABASE_PATH || 'data/demo-v2.sqlite',
  DEMO_MODE: process.env.DEMO_MODE ?? 'true',
};
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
if (!env.MEMBER_MFA_KEY_PATH && env.DEMO_MODE === 'true') {
  const folder = join(homedir(), '.voz-professor-demo');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  env.MEMBER_MFA_KEY_PATH = join(folder, 'local.bin');
  try {
    writeFileSync(env.MEMBER_MFA_KEY_PATH, randomBytes(32), { mode: 0o600, flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
}
const children = [
  spawn(process.execPath, ['--watch', 'server/index.js'], { stdio: 'inherit', env }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit', env }),
];
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    children.forEach((p) => p.kill());
    process.exit(0);
  });
for (const child of children)
  child.on('exit', (code) => {
    if (code) {
      children.forEach((p) => p.kill());
      process.exit(code);
    }
  });
