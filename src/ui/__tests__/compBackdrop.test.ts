import { describe, expect, it } from 'vitest';
import { backdropIdFor } from '../../data/compBackdrop';

describe('fundo por campeonato', () => {
  it('mapeia cada competição', () => {
    expect(backdropIdFor({ comp: 'estadual', group: 'SP' })).toBe('paulistao');
    expect(backdropIdFor({ comp: 'estadual', group: 'RJ' })).toBe('estaduais');
    expect(backdropIdFor({ comp: 'serie-b' })).toBe('brasileirao');
    expect(backdropIdFor({ comp: 'recopa' })).toBe('recopa');
    expect(backdropIdFor({ comp: 'mundial' })).toBe('mundial');
  });
});
