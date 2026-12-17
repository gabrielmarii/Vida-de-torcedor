import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { buildStatsCard } from '../statsCard';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

describe('cartão da temporada', () => {
  it('monta 8 blocos com dados do clube', () => {
    const c = buildStatsCard(createGame(input));
    expect(c.tiles).toHaveLength(8);
    expect(c.club).toBe('Corinthians');
    expect(c.tiles[0].value).toBe('0');
    expect(c.owner).toBe('Teste Lima');
  });
  it('soma jogos vistos e usa números do relatório', () => {
    const g = createGame(input);
    g.fan.gamesAttended = 4; g.fan.gamesTV = 3;
    expect(buildStatsCard(g).tiles[0].value).toBe('7');
  });
});
