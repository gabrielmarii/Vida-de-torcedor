// Estante de títulos: títulos conquistados no jogo.

import { ESTADUAIS } from '../data/competitions';
import { TITLE_INFO, type TitleKey } from '../data/titles';
import type { GameState } from './types';

/** A estante só conta títulos conquistados no jogo (2027 em diante); o histórico real foi zerado. */
export const FIRST_YEAR = 2027;

export interface TitleGroup {
  key: TitleKey;
  /** nome exibido (ex.: Paulistão no lugar de Estadual) */
  label: string;
  total: number;
  /** anos conhecidos, do mais recente ao mais antigo (pode repetir quando houve dois títulos no ano) */
  years: number[];
  /** anos conquistados dentro do jogo */
  game: number[];
  latest: number;
}

const GAME_NAMES: [string, TitleKey][] = [
  ['Copa do Mundo Feminina', 'copa-feminina'], ['Copa do Mundo', 'copa-mundo'], ['Copa América', 'copa-america'], ['Olimpíadas', 'olimpiadas'],
  ['Mundial de Clubes', 'mundial'], ['Recopa Sul-Americana', 'recopa'], ['Intercontinental', 'intercontinental'], ['Libertadores', 'libertadores'],
  ['Brasileirão', 'brasileirao'], ['Supercopa do Brasil', 'supercopa'], ['Copa', 'copa'], ['Sul-Americana', 'sulamericana'], ['Série B', 'serieb'], ['Série C', 'seriec'], ['Série D', 'seried'], ['Copa do Nordeste', 'nordeste'], ['Copa Verde', 'verde'], ['Copa São Paulo de Futebol Júnior', 'copinha'],
  ...ESTADUAIS.map((e) => [e.name, 'estadual'] as [string, TitleKey]),
];

export function parseGameTitle(t: string): { key: TitleKey; year: number } | null {
  const m = /^(.*) (\d{4})$/.exec(t);
  if (!m) return null;
  const hit = GAME_NAMES.find(([n]) => n === m[1]);
  return hit ? { key: hit[1], year: Number(m[2]) } : null;
}

/** Título sem troféu próprio ("Premier League 2026/27", "Brasileiro Sub-20 2028"): vale o ano em que a edição acaba. */
function parseOtherTitle(t: string): { label: string; year: number } | null {
  const m = /^(.*) (\d{4})(\/\d{2})?$/.exec(t);
  return m ? { label: m[1], year: Number(m[2]) + (m[3] ? 1 : 0) } : null;
}

export function estadualLabel(clubId: string): string {
  return ESTADUAIS.find((e) => e.clubs.includes(clubId))?.name ?? 'Estadual';
}

/** Todos os troféus do clube, do mais nobre para o menos. */
export function clubTitles(g: GameState, clubId: string): TitleGroup[] {
  const map = new Map<string, TitleGroup>();
  const grab = (key: TitleKey, other?: string) => {
    const id = other ?? key;
    let t = map.get(id);
    if (!t) {
      t = { key, label: other ?? (key === 'estadual' ? estadualLabel(clubId) : TITLE_INFO[key].label), total: 0, years: [], game: [], latest: 0 };
      map.set(id, t);
    }
    return t;
  };
  for (const s of g.league.titles[clubId] ?? []) {
    const known = parseGameTitle(s);
    const p = known ?? parseOtherTitle(s);
    if (!p || p.year < FIRST_YEAR) continue;
    const t = known ? grab(known.key) : grab('outro', (p as { label: string }).label);
    t.years.push(p.year);
    t.game.push(p.year);
    t.total += 1;
  }
  const out = [...map.values()];
  for (const t of out) {
    t.years.sort((a, b) => b - a);
    t.game.sort((a, b) => b - a);
    t.latest = t.years[0] ?? 0;
  }
  return out.sort((a, b) => TITLE_INFO[a.key].rank - TITLE_INFO[b.key].rank || b.latest - a.latest);
}

export const totalTitles = (groups: TitleGroup[]) => groups.reduce((a, t) => a + t.total, 0);
