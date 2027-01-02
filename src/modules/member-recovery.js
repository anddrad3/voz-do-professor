import { field } from '../ui.js';
import { memberRequest } from './member-client.js';
import { passwordFields } from './member-password.js';
import './member-recovery.css';

const stages = ['Conta', 'E-mail', 'Autenticador', 'Nova senha'];
const sessions = new WeakMap();

function stepContent(stage) {
  const code = field(
    'code',
    'Código de 8 números',
    '',
    'text',
    'autocomplete="one-time-code" inputmode="numeric" required maxlength="8" pattern="[0-9]{8}"',
  );
  const content = {
    request: [
      0,
      'Esqueceu a senha?',
      'Use o e-mail do cadastro ou seu identificador.',
      field(
        'identifier',
        'Identificador ou e-mail',
        '',
        'text',
        'required maxlength="254" autocapitalize="none" spellcheck="false" autocomplete="username"',
      ) +
        '<small>Se sua conta é anterior a esta atualização, use primeiro o e-mail cadastrado. Depois de confirmar a troca, você também poderá usar o identificador.</small>',
      'Enviar código',
    ],
    email: [
      1,
      'Confira seu e-mail',
      'Se existir uma conta com esses dados, o código chega em até 2 minutos.',
      code +
        '<small>O código vale por 15 minutos. Confira também o spam e a aba Promoções.</small><button type="button" data-send-again disabled>Enviar de novo em 60 s</button><span role="status" data-sent></span>',
      'Continuar',
    ],
    factor: [
      2,
      'Agora o autenticador',
      'Digite o código do Voz do Professor que aparece no aplicativo.',
      field(
        'code',
        'Código do autenticador',
        '',
        'text',
        'required maxlength="6" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"',
      ) + '<button type="button" data-alternative>Usar um código de recuperação</button><a class="access-switch" href="#/perfil/perdi">Perdi o autenticador e os códigos</a>',
      'Continuar',
    ],
    password: [
      3,
      'Escolha a nova senha',
      'A troca encerra as sessões em todos os aparelhos. Seu autenticador e a frase do cofre permanecem como estão.',
      passwordFields('recovery'),
      'Trocar a senha',
    ],
  }[stage];
  const [index, title, desc, inputs, button] = content;
  return `<ol class="reset-progress" aria-label="Recuperação de senha">${stages.map((s, i) => `<li ${i === index ? 'aria-current="step"' : ''} class="${i <= index ? 'reached' : ''}">${s}</li>`).join('')}</ol>
 <h1 tabindex="-1">${title}</h1><p>${desc}</p>${inputs}
 <button type="submit" class="button primary">${button}</button>
 ${stage !== 'request' ? '<button type="button" data-restart>Recomeçar</button>' : ''}`;
}
export function recoveryCard() {
  return `<section class="single-access"><article class="card recovery-card">
 <form class="stack" data-form="member-recovery" method="post">${stepContent('request')}</form>
 <a class="access-switch" href="#/perfil">Voltar para entrar</a></article></section>`;
}
function countdown(form) {
  const b = form.querySelector('[data-send-again]');
  const until = Date.now() + 60000;
  function tick() {
    if (!b.isConnected) return;
    const left = Math.ceil((until - Date.now()) / 1000);
    b.disabled = left > 0;
    b.textContent = left > 0 ? 'Enviar de novo em ' + left + ' s' : 'Enviar de novo';
    if (left > 0) setTimeout(tick, 1000);
  }
  tick();
}
const start = (identifier) => memberRequest('/recovery/request', 'POST', { identifier });

