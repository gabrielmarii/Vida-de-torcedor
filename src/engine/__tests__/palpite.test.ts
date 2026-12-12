import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { ensurePalpites, palpiteFixture, palpiteOf, palpiteOnFullTime, placePalpite, scoreGuess } from '../palpite';
import { mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

describe('palpite', () => {
  it('pontua certo', () => {
    expect(scoreGuess({ hg: 2, ag: 1 }, { hg: 2, ag: 1 })).toEqual({ pts: 5, kind: 'exato' });
    expect(scoreGuess({ hg: 3, ag: 2 }, { hg: 2, ag: 1 })).toEqual({ pts: 3, kind: 'resultado' });
    expect(scoreGuess({ hg: 1, ag: 0 }, { hg: 3, ag: 0 }).pts).toBe(2);
    expect(scoreGuess({ hg: 1, ag: 1 }, { hg: 0, ag: 0 }).pts).toBe(3);
    expect(scoreGuess({ hg: 0, ag: 1 }, { hg: 2, ag: 0 }).kind).toBe('errou');
  });
  it('aposta, estorna ao trocar e paga ao fim', () => {
    const s = createGame(input);
    const f = s.league.fixtures.filter((x) => !x.played && (x.home === 'corinthians' || x.away === 'corinthians')).sort((a, b) => a.kickoff - b.kickoff)[0];
    s.now = f.kickoff - 3600_000;
    expect(palpiteFixture(s)?.id).toBe(f.id);
    const b0 = s.finance.balance;
    expect(placePalpite(s, f.id, 2, 1, 50).ok).toBe(true);
    expect(s.finance.balance).toBe(b0 - 50);
    expect(placePalpite(s, f.id, 1, 1, 0).ok).toBe(true);
    expect(s.finance.balance).toBe(b0);
    expect(placePalpite(s, f.id, 2, 1, 50).ok).toBe(true);
    f.hg = 2; f.ag = 1; f.played = true;
    palpiteOnFullTime(s, f);
    expect(palpiteOf(s, f.id)!.done!.kind).toBe('exato');
    expect(s.finance.balance).toBe(b0 - 50 + 300);
    expect(ensurePalpites(s).exact).toBe(1);
    expect(placePalpite(s, f.id, 0, 0, 0).ok).toBe(false);
  });
});
