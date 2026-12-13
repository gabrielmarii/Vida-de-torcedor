// Fundo de cada jogo conforme o campeonato (cores inspiradas nas identidades de cada
// competição; só estilo simulado). As paletas ficam em ui/compBackdrop.css.
import type { Fixture, GameState } from '../engine/types';
import { nextFixtureOf } from '../engine/league';

export type BackdropId = 'estaduais' | 'paulistao' | 'brasileirao' | 'copa' | 'supercopa' | 'recopa' | 'libertadores' | 'sulamericana' | 'intercontinental' | 'mundial';

export function backdropIdFor(f: Pick<Fixture, 'comp' | 'group'>): BackdropId {
  switch (f.comp) {
    case 'estadual': return f.group === 'SP' ? 'paulistao' : 'estaduais';
    case 'brasileirao': case 'serie-b': return 'brasileirao';
    default: return f.comp as BackdropId;
  }
}

/** Props prontas para espalhar num container: classe + atributo que ativam o fundo. */
export function backdropProps(f: Pick<Fixture, 'comp' | 'group'>) {
  return { 'data-cb': backdropIdFor(f) } as const;
}

/** Fundo do menu: campeonato do próximo jogo do clube (ou o último, se acabou a temporada). */
export function menuFixture(g: GameState): Fixture | undefined {
  const my = g.character.clubId;
  return nextFixtureOf(g.league, my, g.now) ?? [...g.league.fixtures].reverse().find((x) => x.home === my || x.away === my);
}
export function menuBackdropId(g: GameState): BackdropId | undefined {
  const f = menuFixture(g);
  return f ? backdropIdFor(f) : undefined;
}
