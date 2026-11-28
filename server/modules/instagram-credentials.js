import { readFileSync, writeFileSync, mkdirSync, renameSync, unlinkSync, chmodSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';

const DAY = 86400000;
const valid = (v) =>
  v &&
  typeof v.token === 'string' &&
  /^[A-Za-z0-9_.|-]{20,4096}$/.test(v.token) &&
  /^\d{1,40}$/.test(v.userId) &&
  Number.isFinite(v.issuedAt) &&
  (!v.mode || ['instagram', 'unified'].includes(v.mode)) &&
  ((v.mode === 'unified' &&
    v.expiresAt === null &&
    /^\d{1,40}$/.test(v.businessId) &&
    /^\d{1,40}$/.test(v.configId)) ||
    (Number.isFinite(v.expiresAt) && v.expiresAt > v.issuedAt));

// This file must live outside the static tree and the release folders, so rotation survives deploys.
export function createInstagramCredentials({
  path = process.env.INSTAGRAM_CREDENTIALS_PATH,
  clock = () => Date.now(),
  fetcher = fetch,
} = {}) {
  const file = path ? resolve(path) : null;
  let value = null,
    invalid = false,
    busy = false;
  if (file) {
    try {
      value = JSON.parse(readFileSync(file, 'utf8'));
      if (!valid(value)) {
        value = null;
        invalid = true;
      }
    } catch (e) {
      invalid = e.code !== 'ENOENT';
    }
  }
  function save(next) {
    if (!file || !valid(next)) throw new Error('Configuração privada do Instagram inválida.');
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const temp = `${file}.${randomBytes(8).toString('hex')}.tmp`;
    try {
      writeFileSync(temp, JSON.stringify(next), { mode: 0o600, flag: 'wx' });
      chmodSync(temp, 0o600);
      renameSync(temp, file);
    } finally {
      try {
        unlinkSync(temp);
      } catch {}
    }
    value = next;
    invalid = false;
  }
  async function refresh() {
    const at = clock();
    if (
      busy ||
      !value ||
      value.revoked ||
      value.mode === 'unified' ||
      value.expiresAt <= at ||
      value.issuedAt + DAY > at ||
      value.expiresAt - at > 7 * DAY ||
      (value.nextAttemptAt || 0) > at
    )
      return false;
    busy = true;
    try {
      // Persist the retry window before I/O; a restart cannot create a refresh loop.
      save({ ...value, nextAttemptAt: at + 6 * 3600000 });
      const url = new URL('https://graph.instagram.com/refresh_access_token');
      url.searchParams.set('grant_type', 'ig_refresh_token');
      url.searchParams.set('access_token', value.token);
      const response = await fetcher(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
      });
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 20000) throw new Error('Resposta inválida.');
        chunks.push(chunk);
      }
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const duration = Number(data.expires_in);
      if (
        !response.ok ||
        data.error ||
        !Number.isFinite(duration) ||
        duration < DAY / 1000 ||
        duration > (90 * DAY) / 1000
      )
        throw new Error('Autorização não renovada.');
      save({
        token: data.access_token,
        userId: value.userId,
        issuedAt: at,
        expiresAt: at + duration * 1000,
        lastRefreshedAt: at,
        nextAttemptAt: 0,
        refreshFailed: false,
      });
      return true;
    } catch {
      // Never log response bodies, URLs, tokens, or the provider's error text.
      if (value) {
        value = { ...value, refreshFailed: true, nextAttemptAt: at + 6 * 3600000 };
        try {
          save(value);
        } catch {}
      }
      return false;
    } finally {
      busy = false;
    }
  }
  return {
    get: () =>
      value && !value.revoked && (value.expiresAt === null || value.expiresAt > clock())
        ? { token: value.token, userId: value.userId, mode: value.mode || 'instagram' }
        : null,
    install: ({ token, userId, expiresIn, mode = 'instagram', businessId, configId }) => {
      const duration = Number(expiresIn);
      const permanent = mode === 'unified' && expiresIn === 0;
      if (!permanent && (!Number.isFinite(duration) || duration < 86400 || duration > 90 * 86400))
        throw new Error('Informe a validade real do token de longa duração.');
      save({
        token,
        userId,
        mode,
        businessId,
        configId,
        issuedAt: clock(),
        expiresAt: permanent ? null : clock() + duration * 1000,
      });
    },
    revoke: () => {
      if (value) {
        // Stop this process even if the private filesystem cannot persist the revocation.
        value = { ...value, revoked: true };
        save(value);
      }
    },
    refresh,
    status: () => ({
      managed: !!file,
      state: invalid
        ? 'invalid'
        : !value
          ? 'missing'
          : value.revoked
            ? 'revoked'
            : value.expiresAt !== null && value.expiresAt <= clock()
              ? 'expired'
              : value.refreshFailed
                ? 'refresh-failed'
                : 'valid',
      mode: value?.mode || 'instagram',
      expiresAt: value?.expiresAt ? new Date(value.expiresAt).toISOString() : null,
      lastRefreshedAt: value?.lastRefreshedAt
        ? new Date(value.lastRefreshedAt).toISOString()
        : null,
      nextAttemptAt: value?.nextAttemptAt ? new Date(value.nextAttemptAt).toISOString() : null,
    }),
  };
}
