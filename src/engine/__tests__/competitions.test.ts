import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, ensureCompetitions, progressCompetitions, rollOutcome, standings, tieWinner } from '../league';
import { mk } from '../time';
import { ESTADUAIS } from '../../data/competitions';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'ponte-preta', financial: 'medio', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function playAll(s: ReturnType<typeof createGame>) {
  for (let guard = 0; guard < 50; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('competições: Série B, estaduais, rebaixamento e acesso', () => {
  it('temporada tem Série A, Série B e estaduais sem choque de datas para o mesmo time', () => {
    const s = createGame(input);
    const L = s.league;
    expect(L.fixtures.filter((f) => f.comp === 'brasileirao')).toHaveLength(380);
    expect(L.fixtures.filter((f) => f.comp === 'serie-b')).toHaveLength(380);
    expect(L.fixtures.some((f) => f.comp === 'estadual' && f.group === 'SP' && f.home === 'ponte-preta')).toBe(true);
    const byClub: Record<string, number[]> = {};
    for (const f of L.fixtures) for (const c of [f.home, f.away]) (byClub[c] ??= []).push(f.kickoff);
    for (const ks of Object.values(byClub)) {
      ks.sort((a, b) => a - b);
      for (let i = 1; i < ks.length; i++) expect(ks[i] - ks[i - 1]).toBeGreaterThanOrEqual(40 * 3600_000);
    }
  });

  it('fecha a temporada: 4 caem, 4 sobem (2 diretos + playoff) e estaduais têm campeão', () => {
    const s = createGame(input);
    playAll(s);
    const L = s.league;
    expect(L.fixtures.filter((f) => f.comp === 'serie-b' && f.leg)).toHaveLength(4);
    for (const f of L.fixtures.filter((x) => x.leg === 2)) expect(tieWinner(L, f)).toBeTruthy();
    for (const e of ESTADUAIS) expect(L.fixtures.some((f) => f.group === e.uf && f.stage === 'Final' && f.played)).toBe(true);
    const a = standings(L).map((r) => r.clubId);
    const b = standings(L, 'serie-b').map((r) => r.clubId);
    const res = closeSeason(s, 0);
    expect(res.relegated).toEqual(a.slice(-4));
    expect(res.promoted.slice(0, 2)).toEqual(b.slice(0, 2));
    expect(res.promoted).toHaveLength(4);
    expect(L.divisions!.a).toHaveLength(20);
    expect(L.divisions!.b).toHaveLength(20);
    expect(new Set([...L.divisions!.a, ...L.divisions!.b]).size).toBe(40);
    for (const c of res.relegated) expect(L.divisions!.b).toContain(c);
    for (const c of res.promoted) expect(L.divisions!.a).toContain(c);
    expect(L.history[0].estaduais!.SP).toBeTruthy();
    expect(L.fixtures.filter((f) => f.comp === 'serie-b')).toHaveLength(380);
    expect(standings(L).map((r) => r.clubId).sort()).toEqual([...L.divisions!.a].sort());
  });

  it('save antigo ganha Série B e estaduais, com jogos passados já disputados', () => {
    const s = createGame(input);
    const L = s.league;
    delete L.divisions;
    L.fixtures = L.fixtures.filter((f) => f.comp === 'brasileirao' || f.comp === 'copa');
    s.now = mk(2027, 5, 1);
    ensureCompetitions(s);
    expect(L.divisions!.b).toHaveLength(20);
    const past = L.fixtures.filter((f) => (f.comp === 'serie-b' || f.comp === 'estadual') && f.kickoff < s.now - 3 * 3600_000);
    expect(past.length).toBeGreaterThan(50);
    expect(past.every((f) => f.played)).toBe(true);
    expect(L.fixtures.some((f) => f.comp === 'estadual' && f.stage === 'Final' && f.played)).toBe(true);
  });
});
