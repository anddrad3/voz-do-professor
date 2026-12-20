// Small first-party script sets the theme before styles and first paint.
try {
  var followDevice =
    document.documentElement.dataset.admin && matchMedia('(prefers-color-scheme: dark)').matches;
  var t = localStorage.getItem(
    document.documentElement.dataset.admin ? 'voz-admin-theme' : 'voz-theme',
  );
  document.documentElement.dataset.theme =
    t === 'light' || t === 'dark' ? t : followDevice ? 'dark' : 'light';
} catch (_) {
  document.documentElement.dataset.theme = followDevice ? 'dark' : 'light';
}

// Server-rendered reading content stays visible while the app downloads.
document.documentElement.classList.remove('no-js');
