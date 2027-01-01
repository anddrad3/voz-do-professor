import {createPrivateKey, createPublicKey} from 'node:crypto';
import {hash} from '../security.js';
import {openPrivate} from '../../shared/private-vault.js';

export function inbox(db) {
  const configured = process.env.VDP_MODERATION_KEY;
  if (!configured) return null;
  const key = createPrivateKey({key:Buffer.from(configured,'base64url'),format:'der',type:'pkcs8'});
  if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw Error('Chave inválida.');
  const publicKey = createPublicKey(key).export({format:'der',type:'spki'}).toString('base64url');
  const keyId = hash(publicKey);
  const pin = db.prepare("SELECT value FROM metadata WHERE key='moderation-v2-id'").get();
  if (pin && pin.value !== keyId) throw Error('Mudança de chave bloqueada.');
  if (!pin) {
    if (db.prepare("SELECT 1 FROM member_submissions WHERE status='pending' OR coalesce(envelope,'null')!='null' LIMIT 1").get())
      throw Error('Migração necessária. Preserve a fila.');
    db.prepare("INSERT INTO metadata VALUES('moderation-v2-id',?)").run(keyId);
  }
  return {keyId,publicKey,key};
}

export async function openSubmission(identity, member, id, envelope, schema) {
  try {
    const key = identity.key.toCryptoKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
    const data = schema.parse(await openPrivate(envelope,key,'submission:'+member+':'+id+':'+identity.keyId));
    if (data.anonymous) data.author='';
    return data;
  } catch {
    throw Object.assign(Error('Não foi possível validar o relato.'),{status:400});
  }
}

export function auditInbox(db,actor,id,action) {
  db.prepare('INSERT INTO member_security_events(member_id,event,created_at) VALUES(NULL,?,?)')
    .run(JSON.stringify(['moderation-v2',actor,id,action]),Date.now());
}
