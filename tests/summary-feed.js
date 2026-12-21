// Realistic synthetic feed for tests that exercise a daily model request.
export function educationFeed(url, date = 'Tue, 27 Oct 2026 08:00:00 GMT') {
  if (url !== 'https://agenciabrasil.ebc.com.br/rss/educacao/feed.xml')
    return new Response('', { status: 503 });
  const paragraph =
    'A formação reúne professores da rede pública em Franca. As oficinas abordam leitura, escrita e práticas em sala de aula. Os participantes compartilham experiências sobre projetos de incentivo à leitura, trocam materiais e participam de encontros com a equipe pedagógica. O programa inclui atividades individuais e coletivas nas escolas.';
  return new Response(
    `<rss><channel><item><title>Formação de professores em Franca</title><link>https://agenciabrasil.ebc.com.br/educacao/noticia/formacao</link><dc:creator>Agência Brasil</dc:creator><description>${paragraph}</description><pubDate>${date}</pubDate></item></channel></rss>`,
  );
}
