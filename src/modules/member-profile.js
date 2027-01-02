import {accessCard,securityCard,submitSetup,paint} from './member-onboarding.js';
import {regionFields,validateSignup} from './registration.js';
import './community.css';
import { recoveryCard, submitRecovery } from './member-recovery.js';
import { credentials } from './member-password.js';
import { toast } from '../ui.js';
import { h, field, check, notice } from '../ui.js';
import { state, enabled } from '../api.js';
import { TERMS_VERSION, TERMS } from '../../shared/terms.js';
import {
  refreshMember,
  syncClassroom,
  memberRequest,
  acceptMemberSession,
  unlockMember,
  lockMember,
  importOldLocal,
  erasePrivateState,
} from './member-client.js';
import { submissionForm, submissionStatus } from './member-submissions.js';
let pendingMfa = null;
function discardMfa(){pendingMfa=null}
window.addEventListener('voz-session-ended',discardMfa);
window.addEventListener('pagehide',discardMfa);
window.addEventListener('hashchange',discardMfa);
async function enrollment(user){
  if (!pendingMfa || pendingMfa.id!==user.id || Date.now()>=pendingMfa.until) {
    pendingMfa=null;
    return '';
  }
  const entry=pendingMfa;
  const uri='otpauth://totp/Voz%20do%20Professor:'+encodeURIComponent(user.username)+'?secret='+encodeURIComponent(entry.secret)+'&issuer=Voz%20do%20Professor&algorithm=SHA1&digits=6&period=30';
  let image='';
  try{
    const qr=(await import('qrcode')).default;
    image=await qr.toDataURL(uri,{margin:4,scale:6,errorCorrectionLevel:'M'});
  }catch{}
  if (entry!==pendingMfa) return '';
  return `<section class="enroll"><p>Escaneie no seu autenticador e confirme em até cinco minutos. Mantenha a chave em segredo.</p>
  ${image?`<img src="${image}" alt="QR Code para ativar o autenticador">`:'<p>QR Code indisponível. Abra a chave manual abaixo.</p>'}
  <a class="button" rel="noreferrer" href="${h(uri)}">Abrir no autenticador</a>
  <details><summary>Usar chave manual</summary><code>${h(entry.secret)}</code> <button type="button" data-copy-mfa class="button">Copiar</button></details></section>`;
}
document.addEventListener('click',async e=>{
  if(!e.target.closest('[data-copy-mfa]')||!pendingMfa)return;
  try{await navigator.clipboard.writeText(pendingMfa.secret);toast('Chave copiada. Limpe a área de transferência após usá-la.')}
  catch{toast('Selecione e copie a chave manualmente.')}
});
window.addEventListener('voz-local-cleared', () => {
  pendingMfa = null;
});
export async function memberProfile(privateProfile) {
  return '<div class="member-panel" data-cs="skip">' + (await content(privateProfile)) + '</div>';
}
async function content(privateProfile) {
  const auth = await refreshMember();
  if(auth.secureEnrollment && location.hash==='#/perfil/cancelar')return accessCard();
  if (!auth.user) {
    if (auth.recoverySteps && location.hash.split('?')[0] === '#/perfil/senha')
      return recoveryCard();
    if(auth.secureEnrollment)return accessCard();
    const register = location.hash.split('?')[0] === '#/perfil/cadastro';
    const panel = register
      ? `<article class="card"><h2>Criar conta</h2><p>Escolha um identificador público sem dados pessoais. O e-mail é usado para confirmar a conta e recuperar a senha. A identidade pública de um relato é definida separadamente.</p><form data-form="member-register" class="stack" novalidate>${field('username', 'Novo identificador', '', 'text', 'required minlength="3" maxlength="40" autocomplete="username"')}${credentials('register')} ${regionFields()}<div class="signup-agree"><label><input type="checkbox" name="terms" required>Li e aceito os</label><button type="button" data-show-terms aria-expanded="false" aria-controls="signup-doc">Termos e Condições</button></div><section id="signup-doc" class="signup-terms" hidden>${TERMS.map(([k,v])=>`<h3>${h(k)}</h3><p>${h(v)}</p>`).join('')}</section><button class="button primary">Criar minha conta</button></form><a class="access-switch" href="#/perfil">Já tem uma conta? Entre</a></article>`
      : `<article class="card"><h2>Entrar</h2><form data-form="member-login" class="stack">${field('username', 'Identificador de usuário', '', 'text', 'required autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="41" placeholder="Seu identificador, sem o e-mail"')}${field('password', 'Senha', '', 'password', 'required autocomplete="current-password" maxlength="128"')}${field('code', 'Código do autenticador, se ativado', '', 'text', 'inputmode="numeric" autocomplete="one-time-code" maxlength="8"')}<button class="button primary">Entrar</button></form><a class="access-switch" href="#/perfil/cadastro">Não tem uma conta? Crie a sua</a></article>${auth.recoverySteps ? '<a class="access-switch" href="#/perfil/senha">Esqueci minha senha</a>' : `<details class="card"><summary>Esqueci minha senha</summary><p>Use o identificador e o e-mail do cadastro. O código troca a senha e encerra suas sessões. O segundo fator continua ativo se já estiver configurado.</p><form data-form="member-recover" class="stack">${field('username', 'Identificador', '', 'text', 'required autocomplete="username" minlength="3" maxlength="40"')}${credentials('reset')}<button class="button primary">Redefinir senha</button></form></details>`}`;
    return `<header class="page-heading"><p class="eyebrow">Sua conta, seu conhecimento</p><h1>Minha Sala de Aula</h1><p>Leia o portal livremente. Entre para continuar usando a IA, guardar conteúdos e enviar relatos.</p></header><div class="single-access">${panel}</div>`;
  }
  try {
    await syncClassroom();
  } catch (error) {
    if (!state.memberUser || state.memberUser.id !== auth.user.id) throw error;
    return `<section class="card"><h1>Minha Sala de Aula</h1><p>Você está conectado. Não foi possível carregar seus itens agora.</p><p role="alert">${h(error.message)}</p><div class="form-actions"><button class="button primary" data-action="retry">Tentar novamente</button><button class="button" data-member-action="logout">Sair</button></div></section>`;
  }
  const setup=await enrollment(auth.user);
  if (!state.memberUser || state.memberUser.id !== auth.user.id) throw Error('Abra sua sala novamente.');
  let out = `<section class="room-title"><div class="section-title"><h1>Minha Sala de Aula</h1><button class="button" data-member-action="logout">Sair</button></div><p>${h(auth.user.username)} · sessão de 15 minutos sem atividade. <a href="#/termos">Termos e Condições</a></p>
  ${state.legacy ? `<details><summary>Importar dados protegidos da versão anterior</summary><form data-form="member-unlock" class="stack">${field('phrase', 'Frase antiga para esta importação', '', 'password', 'required')}<p>Ao importar, os itens passam a usar a proteção da conta no servidor. Importe antes de salvar novos itens.</p><button class="button">Importar agora</button></form></details>` : ''}</section>`;
  out += `<details class="room-panel" ${auth.user.registration?'':'open'}><summary>Localidade do cadastro${auth.user.registration?' · '+h(auth.user.registration):' · Complete quando puder'}</summary><form class="stack" data-form="member-registration" novalidate>${regionFields()}<button class="button">Atualizar localidade</button></form></details>`;
  if (auth.user.termsVersion !== TERMS_VERSION)
    out += '<aside class="room-panel"><p>Os <a href="#/termos">Termos e Condições</a> mudaram. A leitura continua livre.</p><button class="button" data-member-action="accept-terms">Li e aceito os termos atuais</button></aside>';
  const historyFirst = location.hash === '#/perfil/envios';
  const roomHeader = out;
  if (state.vaultReady) out += await privateProfile();
  if(auth.secureEnrollment)out+=securityCard();
  else out += `<details class="room-panel" ${pendingMfa ? 'open' : ''}><summary>Segurança da conta</summary><p>MFA: ${auth.user.mfaEnabled ? 'ativado' : 'não ativado'}.</p>${!auth.user.mfaEnabled && auth.mfaAvailable ? `<form data-form="member-mfa-start" class="stack">${field('password', 'Confirme sua senha para ativar o autenticador', '', 'password', 'required')}<button class="button">Configurar MFA</button></form>` : ''}${pendingMfa ? `${setup}<form data-form="member-mfa-confirm" class="stack">${field('code', 'Código atual do autenticador', '', 'text', 'required pattern="[0-9]{6}" inputmode="numeric"')}<button class="button primary">Confirmar ativação</button></form>` : ''}</details>`;
  const boxes = await Promise.allSettled([submissionForm(), submissionStatus()]);
  if (state.memberUser?.id !== auth.user.id)
    throw Error('Sua sessão mudou. Abra a sala novamente.');
  const sections = boxes.map((result, i) =>
    result.status === 'fulfilled'
      ? result.value
      : `<p class="muted">${i ? 'Histórico de relatos' : 'Envio de relatos'} indisponível no momento.</p>`,
  );
  if (historyFirst) sections.reverse();
  const submissions = `<details class="room-panel" ${historyFirst ? 'open' : ''}><summary>Relatos e meus envios</summary>${sections.join('')}</details>`;
  return historyFirst ? roomHeader + submissions + out.slice(roomHeader.length) : out + submissions;
}
export async function submitMember(type, form, submitter) {
  if(type==='member-setup'){
    if(form.dataset.step==='security' && (await import('./profile-guard.js')).hasEdits())throw Error('Salve ou descarte suas alterações de perfil antes de continuar.');
    return submitSetup(form,submitter);
  }
  if (!type.startsWith('member-')) return false;
  if (type==='member-recovery') {
    await submitRecovery(form);
    return false;
  }
  const data = Object.fromEntries(new FormData(form));
  let registration;
  if(['member-register','member-registration'].includes(type)){
    registration=validateSignup(form);
    if(!registration)return false;
    if(type==='member-registration'){
      await memberRequest('/registration','POST',{place:registration});
      return true;
    }
  }
  if (['member-login', 'member-register', 'member-recover'].includes(type)) {
    const body = {
      username: data.username.trim().replace(/^@/, '').toLowerCase(),
      password: data.password,
    };
    if (type === 'member-register') Object.assign(body,{termsVersion:TERMS_VERSION, termsAccepted:data.terms==='on', registration});
    if (type==='member-login' && data.trust)body.trust=true;
    if (type === 'member-login' && data.code) body.code = data.code.replace(/\s/g, '');
    if (type !== 'member-login')
      Object.assign(body, { email: data.email, mailCode: data.mailCode });
    const result = await memberRequest('/' + type.replace('member-', ''), 'POST', body);
    if (result.mode==='legacy'){
      history.replaceState(null,'','#/perfil/cadastro');
      await paint(form.closest('.join-box'),result);
      return false;
    }
    if (type === 'member-recover') toast('Senha atualizada. Entre com a nova senha.');
    else {
      acceptMemberSession(result);
    }
    form.reset();
  } else if (type === 'member-unlock') {
    await unlockMember(data.phrase);
    form.reset();
  } else if (type === 'member-mfa-start') {
    const id=state.memberUser.id;
    const {secret}=await memberRequest('/mfa/start','POST',{password:data.password});
    if(state.memberUser?.id===id)pendingMfa={id,secret,until:Date.now()+300000};
    form.reset();
  } else if (type === 'member-mfa-confirm') {
    acceptMemberSession(await memberRequest('/mfa/confirm', 'POST', { code: data.code }));
    pendingMfa = null;
  } else return false;
  return true;
}
export async function memberAction(action) {
  if (action === 'accept-terms') {
    await memberRequest('/accept-terms','POST',{termsVersion:TERMS_VERSION});
    state.memberUser.termsVersion = TERMS_VERSION;
    window.dispatchEvent(new Event('voz-member-ready'));
  } else if (action === 'logout') {
    await memberRequest('/logout', 'POST', {});
    lockMember();
    pendingMfa = null;
  } else if (action === 'import-local') await importOldLocal();
  else if (action === 'erase-vault') {
    if (
      !confirm(
        'Apagar os itens e as conversas salvas? Seu perfil será mantido.',
      )
    )
      return;
    await erasePrivateState();
  }
}
