import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
let buildInfo = null;
try {
  buildInfo = JSON.parse(readFileSync('server/build-info.json', 'utf8'));
} catch {}
export default defineConfig(({ command }) => ({
  define: { __BUILD_INFO__: JSON.stringify(buildInfo) },
  base: process.env.VITE_BASE_PATH || (command === 'build' ? '/voz-do-professor/' : '/'),
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
  build: {
    target: 'es2022',
    rollupOptions: { input: { main: resolve('index.html'), admin: resolve('admin.html') } },
  },
}));
