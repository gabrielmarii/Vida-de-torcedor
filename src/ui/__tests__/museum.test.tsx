import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame, type NewGameInput } from '../../engine/newGame';
import { mk } from '../../engine/time';
import { Museum } from '../screens/Museum';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};
const store = vi.hoisted(() => ({ state: { game: null as unknown, run: () => undefined } }));
vi.mock('../../store/gameStore', () => ({ useGame: (sel: (s: typeof store.state) => unknown) => sel(store.state) }));

describe('Museu não derruba a tela', () => {
  it('save novo mostra o saguão com as 8 salas', () => {
    store.state.game = createGame(input);
    const html = renderToString(<Museum />);
    expect(html).toContain('Minhas conquistas');
    for (const n of ['Sala dos Troféus', 'Sala dos Jogos Inesquecíveis', 'Sala da Minha Vida', 'Sala das Medalhas']) expect(html).toContain(n);
  });
});
