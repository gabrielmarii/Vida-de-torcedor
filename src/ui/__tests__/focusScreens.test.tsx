import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame, type NewGameInput } from '../../engine/newGame';
import { advance } from '../../engine/sim';
import { focusCatalog, focusDef } from '../../engine/focusCatalog';
import { nextEdition } from '../../engine/focus';
import { serializeGame } from '../../store/saves';
import { clubTitles } from '../../engine/titles';
import { DAY, mk } from '../../engine/time';
import type { GameState } from '../../engine/types';
import { FocusHistory, FocusHub } from '../screens/FocusHub';
import { ChampClubs, ChampPicker } from '../components/ChampPicker';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};
const store = vi.hoisted(() => ({ state: { game: null as unknown, run: () => undefined, startAuto: () => undefined } }));
vi.mock('../../store/gameStore', () => ({ useGame: (sel: (s: typeof store.state) => unknown) => sel(store.state) }));

const start = (key: string, i = 0): GameState => {
  const d = focusDef(key);
  return createGame({ ...input, clubId: d.clubs(d.editions[0])[i], focus: { key, season: d.editions[0] } });
};
/** Vive dia a dia (rotina completa do jogo) até o campeonato acabar. */
function live(s: GameState, max = 420) {
  for (let i = 0; i < max && !s.focus!.closedAt; i++) { advance(s, 1440, false); s.pendingEvents = []; }
}

describe('telas do save de um campeonato só', () => {
  it('"Meu campeonato" abre em todos os campeonatos', () => {
    for (const d of focusCatalog()) {
      store.state.game = start(d.key);
      expect(renderToString(<FocusHub />).length, d.key).toBeGreaterThan(500);
    }
  });
  it('escolha do campeonato e do time', () => {
    const html = renderToString(<ChampPicker value={{ key: 'selecoes:copa-mundo', season: 2030 }} onChange={() => undefined} />);
    expect(html).toContain('Copa do Mundo');
    expect(html).toContain('2034');
    expect(renderToString(<ChampClubs choice={{ key: 'premier', season: 2026 }} value="arsenal" onChange={() => undefined} />)).toContain('Arsenal');
  });
});

describe('vida de torcedor num campeonato só', () => {
  it.each([['recopa', 0], ['super-eng', 0], ['selecoes:copa-america', 0], ['estadual:SP', 3], ['copa-fem', 2]] as const)('%s: dia a dia até o campeão e a edição seguinte', (key, i) => {
    const s = start(key, i);
    live(s);
    const F = s.focus!;
    expect(F.closedAt).toBeTruthy();
    const h = F.history[0];
    expect(clubTitles(s, h.champion).reduce((a, t) => a + t.total, 0), 'título na estante').toBeGreaterThan(0);
    store.state.game = s;
    expect(renderToString(<FocusHub />)).toContain('Montar a próxima edição');
    expect(renderToString(<FocusHistory />)).toContain('no estádio');
    expect(nextEdition(s).ok).toBe(true);
    expect(nextEdition(s).ok, 'não pula edição em disputa').toBe(false);
    expect(s.league.fixtures.every((f) => !f.played && f.kickoff > s.now)).toBe(true);
    // seu elenco vai no save, mesmo estrangeiro ou seleção
    const back = JSON.parse(serializeGame(s)) as GameState;
    expect(back.league.squads[s.character.clubId]).toEqual(s.league.squads[s.character.clubId]);
    expect(back.focus).toEqual(F);
  });
  it('a edição seguinte sai sozinha dez dias depois do título', () => {
    const s = start('supercopa');
    live(s);
    const t = s.focus!.closedAt!;
    while (s.now < t + 12 * DAY) { advance(s, 1440, false); s.pendingEvents = []; }
    expect(s.focus!.season).toBe(2028);
  });
});
