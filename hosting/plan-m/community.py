"""Comments and moderation. Only called after authentication inside a transaction."""
import json
import re
import unicodedata
import uuid
from datetime import datetime, timezone
from classroom import guard
from runtime import Failure, now

UUID=r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'


def comment(db,user,body,flags):
    guard(flags['content'],404)
    guard(set(body)=={'body','record'} and all(isinstance(x,str) for x in body.values()))
    text=unicodedata.normalize('NFKC',body['body'].strip())
    ref=body['record']
    guard(4<=len(text)<=800 and 1<=len(ref)<=160)
    guard(db.execute("SELECT 1 FROM records WHERE id=? AND kind='content' AND status='published' AND demo=0",
                     (ref,)).fetchone(),404)
    plain=''.join(c for c in unicodedata.normalize('NFD',text.lower()) if not unicodedata.category(c).startswith('M'))
    plain=plain.translate(str.maketrans('0143@$','oiaeas'))
    compact=re.sub(r'(.)\1+',r'\1',re.sub('[^a-z]','',plain))
    if (any(unicodedata.category(c)=='Cf' for c in text)
         or re.search(r'<>|[<>]|https?:|www\.|\S+@\S+|(?:\d[\s.()-]*){8}',text,re.I)
         or re.search(r'porra|caralho|merda|buceta|puta|viado|foder|fodase|filhodaputa|vai se foder|vou te matar|te estupra|matar voce|lixo humano|morra|se mate|macaco|nazista|(?:^|[^a-z])p\W*o\W*r+\W*a\b',plain)
         or re.search('caralho|buceta|fodase|filhodaputa|voutematar|teestuprar|vaisefoder|porafoda',compact)):
        raise Failure(400,'Revise seu comentário. Evite ofensas, ameaças, contatos, links e dados pessoais.')
    guard(not db.execute('SELECT 1 FROM article_comments WHERE member_id=? AND record_id=? AND body=?',
                         (user,ref,text)).fetchone(),409)
    db.execute("INSERT INTO article_comments VALUES(?,?,?,?,'pending',?)",(str(uuid.uuid4()),ref,user,text,now()))
    return 201,dict(status='pending')


def page_number(query):
    raw=query.get('page',['1'])
    guard(len(raw)==1 and re.fullmatch('[1-9][0-9]{0,4}',raw[0]) and int(raw[0])<=10000)
    return int(raw[0])


def publish(db,data,actor,rules):
    guard(type(data)==dict and set(data)=={'title','body','author','anonymous','categories','city','state','consent'})
    guard(type(data['anonymous'])==bool and data['consent'] is True)
    for field,lo,hi in [('title',3,240),('body',20,12000),('city',0,80),('author',0,100),('state',0,2)]:
        guard(isinstance(data[field],str) and lo<=len(data[field].strip())<=hi)
        data[field]=data[field].strip()
    guard(re.fullmatch('[A-Z]{2}|',data['state']))
    categories=data['categories']
    guard(isinstance(categories,list) and len(categories)<=5 and
          all(isinstance(c,str) and c in rules['categories'] for c in categories) and len(set(categories))==len(categories))
    guard(data['anonymous'] or data['author'])
    if data['anonymous']:
        data['author']=''
    record={**rules['storyDefaults'],**data}
    ref=str(uuid.uuid4())
    at=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
    db.execute("""INSERT INTO records(id,kind,data,status,reviewer,reviewed_at,updated_at,demo)
                  VALUES(?,'story',?,'published',?,?,?,0)""",(ref,json.dumps(record),actor,at,at))
    for action,info in [('created',record),('published',dict(record,id=ref,kind='story',status='draft',
                       updatedAt=at,firstPublishedAt=at,reviewedAt=None,reviewer=None,revision=1,demo=False))]:
        db.execute('INSERT INTO revisions(record_id,actor,action,data,created_at) VALUES(?,?,?,?,?)',
                   (ref,actor,action,json.dumps(info),at))
    return ref


