import { confirmAction } from '../ui.js';

let form, baseline, pending;
const snapshot = () => JSON.stringify(Array.from(new FormData(form)));
export function watchProfile(root) {
  form = root?.querySelector('[data-form="local-profile"]');
  baseline = form ? snapshot() : null;
}
export function hasEdits() {
  return !!form?.isConnected && snapshot() !== baseline;
}
export function canLeave() {
  if (!hasEdits()) return true;
  if (pending) return false;
  pending = confirmAction(
    'Sair sem salvar suas alterações?',
    '<p>As mudanças no seu perfil, na foto e nas preferências serão descartadas. Cancele para continuar editando.</p>',
    'Sair sem salvar',
  );
  return pending
    .then((ok) => {
      if (ok) watchProfile();
      return ok;
    })
    .finally(() => {
      pending = null;
    });
}
window.addEventListener('beforeunload', (event) => {
  if (!hasEdits()) return;
  event.preventDefault();
  event.returnValue = true;
});
