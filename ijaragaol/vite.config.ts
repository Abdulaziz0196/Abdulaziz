import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true, target: ['es2018', 'chrome64', 'safari12'], cssTarget: 'chrome64' },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } },
});
