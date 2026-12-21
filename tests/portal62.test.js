import test from 'node:test';
import assert from 'node:assert/strict';
import { guidance, needsPlace, needsWeb } from '../shared/agent-policy.js';
import { intent } from '../src/modules/agent-intent.js';
import { openDatabase } from '../server/db.js';
import { federalSync } from '../server/modules/federal-laws.js';

test('Bigode apresenta-se e distingue prática escolar de pedidos alheios', () => {
  assert.match(guidance({ message: 'Quem é você?' }), /Sou o Bigode/);
  for (const message of ['quanto é 1+1?', 'me ensine a fazer um bolo de limão'])
    assert.match(guidance({ message }), /Posso ajudar/);
  for (const message of [
    'Como ensinar frações em sala de aula?',
    'Quais são os planos de carreira para professores?',
    'Quais vagas privadas existem em Franca?',
    'Concursos públicos para professores',
  ])
    assert.equal(guidance({ message }), '');
  assert.equal(needsWeb({ area: 'guide', message: 'Como criar uma aula de História?' }), false);
  for (const text of [
    'Piso salarial',
    'Plano de carreira',
    'Vagas privadas',
    'Concursos públicos',
  ]) {
    const area = intent(text, 'news');
    assert.ok(needsPlace(area, text));
    assert.ok(!needsPlace(area, text + ' no Brasil'));
    assert.ok(needsWeb({ area, message: text }));
  }
});
test('Senado limita inclusões, ignora matérias alheias e preserva histórico ao reiniciar', async () => {
  const db = openDatabase(':memory:');
  try {
    const fetcher = async (url) =>
      new Response(
        JSON.stringify({
          ListaDocumento: {
            documentos: {
              documento: Array.from({ length: 9 }, (_, i) => ({
                id: String(i + 1),
                anoassinatura: '2026',
                tipo: 'LEI-n',
                dataassinatura: '14/04/2026',
                normaNome: 'Lei federal ' + (i + 1),
                ementa: i
                  ? 'Dispõe sobre a educação básica na rede pública de ensino.'
                  : 'Dispõe sobre a política de transportes.',
              })),
            },
          },
        }),
        { headers: { 'Content-Type': 'application/json' } },
      );
    const run = (day) => federalSync(db, fetcher)({ day, hour: 9 }, Date.now());
    assert.equal(await run('2026-12-20'), 6);
    assert.equal(await run('2026-12-20'), undefined);
    assert.equal(await run('2026-12-21'), 2);
  } finally {
    db.close();
  }
});

import { checkOnce } from '../server/modules/agent-check.js';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultFeatures } from '../shared/features.js';
import { setFeatures } from '../server/modules/settings.js';
test('Diagnóstico privado usa busca com orçamento e não repete a chamada', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vdp-test-'));
  const db = openDatabase(':memory:');
  try {
    setFeatures(db, { ...defaultFeatures(), ai: true, agent: true, content: true });
    let calls = 0;
    const gemini = {
      status: () => ({ interactiveEnabled: true }),
      async converse(prompt, client, options) {
        calls++;
        assert.ok(options.grounded);
        assert.match(prompt, /Franca/);
        return {
          text: 'resposta',
          grounding: {
            groundingChunks: [{ web: { uri: 'https://www.gov.br/mec/' } }],
            searchEntryPoint: { renderedContent: 'origem' },
          },
        };
      },
    };
    await checkOnce(db, gemini, dir);
    assert.equal(calls, 0);
    await writeFile(join(dir, '.agent-check.request'), '');
    await Promise.all([checkOnce(db, gemini, dir), checkOnce(db, gemini, dir)]);
    assert.equal(calls, 1);
    assert.equal(
      (await readFile(join(dir, '.agent-check.result'), 'utf8')).trim(),
      'verified sources=1',
    );
  } finally {
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('Diagnóstico de Trabalhos usa as duas perguntas das pílulas em Franca uma única vez', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vdp-check-'));
  const db = openDatabase(':memory:');
  try {
    setFeatures(db, { ...defaultFeatures(), ai: true, agent: true, opportunity: true, contests: true });
    const prompts = [];
    const gemini = {
      status: () => ({ interactiveEnabled: true }),
      async converse(prompt, client, options) {
        prompts.push(prompt);
        assert.ok(options.grounded);
        assert.match(prompt, /Franca/);
        return {
          text: 'teste',
          grounding: {
            groundingChunks: [{ web: { uri: 'https://www.gov.br/mec/' } }],
            searchEntryPoint: { renderedContent: 'origem' },
          },
        };
      },
    };
    await writeFile(join(dir, '.agent-check.request'), 'work');
    await checkOnce(db, gemini, dir);
    assert.equal(prompts.length, 2);
    assert.match(prompts[0], /Busque vagas privadas/);
    assert.match(prompts[1], /Busque concursos públicos/);
    assert.equal((await readFile(join(dir, '.agent-check.result'), 'utf8')).trim(),
      'jobs verified sources=1\ncontests verified sources=1');
    await writeFile(join(dir, '.agent-check.request'), 'work');
    await checkOnce(db, gemini, dir);
    assert.equal(prompts.length, 2);
  } finally {
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
