import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, rollOutcome } from '../league';
import { cupBoards, cupHeadlines, cupTies, leagueHeadlines, myCampaign, roundStar, streaks } from '../compStory';
import { mk } from '../time';
import { baseStars, ensureMais } from '../mais';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('central: manchetes e copas', () => {
  it('manchetes da liga aparecem depois de jogos e sequências fecham com a tabela', () => {
    const s = createGame(input);
    expect(leagueHeadlines(s.league, 'brasileirao', 'corinthians')).toHaveLength(1);
    const fx = s.league.fixtures.filter((x) => x.comp === 'brasileirao' && x.round <= 8);
    for (const f of fx) applyOutcome(s, f, rollOutcome(s, f));
    const h = leagueHeadlines(s.league, 'brasileirao', 'corinthians');
    expect(h.length).toBeGreaterThan(3);
    expect(h[0].icon).toBe('👑');
    const st = streaks(fx);
    expect(Object.keys(st)).toHaveLength(20);
    for (const r of Object.values(st)) expect(r.unbeaten + r.winless).toBeGreaterThanOrEqual(0);
  });

  it('copa continental: grupos jogados geram artilharia, campanha e manchetes', () => {
    const s = createGame(input);
    const lib = s.league.fixtures.filter((f) => f.comp === 'libertadores');
    for (const f of lib.filter((x) => !x.stage && x.round <= 3)) applyOutcome(s, f, rollOutcome(s, f));
    const goals = lib.filter((f) => f.played).reduce((n, f) => n + f.hg + f.ag, 0);
    const { scorers } = cupBoards(s.league, 'libertadores');
    expect(scorers.reduce((n, r) => n + r.goals, 0)).toBe(goals);
    expect(cupHeadlines(s.league, 'libertadores', 'corinthians').length).toBeGreaterThan(0);
    expect(['fora', 'grupos']).toContain(myCampaign(s.league, 'libertadores', 'corinthians').status);
    expect(cupTies(s.league, 'libertadores').every((st) => st.ties.every((t) => t.legs.length >= 1))).toBe(true);
  });

  it('craque da rodada exige 2 gols', () => {
    const s = createGame(input);
    const f = s.league.fixtures.find((x) => x.comp === 'brasileirao')!;
    f.played = true; f.hg = 2; f.ag = 0;
    f.events = [{ minute: 10, type: 'gol', side: 'home', player: 'Fulano' }, { minute: 50, type: 'gol', side: 'home', player: 'Fulano' }];
    expect(roundStar([f])?.name).toBe('Fulano');
    f.events = [{ minute: 10, type: 'gol', side: 'home', player: 'A' }, { minute: 50, type: 'gol', side: 'home', player: 'B' }];
    expect(roundStar([f])).toBeNull();
  });

  it('copas novas aparecem na chave e revelações da base contam gols do sub-20', () => {
    const s = createGame(input);
    ensureMais(s);
    const arg = s.league.fixtures.filter((f) => f.comp === 'copa-arg');
    for (const f of arg.filter((x) => x.round === 100)) applyOutcome(s, f, rollOutcome(s, f));
    const st = cupTies(s.league, 'copa-arg');
    expect(st[0].stage).toBe('Primeira fase');
    expect(st[0].ties).toHaveLength(12);
    expect(st[0].ties.every((t) => t.winner)).toBe(true);
    const sub = s.league.fixtures.filter((f) => f.comp === 'sub20' && f.round <= 6);
    for (const f of sub) applyOutcome(s, f, rollOutcome(s, f));
    const goals = sub.filter((f) => f.home === 'corinthians-sub20' || f.away === 'corinthians-sub20').reduce((n, f) => n + (f.home === 'corinthians-sub20' ? f.hg : f.ag), 0);
    expect(baseStars(s.league, 'corinthians', 50).reduce((n, x) => n + x.goals, 0)).toBe(goals);
  });
});
