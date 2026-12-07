import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame, type NewGameInput } from '../../engine/newGame';
import { mk } from '../../engine/time';
import { PassportScreen } from '../screens/Voyage';
import { ensureVoyage, voyageOnStadium } from '../../engine/voyage';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
// store falso: o SSR do zustand sempre lê o estado inicial
const store = vi.hoisted(() => ({ state: { game: null as unknown, run: () => undefined } }));
vi.mock('../../store/gameStore', () => ({ useGame: (sel: (s: typeof store.state) => unknown) => sel(store.state) }));
const useGame = { setState: (p: { game: unknown }) => { store.state.game = p.game; } };
const render = () => renderToString(<PassportScreen />);

describe('Passaporte não derruba a tela', () => {
  it('save novo', () => {
    useGame.setState({ game: createGame(input) });
    expect(render()).toContain('Passaporte');
  });

  it('final em campo neutro (Maracanã) no ranking de estádios', () => {
    const s = createGame(input);
    voyageOnStadium(s, { home: 'palmeiras', venue: 'maracana', hg: 1, ag: 0 }, 'V');
    voyageOnStadium(s, { home: 'palmeiras', venue: 'metlife', hg: 1, ag: 1 }, 'E');
    useGame.setState({ game: s });
    const html = render();
    expect(html).toContain('Maracanã');
    expect(html).toContain('MetLife');
  });

  it('save antigo com dados faltando ou ids desconhecidos', () => {
    const s = createGame(input);
    const v = ensureVoyage(s);
    v.cities['cidade-que-nao-existe'] = { first: 0, last: 0, visits: 1, nights: 0 };
    v.stadiums['Estádio Fantasma'] = { stadium: 'Estádio Fantasma', clubId: 'time-fantasma', cityId: 'nada', visits: 1, w: 0, d: 0, l: 0, gf: 0, ga: 0, first: 0, last: 0 };
    delete (s.fan as { countries?: string[] }).countries;
    (s as { docs?: unknown }).docs = undefined;
    useGame.setState({ game: s });
    expect(render()).toContain('Estádio Fantasma');
  });
});

describe('ErrorBoundary', () => {
  it('mostra aviso em vez de derrubar a tela', async () => {
    const { ErrorBoundary } = await import('../components/ErrorBoundary');
    const Bomb = () => { throw new Error('boom'); };
    const err = ErrorBoundary.getDerivedStateFromError(new Error('boom'));
    expect(err.error.message).toBe('boom');
    const b = new ErrorBoundary({ children: <Bomb /> });
    b.state = err;
    expect(renderToString(b.render() as never)).toContain('Esta tela travou');
  });
});
