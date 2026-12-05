import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // logos reais ficam como arquivos separados (carregam só quando aparecem), sem inflar o JS
  build: { assetsInlineLimit: (file: string) => (file.includes('/assets/logos/') ? false : undefined) },
  test: { environment: 'node' },
} as never);
