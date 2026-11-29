import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decryptBackup } from '../server/modules/backup-crypto.js';
const [input, key, output] = process.argv.slice(2);
if (!input || !key || !output)
  throw new Error(
    'Uso: node scripts/decrypt-backup.mjs copia.enc chave-privada.pem destino.sqlite',
  );
const plain = gunzipSync(decryptBackup(readFileSync(input), readFileSync(key)), {
  maxOutputLength: 32 * 1024 * 1024,
});
if (plain.subarray(0, 16).toString() !== 'SQLite format 3\0')
  throw new Error('Arquivo não é SQLite.');
writeFileSync(output, plain, { flag: 'wx', mode: 0o600 });
plain.fill(0);
console.log('Cópia recuperada localmente; nenhum banco ativo foi substituído.');
