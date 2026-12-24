import { defineConfig } from 'vitest/config';

// Testes do servidor local do Supabase (ver README.md). Ficam fora do `npm test`.
export default defineConfig({ root: __dirname, test: { environment: 'node', include: ['*.server.ts'], testTimeout: 30_000, fileParallelism: false } });
