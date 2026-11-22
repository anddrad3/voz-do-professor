import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PLATFORM_VERSION } from '../shared/releases.js';
let commit = null;
try {
  commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
} catch {}
const git = (...args) => {
  try {
    return execFileSync('git', args, { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
};
const builtAt = new Date().toISOString();
const manifest = {
  schema: 1,
  version: PLATFORM_VERSION,
  commit,
  ref: git('branch', '--show-current'),
  builtAt,
  dirty: Boolean(git('status', '--porcelain')),
  buildId: `${PLATFORM_VERSION}-${(commit || 'local').slice(0, 8)}-${createHash('sha256').update(builtAt).digest('hex').slice(0, 8)}`,
};
writeFileSync('server/build-info.json', JSON.stringify(manifest, null, 2) + '\n');
console.log(`Build ${manifest.buildId}${manifest.dirty ? ' · alterações locais' : ''}`);
