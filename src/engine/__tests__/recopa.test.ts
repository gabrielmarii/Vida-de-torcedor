import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, progressCompetitions, rollOutcome, tieWinner } from '../league';
import { parseGameTitle } from '../titles';
import { mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function playAll(s: ReturnType<typeof createGame>) {
  for (let guard = 0; guard < 80; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('Recopa Sul-Americana', () => {
  it('1ª temporada não tem Recopa; a seguinte tem ida e volta entre os campeões continentais', () => {
    const s = createGame(input);
    expect(s.league.fixtures.some((f) => f.comp === 'recopa')).toBe(false);
    playAll(s);
    const { libertadores, sulamericana } = closeSeason(s, 0);
    const L = s.league;
    const legs = L.fixtures.filter((f) => f.comp === 'recopa').sort((a, b) => a.leg! - b.leg!);
    expect(libertadores && sulamericana).toBeTruthy();
    expect(legs).toHaveLength(2);
    expect(legs[0].home).toBe(sulamericana);
    expect(legs[1].home).toBe(libertadores);
    expect(legs[1].kickoff).toBeGreaterThan(legs[0].kickoff);
    // fim da temporada seguinte: título na Estante
    playAll(s);
    const winner = tieWinner(L, legs[1])!;
    closeSeason(s, 0);
    expect(L.titles[winner]).toContain('Recopa Sul-Americana 2028');
    expect(parseGameTitle('Recopa Sul-Americana 2028')).toEqual({ key: 'recopa', year: 2028 });
  });
});
