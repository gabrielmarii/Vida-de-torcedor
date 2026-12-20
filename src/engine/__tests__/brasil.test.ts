import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, progressCompetitions, rollOutcome, standings } from '../league';
import { ensureBrasil, entrantsOf, regChampion, regSemifinalists, SERIE_C_INITIAL, serieDInitial } from '../brasil';
import { ESTADUAIS } from '../../data/competitions';
import { ALL_CLUBS, clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { HOUR, mk } from '../time';
import type { Fixture } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function playAll(s: ReturnType<typeof createGame>) {
  for (let guard = 0; guard < 60; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('Brasil: dados', () => {
  it('27 estaduais, todos os clubes existem, têm cidade e ids únicos', () => {
    expect(ESTADUAIS).toHaveLength(27);
    const ids = ALL_CLUBS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of ESTADUAIS) for (const id of e.clubs) {
      const c = clubById(id);
      expect(c, id).toBeTruthy();
      expect(cityById(c.cityId), `${id} -> ${c.cityId}`).toBeTruthy();
    }
    const all = ESTADUAIS.flatMap((e) => e.clubs);
    expect(new Set(all).size).toBe(all.length);
  });
  it('Série C tem 20 e Série D 64 clubes, sem repetir', () => {
    expect(SERIE_C_INITIAL).toHaveLength(20);
    expect(new Set(SERIE_C_INITIAL).size).toBe(20);
    const d = serieDInitial();
    expect(d).toHaveLength(64);
    expect(new Set([...d, ...SERIE_C_INITIAL]).size).toBe(84);
    const ent = entrantsOf('nordeste', { a: [], b: [] });
    expect(ent).toHaveLength(16);
    expect(entrantsOf('verde', { a: [], b: [] })).toHaveLength(16);
    expect(entrantsOf('copinha', { a: [], b: [] })).toHaveLength(64);
  });
});

describe('Brasil: temporada completa', () => {
  it('joga Série C, D, Nordeste, Verde e Copinha até o campeão e fecha a temporada', () => {
    const s = createGame(input);
    const L = s.league;
    expect(L.fixtures.filter((f) => f.comp === 'serie-c')).toHaveLength(190);
    expect(L.fixtures.filter((f) => f.comp === 'serie-d')).toHaveLength(224);
    expect(L.fixtures.filter((f) => f.comp === 'nordeste')).toHaveLength(64);
    expect(L.fixtures.filter((f) => f.comp === 'copinha')).toHaveLength(96);
    // nenhum clube joga duas vezes em menos de 40h (a Copinha usa a equipe sub-20)
    const byClub: Record<string, number[]> = {};
    for (const f of L.fixtures) for (const c of [f.home, f.away]) (byClub[c] ??= []).push(f.kickoff);
    for (const [c, ks] of Object.entries(byClub)) {
      ks.sort((a, b) => a - b);
      for (let i = 1; i < ks.length; i++) expect(ks[i] - ks[i - 1], c).toBeGreaterThanOrEqual(40 * HOUR);
    }
    playAll(s);
    // mata-matas criados durante a temporada também respeitam o intervalo (a Copinha usa as equipes sub-20)
    const after: Record<string, Fixture[]> = {};
    for (const f of L.fixtures) for (const c of [f.home, f.away]) (after[c] ??= []).push(f);
    const mine = ['estadual', 'serie-c', 'serie-d', 'nordeste', 'verde'];
    let tight = 0;
    for (const fs of Object.values(after)) { fs.sort((a, b) => a.kickoff - b.kickoff); for (let i = 1; i < fs.length; i++) if (fs[i].kickoff - fs[i - 1].kickoff < 40 * HOUR && (mine.includes(fs[i].comp) || mine.includes(fs[i - 1].comp)) && fs[i].comp !== 'copinha') tight++; }
    // times de A/B que também jogam estadual e Copa do Nordeste/Verde podem ter 1 ou 2 semanas com 3 jogos; nunca mais que isso
    expect(tight).toBeLessThanOrEqual(8);
    for (const comp of ['serie-c', 'serie-d', 'nordeste', 'verde', 'copinha'] as const) expect(regChampion(L, comp), comp).toBeTruthy();
    expect(regSemifinalists(L, 'serie-c')).toHaveLength(4);
    expect(regSemifinalists(L, 'serie-d')).toHaveLength(4);
    expect(standings(L, 'serie-c')).toHaveLength(20);
    expect(standings(L, 'nordeste', 'A')).toHaveLength(8);
    const cTable = standings(L, 'serie-c').map((r) => r.clubId);
    const semis = regSemifinalists(L, 'serie-c');
    const b = standings(L, 'serie-b').map((r) => r.clubId);
    closeSeason(s, 0);
    expect(L.divisions!.c).toHaveLength(20);
    expect(L.divisions!.d).toHaveLength(64);
    for (const c of semis) expect(L.divisions!.b).toContain(c);
    for (const c of b.slice(-4)) expect(L.divisions!.c).toContain(c);
    for (const c of cTable.slice(-4).filter((x) => !semis.includes(x))) expect(L.divisions!.d).toContain(c);
    expect(new Set([...L.divisions!.a, ...L.divisions!.b, ...L.divisions!.c!, ...L.divisions!.d!]).size).toBe(124);
    expect(L.fixtures.filter((f) => f.comp === 'serie-c' && !f.stage)).toHaveLength(190);
  }, 120_000);

  it('save antigo ganha as novas competições', () => {
    const s = createGame(input);
    const L = s.league;
    L.fixtures = L.fixtures.filter((f) => ['brasileirao', 'serie-b', 'copa'].includes(f.comp) || (f.comp === 'estadual' && ['SP', 'RJ'].includes(f.group!)));
    delete L.divisions!.c;
    delete L.divisions!.d;
    s.now = mk(2027, 5, 1);
    ensureBrasil(s);
    expect(L.divisions!.c).toHaveLength(20);
    expect(L.fixtures.some((f) => f.comp === 'estadual' && f.group === 'AM')).toBe(true);
    const past = L.fixtures.filter((f) => ['serie-c', 'serie-d', 'nordeste', 'verde', 'copinha'].includes(f.comp) && f.kickoff < s.now - 3 * HOUR);
    expect(past.length).toBeGreaterThan(100);
    expect(past.every((f) => f.played)).toBe(true);
  });
});
