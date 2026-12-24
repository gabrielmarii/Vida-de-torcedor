import { describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { mk } from '../time';
import { buildToday, nextStep } from '../today';
import { nextFixtureOf } from '../league';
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

describe('Início: Próximo passo', () => {
  const calm = () => {
    const g = mkG();
    Object.assign(g.needs, { health: 90, satiety: 90, energy: 90, sleep: 90 });
    g.finance.bills = [];
    g.finance.balance = 50_000;
    return g;
  };
  it('conta atrasada vem antes de fome e cansaço', () => {
    const g = calm();
    g.needs.satiety = 5; g.needs.energy = 5;
    expect(nextStep(g).id).toBe('fome');
    g.finance.bills.push({ id: 'b1', kind: 'outros', name: 'x', amount: 100, due: g.now - 1, paid: false, overdueDays: 3, fine: 5 });
    expect(nextStep(g)).toMatchObject({ id: 'atraso', to: ['financas', 'contas'] });
  });
  it('sem emprego só preocupa quem tem pouco dinheiro', () => {
    const g = calm();
    g.job = null;
    const f = nextFixtureOf(g.league, 'corinthians', g.now)!;
    g.now = f.kickoff - 10 * 24 * 3600_000; // longe de qualquer jogo
    expect(nextStep(g).id).not.toBe('emprego');
    g.finance.balance = 500;
    expect(nextStep(g)).toMatchObject({ id: 'emprego', to: ['trabalho', 'vagas'] });
  });
  it('jogo perto de casa: ingresso, depois viagem', () => {
    const g = calm();
    const f = g.league.fixtures.filter((x) => x.home === 'corinthians' && !x.played && x.kickoff > g.now).sort((a, b) => a.kickoff - b.kickoff)[0];
    g.league.fixtures = g.league.fixtures.filter((x) => x === f || (x.home !== 'corinthians' && x.away !== 'corinthians'));
    g.now = f.kickoff - 2 * 24 * 3600_000;
    expect(nextStep(g)).toMatchObject({ id: 'ingresso', to: ['time', 'ingressos', { fixture: f.id }] });
    g.tickets.push({ id: 't', fixtureId: f.id, status: 'valido' } as never);
    expect(nextStep(g)).toMatchObject({ id: 'viagem', to: ['viagens', 'planejar', { fixture: f.id }] });
  });
});
