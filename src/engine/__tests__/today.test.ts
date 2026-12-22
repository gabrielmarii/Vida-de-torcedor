import { describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { mk } from '../time';
import { buildToday } from '../today';
import { buildCard } from '../statsCard';

const mkG = () => createGame({ firstName: 'D', lastName: 'T', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: null, personality: 'equilibrado', education: 'medio' } as never);

describe('Início: Hoje', () => {
  it('nunca passa de 5 itens e ordena por urgência', () => {
    const g = mkG();
    g.finance.bills.push({ id: 'b1', kind: 'outros', name: 'x', amount: 100, due: g.now - 1, paid: false, overdueDays: 3, fine: 5 });
    g.needs.health = 10; g.needs.satiety = 5;
    const t = buildToday(g);
    expect(t.length).toBeLessThanOrEqual(5);
    expect(t[0].id).toBe('atraso');
    expect(t.map((x) => x.rank)).toEqual([...t.map((x) => x.rank)].sort((a, b) => a - b));
  });
  it('sem pendências não mostra contas nem convites', () => {
    const t = buildToday(mkG());
    expect(t.some((x) => x.id === 'atraso' || x.id === 'convite')).toBe(false);
  });
});

describe('cartões compartilháveis', () => {
  it('ano e lenda montam 8 blocos', () => {
    const g = mkG();
    expect(buildCard(g, 'ano').tiles).toHaveLength(8);
    expect(buildCard(g, 'lenda').tiles).toHaveLength(8);
    expect(buildCard(g, 'lenda').title).toBe('Lenda do Torcedor');
  });
});
