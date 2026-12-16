import { readFileSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';
import { base32, totp } from './totp.js';

export function loadMemberMfaKey() {
  const path = process.env.MEMBER_MFA_KEY_PATH;
  if (!path) return null;
  const candidate = resolve(path);
  for (const dir of ['public', 'dist']) {
    const rel = relative(resolve(dir), candidate);
    if (!rel || (!rel.startsWith('..') && !isAbsolute(rel)))
      throw Error('Chave MFA deve ficar fora da pasta pública.');
  }
  const key = readFileSync(candidate);
  if (key.length !== 32) throw Error('Chave MFA inválida.');
  return key;
}
export function memberMfa(db, key) {
  const encrypt = (id, secret) => {
    const iv = randomBytes(12),
      c = createCipheriv('aes-256-gcm', key, iv);
    c.setAAD(Buffer.from('VDP-member-mfa:' + id));
    return Buffer.concat([iv, c.update(secret), c.final(), c.getAuthTag()]).toString('base64url');
  };
  const decrypt = (id, value) => {
    const raw = Buffer.from(value, 'base64url'),
      c = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
    c.setAAD(Buffer.from('VDP-member-mfa:' + id));
    c.setAuthTag(raw.subarray(-16));
    return Buffer.concat([c.update(raw.subarray(12, -16)), c.final()]).toString();
  };
  function matchingStep(secret, code, last = -1) {
    if (!/^\d{6}$/.test(code || '')) return null;
    const now = Math.floor(Date.now() / 30000);
    for (const step of [now, now - 1, now + 1])
      if (step > last && timingSafeEqual(Buffer.from(code), Buffer.from(totp(secret, step))))
        return step;
    return null;
  }
  return {
    available: !!key,
    start(member) {
      if (!key)
        throw Object.assign(Error('MFA aguarda configuração privada do servidor.'), {
          status: 503,
        });
      if (member.mfa_secret) throw Object.assign(Error('MFA já ativado.'), { status: 409 });
      const secret = base32(randomBytes(20));
      db.prepare(
        'INSERT INTO member_mfa_pending VALUES(?,?,?) ON CONFLICT(member_id) DO UPDATE SET secret=excluded.secret,expires=excluded.expires',
      ).run(member.id, encrypt(member.id, secret), Date.now() + 5 * 60000);
      return {
        secret,
        uri: `otpauth://totp/Voz%20do%20Professor:${encodeURIComponent(member.username)}?secret=${secret}&issuer=Voz%20do%20Professor&algorithm=SHA1&digits=6&period=30`,
      };
    },
    confirm(member, code) {
      if (!key || member.mfa_secret) return false;
      const pending = db
        .prepare('SELECT * FROM member_mfa_pending WHERE member_id=? AND expires>?')
        .get(member.id, Date.now());
      if (!pending) return false;
      const step = matchingStep(decrypt(member.id, pending.secret), code);
      if (step === null) return false;
      db.prepare('UPDATE members SET mfa_secret=?,mfa_last_step=? WHERE id=?').run(
        pending.secret,
        step,
        member.id,
      );
      db.prepare('DELETE FROM member_mfa_pending WHERE member_id=?').run(member.id);
      return true;
    },
    consume(member, code) {
      if (!key || !member.mfa_secret) return false;
      const step = matchingStep(decrypt(member.id, member.mfa_secret), code, member.mfa_last_step);
      if (step === null) return false;
      return (
        db
          .prepare('UPDATE members SET mfa_last_step=? WHERE id=? AND mfa_last_step<?')
          .run(step, member.id, step).changes === 1
      );
    },
  };
}
