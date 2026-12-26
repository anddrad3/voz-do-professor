import { createHmac, randomInt } from 'node:crypto';
import { z } from 'zod';
import nodemailer from 'nodemailer';
import { clientAddress } from '../security.js';
export const address = z.string().trim().toLowerCase().max(254).email();
export const mailFields = { email: address, mailCode: z.string().regex(/^[0-9]{8}$/) };
export function smtpSettings(env = process.env) {
  const {
    MEMBER_MAIL_FROM: from,
    MEMBER_MAIL_APP_PASSWORD: pass,
    MEMBER_MAIL_KEY: key,
    MEMBER_MAIL_PROVIDER: provider = 'gmail',
  } = env;
  if (!address.safeParse(from).success || !key || key.length < 32) return null;
  // Do not fall back to a different provider or forward its credentials.
  let host, auth;
  if (provider === 'alwaysdata') {
    if (!/^[a-z0-9][a-z0-9-]{0,62}@alwaysdata[.]net$/.test(from)) return null;
    host = 'smtp-' + from.split('@')[0] + '.alwaysdata.net';
  } else if (provider === 'hostgator') {
    host = env.MEMBER_MAIL_SMTP_HOST;
    if (!/^br[0-9]+\.hostgator\.com\.br$/.test(host || '') || !env.MEMBER_MAIL_SMTP_PASSWORD)
      return null;
    auth = { user: from, pass: env.MEMBER_MAIL_SMTP_PASSWORD };
  } else if (provider === 'gmail' && pass) {
    host = 'smtp.gmail.com';
    auth = { user: from, pass };
  } else return null;
  const smtp = nodemailer.createTransport({
    host,
    port: 465,
    secure: true,
    ...(auth ? { auth } : {}),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return {
    key,
    send: async (to, code, purpose) => {
      const label = purpose === 'register' ? 'confirmar seu cadastro' : 'redefinir sua senha';
      await smtp.sendMail({
        from: { name: 'Voz do Professor', address: from },
        to,
        subject: 'Voz do Professor • Código para ' + label,
        text:
          'Seu código para ' +
          label +
          ' é ' +
          code +
          '.\n\nVálido por 10 minutos e para um único uso. Nunca compartilhe o código. Se não fez este pedido, ignore esta mensagem.',
      });
    },
  };
}
export function memberMail(db, config) {
  const mac = (...parts) =>
    createHmac('sha256', config.key).update(JSON.stringify(parts)).digest('hex');
  const identity = (username, email) => mac('addr', username, email);
  const challenge = (purpose, user, email) => mac('code', purpose, user, email);
  const available = () => {
    if (!config)
      throw Object.assign(Error('Envio de e-mail ainda indisponível. Tente mais tarde.'), {
        status: 503,
      });
  };
  function issue(purpose, username, email) {
    available();
    const now = Date.now();
    db.prepare('DELETE FROM member_mail_codes WHERE expires<=?').run(now);
    const code = String(randomInt(10000000, 100000000)),
      id = challenge(purpose, username, email);
    const digest = mac(id, code);
    db.prepare('INSERT OR REPLACE INTO member_mail_codes VALUES(?,?,?,0)').run(
      id,
      digest,
      now + 600000,
    );
    return Promise.resolve()
      .then(() => config.send(email, code, purpose))
      .catch(() => {
        db.prepare('DELETE FROM member_mail_codes WHERE id=? AND digest=?').run(id, digest);
        console.warn('Falha na entrega de código de conta. Verifique o remetente.');
      });
  }
  function verify(purpose, { username, email, mailCode }) {
    available();
    const id = challenge(purpose, username, email);
    const used = db
      .prepare('DELETE FROM member_mail_codes WHERE id=? AND digest=? AND expires>? AND tries<5')
      .run(id, mac(id, mailCode), Date.now());
    if (!used.changes) {
      db.prepare('UPDATE member_mail_codes SET tries=tries+1 WHERE id=? AND tries<5').run(id);
      throw Object.assign(
        Error('Código inválido ou vencido. Confira os dados ou solicite outro.'),
        { status: 400 },
      );
    }
    return identity(username, email);
  }
  function install(r, username, budget) {
    r.post('/email-code', (req, res) => {
      const input = z
        .object({ purpose: z.enum(['register', 'reset']), username, email: address })
        .strict()
        .parse(req.body);
      available();
      const { purpose, email, username: name } = input;
      budget(db, 'mail-ip:' + clientAddress(req), 10, 3600000);
      budget(db, 'mail-addr:' + email, 4, 3600000);
      budget(db, 'mail-user:' + name, 5, 3600000);
      const ok =
        purpose === 'register' ||
        db
          .prepare(
            "SELECT 1 FROM member_addresses a JOIN members m ON m.id=a.member_id WHERE m.username=? AND a.fingerprint=? AND m.status='active'",
          )
          .get(name, identity(name, email));
      budget(db, 'mail-global', 100, 86400000);
      if (ok) {
        void issue(purpose, name, email);
      }
      res.status(202).json({
        message:
          'Se os dados estiverem corretos, o código chegará por e-mail. Verifique também o spam.',
      });
    });
  }
  return { install, verify, issue, enabled: !!config };
}
