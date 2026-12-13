import { createReadStream, createWriteStream } from 'node:fs';
import { open, readFile, link, unlink, stat, appendFile } from 'node:fs/promises';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { encryptBackup, decryptBackup } from '../../server/modules/backup-crypto.js';

const magic = Buffer.from('VDP-ARCHIVE-1\n');
const context = Buffer.from('VozDoProfessor/full-recovery/v1');
const maxSize = 2 * 1024 ** 3;

export async function protectArchive(input, recipient, output) {
  const size = (await stat(input)).size;
  if (!size || size > maxSize) throw Error('Tamanho de arquivo não permitido.');
  const key = randomBytes(32), iv = randomBytes(12);
  const header = Buffer.from(JSON.stringify({
    key: encryptBackup(key, await readFile(recipient)).toString('base64'),
    iv: iv.toString('base64'), size,
  }));
  const length = Buffer.alloc(4); length.writeUInt32BE(header.length);
  const file = await open(output, 'wx', 0o600);
  try {
    await file.write(Buffer.concat([magic, length, header]));
    await file.close();
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.concat([context, header]));
    await pipeline(createReadStream(input), cipher, createWriteStream(output, {flags:'a'}));
    await appendFile(output, cipher.getAuthTag());
  } finally { key.fill(0); await file.close().catch(() => {}); }
}

export async function recoverArchive(input, privateKey, output) {
  const file = await open(input, 'r');
  let key;
  const temporary = output + '.partial';
  // Never overwrite any previous recovery or extract unauthenticated plaintext.
  const existing = await stat(output).catch(() => null);
  if (existing) { await file.close(); throw Error('Destino já existe.'); }
  let created = false;
  try {
    const info = await file.stat();
    const prefix = Buffer.alloc(magic.length + 4);
    await file.read(prefix, 0, prefix.length, 0);
    if (!prefix.subarray(0, magic.length).equals(magic)) throw Error('Formato desconhecido.');
    const n = prefix.readUInt32BE(magic.length);
    if (n < 20 || n > 8192) throw Error('Cabeçalho inválido.');
    const header = Buffer.alloc(n);
    await file.read(header, 0, n, prefix.length);
    const data = JSON.parse(header.toString()), start = prefix.length + n;
    if (!Number.isSafeInteger(data.size) || data.size < 1 || data.size > maxSize || info.size !== start + data.size + 16)
      throw Error('Arquivo incompleto ou inválido.');
    key = decryptBackup(Buffer.from(data.key, 'base64'), await readFile(privateKey));
    const iv = Buffer.from(data.iv, 'base64');
    if (key.length !== 32 || iv.length !== 12) throw Error('Chave ou IV inválidos.');
    const tag = Buffer.alloc(16); await file.read(tag, 0, 16, info.size - 16);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.concat([context, header])); decipher.setAuthTag(tag);
    const target = await open(temporary, 'wx', 0o600); created = true;
    await target.close();
    await pipeline(createReadStream(input, { start, end: info.size - 17 }), decipher, createWriteStream(temporary, {flags:'r+'}));
    // An exclusive hard link also refuses a destination created during decryption.
    // Both paths are siblings on the same filesystem; no overwrite race on POSIX.
    await link(temporary, output);
    await unlink(temporary); created = false;
  } finally {
    key?.fill(0); await file.close();
    if (created) await unlink(temporary).catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action,input,key,output] = process.argv.slice(2);
  if (!input || !key || !output || !['protect','recover'].includes(action))
    throw Error('Uso: archive-crypto.mjs protect|recover arquivo chave destino-novo');
  await (action === 'protect' ? protectArchive : recoverArchive)(input,key,output);
  console.log('Arquivo processado; nenhum serviço ou banco ativo foi alterado.');
}
