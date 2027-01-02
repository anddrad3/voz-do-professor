"""HostGator TLS delivery and one-use challenges compatible with member-mail.js."""
import json
import re
import smtplib
import ssl
import subprocess
from email.policy import SMTP
from email.utils import formatdate,make_msgid
import unicodedata
from email.message import EmailMessage
from runtime import Failure

ADDRESS=re.compile(r"[a-z0-9_+'-]+(?:\.[a-z0-9_+'-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,63}")


def deliver(mail, recipient, code, purpose):
    if (purpose not in ('register','reset','changed','factor','cancel','swapped')
            or (purpose=='cancel' and not re.fullmatch('[0-9a-f]{64}',code))
            or (purpose in ('register','reset','factor') and not re.fullmatch(r'[0-9]{8}',code))
            or len(recipient)>254 or not ADDRESS.fullmatch(recipient)):
        raise ValueError('Mensagem inválida')
    msg=EmailMessage()
    msg['From']='Voz do Professor <'+mail['sender']+'>'
    msg['To']=recipient
    msg['Date']=formatdate(localtime=False)
    msg['Message-ID']=make_msgid(domain='vozdoprofessor.com.br')
    msg['Subject']='Voz do Professor • '+dict(register='Cadastro',reset='Recuperação de senha',changed='Senha alterada',factor='Confirmar autenticador',cancel='Pedido de troca do autenticador',swapped='Autenticador alterado')[purpose]
    if purpose=='cancel':
        msg.set_content('Foi solicitada a substituição do autenticador. O atual continua funcionando. '
                        'Depois de 72 horas, volte a Perdi o autenticador e confirme o e-mail novamente. '
                        'O pedido vence em 7 dias. Se não foi você, cancele agora pelo link e altere a senha.\n\n'
                        'https://vozdoprofessor.com.br/#/perfil/cancelar/'+code)
    elif purpose=='swapped':
        msg.set_content('O autenticador foi substituído e as sessões encerradas. Se não foi você, recupere o acesso pelo portal.')
    elif purpose=='changed':
        msg.set_content('A senha da sua conta foi alterada e todas as sessões foram encerradas. '
                        'Se não foi você, acesse vozdoprofessor.com.br e recupere o acesso imediatamente. '
                        'Nunca informe códigos por e-mail.')
    else:
        ttl=15 if purpose=='reset' else 10
        action='recuperar sua senha' if purpose=='reset' else 'configurar um autenticador' if purpose=='factor' else 'confirmar seu cadastro'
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
