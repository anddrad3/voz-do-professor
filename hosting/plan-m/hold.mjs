/** Temporary replacement entry point for the Voz HTTP worker only. No public controls. */
import { createServer } from 'node:http';
import { backup, DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { resolve, join } from 'node:path';
import {
  chmodSync,
  existsSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { pathToFileURL } from 'node:url';

export async function seal(file, destination, recipient, encrypt) {
  if (existsSync(destination) || !existsSync(file)) throw Error('Capture refused');
  const copy = destination + '.scratch';
  const temporary = destination + '.partial';
  if (existsSync(copy) || existsSync(temporary)) throw Error('Check unfinished capture');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF');
    if (
      db
        .prepare("SELECT 1 FROM instagram_queue WHERE status IN ('preparing','publishing') LIMIT 1")
        .get() ||
      db.prepare("SELECT 1 FROM ai_daily_runs WHERE status='running' LIMIT 1").get()
    )
      throw Error('Wait for operations');
    await backup(db, copy);
    chmodSync(copy, 0o600);
    const bytes = readFileSync(copy);
    try {
      const ciphertext = encrypt(gzipSync(bytes), recipient);
      writeFileSync(temporary, ciphertext, { flag: 'wx', mode: 0o600, flush: true });
      if (!readFileSync(temporary).equals(ciphertext)) throw Error('Write failed');
      renameSync(temporary, destination);
    } finally {
      bytes.fill(0);
    }
  } finally {
    db.close();
    rmSync(copy, { force: true });
    rmSync(temporary, { force: true });
  }
}

export function respond(request, response, ready) {
  const path = request.url.split('?')[0].replace(/^\/voz-do-professor(?=\/|$)/, '') || '/';
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (
    ready &&
    ['GET', 'HEAD'].includes(request.method) &&
    /^\/(?:painel\/?|leitura(?:\/[a-zA-Z0-9_-]{1,160})?|formularios\/voz-do-professor\.pdf|guias\/guia-voz-do-professor\.pdf)?$/.test(
      path,
    )
  ) {
    response.writeHead(302, { Location: 'https://vozdoprofessor.com.br' + path });
    return response.end();
  }
  response.writeHead(503, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Retry-After': '180',
    'X-Voz-Mode': 'migration',
  });
  response.end(
    ready
      ? 'Acesse https://vozdoprofessor.com.br/'
      : 'Voz do Professor em manutenção. Tente novamente em alguns minutos.',
  );
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  process.umask(0o077);
  const root = process.cwd();
  if (!/^\/home\/amerindia\/apps\/voz-do-professor\/releases\/hold-[0-9]+$/.test(root))
    throw Error('Unexpected service directory');
  if (existsSync('.env')) process.loadEnvFile('.env');
  const target = join(root, 'frozen.sqlite.gz.enc');
  const file = resolve(process.env.DATABASE_PATH);
  if (file !== '/home/amerindia/apps/voz-do-professor/shared/public-v2.sqlite')
    throw Error('Unexpected database');
  const { encryptBackup } = await import('./modules/backup-crypto.js');
  const recipient = readFileSync(process.env.BACKUP_RECIPIENT_PATH);
  const server = createServer((req, res) =>
    respond(req, res, existsSync(target) && existsSync('forward')),
  );
  server.listen(
    Number(process.env.PORT) || 3001,
    process.env.HOST || process.env.IP || '127.0.0.1',
  );
  let busy = false;
  setInterval(async () => {
    if (busy || !existsSync('capture') || existsSync(target) || existsSync('failed')) return;
    busy = true;
    try {
      await seal(file, target, recipient, encryptBackup);
    } catch {
      writeFileSync('failed', 'Capture refused', { mode: 0o600 });
    } finally {
      busy = false;
    }
  }, 1500);
}
