import { assessPassword, suggestPassword } from '../../shared/password.js';
import { field } from '../ui.js';
import { memberRequest } from './member-client.js';
export function credentials(purpose) {
  return `<div class="mail-check stack">${field('email', 'E-mail de recuperação', '', 'email', 'required autocomplete="email" maxlength="254"')}
 <button type="button" class="button small" data-mail="${purpose}">Enviar código por e-mail</button>
 <small role="status" data-mail-status>Informe seu identificador e e-mail para receber o código.</small>
 ${field('mailCode', 'Código recebido por e-mail', '', 'text', 'required inputmode="numeric" pattern="[0-9]{8}" maxlength="8" autocomplete="one-time-code"')}</div>
${passwordFields(purpose)}`;
}
export function passwordFields(purpose) {
  return `<div class="pass-guide">${field('password', 'Nova senha', '', 'password', 'required minlength="8" maxlength="128" autocomplete="new-password" data-new-password aria-describedby="rules-' + purpose + '"')}
 <div class="pass-meter" aria-hidden="true"></div><small id="rules-${purpose}" aria-live="polite">Use 8 ou mais caracteres, maiúscula, minúscula, número e símbolo.</small>
 <div class="form-actions"><button type="button" class="button small" data-suggest>Sugerir senha</button><button type="button" class="button small" data-reveal>Mostrar</button></div></div>`;
}
function update(el) {
  const info = assessPassword(el.value),
    box = el.closest('.pass-guide');
  box.dataset.level = String(info.level);
  const msg = info.valid
    ? ''
    : info.missing.length
      ? 'Falta incluir ' + info.missing.join(', ') + '.'
      : 'Use no máximo 128 caracteres.';
  el.setCustomValidity(msg);
  box.querySelector('small').textContent = [
    'Fraca · ' + msg,
    'Razoável · atende às regras. Prefira 12 ou mais caracteres variados.',
    'Forte · use uma senha exclusiva.',
  ][info.level];
}
document.addEventListener('input', (e) => {
  if (e.target.matches('[data-new-password]')) update(e.target);
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-suggest],[data-reveal],[data-mail]');
  if (!b) return;
  const f = b.form;
  if (b.dataset.mail) {
    const { email, username } = f.elements;
    if (!username.reportValidity() || !email.reportValidity()) return;
    const status = f.querySelector('[data-mail-status]');
    b.disabled = true;
    status.textContent = 'Solicitando código…';
    try {
      await memberRequest('/email-code', 'POST', {
        email: email.value,
        username: username.value,
        purpose: b.dataset.mail,
      });
      status.textContent = 'Enviamos o código para '+email.value.trim()+'. Não chegou em 2 minutos? Olhe a caixa de spam e a aba Promoções.';
      const end=Date.now()+120000;
      const countdown=()=>{
        const seconds=Math.ceil((end-Date.now())/1000);
        b.disabled=seconds>0;
        b.textContent='Enviar de novo'+(seconds>0?' ('+seconds+' s)':'');
        if(seconds>0&&b.isConnected)setTimeout(countdown,1000);
      };
      countdown();
      f.elements.mailCode.focus();
    } catch (err) {
      status.textContent = err.message;
      b.disabled = false;
    }
    return;
  }
  const el = f.elements.password;
  if (b.hasAttribute('data-suggest')) {
    el.value = suggestPassword();
    el.type = 'text';
    update(el);
    el.focus();
    el.select();
  } else el.type = el.type === 'text' ? 'password' : 'text';
  f.querySelector('[data-reveal]').textContent = el.type === 'text' ? 'Ocultar' : 'Mostrar';
});
