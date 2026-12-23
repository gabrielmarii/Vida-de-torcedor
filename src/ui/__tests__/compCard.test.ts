import { describe, expect, it } from 'vitest';
import { COMP_CARD, compCard } from '../../data/compCard';

const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('cor dos cartões de próximo jogo', () => {
  it('cada campeonato tem a sua cor, com texto legível', () => {
    for (const [id, c] of Object.entries(COMP_CARD)) {
      expect(contrast(c.bg, '#ffffff'), id).toBeGreaterThan(4.5);
      expect(contrast(c.tag, '#14161a'), id).toBeGreaterThan(4.5);
    }
    expect(new Set(Object.values(COMP_CARD).map((c) => c.bg)).size).toBe(Object.keys(COMP_CARD).length);
  });
  it('amistoso não usa a cor do Brasileirão', () => {
    expect(compCard({ comp: 'libertadores' })).toEqual(COMP_CARD.libertadores);
    expect(compCard({ comp: 'amistoso' })).not.toEqual(COMP_CARD.brasileirao);
  });
});
