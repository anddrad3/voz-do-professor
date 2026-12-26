// Source private key never leaves the original machine. No plaintext on disk.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, createPublicKey } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { encryptBackup, decryptBackup } from '../../server/modules/backup-crypto.js';
const [source, privateFile, recipient, check, output] = process.argv.slice(2);
const raw = Buffer.from(recipient, 'hex');
const hash = (bytes) => createHash('sha256').update(bytes).digest();
if (!/^[0-9a-f]{64}$/.test(recipient) || hash(raw).toString('hex').slice(0, 16) !== check)
  throw Error('Confira a identificação do destino');
const publicPem = createPublicKey({
  key: { kty: 'OKP', crv: 'X25519', x: raw.toString('base64url') },
  format: 'jwk',
}).export({ type: 'spki', format: 'pem' });
const zipped = decryptBackup(readFileSync(source), readFileSync(privateFile));
const data = gunzipSync(zipped, { maxOutputLength: 64 * 1024 * 1024 });
try {
  if (data.toString('ascii', 0, 15) !== 'SQLite format 3') throw Error('Formato inesperado');
  const encrypted = encryptBackup(Buffer.concat([hash(data), zipped]), publicPem);
  writeFileSync(output, encrypted, { mode: 0o600, flag: 'wx' });
  console.log('Encrypted delivery checksum:', hash(encrypted).toString('hex'));
} finally {
  data.fill(0);
  zipped.fill(0);
}
