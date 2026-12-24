import { defineConfig } from 'vitest/config';

// Testes das regras do servidor contra o emulador do Firebase (ver README.md). Ficam fora do `npm test`.
export default defineConfig({ root: __dirname, test: { environment: 'node', include: ['*.rules.ts'], testTimeout: 30_000, fileParallelism: false } });
