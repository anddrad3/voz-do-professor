import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, writeFile, readFile, rm, stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,randomBytes} from 'node:crypto';
import {protectArchive,recoverArchive} from '../scripts/recovery/archive-crypto.mjs';

test('Recovery envelope round-trips, rejects tampering and preserves existing destinations', async()=>{
 const dir=await mkdtemp(join(tmpdir(),'vdp-recovery-'));
 try {
  const pair=generateKeyPairSync('x25519'), bytes=randomBytes(2*1024*1024);
  const file=n=>join(dir,n);
  await writeFile(file('source'),bytes);
  await writeFile(file('pub'),pair.publicKey.export({type:'spki',format:'pem'}));
  await writeFile(file('priv'),pair.privateKey.export({type:'pkcs8',format:'pem'}));
  await protectArchive(file('source'),file('pub'),file('enc'));
  await recoverArchive(file('enc'),file('priv'),file('restored'));
  assert.deepEqual(await readFile(file('restored')),bytes);
  await assert.rejects(recoverArchive(file('enc'),file('priv'),file('restored')));
  const corrupt=await readFile(file('enc'));corrupt[corrupt.length-30]^=1;
  await writeFile(file('corrupt'),corrupt);
  await assert.rejects(recoverArchive(file('corrupt'),file('priv'),file('bad')));
  for(const n of ['bad','bad.partial']) await assert.rejects(stat(file(n)));
  assert.deepEqual(await readFile(file('source')),bytes);
 } finally { await rm(dir,{recursive:true,force:true}); }
});
