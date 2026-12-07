// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame } from '../newGame';
import { advance } from '../sim';
import { expireStaleTickets } from '../league';
import { mk } from '../time';
import { useGame } from '../../store/gameStore';
import { useNav } from '../../ui/nav';
import { TeamScreen } from '../../ui/screens/TeamScreen';
import type { GameState, Ticket } from '../types';

const input = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
} as Parameters<typeof createGame>[0];

const orphan = (s: GameState): Ticket => ({ id: 'tk-orfao', fixtureId: 'jogo-que-sumiu', sector: 'arquibancada', qty: 1, companions: [], price: 80, boughtAt: s.now, urbanMode: 'uber', status: 'valido' } as Ticket);

describe('ingressos de jogos que não existem mais', () => {
  it('viram perdidos na rotina diária e no carregamento', () => {
    const s = createGame(input);
    s.tickets.push(orphan(s));
    expect(expireStaleTickets(s)).toBe(1);
    expect(s.tickets[0].status).toBe('perdido');
    expect(s.tickets[0].lostReason).toBeTruthy();
    const s2 = createGame(input);
    s2.tickets.push(orphan(s2));
    s2.pendingEvents = [];
    advance(s2, 24 * 60, false);
    expect(s2.tickets.find((t) => t.id === 'tk-orfao')?.status).toBe('perdido');
  });

  it('jogo já disputado com ingresso ainda válido também expira', () => {
    const s = createGame(input);
    const f = s.league.fixtures[0];
    f.played = true; f.hg = 1; f.ag = 0;
    s.now = f.kickoff + 12 * 3600_000;
    s.tickets.push({ ...orphan(s), fixtureId: f.id });
    expect(expireStaleTickets(s)).toBe(1);
  });

  it('aba Meu Time › Ingressos não trava com ingresso órfão', () => {
    const s = createGame(input);
    s.tickets.push(orphan(s));
    (globalThis as { window?: unknown }).window = { scrollTo() {}, localStorage: { getItem: () => null, setItem() {} } };
    useGame.setState({ game: s });
    Object.assign(useGame.getInitialState(), { game: s });
    useNav.setState({ tab: 'time', sub: 'ingressos', params: {} });
    Object.assign(useNav.getInitialState(), { tab: 'time', sub: 'ingressos', params: {} });
    expect(() => renderToString(<TeamScreen />)).not.toThrow();
  });
});
