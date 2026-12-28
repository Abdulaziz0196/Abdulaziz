import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: 'web',
  plugins: [react({ jsxImportSource: '@rt' })],
  resolve: { alias: { '@rt/jsx-dev-runtime': fileURLToPath(new URL('./web/src/rt.ts', import.meta.url)), '@rt/jsx-runtime': fileURLToPath(new URL('./web/src/rt.ts', import.meta.url)) } },
  build: { outDir: 'dist', emptyOutDir: true, target: ['es2018', 'chrome64', 'safari12'], cssTarget: 'chrome64' },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } },
});
