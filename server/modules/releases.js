import { readFileSync } from 'node:fs';
import { PLATFORM_VERSION, RELEASES } from '../../shared/releases.js';
import { requirementInfo } from './requirements.js';
const read = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
};
export function deploymentInfo({
  build = read(new URL('../build-info.json', import.meta.url)),
  deploy = read(new URL('../deploy-info.json', import.meta.url)),
  environment = process.env.NODE_ENV || 'development',
} = {}) {
  const valid =
    build &&
    /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(build.version) &&
    /^[a-f0-9]{40}$/.test(build.commit || '') &&
    Number.isFinite(Date.parse(build.builtAt)) &&
    typeof build.buildId === 'string';
  if (!valid)
    return {
      version: null,
      buildId: null,
      commit: null,
      builtAt: null,
      deployedAt: null,
      ref: null,
      environment,
      status: 'unknown',
      synchronized: false,
    };
  const deployed =
    deploy?.buildId === build.buildId &&
    deploy?.commit === build.commit &&
    Number.isFinite(Date.parse(deploy.deployedAt));
  const compatible = build.version === PLATFORM_VERSION;
  return {
    version: build.version,
    buildId: build.buildId,
    commit: build.commit,
    ref: build.ref || null,
    builtAt: build.builtAt,
    deployedAt: deployed ? deploy.deployedAt : null,
    environment,
    status:
      !compatible || (deploy && !deployed) ? 'divergent' : deployed ? 'deployed' : 'build-only',
    synchronized: compatible && (environment !== 'production' || deployed) && !build.dirty,
    dirty: !!build.dirty,
    previous: deployed ? deploy.previous || null : null,
  };
}
export function publicReleaseInfo() {
  const { previous, ref, ...info } = deploymentInfo();
  return {
    ...info,
    commit: info.commit?.slice(0, 12) || null,
    history: RELEASES.map(({ version, date, title, changes }) => ({
      version,
      date,
      title,
      summary: changes[0] || title,
    })),
  };
}
export function releaseInfo() {
  return { ...deploymentInfo(), history: RELEASES };
}
export function adminReleaseInfo() {
  return { ...releaseInfo(), requirements: requirementInfo() };
}
