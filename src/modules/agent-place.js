import { BRAZIL_STATES } from '../../shared/assistant.js';
import { normalize } from '../../shared/filter.js';
import { needsPlace } from '../../shared/agent-policy.js';
export function askPlace(form, area, defaults, getCities) {
  const panel = form.querySelector('.place-question');
  if (!panel) return () => ({});
  const input = form.elements.message;
  panel.innerHTML = `<strong>Onde devo pesquisar?</strong><div><label>Estado<select name="uf"><option value="">Selecione</option>${BRAZIL_STATES.map((uf) => `<option>${uf}</option>`).join('')}</select></label><label>Cidade (opcional)<input name="town" list="agent-towns" maxlength="80" autocomplete="off" placeholder="Todo o estado"></label></div><datalist id="agent-towns"></datalist><button type="button">Pesquisar no Brasil inteiro</button>`;
  const { uf, town } = form.elements;
  const towns = panel.querySelector('datalist');
  async function update() {
    towns.replaceChildren();
    if (!uf.value) return;
    const cities = await getCities();
    for (const [city, state] of cities)
      if (state === uf.value) towns.append(new Option(city, city));
  }
  uf.onchange = () => {
    town.value = '';
    void update();
  };
  function show() {
    if (panel.hidden) {
      panel.hidden = false;
      uf.value = defaults.state || '';
      town.value = defaults.city || '';
      void update();
    }
  }
  if (
    ['salary', 'jobs', 'contests'].includes(area) &&
    input.value &&
    needsPlace(area, input.value) &&
    !form.querySelector('[data-use]:checked')
  )
    show();
  panel.querySelector('button').onclick = () => {
    uf.value = town.value = '';
    input.value = input.value.replace(/na minha regi[aã]o/gi, 'no Brasil').replace(/\s+$/, '');
    if (needsPlace(area, input.value)) input.value += ' Em todo o Brasil.';
    panel.hidden = true;
    input.focus();
  };
  form.querySelector('[data-agent-clear]').addEventListener('click', () => {
    panel.hidden = true;
    uf.value = town.value = '';
  });
  return async (text, location, explicit) => {
    if (!['salary', 'jobs', 'contests'].includes(area) || form.querySelector('[data-use]:checked'))
      return location;
    if (!needsPlace(area, text)) {
      panel.hidden = true;
      return { state: '', city: '' };
    }
    if (!panel.hidden && uf.value) {
      const city = town.value.trim();
      const rows = await getCities();
      const found = rows.find(([name, s]) => s === uf.value && normalize(name) === normalize(city));
      if (city && !found && rows.length)
        throw Error('Confira a cidade e selecione uma opção do estado informado.');
      if (!explicit.state) return { state: uf.value, city: found?.[0] || city };
    }
    if (location.state) return location;
    show();
    uf.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'nearest' });
    throw Error(
      'Qual é o seu estado? Se quiser, informe também a cidade ou escolha o Brasil inteiro.',
    );
  };
}
