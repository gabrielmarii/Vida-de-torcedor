import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { liveFixture, liveView, nextMyKickoff, FULL_TIME } from '../live';
import { MIN, mk } from '../time';
import { actualOf, answerArcade, arcadeDue, arcadePrompts, ensureLiveBoost, guessOf, guessOpen, makeGuess, scoreGuess } from '../liveBoost';
import { crowdMood, goalsOf, momentum, replayPath, statsPlus } from '../liveExtra';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('jogo ao vivo mais rico', () => {
  it('pontua o palpite e pontua a rodada no apito final', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    const k = nextMyKickoff(s)!;
    advance(s, (k - s.now) / MIN - 30, false);
    const f0 = s.league.fixtures.find((x) => x.kickoff === k && (x.home === 'palmeiras' || x.away === 'palmeiras'))!;
    expect(guessOpen(s, f0)).toBe(true);
    expect(makeGuess(s, f0.id, { home: 1, away: 0, first: 'home', goals: 'menos', red: false }).ok).toBe(true);
    advance(s, 31, false);
    expect(guessOpen(s, f0)).toBe(false);
    expect(makeGuess(s, f0.id, { home: 2, away: 2, first: 'home', goals: 'mais', red: true }).ok).toBe(false);
    advance(s, FULL_TIME, false);
    const g = guessOf(s, f0.id)!;
    expect(g.done).toBe(true);
    const a = actualOf(s.league.fixtures.find((x) => x.id === f0.id)!);
    expect(g.pts).toBe(scoreGuess(g.pick, a).pts);
    expect(s.liveBoost!.rank.games).toBe(1);
  });

  it('pontuação: placar exato soma tudo', () => {
    const r = scoreGuess({ home: 2, away: 1, first: 'home', goals: 'mais', red: false }, { home: 2, away: 1, first: 'home', goals: 'mais', red: false });
    expect(r.pts).toBe(10 + 25 + 8 + 6 + 2);
  });

  it('leituras ao vivo e minigames são determinísticos e não mudam o resultado', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    const k = nextMyKickoff(s)!;
    advance(s, (k - s.now) / MIN, false);
    advance(s, 100, false);
    const f = liveFixture(s)!;
    const v = liveView(f, s.now)!;
    expect(statsPlus(f, v).passes[0] + statsPlus(f, v).passes[1]).toBeGreaterThan(100);
    expect(momentum(v).length).toBeGreaterThan(10);
    expect(crowdMood(f, v, 0).line.length).toBeGreaterThan(5);
    const p1 = arcadePrompts(f, 'palmeiras');
    expect(arcadePrompts(f, 'palmeiras')).toEqual(p1);
    for (const gl of goalsOf(v)) expect(replayPath(f.id, gl.at, gl.side!, gl.player!, ['A', 'B', 'C'], gl.kind === 'penalti').at(-1)!.x).toBe(gl.side === 'home' ? 104.4 : 0.6);
    const o = f.live!.outcome;
    if (p1[0]) {
      expect(arcadeDue(s, f, p1[0].at)?.key).toBe(p1[0].key);
      ensureLiveBoost(s);
      expect(answerArcade(s, f, p1[0].key, p1[0].correct).ok).toBe(true);
      expect(answerArcade(s, f, p1[0].key, 0).ok).toBe(false);
      expect(arcadeDue(s, f, p1[0].at)).toBeNull();
    }
    expect(f.live!.outcome).toBe(o);
  });
});
