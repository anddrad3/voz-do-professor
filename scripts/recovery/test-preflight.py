"""Exercise aggregate inventory against the isolated schema embedded in a local build."""
from pathlib import Path
import json
import runpy
import sqlite3
import zipfile

script = Path(__file__).with_name('preflight-members.py')
lib = runpy.run_path(str(script))
at = lib['DAY']*120
with zipfile.ZipFile(script.resolve().parents[2]/'tmp/hostgator/portal-check.zip') as bundle:
    schema = json.loads(bundle.read('contracts.json'))['schema']
db = sqlite3.connect(':memory:')
db.executescript(schema)
for n, name in enumerate(('privateowner','tester_real','teste-123','person')):
    db.execute("INSERT INTO members(id,username,password,created_at,recovery_hash) VALUES(?,?,'',1,'')",(str(n),name))
for n,when in [(0,at),(0,at-5000),(1,at-30*lib['DAY']),(2,at-30*lib['DAY']-1),(3,at+1)]:
    db.execute("INSERT INTO member_security_events(member_id,event,created_at) VALUES(?,'login',?)",(str(n),when))
db.executescript("""
INSERT INTO metadata VALUES('owner-classroom-id','0');
INSERT INTO metadata VALUES('trust-v4:0:sample','{"expires":1}');
INSERT INTO metadata VALUES('registration-city:1','private');
INSERT INTO metadata VALUES('recovery-codes-v2:0','["private"]');
INSERT INTO member_security_events(member_id,event,created_at) VALUES('0','password-reset',10368000000);
INSERT INTO member_submissions(id,member_id,envelope,status,created_at) VALUES('x','3','null','approved',0);
""")
db.execute('PRAGMA query_only=ON')
db.execute('PRAGMA trusted_schema=OFF')
summary=lib['summarize'](db,at)
assert summary['members']['members']==4 and summary['sessions']['logins_30d']==2
assert summary['groups']=={'owner_hint':[1,1,0,1],'test_hint':[1,0,0,0],'unclassified':[2,1,1,0]}
assert summary['live']['trust-v4']==0 and summary['security']['codes']==1
assert summary['stories']['approved']==1 and summary['stories']['linked']==0
assert all(name not in str(summary) for name in ['privateowner','tester_real','teste-123','person'])
print('OK read only, deduplication, date window, classification, expired device, detached submission, aggregate output')
