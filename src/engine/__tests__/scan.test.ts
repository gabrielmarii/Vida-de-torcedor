import { describe, expect, it } from 'vitest';
import { produce, setAutoFreeze } from 'immer';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { liveFixture, nextMyKickoff } from '../live';
import { scanFilter, scanWindow } from '../scan';

const input = { firstName: 'T', lastName: 'S', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: null, personality: 'equilibrado', education: 'medio' } as unknown as NewGameInput;

describe('varredura de jogos sem proxy (desempenho)', () => {
  it('janela e filtro dão o mesmo resultado dentro e fora do rascunho', () => {
    setAutoFreeze(false);
    const s = createGame(input);
    const lo = s.now + 3 * 86_400_000, hi = s.now + 9 * 86_400_000;
    const plain = s.league.fixtures.filter((f) => f.kickoff >= lo && f.kickoff <= hi).map((f) => f.id);
    expect(plain.length).toBeGreaterThan(0);
    produce(s, (d) => {
      const got: string[] = [];
      scanWindow(d.league.fixtures, lo, hi, (f) => { got.push(f.id); });
      expect(got.sort()).toEqual([...plain].sort());
      const f2 = scanFilter(d.league.fixtures, (f) => f.kickoff >= lo && f.kickoff <= hi, (f) => f.kickoff >= lo && f.kickoff <= hi).map((f) => f.id);
      expect(f2.sort()).toEqual([...plain].sort());
    });
  });

  it('avançar com immer dá o mesmo estado que avançar direto, inclusive um jogo ao vivo', () => {
    setAutoFreeze(false);
    const a = createGame(input);
    let guard = 0;
    while (guard++ < 5000) { const k = nextMyKickoff(a); if (k && k - a.now < 40 * 60_000) break; advance(a, 60, false); }
    a.pendingEvents = [];
    const b = structuredClone(a);
    let viaImmer = b, sawLive = false;
    for (let i = 0; i < 180; i++) {
      viaImmer = produce(viaImmer, (d) => { advance(d, 1, false); });
      advance(a, 1, false);
      if (liveFixture(viaImmer)) sawLive = true;
      expect(!!liveFixture(viaImmer)).toBe(!!liveFixture(a));
    }
    expect(sawLive).toBe(true);
    expect(JSON.stringify(viaImmer)).toBe(JSON.stringify(a));
  });
});
