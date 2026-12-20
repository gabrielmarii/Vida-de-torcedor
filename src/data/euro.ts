// Competições europeias do jogo: ligas nacionais (Inglaterra, Espanha, Itália, Alemanha, França, Portugal),
// Champions, Europa League, Conference League e supercopas. Clubes, estádios, datas e resultados da temporada
// 2026/27 são os REAIS (data/euroSeason.ts, gerado por script); o que ainda não aconteceu é simulado.
// Temporadas seguintes: calendário real deslocado 52 semanas, classificados pelo desempenho no jogo.

import type { Venue } from './world';

export type EuroLeagueId = 'premier' | 'laliga' | 'calcio' | 'bundesliga' | 'ligue1' | 'liga-pt';
export type EuroUefaId = 'champions' | 'europa' | 'conference';
export type EuroCupId = 'fa-cup' | 'copa-rey' | 'coppa' | 'dfb-pokal' | 'coupe' | 'taca';
export type EuroSuperId = 'super-uefa' | 'super-eng' | 'super-esp' | 'super-ita' | 'super-ger' | 'super-fra' | 'super-por';
export type EuroComp = EuroLeagueId | EuroUefaId | EuroSuperId | EuroCupId;

export interface EuroDef {
  id: EuroComp;
  kind: 'league' | 'uefa' | 'super' | 'cup';
  name: string;
  short: string;
  full: string;
  emoji: string;
  /** bandeira / país */
  flag: string;
  country: string;
  /** prefixo dos ids das partidas */
  code: string;
  broadcast: string[];
  broadcastFinal?: string[];
  /** ligas: vagas europeias (posições finais) e quantos caem */
  slots?: { ucl: number; uel: number; uecl: number };
  relegated?: number;
  /** fase de liga da UEFA: jogos por clube */
  games?: number;
  trophy: string;
  /** copas nacionais: a liga do país (o campeão ganha vaga na Europa League) */
  league?: EuroLeagueId;
}

