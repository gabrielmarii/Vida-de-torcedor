// Competições do calendário. Participantes reais; tabela, datas e
// resultados são SIMULADOS pelo jogo.

export interface EstadualDef {
  uf: string;
  name: string;
  clubs: string[];
}

export const ESTADUAIS: EstadualDef[] = [
  { uf: 'SP', name: 'Paulistão', clubs: ['palmeiras', 'corinthians', 'sao-paulo', 'santos', 'bragantino', 'mirassol', 'novorizontino', 'botafogo-sp', 'ponte-preta', 'guarani', 'sao-bernardo', 'portuguesa', 'velo-clube', 'capivariano', 'inter-de-limeira', 'noroeste'] },
  { uf: 'RJ', name: 'Carioca', clubs: ['flamengo', 'fluminense', 'botafogo', 'vasco', 'bangu', 'madureira', 'volta-redonda', 'nova-iguacu', 'portuguesa-rj', 'boavista-rj', 'goytacaz'] },
  { uf: 'MG', name: 'Mineiro', clubs: ['cruzeiro', 'atletico-mg', 'america-mg', 'athletic', 'tombense', 'pouso-alegre', 'uberlandia-ec', 'villa-nova', 'caldense', 'democrata-gv', 'ipatinga', 'betim'] },
  { uf: 'RS', name: 'Gauchão', clubs: ['gremio', 'internacional', 'juventude', 'caxias', 'ypiranga-rs', 'sao-jose-rs', 'novo-hamburgo', 'avenida', 'brasil-pelotas', 'guarany-bage', 'esportivo-rs', 'aimore'] },
  { uf: 'PR', name: 'Paranaense', clubs: ['athletico-pr', 'coritiba', 'londrina', 'operario-pr', 'maringa', 'cianorte', 'fc-cascavel', 'azuriz', 'parana-clube', 'rio-branco-pr', 'toledo'] },
  { uf: 'SC', name: 'Catarinense', clubs: ['chapecoense', 'criciuma', 'avai', 'figueirense', 'joinville', 'brusque', 'marcilio-dias', 'hercilio-luz', 'concordia', 'barra-fc', 'inter-de-lages'] },
  { uf: 'BA', name: 'Baiano', clubs: ['bahia', 'vitoria', 'bahia-de-feira', 'fluminense-de-feira', 'jacuipense', 'juazeirense', 'atletico-alagoinhas', 'vitoria-da-conquista', 'jequie', 'barcelona-ilheus', 'camacari-fc'] },
  { uf: 'PE', name: 'Pernambucano', clubs: ['sport', 'nautico', 'santa-cruz', 'retro', 'central-caruaru', 'petrolina', 'afogados', 'salgueiro', 'decisao'] },
  { uf: 'CE', name: 'Cearense', clubs: ['fortaleza', 'ceara', 'ferroviario', 'iguatu', 'maracana-ce', 'floresta-ce', 'caucaia', 'horizonte', 'atletico-cearense'] },
  { uf: 'GO', name: 'Goiano', clubs: ['goias', 'atletico-go', 'vila-nova', 'anapolis', 'aparecidense', 'itumbiara', 'inhumas', 'jataiense', 'trindade-ac'] },
  { uf: 'PA', name: 'Parazão', clubs: ['remo', 'paysandu', 'tuna-luso', 'aguia-de-maraba', 'cameta', 'sao-raimundo-pa', 'castanhal-ec', 'bragantino-pa', 'parauapebas-fc'] },
  { uf: 'AL', name: 'Alagoano', clubs: ['crb', 'csa', 'asa', 'murici', 'coruripe', 'cse'] },
  { uf: 'AC', name: 'Acreano', clubs: ['rio-branco-ac', 'galvez', 'humaita', 'independencia-ac', 'atletico-ac', 'sao-francisco-ac'] },
  { uf: 'AP', name: 'Amapaense', clubs: ['trem', 'sao-paulo-ap', 'santos-ap', 'oratorio', 'ypiranga-ap', 'cristal-ap'] },
  { uf: 'AM', name: 'Amazonense', clubs: ['manaus-fc', 'amazonas-fc', 'nacional-am', 'princesa-do-solimoes', 'sao-raimundo-am', 'fast-clube', 'rio-negro-am', 'manauara'] },
  { uf: 'DF', name: 'Candangão', clubs: ['brasiliense', 'gama-fc', 'ceilandia-ec', 'capital-df', 'real-brasilia', 'sobradinho-ec', 'paranoa', 'brasilia-fc', 'samambaia', 'taguatinga-ec'] },
  { uf: 'ES', name: 'Capixabão', clubs: ['rio-branco-es', 'capixaba', 'real-noroeste', 'porto-vitoria', 'desportiva-ferroviaria', 'vitoria-es', 'serra-fc', 'linhares-fc'] },
  { uf: 'MA', name: 'Maranhense', clubs: ['sampaio-correa', 'moto-club', 'maranhao-ac', 'imperatriz-ma', 'juventude-ma', 'pinheiro-ma', 'ribamar'] },
  { uf: 'MT', name: 'Mato-Grossense', clubs: ['cuiaba', 'mixto', 'operario-vg', 'uniao-rondonopolis', 'luverdense', 'sinop-fc', 'primavera-mt', 'dom-bosco', 'araguaia'] },
  { uf: 'MS', name: 'Sul-Mato-Grossense', clubs: ['operario-ms', 'costa-rica-ec', 'aguia-negra', 'aquidauanense', 'corumbaense', 'comercial-ms', 'ivinhema', 'dourados-ac'] },
  { uf: 'PB', name: 'Paraibano', clubs: ['botafogo-pb', 'treze', 'campinense', 'sousa-ec', 'nacional-patos', 'atletico-cajazeirense', 'auto-esporte', 'sport-pb'] },
  { uf: 'PI', name: 'Piauiense', clubs: ['altos-pi', 'parnahyba', 'river-pi', 'flamengo-pi', '4-de-julho', 'fluminense-pi', 'picos-ec', 'oeirense'] },
  { uf: 'RN', name: 'Potiguar', clubs: ['abc', 'america-rn', 'potiguar', 'globo-fc', 'santa-cruz-rn', 'baraunas', 'forca-e-luz', 'assu-ac'] },
  { uf: 'RO', name: 'Rondoniense', clubs: ['real-ariquemes', 'porto-velho-ec', 'vilhena-ec', 'ji-parana-fc', 'genus', 'guajara', 'cacoal-ec'] },
  { uf: 'RR', name: 'Roraimense', clubs: ['sao-raimundo-rr', 'bare', 'gas-rr', 'roraima-fc', 'nautico-rr', 'operario-rr'] },
  { uf: 'SE', name: 'Sergipano', clubs: ['confianca', 'sergipe', 'itabaiana-ec', 'lagarto-fc', 'falcon', 'freipaulistano', 'estanciano', 'dorense'] },
  { uf: 'TO', name: 'Tocantinense', clubs: ['palmas-fc', 'tocantinopolis-ec', 'capital-to', 'interporto', 'gurupi-ec', 'araguaina-fc'] },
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
