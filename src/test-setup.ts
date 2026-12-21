// Semente fixa: createGame usa Date.now() e deixava testes dependentes de sorte.
import { vi } from 'vitest';
vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);

// Math.random determinístico (mulberry32): nenhum teste depende de sorte de verdade.
let seed = 0x9e3779b9;
vi.spyOn(Math, 'random').mockImplementation(() => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
});
