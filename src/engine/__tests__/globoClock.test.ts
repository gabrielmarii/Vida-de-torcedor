import { describe, expect, it } from 'vitest';
import { globoClock, hasGloboScore } from '../globoClock';

describe('placar da Globo', () => {
  it('relógio com acréscimos', () => {
    expect(globoClock(10.5)).toMatchObject({ phase: '1T', main: '10:30' });
    expect(globoClock(46)).toMatchObject({ phase: '1T', main: '45:00', run: '46:00', extra: { add: 2, clock: '01:00' } });
    expect(globoClock(50).phase).toBe('INT');
    expect(globoClock(62 + 20).main).toBe('65:00');
    expect(globoClock(62 + 46.2).extra?.add).toBe(4);
    expect(globoClock(200).phase).toBe('FIM');
  });
  it('só em jogos da Globo', () => {
    expect(hasGloboScore(['Globo', 'SporTV'])).toBe(true);
    expect(hasGloboScore(['SporTV'])).toBe(false);
  });
});
