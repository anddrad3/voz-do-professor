const fallback = 'system';
const preference = () => {
  try {
    return (
      localStorage.getItem(
        document.documentElement.dataset.admin ? 'voz-admin-theme' : 'voz-theme',
      ) || fallback
    );
  } catch {
    return fallback;
  }
};
export const resolvedTheme = () =>
  preference() === 'system'
    ? matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
    : preference();
export function applyTheme(choice, persist = true) {
  if (!['dark', 'light', 'system'].includes(choice)) choice = 'system';
  if (persist) {
    try {
      choice === 'system'
        ? localStorage.removeItem(
            document.documentElement.dataset.admin ? 'voz-admin-theme' : 'voz-theme',
          )
        : localStorage.setItem(
            document.documentElement.dataset.admin ? 'voz-admin-theme' : 'voz-theme',
            choice,
          );
    } catch {}
  }
  const value =
    choice === 'system'
      ? matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : choice;
  document.documentElement.dataset.theme = value;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', value === 'dark' ? '#101114' : '#f5f6f8');
  window.dispatchEvent(new CustomEvent('voz-theme-changed', { detail: value }));
  return value;
}
applyTheme(preference(), false);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (preference() === 'system') applyTheme('system', false);
});
