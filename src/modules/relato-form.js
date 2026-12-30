export const GRUPOS = [
  ['Saúde e bem-estar', ['Saúde mental', 'Esgotamento profissional', 'Ansiedade no trabalho', 'Acolhimento emocional', 'Equilíbrio entre trabalho e vida pessoal', 'Sobrecarga de trabalho']],
  ['Salário e carreira', ['Remuneração', 'Piso salarial', 'Jornada e horas extras', 'Plano de carreira', 'Contratação temporária', 'Estabilidade e vínculos', 'Licenças e afastamentos', 'Aposentadoria', 'Reconhecimento profissional']],
  ['Respeito e segurança', ['Assédio moral', 'Assédio sexual', 'Discriminação racial', 'Desigualdade de gênero', 'Diversidade e respeito', 'Violência contra professores', 'Segurança escolar', 'Bullying']],
  ['Convivência', ['Convivência em sala de aula', 'Relação com famílias', 'Relação com a gestão', 'Cooperação entre professores', 'Participação nas decisões', 'Liberdade de ensinar']],
  ['Formação', ['Formação inicial', 'Estágio e formação prática', 'Início da carreira', 'Formação continuada']],
  ['Etapas e modalidades', ['Educação infantil', 'Alfabetização', 'Ensino fundamental', 'Ensino médio', 'Educação de jovens e adultos', 'Educação do campo', 'Educação indígena e quilombola', 'Educação inclusiva', 'Acessibilidade', 'Atendimento educacional especializado']],
  ['Sala de aula', ['Projetos e práticas pedagógicas', 'Avaliação da aprendizagem', 'Materiais didáticos', 'Tecnologia e conectividade', 'Inteligência artificial na educação', 'Infraestrutura escolar', 'Experiências positivas e conquistas']]
];
const LIMITE = 5;
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

