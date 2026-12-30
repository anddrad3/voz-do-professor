import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db.js';
import { settings, setFeatures } from '../server/modules/settings.js';
import { assessPassword, suggestPassword } from '../shared/password.js';
import { TERMS_VERSION } from '../shared/terms.js';
import { mail } from './mail-fixture.js';
import { memberMail, smtpSettings } from '../server/modules/member-mail.js';

test('senha: quatro classes, comprimentos, acentos e sugestões locais', () => {
  for (const s of ['abc123!a', 'ABC123!A', 'Abcdefg!', 'Abcdefg1', 'A1!abcd'])
    assert.equal(assessPassword(s).valid, false);
  assert.equal(assessPassword('Áébcde2?').level, 1);
  for (let i = 0; i < 100; i++) assert.ok(assessPassword(suggestPassword()).valid);
});
test('e-mail: endereço confirmado, validade, revogação, segundo fator e uso único', async (t) => {
  const db = openDatabase(':memory:');
  setFeatures(db, { ...settings(db).features, members: true });
  let otp;
  const conf = {
    ...mail,
    send: async (_, code) => {
      otp = code;
    },
  };
  const server = createApp(db, { mail: conf }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const post = (url, body) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/member/' + url, {
      method: 'POST',
      headers: { origin: 'http://127.0.0.1:3001', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const who = { username: 'testee', email: 'teacher@example.org' };
  assert.equal((await post('email-code', { ...who, purpose: 'register' })).status, 202);
  const input = { ...who, password: 'Professor5!', registration: 'Franca · SP', termsAccepted: true, termsVersion: TERMS_VERSION, mailCode: otp };
  assert.equal((await post('register', { ...input, password: 'inadequada' })).status, 400);
  for(const invalid of [{registration:undefined},{registration:'Franca · MG'},{termsAccepted:false},{termsVersion:undefined}]){
    assert.equal((await post('register',{...input,...invalid})).status,400);
  }
  assert.equal((await post('register', input)).status, 201);
  otp = null;
  const unknown = await post('email-code', {
    ...who,
    email: 'other@example.org',
    purpose: 'reset',
  });
  assert.equal(otp, null);
  const sent = await post('email-code', { ...who, purpose: 'reset' });
  assert.deepEqual(await unknown.json(), await sent.json());
  assert.ok(otp);
  const reset = { ...who, mailCode: otp, password: suggestPassword() };
  db.exec('UPDATE member_mail_codes SET expires=0');
  assert.equal((await post('recover', reset)).status, 400);
  await post('email-code', { ...who, purpose: 'reset' });
  reset.mailCode = otp;
  db.exec("UPDATE members SET mfa_secret='test-encrypted'");
  assert.equal((await post('recover', reset)).status, 200);
  assert.equal((await post('recover', reset)).status, 400);
  assert.equal(db.prepare('SELECT count(*) n FROM member_sessions').get().n, 0);
  assert.equal(db.prepare('SELECT mfa_secret FROM members').get().mfa_secret, 'test-encrypted');
  assert.ok(
    !JSON.stringify(db.prepare('SELECT * FROM member_addresses').all()).includes(who.email),
  );
  const service = memberMail(db, conf);
  await service.issue('reset', who.username, who.email);
  for (let i = 0; i < 5; i++)
    assert.throws(() => service.verify('reset', { ...who, mailCode: '00000000' }));
  assert.throws(() => service.verify('reset', { ...who, mailCode: otp }));
});

test('leituras da sala respeitam limite por titular sem consumir a cota de escrita', async () => {
  const { limiter } = await import('../server/security.js');
  const read = limiter(2, 60000, (r) => r.member.id),
    write = limiter(2, 60000, (r) => 'same-network');
  const use = (fn, id) => {
    let status = 0;
    fn(
      { member: { id } },
      {
        set() {
          return this;
        },
        status(code) {
          status = code;
          return { json: () => code };
        },
      },
      () => {
        status = 200;
      },
    );
    return status;
  };
  assert.equal(use(read, 'a'), 200);
  assert.equal(use(read, 'a'), 200);
  assert.equal(use(read, 'a'), 429);
  assert.equal(use(read, 'b'), 200);
  assert.equal(use(write, 'a'), 200);
  assert.equal(use(write, 'b'), 200);
  assert.equal(use(write, 'a'), 429);
});

test('SMTP do cPanel isola as credenciais e exige servidor HostGator', () => {
  const config = {
    MEMBER_MAIL_PROVIDER: 'hostgator',
    MEMBER_MAIL_FROM: 'portal@example.org',
    MEMBER_MAIL_KEY: 'x'.repeat(32),
    MEMBER_MAIL_SMTP_HOST: 'br01.hostgator.com.br',
    MEMBER_MAIL_APP_PASSWORD: 'test',
  };
  assert.equal(smtpSettings(config), null);
  config.MEMBER_MAIL_SMTP_PASSWORD = 'test';
  assert.equal(typeof smtpSettings(config).send, 'function');
  for (const host of ['', 'smtp.gmail.com', 'br01.hostgator.com.br.invalid', '127.0.0.1'])
    assert.equal(smtpSettings({ ...config, MEMBER_MAIL_SMTP_HOST: host }), null);
});

test('SMTP da hospedagem exige modo explícito, domínio local e chave forte', () => {
  const local = {
    MEMBER_MAIL_PROVIDER: 'alwaysdata',
    MEMBER_MAIL_FROM: 'escola@alwaysdata.net',
    MEMBER_MAIL_KEY: 'x'.repeat(32),
  };
  assert.equal(typeof smtpSettings(local).send, 'function');
  assert.equal(smtpSettings({ ...local, MEMBER_MAIL_KEY: '' }), null);
  assert.equal(smtpSettings({ ...local, MEMBER_MAIL_FROM: 'teste@example.org' }), null);
  assert.equal(smtpSettings({ ...local, MEMBER_MAIL_PROVIDER: 'gmail' }), null);
  assert.equal(
    smtpSettings({ ...local, MEMBER_MAIL_PROVIDER: 'outro', MEMBER_MAIL_APP_PASSWORD: 'test' }),
    null,
  );
});

test('cidade do cadastro só aparece a partir de cinco contas',async()=>{
 const {savePlace,placeCounts}=await import('../server/modules/registration.js');
 const db=openDatabase(':memory:');
 try{
 for(let i=0;i<6;i++){
  db.prepare('INSERT INTO members (id,username,password,recovery_hash,created_at) VALUES(?,?,?,?,?)').run(String(i),'usuario'+i,'disabled','disabled',Date.now());
  savePlace(db,String(i),i<5?'Franca · SP':'Recife · PE');
  if(i===3)assert.deepEqual(placeCounts(db),[{label:'Outras',value:4}]);
 }
 assert.deepEqual(placeCounts(db),[{label:'Franca · SP',value:5},{label:'Outras',value:1}]);
 }finally{db.close()}
});
