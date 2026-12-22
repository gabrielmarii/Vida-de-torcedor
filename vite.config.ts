import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // logos reais ficam como arquivos separados (carregam só quando aparecem), sem inflar o JS
  build: {
    assetsInlineLimit: (file: string) => (file.includes('/assets/logos/') ? false : undefined),
    rollupOptions: {
      output: {
        // pedaços separados: o navegador baixa e processa em paralelo e guarda em cache o que não muda entre versões
        manualChunks(id: string) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/') || id.includes('node_modules/scheduler')) return 'vendor-react';
          if (id.includes('node_modules/immer') || id.includes('node_modules/zustand') || id.includes('node_modules/lz-string')) return 'vendor-state';
          if (/src\/data\/(rosters|rostersEuro|euroClubs|euroSeason)\.ts/.test(id)) return 'data-elencos';
          if (/src\/data\/(attractions|cities|stadiums)\.ts/.test(id)) return 'data-lugares';
          return undefined;
        },
      },
    },
  },
  test: { environment: 'node', setupFiles: ['./src/test-setup.ts'], testTimeout: 60_000 },
} as never);
