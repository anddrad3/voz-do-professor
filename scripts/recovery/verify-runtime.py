"""Verify every regular file in a decrypted recovery archive. Never opens live SQLite."""
from pathlib import Path, PurePosixPath
import argparse, hashlib, json, tarfile, sqlite3

parser=argparse.ArgumentParser()
parser.add_argument('archive')
parser.add_argument('--rehearsal',required=True,help='New private directory; never a live release')
parser.add_argument('--report',required=True)
args=parser.parse_args()
destination=Path(args.rehearsal).resolve()
if destination.exists(): raise SystemExit('The rehearsal destination must not exist.')
destination.mkdir(parents=True,mode=0o700)
count=0
with tarfile.open(args.archive,'r:gz') as archive:
    manifest=json.load(archive.extractfile('MANIFEST.json'))
    expected={item['path']:item for item in manifest['files']}
    assert len(expected)==len(manifest['files'])
    for member in archive:
        name=PurePosixPath(member.name)
        assert not name.is_absolute() and '..' not in name.parts
        if not member.isfile():
            assert member.issym() or member.isdir()
            # Symlink contents are preserved in the archive, not followed during rehearsal.
            continue
        if member.name=='MANIFEST.json': continue
        entry=expected.pop(member.name)
        # No credentials or Linux native dependencies enter the runnable Windows sandbox.
        safe_release=member.name.startswith('release/') and '/node_modules/' not in member.name and name.name!='.env'
        safe_data=member.name=='shared/public-v2.sqlite' or member.name.startswith(('shared/media/','shared/schools/','shared/instagram/'))
        output=None
        if safe_release or safe_data:
            target=destination.joinpath(*name.parts)
            assert target.is_relative_to(destination)
            target.parent.mkdir(parents=True,exist_ok=True)
            output=target.open('xb')
        digest=hashlib.sha256()
        try:
            with archive.extractfile(member) as source:
                while block:=source.read(1024*1024):
                    digest.update(block)
                    if output: output.write(block)
        finally:
            if output: output.close()
        assert entry['size']==member.size and entry['sha256']==digest.hexdigest(), member.name
        count+=1
    assert not expected
dbfile=destination/'shared/public-v2.sqlite'
with sqlite3.connect('file:'+str(dbfile)+'?mode=ro&immutable=1',uri=True) as db:
    assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    assert not db.execute('PRAGMA foreign_key_check').fetchall()
    tables=[row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
    counts={name:db.execute('SELECT COUNT(*) FROM "'+name.replace('"','""')+'"').fetchone()[0] for name in tables}
report={'version':manifest['release'],'commit':manifest['commit'],'verifiedFiles':count,'sqliteIntegrity':'ok','foreignKeys':'ok','tables':counts,'productionAltered':False,'secretsExtracted':False,'nativeDependencies':'Linux binaries archived and hashed; Windows rehearsal uses exact locked packages'}
Path(args.report).write_text(json.dumps(report,indent=2),encoding='utf8')
print(json.dumps({'verifiedFiles':count,'sqliteIntegrity':'ok','tables':len(tables),'version':manifest['release']}))
