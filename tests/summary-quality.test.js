import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openDatabase } from '../server/db.js';
import {
  dailySummaries,
  sourceBody,
  commentsOnInput,
  usableSummary,
  withoutSummary,
} from '../server/modules/summary-quality.js';
import { cleanSummaries, restoreSummaries } from '../server/modules/summary-cleanup.js';
import { card } from '../src/ui.js';

const text =
  'Professores de Franca participam de oficinas de leitura. O grupo discute ações nas escolas.';
const data = {
  kind: 'content',
  type: 'Notícia',
  automatic: true,
  title: 'Oficinas para professores',
  sourceName: 'Agência Brasil / EBC',
  sourceUrl: 'https://example.org/?a=1&b=2',
  excerpt: text.repeat(4),
  aiGenerated: true,
  body: text,
  summary: text,
  summaryBasis: 'Resumo por IA limitado ao título, ementa ou trecho disponibilizado pela fonte.',
};

test('O limite de 300 exclui título, espaços, mensagens do importador e resumos', async () => {
  const title = 'Assunto '.repeat(29).trim();
  const small = [
    { id: '1', basis: title, data: { title, body: title } },
    { id: '2', data: { title, excerpt: 'x'.repeat(299) + '    ', summary: text.repeat(5) } },
    {
      id: '3',
      data: { title, body: 'Publicado por Jornal. Acesse a fonte para ler a matéria completa.' },
    },
  ];
  assert.equal(
    (await dailySummaries(small, { generate: () => assert.fail('Não chamar IA') })).size,
    0,
  );
  assert.equal(sourceBody({ data: { title, body: 'x'.repeat(300) } }).length, 300);
  assert.equal(sourceBody({ data: { title, body: title + '. ' + 'y'.repeat(299) } }), '');
});

test('O validador recusa comentários sobre a entrada, frases incompletas e números novos', () => {
  for (const phrase of [
    'O texto fornecido',
    'dados disponíveis',
    'conforme os dados limitados disponíveis na ementa',
    'NÃO há informações',
    'não foram fornecidos',
    'limita-se',
    'a fonte não detalha',
    'conteúdo fornecido',
    'Como os dados contêm apenas o título',
    'não há detalhes adicionais sobre',
    'O resumo explicita tal limitação',
    'O trecho recebido',
  ]) {
    assert.ok(commentsOnInput(phrase), phrase);
    assert.equal(usableSummary(phrase + '. ' + text), false);
  }
  assert.ok(usableSummary(text, text));
  assert.ok(usableSummary(text + ' Outra frase.'));
  assert.ok(!usableSummary(text.slice(0, -1)));
  assert.ok(!usableSummary(text + ' Foram 500 inscrições.', text));
  assert.ok(!usableSummary(text + ' ' + text));
});

