// Fundo de cada jogo conforme o campeonato (cores inspiradas nas identidades de cada
// competição; só estilo simulado). As paletas ficam em ui/compBackdrop.css.
import type { Fixture, GameState } from '../engine/types';
import { nextFixtureOf } from '../engine/league';
import { cupTheme } from './nations';
import { cupInWeek } from '../engine/nations';

export type BackdropId = 'estaduais' | 'paulistao' | 'brasileirao' | 'copa' | 'supercopa' | 'recopa' | 'libertadores' | 'sulamericana' | 'intercontinental' | 'mundial' | 'champions' | 'europa' | 'conference' | 'premier' | 'laliga' | 'calcio' | 'bundesliga' | 'ligue1' | 'liga-pt' | 'copa-mundo' | 'copa-feminina' | 'copa-america' | 'olimpiadas';

export function backdropIdFor(f: Pick<Fixture, 'comp' | 'group' | 'cup'>): BackdropId {
  switch (f.comp) {
    case 'estadual': return f.group === 'SP' ? 'paulistao' : 'estaduais';
    case 'brasileirao': case 'serie-b': case 'serie-c': case 'serie-d': case 'amistoso': return 'brasileirao';
    case 'nordeste': case 'verde': return 'estaduais';
    case 'copinha': return 'paulistao';
    case 'fem-a1': case 'fem-a2': case 'sub20': case 'sub17': return 'brasileirao';
    case 'copa-sub20': case 'copa-fem': return 'copa';
    case 'colombia': case 'chile': case 'paraguai': case 'mexico': case 'mls': case 'arabia': case 'japao': return 'libertadores';
    case 'holanda': case 'turquia': return 'europa';
    case 'fem-lib': case 'lib-sub20': case 'argentina': case 'uruguai': case 'copa-arg': case 'copa-uru': return 'libertadores';
    case 'selecoes': return cupTheme(f.cup ?? 'copa-mundo');
    case 'super-uefa': return 'champions';
    case 'fa-cup': return 'premier';
    case 'copa-rey': return 'laliga';
    case 'coppa': return 'calcio';
    case 'dfb-pokal': return 'bundesliga';
    case 'coupe': return 'ligue1';
    case 'taca': return 'liga-pt';
    case 'super-eng': return 'premier';
    case 'super-esp': return 'laliga';
    case 'super-ita': return 'calcio';
    case 'super-ger': return 'bundesliga';
    case 'super-fra': return 'ligue1';
    case 'super-por': return 'liga-pt';
    default: return f.comp as BackdropId;
  }
}

/** Props prontas para espalhar num container: classe + atributo que ativam o fundo. */
export function backdropProps(f: Pick<Fixture, 'comp' | 'group' | 'cup'>) {
  return { 'data-cb': backdropIdFor(f) } as const;
}

/** Fundo do menu: campeonato do próximo jogo do clube (ou o último, se acabou a temporada). */
export function menuFixture(g: GameState): Fixture | undefined {
  const my = g.character.clubId;
  return nextFixtureOf(g.league, my, g.now) ?? [...g.league.fixtures].reverse().find((x) => x.home === my || x.away === my);
}
export function menuBackdropId(g: GameState): BackdropId | undefined {
  const f = menuFixture(g);
  // semana da Champions: dia de rodada (hoje e amanhã) e nenhum jogo do seu time perto
  const ucl = g.league.fixtures.some((x) => x.comp === 'champions' && x.kickoff > g.now - 12 * 3600_000 && x.kickoff < g.now + 36 * 3600_000);
  if (ucl && !(f && !f.played && f.kickoff - g.now < 12 * 3600_000)) return 'champions';
  const cup = cupInWeek(g.league, g.now);
  if (cup && !(f && !f.played && f.kickoff - g.now < 12 * 3600_000)) return cupTheme(cup);
  return f ? backdropIdFor(f) : undefined;
}
