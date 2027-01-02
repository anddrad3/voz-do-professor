import { memberRequest, lockMember, acceptMemberSession } from './member-client.js';
import { cancellation, forgetCancellation } from './setup-link.js';
import { field, h, toast } from '../ui.js';
import { passwordFields } from './member-password.js';
import { regionFields, validateSignup } from './registration.js';
import { TERMS, TERMS_VERSION } from '../../shared/terms.js';
import './member-onboarding.css';
export { accessCard, securityCard, submitSetup, paint };
let replacement;
for (const event of ['pagehide', 'hashchange'])
  window.addEventListener(event, () => {
    replacement = null;
  });
const call = (op, data = {}) => memberRequest('/setup/' + op, 'POST', data);
const access = '#/perfil';
const button = (text) => `<button type="submit" class="button primary">${text}</button>`;
const link = (suffix, label) => `<a class="access-switch" href="${access + suffix}">${label}</a>`;
const fmt = (at) =>
  new Date(at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const progress = ['Acesso', 'Código', 'Lugar', 'Autenticador', 'Guardar'];
const phases = ['access', 'code', 'place', 'factor', 'save'];
const password = field(
  'password',
  'Senha',
  '',
  'password',
  'required autocomplete="current-password" maxlength="128"',
);
const factor = field(
  'code',
  'Autenticador ou código de recuperação',
  '',
  'text',
  'autocomplete="one-time-code" maxlength="40" spellcheck="false" placeholder="6 números ou código reserva"',
);
const form = (op, inside) =>
  `<form method="post" class="stack" data-form="member-setup" data-step="${op}">${inside}</form>`;
function steps(stage) {
  const current = phases.indexOf(stage);
  return `<ol class="join-steps" aria-label="Criar conta">${progress.map((name, i) => `<li ${i === current ? 'aria-current="step"' : ''} class="${i <= current ? 'visited' : ''}">${name}</li>`).join('')}</ol>`;
}
async function setup(s) {
  const uri =
    'otpauth://totp/Voz%20do%20Professor:' +
    encodeURIComponent(s.username) +
    '?secret=' +
    encodeURIComponent(s.secret) +
    '&issuer=Voz%20do%20Professor&algorithm=SHA1&digits=6&period=30';
  let qr = '';
  try {
    const lib = (await import('qrcode')).default;
    qr = await lib.toDataURL(uri, { margin: 4, scale: 5, errorCorrectionLevel: 'M' });
  } catch {}
  return `<h2>Conecte seu autenticador</h2><p>Adicione ${h(s.username)} ao aplicativo. Depois, volte aqui e digite os seis números que aparecem nele.</p>
  <a class="button open-otp" rel="noreferrer" href="${h(uri)}">Abrir no autenticador</a>
  ${qr ? `<details class="join-qr" ${matchMedia('(min-width: 760px)').matches ? 'open' : ''}><summary>Mostrar QR Code</summary><img src="${qr}" alt="QR Code do autenticador"></details>` : ''}
  <details><summary>Usar chave manual</summary><code class="join-seed">${h(s.secret)}</code><button class="button small" type="button" data-seed>Copiar chave</button></details>
  ${form('confirm', field('code', 'Código do aplicativo', '', 'text', 'required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"') + button('Confirmar autenticador'))}`;
}
function guard(s) {
  return `<h2>Guarde estes oito códigos</h2><p>Cada um funciona uma vez se perder o celular. Guarde-os fora dele. Esta lista só aparece agora.</p>
  <div class="join-codes">${s.codes.map((c) => `<code>${h(c)}</code>`).join('')}</div>
  <div class="form-actions"><button class="button small" data-codes="copy" type="button">Copiar</button><button class="button small" data-codes="download" type="button">Baixar</button></div>
  ${form(
    'finish',
    `<label class="join-tick"><input required type="checkbox" name="saved">Guardei os códigos em um lugar seguro</label>
  <button type="submit" class="button primary" disabled>${['lost', 'swap'].includes(s.mode) ? 'Voltar para entrar' : 'Concluir'}</button>`,
  )}`;
}
async function contents(s) {
  const signup = s.mode === 'signup';
  switch (s.stage) {
    case 'access':
      return signup
        ? `<h2>Crie sua conta</h2><p>Escolha um identificador público sem dados pessoais. Você pode retomar neste aparelho por até 24 horas.</p>${form('start', field('username', 'Identificador', '', 'text', 'required minlength="3" maxlength="40" autocomplete="username" autocapitalize="none" spellcheck="false"') + field('email', 'E-mail de recuperação', '', 'email', 'required maxlength="254" autocomplete="email"') + button('Enviar código'))}${link('', 'Já tem uma conta? Entre')}`
        : `<h2>Perdeu o autenticador?</h2><p>Se guardou um código de recuperação, use-o no lugar do autenticador ao entrar. Sem os códigos, confirme seu e-mail agora e novamente depois de 72 horas.</p>
      ${form('lost', field('username', 'Identificador ou e-mail', '', 'text', 'required maxlength="254" autocapitalize="none" autocomplete="username"') + button('Enviar código'))}${link('', 'Voltar para entrar')}`;
    case 'code':
      return `<h2>${s.mode === 'legacy' ? 'Proteja sua conta' : 'Confira seu e-mail'}</h2><p>${s.mode === 'legacy' ? 'Sua conta já existe. Confirme o endereço e conecte o autenticador para continuar. ' : ''}O código vale por dez minutos. Confira também a pasta de spam.</p>
      ${form('email', field('code', 'Código do e-mail', '', 'text', 'required inputmode="numeric" pattern="[0-9]{8}" maxlength="8" autocomplete="one-time-code"') + (signup ? passwordFields('join') : '') + button('Continuar'))}
      ${signup ? '<button class="button small" type="button" data-resend-join>Reenviar código</button>' : ''}`;
    case 'place':
      return `<h2>Sua região</h2>${form('place', regionFields() + `<div class="signup-agree"><label><input type="checkbox" name="terms" required>Li e aceito os</label><button type="button" data-show-terms aria-expanded="false" aria-controls="signup-doc">Termos e Condições</button></div><section id="signup-doc" class="signup-terms" hidden>${TERMS.map(([name, value]) => `<h3>${h(name)}</h3><p>${h(value)}</p>`).join('')}</section>` + button('Configurar autenticador'))}`;
    case 'factor':
      return setup(s);
    case 'save':
      return guard(s);
    case 'wait':
      return `<h2>Pedido em espera</h2><p>Volte a “Perdi o autenticador” a partir de <strong>${h(fmt(s.ready))}</strong> e confirme o e-mail de novo. Você tem sete dias a partir do pedido. Para cancelar, use o link recebido por e-mail.</p>${link('', 'Voltar para entrar')}`;
  }
}
async function step(s) {
  return `${s.mode === 'signup' ? steps(s.stage) : ''}${await contents(s)}
    ${['code', 'place', 'factor'].includes(s.stage) ? form('discard', '<button type="submit" class="button small">Cancelar esta configuração</button>') : ''}`;
}
async function paint(box, s) {
  const html = await step(s);
  if (!box.isConnected) return;
  box.innerHTML = html;
  box.querySelector('h2')?.setAttribute('tabindex', '-1');
  box.querySelector('h2')?.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'start' });
}
async function accessCard() {
  const path = location.hash.split('?')[0];
  let html;
  if (replacement) {
    const once = replacement;
    replacement = null;
    return `<div class="single-access"><article class="card stack join-box">${guard(once)}</article></div>`;
  }
  if (path === access + '/cancelar') {
    html = cancellation()
      ? `<h2>Cancelar a troca?</h2><p>Seu autenticador atual continuará funcionando.</p>${form('cancel', button('Cancelar pedido de troca'))}`
      : `<p>Abra novamente o link completo recebido por e-mail.</p>${link('', 'Voltar')}`;
  } else if ([access + '/cadastro', access + '/perdi'].includes(path)) {
    const s = await call('resume');
    const lost = path.endsWith('/perdi');
    html = await step(
      s.stage !== 'access' && lost === (s.mode === 'lost')
        ? s
        : { stage: 'access', mode: lost ? 'lost' : 'signup' },
    );
  } else {
    html = `<h2>Entrar</h2><form method="post" data-form="member-login" class="stack">${field('username', 'Identificador', '', 'text', 'required autocomplete="username" autocapitalize="none" maxlength="41"')}${password}${factor}
      <small>Se já confiou neste aparelho ou ainda vai configurar o autenticador, deixe o código em branco.</small>
      <label class="join-tick"><input type="checkbox" name="trust">Confiar neste aparelho por 30 dias</label><small>Use só em aparelho pessoal e confirme com o código do aplicativo.</small>
      ${button('Entrar')}</form>${link('/senha', 'Esqueci minha senha')}${link('/perdi', 'Perdi o autenticador')}${link('/cadastro', 'Não tem uma conta? Crie a sua')}`;
  }
  return `<header class="page-heading"><p class="eyebrow">Sua conta, seu conhecimento</p><h1>Minha Sala de Aula</h1></header><div class="single-access"><article class="card stack join-box">${html}</article></div>`;
}
function securityCard() {
  return `<details class="room-panel"><summary>Segurança da conta</summary><div class="stack join-box">
  <h2>Autenticador ativo</h2><p>Confirme sua senha e um código para fazer alterações. Ao trocar de autenticador, suas sessões são encerradas. Se gerar novos códigos, os anteriores deixam de funcionar.</p>
  ${form('security', password + factor.replace('maxlength="40"', 'required maxlength="40"') + `<div class="form-actions"><button type="submit" class="button" value="swap">Trocar de autenticador</button><button type="submit" class="button" value="codes">Gerar novos códigos</button></div>`)}
  <button type="button" class="button small" data-devices>Ver aparelhos de confiança e códigos restantes</button><div data-device-list></div></div></details>`;
}
async function submitSetup(f, submitter) {
  const box = f.closest('.join-box');
  const op = f.dataset.step === 'security' ? submitter?.value || 'swap' : f.dataset.step;
  if (op === 'finish') {
    if (!f.elements.saved.checked) return false;
    location.replace(access);
    location.reload();
    return false;
  }
  let body = Object.fromEntries(new FormData(f));
  if (op === 'place') {
    const registration = validateSignup(f);
    if (!registration) return false;
    body = { registration, termsAccepted: true, termsVersion: TERMS_VERSION };
  }
  if (op === 'cancel') body.token = cancellation();
  const result = await call(op, body);
  if (result.mode === 'swap' && result.stage === 'save') {
    replacement = result;
    lockMember();
    return false;
  }
  if (result.user) acceptMemberSession(result);
  if (op === 'cancel') {
    forgetCancellation();
    box.innerHTML = `<h2>Troca cancelada</h2>${link('', 'Voltar')}`;
  } else if (op === 'discard') {
    location.replace(access);
    return true;
  } else {
    await paint(box, result);
  }
  return false;
}
document.addEventListener('change', (e) => {
  if (e.target.matches('.join-box [name="saved"]'))
    e.target.form.querySelector('button').disabled = !e.target.checked;
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('.join-box button[type="button"]');
  if (!b || b.disabled) return;
  const box = b.closest('.join-box');
  try {
    if (b.matches('[data-seed],[data-codes]')) {
      const text = Array.from(box.querySelectorAll('code'), (el) => el.textContent).join('\n');
      if (b.dataset.codes === 'download') {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
        a.download = 'voz-do-professor-codigos.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } else {
        await navigator.clipboard.writeText(text);
        toast('Copiado. Guarde em local seguro e limpe a área de transferência.');
      }
    } else if (b.matches('[data-resend-join]')) {
      b.disabled = true;
      await call('resend');
      toast('Novo código enviado. Confira o e-mail.');
    } else if (b.matches('[data-devices],[data-revoke]')) {
      b.disabled = true;
      const s = b.dataset.revoke
        ? await call('revoke', { id: b.dataset.revoke })
        : await call('devices');
      box.querySelector('[data-device-list]').innerHTML =
        `<p>${s.remaining} de 8 códigos disponíveis</p><p>Remover um aparelho encerra as outras sessões.</p>` +
        (s.devices
          .map(
            (d) =>
              `<div class="join-device"><span>${d.current ? 'Este aparelho' : 'Aparelho'} · ${h(fmt(d.since))}<small>Válido até ${h(fmt(d.expires))}</small></span><button type="button" class="button small" data-revoke="${h(d.id)}">Remover</button></div>`,
          )
          .join('') || '<p>Nenhum aparelho de confiança.</p>');
    }
  } catch (err) {
    toast(err.message || 'Ação indisponível.');
  } finally {
    b.disabled = false;
  }
});
