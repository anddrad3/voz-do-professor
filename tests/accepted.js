import { hash } from '../server/security.js';
import { TERMS_VERSION } from '../shared/terms.js';
export function accepted(db) {
  const raw = 'e'.repeat(64), at = Date.now();
  db.prepare('INSERT INTO members (id,username,password,recovery_hash,created_at) VALUES(?,?,?,?,?)').run('fixture','fixture','disabled','disabled',at);
  db.prepare('INSERT INTO member_sessions VALUES(?,?,?,?,?,?)').run(hash(raw),'fixture','fixture',at,at+60000,at);
  db.prepare('INSERT INTO member_terms VALUES(?,?,?)').run('fixture',TERMS_VERSION,at);
  return 'voz_member='+raw;
}
