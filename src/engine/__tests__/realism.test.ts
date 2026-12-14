import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { rollOutcome, shootout, goalMinute, simulateFixture, standings } from '../league';
import { createRng } from '../rng';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: null,
  personality: 'equilibrado', education: 'medio',
} as unknown as NewGameInput;

describe('realismo dos resultados', () => {
  it('distribuição de placares parecida com o futebol real', () => {
    const s = createGame(input);
    const fx = s.league.fixtures.filter((f) => f.comp === 'brasileirao');
    let n = 0, g = 0, hw = 0, aw = 0, d = 0, big = 0, home = 0, away = 0;
    for (let k = 0; k < 20; k++) for (const f of fx) {
      const o = rollOutcome(s, f); n++; g += o.hg + o.ag; home += o.hg; away += o.ag;
      if (o.hg > o.ag) hw++; else if (o.hg < o.ag) aw++; else d++;
      if (Math.abs(o.hg - o.ag) >= 4) big++;
    }
    expect(g / n).toBeGreaterThan(2.2); expect(g / n).toBeLessThan(2.8);
    expect(home).toBeGreaterThan(away);
    expect(hw / n).toBeGreaterThan(0.40); expect(hw / n).toBeLessThan(0.52);
    expect(d / n).toBeGreaterThan(0.2); expect(d / n).toBeLessThan(0.32);
    expect(aw / n).toBeGreaterThan(0.2);
    expect(big / n).toBeLessThan(0.05);
  });

  it('favorito vence mais, mas zebra acontece', () => {
    const s = createGame(input);
    const L = s.league;
    const f = { ...L.fixtures.find((x) => x.comp === 'brasileirao')! };
    L.strength[f.home] = 85; L.strength[f.away] = 60;
    let fav = 0, zebra = 0; const N = 1500;
    for (let i = 0; i < N; i++) { const o = rollOutcome(s, f); if (o.hg > o.ag) fav++; else if (o.hg < o.ag) zebra++; }
    expect(fav / N).toBeGreaterThan(0.6);
    expect(fav / N).toBeLessThan(0.88);
    expect(zebra / N).toBeGreaterThan(0.03);
  });

  it('pênaltis nunca empatam e minutos de gol são válidos', () => {
    const r = createRng(7);
    for (let i = 0; i < 500; i++) { const [a, b] = shootout(r); expect(a).not.toBe(b); expect(a).toBeLessThan(30); const m = goalMinute(r); expect(m).toBeGreaterThanOrEqual(1); expect(m).toBeLessThanOrEqual(94); }
  });

  it('tabela do Brasileirão: campeão e rebaixados plausíveis', () => {
    for (let k = 0; k < 3; k++) {
      const s = createGame({ ...input, birth: k } as unknown as NewGameInput);
      for (const f of s.league.fixtures.filter((x) => x.comp === 'brasileirao')) simulateFixture(s, f);
      const pts = standings(s.league, 'brasileirao').map((r) => r.pts);
      expect(pts[0]).toBeGreaterThanOrEqual(62); expect(pts[0]).toBeLessThanOrEqual(90);
      expect(pts[pts.length - 4]).toBeGreaterThanOrEqual(30); expect(pts[pts.length - 4]).toBeLessThanOrEqual(50);
    }
  });
});
