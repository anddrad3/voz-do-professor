// Run in an extracted release before switching current. Never stamp an old folder again.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const build = JSON.parse(readFileSync('server/build-info.json', 'utf8'));
if (!build.buildId || !/^[a-f0-9]{40}$/.test(build.commit) || build.dirty)
  throw new Error('Deploy exige build de commit limpo e identificado.');
if (existsSync('server/deploy-info.json'))
  throw new Error('Release já identificado; use nova pasta.');
const previous =
  process.env.PREVIOUS_RELEASE_VERSION && process.env.PREVIOUS_RELEASE_COMMIT
    ? {
        version: process.env.PREVIOUS_RELEASE_VERSION,
        commit: process.env.PREVIOUS_RELEASE_COMMIT,
        databaseRollback: 'manual-after-compatibility-check',
      }
    : null;
const manifest = {
  schema: 1,
  version: build.version,
  buildId: build.buildId,
  commit: build.commit,
  deployedAt: new Date().toISOString(),
  environment: 'production',
  hosting: 'alwaysdata',
  previous,
};
writeFileSync('server/deploy-info.json', JSON.stringify(manifest, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify(manifest));
