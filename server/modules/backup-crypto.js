import {
  generateKeyPairSync,
  createPublicKey,
  createPrivateKey,
  diffieHellman,
  hkdfSync,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from 'node:crypto';
const CONTEXT = Buffer.from('VozDoProfessor/backup/v1/X25519-HKDF-SHA256-AES-256-GCM');
function x25519(key) {
  if (key.asymmetricKeyType !== 'x25519') throw new Error('Chave X25519 obrigatória.');
  return key;
}
export function encryptBackup(plaintext, recipientPem) {
  const recipient = x25519(createPublicKey(recipientPem));
  const pair = generateKeyPairSync('x25519');
  const salt = randomBytes(32),
    iv = randomBytes(12);
  const secret = diffieHellman({ privateKey: pair.privateKey, publicKey: recipient });
  const key = Buffer.from(hkdfSync('sha256', secret, salt, CONTEXT, 32));
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(CONTEXT);
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    return Buffer.from(
      JSON.stringify({
        version: 1,
        ephemeral: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
        data: encrypted.toString('base64'),
      }),
    );
  } finally {
    secret.fill(0);
    key.fill(0);
  }
}
export function decryptBackup(envelope, privatePem) {
  if (envelope.length > 48 * 1024 * 1024) throw new Error('Backup excede limite.');
  const item = JSON.parse(envelope.toString());
  if (item.version !== 1) throw new Error('Formato desconhecido.');
  const decode = (k) => Buffer.from(item[k], 'base64');
  const salt = decode('salt'),
    iv = decode('iv'),
    tag = decode('tag');
  if (salt.length !== 32 || iv.length !== 12 || tag.length !== 16)
    throw new Error('Envelope inválido.');
  const secret = diffieHellman({
    privateKey: x25519(createPrivateKey(privatePem)),
    publicKey: x25519(createPublicKey({ key: decode('ephemeral'), type: 'spki', format: 'der' })),
  });
  const key = Buffer.from(hkdfSync('sha256', secret, salt, CONTEXT, 32));
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(CONTEXT);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(decode('data')), decipher.final()]);
  } finally {
    secret.fill(0);
    key.fill(0);
  }
}
