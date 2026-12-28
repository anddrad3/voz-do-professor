import { normalize } from './filter.js';

export const pillQuestions = Object.freeze({
  salary: 'Qual é o piso salarial docente vigente na minha região? Cite a fonte oficial.',
  jobs: 'Busque vagas privadas para professores na minha região.',
  contests: 'Busque concursos públicos para professores com inscrições abertas na minha região.',
});

export const education =
  /\b(fontes?|contexto|conteudos?|avaliac\w*|freire|alfabetizar|matricul\w*|coordenador\w*|gestao escolar|dificuldade de leitura|metodos de estudo|curriculo|provas?|aprendizado|capacitacao|cursos?|bolsas?|formacao|redacao|atividades?|exercicios?|seminario|didatica|redacao|alfabetizacao|aprend\w*|ensinar|avaliar|licenca|preparar uma aula|inclus\w*|autores?|dissertacao|sala|alfabetizar|saude mental|bullying|dislexia|estagio|educa\w*|docen\w*|professor\w*|escola\w*|magisterio|ensino|aprendiz\w*|alfabet\w*|pedagog\w*|aulas?|turmas?|alun\w*|estud\w*|disciplina\w*|didatic\w*|curso\w*|escolar\w*|prova\w*|vestibular\w*|universi\w*|faculdad\w*|formacao|mestrad\w*|doutorad\w*|licenciatura\w*|graduac\w*|curricul\w*|metodologi\w*|avaliacao|inclusao|bullying|autismo|tcc|artigos?|pesquisa\w*|academi\w*|referencia\w*|bibliografi\w*|abnt|histori\w*|geograf\w*|filosof\w*|matematica|ciencias?|biologia|fisica|quimica|linguagem|literatura|portugues|ingles|sociologia|bimestre|bercario|creche|enem|bncc|ldb|mec|pne|eca|fundeb|inep|pibid|saeb|ideb|sisu|prouni|capes|eja|aee|concurso\w*|edita\w*|inscri\w*|vaga\w*|emprego\w*|contrat\w*|selecao|carreira\w*|piso|salari\w*|remuneracao|legisla\w*|direitos?|leis?|noticia\w*|reportagen\w*|portal|plataforma|site|bigode|mascote|perfil|conta|senha|salvar|favoritos?|relatos?|estatisticas?|alertas?|radar|transparencia|publicac\w*|acervo|formulario|dados|visualizac\w*|alcance|anonimato|pdf)\b/;
export function guidance(q) {
  const s = normalize(q.message)
    .replace(/[?!.,]+$/, '')
    .trim();
  if (
    /^(oi|ola|bom dia|boa tarde|boa noite|quem (e (voce|vc|o bigode)|voce e)|qual (e )?(o )?(seu|teu) nome|o que (voce|vc) (faz|sabe fazer|pode fazer)|se apresente|ajuda)$/.test(
      s.replace(/^(oi|ola)[, !]+/, ''),
    )
  )
    return 'Sou o Bigode, mascote e assistente de IA do Voz do Professor. Posso ajudar com sua prática em sala de aula, explicar notícias e leis da educação ou procurar vagas e concursos. O que você quer descobrir?';
  if (/como (faco para )?(enviar|mandar|publicar) (um |meu )?relato/.test(s))
    return 'Entre em Minha Sala de Aula e procure o formulário de relato. Escolha as categorias e como quer aparecer, escreva sua experiência e envie para moderação.';
  if (/como (faco para )?(salvar|favoritar) (uma )?(noticia|publicacao)/.test(s))
    return 'Entre em Minha Sala de Aula e toque no marcador da publicação. Ela ficará em Publicações que você salvou.';
  if (/como (recuperar|redefinir)/.test(s) && /senha|acesso/.test(s))
    return 'Na Minha Sala de Aula, abra Esqueci minha senha. Informe o identificador e o e-mail do cadastro. Use o código recebido apenas no formulário.';
  if (/^(obrigad[ao]|valeu|agradeco)$/.test(s))
    return 'Por nada! Se quiser, podemos continuar de onde paramos.';
  const follow =
    q.history?.some((t) => t.role === 'user' && education.test(normalize(t.text))) &&
    /^(e |mas |tambem|so |agora |mais |quais|por que|onde|quando|qual|como|pode |continue|sim|nao|resuma|explique|mostre|em |para |perto|acima|abaixo|ate |outr)/.test(
      s,
    );
  if (
    /^(quanto (e|da) |calcule |resolva )?[\d\s+*/()=-]+$/.test(s) ||
    (/bolo|receita de|culinaria|futebol|aposta/.test(s) &&
      !/(aula|didatic|aluno|pedagog|escolar)/.test(s)) ||
    (!education.test(s) && !follow && !q.document && !q.focus?.length)
  )
    return 'Posso ajudar com educação, trabalho docente e o Voz do Professor. Se a ideia for usar esse tema em aula, diga a turma e o que você quer ensinar.';
  return '';
}
export function needsPlace(area, message) {
  return (
    ['salary', 'contests', 'jobs'].includes(area) &&
    !/\b(nacional|brasil|todo o pais|qualquer (estado|lugar)|sem regiao)\b/.test(normalize(message))
  );
}
export function needsWeb(q) {
  return (
    ['jobs', 'contests', 'law', 'salary'].includes(q.area) ||
    /noticia|atual|hoje|edital|vigente|fonte|pesquise|referencia|data|regulamento|legisla|norma|recente|\b(lei|bncc|eca|ldb|mec|20\d\d)\b/.test(
      normalize(q.message),
    )
  );
}
