import { TERMS, TERMS_VERSION } from '../../shared/terms.js';
import { state } from '../api.js';
import { h } from '../ui.js';
const KEY = 'voz-terms-accepted';
export function installTermsGate() {
  let accepted = false;
  try {
    accepted = localStorage.getItem(KEY) === TERMS_VERSION;
  } catch {}
  const gate = document.createElement('dialog');
  gate.className = 'terms-gate';
  gate.setAttribute('aria-labelledby', 'terms-gate-title');
  gate.setAttribute('aria-describedby', 'terms-gate-description');
  gate.innerHTML = `<div class="terms-gate-content"><div><span class="eyebrow">Antes de continuar</span><h2 id="terms-gate-title">Termos e Condições</h2><p id="terms-gate-description">Leia as condições de uso. O aceite fica somente neste navegador; limpar os dados locais faz este aviso aparecer novamente. Ler é livre. A primeira pergunta à IA pode ser feita como visitante. A conta permite continuar a conversa, salvar conteúdos e enviar relatos.</p><details><summary>Ler os termos completos · ${h(TERMS_VERSION)}</summary><div class="terms-preview">${TERMS.map(([title, body]) => `<h3>${h(title)}</h3><p>${h(body)}</p>`).join('')}</div></details></div><button class="button primary" type="button" data-accept-terms>Aceito os termos e condições</button></div>`;
  document.body.append(gate);
  gate.addEventListener('cancel', (event) => event.preventDefault());
  gate.querySelector('[data-accept-terms]').addEventListener('click', () => {
    accepted = true;
    try {
      localStorage.setItem(KEY, TERMS_VERSION);
    } catch {}
    gate.close();
    window.dispatchEvent(new Event('voz-terms-accepted'));
  });
  const sync = () => {
    if (!state.memberUser || accepted) {
      if (gate.open) gate.close();
      return;
    }
    if (!gate.open) gate.showModal();
  };
  window.addEventListener('classroom-loaded', sync);
  window.addEventListener('voz-member-ready', sync);
  window.addEventListener('voz-session-ended', () => gate.close());
  window.addEventListener('voz-terms-accepted', () => {
    accepted = true;
    sync();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || event.key === null) accepted = event.newValue === TERMS_VERSION;
    sync();
  });
  window.addEventListener('voz-local-cleared', (event) => {
    if (event.detail?.sessionOnly) return;
    accepted = false;
  });
}