const seguro = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const limpa = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const icone = (d, t = 18, classe = '') => `<svg class="rf-i${t} ${classe}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  oculto: '<path d="M10.7 5.1A10.7 10.7 0 0 1 21.9 11.7a1 1 0 0 1 0 .7 10.7 10.7 0 0 1-1.4 2.5M14.1 14.2a3 3 0 0 1-4.2-4.2M17.5 17.5A10.7 10.7 0 0 1 2.1 12.3a1 1 0 0 1 0-.7 10.7 10.7 0 0 1 4.4-5.1M2 2l20 20"/>',
  pessoa: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  escudo: '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/>',
  busca: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  mais: '<path d="M5 12h14M12 5v14"/>',
  certo: '<path d="M20 6 9 17l-5-5"/>',
  cadeado: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  chave: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4M21 2l-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  mundo: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  volta: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  seta: '<path d="M12 19V5M5 12l7-7 7 7"/>'
};

export function relatoForm({ categorias = GRUPOS.flatMap((g) => g[1]), estado = '', cidade = '' } = {}) {
  const conhecidas = new Set(GRUPOS.flatMap((g) => g[1]));
  const grupos = GRUPOS.map(([nome, lista]) => [nome, lista.filter((c) => categorias.includes(c))]);
  const novas = categorias.filter((c) => !conhecidas.has(c));
  if (novas.length) grupos.push(['Outros temas', novas]); // categoria criada depois não some do formulário
  return `<section class="rf">
  <div class="rf-topo">
    <h2>Sua experiência pode ajudar outros professores</h2>
    <p>Envie pela sua conta. Para fotos próprias ou autorizadas, siga as orientações de envio por <span class="rf-junto">e-mail</span> <a href="${import.meta.env.BASE_URL}formularios/voz-do-professor.pdf" target="_blank" rel="noopener">no PDF</a>.</p>
  </div>
  <form data-form="member-story">
    <div class="rf-bloco">
      <section>
        <span class="rf-rotulo" id="rf-modo">Publicar como</span>
        <div class="rf-modo" role="radiogroup" aria-labelledby="rf-modo">
          <label><input type="radio" name="anonymous" value="on" checked>${icone(I.oculto)}Anônimo</label>
          <label><input type="radio" name="anonymous" value="">${icone(I.pessoa)}Nome ou pseudônimo</label>
        </div>
        <div class="rf-nome" data-nome hidden>
          <label class="rf-rotulo" for="rf-author">Nome ou pseudônimo público</label>
          <input class="rf-caixa" id="rf-author" type="text" name="author" maxlength="100" autocomplete="off">
          <span class="rf-erro" data-erro="author" role="alert" hidden></span>
        </div>
        <div class="rf-editor">
          <label for="rf-title">Título do relato</label>
          <textarea class="rf-titulo" id="rf-title" name="title" rows="1" required minlength="3" maxlength="240" placeholder="Resuma em uma frase"></textarea>
          <label for="rf-body">Seu relato</label>
          <textarea class="rf-texto" id="rf-body" name="body" rows="9" required minlength="20" maxlength="12000" placeholder="Conte o que aconteceu, como foi para você e o que pode ajudar quem passa pelo mesmo."></textarea>
          <div class="rf-regra"><span>${icone(I.escudo)}Não identifique alunos, menores de idade ou terceiros.</span><output data-letras>0 de 12.000</output></div>
        </div>
        <span class="rf-erro" data-erro="title" role="alert" hidden></span>
        <span class="rf-erro" data-erro="body" role="alert" hidden></span>
      </section>
      <section>
        <div class="rf-linha"><h3 id="rf-temas">Marque até cinco temas</h3><span class="rf-conta" data-conta role="status">0 de 5</span></div>
        <label class="rf-busca">${icone(I.busca)}<input type="search" data-busca aria-label="Buscar tema" placeholder="Buscar tema" autocomplete="off"></label>
        <div class="rf-grupos" role="group" aria-label="Grupos de temas">${grupos.map(([nome], i) => `<button type="button" data-grupo="${i}" aria-pressed="${i === 0}">${seguro(nome)}<b hidden></b></button>`).join('')}</div>
        <div class="rf-temas" role="group" aria-labelledby="rf-temas">${grupos.map(([, lista], i) => lista.map((c) => `<label data-do-grupo="${i}"${i ? ' hidden' : ''}><input type="checkbox" name="categories" value="${seguro(c)}">${icone(I.mais, 16, 'rf-mais')}${icone(I.certo, 16, 'rf-certo')}${seguro(c)}</label>`).join('')).join('')}</div>
        <p class="rf-dica" data-aviso-temas hidden></p>
      </section>
      <section>
        <h3>De onde você escreve</h3>
        <div class="rf-dupla">
          <div><label class="rf-rotulo" for="rf-state">Estado (opcional)</label>
            <select class="rf-caixa" id="rf-state" name="state"><option value="">Prefiro não informar</option>${UFS.map((uf) => `<option${uf === estado ? ' selected' : ''}>${uf}</option>`).join('')}</select></div>
          <div><label class="rf-rotulo" for="rf-city">Cidade (opcional)</label>
            <input class="rf-caixa" id="rf-city" type="text" name="city" maxlength="80" value="${seguro(cidade)}" autocomplete="off"></div>
        </div>
        <p class="rf-dica" data-aviso-cidade${cidade ? '' : ' hidden'}>Se a cidade é pequena, ela pode ajudar alguém a reconhecer você.</p>
      </section>
    </div>
    <aside class="rf-lado"><div class="rf-fixo">
      <div class="rf-previa" data-previa data-curto aria-hidden="true">
        <i class="rf-canto"></i><i class="rf-canto"></i>
        <div class="rf-card">
          <div class="rf-origem">${icone(I.pessoa, 15)}<span data-p-origem>Relato anônimo</span></div>
          <h4 class="rf-vazio" data-p-titulo>O título do seu relato</h4>
          <p class="rf-vazio" data-p-texto>O começo do texto aparece aqui.</p>
          <div class="rf-marcas" data-p-marcas><span class="rf-tipo">Relato</span></div>
        </div>
        <div class="rf-cursor"><svg viewBox="0 0 23 29"><path d="M3 2l17 12-8 1.5L8 23z" fill="currentColor" stroke="#fff" stroke-width="1.3"/></svg><b data-p-cursor>Anônimo</b></div>
      </div>
      <ul class="rf-notas">
        <li>${icone(I.cadeado)}<span>Só a moderação poderá abrir o texto antes da publicação.</span></li>
        <li>${icone(I.chave)}<span>Seu identificador da conta permanece restrito à gestão.</span></li>
        <li>${icone(I.mundo)}<span>A aprovação torna o relato público; ele deixa de ser confidencial.</span></li>
        <li>${icone(I.volta)}<span>Você pode acompanhar o envio e retirar sua autorização em <a href="#/perfil/envios">Meus envios</a>.</span></li>
      </ul>
    </div></aside>
    <div class="rf-bloco">
      <label class="rf-aceite"><input type="checkbox" name="consent" required><span>Autorizo a moderação a ler e publicar este relato conforme o nome ou anonimato escolhido. Confirmo que retirei dados pessoais de terceiros.</span></label>
      <span class="rf-erro" data-erro="consent" role="alert" hidden></span>
      <button class="rf-enviar">${icone(I.seta)}Enviar para moderação</button>
    </div>
  </form>
