// Small first-party script sets the theme before styles and first paint.
try {
  var t = localStorage.getItem(
    document.documentElement.dataset.admin ? 'voz-admin-theme' : 'voz-theme',
  );
  document.documentElement.dataset.theme =
    t === 'light' || t === 'dark'
      ? t
      : matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
} catch (_) {
  document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

// A failed/blocked module cannot leave content concealed. No class is added without JS.
document.documentElement.classList.remove('no-js');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('cs-cloak');
  setTimeout(function () {
    document.documentElement.classList.remove('cs-cloak');
  }, 3000);
}
