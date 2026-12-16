import { randomBytes } from 'node:crypto';
import { memberMail } from '../server/modules/member-mail.js';
export const mail = { key: randomBytes(32), send: async () => {} };
export async function verified(db, username, purpose = 'register') {
  const email = username + '@example.org';
  let mailCode;
  await memberMail(db, {
    ...mail,
    send: async (_, value) => {
      mailCode = value;
    },
  }).issue(purpose, username, email);
  return { email, mailCode };
}
