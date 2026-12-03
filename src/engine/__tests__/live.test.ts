import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { liveFixture, liveView, matchClock, nextMyKickoff, FULL_TIME } from '../live';
import { describeNow } from '../narration';
import { sleep } from '../actions';
import { mk, MIN } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('jogo ao vivo', () => {
  it('revela os lances minuto a minuto e bate com o resultado final', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    const k = nextMyKickoff(s)!;
    advance(s, (k - s.now) / MIN, false);
    const f = liveFixture(s)!;
    expect(f).toBeTruthy();
    expect(f.played).toBe(false);
    const o = f.live!.outcome;
    expect(liveView(f, s.now)!.score).toEqual([0, 0]);
    // meio do segundo tempo
    advance(s, 80, false);
    const mid = liveView(f, s.now)!;
    expect(mid.clock.phase).toBe('2T');
    expect(mid.feed.length).toBeGreaterThan(3);
    const end = liveView(f, f.kickoff + 112 * MIN)!;
    expect(end.score).toEqual([o.hg, o.ag]);
    expect(end.clock.phase).toBe('FIM');
    advance(s, FULL_TIME, false);
    const done = s.league.fixtures.find((x) => x.id === f.id)!;
    expect(done.played).toBe(true);
    expect([done.hg, done.ag]).toEqual([o.hg, o.ag]);
    expect(done.live).toBeUndefined();
    expect(liveFixture(s)).toBeNull();
  });

  it('relógio do jogo: 1º tempo, intervalo, 2º tempo', () => {
    expect(matchClock(0, 10 * MIN).label).toBe("10'");
    expect(matchClock(0, 46 * MIN).label).toBe("45+1'");
    expect(matchClock(0, 50 * MIN).phase).toBe('INT');
    expect(matchClock(0, 70 * MIN).label).toBe("53'");
    expect(matchClock(0, 110 * MIN).label).toBe("90+3'");
  });

  it('ações com duração não pulam o relógio na hora e aparecem na janelinha', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    const t0 = s.now;
    expect(sleep(s, 2).ok).toBe(true);
    expect(s.now).toBe(t0);
    expect(s.activity?.timed).toBe(true);
    const now = describeNow(s);
    expect(now.title).toBe('Dormindo');
    expect(now.end).toBe(t0 + 120 * MIN);
  });
});
