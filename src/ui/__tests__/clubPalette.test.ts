import { describe, expect, it } from 'vitest';
import { CLUBS } from '../../data/clubs';
import { clubPalette } from '../clubPalette';
import { sanitize } from '../menuPrefs';

const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (h: string) => 1.05 / (lum(h) + 0.05);

describe('tela inicial nova', () => {
  it('texto branco fica legível nos painéis e abas de todos os clubes', () => {
    for (const c of CLUBS) {
      const p = clubPalette(c.colors);
      expect(contrast(p.deep), c.name).toBeGreaterThan(10);
      expect(contrast(p.mid), c.name).toBeGreaterThan(4.5);
    }
  });
  it('alvinegro usa foto neutra e clube colorido usa a própria cor', () => {
    expect(clubPalette(['#111111', '#ffffff']).neutral).toBe(true);
    expect(clubPalette(['#ffffff', '#d8232a']).tint).toBe('#d8232a');
  });
  it('vem desligada por padrão', () => {
    expect(sanitize(null).consoleHome).toBe(false);
    expect(sanitize({ consoleHome: true }).consoleHome).toBe(true);
  });
});
