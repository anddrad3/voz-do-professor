import { access, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { settings } from './settings.js';
import { buildRequest } from './agent.js';
import { retrieveContext, groundingSources } from './agent-context.js';
import { AiError } from './gemini.js';

// No HTTP endpoint. No account or visitor data. A consumed request is never repeated.
export async function checkOnce(db, gemini, dir) {
  const name = join(dir, '.agent-check');
  try {
    await access(name + '.request');
    await writeFile(name + '.consumed', '', { flag: 'wx', mode: 0o600 });
    await unlink(name + '.request');
  } catch (e) {
    if (['ENOENT', 'EEXIST'].includes(e.code)) return;
    throw e;
  }
  let status = 'disabled';
  try {
    const f = settings(db).features;
    if (f.agent && f.content && f.ai && gemini.status().interactiveEnabled) {
      const q = {
        area: 'salary',
        message: 'Qual é o piso salarial docente vigente na minha região? Cite a fonte oficial.',
        state: 'SP',
        city: 'Franca',
        history: [],
        focus: [],
      };
      const { prompt, grounded } = buildRequest(q, retrieveContext(db, q, f));
      const answer = await gemini.converse(prompt, 'deployment-check', { grounded });
      const count = groundingSources(answer).length;
      status =
        answer.text && count && answer.grounding?.searchEntryPoint?.renderedContent
          ? 'verified sources=' + count
          : 'unverified';
    }
  } catch (e) {
    status =
      e instanceof AiError
        ? e.status === 429
          ? 'limited'
          : e.message.includes('fontes verificáveis')
            ? 'ungrounded'
            : e.message.includes('recusou')
              ? 'provider-refused'
              : e.message.includes('concluída')
                ? 'incomplete'
                : 'provider-unavailable'
        : 'internal';
  }
  await writeFile(name + '.result', status + '\n', { mode: 0o600, flag: 'wx' });
}
