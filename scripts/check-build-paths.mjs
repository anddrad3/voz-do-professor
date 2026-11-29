import { readFileSync } from 'node:fs';
const base = process.env.VITE_BASE_PATH || '/voz-do-professor/';
for (const file of ['dist/index.html', 'dist/admin.html']) {
  const html = readFileSync(file, 'utf8');
  for (const [, path] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (path.startsWith('/') && !path.startsWith(base))
      throw new Error(`${file}: caminho fora da subpasta: ${path}`);
  }
  if (!html.includes(base + 'assets/'))
    throw new Error('Build não inclui assets na subpasta correta.');
}
console.log('Caminhos do portal e painel conferidos na subpasta de publicação.');
