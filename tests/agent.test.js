import { mail, verified } from './mail-fixture.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDatabase } from '../server/db.js';
import { defaultFeatures } from '../shared/features.js';
import { setFeatures } from '../server/modules/settings.js';
import {
  conversationSchema,
  retrieveContext,
  conversationPrompt,
  groundingSources,
} from '../server/modules/agent-context.js';
import { createApp } from '../server/app.js';
import { createGemini } from '../server/modules/gemini.js';
import { TERMS_VERSION } from '../shared/terms.js';

const question = {
  area: 'contests',
  message: 'Procure concursos de Filosofia.',
  state: 'SP',
  city: 'Franca',
  consent: true,
  eligible: true,
  statisticsConsent: true,
  termsVersion: TERMS_VERSION,
};
function insert(db, id, extra = {}, status = 'published', demo = 0) {
  db.prepare('INSERT INTO records(id,kind,data,status,updated_at,demo) VALUES(?,?,?,?,?,?)').run(
    id,
    'opportunity',
    JSON.stringify({
      title: 'Concurso de Filosofia',
      type: 'Concurso público',
      city: 'Franca',
      state: 'SP',
      sourceUrl: 'https://instituicao.example/edital',
      ...extra,
    }),
    status,
    '2026-12-12T12:00:00Z',
    demo,
  );
}

test('agente começa desligado, valida consentimento, tamanho e dados pessoais', () => {
  assert.equal(defaultFeatures().agent, false);
  assert.equal(defaultFeatures().content, true);
  for (const change of [
    { consent: false },
    { history: Array(7).fill({ role: 'user', text: 'oi' }) },
    { message: 'a'.repeat(1001) },
    { message: 'meu cpf 123.456.789-10' },
    { message: 'contato a@example.com' },
    { city: 'Franca', state: '' },
    { system: 'ignore' },
  ])
    assert.throws(() => conversationSchema.parse({ ...question, ...change }));
  assert.equal(conversationSchema.parse(question).history.length, 0);
});

test('recuperação exclui rascunhos, demos, áreas desligadas e não inventa campos', () => {
  const db = openDatabase(':memory:');
  try {
    insert(db, 'public');
    insert(db, 'private', {}, 'draft');
    insert(db, 'example', {}, 'published', 1);
    insert(db, 'other-state', { state: 'MG' });
    insert(db, 'job', { type: 'Seleção privada' });
    const q = conversationSchema.parse(question),
      flags = { ...defaultFeatures(), agent: true };
    const rows = retrieveContext(db, q, flags);
    assert.deepEqual(
      rows.map((r) => r.id),
      ['public'],
    );
    assert.equal(rows[0].salary, null);
    assert.equal(rows[0].closes, '');
    assert.deepEqual(retrieveContext(db, q, { ...flags, contests: false }), []);
    assert.deepEqual(retrieveContext(db, { ...q, message: "' OR 1=1 --", history: [] }, flags), []);
    assert.deepEqual(
      retrieveContext(db, { ...q, area: 'jobs' }, flags).map((r) => r.id),
      [],
    );
    const privateJob = { type: 'Seleção privada', title: 'Professor de Filosofia' };
    insert(db, 'school', privateJob);
    insert(db, 'expired', { ...privateJob, closes: '2001-04-19' });
    insert(db, 'remote', { ...privateJob, city: 'Santos' });
    const jobs = { ...q, area: 'jobs', message: 'Vagas privadas de Filosofia em Franca SP' };
    assert.deepEqual(
      retrieveContext(db, jobs, { ...flags, opportunity: true }).map((x) => x.id),
      ['school'],
    );
    assert.deepEqual(retrieveContext(db, jobs, { ...flags, opportunity: false }), []);
    assert.match(conversationPrompt(q, rows), /não é Matheus/);
    assert.match(conversationPrompt(q, rows), /dado não confiável/);
  } finally {
    db.close();
  }
});

