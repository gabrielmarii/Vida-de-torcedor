import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { callCrowdfund, contribute, ensureVarzea, fundGoal, nextMatch, rsvp, teamOf, vzTable, KIT_STEPS, menuCost } from '../varzea';
import { bastidoresOnFullTime, bastidoresPreClose, ensureBastidores, reactPolemic, voteAward, watchCeremony, watchDraw, bastidoresDaily } from '../bastidores';
import { polemicOf } from '../varPolemic';
import { DAY, HOUR } from '../time';
import type { Fixture, GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 50000; return s; };

describe('VAR polêmico (puro)', () => {
  it('é determinístico e acontece em ~30% dos jogos', () => {
    let n = 0;
    for (let i = 0; i < 600; i++) {
      const a = polemicOf('fx' + i, 'A', 'B', [{ minute: 30, side: 'home' }]);
      const b = polemicOf('fx' + i, 'A', 'B', [{ minute: 30, side: 'home' }]);
      expect(a).toEqual(b);
      if (a) { n++; expect(a.minute).toBeGreaterThan(0); expect(a.text).toContain('POLÊMICA'); }
    }
    expect(n / 600).toBeGreaterThan(0.2);
    expect(n / 600).toBeLessThan(0.4);
  });
});

describe('várzea do bairro', () => {
  it('cria a Copa com 6 times, 15 jogos de pontos corridos e o seu time em todas as rodadas', () => {
    const s = fresh();
    const v = ensureVarzea(s);
    expect(v.teams).toHaveLength(6);
    expect(v.matches).toHaveLength(15);
    for (let r = 1; r <= 5; r++) expect(v.matches.filter((m) => m.round === r && (m.home === v.mine || m.away === v.mine))).toHaveLength(1);
    expect(v.teams.every((t) => v.matches.filter((m) => m.home === t.id || m.away === t.id).length === 5)).toBe(true);
    expect(nextMatch(s, v)).toBeTruthy();
  });
  it('marcar presença cobra no jogo, põe em atividade e rende fama e amizade', () => {
    const s = fresh();
    const v = ensureVarzea(s);
    const m = nextMatch(s, v)!;
    const friend = s.people.find((p) => p.role === 'amigo')!;
    s.finance.balance = 5000;
    expect(rsvp(s, m.id, 'completo', friend ? [friend.id] : []).ok).toBe(true);
    expect(rsvp(s, m.id, 'completo', []).ok).toBe(false);
    // avança até depois do jogo
    const before = s.finance.balance;
    while (s.now < m.at - 30 * 60000) advance(s, 60, false);
    s.pendingEvents = []; s.activity = null; s.location.transit = null as never;
    while (s.now < m.at + 4 * HOUR) { advance(s, 15, false); s.pendingEvents = []; }
    const mm = ensureVarzea(s).matches.find((x) => x.id === m.id)!;
    expect(mm.played).toBe(true);
    if (mm.attended) { expect(s.finance.balance).toBeLessThan(before); expect(ensureVarzea(s).attendedTotal).toBe(1); }
    expect(menuCost('completo', 2)).toBe(94);
  });
  it('vaquinha: contribui, bate a meta e melhora o time', () => {
    const s = fresh();
    const v = ensureVarzea(s);
    const str = teamOf(v, v.mine).str;
    expect(contribute(s, 2).ok).toBe(false);
    expect(contribute(s, fundGoal(v)).ok).toBe(true);
    expect(v.kit).toBe(1);
    expect(teamOf(v, v.mine).str).toBe(str + 3);
    expect(v.fund.raised).toBe(0);
    expect(callCrowdfund(s, []).ok).toBe(false);
    expect(KIT_STEPS.length).toBe(4);
  });
  it('a Copa acaba com final, campeão e histórico', () => {
    const s = fresh();
    const v0 = ensureVarzea(s);
    const end = v0.matches[v0.matches.length - 1].at + 8 * DAY + 3 * HOUR;
    while (s.now < end) { advance(s, 60 * 6, false); s.pendingEvents = []; if (s.activity) s.activity = null; }
    const v = s.varzea!;
    // depois da final, a temporada seguinte é montada e o histórico guarda a anterior
    expect(v.season).toBe(2028);
    expect(v.history).toHaveLength(1);
    expect(v.history[0].season).toBe(2027);
    expect(vzTable(v)).toHaveLength(6);
  });
});

const mkFx = (s: GameState, id: string, hg: number, ag: number): Fixture => {
  const f: Fixture = { id, comp: 'brasileirao', round: 1, home: 'corinthians', away: 'palmeiras', kickoff: s.now - DAY, played: true, hg, ag, events: [{ minute: 30, type: 'gol', side: 'away', player: 'X' }], broadcast: [] };
  s.league.fixtures.push(f);
  return f;
};

