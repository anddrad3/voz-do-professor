"""Private operation for the approved cohort. Never shipped in the site or exposed by HTTP."""
import hashlib
import json
import os
import re
import sqlite3
import sys
import time
import uuid
from contextlib import closing
from datetime import datetime, timezone, timedelta
from pathlib import Path

ZONE = timezone(timedelta(hours=-3))
CUTOFF = int(datetime(2027,1,2,10,6,36,tzinfo=ZONE).timestamp()*1000)
ARCHIVE = 'anonymous-approval-v1'
SCOPED = ('members','member_sessions','member_terms','member_mfa_pending','member_addresses',
          'member_submissions','member_vault','article_comments','classroom_space','classroom_saves')
PREFIXES = ('mail-v2','registration-city','reset-v2','recovery-codes-v2','join-v4','loss-v4','trust-v4')


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def check_db(db):
    require(db.execute('PRAGMA integrity_check').fetchall()==[('ok',)],'integrity')
    require(db.execute('PRAGMA foreign_key_check').fetchone() is None,'relations')
    require(db.execute('SELECT count(*) FROM admin_users u JOIN admin_factors f ON u.id=f.user_id WHERE length(f.secret)>0').fetchone()==(1,),'owner')


def identities(db):
    return frozenset(db.execute('SELECT id,created_at FROM members')), frozenset(
        db.execute('SELECT id,member_id,created_at,status FROM member_submissions'))


def scoped(key):
    return key=='owner-classroom-id' or key.startswith(tuple(p+':' for p in PREFIXES))


def fingerprint(db, target, salt=b''):
    # Compare a complete set of rows, without logging any row or individual digest.
    h=hashlib.sha256(salt)
    for name, in db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"):
        require(re.fullmatch('[a-zA-Z0-9_]+',name),'identifier')
        if name!='metadata' and ((name in SCOPED or name=='member_security_events')!=target):
            continue
        rows=[]
        for row in db.execute('SELECT * FROM "'+name+'"'):
            if name=='metadata' and (row[0]==ARCHIVE or scoped(row[0])!=target):
                continue
            rows.append(hashlib.sha256(repr(row).encode()).digest())
        h.update(name.encode())
        for entry in sorted(rows):
            h.update(entry)
    return h.hexdigest()


def guard(db):
    check_db(db)
    users,submissions=identities(db)
    require(len(users)==3 and all(0<t<CUTOFF for _,t in users),'different accounts')
    require(len(submissions)==1 and all(t<CUTOFF and status=='approved' for _,_,t,status in submissions),'different stories')
    require(db.execute("""SELECT count(*) FROM member_submissions s WHERE s.envelope='null'
        AND NOT EXISTS(SELECT 1 FROM records r WHERE r.id=s.record_id)""").fetchone()==(1,),'story material')
    require(not db.execute("SELECT 1 FROM metadata WHERE key=?",(ARCHIVE,)).fetchone(),'already done')
    require(not db.execute("SELECT 1 FROM academic_entries WHERE member_id IS NOT NULL").fetchone(),'academic')
    for table in ('article_comments','member_mfa_pending','member_mail_codes','member_vault','classroom_saves'):
        require(not db.execute('SELECT 1 FROM '+table).fetchone(),'new '+table)
    require(not db.execute("SELECT 1 FROM members WHERE status!='active' OR mfa_secret IS NOT NULL").fetchone(),'new factor')
    require(db.execute("SELECT count(*) FROM classroom_space").fetchone()==(1,),'room change')
    require(db.execute("SELECT count(*) FROM member_sessions").fetchone()==(1,),'session change')
    require(db.execute("SELECT count(*) FROM member_security_events WHERE member_id IS NOT NULL").fetchone()==(26,),'activity change')
    require(db.execute("SELECT count(*) FROM member_addresses").fetchone()==(3,),'addresses')
    for prefix in PREFIXES:
        total=db.execute("SELECT count(*) FROM metadata WHERE key GLOB ?",(prefix+':*',)).fetchone()[0]
        require(total==int(prefix=='mail-v2'),'new '+prefix)
    require(db.execute("SELECT count(*) FROM metadata WHERE key='owner-classroom-id' AND value IN (SELECT id FROM members)").fetchone()==(1,),'owner hint')


def audit_files(db,roots):
    ids={uid for uid, in db.execute('SELECT id FROM members')}
    count=0
    def fail(error):
        raise ValueError('storage check')
    for root in roots:
        require(root.resolve(strict=True)==root,'unexpected storage')
        for base,dirs,files in os.walk(root,onerror=fail,followlinks=False):
            for name in dirs+files:
                require(not any(uid in name for uid in ids),'member file')
            for name in dirs:
                if name.lower() in ('members','avatars','profiles','user-uploads','member-uploads'):
                    require(not any((Path(base)/name).iterdir()),'check profile files')
            count+=len(files)
    print('Files checked',count,'member paths 0')


