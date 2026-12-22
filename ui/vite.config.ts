import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { fixturesPlugin } from './dev-fixtures';

const root = fileURLToPath(new URL('.', import.meta.url));

// La interfaz se compila a dist/ui. Sin servidor (pnpm dev:ui), el plugin responde /api con ui/fixtures.
export default defineConfig({
  root,
  base: './',
  plugins: [preact(), fixturesPlugin()],
  build: {
    outDir: fileURLToPath(new URL('../dist/ui', import.meta.url)),
    emptyOutDir: true,
    // El servidor responde con CSP default-src 'self': nada de data: ni scripts en línea.
    assetsInlineLimit: 0,
    // Con objetivos más antiguos el compilador reescribe light-dark() y el tema deja de poder elegirse a mano.
    cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
    modulePreload: { polyfill: false },
  },
});
