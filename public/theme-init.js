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

// Server-rendered reading content stays visible while the app downloads.
document.documentElement.classList.remove('no-js');
