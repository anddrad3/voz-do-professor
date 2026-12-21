import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { settings } from './settings.js';
import { buildRequest } from './agent.js';
import { guidance, pillQuestions } from '../../shared/agent-policy.js';
import { agentAreas, retrieveContext, groundingSources } from './agent-context.js';
import { AiError } from './gemini.js';

// No HTTP endpoint. No account or visitor data. A consumed request is never repeated.
export async function checkOnce(db, gemini, dir) {
  const name = join(dir, '.agent-check');
  let mode;
  try {
    mode = (await readFile(name + '.request', 'utf8')).trim();
    if (mode && mode !== 'work') return;
    await writeFile(name + '.consumed', '', { flag: 'wx', mode: 0o600 });
    await unlink(name + '.request');
  } catch (e) {
    if (['ENOENT', 'EEXIST'].includes(e.code)) return;
    throw e;
  }
  const results = [];
  for (const area of mode === 'work' ? ['jobs', 'contests'] : ['salary']) {
    const status = await checkArea(db, gemini, area);
    results.push(mode ? area + ' ' + status : status);
  }
  await writeFile(name + '.result', results.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
}

async function checkArea(db, gemini, area) {
  let status = 'disabled';
  try {
    const f = settings(db).features;
    if (f.agent && f[agentAreas[area]] && f.ai && gemini.status().interactiveEnabled) {
      const q = {
        area,
        message: pillQuestions[area],
        state: 'SP',
        city: 'Franca',
        history: [],
        focus: [],
      };
      const { prompt, grounded } = buildRequest(q, retrieveContext(db, q, f));
      if (guidance(q) || !grounded) return 'unexpected-routing';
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
  return status;
}
