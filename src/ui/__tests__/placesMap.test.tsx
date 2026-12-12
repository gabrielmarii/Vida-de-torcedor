import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame, type NewGameInput } from '../../engine/newGame';
import { mk } from '../../engine/time';
import { PlacesMapScreen } from '../screens/PlacesMap';
import { ensureVoyage, voyageOnStadium } from '../../engine/voyage';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const store = vi.hoisted(() => ({ state: { game: null as unknown, run: () => undefined } }));
vi.mock('../../store/gameStore', () => ({ useGame: (sel: (s: typeof store.state) => unknown) => sel(store.state) }));

describe('Meu mapa não derruba a tela', () => {
  it('save novo', () => {
    store.state.game = createGame(input);
    const html = renderToString(<PlacesMapScreen />);
    expect(html).toContain('Meu mapa');
    expect(html).toContain('Itapetininga');
  });
  it('com estádios, cidades e ids desconhecidos', () => {
    const s = createGame(input);
    voyageOnStadium(s, { home: 'palmeiras', venue: 'maracana', hg: 1, ag: 0 }, 'V');
    ensureVoyage(s).cities['nao-existe'] = { first: 0, last: 0, visits: 1, nights: 0 };
    ensureVoyage(s).cities['lisboa'] = { first: 1, last: 2, visits: 1, nights: 3 };
    store.state.game = s;
    const html = renderToString(<PlacesMapScreen />);
    expect(html).toContain('Lisboa');
    expect(html).toContain('Estádios');
  });
});
