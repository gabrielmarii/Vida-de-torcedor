import { describe, expect, it } from 'vitest';
import { goalContext, goalText, toneOf, GOAL_HOW, CHANCE, TRAVE, DEFESA, REPLAY } from '../narrator';

describe('narrador', () => {
  it('detecta contexto do gol', () => {
    expect(goalContext(10, 0, 0)).toBe('abertura');
    expect(goalContext(50, 0, 1)).toBe('empate');
    expect(goalContext(50, 1, 2)).toBe('empate');
    expect(goalContext(50, 0, 2)).toBe('descontar');
    expect(goalContext(50, 2, 1)).toBe('ampliar');
    expect(goalContext(91, 1, 1)).toBe('tarde');
  });
  it('detecta virada', () => {
    expect(goalContext(60, 1, 2)).toBe('empate');
    expect(goalContext(60, 2, 2)).toBe('frente');
    expect(goalContext(60, 2, 2, true)).toBe('virada');
  });
  it('tom por competição', () => {
    expect(toneOf('libertadores')).toBe('continental');
    expect(toneOf('supercopa')).toBe('decisao');
    expect(toneOf('estadual')).toBe('estadual');
    expect(toneOf('brasileirao')).toBe('normal');
  });
  it('frases variam e citam jogador/clube', () => {
    const set = new Set(Array.from({ length: 40 }, (_, i) => goalText('Corinthians', 'Fulano', 'continental', 'normal', i * 37)));
    expect(set.size).toBeGreaterThan(10);
    for (const t of set) expect(t).toContain('Fulano');
    expect(GOAL_HOW.length + CHANCE.length + TRAVE.length + DEFESA.length + REPLAY.length).toBeGreaterThan(50);
  });
});
