"""Phase 5 inventory on the HTTP host. Aggregate output only. No delete or restore mode."""
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
import re
import sqlite3
import sys
import time

DAY = 86400000


def summarize(db, at):
    def count(sql, *args):
        return db.execute('SELECT count(*) FROM '+sql, args).fetchone()[0]

    def keys(prefix):
        return count("metadata WHERE key GLOB ?",prefix+':*')

    def live(prefix):
        return count("metadata WHERE key GLOB ? AND json_extract(value,'$.expires')>?",prefix+':*',at)

    def counts(*tables):
        return dict((name,count(name)) for name in tables)

    members = counts('members','member_terms','member_addresses','member_mail_codes','member_mfa_pending')
    members.update(blocked=count("members WHERE status='blocked'"),
                   factors=count('members WHERE mfa_secret IS NOT NULL'),
                   active_pending=count('member_mfa_pending WHERE expires>?',at),
                   key_backups=count('members WHERE key_backup IS NOT NULL'))
    # The historical owner marker is a hint only. Never infer ownership from the email provider.
    recent = set(r[0] for r in db.execute("""SELECT DISTINCT member_id FROM member_security_events
                    WHERE event='login' AND created_at BETWEEN ? AND ?""",(at-30*DAY,at)))
    markers = set(r[0] for r in db.execute("SELECT value FROM metadata WHERE key='owner-classroom-id'"))
    resets = set(r[0] for r in db.execute("""SELECT DISTINCT member_id FROM member_security_events
                  WHERE event='password-reset' AND created_at BETWEEN ? AND ?""",(at-DAY,at)))
    groups = {k:[0,0,0,0] for k in ('owner_hint','test_hint','unclassified')}
    for uid, name in db.execute('SELECT id,username FROM members'):
        test = re.match(r'^(?:teste?|demo|homologacao|browser|caller|vdpqa|qa)(?:[0-9_.-]|$)',name,re.I)
        group = 'owner_hint' if uid in markers else 'test_hint' if test else 'unclassified'
        bucket = groups[group]
        bucket[0] += 1
        bucket[1] += int(uid in recent)
        bucket[3] += int(uid in resets)
        bucket[2] += int(any(count(table+' WHERE member_id=?',uid) for table in (
            'member_submissions','classroom_saves','academic_entries','article_comments','member_vault','classroom_space')))
    sessions = counts('member_sessions')
    sessions.update(logins_30d=sum(g[1] for g in groups.values()),
                    valid=count("""member_sessions s JOIN members m ON s.member_id=m.id
                            WHERE m.status='active' AND length(m.mfa_secret)>0
                            AND s.expires>? AND s.last_activity>?""",at,at-900000),
                    linked_events=count('member_security_events WHERE member_id IS NOT NULL'))
    security = {k:keys(k) for k in ('registration-city','mail-v2','reset-v2','recovery-codes-v2',
                                     'join-v4','loss-v4','trust-v4')}
    security['codes']=db.execute("""SELECT coalesce(sum(json_array_length(value)),0)
                                   FROM metadata WHERE key GLOB 'recovery-codes-v2:*'""").fetchone()[0]
    private = counts('classroom_space','member_vault','classroom_saves','article_comments')
    private.update(academic_profiles=count("academic_entries WHERE member_id IS NOT NULL AND kind IN ('profile','Perfil acadêmico')"),
                   academic_linked=count('academic_entries WHERE member_id IS NOT NULL'),
                   academic_media_linked=count('academic_media a JOIN academic_entries e ON a.entry_id=e.id WHERE e.member_id IS NOT NULL'))
    stories={s:count('member_submissions WHERE status=?',s) for s in ('approved','pending','rejected','withdrawn')}
    stories.update(envelopes=count("member_submissions WHERE coalesce(envelope,'null')!='null'"),
                   linked=count("member_submissions s JOIN records r ON s.record_id=r.id"),
                   public=count("records WHERE kind='story' AND status='published' AND demo=0"))
    keep=counts('admin_users','admin_factors','publication_ledger')
    keep.update({k:count("records WHERE kind=? AND status='published' AND demo=0",k)
                 for k in ('content','opportunity','school')})
    keep['academic']=count("academic_entries WHERE status='approved'")
    return dict(members=members, sessions=sessions, groups=groups, security=security,
                live={k:live(k) for k in ('join-v4','loss-v4','trust-v4')},
                private=private, stories=stories, preserve=keep)


def inventory():
    home=Path.home().resolve()/'voz-professor-migracao'
    runtime=home/'runtime'
    app=runtime/'app-v2'
    package=app/'portal.zip'
    source=app/'portal.sqlite'
    if app.resolve(strict=True)!=app or package.is_symlink() or source.is_symlink():
        raise ValueError('unexpected location')
    sys.path.insert(0,str(package))
    from switch import lease, check_file
    from verify import verify
    with closing(sqlite3.connect(':memory:')) as copy:
        with lease(runtime):
            check_file(runtime/'serving',b'app-v2')
            with closing(sqlite3.connect(source.as_uri()+'?mode=ro',uri=True,timeout=4)) as db:
                db.execute('PRAGMA query_only=ON')
                db.execute('PRAGMA trusted_schema=OFF')
                db.backup(copy,pages=128)
        at=int(time.time()*1000)
        copy.execute('PRAGMA trusted_schema=OFF')
        verify(copy)
        summary=summarize(copy,at)
    print('UTC',datetime.fromtimestamp(at/1000,timezone.utc).isoformat())
    for key,values in summary.items():
        print(key,' '.join(f'{k}={v}' for k,v in values.items()))


if __name__=='__main__':
    inventory()
