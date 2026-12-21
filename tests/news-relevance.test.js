import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewNews } from '../server/modules/news-relevance.js';
import { topics, limits, minimumScore } from '../server/modules/news-topics.js';

const news = (title, fields = {}) => ({ title, kind: 'content', type: 'Notícia', ...fields });

test('Curadoria pontua as prioridades dos professores sem exigir uma tag prévia', () => {
  for (const title of [
    'Piso salarial do magistério será reajustado',
    'Município anuncia plano de carreira docente',
    'Concurso para professores de Filosofia',
    'Formação de professores terá novas oficinas',
    'Redes de ensino ampliam oferta de educação básica',
    'Resolução altera a BNCC',
    'Professora denuncia assédio no trabalho',
    'FNDE abre regularização para escolas públicas',
    'Enem em classe hospitalar garante prova a pacientes em salas especiais',
    'Professores comentam segundo dia de prova do Enem',
    'Rede pública de ensino recebe novos materiais didáticos',
    'Universidade abre inscrições para licenciatura em História',
    'Reajuste para professores da faculdade de medicina',
  ]) {
    const result = reviewNews(news(title));
    assert.ok(result.visible, title);
    assert.ok(result.tags.includes('Educação'));
  }
  for (const rule of [...topics, ...limits]) {
    assert.ok(Number.isInteger(rule.score) && rule.score >= 0 && rule.score <= 100);
    assert.ok(rule.groups.length && rule.groups.every((g) => g.length && g.every((t) => t.trim())));
  }
});

test('Fonte, tags, IA e palavras soltas não comprovam vínculo com educação', () => {
  for (const title of [
    'Comissão aprova parcelamento de imóveis rurais',
    'Concurso para a área da saúde',
    'Reforma do piso de fábrica',
    'Corrida do MEC',
    'Pré-escolaresco',
    'Médicos avaliam o cenário econômico',
  ]) {
    const item = Object.freeze(
      news(title, {
        tags: Object.freeze(['Educação', 'Brasil', 'educacao']),
        sourceName: 'Secretaria da Educação',
        automatic: true,
        aiGenerated: true,
        body: 'Professoras em escolas públicas.',
        summary: 'Carreira docente',
      }),
    );
    const result = reviewNews(item);
    assert.equal(result.score, 0, title);
    assert.deepEqual(result.tags, ['Brasil']);
    assert.equal(item.tags.length, 3);
  }
  const health = reviewNews(
    news('Menopausa pode elevar risco de doenças, alerta professora da USP'),
  );
  assert.equal(health.educational, false);
  assert.equal(health.visible, false);
});

test('Tema educacional e visibilidade são independentes, inclusive quando o trecho expande o nome do exame', () => {
  for (const item of [
    news('Enamed avalia cursos de medicina'),
    news('Hospitais oferecem vagas em cursos de medicina', {
      excerpt: 'A lei trata da educação superior.',
    }),
    news('Candidatos do Enem conferem horários', {
      excerpt: 'O Exame Nacional do Ensino Médio começa hoje.',
    }),
    news('Sisu abre processo seletivo', { excerpt: 'O Ministério da Educação anunciou vagas.' }),
    news('Enade abre consulta de resultados'),
  ]) {
    const result = reviewNews(item);
    assert.ok(result.educational && !result.visible, item.title);
    assert.equal(result.tags[0], 'Educação');
  }
});

test('Correspondência exata, acentos, trechos de origem e corte inclusivo', () => {
  const item = news('Mudanças em Franca', {
    automatic: true,
    excerpt: 'ESCOLAS PÚBLICAS de Franca',
    tags: ['SP', 'educação'],
  });
  const result = reviewNews(item);
  assert.deepEqual(result.tags, ['Educação', 'SP']);
  assert.equal(result.score, reviewNews(news('escolas publicas '.repeat(10))).score);
  assert.equal(reviewNews(item, result.score).visible, true);
  assert.equal(reviewNews(item, result.score + 1).visible, false);
  assert.equal(reviewNews(news('Assunto geral'), 0).visible, true);
  assert.equal(reviewNews(news('Piso salarial docente'), 100).visible, true);
  assert.equal(reviewNews(news('Piso salarial docente')).visible, minimumScore <= 100);
  assert.throws(() => reviewNews(item, -1), RangeError);
  assert.throws(() => reviewNews(item, 101), RangeError);
  assert.equal(reviewNews(news('Lei de parcelamento', { type: 'Legislação' })), null);
  assert.equal(reviewNews(news('Saúde mental', { kind: 'story' })), null);
});
