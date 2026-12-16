// Browser WebCrypto only: private key and unlock phrase never leave the client.
// ECDH P-256 + HKDF-SHA256 + AES-256-GCM, authenticated with the resource context.
const encoder = new TextEncoder(),
  decoder = new TextDecoder();
const b64 = (bytes) => {
  const array = new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < array.length; i += 8192)
    binary += String.fromCharCode(...array.subarray(i, i + 8192));
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};
const bytes = (text) => {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+$/.test(text) || text.length > 140000)
    throw Error('Envelope inválido.');
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  );
};
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const curve = { name: 'ECDH', namedCurve: 'P-256' };
async function phraseKey(phrase, salt) {
  if (typeof phrase !== 'string' || phrase.length < 16 || phrase.length > 256)
    throw Error('Use uma frase privada com 16 a 256 caracteres, diferente da senha de login.');
  const base = await crypto.subtle.importKey('raw', encoder.encode(phrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function sharedKey(privateKey, publicKey, salt, context) {
  const secret = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: publicKey },
    privateKey,
    256,
  );
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  new Uint8Array(secret).fill(0);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: encoder.encode('VDP-vault-v1|' + context) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function createPrivateVault(phrase) {
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const publicKey = b64(await crypto.subtle.exportKey('spki', pair.publicKey));
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey),
    salt = random(32),
    iv = random(12);
  const key = await phraseKey(phrase, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(publicKey) },
    key,
    pkcs8,
  );
  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, curve, false, ['deriveBits']);
  new Uint8Array(pkcs8).fill(0);
  return {
    publicKey,
    privateKey,
    backup: {
      version: 1,
      iterations: 600000,
      salt: b64(salt),
      iv: b64(iv),
      ciphertext: b64(ciphertext),
    },
  };
}
export async function unlockPrivateVault(publicKey, backup, phrase) {
  if (backup.version !== 1 || backup.iterations !== 600000)
    throw Error('Versão de cofre inválida.');
  const key = await phraseKey(phrase, bytes(backup.salt));
  const raw = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(backup.iv), additionalData: encoder.encode(publicKey) },
    key,
    bytes(backup.ciphertext),
  );
  try {
    return await crypto.subtle.importKey('pkcs8', raw, curve, false, ['deriveBits']);
  } finally {
    new Uint8Array(raw).fill(0);
  }
}
export async function sealPrivate(value, recipient, context) {
  if (typeof context !== 'string' || context.length > 240) throw Error('Contexto inválido.');
  const plain = encoder.encode(JSON.stringify(value));
  if (plain.length > 90000) throw Error('Item privado muito grande.');
  const target = await crypto.subtle.importKey('spki', bytes(recipient), curve, false, []),
    ephemeral = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const salt = random(32),
    iv = random(12),
    key = await sharedKey(ephemeral.privateKey, target, salt, context);
  try {
    return {
      version: 1,
      algorithm: 'ECDH-P256-HKDF-SHA256-A256GCM',
      context,
      ephemeral: b64(await crypto.subtle.exportKey('spki', ephemeral.publicKey)),
      salt: b64(salt),
      iv: b64(iv),
      ciphertext: b64(
        await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv, additionalData: encoder.encode(context) },
          key,
          plain,
        ),
      ),
    };
  } finally {
    plain.fill(0);
  }
}
export async function openPrivate(envelope, privateKey, context) {
  if (
    envelope.version !== 1 ||
    envelope.algorithm !== 'ECDH-P256-HKDF-SHA256-A256GCM' ||
    envelope.context !== context
  )
    throw Error('Envelope não pertence a este item.');
  const sender = await crypto.subtle.importKey('spki', bytes(envelope.ephemeral), curve, false, []),
    key = await sharedKey(privateKey, sender, bytes(envelope.salt), context);
  const raw = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(envelope.iv), additionalData: encoder.encode(context) },
    key,
    bytes(envelope.ciphertext),
  );
  try {
    return JSON.parse(decoder.decode(raw));
  } finally {
    new Uint8Array(raw).fill(0);
  }
}