function showCooldown(form) {
  sessions.set(form, { stage: 'blocked' });
  form.reset();
  form.innerHTML = `<h1 tabindex="-1">Limite de tentativas</h1>
    <p role="alert">Aguarde 15 minutos para pedir outro código. Sua senha continua a mesma.</p>
    <button type="button" data-restart disabled>Recomeçar</button>`;
  const button = form.querySelector('[data-restart]');
  const until = Date.now() + 900000;
  function remaining() {
    if (!button.isConnected) return;
    const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    button.disabled = seconds > 0;
    if (!seconds) {
      button.textContent = 'Recomeçar';
      form.querySelector('[role=alert]').textContent = 'Você já pode solicitar outro código.';
      return;
    }
    button.textContent = 'Recomeçar em ' + Math.floor(seconds / 60) + ':' +
      String(seconds % 60).padStart(2, '0');
    setTimeout(remaining, 1000);
  }
  remaining();
  form.querySelector('h1').focus();
}

export async function submitRecovery(form) {
  const state = sessions.get(form) || { stage: 'request' };
  if (state.resending || state.stage === 'blocked') return;
  let answer;
  if (state.stage === 'request') {
    state.identifier = form.elements.identifier.value.trim();
    answer = { ...(await start(state.identifier)), stage: 'email' };
  } else {
    const field = state.stage === 'password' ? 'password' : 'code';
    try {
      answer = await memberRequest('/recovery/' + state.stage, 'POST', {
        ticket: state.ticket,
        [field]: form.elements[field].value,
      });
    } catch (error) {
      if (form.isConnected && error.status === 429 && field === 'code') {
        showCooldown(form);
        return;
      }
      throw error;
    }
  }
  if (!form.isConnected) return;
  form.reset();
  if (state.stage === 'password') {
    sessions.delete(form);
    form.innerHTML = `<h1 tabindex="-1">Senha alterada</h1><p>Suas sessões foram encerradas. Entre com a nova senha.</p>${answer.notified ? '' : '<p>Não conseguimos enviar o aviso por e-mail. A troca foi concluída.</p>'}`;
  } else {
    sessions.set(form, {
      identifier: state.identifier,
      stage: answer.stage,
      ticket: answer.ticket,
    });
    form.innerHTML = stepContent(answer.stage);
    if (answer.stage === 'email') countdown(form);
  }
  form.querySelector('h1').focus();
}

document.addEventListener('click', async (event) => {
  const b = event.target.closest('[data-send-again],[data-alternative],[data-restart]');
  if (!b?.form || b.disabled || b.form.dataset.form !== 'member-recovery') return;
  const form = b.form,
    state = sessions.get(form);
  if (!state || form.dataset.busy || state.resending) return;
  if (b.hasAttribute('data-restart')) {
    sessions.delete(form);
    form.innerHTML = stepContent('request');
    form.elements.identifier.focus();
  } else if (b.hasAttribute('data-alternative')) {
    const input = form.elements.code;
    const backup = input.maxLength === 6;
    input.value = '';
    input.maxLength = backup ? 40 : 6;
    input.inputMode = backup ? 'text' : 'numeric';
    input.pattern = backup ? '[A-Fa-f0-9 \\-]{24,40}' : '[0-9]{6}';
    input.closest('label').firstChild.textContent = backup
      ? 'Código de recuperação'
      : 'Código do autenticador';
    b.textContent = backup ? 'Usar o autenticador' : 'Usar um código de recuperação';
    input.focus();
  } else {
    const status = form.querySelector('[data-sent]');
    const feedback = form.querySelector('[data-feedback]');
    if (feedback) feedback.hidden = true;
    const proceed = form.querySelector('[type=submit]');
    proceed.disabled = form.elements.code.disabled = true;
    b.disabled = state.resending = true;
    status.textContent = 'Solicitando outro código…';
    try {
      const result = await start(state.identifier);
      state.ticket = result.ticket;
      status.textContent = result.message + '. Use somente o código mais recente.';
      form.elements.code.value = '';
      countdown(form);
    } catch (e) {
      status.textContent = e.message;
      b.disabled = false;
    } finally {
      proceed.disabled = form.elements.code.disabled = false;
      state.resending = false;
      form.elements.code.focus();
    }
  }
});
