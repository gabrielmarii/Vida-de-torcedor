import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, rollOutcome, standings } from '../league';
import { chances, mathStatus, playerBoards, roundSummary, zoneAt, zonesOf } from '../compHub';
import { mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('central dos campeonatos', () => {
  it('chances somam 1 de título e 4 de rebaixamento, antes e no meio da liga', () => {
    const s = createGame(input);
    const sum = (k: 'title' | 'z4', rs: ReturnType<typeof chances>) => rs.reduce((n, r) => n + r[k], 0);
    let rs = chances(s.league, 'brasileirao', 100);
    expect(rs).toHaveLength(20);
    expect(sum('title', rs)).toBeCloseTo(1, 5);
    expect(sum('z4', rs)).toBeCloseTo(4, 5);
    const first = s.league.fixtures.filter((f) => f.comp === 'brasileirao' && f.round <= 20);
    for (const f of first) applyOutcome(s, f, rollOutcome(s, f));
    rs = chances(s.league, 'brasileirao', 100);
    expect(sum('title', rs)).toBeCloseTo(1, 5);
    const b = chances(s.league, 'serie-b', 50);
    expect(b.reduce((n, r) => n + r.up2, 0)).toBeCloseTo(2, 5);
  });

  it('artilharia bate com os gols da tabela e rodada tem resumo', () => {
    const s = createGame(input);
    for (const f of s.league.fixtures.filter((x) => x.comp === 'brasileirao' && x.round <= 5)) applyOutcome(s, f, rollOutcome(s, f));
    const { scorers } = playerBoards(s.league, 'brasileirao');
    const totalGoals = standings(s.league, 'brasileirao').reduce((n, r) => n + r.gf, 0);
    expect(scorers.reduce((n, r) => n + r.goals, 0)).toBe(totalGoals);
    const r = roundSummary(s.league, 'brasileirao')!;
    expect(r.round).toBe(5);
    expect(r.fixtures).toHaveLength(10);
  });

  it('zonas cobrem rebaixamento e matemática só aparece quando é certa', () => {
    const z = zonesOf('brasileirao', 20);
    expect(zoneAt(z, 17)?.short).toBe('Z4');
    expect(zoneAt(z, 10)?.short).toBe('SUL');
    expect(zoneAt(z, 15)).toBeUndefined();
    const s = createGame(input);
    expect(mathStatus(s.league, 'brasileirao', 'corinthians')).toBeNull();
  });
});
