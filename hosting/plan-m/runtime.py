"""Request-scoped SQLite access for the shared plan."""
import json
import secrets
import sqlite3
import hashlib
import time
from pathlib import Path
from contextlib import contextmanager
from datetime import datetime
from zoneinfo import ZoneInfo


class Failure(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message
        super().__init__(message)


def now():
    return int(time.time()*1000)


def today():
    return datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def connect(path):
    db = sqlite3.connect(Path(path).resolve(strict=True).as_uri()+'?mode=rw',
                         uri=True, isolation_level=None, timeout=5)
    db.execute('PRAGMA foreign_keys=ON')
    db.execute('PRAGMA trusted_schema=OFF')
    db.row_factory = sqlite3.Row
    return db


@contextmanager
def write(db):
    db.execute("BEGIN IMMEDIATE")
    try:
        yield
        db.commit()
    except BaseException:
        db.rollback()
        raise


def features(db, rules):
    flags = rules['features'].copy()
    row = db.execute("SELECT value FROM metadata WHERE key='site-settings-v2'").fetchone()
    saved = json.loads(row[0]).get('features', {}) if row else {}
    if saved and all(value is False for value in saved.values()):
        flags = dict.fromkeys(flags, False)
    flags.update({k: v is True for k, v in saved.items() if k in flags})
    flags.update(academic=False, knowledge=False, archive=False)
    return flags


def limit(db, scope, threshold, span=60000):
    # Keep counters across PHP workers. Commit attempts even when login fails.
    at = now()
    with write(db):
        db.execute("DELETE FROM member_limits WHERE until<=?", (at,))
        db.execute("INSERT OR IGNORE INTO metadata(key,value) VALUES ('member-limit-salt',?)",
                   (secrets.token_hex(32),))
        salt = db.execute("SELECT value FROM metadata WHERE key='member-limit-salt'").fetchone()[0]
        key = digest(salt+'|'+scope)
        if db.execute("SELECT count(*) FROM member_limits").fetchone()[0] >= 10000:
            raise Failure(429, 'Serviço ocupado.')
        db.execute("""INSERT INTO member_limits VALUES (?,1,?)
                    ON CONFLICT(id) DO UPDATE SET attempts=attempts+1""", (key, at+span))
        attempts = db.execute("SELECT attempts FROM member_limits WHERE id=?", (key,)).fetchone()[0]
    if attempts > threshold:
        raise Failure(429, 'Muitas tentativas. Aguarde antes de tentar novamente.')
