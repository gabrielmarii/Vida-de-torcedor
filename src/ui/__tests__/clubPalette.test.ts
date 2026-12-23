import { describe, expect, it } from 'vitest';
import { CLUBS } from '../../data/clubs';
import { clubPalette, contrast } from '../clubPalette';
import { COMP_CARD, compCard } from '../../data/compCard';
import { sanitize } from '../menuPrefs';

describe('tela inicial nova', () => {
  it('texto branco fica legível nos painéis e abas de todos os clubes', () => {
    for (const c of CLUBS) {
      const p = clubPalette(c.colors, c.id);
      for (const bg of [p.top, p.deep, p.panel, p.mid]) expect(contrast(bg, '#ffffff'), `${c.name} ${bg}`).toBeGreaterThan(4.5);
      expect(contrast(p.accent, p.onAccent), c.name).toBeGreaterThan(4);
    }
  });
  it('alvinegro ganha a cor do escudo e clube colorido usa a própria cor', () => {
    expect(clubPalette(['#111111', '#ffffff'], 'corinthians')).toMatchObject({ neutral: true, accent: '#d3121d', onAccent: '#ffffff' });
    expect(clubPalette(['#ffffff', '#d8232a']).accent).toBe('#d8232a');
  });
  it('cada campeonato tem a sua cor, com texto legível', () => {
    for (const [id, c] of Object.entries(COMP_CARD)) {
      expect(contrast(c.bg, '#ffffff'), id).toBeGreaterThan(4.5);
      expect(contrast(c.tag, '#14161a'), id).toBeGreaterThan(4.5);
    }
    expect(new Set(Object.values(COMP_CARD).map((c) => c.bg)).size).toBe(Object.keys(COMP_CARD).length);
    expect(compCard({ comp: 'libertadores' })).not.toEqual(compCard({ comp: 'brasileirao' }));
    expect(compCard({ comp: 'amistoso' })).not.toEqual(compCard({ comp: 'brasileirao' }));
  });
  it('vem desligada por padrão', () => {
    expect(sanitize(null).consoleHome).toBe(false);
    expect(sanitize({ consoleHome: true }).consoleHome).toBe(true);
  });
});