describe('bastidores', () => {
  it('registra o lance polêmico no apito final e deixa reagir', () => {
    const s = fresh();
    let found = null as null | ReturnType<typeof ensureBastidores>['polemics'][number];
    for (let i = 0; i < 80 && !found; i++) {
      const f = mkFx(s, 'teste-pol-' + i, 0, 1);
      bastidoresOnFullTime(s, f, 'D');
      found = ensureBastidores(s).polemics.find((p) => p.fixtureId === f.id) ?? null;
    }
    expect(found).toBeTruthy();
    expect(reactPolemic(s, found!.id, 'desabafar').ok).toBe(true);
    expect(reactPolemic(s, found!.id, 'desabafar').ok).toBe(false);
    expect(reactPolemic(s, found!.id, 'debate').ok).toBe(true);
    expect(found!.known).toBe(true);
    if (found!.hurt === 'meu') { expect(reactPolemic(s, found!.id, 'pressionar').ok).toBe(true); expect(found!.pressure).toBe(20); }
  });
  it('tapetão: recurso aberto vira julgamento e pode mudar o placar para 3 x 0', () => {
    const s = fresh();
    const b = ensureBastidores(s);
    const f = mkFx(s, 'teste-tapetao', 0, 1);
    s.matchLog.push({ fixtureId: f.id, how: 'tv', t: s.now, result: 'D' });
    b.polemics.push({ id: 'pol-x', fixtureId: f.id, kind: 'penalti-ignorado', minute: 50, t: s.now - 5 * DAY, hurt: 'meu', verdict: 'erro-claro', pressure: 100, res: 'D', heat: 90, label: 'x', tribunal: 'aberto', by: 'meu', judgeAt: s.now - 1 });
    let changed = false;
    for (let i = 0; i < 400 && !changed; i++) {
      const c = structuredClone(s);
      c.bastidores!.polemics[0].id = 'pol-x' + i; // semente diferente por rodada
      bastidoresDaily(c);
      if (c.bastidores!.polemics[0].tribunal === 'ganho') {
        const ff = c.league.fixtures.find((x) => x.id === f.id)!;
        expect([ff.hg, ff.ag]).toEqual([3, 0]);
        expect(ff.tapetao).toBe('meu');
        expect(c.matchLog.find((x) => x.fixtureId === f.id)!.result).toBe('V');
        changed = true;
      } else expect(['arquivado', 'multa']).toContain(c.bastidores!.polemics[0].tribunal);
    }
    expect(changed).toBe(true);
  });
  it('sorteio: só dá para ver depois da hora, uma vez, e define o grupo', () => {
    const s = fresh();
    const my = s.character.clubId;
    s.league.continental = { libertadores: { groups: { A: [my, 'flamengo', 'palmeiras', 'sao-paulo'], B: ['a1', 'a2', 'a3', 'a4'], C: ['b1', 'b2', 'b3', 'b4'], D: ['c1', 'c2', 'c3', 'c4'] } }, sulamericana: { groups: {} } } as never;
    const b = ensureBastidores(s);
    b.draws.push({ id: 'd1', comp: 'libertadores', season: 2027, at: s.now + DAY, group: 'A' });
    expect(watchDraw(s, 'd1').ok).toBe(false);
    b.draws[0].at = s.now - HOUR;
    expect(watchDraw(s, 'd1').ok).toBe(true);
    expect(b.draws[0].tag).toBeTruthy();
    expect(watchDraw(s, 'd1').ok).toBe(false);
  });
  it('prêmios: monta candidatos antes de fechar, aceita voto e revela vencedores', () => {
    const s = fresh();
    bastidoresPreClose(s);
    const b = ensureBastidores(s);
    expect(b.awards).toHaveLength(1);
    const a = b.awards[0];
    const craque = a.cats.find((c) => c.id === 'craque')!;
    expect(craque.cands.length).toBe(5);
    expect(voteAward(s, a.id, 'craque', craque.cands[1].name).ok).toBe(true);
    expect(voteAward(s, a.id, 'craque', 'Ninguém').ok).toBe(false);
    expect(watchCeremony(s, a.id).ok).toBe(false);
    s.now = a.at + 1; s.activity = null;
    expect(watchCeremony(s, a.id).ok).toBe(true);
    expect(a.revealed).toBe(true);
    expect(craque.cands.some((p) => p.name === craque.winner)).toBe(true);
    bastidoresPreClose(s);
    expect(b.awards).toHaveLength(1);
  });
});
