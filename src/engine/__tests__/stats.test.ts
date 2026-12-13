import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { buildStats, myResult } from '../stats';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

describe('estatísticas gerais', () => {
  it('jogo novo gera relatório sem quebrar', () => {
    const g = createGame(input);
    const r = buildStats(g);
    expect(r.sections.map((x) => x.id)).toEqual(['jogos', 'titulos', 'viagens', 'dinheiro', 'social', 'vida']);
    expect(r.form).toEqual([]);
  });

  it('conta jogos vistos, resultado e gols do meu time', () => {
    const g = createGame(input);
    const f = g.league.fixtures.find((x) => x.home === 'corinthians' || x.away === 'corinthians')!;
    f.played = true; f.hg = f.home === 'corinthians' ? 3 : 0; f.ag = f.home === 'corinthians' ? 1 : 2;
    f.events = [{ minute: 10, type: 'gol', side: f.home === 'corinthians' ? 'home' : 'away', player: 'Fulano' }];
    g.matchLog.push({ fixtureId: f.id, how: 'estadio', t: f.kickoff, result: 'V' });
    g.fan.gamesAttended = 1;
    expect(myResult(g, f)).toBe('V');
    const r = buildStats(g);
    expect(r.form).toEqual(['V']);
    const jogos = r.sections[0].rows;
    expect(jogos.find((x) => x.label.startsWith('Aproveitamento'))?.value).toBe('100%');
    expect(jogos.find((x) => x.label === 'Artilheiro que vi')?.value).toBe('Fulano');
    expect(r.records.some((x) => x.label.includes('Maior vitória'))).toBe(true);
  });

  it('soma gastos por categoria', () => {
    const g = createGame(input);
    g.finance.transactions.push({ id: 't1', t: g.now, amount: -250, category: 'futebol', desc: 'x', method: 'saldo' });
    const r = buildStats(g);
    expect(r.spendByCat[0]).toMatchObject({ cat: 'futebol', total: 250 });
  });
});
