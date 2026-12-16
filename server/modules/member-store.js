// Additive migration. Never drops or rewrites the pre-Japanese application's tables.
// Leave headroom for editorial work and the 32 MiB encrypted snapshot.
export function requireStorage(db) {
  const { bytes } = db
    .prepare('SELECT page_count*page_size AS bytes FROM pragma_page_count(),pragma_page_size()')
    .get();
  if (bytes >= 24 * 1024 * 1024)
    throw Object.assign(Error('Espaço de armazenamento temporariamente indisponível.'), {
      status: 503,
    });
}
export function migrateMembers(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','blocked')),
      created_at INTEGER NOT NULL, public_key TEXT, key_backup TEXT,
      recovery_hash TEXT NOT NULL, mfa_secret TEXT, mfa_last_step INTEGER NOT NULL DEFAULT -1
    );
    CREATE TABLE IF NOT EXISTS member_addresses(
      member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
      fingerprint TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS member_mail_codes(
      id TEXT PRIMARY KEY,digest TEXT NOT NULL,expires INTEGER NOT NULL,tries INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS member_terms(
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,version TEXT NOT NULL,
      accepted_at INTEGER NOT NULL,PRIMARY KEY(member_id,version)
    );
    CREATE TABLE IF NOT EXISTS member_sessions (
      token TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      csrf TEXT NOT NULL, created_at INTEGER NOT NULL, expires INTEGER NOT NULL, last_activity INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS member_sessions_member ON member_sessions(member_id);
    CREATE TABLE IF NOT EXISTS member_limits (id TEXT PRIMARY KEY, attempts INTEGER NOT NULL, until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS member_vault (
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE, id TEXT NOT NULL,
      envelope TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL,
      PRIMARY KEY(member_id,id)
    );
    CREATE TABLE IF NOT EXISTS member_submissions (
      id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      envelope TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),
      created_at INTEGER NOT NULL, reviewed_at INTEGER, record_id TEXT, note TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS member_submissions_owner ON member_submissions(member_id,created_at);
    CREATE TABLE IF NOT EXISTS member_security_events (
      id INTEGER PRIMARY KEY, member_id TEXT, event TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS member_mfa_pending (
      member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
      secret TEXT NOT NULL, expires INTEGER NOT NULL
    );
  `);
}

// This scoped repository is the SQLite equivalent of application-enforced row isolation.
// The identity is always obtained from a verified session, never from request JSON.
export function memberVault(db, memberId) {
  if (typeof memberId !== 'string' || !memberId) throw Error('Identidade obrigatória.');
  return {
    list: () =>
      db
        .prepare(
          'SELECT id,revision,updated_at FROM member_vault WHERE member_id=? ORDER BY updated_at DESC LIMIT 200',
        )
        .all(memberId),
    get: (id) =>
      db
        .prepare(
          'SELECT id,envelope,revision,updated_at FROM member_vault WHERE member_id=? AND id=?',
        )
        .get(memberId, id),
    put(id, envelope, expectedRevision) {
      const current = this.get(id);
      if ((current?.revision || 0) !== expectedRevision)
        throw Object.assign(Error('O item mudou em outro dispositivo. Reabra antes de salvar.'), {
          status: 409,
        });
      requireStorage(db);
      const size = JSON.stringify(envelope).length;
      const used = db
        .prepare(
          'SELECT COALESCE(sum(length(envelope)),0) n FROM member_vault WHERE member_id=? AND id<>?',
        )
        .get(memberId, id).n;
      if (used + size > 512000)
        throw Object.assign(Error('Limite do cofre atingido.'), { status: 409 });
      if (!current && this.list().length >= 200)
        throw Object.assign(Error('Limite de 200 itens privados atingido.'), { status: 409 });
      db.prepare(
        'INSERT INTO member_vault(member_id,id,envelope,revision,updated_at) VALUES(?,?,?,1,?) ON CONFLICT(member_id,id) DO UPDATE SET envelope=excluded.envelope,revision=member_vault.revision+1,updated_at=excluded.updated_at',
      ).run(memberId, id, JSON.stringify(envelope), Date.now());
      return this.get(id);
    },
    remove: (id) =>
      db.prepare('DELETE FROM member_vault WHERE member_id=? AND id=?').run(memberId, id).changes,
  };
}
