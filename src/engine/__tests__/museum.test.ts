import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { buildMuseum } from '../museum';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

describe('meu museu', () => {
  it('jogo novo gera 8 salas sem quebrar', () => {
    const r = buildMuseum(createGame(input));
    expect(r.rooms.map((x) => x.id)).toEqual(['trofeus', 'jogos', 'marcos', 'viagens', 'ingressos', 'colecao', 'memorias', 'medalhas']);
    expect(r.rooms.find((x) => x.id === 'trofeus')!.exhibits).toEqual([]);
  });

  it('final vista e título entram nas salas', () => {
    const g = createGame(input);
    const f = g.league.fixtures.find((x) => x.home === 'corinthians' || x.away === 'corinthians')!;
    f.played = true; f.stage = 'Final'; f.hg = f.home === 'corinthians' ? 2 : 0; f.ag = f.home === 'corinthians' ? 0 : 2;
    f.events = [{ minute: 12, type: 'gol', side: f.home === 'corinthians' ? 'home' : 'away', player: 'Fulano' }];
    g.matchLog.push({ fixtureId: f.id, how: 'estadio', t: f.kickoff, result: 'V' });
    g.league.titles['corinthians'] = [...(g.league.titles['corinthians'] ?? []), 'Libertadores 2027'];
    const r = buildMuseum(g);
    const jogos = r.rooms.find((x) => x.id === 'jogos')!.exhibits;
    expect(jogos).toHaveLength(1);
    expect(jogos[0].sub).toContain('Final');
    expect(jogos[0].replay).toHaveLength(1);
    // final perdida não entra
    const g2 = g.league.fixtures.find((x) => x.id !== f.id && (x.home === 'corinthians' || x.away === 'corinthians'))!;
    g2.played = true; g2.stage = 'Final'; g2.hg = g2.home === 'corinthians' ? 0 : 3; g2.ag = g2.home === 'corinthians' ? 3 : 0;
    g.matchLog.push({ fixtureId: g2.id, how: 'tv', t: g2.kickoff, result: 'D' });
    expect(buildMuseum(g).rooms.find((x) => x.id === 'jogos')!.exhibits).toHaveLength(1);
    expect(r.rooms.find((x) => x.id === 'trofeus')!.exhibits[0].trophy).toBe('libertadores');
    expect(r.rooms.find((x) => x.id === 'marcos')!.exhibits.length).toBeGreaterThan(0);
  });
});
