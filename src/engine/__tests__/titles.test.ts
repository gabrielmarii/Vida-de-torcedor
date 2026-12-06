import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { clubTitles, parseGameTitle, totalTitles } from '../titles';
import { ensurePhone } from '../phone';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

describe('estante de títulos', () => {
  it('Corinthians traz Mundial, Libertadores e Brasileirão reais', () => {
    const g = createGame(input);
    const t = clubTitles(g, 'corinthians');
    const by = Object.fromEntries(t.map((x) => [x.key, x]));
    expect(by.mundial.total).toBe(2);
    expect(by.libertadores.years).toEqual([2012]);
    expect(by.brasileirao.total).toBe(7);
    expect(by.estadual.label).toBe('Paulistão');
    expect(by.copa.latest).toBe(2025);
    expect(t[0].key).toBe('mundial');
  });

  it('títulos do jogo entram sozinhos na estante', () => {
    const g = createGame(input);
    const before = totalTitles(clubTitles(g, 'corinthians'));
    g.league.titles.corinthians = ['Paulistão 2027', 'Libertadores 2027', 'Mundial de Clubes 2027', 'Série B 2028'];
    const t = clubTitles(g, 'corinthians');
    expect(totalTitles(t)).toBe(before + 4);
    const lib = t.find((x) => x.key === 'libertadores')!;
    expect(lib.total).toBe(2);
    expect(lib.game).toEqual([2027]);
    expect(lib.latest).toBe(2027);
    expect(t.find((x) => x.key === 'serieb')?.total).toBe(1);
  });

  it('lê nomes de títulos do motor', () => {
    expect(parseGameTitle('Copa 2027')).toEqual({ key: 'copa', year: 2027 });
    expect(parseGameTitle('Intercontinental 2027')?.key).toBe('intercontinental');
    expect(parseGameTitle('Coisa 2027')).toBeNull();
  });

  it('save antigo com seguidores comprados é limpo', () => {
    const g = createGame(input);
    const ph = g.phone as unknown as { followers: number; boost?: unknown };
    ph.followers = 1000;
    ph.boost = { fake: { robo: 300, nacional: 100, premium: 0 }, heat: 40 };
    ensurePhone(g);
    expect(g.phone.followers).toBe(600);
    expect(g.phone.boost).toBeUndefined();
  });
});
