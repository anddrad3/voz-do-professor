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
