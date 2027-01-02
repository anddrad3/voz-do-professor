"""Chrome regression on the archived release or the local --site build. No live accounts."""
import hashlib
import io
import json
import mimetypes
import os
from pathlib import Path
import secrets
import sqlite3
import sys
from unittest.mock import patch
from urllib.parse import urlsplit
import zipfile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PACKAGE = ROOT / 'tmp/hostgator/vdp-684-0f9d5fc.zip'
PIN = '1650c1eeea3228f5c1db8542c6e5ce12c04f4a1c57af08b5c572aa923ba09c08'
PHASE4 = sys.argv[1:] == ['--phase4']
CANDIDATE = PHASE4 or sys.argv[1:] == ['--candidate']
if CANDIDATE:
    PACKAGE = ROOT / 'tmp/hostgator/portal-check.zip'
ORIGIN = 'https://isolated.invalid'
CHROME = os.getenv('CHROME_PATH', 'C:/Program Files/Google/Chrome/Application/chrome.exe')


def exercise(browser, bundle, width, scheme):
    from web import dispatch
    from runtime import Failure, now
    from accounts import otp
    from recovery import CODES, FLOW, digest
    contract = json.loads(bundle.read('contracts.json'))
    db = sqlite3.connect(':memory:', isolation_level=None)
    db.row_factory = sqlite3.Row
    db.executescript('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;' + contract['schema'])
    db.execute("INSERT INTO metadata VALUES('site-settings-v2',?)",
               (json.dumps(dict(features=dict(members=True))),))
    cfg = dict(origin=ORIGIN, admin=False, contact='help@example.invalid',
               mfaKey=os.urandom(32), mail=dict(key=secrets.token_hex(32)))
    address = 'browser@example.invalid'
    name = 'browser684'
    mail, errors, expected = [], [], []
    def delivery(settings, target, code, purpose):
        assert target == address
        mail.append((purpose, code))

    def serve(route):
        request = route.request
        url = urlsplit(request.url)
        if url.scheme != 'https' or url.netloc != 'isolated.invalid':
            return route.abort()
        if not url.path.startswith('/api/'):
            file = 'site' + ('/index.html' if url.path == '/' else url.path)
            if file not in bundle.namelist():
                return route.fulfill(status=404)
            mime = mimetypes.guess_type(file)[0] or 'application/octet-stream'
            if file.endswith('.js'):
                mime = 'text/javascript'
            return route.fulfill(body=bundle.read(file), content_type=mime)
        data = request.post_data_buffer or b''
        headers = request.all_headers()
        env = dict(REQUEST_METHOD=request.method, REQUEST_URI=url.path, QUERY_STRING=url.query,
                   HTTPS='on', HTTP_HOST=url.netloc, HTTP_ORIGIN=headers.get('origin', ''),
                   HTTP_COOKIE=headers.get('cookie', ''), HTTP_X_CSRF_TOKEN=headers.get('x-csrf-token', ''),
                   REMOTE_ADDR='127.0.0.1', CONTENT_TYPE=headers.get('content-type', ''),
                   CONTENT_LENGTH=str(len(data)))
        try:
            status, value, cookie = dispatch(db, contract['rules'], cfg, env, io.BytesIO(data))
        except Failure as exc:
            status, value, cookie = exc.status, {'error': exc.message}, None
        if status >= 400:
            if expected and expected[0] == (url.path, status):
                expected.pop(0)
            else:
                errors.append((url.path,status))
        if isinstance(cookie,list):
            # A list captures multiple Set-Cookie headers, apply each in this browser context.
            for item in cookie:
                pair,rest=item.split('; ',1)
                key,cookie_value=pair.split('=',1)
                path=rest.split(';')[0].split('=')[1]
                context.add_cookies([dict(name=key,value=cookie_value,domain=url.hostname,path=path,
                                          secure=True,httpOnly=True,sameSite='Strict')])
            cookie=None
        response = {'set-cookie': cookie} if cookie else {}
        return route.fulfill(status=status, json=value, headers=response)

    context = browser.new_context(viewport=dict(width=width, height=844), has_touch=width < 800,
                                  color_scheme=scheme, reduced_motion='reduce', service_workers='block')
    context.route('**/*', serve)
    page = context.new_page()
    page.set_default_timeout(9000)
    page.on('pageerror', lambda error: errors.append(error.name))
    def fit():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    def form(suffix):
        return page.locator('[data-form=member-'+suffix+']')
    def submit(f):
        f.locator('button[type=submit]').click()
    def read(purpose):
        action, value = mail.pop(0)
        assert action == purpose
        return value
    try:
        # Signup binds its transport as a default argument at import time.
        from contextlib import nullcontext
        if not PHASE4:
            from mailer import account
        from moderation import ec,ser,encode
        public = ec.generate_private_key(ec.SECP256R1()).public_key()
        info = dict(publicKey=encode(public.public_bytes(ser.Encoding.DER,ser.PublicFormat.SubjectPublicKeyInfo)),
                    keyId=secrets.token_hex(16))
        with patch('mailer.deliver', delivery), (nullcontext() if PHASE4 else patch.object(account, '__defaults__', (delivery,))), \
                patch('moderation.identity',return_value=(None,info)):
            page.goto(ORIGIN+'/#/perfil/cadastro')
            if PHASE4:
                reg = form('setup').first
                reg.locator('[name=username]').fill(name)
                reg.locator('[name=email]').fill(address)
                fit()
                submit(reg)
                reg.locator('[name=code]').wait_for()
                page.reload()
                reg.locator('[name=code]').fill(read('register'))
                password=secrets.token_hex(18)+'Za1!'
                reg.locator('[name=password]').fill(password)
                submit(reg)
                reg.locator('[name=signupState]').select_option('SP')
                reg.locator('[name=signupCity]').fill('Franca')
                reg.locator('[name=terms]').check()
                fit()
                submit(reg)
                seed=page.locator('.join-seed').text_content()
                assert page.locator('.join-qr img').get_attribute('src').startswith('data:image/png')
                assert page.locator('.join-qr').evaluate('e=>e.open') == (width>=760)
                assert db.execute('SELECT count(*) FROM members').fetchone()[0]==0
                page.reload()
                assert page.locator('.join-seed').text_content()==seed
                reg.locator('[name=code]').fill(otp(seed,now()//30000))
                submit(reg)
                codes=page.locator('.join-codes code')
                codes.first.wait_for()
                assert codes.count()==8 and reg.locator('button[type=submit]').is_disabled()
                backup=codes.first.text_content()
                swap_code=codes.nth(1).text_content()
                fit()
                reg.locator('[name=saved]').check()
                submit(reg)
                page.locator('[data-member-action=logout]').wait_for()
                use_mfa=True
            else:
                reg = form('register')
                reg.locator('[name=username]').fill(name)
                reg.locator('[name=email]').fill(address)
                reg.locator('[data-mail]').click()
                reg.locator('[data-mail-status]').filter(has_text='Enviamos').wait_for()
                reg.locator('[name=mailCode]').fill(read('register'))
                password = secrets.token_hex(18)+'Za1!'
                reg.locator('[name=password]').fill(password)
                reg.locator('[name=signupState]').select_option('SP')
                reg.locator('[name=signupCity]').fill('Franca')
                reg.locator('[name=terms]').check()
                fit()
                reg.get_by_role('button', name='Criar minha conta').click()
                page.locator('[data-member-action=logout]').wait_for()
                use_mfa = width != 768
                if use_mfa:
                    page.get_by_text('Segurança da conta', exact=True).click()
                    start = form('mfa-start')
                    start.locator('[name=password]').fill(password)
                    start.get_by_role('button').click()
                    seed = page.locator('.enroll code').text_content()
                    enroll = form('mfa-confirm')
                    enroll.locator('[name=code]').fill(otp(seed, now()//30000))
                    enroll.get_by_role('button').click()
                    enroll.wait_for(state='detached')
            with page.expect_response(ORIGIN+'/api/member/logout'):
                page.locator('[data-member-action=logout]').click()
            page.locator('[data-member-action=logout]').wait_for(state='detached')
            page.goto(ORIGIN+'/#/perfil')
            page.get_by_role('link', name='Esqueci minha senha').click()
            f = form('recovery')
            f.wait_for()
            page.clock.install()
            f.locator('[name=identifier]').fill(address if width < 800 else name)
            submit(f)
            code = f.locator('[name=code]')
            code.wait_for()
            fit()
            challenge = read('reset')
            uid = db.execute('SELECT id FROM members').fetchone()[0]
            if width in (390, 1366):
                # Advance only the disposable account's challenge or rate-limit window.
                if width == 390:
                    db.execute("UPDATE metadata SET value=json_set(value,'$.expires',0) WHERE key=?",
                               (FLOW+uid,))
                for attempt in range(1 if width == 390 else 5):
                    blocked = attempt == 4
                    expected.append(('/api/member/recovery/email',429 if blocked else 400))
                    wrong = '00000001' if challenge == '00000000' else '00000000'
                    code.fill(challenge if width == 390 else wrong)
                    with page.expect_response(ORIGIN+'/api/member/recovery/email'):
                        submit(f)
                    message = 'Aguarde 15 min' if blocked else 'Código inválido'
                    f.get_by_role('alert').filter(has_text=message).wait_for()
                    page.locator('form[data-form=member-recovery]:not([data-busy])').wait_for()
                if CANDIDATE and width == 1366:
                    restart = f.locator('[data-restart]')
                    assert f.locator('[data-send-again]').count()==0
                    page.clock.fast_forward(890000)
                    assert restart.is_disabled()
                    page.clock.fast_forward(12000)
                    db.execute('UPDATE member_limits SET until=0 WHERE until<=?', (now()+901000,))
                    db.execute("UPDATE metadata SET value=json_set(value,'$.expires',0) WHERE key=?",
                               (FLOW+uid,))
                    restart.click()
                    f.locator('[name=identifier]').fill(name)
                    submit(f)
                    code.wait_for()
                else:
                    resend = f.locator('[data-send-again]')
                    assert resend.is_disabled()
                    page.clock.fast_forward(61000)
                    db.execute('UPDATE member_limits SET until=0 WHERE until<=?',(now()+61000,))
                    resend.click()
                    f.locator('[data-sent]').filter(has_text='mais recente').wait_for()
                    assert not code.input_value() and resend.is_disabled()
                challenge = read('reset')
            code.fill(challenge)
            submit(f)
            if use_mfa:
                alt = f.locator('[data-alternative]')
                alt.wait_for()
                if width == 390:
                    if PHASE4:
                        token=backup
                    else:
                        # Issuance is a later module. Only seed a disposable hash here.
                        token = secrets.token_hex(12).upper()
                        db.execute('INSERT INTO metadata VALUES(?,?)', (CODES+uid, json.dumps([digest(token)])))
                    alt.click()
                    code.fill(token)
                else:
                    code.fill(otp(seed, now()//30000+1))
                fit()
                submit(f)
            new = secrets.token_hex(18)+'Az1!'
            f.locator('[name=password]').fill(new)
            fit()
            submit(f)
            f.get_by_role('heading', name='Senha alterada').wait_for()
            assert read('changed') is None and not mail
            assert not db.execute('SELECT 1 FROM member_sessions').fetchone()
            page.get_by_role('link', name='Voltar para entrar').click()
            login = form('login')
            login.locator('[name=username]').fill(name)
            login.locator('[name=password]').fill(new)
            if PHASE4:
                login.locator('[name=trust]').check()
            with patch('accounts.now', return_value=now()+90000):
                if use_mfa:
                    login.locator('[name=code]').fill(otp(seed, now()//30000+3))
                login.get_by_role('button', name='Entrar', exact=True).click()
                page.locator('[data-member-action=logout]').wait_for()
            if PHASE4:
                page.get_by_text('Segurança da conta',exact=True).click()
                page.locator('[data-devices]').click()
                page.locator('[data-device-list]').filter(has_text='Este aparelho').wait_for()
                page.locator('[data-revoke]').click()
                page.locator('[data-device-list]').filter(has_text='Nenhum aparelho').wait_for()
                security=page.locator('form[data-step=security]')
                security.locator('[name=password]').fill(new)
                security.locator('[name=code]').fill(swap_code)
                security.locator('[value=swap]').click()
                new_seed=page.locator('.join-seed').text_content()
                assert new_seed!=seed
                confirm=page.locator('form[data-step=confirm]')
                confirm.locator('[name=code]').fill(otp(new_seed,now()//30000))
                submit(confirm)
                page.locator('.join-codes code').first.wait_for()
                assert page.locator('.join-codes code').count()==8
                if width==390:
                    page.goto(ORIGIN+'/#/perfil/perdi')
                    page.reload()
                    lost=page.locator('form[data-step=lost]')
                    lost.locator('[name=username]').fill(name)
                    submit(lost)
                    proof=page.locator('form[data-step=email]')
                    proof.wait_for()
                    proof.locator('[name=code]').fill(read('factor'))
                    submit(proof)
                    page.get_by_role('heading',name='Pedido em espera').wait_for()
                    page.goto(ORIGIN+'/#/perfil/cancelar/'+read('cancel'))
                    confirm=page.locator('form[data-step=cancel]')
                    confirm.wait_for()
                    assert page.url.endswith('#/perfil/cancelar')
                    submit(confirm)
                    page.get_by_role('heading',name='Troca cancelada').wait_for()
                fit()
            assert not errors and not expected, (errors, expected)
            print('OK', 'candidate' if CANDIDATE else '6.8.4', 'register, recovery, notification and login',
                  width, scheme, flush=True)
    finally:
        context.close()
        db.close()


if __name__ == '__main__':
    if not __debug__ or (not CANDIDATE and hashlib.sha256(PACKAGE.read_bytes()).hexdigest() != PIN):
        raise SystemExit('Use the exact 6.8.4 package and enable assertions.')
    sys.path.insert(0, str(PACKAGE))
    with sync_playwright() as p, zipfile.ZipFile(PACKAGE) as bundle:
        chrome = p.chromium.launch(executable_path=CHROME)
        try:
            for w in (390, 768, 1366, 1920):
                for theme in ('light', 'dark'):
                    exercise(chrome, bundle, w, theme)
        finally:
            chrome.close()
