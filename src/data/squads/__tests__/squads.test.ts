import { describe, expect, it } from 'vitest';
import { ALL_CLUBS } from '../../clubs';
import { realNames, realSquadClubs } from '..';
import { generateSquad } from '../../../engine/league';

describe('elencos reais', () => {
  it('todo id cadastrado existe nos clubes', () => {
    const ids = new Set(ALL_CLUBS.map((c) => c.id));
    for (const id of realSquadClubs()) expect(ids.has(id), id).toBe(true);
  });
  it('generateSquad usa os nomes reais e completa o resto', () => {
    const sq = generateSquad('corinthians', 80, 1);
    expect(sq).toHaveLength(23);
    expect(sq.find((p) => p.pos === 'GOL')!.name).toBe('Hugo Souza');
    expect(new Set(sq.map((p) => p.name)).size).toBeGreaterThan(18);
    expect(Object.keys(realNames('time-que-nao-existe'))).toHaveLength(0);
  });
});
