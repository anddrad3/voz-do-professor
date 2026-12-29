import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PLATFORM_VERSION, RELEASES } from '../shared/releases.js';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
if (
  [pkg.version, lock.version, lock.packages[''].version, RELEASES[0].version].some(
    (version) => version !== PLATFORM_VERSION,
  ) ||
  RELEASES.slice(1).some(({ version }) => version === PLATFORM_VERSION)
) {
  throw new Error('Confira a versão do portal em package.json, package-lock.json e shared/releases.js.');
}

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
