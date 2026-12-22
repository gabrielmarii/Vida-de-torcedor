import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, compLabel, progressCompetitions, rollOutcome } from '../league';
import { cupTeams, cycleOf, ensureSeletivas, qualifiedNow, roundDays, selTable } from '../seletivas';
import { ensureNations } from '../nations';
import { BRA_M, SEL_IDS, editionOf, nationId } from '../../data/nations';
import { HOUR, mk } from '../time';
import type { Fixture, GameState } from '../types';
import { serializeGame } from '../../store/saves';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function playAll(s: GameState) {
  for (let guard = 0; guard < 80; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}
const of = (s: GameState, cup: string) => s.league.fixtures.filter((f) => f.cup === cup);
function noClash(s: GameState) {
  const by = new Map<string, Fixture[]>();
  for (const f of s.league.fixtures) if (f.home.startsWith('sel-')) for (const t of [f.home, f.away]) by.set(t, [...(by.get(t) ?? []), f]);
  // entre competições diferentes, 40 h; dentro da mesma copa, ao menos um dia
  for (const [t, ks] of by) {
    ks.sort((a, b) => a.kickoff - b.kickoff);
    for (let i = 1; i < ks.length; i++) expect(ks[i].kickoff - ks[i - 1].kickoff, `${t} ${ks[i - 1].id} > ${ks[i].id}`).toBeGreaterThanOrEqual((ks[i].cup === ks[i - 1].cup ? 20 : 40) * HOUR);
  }
}

describe('Eliminatórias e Nations League', () => {
  it('calendário: 18 rodadas em três anos e ciclos certos', () => {
    expect(cycleOf('eliminatorias', 2027)).toBe(2030);
    expect(cycleOf('eliminatorias', 2030)).toBeNull();
    expect(cycleOf('eliminatorias', 2031)).toBe(2034);
    expect(cycleOf('elim-europa', 2028)).toBeNull();
    expect(roundDays('eliminatorias', 2030)).toHaveLength(18);
    expect([2027, 2028, 2029].map((y) => roundDays('eliminatorias', 2030).filter((d) => new Date(d).getUTCFullYear() === y).length)).toEqual([6, 8, 4]);
  });

  it('de 2027 a 2030: tabela atravessa os anos, Nations League tem campeões e os classificados jogam a Copa', () => {
    const s = createGame(input);
    const L = s.league;
    expect(of(s, 'eliminatorias')).toHaveLength(30);
    expect(of(s, 'nations-league')).toHaveLength(8);
    expect(compLabel(of(s, 'eliminatorias')[0])).toMatch(/^Eliminatórias Sul-Americanas • Rodada/);
    noClash(s);
    playAll(s); noClash(s);
    expect(of(s, 'nations-league')).toHaveLength(12);
    expect(L.nationsHistory!.some((h) => h.cup === 'nations-league' && h.year === 2027)).toBe(true);
    closeSeason(s, 0); // 2028
    expect(selTable(L, 'eliminatorias', 'A').every((r) => r.p === 6)).toBe(true);
    expect(of(s, 'eliminatorias')).toHaveLength(40);
    expect(of(s, 'nations-league')).toHaveLength(108);
    const a = L.nlLeagues!.a;
    noClash(s); playAll(s); noClash(s);
    expect(L.seletivas!['nations-league']!.semis).toHaveLength(4);
    expect(L.nlLeagues!.a).toHaveLength(18);
    expect(L.nlLeagues!.a.filter((c) => !a.includes(c))).toHaveLength(3);
    expect(cupTeamsOf(s, 'copa-asia', 2028)).toHaveLength(24);
    closeSeason(s, 0); // 2029
    expect(of(s, 'elim-europa')).toHaveLength(108);
    noClash(s); playAll(s); noClash(s);
    const st = L.seletivas!.eliminatorias!;
    expect(selTable(L, 'eliminatorias', 'A').every((r) => r.p === 18)).toBe(true);
    expect(st.done).toBe(true);
    expect(st.qualified).toEqual(expect.arrayContaining(['ARG', 'URU', 'PAR']));
    expect(L.nationsHistory!.some((h) => h.cup === 'eliminatorias' && h.year === 2030 && /º lugar/.test(h.bra!))).toBe(true);
    const q = [...L.worldQual![2030].CONMEBOL!, ...L.worldQual![2030].UEFA!];
    expect(q).toHaveLength(23);
    closeSeason(s, 0); // 2030
    const teams = L.nations!['copa-mundo']!.teams;
    expect(new Set(teams).size).toBe(48);
    expect(teams).toEqual(expect.arrayContaining(q.map((c) => nationId(c, 'm'))));
    expect(teams.includes(BRA_M)).toBe(q.includes('BRA'));
  }, 60000);

  it('Copa sem o Brasil roda até o campeão', () => {
    const s = createGame(input);
    const L = s.league;
    L.worldQual = { 2030: { CONMEBOL: ['URU', 'ARG', 'PAR', 'COL', 'ECU', 'VEN', 'BOL'] } };
    L.fixtures = []; L.season = 2030; s.now = mk(2030, 1, 2);
    ensureNations(s);
    expect(cupTeams(L, editionOf('copa-mundo', 2030)!)).not.toContain('BRA');
    playAll(s);
    expect(of(s, 'copa-mundo')).toHaveLength(104);
    expect(s.notifications.some((n) => n.title.includes('Brasil eliminado') && n.body.includes('Copa do Mundo 2030'))).toBe(false);
  });

  it('save antigo no meio do ciclo: rodadas passadas entram prontas e seleções novas ganham elenco', () => {
    const s = createGame(input);
    const L = s.league;
    delete L.seletivas;
    delete L.squads['sel-gre']; delete L.strength['sel-gre'];
    L.fixtures = L.fixtures.filter((f) => !SEL_IDS.includes(f.cup as never));
    s.now = mk(2027, 10, 5);
    ensureSeletivas(s);
    expect(L.squads['sel-gre']?.length).toBeGreaterThan(10);
    expect(selTable(L, 'eliminatorias', 'A').every((r) => r.p === 2)).toBe(true);
    expect(of(s, 'eliminatorias')).toHaveLength(20);
    expect(qualifiedNow(L, 'eliminatorias')).toHaveLength(7);
    const n = L.fixtures.length;
    ensureSeletivas(s);
    expect(L.fixtures).toHaveLength(n);
  });
});

const cupTeamsOf = (s: GameState, cup: 'copa-asia', year: number) => cupTeams(s.league, editionOf(cup, year)!);

describe('save das seleções', () => {
  it('elencos de fora não vão no save e voltam iguais ao carregar', () => {
    const s = createGame(input);
    const back = JSON.parse(serializeGame(s)) as GameState;
    expect(back.league.squads['sel-fra']).toBeUndefined();
    expect(back.league.squads['sel-bra']).toBeTruthy();
    back.league.strength['sel-fra'] = 77;
    ensureNations(back);
    expect(back.league.strength['sel-fra']).toBe(77);
    expect(back.league.squads['sel-eng'].map((p) => p.name)).toEqual(s.league.squads['sel-eng'].map((p) => p.name));
    expect(back.league.squads['sel-usa-f'].map((p) => p.name)).toEqual(s.league.squads['sel-usa-f'].map((p) => p.name));
  });
});
