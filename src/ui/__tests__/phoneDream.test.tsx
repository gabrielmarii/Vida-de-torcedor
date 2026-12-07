import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame, type NewGameInput } from '../../engine/newGame';
import { mk } from '../../engine/time';
import { PhoneScreen } from '../screens/PhoneScreen';
import { DreamStadiums } from '../screens/DreamStadiums';
import { PassportScreen } from '../screens/Voyage';
import { toggleWish, dreamSync } from '../../engine/dream';
import { voyageOnStadium } from '../../engine/voyage';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const store = vi.hoisted(() => ({ state: { game: null as unknown, run: () => undefined, act: () => undefined } }));
vi.mock('../../store/gameStore', () => ({ useGame: (sel: (s: typeof store.state) => unknown) => sel(store.state) }));
const set = (game: unknown) => { store.state.game = game; };
const noop = () => undefined;

describe('Telas novas não derrubam', () => {
  it('Meu telefone (home) e Estádio dos sonhos', () => {
    const s = createGame(input);
    toggleWish(s, 'maracana');
    set(s);
    const home = renderToString(<PhoneScreen />);
    expect(home).toContain('Estádios');
    expect(home).toContain('Buscar app');
    expect(home).toContain('Galeria');
    const dream = renderToString(<DreamStadiums onTours={noop} onPlan={noop} onDayTrip={noop} onDocs={noop} onGame={noop} />);
    expect(dream).toContain('Maracanã');
    expect(dream).toContain('Próximo sonho');
    expect(dream).toContain('Arenas da Copa de 2014');
  });
  it('Passaporte com selos, inclusive com selo carimbado', () => {
    const s = createGame(input);
    voyageOnStadium(s, { home: 'corinthians', hg: 1, ag: 0 }, 'V');
    dreamSync(s);
    set(s);
    const html = renderToString(<PassportScreen />);
    expect(html).toContain('Selos dos estádios dos sonhos');
    expect(html).toContain('Neo Química Arena');
  });
});
