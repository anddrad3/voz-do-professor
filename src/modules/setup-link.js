// Keep the cancellation capability out of navigation history and telemetry.
let token = '';
function capture() {
  const found = location.hash.match(/^#\/perfil\/cancelar\/([a-f0-9]{64})$/);
  if (found) {
    token = found[1];
    history.replaceState(null, '', '#/perfil/cancelar');
  } else if (location.hash !== '#/perfil/cancelar') token = '';
}
capture();
window.addEventListener('hashchange', capture);
export const cancellation = () => token;
export const forgetCancellation = () => {
  token = '';
};
