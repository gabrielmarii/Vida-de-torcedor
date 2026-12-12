// Competições do calendário. Participantes reais; tabela, datas e
// resultados são SIMULADOS pelo jogo.

export interface EstadualDef {
  uf: string;
  name: string;
  clubs: string[];
}

export const ESTADUAIS: EstadualDef[] = [
  { uf: 'SP', name: 'Paulistão', clubs: ['palmeiras', 'corinthians', 'sao-paulo', 'santos', 'bragantino', 'mirassol', 'novorizontino', 'botafogo-sp', 'ponte-preta', 'guarani', 'sao-bernardo', 'portuguesa'] },
  { uf: 'RJ', name: 'Carioca', clubs: ['flamengo', 'fluminense', 'botafogo', 'vasco', 'bangu', 'madureira'] },
  { uf: 'MG', name: 'Mineiro', clubs: ['cruzeiro', 'atletico-mg', 'america-mg', 'athletic'] },
  { uf: 'RS', name: 'Gauchão', clubs: ['gremio', 'internacional', 'juventude', 'caxias'] },
  { uf: 'PR', name: 'Paranaense', clubs: ['athletico-pr', 'coritiba', 'londrina', 'operario-pr'] },
  { uf: 'SC', name: 'Catarinense', clubs: ['chapecoense', 'criciuma', 'avai', 'figueirense'] },
  { uf: 'BA', name: 'Baiano', clubs: ['bahia', 'vitoria', 'bahia-de-feira', 'fluminense-de-feira'] },
  { uf: 'PE', name: 'Pernambucano', clubs: ['sport', 'nautico', 'santa-cruz'] },
  { uf: 'CE', name: 'Cearense', clubs: ['fortaleza', 'ceara', 'ferroviario'] },
  { uf: 'GO', name: 'Goiano', clubs: ['goias', 'atletico-go', 'vila-nova'] },
  { uf: 'PA', name: 'Parazão', clubs: ['remo', 'paysandu', 'tuna-luso'] },
  { uf: 'AL', name: 'Alagoano', clubs: ['crb', 'csa'] },
];

export const estadualByUf = (uf: string) => ESTADUAIS.find((e) => e.uf === uf);
export const estadualOf = (clubId: string) => ESTADUAIS.find((e) => e.clubs.includes(clubId));

/** Até quantas rodadas a fase única tem (Paulistão: 8, como no formato real). */
export const ESTADUAL_MAX_ROUNDS = 8;

/** Fases da Copa do Brasil no calendário do jogo (a final é jogo único em campo neutro). */
export const CUP_STAGES = [
  { stage: 'Oitavas de final', month: 4, day: 14 },
  { stage: 'Quartas de final', month: 6, day: 16 },
  { stage: 'Semifinal', month: 8, day: 18 },
  { stage: 'Final', month: 10, day: 20 },
];

export const COMP_NAMES = {
  brasileirao: 'Brasileirão',
  'serie-b': 'Série B',
  copa: 'Copa do Brasil',
  supercopa: 'Supercopa do Brasil',
  recopa: 'Recopa Sul-Americana',
  estadual: 'Estadual',
  libertadores: 'Libertadores',
  sulamericana: 'Sul-Americana',
  intercontinental: 'Intercontinental',
  mundial: 'Mundial de Clubes',
} as const;

// ---------- Copas continentais (Conmebol) ----------
// Formato do jogo (enxuto): 16 clubes, 4 grupos de 4 (ida e volta), os 2
// primeiros vão às quartas; quartas e semifinal em ida e volta; final em jogo
// único na casa da melhor campanha. Participantes reais; resto simulado.

export interface ContinentalDef {
  id: 'libertadores' | 'sulamericana';
  name: string;
  full: string;
  emoji: string;
  /** vagas do Brasil e clubes estrangeiros fixos */
  brSlots: number;
  foreign: string[];
  /** brasileiros da primeira temporada (classificados pela temporada 2025) */
  initialBr: string[];
  /** prefixo dos ids das partidas */
  code: string;
  /** mês e dia de referência da final (sábado mais próximo depois) */
  final: [number, number];
}

export const CONTINENTAL: Record<'libertadores' | 'sulamericana', ContinentalDef> = {
  libertadores: {
    id: 'libertadores', name: 'Libertadores', full: 'Copa Libertadores', emoji: '🏆', brSlots: 8, code: 'LIB', final: [11, 21],
    foreign: ['river', 'boca', 'penarol', 'colo-colo', 'olimpia', 'atletico-nacional', 'ldu', 'bolivar'],
    initialBr: ['flamengo', 'palmeiras', 'cruzeiro', 'mirassol', 'fluminense', 'corinthians', 'botafogo', 'bahia'],
  },
  sulamericana: {
    id: 'sulamericana', name: 'Sul-Americana', full: 'Copa Sul-Americana', emoji: '🥈', brSlots: 6, code: 'SUL', final: [11, 14],
    foreign: ['racing', 'estudiantes', 'velez', 'nacional-uru', 'u-chile', 'cerro-porteno', 'millonarios', 'universitario', 'independiente-del-valle', 'barcelona-sc'],
    initialBr: ['sao-paulo', 'gremio', 'bragantino', 'atletico-mg', 'santos', 'vasco'],
  },
};

export const CONT_IDS = ['libertadores', 'sulamericana'] as const;
export const isContinental = (comp: string): comp is 'libertadores' | 'sulamericana' => comp === 'libertadores' || comp === 'sulamericana';

/**
 * Supercopa do Brasil: jogo único em campo neutro, no início da temporada, entre o
 * campeão do Brasileirão e o campeão da Copa do Brasil do ano anterior (se for o
 * mesmo clube, o vice do Brasileirão). Participantes de 2027 são os campeões reais
 * de 2026 (Flamengo e Palmeiras); sede e horário de 2027 são simulados.
 */
export const SUPERCOPA = {
  name: 'Supercopa do Brasil',
  short: 'Supercopa',
  full: 'Supercopa do Brasil',
  emoji: '🏆',
  code: 'SC',
  /** primeira edição jogada no jogo (2027): campeões reais de 2026 */
  initial: ['flamengo', 'palmeiras'] as [string, string],
};

/** Recopa Sul-Americana: campeão da Libertadores x campeão da Sul-Americana do ano anterior, ida e volta em fevereiro. */
export const RECOPA = { name: 'Recopa Sul-Americana', short: 'Recopa', code: 'RC', emoji: '🏆' };