def moderate(db,method,path,query,body,actor,rules):
    def rows(sql,*args):
        return [dict(r) for r in db.execute(sql,args)]
    def count(sql,*args):
        return db.execute('SELECT count(*) FROM '+sql,args).fetchone()[0]
    if path=='discussion' and method=='GET':
        return dict(items=rows("""SELECT c.id,c.body,c.created_at,c.status,json_extract(r.data,'$.title') title
           FROM article_comments c JOIN records r ON r.id=c.record_id
           ORDER BY (c.status='pending') DESC,c.created_at DESC LIMIT 100"""))
    if method=='PUT' and re.fullmatch('discussion/'+UUID,path):
        guard(set(body)=={'status'} and body['status'] in ('approved','remove'))
        sql=("DELETE FROM article_comments WHERE id=?" if body['status']=='remove' else
             "UPDATE article_comments SET status='approved' WHERE id=? AND status='pending'")
        guard(db.execute(sql,(path.split('/')[1],)).rowcount,404)
        return dict(ok=True)
    if path=='classroom-link':
        if method=='GET':
            row=db.execute("""SELECT username FROM members WHERE id=(
               SELECT value FROM metadata WHERE key='owner-classroom-id')""").fetchone()
            return dict(username=row[0] if row else '')
        guard(method=='PUT' and set(body)=={'username'} and isinstance(body['username'],str))
        name=body['username'].strip().lower()
        guard(len(name)<=40)
        if name:
            user=db.execute("SELECT id FROM members WHERE username=? AND status='active'",(name,)).fetchone()
            guard(user)
            db.execute("INSERT OR REPLACE INTO metadata VALUES('owner-classroom-id',?)",(user[0],))
        else:
            db.execute("DELETE FROM metadata WHERE key='owner-classroom-id'")
        return dict(ok=True)
    if path=='community/members' and method=='GET':
        page=page_number(query)
        return dict(page=page,total=count('members'),blocked=count("members WHERE status='blocked'"),
           protected=count('members WHERE mfa_secret IS NOT NULL'),
           pending=count("member_submissions WHERE status='pending'"),
           active=db.execute('SELECT count(distinct member_id) FROM member_sessions WHERE expires>? AND last_activity>?',
                             (now(),now()-900000)).fetchone()[0],
           items=rows('''SELECT id,username,status,created_at,mfa_secret IS NOT NULL AS mfa
                      FROM members ORDER BY created_at DESC,id LIMIT 40 OFFSET ?''',(page-1)*40))
    if method=='POST' and re.fullmatch('community/members/'+UUID+'/remove',path):
        uid=path.split('/')[2]
        guard(set(body)=={'username'} and isinstance(body['username'],str),400)
        row=db.execute('SELECT username,status FROM members WHERE id=?',(uid,)).fetchone()
        guard(row,404)
        guard(row[1]=='blocked' and row[0]==body['username'],409)
        # Owner transaction in web.py. Member foreign keys cascade, published works stay.
        db.execute("DELETE FROM academic_entries WHERE member_id=? AND (status!='approved' OR kind IN ('profile','Perfil acadêmico'))",(uid,))
        db.execute('UPDATE academic_entries SET member_id=NULL WHERE member_id=?',(uid,))
        db.execute("DELETE FROM metadata WHERE key='owner-classroom-id' AND value=?",(uid,))
        db.execute('UPDATE member_security_events SET member_id=NULL WHERE member_id=?',(uid,))
        db.execute('DELETE FROM metadata WHERE key=?',('registration-city:'+uid,))
        guard(db.execute("DELETE FROM members WHERE id=? AND status='blocked'",(uid,)).rowcount==1,409)
        db.execute("INSERT INTO member_security_events(member_id,event,created_at) VALUES(NULL,'owner:removed',?)",(now(),))
        return dict(ok=True)
    if method=='PUT' and re.fullmatch('community/members/'+UUID+'/status',path):
        uid=path.split('/')[2]
        guard(set(body)=={'status'} and body['status'] in ('active','blocked'))
        status=body['status']
        guard(db.execute('UPDATE members SET status=? WHERE id=?',(status,uid)).rowcount,404)
        if status=='blocked':
            db.execute('DELETE FROM member_sessions WHERE member_id=?',(uid,))
            db.execute('DELETE FROM member_mfa_pending WHERE member_id=?',(uid,))
        db.execute('INSERT INTO member_security_events(member_id,event,created_at) VALUES(?,?,?)',
                   (uid,'owner:'+status,now()))
        return dict(ok=True)
    if path=='community/inbox-key':
        row=db.execute("SELECT value FROM metadata WHERE key='owner-inbox-key'").fetchone()
        if method=='GET':
            return json.loads(row[0]) if row else None
        # Migrating an existing installation. Never create a new key over the existing identity.
        raise Failure(409,'Preserve a chave de moderação da origem.')
    if method=='GET' and path=='community/submissions':
        status=query.get('status',['pending'])
        guard(len(status)==1 and status[0] in ('pending','approved','rejected','withdrawn'))
        return rows("""SELECT id,member_id,status,created_at,record_id,note FROM member_submissions
           WHERE status=? ORDER BY created_at DESC,id LIMIT 51 OFFSET ?""",status[0],(page_number(query)-1)*50)
    if method=='GET' and re.fullmatch('community/submissions/'+UUID,path):
        row=db.execute("SELECT * FROM member_submissions WHERE id=? AND status='pending'",(path.split('/')[2],)).fetchone()
        guard(row,404)
        return dict(row,envelope=json.loads(row['envelope']))
    if method=='POST' and re.fullmatch('community/submissions/'+UUID+'/review',path):
        uid=path.split('/')[2]
        note=body.get('note','')
        guard(set(body)<={'action','note','story'} and body.get('action') in ('approve','reject')
              and isinstance(note,str) and len(note)<=500)
        guard(count("member_submissions WHERE id=? AND status='pending'",uid),409)
        approved=body['action']=='approve'
        ref=publish(db,body.get('story'),actor,rules) if approved else None
        db.execute("""UPDATE member_submissions SET status=?,envelope='null',reviewed_at=?,record_id=?,note=?
            WHERE id=? AND status='pending'""",('approved' if approved else 'rejected',now(),ref,note,uid))
        return dict(ok=True,recordId=ref)
    raise Failure(404,'Área indisponível.')
