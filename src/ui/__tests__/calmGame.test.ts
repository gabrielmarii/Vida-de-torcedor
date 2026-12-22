import { describe, expect, it } from 'vitest';
import { calmStep } from '../../store/calmGame';
import type { GameState } from '../../engine/types';

const at = (min: number) => ({ now: min * 60_000 }) as GameState;

describe('calmStep', () => {
  it('segura os passos do relógio e solta a cada meia hora', () => {
    const a = at(0), b = at(2), c = at(30);
    let s = calmStep(null, a);
    s = calmStep(s, b);
    expect(s.shown).toBe(a);
    s = calmStep(s, c);
    expect(s.shown).toBe(c);
  });
  it('mostra na hora o que o jogador fez, mesmo no meio da meia hora', () => {
    let s = calmStep(calmStep(null, at(0)), at(2));
    const bought = at(2);
    s = calmStep(s, bought);
    expect(s.shown).toBe(bought);
  });
});
