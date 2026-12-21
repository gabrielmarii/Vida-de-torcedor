import { describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { mk, startOfDay } from '../time';
import { advance } from '../sim';
import { useGame } from '../../store/gameStore';

const mkG = () => createGame({ firstName: 'D', lastName: 'T', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: null, personality: 'equilibrado', education: 'medio' } as never);

describe('virada do dia no relógio', () => {
  it('tick que cruza a meia-noite dá o mesmo estado que avançar direto', () => {
    const base = mkG();
    advance(base, (startOfDay(base.now) + 86_400_000 + 23 * 3_600_000 + 50 * 60_000 - base.now) / 60_000, false); // 23h50 do segundo dia
    base.pendingEvents = [];
    const ref = structuredClone(base);
    useGame.getState().setGame(structuredClone(base));
    useGame.setState({ speed: 3 }); // 24 min por tick: cruza a meia-noite
    useGame.getState().tick();
    advance(ref, 24);
    const g = useGame.getState().game!;
    expect(startOfDay(g.now)).toBe(startOfDay(base.now) + 86_400_000);
    expect(g.now).toBe(ref.now);
    expect(JSON.stringify(g)).toBe(JSON.stringify(ref));
    useGame.setState({ speed: 0 });
  });
});
