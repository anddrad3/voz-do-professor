import { readFileSync } from 'node:fs';
import { createPublicKey } from 'node:crypto';
import { z } from 'zod';
import { hash } from '../security.js';
import { b64, keyBackupSchema } from './member-contracts.js';
import { loadMemberMfaKey } from './member-mfa.js';
import { settings, setFeatures } from './settings.js';

const marker = 'launch-japanese-v1';
const modules = ['members', 'agent', 'academic', 'archive', 'knowledge'];

// Executado apenas no processo HTTP, após a cópia pré-migração e antes dos timers.
export function launchJapanese(db) {
  if (process.env.JAPANESE_LAUNCH !== 'true') return false;
  if (!loadMemberMfaKey() || !db.prepare('SELECT 1 FROM admin_factors LIMIT 1').get())
    throw Error('Ativação japonesa requer MFA da gestão e chave privada de membros.');
  db.exec('BEGIN IMMEDIATE');
  try {
    const get = db.prepare('SELECT value FROM metadata WHERE key=?');
    if (get.get(marker)) {
      db.exec('COMMIT');
      return false;
    }
    const features = settings(db).features;
    const saved = JSON.parse(get.get('site-settings-v2')?.value || '{}').features || {};
    if (!Object.values(features).some(Boolean))
      throw Error('Portal desativado. Revise a implantação.');
    for (const key of modules) if (!Object.hasOwn(saved, key)) features[key] = true;
    const inboxFile = process.env.JAPANESE_INBOX_SETUP;
    if (inboxFile && !get.get('owner-inbox-key')) {
      const inbox = z
        .object({ publicKey: b64(120, 124), backup: keyBackupSchema })
        .strict()
        .parse(JSON.parse(readFileSync(inboxFile, 'utf8')));
      const key = createPublicKey({
        key: Buffer.from(inbox.publicKey, 'base64url'),
        type: 'spki',
        format: 'der',
      });
      if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1')
        throw Error('Chave de moderação inválida.');
      db.prepare("INSERT INTO metadata(key,value) VALUES('owner-inbox-key',?)").run(
        JSON.stringify({ ...inbox, keyId: hash(inbox.publicKey) }),
      );
    }
    setFeatures(db, features);
    db.prepare('INSERT INTO metadata(key,value) VALUES(?,?)').run(marker, new Date().toISOString());
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