</section>`;
}

/* Comportamento. Fica no documento, então vale para o formulário inserido a qualquer momento. */
const doForm = (alvo) => alvo?.closest?.('.rf form');
const $ = (form, nome) => form.querySelector(`[data-${nome}]`);
const cresce = (el) => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };

function mostraTemas(form, grupo = form.dataset.grupo || '0') {
  form.dataset.grupo = grupo;
  const q = limpa($(form, 'busca').value);
  let achou = 0;
  form.querySelectorAll('[data-do-grupo]').forEach((l) => {
    l.hidden = q ? !limpa(l.textContent).includes(q) : l.dataset.doGrupo !== grupo;
    achou += !l.hidden;
  });
  form.querySelectorAll('[data-grupo]').forEach((b) => b.setAttribute('aria-pressed', !q && b.dataset.grupo === grupo));
  avisaTemas(form, achou);
}

function avisaTemas(form, achou = 1) {
  const cheio = form.querySelectorAll('[name=categories]:checked').length >= LIMITE;
  const p = $(form, 'aviso-temas');
  p.textContent = !achou ? 'Nenhum tema com esse nome. Tente outra palavra ou escolha um grupo.'
    : cheio ? 'Você já marcou cinco. Para trocar, desmarque um deles.' : '';
  p.hidden = !p.textContent;
}

function atualiza(form) {
  const campo = form.elements;
  const anonimo = campo.anonymous.value === 'on';
  const nome = campo.author.value.trim();
  const titulo = campo.title.value.trim();
  const texto = campo.body.value.trim();
  const marcados = [...form.querySelectorAll('[name=categories]:checked')];
  const cheio = marcados.length >= LIMITE;

  $(form, 'nome').hidden = anonimo;
  campo.author.required = !anonimo;
  $(form, 'aviso-cidade').hidden = !anonimo || !campo.city.value.trim();
  $(form, 'letras').textContent = `${campo.body.value.length.toLocaleString('pt-BR')} de 12.000`;

  form.querySelectorAll('[name=categories]').forEach((c) => { c.disabled = cheio && !c.checked; });
  const conta = $(form, 'conta');
  conta.textContent = `${marcados.length} de ${LIMITE}`;
  conta.toggleAttribute('data-cheio', cheio);
  form.querySelectorAll('[data-grupo]').forEach((b) => {
    const n = marcados.filter((c) => c.parentElement.dataset.doGrupo === b.dataset.grupo).length;
    b.lastElementChild.hidden = !n;
    b.lastElementChild.textContent = n;
  });
  avisaTemas(form);

  /* prévia */
  const poe = (chave, valor, vazio) => {
    const el = $(form, chave);
    el.textContent = valor || vazio;
    el.classList.toggle('rf-vazio', !valor);
  };
  poe('p-titulo', titulo, 'O título do seu relato');
  poe('p-texto', texto.slice(0, 400), 'O começo do texto aparece aqui.');
  $(form, 'previa').toggleAttribute('data-curto', texto.length < 150);
  $(form, 'p-origem').textContent = anonimo ? 'Relato anônimo' : nome ? `Relato de ${nome}` : 'Relato assinado';
  $(form, 'p-cursor').textContent = anonimo ? 'Anônimo' : nome || 'Você';
  const marcas = $(form, 'p-marcas');
  marcas.replaceChildren(marcas.firstElementChild, ...marcados.map((c) => Object.assign(document.createElement('span'), { textContent: c.value })));
}

const MENSAGENS = {
  title: (v) => (v.tooShort ? 'Use pelo menos 3 caracteres no título.' : 'Escreva um título para o relato.'),
  body: (v) => (v.tooShort ? 'Conte um pouco mais: o mínimo são 20 caracteres.' : 'Escreva o relato antes de enviar.'),
  author: () => 'Informe o nome de publicação ou escolha Anônimo.',
  consent: () => 'Marque a autorização para enviar.'
};
let focou = false;

document.addEventListener('invalid', (e) => {
  const form = doForm(e.target);
  const aviso = form?.querySelector(`[data-erro="${e.target.name}"]`);
  if (!aviso) return;
  e.preventDefault(); // troca o balão do navegador pela mensagem na página
  aviso.textContent = MENSAGENS[e.target.name](e.target.validity);
  aviso.hidden = false;
  if (!focou) { focou = true; e.target.focus(); setTimeout(() => { focou = false; }); }
}, true);

document.addEventListener('input', (e) => {
  const form = doForm(e.target);
  if (!form) return;
  if (e.target.matches('[data-busca]')) { mostraTemas(form); return; }
  if (e.target.name === 'title' && e.target.value.includes('\n')) e.target.value = e.target.value.replace(/\s*\n\s*/g, ' ');
  if (e.target.matches('textarea')) cresce(e.target);
  const aviso = form.querySelector(`[data-erro="${e.target.name}"]`);
  if (aviso && e.target.validity.valid) aviso.hidden = true;
  atualiza(form);
  if (e.target.name === 'anonymous' && e.target.value === '') form.elements.author.focus();
});

document.addEventListener('click', (e) => {
  const botao = e.target.closest?.('.rf [data-grupo]');
  if (!botao) return;
  const form = doForm(botao);
  $(form, 'busca').value = '';
  mostraTemas(form, botao.dataset.grupo);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !doForm(e.target)) return;
  if (e.target.name === 'title') { e.preventDefault(); e.target.form.elements.body.focus(); }
  if (e.target.matches('[data-busca]')) e.preventDefault();
});

for (const tipo of ['focusin', 'focusout']) {
  document.addEventListener(tipo, (e) => {
    const form = doForm(e.target);
    if (form) $(form, 'previa').dataset.foco = tipo === 'focusin' ? e.target.name || '' : '';
  });
}

// Depois do envio, submitStory chama form.reset(): a prévia e os temas voltam ao começo junto.
document.addEventListener('reset', (e) => {
  const form = doForm(e.target);
  if (!form) return;
  setTimeout(() => {
    form.querySelectorAll('textarea').forEach(cresce);
    form.querySelectorAll('[data-erro]').forEach((el) => { el.hidden = true; });
    mostraTemas(form, '0');
    atualiza(form);
  });
});