export const EURO_DEFS: Record<EuroComp, EuroDef> = {
  premier: { id: 'premier', kind: 'league', name: 'Premier League', short: 'Premier', full: 'Premier League (Inglaterra)', emoji: '🦁', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', country: 'Inglaterra', code: 'EPL', broadcast: ['Disney+', 'ESPN', 'CazéTV'], slots: { ucl: 5, uel: 3, uecl: 1 }, relegated: 3, trophy: 'Taça da Premier League' },
  laliga: { id: 'laliga', kind: 'league', name: 'La Liga', short: 'La Liga', full: 'La Liga (Espanha)', emoji: '🇪🇸', flag: '🇪🇸', country: 'Espanha', code: 'LAL', broadcast: ['CazéTV'], slots: { ucl: 5, uel: 2, uecl: 1 }, relegated: 3, trophy: 'Troféu da La Liga' },
  calcio: { id: 'calcio', kind: 'league', name: 'Serie A (Itália)', short: 'Serie A ITA', full: 'Serie A (Itália)', emoji: '🇮🇹', flag: '🇮🇹', country: 'Itália', code: 'SAI', broadcast: ['Disney+', 'ESPN'], slots: { ucl: 4, uel: 2, uecl: 1 }, relegated: 3, trophy: 'Scudetto' },
  bundesliga: { id: 'bundesliga', kind: 'league', name: 'Bundesliga', short: 'Bundesliga', full: 'Bundesliga (Alemanha)', emoji: '🇩🇪', flag: '🇩🇪', country: 'Alemanha', code: 'BUN', broadcast: ['CazéTV'], slots: { ucl: 4, uel: 2, uecl: 1 }, relegated: 2, trophy: 'Meisterschale' },
  ligue1: { id: 'ligue1', kind: 'league', name: 'Ligue 1', short: 'Ligue 1', full: 'Ligue 1 (França)', emoji: '🇫🇷', flag: '🇫🇷', country: 'França', code: 'LI1', broadcast: ['CazéTV'], slots: { ucl: 3, uel: 3, uecl: 1 }, relegated: 2, trophy: 'Troféu da Ligue 1' },
  'liga-pt': { id: 'liga-pt', kind: 'league', name: 'Liga Portugal', short: 'Liga Portugal', full: 'Liga Portugal (Primeira Liga)', emoji: '🇵🇹', flag: '🇵🇹', country: 'Portugal', code: 'LPT', broadcast: ['ESPN', 'Disney+'], slots: { ucl: 2, uel: 1, uecl: 1 }, relegated: 2, trophy: 'Taça da Liga Portugal' },
  champions: { id: 'champions', kind: 'uefa', name: 'Champions League', short: 'Champions', full: 'UEFA Champions League', emoji: '⭐', flag: '🇪🇺', country: 'Europa', code: 'UCL', broadcast: ['ESPN', 'Disney+'], broadcastFinal: ['ESPN', 'Disney+', 'CazéTV'], games: 8, trophy: 'Taça da Champions League' },
  europa: { id: 'europa', kind: 'uefa', name: 'Europa League', short: 'Europa League', full: 'UEFA Europa League', emoji: '🟠', flag: '🇪🇺', country: 'Europa', code: 'UEL', broadcast: ['Disney+', 'ESPN'], broadcastFinal: ['Disney+', 'ESPN', 'CazéTV'], games: 8, trophy: 'Taça da Europa League' },
  conference: { id: 'conference', kind: 'uefa', name: 'Conference League', short: 'Conference', full: 'UEFA Conference League', emoji: '🟢', flag: '🇪🇺', country: 'Europa', code: 'UECL', broadcast: ['Disney+', 'ESPN'], broadcastFinal: ['Disney+', 'ESPN', 'CazéTV'], games: 6, trophy: 'Taça da Conference League' },
  'fa-cup': { id: 'fa-cup', kind: 'cup', name: 'FA Cup', short: 'FA Cup', full: 'Emirates FA Cup (Copa da Inglaterra)', emoji: '🏆', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', country: 'Inglaterra', code: 'FAC', broadcast: ['ESPN', 'Disney+'], broadcastFinal: ['ESPN', 'Disney+', 'CazéTV'], trophy: 'Taça da FA Cup', league: 'premier' },
  'copa-rey': { id: 'copa-rey', kind: 'cup', name: 'Copa do Rei', short: 'Copa do Rei', full: 'Copa del Rey (Copa do Rei)', emoji: '👑', flag: '🇪🇸', country: 'Espanha', code: 'CDR', broadcast: ['ESPN', 'Disney+'], broadcastFinal: ['ESPN', 'Disney+', 'CazéTV'], trophy: 'Copa do Rei', league: 'laliga' },
  coppa: { id: 'coppa', kind: 'cup', name: 'Coppa Italia', short: 'Coppa Italia', full: 'Coppa Italia (Copa da Itália)', emoji: '🏆', flag: '🇮🇹', country: 'Itália', code: 'CIT', broadcast: ['ESPN', 'Disney+'], broadcastFinal: ['ESPN', 'Disney+', 'CazéTV'], trophy: 'Coppa Italia', league: 'calcio' },
  'dfb-pokal': { id: 'dfb-pokal', kind: 'cup', name: 'DFB-Pokal', short: 'DFB-Pokal', full: 'DFB-Pokal (Copa da Alemanha)', emoji: '🏆', flag: '🇩🇪', country: 'Alemanha', code: 'DFB', broadcast: ['ESPN', 'Disney+'], broadcastFinal: ['ESPN', 'Disney+', 'CazéTV'], trophy: 'DFB-Pokal', league: 'bundesliga' },
  coupe: { id: 'coupe', kind: 'cup', name: 'Copa da França', short: 'Copa da França', full: 'Coupe de France (Copa da França)', emoji: '🏆', flag: '🇫🇷', country: 'França', code: 'CDF', broadcast: ['ESPN', 'Disney+'], broadcastFinal: ['ESPN', 'Disney+', 'CazéTV'], trophy: 'Coupe de France', league: 'ligue1' },
  taca: { id: 'taca', kind: 'cup', name: 'Taça de Portugal', short: 'Taça de Portugal', full: 'Taça de Portugal', emoji: '🏆', flag: '🇵🇹', country: 'Portugal', code: 'TDP', broadcast: ['ESPN', 'Disney+'], broadcastFinal: ['ESPN', 'Disney+', 'CazéTV'], trophy: 'Taça de Portugal', league: 'liga-pt' },
  'super-uefa': { id: 'super-uefa', kind: 'super', name: 'Supercopa da UEFA', short: 'Supercopa UEFA', full: 'Supercopa da UEFA', emoji: '🌍', flag: '🇪🇺', country: 'Europa', code: 'USC', broadcast: ['ESPN', 'Disney+', 'CazéTV'], trophy: 'Supercopa da UEFA' },
  'super-eng': { id: 'super-eng', kind: 'super', name: 'Community Shield', short: 'Community Shield', full: 'FA Community Shield', emoji: '🛡️', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', country: 'Inglaterra', code: 'CSH', broadcast: ['ESPN', 'Disney+'], trophy: 'Community Shield' },
  'super-esp': { id: 'super-esp', kind: 'super', name: 'Supercopa da Espanha', short: 'Supercopa ESP', full: 'Supercopa de España', emoji: '🇪🇸', flag: '🇪🇸', country: 'Espanha', code: 'SCE', broadcast: ['CazéTV'], trophy: 'Supercopa da Espanha' },
  'super-ita': { id: 'super-ita', kind: 'super', name: 'Supercopa da Itália', short: 'Supercopa ITA', full: 'Supercoppa Italiana', emoji: '🇮🇹', flag: '🇮🇹', country: 'Itália', code: 'SCI', broadcast: ['Disney+', 'ESPN'], trophy: 'Supercoppa Italiana' },
  'super-ger': { id: 'super-ger', kind: 'super', name: 'Supercopa da Alemanha', short: 'Supercopa ALE', full: 'DFL-Supercup', emoji: '🇩🇪', flag: '🇩🇪', country: 'Alemanha', code: 'SCG', broadcast: ['CazéTV'], trophy: 'Supercopa da Alemanha' },
  'super-fra': { id: 'super-fra', kind: 'super', name: 'Troféu dos Campeões', short: 'Troféu Campeões', full: 'Trophée des Champions', emoji: '🇫🇷', flag: '🇫🇷', country: 'França', code: 'TDC', broadcast: ['CazéTV'], trophy: 'Troféu dos Campeões' },
  'super-por': { id: 'super-por', kind: 'super', name: 'Supertaça de Portugal', short: 'Supertaça', full: 'Supertaça Cândido de Oliveira', emoji: '🇵🇹', flag: '🇵🇹', country: 'Portugal', code: 'SPT', broadcast: ['ESPN', 'Disney+'], trophy: 'Supertaça Cândido de Oliveira' },
};

export const EURO_IDS = Object.keys(EURO_DEFS) as EuroComp[];
export const EURO_LEAGUES = EURO_IDS.filter((c) => EURO_DEFS[c].kind === 'league') as EuroLeagueId[];
export const EURO_UEFA = ['champions', 'europa', 'conference'] as EuroUefaId[];
export const EURO_CUPS = EURO_IDS.filter((c) => EURO_DEFS[c].kind === 'cup') as EuroCupId[];
export const EURO_SUPERS = EURO_IDS.filter((c) => EURO_DEFS[c].kind === 'super') as EuroSuperId[];

/** Supercopa nacional de cada liga (campeão x vice, no formato simplificado do jogo). */
export const SUPER_OF: Record<EuroLeagueId, EuroSuperId> = { premier: 'super-eng', laliga: 'super-esp', calcio: 'super-ita', bundesliga: 'super-ger', ligue1: 'super-fra', 'liga-pt': 'super-por' };

/** Copa nacional de cada liga. */
export const CUP_OF: Record<EuroLeagueId, EuroCupId> = { premier: 'fa-cup', laliga: 'copa-rey', calcio: 'coppa', bundesliga: 'dfb-pokal', ligue1: 'coupe', 'liga-pt': 'taca' };

export const isEuroComp = (c: string): c is EuroComp => c in EURO_DEFS;

/** Fases do mata-mata da UEFA (nomes do jogo). */
export const UEFA_KO = ['Playoff', 'Oitavas', 'Quartas', 'Semifinal', 'Final'] as const;

/** Sede e data das finais da UEFA em 2027 (oficiais). */
export const UEFA_FINALS_2027: Record<EuroUefaId, { venue: string; day: [number, number, number] }> = {
  champions: { venue: 'metropolitano', day: [2027, 6, 5] },
  europa: { venue: 'waldstadion', day: [2027, 5, 26] },
  conference: { venue: 'besiktas-park', day: [2027, 6, 2] },
};

/** Estádios neutros das finais e supercopas europeias (os da Champions estão em data/champions.ts). */
export const EURO_VENUES: Record<string, Venue> = {
  waldstadion: { id: 'waldstadion', stadium: 'Deutsche Bank Park', cityId: 'frankfurt', capacity: 58000 },
  'besiktas-park': { id: 'besiktas-park', stadium: 'Beşiktaş Park', cityId: 'istambul', capacity: 42590 },
  'san-mames': { id: 'san-mames', stadium: 'San Mamés', cityId: 'bilbao', capacity: 53289 },
  dragao: { id: 'dragao', stadium: 'Estádio do Dragão', cityId: 'porto', capacity: 50033 },
  'johan-cruyff': { id: 'johan-cruyff', stadium: 'Johan Cruyff Arena', cityId: 'amsterda', capacity: 54990 },
  cartuja: { id: 'cartuja', stadium: 'Estádio de La Cartuja', cityId: 'sevilla', capacity: 71000 },
  jamor: { id: 'jamor', stadium: 'Estádio Nacional (Jamor)', cityId: 'lisboa', capacity: 37593 },
  saracoglu: { id: 'saracoglu', stadium: 'Şükrü Saracoğlu', cityId: 'istambul', capacity: 47430 },
  'rams-park': { id: 'rams-park', stadium: 'RAMS Park', cityId: 'istambul', capacity: 52280 },
  coimbra: { id: 'coimbra', stadium: 'Estádio Cidade de Coimbra', cityId: 'coimbra', capacity: 30210 },
  friuli: { id: 'friuli', stadium: 'Bluenergy Stadium', cityId: 'udine', capacity: 25144 },
};
