import { describe, expect, it } from 'vitest';
import { produce, setAutoFreeze } from 'immer';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { serializeGame, serializeGameFull } from '../../store/saves';

const input = { firstName: 'T', lastName: 'S', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: null, personality: 'equilibrado', education: 'medio' } as unknown as NewGameInput;

describe('save incremental', () => {
  it('dá exatamente o mesmo texto que a serialização completa, a cada passo', () => {
    setAutoFreeze(true);
    let s = createGame(input);
    expect(serializeGame(s)).toBe(serializeGameFull(s));
    for (let i = 0; i < 40; i++) {
      s = produce(s, (d) => { advance(d, i % 3 === 0 ? 1440 : 90, false); d.pendingEvents = []; });
      expect(serializeGame(s)).toBe(serializeGameFull(s));
    }
  }, 120_000);

  it('é bem mais rápido quando quase nada mudou', () => {
    let s = createGame(input);
    serializeGame(s);
    s = produce(s, (d) => { advance(d, 15, false); });
    const t0 = performance.now(); serializeGame(s); const inc = performance.now() - t0;
    const t1 = performance.now(); serializeGameFull(s); const full = performance.now() - t1;
    expect(inc).toBeLessThan(full);
  });
});
