import { backup } from 'node:sqlite';
import { mkdir, readFile, writeFile, stat, rename, unlink, chmod } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { encryptBackup } from './backup-crypto.js';
export function startEncryptedBackups(db) {
  const publicKey = process.env.BACKUP_RECIPIENT_PATH,
    folder = process.env.ENCRYPTED_BACKUP_DIR;
  if (!publicKey || !folder) return async () => {};
  const directory = resolve(folder);
  let pending = null,
    stopped = false;
  const record = (value) =>
    db
      .prepare(
        "INSERT INTO metadata VALUES('encrypted-backup-status',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(JSON.stringify(value));
  async function run() {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await chmod(directory, 0o700);
    const target = join(directory, 'latest.sqlite.gz.enc');
    const previous = await stat(target).catch(() => null);
    if (previous && Date.now() - previous.mtimeMs < 86400000) return;
    const temporary = join(directory, 'snapshot.tmp.sqlite');
    try {
      await backup(db, temporary);
      await chmod(temporary, 0o600);
      if ((await stat(temporary)).size > 32 * 1024 * 1024)
        throw new Error('Backup maior que limite.');
      const compressed = gzipSync(await readFile(temporary));
      const encrypted = encryptBackup(compressed, await readFile(publicKey));
      compressed.fill(0);
      await writeFile(target + '.tmp', encrypted, { mode: 0o600 });
      // Two bounded recovery copies; the prior verified envelope survives a failed new run.
      if (previous) await rename(target, join(directory, 'previous.sqlite.gz.enc'));
      await rename(target + '.tmp', target);
      record({ status: 'ok', at: new Date().toISOString(), algorithm: 'X25519 + AES-256-GCM' });
    } finally {
      await unlink(temporary).catch(() => {});
      await unlink(target + '.tmp').catch(() => {});
    }
  }
  function tick() {
    if (pending || stopped) return;
    pending = run()
      .catch(() => record({ status: 'failed', at: new Date().toISOString() }))
      .finally(() => {
        pending = null;
      });
  }
  tick();
  const timer = setInterval(tick, 3600000);
  timer.unref();
  return async () => {
    stopped = true;
    clearInterval(timer);
    await pending;
  };
}
