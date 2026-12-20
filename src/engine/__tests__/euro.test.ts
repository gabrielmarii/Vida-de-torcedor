import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, progressCompetitions, rollOutcome, standings } from '../league';
import { euroWinner, euroCompsOf } from '../euro';
import { EU_CLUB, EU_LEAGUE, EU_ROWS, EU_UEFA } from '../../data/euroSeason';
import { EURO_CUPS, EURO_DEFS, EURO_LEAGUES, EURO_UEFA } from '../../data/euro';
import { ALL_CLUBS } from '../../data/clubs';
import { ROSTERS_EURO } from '../../data/rostersEuro';
import { ROSTERS } from '../../data/rosters';
import { cityById } from '../../data/cities';
import { clubLogo } from '../../ui/logos';
import { mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('Europa: dados reais 2026/27', () => {
  it('clubes únicos, com escudo, elenco, estádio, cidade e aeroporto', () => {
    expect(new Set(EU_CLUB).size).toBe(EU_CLUB.length);
    const ids = new Map(ALL_CLUBS.map((c) => [c.id, c]));
    for (const id of EU_CLUB) {
      const c = ids.get(id);
      expect(c, id).toBeTruthy();
      expect(clubLogo(id), id).toBeTruthy();
      expect((ROSTERS[id] ?? ROSTERS_EURO[id] ?? []).length, id).toBeGreaterThanOrEqual(18);
      expect(cityById(c!.cityId), id).toBeTruthy();
    }
  });

  it('ligas com o número real de clubes e jogos', () => {
    const n: Record<string, [number, number]> = { premier: [20, 380], laliga: [20, 380], calcio: [20, 380], bundesliga: [18, 306], ligue1: [18, 306], 'liga-pt': [18, 306] };
    for (const [c, [clubs, games]] of Object.entries(n)) {
      expect(EU_LEAGUE[c], c).toHaveLength(clubs);
      expect(EU_ROWS[c], c).toHaveLength(games);
    }
    for (const c of EURO_UEFA) expect(EU_UEFA[c], c).toHaveLength(36);
    expect(EU_ROWS.champions).toHaveLength(144);
    expect(EU_ROWS.conference).toHaveLength(108);
  });

  it('o jogo carrega a Europa e usa os resultados reais já jogados', () => {
    const s = createGame(input);
    const L = s.league;
    expect(L.euro?.season).toBe(2026);
    for (const c of EURO_LEAGUES) expect(L.fixtures.filter((f) => f.comp === c)).toHaveLength(EURO_DEFS[c].games ?? EU_ROWS[c].length);
    const real = L.fixtures.filter((f) => f.comp === 'premier' && f.played);
    expect(real.length).toBeGreaterThan(100);
    expect(standings(L, 'premier')).toHaveLength(20);
    expect(euroCompsOf(L, 'arsenal')).toContain('premier');
  });

  it('simula a temporada europeia toda, dá campeões e vira a temporada', () => {
    const s = createGame(input);
    const L = s.league;
    for (let guard = 0; guard < 120; guard++) {
      const left = L.fixtures.filter((f) => !f.played && (EURO_LEAGUES as string[]).concat(EURO_UEFA as string[], EURO_CUPS as string[], ['super-uefa', 'super-esp']).includes(f.comp)).sort((a, b) => a.kickoff - b.kickoff);
      if (!left.length) break;
      for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
      progressCompetitions(s);
    }
    for (const c of EURO_LEAGUES) expect(euroWinner(L, c), c).toBeTruthy();
    for (const c of EURO_UEFA) expect(euroWinner(L, c), c).toBeTruthy();
    expect(EU_CLUB).toContain(euroWinner(L, 'champions'));
  }, 60000);

  it('a virada do ano brasileiro preserva os jogos europeus', () => {
    const s = createGame(input);
    const before = s.league.fixtures.filter((f) => f.comp === 'laliga').length;
    for (let guard = 0; guard < 80; guard++) {
      const left = s.league.fixtures.filter((f) => !f.played && !(EURO_LEAGUES as string[]).concat(EURO_UEFA as string[], EURO_CUPS as string[], ['super-esp']).includes(f.comp)).sort((a, b) => a.kickoff - b.kickoff);
      if (!left.length) break;
      for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
      progressCompetitions(s);
    }
    closeSeason(s, 0);
    expect(s.league.fixtures.filter((f) => f.comp === 'laliga').length).toBe(before);
  }, 30000);

  it('três temporadas seguidas: clubes, rebaixamentos e vagas continuam coerentes', () => {
    const s = createGame(input);
    const L = s.league;
    const all = (EURO_LEAGUES as string[]).concat(EURO_UEFA as string[], EURO_CUPS as string[], ['super-uefa', 'super-eng', 'super-esp', 'super-ita', 'super-ger', 'super-fra', 'super-por']);
    for (let season = 2026; season < 2029; season++) {
      expect(L.euro?.season).toBe(season);
      for (let guard = 0; guard < 200 && L.euro!.season === season; guard++) {
        const left = L.fixtures.filter((f) => !f.played && all.includes(f.comp)).sort((a, b) => a.kickoff - b.kickoff);
        if (left.length) {
          for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
          s.now = Math.max(s.now, left[left.length - 1].kickoff + 20 * 86400000);
        } else s.now += 20 * 86400000;
        progressCompetitions(s);
      }
      expect(L.euro?.season).toBe(season + 1);
      const n: Record<string, number> = { premier: 20, laliga: 20, calcio: 20, bundesliga: 18, ligue1: 18, 'liga-pt': 18 };
      const seen = new Set<string>();
      for (const [c, k] of Object.entries(n)) {
        const cl = L.euro!.clubs[c];
        expect(cl, c).toHaveLength(k);
        for (const x of cl) { expect(seen.has(x), x).toBe(false); seen.add(x); }
        expect(L.fixtures.filter((f) => f.comp === c).length).toBeGreaterThan(0);
      }
      for (const c of EURO_UEFA) expect(L.euro!.clubs[c], c).toHaveLength(36);
    }
  }, 120000);
});