def transform(db, proof, envelope_sha, before_commit=None):
    require(not db.in_transaction,'transaction')
    db.execute('PRAGMA foreign_keys=ON')
    db.execute('PRAGMA secure_delete=ON')
    db.execute('PRAGMA trusted_schema=OFF')
    db.execute('BEGIN IMMEDIATE')
    try:
        guard(db)
        require(fingerprint(db,True,bytes.fromhex(envelope_sha))==proof,'backup no longer matches')
        keep=fingerprint(db,False)
        users,stories=identities(db)
        uid,_,created,_=next(iter(stories))
        reviewed=db.execute('SELECT reviewed_at FROM member_submissions').fetchone()[0]
        month=lambda t:datetime.fromtimestamp(t/1000,ZONE).strftime('%Y-%m') if t else None
        archive=dict(id=str(uuid.uuid4()),month=month(created),review_month=month(reviewed),status='approved')
        db.execute('INSERT INTO metadata(key,value) VALUES(?,?)',(ARCHIVE,json.dumps(archive)))
        # Do not carry over private notes, precise timestamps, a user id or the previous submission id.
        old_ids=[u for u,_ in users]+[uid]
        old_ids.extend(r[0] for r in db.execute('SELECT record_id FROM member_submissions WHERE record_id IS NOT NULL') if r[0])
        for old in old_ids:
            db.execute("UPDATE member_security_events SET event=replace(event,?,'anonymous') WHERE instr(event,?)>0",(old,old))
        db.execute('UPDATE member_security_events SET member_id=NULL WHERE member_id IN (SELECT id FROM members)')
        for name, in db.execute('SELECT key FROM metadata').fetchall():
            if scoped(name):
                db.execute('DELETE FROM metadata WHERE key=?',(name,))
        for user,_ in users:
            require(db.execute('DELETE FROM members WHERE id=?',(user,)).rowcount==1,'missing member')
        for table in SCOPED:
            require(not db.execute('SELECT 1 FROM '+table).fetchone(),'residue '+table)
        for old in old_ids:
            require(not db.execute("SELECT 1 FROM metadata WHERE instr(key,?) OR instr(value,?)",(old,old)).fetchone(),'metadata link')
        require(not db.execute('SELECT 1 FROM member_security_events WHERE member_id IS NOT NULL').fetchone(),'audit link')
        require(fingerprint(db,False)==keep,'protected data changed')
        require(json.loads(db.execute('SELECT value FROM metadata WHERE key=?',(ARCHIVE,)).fetchone()[0])==archive,'archive')
        check_db(db)
        if before_commit:
            before_commit(db)
        db.commit()
    except BaseException:
        db.rollback()
        raise


def main(argv):
    from preflight import summarize
    home=Path.home().resolve()/'voz-professor-migracao'
    runtime=home/'runtime'
    app=runtime/'app-v2'
    package=app/'portal.zip'
    require(app.resolve(strict=True)==app and not package.is_symlink(),'location')
    require(datetime.now(ZONE).date().isoformat()=='2027-01-02','outside approved maintenance day')
    sys.path.insert(0,str(package))
    from credentials import restricted, release_settings
    from switch import lease,check_file,atomic
    from snapshot import snapshot,expire_phase5
    from community import moderate
    require(argv==['prepare'] or (len(argv)==3 and argv[0]=='apply' and all(re.fullmatch('[0-9a-f]{64}',v) for v in argv[1:])),'arguments')
    os.umask(0o077)
    with lease(runtime,True):
        check_file(runtime/'serving',b'app-v2')
        settings,_=release_settings(app,runtime)
        require(settings['admin'],'owner inactive')
        for path in (package,app/'backup-public.pem',app/'snapshots'):
            restricted(path)
        backup=app/'snapshots'/'conta-ia-f5-20270102'
        file=backup/'fase5-20270102.sqlite.gz.enc'
        receipt=backup/'discard-20270130.sha256'
        source=app/'portal.sqlite'
        restricted(source)
        prepare=argv[0]=='prepare'
        with closing(sqlite3.connect(source.as_uri()+('?mode=ro' if prepare else '?mode=rw'),
                                     uri=True,timeout=5,isolation_level=None)) as db:
            db.execute('PRAGMA trusted_schema=OFF')
            if prepare:
                db.execute('PRAGMA query_only=ON')
            guard(db)
            audit_files(db,[app,Path.home().resolve()/'vozdoprofessor.com.br'])
            stats=summarize(db,int(time.time()*1000))
            require(stats['sessions']['valid']==0,'new live session')
            for k in ('members','sessions','groups','security','private','stories','preserve'):
                print(k,*stats[k].values())
            if prepare:
                backup.mkdir(mode=0o700)
                require(snapshot(db,backup,(app/'backup-public.pem').read_bytes()),'snapshot')
                latest=backup/'latest.sqlite.gz.enc'
                digest=hashlib.sha256(latest.read_bytes()).hexdigest()
                latest.rename(file)
                atomic(receipt,digest.encode(),0o600)
                print('Encrypted',file.stat().st_size,digest)
                return
            for path in (backup,file,receipt):
                restricted(path)
            digest=hashlib.sha256(file.read_bytes()).hexdigest()
            require(digest==argv[1]==receipt.read_text('ascii'),'wrong backup')
            def verify_ui(tx):
                tx.row_factory=sqlite3.Row
                try:
                    rows=moderate(tx,'GET','community/submissions',{'status':['approved']},{},None,{},None)
                    require(len(rows)==1 and rows[0].get('anonymous_month') and not rows[0].get('record_id'),'moderation')
                finally:
                    tx.row_factory=None
            transform(db,argv[2],digest,verify_ui)
            print('COMMITTED. All protected tables and settings identical. Anonymous approval visible in admin.')
            check_db(db)
            after=summarize(db,int(time.time()*1000))
            print('After',after['members']['members'],'profiles',after['sessions']['valid'],'sessions',*after['preserve'].values())
            print('Integrity OK. Phase 5 complete.')


if __name__=='__main__':
    main(sys.argv[1:])
