import { normalize } from '../../shared/filter.js';
export function intent(text, fallback) {
  const q = normalize(text);
  if (/como (?:usar|enviar|salvar|acessar|recuperar|retirar|manter)|meus dados|anonimato/.test(q))
    return 'guide';
  if (
    /privad|particular|sem concursos?/.test(q) &&
    /vaga|emprego|contrat|escola|oportunidade/.test(q)
  )
    return 'jobs';
  if (/concurso|edital|selecao publica|processo seletivo publico/.test(q)) return 'contests';
  if (/piso|planos? de carreira/.test(q)) return 'salary';
  if (/legisla|direito|\blei\b/.test(q)) return 'law';
  if (/noticia|reportage/.test(q)) return 'news';
  if (/vagas?|emprego|privad|particular/.test(q))
    return fallback === 'contests' && !/emprego|privad|particular/.test(q) ? fallback : 'jobs';
  if (/salario|carreira/.test(q) && !['jobs', 'contests'].includes(fallback)) return 'salary';
  return fallback;
}
export function safeHistory(text) {
  return text
    .replace(
      /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{9,}\b|(?:\(\d{2}\)\s*)?\d{5}-\d{4}/gi,
      '[omitido]',
    )
    .slice(0, 1000)
    .trim();
}