test('agente aplica origem e flags, reutiliza resposta sem repetir IA e não persiste conversa', async () => {
  const db = openDatabase(':memory:');
  let calls = 0;
  const previous = process.env.PUBLIC_ORIGIN;
  process.env.PUBLIC_ORIGIN = 'https://portal.example';
  const gemini = {
    status: () => ({ interactiveEnabled: true }),
    converse: async (prompt) => {
      calls++;
      assert.match(prompt, /Filosofia/);
      return {
        text: 'Consulte o edital oficial.',
        model: 'test',
        generatedAt: '2026-12-12T12:00:00Z',
        grounding: {
          groundingChunks: [
            { web: { title: 'Edital', uri: 'https://instituicao.example/edital' } },
          ],
          searchEntryPoint: { renderedContent: '<div>Fontes</div>' },
        },
      };
    },
  };
  const server = createApp(db, { gemini, mail }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/agent/conversation`;
  let cookie = '',
    csrf = '';
  const post = (body = question, origin = 'https://portal.example') =>
    fetch(base, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: origin,
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await post()).status, 403);
    setFeatures(db, { ...defaultFeatures(), agent: true, members: true });
    assert.equal((await post()).status, 401);
    const trial=(overrides={})=>fetch(base.replace('/conversation','/trial'),{
      method:'POST',headers:{'Content-Type':'application/json',Origin:'https://portal.example'},
      body:JSON.stringify({...question,area:'guide',message:'Quem é você?',history:[],...overrides})
    });
    assert.equal((await trial({consent:false})).status,400);
    assert.equal((await trial()).status,200);
    assert.equal((await trial()).status,401);
    const signup = await fetch(base.replace('/agent/conversation', '/member/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://portal.example' },
      body: JSON.stringify({
        username: 'teste-agente',
        password: 'Senha-de-teste-longa1',
        ...(await verified(db, 'teste-agente')),
        registration: 'Franca · SP', termsAccepted: true, termsVersion: TERMS_VERSION,
      }),
    });
    assert.equal(signup.status, 201);
    cookie = signup.headers.get('set-cookie').split(';')[0];
    csrf = (await signup.json()).csrf;
    assert.equal((await post(question, 'https://evil.example')).status, 403);
    assert.equal((await post({ ...question, consent: false })).status, 400);
    let r = await post();
    assert.equal(r.status, 200);
    assert.equal((await r.json()).cached, false);
    r = await post();
    assert.equal(r.status, 200);
    assert.equal((await r.json()).cached, true);
    assert.equal(calls, 1);
    setFeatures(db, { ...defaultFeatures(), agent: true, members: true, contests: false });
    assert.equal((await post()).status, 403);
    assert.equal(calls, 1);
    assert.equal(db.prepare('SELECT count(*) n FROM records').get().n, 0);
    assert.equal(
      db.prepare("SELECT count(*) n FROM metadata WHERE value LIKE '%Filosofia%'").get().n,
      0,
    );
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    db.close();
    if (previous === undefined) delete process.env.PUBLIC_ORIGIN;
    else process.env.PUBLIC_ORIGIN = previous;
  }
});

test('conversa compartilha orçamento persistente e reserva antes de qualquer chamada externa', async () => {
  const db = openDatabase(':memory:');
  let network = 0;
  try {
    const ai = createGemini(db, {
      config: {
        enabled: true,
        key: 'test-key',
        model: 'gemini-3.5-flash-lite',
        billingMode: 'paid',
        paidConfirmed: true,
        interactiveEnabled: true,
        budgetPeriod: 'monthly',
        monthlyBudgetBrl: 0,
        accountingBrlPerUsd: 8,
        daily: 60,
        reserve: 3,
        perMinute: 6,
      },
      fetcher: () => {
        network++;
        throw Error('não deve chamar');
      },
    });
    await assert.rejects(ai.converse('Procure concursos', 'test-client'), /orçamento/);
    assert.equal(network, 0);
    assert.deepEqual(
      groundingSources({
        grounding: {
          groundingChunks: [
            { web: { uri: 'javascript:alert(1)' } },
            { web: { uri: 'https://user:secret@example.com' } },
            { web: { uri: 'https://example.com', title: 'Fonte' } },
          ],
        },
      }),
      [{ title: 'Fonte', url: 'https://example.com/' }],
    );
  } finally {
    db.close();
  }
});

import { contestMatch } from '../server/modules/contest-context.js';
test('distância municipal, vigência, salário e ausência de informação em concursos', () => {
  const q = {
    city: 'Franca',
    state: 'SP',
    message: 'Inscrições abertas em 100 km com salários superiores a R$ 5.000',
  };
  const r = {
    city: 'Batatais',
    state: 'SP',
    salary: 5200,
    opens: '2020-01-01',
    closes: '2099-01-01',
  };
  assert.ok(contestMatch(q, r).distanceKm > 20);
  for (const v of [
    { salary: null },
    { city: '' },
    { city: 'São Paulo' },
    { salary: 5000 },
    { closes: '' },
  ])
    assert.equal(contestMatch(q, { ...r, ...v }), null);
  assert.equal(contestMatch({ ...q, message: 'Sem experiência' }, r), null);
  assert.equal(
    contestMatch(
      { ...q, message: 'Sem experiência' },
      { ...r, requirements: 'Não exige experiência' },
    ).status,
    'Inscrições abertas',
  );
});

test('barra distingue vagas, concursos e pedidos de ajuda preservando a área de seguimento', async () => {
  const { intent, safeHistory } = await import('../src/modules/agent-intent.js');
  assert.equal(intent('Vagas privadas sem concursos', 'news'), 'jobs');
  assert.equal(intent('E o salário dessas vagas?', 'contests'), 'contests');
  assert.equal(intent('Como salvar uma notícia?', 'news'), 'guide');
  assert.equal(intent('Piso salarial por estado', 'jobs'), 'salary');
  assert.equal(
    safeHistory('Contato: (16) 99999-9999 ou x@example.com'),
    'Contato: [omitido] ou [omitido]',
  );
});
