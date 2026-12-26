"""Compare sealed, offline SQLite snapshots only. Never print rows or digests."""
import hashlib
import pathlib
import sqlite3
import sys

REQUIRED = frozenset("""
records revisions metadata admin_users admin_factors admin_recovery members member_addresses
member_vault member_submissions page_views statistics_queries traffic_monthly ai_daily_runs
ai_usage instagram_history instagram_metrics instagram_queue publication_ledger instagram_events
classroom_saves article_comments academic_entries academic_media
""".split())


def verify(db):
    db.execute("PRAGMA query_only=ON")
    if db.execute("PRAGMA integrity_check").fetchall() != [('ok',)] or db.execute(
            "PRAGMA foreign_key_check").fetchone():
        raise ValueError("integrity")
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if not REQUIRED.issubset(tables):
        raise ValueError("schema")
    if not db.execute("""SELECT 1 FROM admin_users u JOIN admin_factors f
                       ON f.user_id=u.id WHERE length(f.secret)>0""").fetchone():
        raise ValueError("MFA")
    return {name: db.execute('SELECT count(*) FROM "' + name.replace('"', '""') + '"').fetchone()[0]
            for name in tables}


def snapshot(filename):
    path = pathlib.Path(filename).resolve(strict=True)
    if any(pathlib.Path(str(path)+part).exists() for part in ('-wal', '-shm', '-journal')):
        raise ValueError("use a closed snapshot")
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024*1024), b''):
            digest.update(block)
    db = sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1', uri=True)
    try:
        return digest.digest(), verify(db)
    finally:
        db.close()


def compare(first, second):
    if pathlib.Path(first).samefile(second) or snapshot(first) != snapshot(second):
        raise ValueError("snapshot mismatch")


if __name__ == '__main__':
    try:
        compare(*sys.argv[1:])
    except Exception:
        sys.exit("Rejeitado. Confira arquivos, integridade, tabelas, MFA e igualdade de bytes.")
    print("Duas cópias independentes, íntegras e idênticas.")
