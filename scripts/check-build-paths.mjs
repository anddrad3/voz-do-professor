import { readFileSync } from 'node:fs';
const base = process.env.VITE_BASE_PATH || '/voz-do-professor/';
for (const file of ['dist/index.html', 'dist/admin.html', 'dist/mascote.html']) {
  const html = readFileSync(file, 'utf8');
  for (const [, path] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (path.startsWith('/') && !path.startsWith(base))
      throw new Error(`${file}: caminho fora da subpasta: ${path}`);
  }
  if (!html.includes(base + 'assets/'))
    throw new Error('Build não inclui assets na subpasta correta.');
}
const drawing = (path) =>
  readFileSync(path, 'utf8').match(
    /<script type="application\/json" id="grids">[\s\S]*?<\/script>/,
  )?.[0];
const original = drawing('mascote.html');
if (!original || drawing('dist/mascote.html') !== original)
  throw new Error('A compilação alterou o desenho original do Bigode.');
console.log('Caminhos do portal e painel conferidos na subpasta de publicação.');
