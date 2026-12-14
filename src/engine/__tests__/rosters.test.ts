import { describe, expect, it } from 'vitest';
import { ROSTERS } from '../../data/rosters';
import { ALL_CLUBS } from '../../data/clubs';
import { ensureRealRosters, generateSquad } from '../league';
import { newLeague } from '../league';

describe('elencos reais', () => {
  it('Corinthians usa jogadores reais, completos por posição, camisas únicas', () => {
    const sq = generateSquad('corinthians', 80, 1);
    expect(sq.some((p) => p.name === 'Hugo Souza')).toBe(true);
    for (const pos of ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA']) expect(sq.filter((p) => p.pos === pos).length).toBeGreaterThanOrEqual(3);
    expect(new Set(sq.map((p) => p.number)).size).toBe(sq.length);
    expect(new Set(sq.map((p) => p.id)).size).toBe(sq.length);
  });
  it('todo elenco real gera squad válido', () => {
    for (const id of Object.keys(ROSTERS)) {
      const sq = generateSquad(id, 75, 7);
      expect(sq.length).toBeGreaterThanOrEqual(21);
      expect(sq.every((p) => p.overall >= 45 && p.overall <= 92)).toBe(true);
    }
    expect(Object.keys(ROSTERS).length).toBeGreaterThan(90);
    expect(ALL_CLUBS.length).toBeGreaterThan(0);
  });
  it('migra save antigo mantendo ids e gols', () => {
    const L = newLeague(5, 2027, 'corinthians');
    L.realRosters = false;
    L.squads.corinthians = L.squads.corinthians.map((p) => ({ ...p, name: 'Gerado X', id: `old-${p.id}`, goals: 3 }));
    ensureRealRosters({ league: L, createdAt: 5 } as never);
    expect(L.squads.corinthians.some((p) => p.name === 'Gerado X')).toBe(false);
    expect(L.squads.corinthians.some((p) => p.id.startsWith('old-') && p.goals === 3)).toBe(true);
  });
});
