import './community.css';
import { h, field, check, notice } from '../ui.js';
import { state, enabled } from '../api.js';
import { TERMS_VERSION } from '../../shared/terms.js';
import {
  refreshMember,
  memberRequest,
  acceptMemberSession,
  unlockMember,
  lockMember,
  importOldLocal,
  erasePrivateState,
} from './member-client.js';
import { submissionForm, submissionStatus } from './member-submissions.js';
let recoveryCode = '',
  pendingMfa = null;
window.addEventListener('voz-local-cleared', () => {
  recoveryCode = '';
  pendingMfa = null;
});
export async function memberProfile(privateProfile) {
  return '<div class="member-panel" data-cs="skip">' + (await content(privateProfile)) + '</div>';
}
async function content(privateProfile) {
  const auth = await refreshMember();
  if (!auth.user)
    return `<header class="page-heading"><p class="eyebrow">Sua conta, seu conhecimento</p><h1>Minha Sala de Aula</h1><p>Leia o portal livremente. Entre para consultar a IA, guardar conteúdos e enviar relatos.</p></header><div class="grid member-access"><article class="card"><h2>Entrar</h2><form data-form="member-login" class="stack">${field('username', 'Identificador de usuário', '', 'text', 'required autocomplete="username" maxlength="40"')}${field('password', 'Senha', '', 'password', 'required autocomplete="current-password" maxlength="128"')}${field('code', 'Código do autenticador, se ativado', '', 'text', 'inputmode="numeric" autocomplete="one-time-code" maxlength="6"')}<button class="button primary">Entrar</button></form></article><article class="card"><h2>Criar conta</h2><p>Escolha um identificador sem e-mail ou CPF. A identidade pública de um relato é definida separadamente.</p><form data-form="member-register" class="stack">${field('username', 'Novo identificador', '', 'text', 'required minlength="3" maxlength="40" autocomplete="username"')}${field('password', 'Nova senha (mínimo 12 caracteres)', '', 'password', 'required minlength="12" maxlength="128" autocomplete="new-password"')}${check('terms', 'Li e aceito os termos e a política de privacidade.')}<a href="#/termos">Ler termos</a><button class="button primary">Criar minha conta</button></form></article></div><details class="card"><summary>Recuperar acesso</summary><p>Use o código entregue no cadastro. Isso troca a senha e desativa o MFA perdido; não recupera a frase privada do cofre.</p><form data-form="member-recover" class="stack">${field('username', 'Identificador', '', 'text', 'required')}${field('recoveryCode', 'Código de recuperação', '', 'password', 'required maxlength="64"')}${field('password', 'Nova senha', '', 'password', 'required minlength="12" maxlength="128"')}<button class="button">Recuperar conta</button></form></details>`;
  const keys = await memberRequest('/keys');
  let out = `<section class="card"><div class="section-title"><h1>Minha Sala de Aula</h1><button class="button" data-member-action="logout">Sair</button></div><p>Conta: <strong>${h(auth.user.username)}</strong> · sessão encerra após 15 minutos de inatividade.</p>${recoveryCode ? `<div class="notice"><strong>Guarde seu código de recuperação em lugar seguro.</strong><p>Ele não será exibido novamente após dispensar o aviso ou encerrar a sessão. Permite recuperar a conta, mas não abre o cofre.</p><code style="overflow-wrap:anywhere">${h(recoveryCode)}</code><button class="button small" data-member-action="dismiss-recovery">Já guardei</button></div>` : ''}${!state.vaultReady ? `<h2>${keys.publicKey ? 'Desbloquear' : 'Criar'} cofre privado</h2><p>Use uma frase de pelo menos 16 caracteres, diferente da senha de login. Ela fica somente neste dispositivo durante o uso. Guarde-a: se for perdida, nem o administrador consegue abrir seus itens privados.</p><form data-form="member-unlock" class="stack">${field('phrase', 'Frase privada do cofre', '', 'password', 'required minlength="16" maxlength="256" autocomplete="off"')}<button class="button primary">${keys.publicKey ? 'Desbloquear' : 'Criar cofre'}</button></form>` : `<p>Cofre desbloqueado neste dispositivo. Dados privados são cifrados antes de sincronizar.</p><button class="button small" data-member-action="import-local">Importar meus salvos antigos deste navegador</button>`}</section>`;
  if (enabled('academic')) out += await (await import('./academic.js')).myAcademic();
  if (state.vaultReady) out += await privateProfile();
  out += `<article class="card"><h2>Segurança da conta</h2><p>MFA: ${auth.user.mfaEnabled ? 'ativado' : 'não ativado'}.</p>${!auth.user.mfaEnabled && auth.mfaAvailable ? `<form data-form="member-mfa-start" class="stack">${field('password', 'Confirme sua senha para ativar o autenticador', '', 'password', 'required')}<button class="button">Configurar MFA</button></form>` : ''}${pendingMfa ? `<p>Adicione esta chave manualmente no autenticador, sem compartilhá-la:</p><code>${h(pendingMfa.secret)}</code><form data-form="member-mfa-confirm" class="stack">${field('code', 'Código atual do autenticador', '', 'text', 'required pattern="[0-9]{6}" inputmode="numeric"')}<button class="button primary">Confirmar ativação</button></form>` : ''}</article>`;
  out += (await submissionForm()) + (await submissionStatus());
  return out;
}
export async function submitMember(type, form) {
  if (!type.startsWith('member-')) return false;
  const data = Object.fromEntries(new FormData(form));
  if (type === 'member-register' && !data.terms)
    throw Error('Leia e aceite os termos para criar a conta.');
  if (['member-login', 'member-register', 'member-recover'].includes(type)) {
    const body = { username: data.username, password: data.password };
    if (type === 'member-register') body.termsVersion = TERMS_VERSION;
    if (type === 'member-login' && data.code) body.code = data.code;
    if (type === 'member-recover') body.recoveryCode = data.recoveryCode;
    const result = await memberRequest('/' + type.replace('member-', ''), 'POST', body);
    acceptMemberSession(result);
    recoveryCode = result.recoveryCode || '';
    form.reset();
  } else if (type === 'member-unlock') {
    await unlockMember(data.phrase);
    form.reset();
  } else if (type === 'member-mfa-start') {
    pendingMfa = await memberRequest('/mfa/start', 'POST', { password: data.password });
    form.reset();
  } else if (type === 'member-mfa-confirm') {
    acceptMemberSession(await memberRequest('/mfa/confirm', 'POST', { code: data.code }));
    pendingMfa = null;
  } else return false;
  return true;
}
export async function memberAction(action) {
  if (action === 'logout') {
    await memberRequest('/logout', 'POST', {});
    lockMember();
    recoveryCode = '';
    pendingMfa = null;
  } else if (action === 'dismiss-recovery') recoveryCode = '';
  else if (action === 'import-local') await importOldLocal();
  else if (action === 'erase-vault') {
    if (!confirm('Apagar seus favoritos, consultas e preferências do cofre?')) return;
    await erasePrivateState();
  }
}
