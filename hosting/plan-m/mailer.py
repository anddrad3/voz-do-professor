"""HostGator TLS delivery and one-use challenges compatible with member-mail.js."""
import hmac
import json
import re
import secrets
import smtplib
import ssl
import subprocess
from email.policy import SMTP
from email.utils import formatdate,make_msgid
import uuid
import hashlib
import unicodedata
from email.message import EmailMessage
from accounts import login, session
from runtime import Failure, digest, now, limit, write

ADDRESS=re.compile(r"[a-z0-9_+'-]+(?:\.[a-z0-9_+'-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,63}")


def deliver(mail, recipient, code, purpose):
    if (purpose not in ('register','reset','changed')
            or (purpose!='changed' and not re.fullmatch(r'[0-9]{8}',code))
            or len(recipient)>254 or not ADDRESS.fullmatch(recipient)):
        raise ValueError('Mensagem inválida')
    msg=EmailMessage()
    msg['From']='Voz do Professor <'+mail['sender']+'>'
    msg['To']=recipient
    msg['Date']=formatdate(localtime=False)
    msg['Message-ID']=make_msgid(domain='vozdoprofessor.com.br')
    msg['Subject']='Voz do Professor • '+dict(register='Cadastro',reset='Recuperação de senha',changed='Senha alterada')[purpose]
    if purpose=='changed':
        msg.set_content('A senha da sua conta foi alterada e todas as sessões foram encerradas. '
                        'Se não foi você, acesse vozdoprofessor.com.br e recupere o acesso imediatamente. '
                        'Nunca informe códigos por e-mail.')
    else:
        ttl=15 if purpose=='reset' else 10
        action='recuperar sua senha' if purpose=='reset' else 'confirmar seu cadastro'
        msg.set_content(f'Você solicitou um código para {action} no Voz do Professor.\n\n'
                        f'Seu código é {code}. Ele vale por {ttl} minutos e só pode ser usado uma vez.\n\n'
                        'Digite o código apenas em vozdoprofessor.com.br. Não o compartilhe com ninguém. '
                        'Se você não fez esse pedido, ignore esta mensagem.\n')
    if mail.get('transport')=='local':
        if mail['sender']!='acesso@vozdoprofessor.com.br':
            raise ValueError('Remetente inválido')
        # Envelope fixo e alinhado ao From. Nunca derive -f de dados do formulário.
        subprocess.run(['/sbin/sendmail','-oi','-f',mail['sender'],'-t'],input=msg.as_bytes(policy=SMTP),
                       env={'PATH':'/usr/bin:/bin'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                       check=True,timeout=12)
        return
    if not re.fullmatch(r'br[0-9]+\.hostgator\.com\.br',mail['host']):
        raise ValueError('Servidor SMTP inválido')
    with smtplib.SMTP_SSL(mail['host'],465,timeout=12,context=ssl.create_default_context()) as client:
        client.login(mail['sender'],mail['password'])
        client.send_message(msg)


def registration(value):
    import sys, zipfile
    if value=='Exterior':
        return value
    with zipfile.ZipFile(sys.path[0]) as bundle:
        rows=json.loads(bundle.read('municipios.json'))
    if not isinstance(value,str) or not any(value==name+' · '+uf for name,uf,*_ in rows):
        raise Failure(400,'Selecione a cidade da lista.')
    return value


def password_valid(password):
    return (isinstance(password,str) and 8<=len(password)<=128
            and all(any(unicodedata.category(c).startswith(tag) for c in password) for tag in ('Lu','Ll'))
            and any(unicodedata.category(c)[0] in 'PS' for c in password)
            and bool(re.search('[0-9]',password)))


def account(db, action, data, ip, cfg, rules, send=deliver):
    from recovery import remember, address_matches
    if action not in ('email-code','register'):
        raise Failure(410,'Atualize a página.')
    mail=cfg.get('mail')
    if not mail or len(mail.get('key',''))<32:
        raise Failure(503,'Envio de e-mail indisponível.')
    def mac(*args):
        msg=json.dumps(args,separators=(',',':'),ensure_ascii=False).encode()
        return hmac.digest(mail['key'].encode(),msg,'sha256').hex()
    name,email=data.get('username'),data.get('email')
    if not isinstance(name,str) or not isinstance(email,str):
        raise Failure(400,'Informe um usuário e um e-mail.')
    name,email=name.strip().lower(),email.strip().lower()
    if (not re.fullmatch('[a-z0-9][a-z0-9_.-]{2,39}',name) or len(email)>254
        or not ADDRESS.fullmatch(email)):
        raise Failure(400,'Confira o usuário e o e-mail.')
    purpose=data.get('purpose') if action=='email-code' else 'register'
    if purpose!='register':
        raise Failure(400,'Atualize a página para recuperar a senha em etapas.')
    fingerprint=mac('addr',name,email)
    challenge=mac('code',purpose,name,email)
    if action=='email-code':
        if set(data)!={'username','email','purpose'}:
            raise Failure(400,'Dados inválidos.')
        for prefix,threshold in [('mail-ip:'+ip,10),('mail-addr:'+email,4),('mail-user:'+name,5)]:
            limit(db,prefix,threshold,3600000)
        limit(db,'mail-global',100,86400000)
        code=str(10000000+secrets.randbelow(90000000))
        signature=mac(challenge,code)
        with write(db):
            db.execute('DELETE FROM member_mail_codes WHERE expires<=?',(now(),))
            db.execute('INSERT OR REPLACE INTO member_mail_codes VALUES(?,?,?,0)',
                       (challenge,signature,now()+600000))
        try:
            send(mail,email,code,purpose)
        except Exception:
            db.execute('DELETE FROM member_mail_codes WHERE id=? AND digest=?',(challenge,signature))
            raise Failure(503,'Envio de e-mail indisponível.')
        return 202,dict(message='Se os dados estiverem corretos, o código chegará por e-mail. Verifique o spam.'),None
    if set(data)!={'username','password','mailCode','email','termsVersion','termsAccepted','registration'}:
        raise Failure(400,'Dados inválidos.')
    place=registration(data['registration'])
    if data['termsAccepted'] is not True or data['termsVersion']!=rules['terms']:
        raise Failure(400,'Confira os termos atuais.')
    password,code=data['password'],data['mailCode']
    if not password_valid(password) or not isinstance(code,str) or not re.fullmatch('[0-9]{8}',code):
        raise Failure(400,'Confira a senha e o código.')
    limit(db,'registration:'+ip,5,86400000)
    limit(db,'registration:global',100,86400000)
    with write(db):
        used=db.execute("""DELETE FROM member_mail_codes WHERE id=? AND digest=? AND
                        expires>? AND tries<5""",(challenge,mac(challenge,code),now())).rowcount
        if not used:
            db.execute('UPDATE member_mail_codes SET tries=tries+1 WHERE id=? AND tries<5',(challenge,))
    if not used:
        raise Failure(400,'Código inválido ou vencido.')
    salt=secrets.token_hex(32)
    encoded=salt+':'+hashlib.scrypt(password.encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex()
    recovery=digest(secrets.token_hex(32))
    with write(db):
        if db.execute('SELECT 1 FROM members WHERE username=?',(name,)).fetchone():
            raise Failure(409,'Identificador indisponível.')
        if address_matches(db,mail,email):
            raise Failure(409,'Este e-mail já tem uma conta. Use Esqueci minha senha.')
        if db.execute('SELECT page_count*page_size FROM pragma_page_count(),pragma_page_size()').fetchone()[0]>=25165824:
            raise Failure(503,'Armazenamento indisponível.')
        uid=str(uuid.uuid4())
        db.execute('INSERT INTO members(id,username,password,created_at,recovery_hash) VALUES(?,?,?,?,?)',
                   (uid,name,encoded,now(),recovery))
        db.execute('INSERT INTO metadata(key,value) VALUES(?,?)',('registration-city:'+uid,place))
        db.execute('INSERT INTO member_terms VALUES(?,?,?)',(uid,rules['terms'],now()))
        db.execute('INSERT INTO member_addresses VALUES(?,?)',(uid,fingerprint))
        remember(db,mail,uid,email)
        db.execute('INSERT INTO member_security_events(member_id,event,created_at) VALUES(?,?,?)',
                   (uid,'registered',now()))
    token=login(db,dict(username=name,password=password),False,ip,cfg['mfaKey'])
    return 201,session(db,False,token,rules,cfg['mfaKey']),token
