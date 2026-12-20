import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame, type NewGameInput } from '../../engine/newGame';
import { mk } from '../../engine/time';
import { EURO_IDS } from '../../data/euro';
import { ChampionsScreen, type Tab } from '../screens/ChampionsScreen';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};
const store = vi.hoisted(() => ({ state: { game: null as unknown, run: () => undefined } }));
vi.mock('../../store/gameStore', () => ({ useGame: (sel: (s: typeof store.state) => unknown) => sel(store.state) }));

describe('Tela Europa não quebra em nenhuma competição', () => {
  it('renderiza todas as abas de todas as competições', () => {
    store.state.game = createGame(input);
    for (const c of EURO_IDS) {
      for (const t of ['jogos', 'tabela', 'mata', 'campeoes'] as Tab[]) {
        const html = renderToString(<ChampionsScreen initial={c} initialTab={t} />);
        expect(html.length, `${c}/${t}`).toBeGreaterThan(200);
      }
    }
  });
});