test('Um único lote ignora respostas ruins e IDs estranhos sem descartar os vizinhos', async () => {
  const selected = [
    { id: '1', data: { title: 'Texto curto' } },
    { id: '2', data },
    { id: '3', data },
  ];
  let calls = 0;
  const result = await dailySummaries(selected, {
    generate: async (prompt) => {
      calls++;
      assert.deepEqual(
        JSON.parse(prompt.split('Dados: ')[1]).map((s) => s.id),
        ['2', '3'],
      );
      return {
        text: JSON.stringify({
          items: [
            null,
            { id: '1', summary: text },
            { id: '2', summary: 'O texto fornecido limita-se ao título. Outra frase.' },
            { id: '3', summary: text },
            { id: '77', summary: text },
          ],
        }),
        model: 'test',
      };
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual([...result.keys()], ['3']);
});

test('Ler na fonte não ressuscita o trecho no card e mantém Ouvir e o detalhe nas duas vistas', () => {
  for (const view of ['grid', 'list']) {
    const display = (sourceUrl) =>
      card({ ...withoutSummary(data), id: 'doc', sourceUrl }, { view, favorites: new Set() });
    const html = display(data.sourceUrl);
    assert.match(
      html,
      /href="https:\/\/example.org\/\?a=1&amp;b=2"[^>]+rel="noopener noreferrer"[^>]*>Ler na fonte/,
    );
    assert.match(html, /href="#\/detalhe\/doc"/);
    assert.match(html, /data-action="audio"/);
    assert.doesNotMatch(html, /news-summary|news-ai|Professores de Franca/);
    assert.doesNotMatch(display('javascript:void(0)'), /javascript:|Ler na fonte/);
  }
});

test('Cópia antes da limpeza, idempotência, reversão exata e proteção de edições posteriores', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'voz-resumos-'));
  const db = openDatabase(':memory:');
  t.after(() => {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const insert = db.prepare(
    'INSERT INTO records(id,kind,data,status,updated_at) VALUES(?,?,?,?,?)',
  );
  const meta = { ...data, body: 'Os dados disponíveis são incompletos.' };
  const put = (id, value, status = 'published', kind = 'content') =>
    insert.run(id, kind, JSON.stringify(value), status, '2026-12-20');
  put('1', meta);
  put('2', { ...data, excerpt: '' });
  put('3', data);
  put('4', { ...meta, automatic: false });
  put('5', meta, 'archived');
  put('6', meta, 'published', 'story');
  put('7', {
    ...data,
    sourceName: 'Assembleia Legislativa do Acre',
    type: 'Legislação',
    excerpt: '',
  });
  const read = () => db.prepare('SELECT * FROM records ORDER BY id').all();
  const before = read();
  const blocked = join(folder, 'file');
  writeFileSync(blocked, '');
  assert.throws(() => cleanSummaries(db, blocked));
  assert.deepEqual(read(), before);
  const report = cleanSummaries(db, folder);
  assert.equal(report.removed, 2);
  assert.equal(report.unknown, 1);
  assert.equal(cleanSummaries(db, folder).removed, 0);
  assert.deepEqual(read().slice(2), before.slice(2));
  const file = join(folder, report.backup);
  assert.equal(restoreSummaries(db, file), 2);
  assert.deepEqual(read(), before);
  const next = cleanSummaries(db, folder);
  db.exec("UPDATE records SET revision=revision+1 WHERE id='2'");
  const edited = read();
  assert.throws(() => restoreSummaries(db, join(folder, next.backup)), /Catálogo alterado/);
  assert.deepEqual(read(), edited);
  writeFileSync(file, '{}');
  assert.throws(() => restoreSummaries(db, file), /inválida/);
});

test('Uma edição só com títulos publica as fontes, sem repetir no dia seguinte ou chamar o gerador diário', async (t) => {
  const { createDailyAI } = await import('../server/modules/daily-ai.js');
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  let at = Date.parse('2026-10-27T11:30Z'),
    requests = 0;
  const gemini = {
    status: () => ({ enabled: true }),
    generate: async (prompt, options) => {
      if (options.purpose === 'daily') requests++;
      throw Error('offline');
    },
  };
  const feed =
    '<rss><channel><item><title>Escolas em Franca</title><link>https://www.agenciasp.sp.gov.br/educacao/franca/</link><pubDate>Mon, 26 Oct 2026 12:00:00 GMT</pubDate></item></channel></rss>';
  const daily = createDailyAI(db, gemini, {
    clock: () => at,
    fetcher: async (url) =>
      url === 'https://www.agenciasp.sp.gov.br/feed/'
        ? new Response(feed)
        : new Response('', { status: 503 }),
  });
  assert.equal((await daily.run()).updated, 4);
  at += 86400000;
  assert.equal((await daily.run()).waiting, true);
  assert.equal((await daily.run({ rebuild: true })).failed, true);
  assert.equal(requests, 0);
  assert.equal(
    db.prepare("SELECT count(*) n FROM records WHERE json_extract(data,'$.sourceOnly')=1").get().n,
    4,
  );
});
