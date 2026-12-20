import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { planAllRoutes } from '../allRoutes';
import { DAY, mk, startOfDay } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('planAllRoutes', () => {
  it('lista roteiros de vários meios, com ida e volta, e etiquetas', () => {
    const s = createGame(input);
    s.rng = 7;
    const go = startOfDay(s.now) + 3 * DAY;
    const r = planAllRoutes(s, 'itapetininga', 'rio', go, go + 2 * DAY, null, 2);
    expect(r.length).toBeGreaterThan(2);
    expect(new Set(r.map((x) => x.mode)).size).toBeGreaterThan(1);
    expect(r.every((x) => x.back && x.back.depart > x.go.arrive)).toBe(true);
    expect(r.some((x) => x.tags.includes('💰 Mais barato'))).toBe(true);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
  });
  it('só ida e mesma cidade', () => {
    const s = createGame(input);
    const go = startOfDay(s.now) + 3 * DAY;
    expect(planAllRoutes(s, 'itapetininga', 'itapetininga', go, null, null, 1)).toEqual([]);
    expect(planAllRoutes(s, 'itapetininga', 'sao-paulo', go, null, null, 1).every((x) => !x.back)).toBe(true);
  });
  it('com emprego, volta ideal chega 9h antes do trabalho e vem etiquetada', () => {
    const s = createGame({ ...input, jobId: 'repositor' });
    s.rng = 3;
    const go = startOfDay(s.now) + 3 * DAY;
    const r = planAllRoutes(s, 'itapetininga', 'sao-paulo', go, go + DAY, null, 1);
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) if (x.fit?.level === 'ideal') expect((x.fit.marginMin ?? 9999)).toBeGreaterThanOrEqual(540);
  });
});
