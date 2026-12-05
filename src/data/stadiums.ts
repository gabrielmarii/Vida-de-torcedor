// Ficha de cada estádio usada para desenhar o mapa de compra de ingressos.
// Nomes de setores e posição da torcida visitante seguem o que os clubes usam
// na venda de ingressos (guias de portões e serviços de jogo, 2024-2026).
// O desenho é uma representação ORIGINAL e simplificada; capacidade por setor
// e preços são do jogo. Estádios marcados com `aprox` não têm mapa de setores
// público confiável: usam um desenho genérico com os setores conhecidos.
import type { SeatSector } from '../engine/types';

/** Lado do campo no mapa: N = cima, S = baixo, L = direita, O = esquerda. */
export type Side = 'N' | 'S' | 'L' | 'O';
/** 1 = anel inferior (ou único), 'cam' = faixa de camarotes, 2 = anel superior. */
export type Level = 1 | 'cam' | 2;

export interface SecDef {
  name: string;
  type: SeatSector;
  /** quantos blocos com este nome (padrão 1) */
  n?: number;
  /** multiplicador de preço do setor (padrão 1) */
  mult?: number;
  /** largura relativa de cada bloco (padrão 1) */
  w?: number;
}

export interface StandDef {
  side: Side;
  level?: Level;
  /** setores na ordem: N e S da esquerda para a direita; L e O de cima para baixo */
  secs: SecDef[];
  /** trecho do lado ocupado (0 a 1, cantos inclusos) */
  span?: [number, number];
}

export interface StadiumDef {
  /** oval = bacia arredondada; arena = retangular com cantos fechados; tradicional = arquibancadas separadas */
  shape: 'oval' | 'arena' | 'tradicional' | 'ferradura';
  n?: number;
  span?: [number, number];
  gap?: number;
  track?: boolean;
  open?: { side: Side; text: string };
  labels: Partial<Record<Side, string>>;
  stands: StandDef[];
  /** nível de preço do estádio (1 = normal) */
  priceLevel?: number;
  /** curiosidade mostrada abaixo do mapa */
  note?: string;
  /** desenho aproximado (sem mapa oficial confiável) */
  aprox?: boolean;
}

const A = (name: string, n = 1, mult?: number): SecDef => ({ name, type: 'arquibancada', n, mult });
const C = (name: string, n = 1, mult?: number): SecDef => ({ name, type: 'cadeira', n, mult });
const E = (name: string, n = 1, mult?: number): SecDef => ({ name, type: 'cadeira-especial', n, mult });
const K = (name: string, n = 1, mult?: number): SecDef => ({ name, type: 'camarote', n, mult });
const V = (name: string, n = 1, mult?: number): SecDef => ({ name, type: 'visitante', n, mult });

const NSLO = { N: 'NORTE', S: 'SUL', L: 'LESTE', O: 'OESTE' };

/** Maracanã: Flamengo fica no Norte e Fluminense no Sul; o visitante vai para a outra cabeceira. */
function maracana(homeEnd: 'N' | 'S'): StadiumDef {
  const awayEnd = homeEnd === 'N' ? 'S' : 'N';
  const homeName = homeEnd === 'N' ? 'Norte' : 'Sul';
  const awayName = awayEnd === 'N' ? 'Norte' : 'Sul';
  // visitante no canto leste da cabeceira adversária (anel inferior)
  const awaySecs = awayEnd === 'N' ? [A(`${awayName} Inferior`, 3), V(`${awayName} Visitante`)] : [V(`${awayName} Visitante`), A(`${awayName} Inferior`, 3)];
  return {
    shape: 'oval',
    labels: { N: 'NORTE • AV. REI PELÉ', S: 'SUL • R. EURICO RABELO', L: 'LESTE • AV. MARACANÃ', O: 'OESTE • R. MANOEL DE ABREU' },
    stands: [
      { side: homeEnd, secs: [A(`${homeName} Inferior`, 4)] },
      { side: homeEnd, level: 2, secs: [A(`${homeName} Superior`, 4)] },
      { side: awayEnd, secs: awaySecs },
      { side: awayEnd, level: 2, secs: [A(`${awayName} Superior`, 4)] },
      { side: 'O', secs: [C('Oeste Inferior'), E('Maracanã Mais', 2, 1.15), C('Oeste Inferior')] },
      { side: 'O', level: 'cam', secs: [K('Camarotes Oeste', 3)] },
      { side: 'O', level: 2, secs: [C('Oeste Superior', 4)] },
      { side: 'L', secs: [C('Leste Inferior', 4)] },
      { side: 'L', level: 2, secs: [A('Leste Superior', 4)] },
    ],
    priceLevel: 1.1,
    note: `Torcida da casa na cabeceira ${homeName}. Tribuna e Maracanã Mais no lado Oeste.`,
  };
}

export const STADIUMS: Record<string, StadiumDef> = {
  flamengo: maracana('N'),
  fluminense: maracana('S'),

  palmeiras: {
    shape: 'arena',
    labels: { N: 'GOL NORTE • R. FRANCISCO MATARAZZO', S: 'GOL SUL', O: 'OESTE • R. PALESTRA ITÁLIA', L: 'LESTE • R. PADRE ANTÔNIO TOMÁS' },
    stands: [
      { side: 'N', secs: [A('Gol Norte', 4)] },
      { side: 'N', level: 2, secs: [A('Superior Norte', 4)] },
      { side: 'S', secs: [A('Gol Sul', 4)] },
      { side: 'S', level: 2, secs: [A('Superior Sul', 3), V('Setor Visitante')] },
      { side: 'O', secs: [C('Cadeira Lateral Oeste'), E('Central Oeste', 2, 1.1), C('Cadeira Lateral Oeste')] },
      { side: 'O', level: 'cam', secs: [K('Camarotes', 3)] },
      { side: 'O', level: 2, secs: [C('Superior Oeste', 4)] },
      { side: 'L', secs: [C('Cadeira Lateral Leste'), E('Central Leste', 2), C('Cadeira Lateral Leste')] },
      { side: 'L', level: 2, secs: [C('Superior Leste', 4)] },
    ],
    priceLevel: 1.2,
    note: 'Gol Norte é o setor mais animado. Visitantes entram pelo portão D.',
  },

  cruzeiro: {
    shape: 'oval',
    labels: { N: 'ESPLANADA NORTE', S: 'ESPLANADA SUL', L: 'LESTE', O: 'OESTE' },
    stands: [
      { side: 'N', secs: [A('Amarelo Inferior', 4)] },
      { side: 'N', level: 2, secs: [A('Amarelo Superior', 4)] },
      { side: 'S', secs: [A('Roxo Inferior', 4)] },
      { side: 'S', level: 2, secs: [V('Roxo Superior (visitante)', 2), A('Roxo Superior', 2)] },
      { side: 'O', secs: [C('Vermelho Inferior'), E('Cadeira Central', 2, 1.1), C('Vermelho Inferior')] },
      { side: 'O', level: 'cam', secs: [K('Camarotes', 3)] },
      { side: 'O', level: 2, secs: [C('Vermelho Superior', 4)] },
      { side: 'L', secs: [C('Laranja Inferior', 4)] },
      { side: 'L', level: 2, secs: [A('Laranja Superior', 4)] },
    ],
    note: 'Setores por cores. Visitante no Roxo Superior, com escolta pelo portão A.',
  },

  mirassol: {
    shape: 'tradicional',
    labels: NSLO,
    stands: [
      { side: 'O', secs: [C('Cadeira Coberta'), E('Cadeira Central'), { ...K('Camarote'), w: 0.6 }, E('Cadeira Central'), C('Cadeira Coberta')] },
      { side: 'L', secs: [A('Arquibancada Leste', 4)] },
      { side: 'N', secs: [A('Arquibancada Norte', 3)] },
      { side: 'S', secs: [A('Arquibancada Sul'), V('Setor Visitante')] },
    ],
    priceLevel: 0.8,
    aprox: true,
  },

  botafogo: {
    shape: 'arena',
    n: 5,
    track: true,
    labels: { N: 'NORTE • R. DAS OFICINAS', S: 'SUL • R. ARQUIAS CORDEIRO', L: 'LESTE • R. DR. PADILHA', O: 'OESTE • R. JOSÉ DOS REIS' },
    stands: [
      { side: 'N', secs: [A('Setor Norte', 4)] },
      { side: 'S', secs: [V('Setor Sul Visitante', 2), A('Setor Sul', 2)] },
      { side: 'L', secs: [A('Leste Inferior', 4)] },
      { side: 'L', level: 2, secs: [A('Leste Superior', 4)] },
      { side: 'O', secs: [C('Oeste Inferior'), E('Oeste Central', 2, 1.1), C('Oeste Inferior')] },
      { side: 'O', level: 'cam', secs: [K('Camarotes', 3)] },
      { side: 'O', level: 2, secs: [C('Oeste Superior', 4)] },
    ],
    note: 'Pista de atletismo em volta do gramado. Leste é o setor popular.',
  },

  bahia: {
    shape: 'ferradura',
    open: { side: 'S', text: 'Vista p/ Dique do Tororó' },
    labels: { N: 'CADEIRA NORTE', L: 'LESTE • AV. VASCO DA GAMA', O: 'OESTE • LAD. FONTE DAS PEDRAS' },
    stands: [
      { side: 'N', span: [0, 1], secs: [A('Cadeira Norte', 4)] },
      { side: 'N', level: 2, span: [0, 1], secs: [A('Superior Norte', 4)] },
      { side: 'L', span: [0, 0.82], secs: [C('Cadeira Leste', 4)] },
      { side: 'L', level: 2, span: [0, 0.82], secs: [C('Superior Leste', 2), V('Visitante Super Leste', 2)] },
      { side: 'O', span: [0, 0.82], secs: [A('Esquadrão Zone'), E('Cadeira Especial', 2, 1.1), C('Cadeira Oeste')] },
      { side: 'O', level: 'cam', span: [0, 0.82], secs: [K('Camarotes', 3)] },
      { side: 'O', level: 2, span: [0, 0.82], secs: [C('Cadeira Especial Super', 4)] },
    ],
    note: 'Formato de ferradura: uma das pontas é aberta, com vista para o Dique do Tororó.',
  },

  'sao-paulo': {
    shape: 'oval',
    n: 2.3,
    labels: { N: 'NORTE', S: 'SUL', L: 'LESTE • AV. JULES RIMET', O: 'OESTE • AV. GIOVANNI GRONCHI' },
    stands: [
      { side: 'N', secs: [C('Cadeira Superior Norte', 4)] },
      { side: 'S', secs: [C('Cadeira Superior Sul', 4)] },
      { side: 'L', secs: [C('Cadeira Térrea Leste', 4)] },
      { side: 'O', secs: [C('Cadeira Térrea Oeste', 4)] },
      { side: 'L', level: 'cam', secs: [E('Cadeira Especial Leste', 3)] },
      { side: 'O', level: 'cam', secs: [E('Cadeira Especial Oeste'), K('Morumbi Premium'), E('Cadeira Especial Oeste')] },
      { side: 'N', level: 2, secs: [A('Arquibancada Norte', 2), V('Setor Visitante', 2)] },
      { side: 'S', level: 2, secs: [A('Arquibancada Sul', 4)] },
      { side: 'L', level: 2, secs: [A('Arquibancada Leste', 4)] },
      { side: 'O', level: 2, secs: [A('Arquibancada Oeste', 4)] },
    ],
    note: 'Três anéis: cadeiras térreas, cadeiras especiais no meio e arquibancadas no alto.',
  },

  gremio: {
    shape: 'arena',
    labels: { N: 'NORTE', S: 'SUL', L: 'LESTE', O: 'OESTE • R. FRANCISCO KRAHE' },
    stands: [
      { side: 'N', secs: [A('Arquibancada Norte', 4)] },
      { side: 'N', level: 2, secs: [A('Superior Norte', 4)] },
      { side: 'S', secs: [C('Gramado Sul', 4)] },
      { side: 'S', level: 2, secs: [A('Superior Sul', 2), V('Setor Visitante', 2)] },
      { side: 'O', secs: [C('Gramado Oeste'), E('Gold', 2, 1.1), C('Gramado Oeste')] },
      { side: 'O', level: 'cam', secs: [K('Camarotes', 3)] },
      { side: 'O', level: 2, secs: [C('Superior Oeste', 4)] },
      { side: 'L', secs: [C('Gramado Leste', 4)] },
      { side: 'L', level: 2, secs: [A('Superior Leste', 4)] },
    ],
    note: 'A Arquibancada Norte, sem cadeiras, é a casa da Geral. Visitante tem portão exclusivo pela Av. A. J. Renner.',
  },

  bragantino: {
    shape: 'tradicional',
    labels: NSLO,
    stands: [
      { side: 'O', secs: [C('Cadeira Coberta'), E('Cadeira Central'), { ...K('Camarote'), w: 0.6 }, E('Cadeira Central'), C('Cadeira Coberta')] },
      { side: 'L', secs: [A('Arquibancada Leste', 4)] },
      { side: 'N', secs: [A('Arquibancada Norte', 3)] },
      { side: 'S', secs: [A('Arquibancada Sul'), V('Setor Visitante')] },
    ],
    priceLevel: 0.9,
    aprox: true,
  },

  'atletico-mg': {
    shape: 'arena',
    labels: NSLO,
    stands: [
      { side: 'N', secs: [C('Brahma Norte', 4)] },
      { side: 'S', secs: [A('Brahma Sul', 4)] },
      { side: 'L', secs: [C('Brahma Leste', 4)] },
      { side: 'O', secs: [C('Brahma Oeste'), E('Lounge', 2, 1.15), C('Brahma Oeste')] },
      { side: 'O', level: 'cam', secs: [K('Arcelormittal Oeste', 3)] },
      { side: 'L', level: 'cam', secs: [K('Arcelormittal Leste', 3)] },
      { side: 'N', level: 2, secs: [A('Inter Norte', 2), V('Inter Norte (visitante)', 2)] },
      { side: 'S', level: 2, secs: [A('Inter Sul', 4)] },
      { side: 'L', level: 2, secs: [A('Inter Leste', 4)] },
      { side: 'O', level: 2, secs: [C('Inter Oeste', 4)] },
    ],
    priceLevel: 1.15,
    note: 'Três níveis: Brahma (inferior), Arcelormittal (camarotes) e Inter (superior). Brahma Sul não tem cadeiras.',
  },

  santos: {
    shape: 'tradicional',
    labels: { N: 'R. JOSÉ DE ALENCAR', S: 'R. DOM PEDRO I', O: 'R. TIRADENTES', L: 'R. PRINCESA ISABEL' },
    gap: 5,
    stands: [
      { side: 'N', secs: [A('Arquibancada Geral Santista', 3), V('Arquibancada Visitante')] },
      { side: 'S', secs: [C('Cadeira Lateral'), C('Cadeira Coberta Fundo', 2), C('Cadeira Térrea Lateral')] },
      { side: 'O', secs: [C('Cadeira Social'), E('Cadeira Social Central', 2, 1.1), { ...K('Camarote Social'), w: 0.6 }, C('Cadeira Social')] },
      { side: 'L', secs: [A('Arquibancada'), E('Cadeira Cativa e Especial', 2), A('Arquibancada')] },
    ],
    note: 'Estádio de rua: cada lado é uma rua. Visitante no portão 19, R. José de Alencar.',
  },

  corinthians: {
    shape: 'arena',
    labels: { N: 'NORTE', S: 'SUL', L: 'LESTE', O: 'OESTE' },
    stands: [
      { side: 'L', secs: [A('Leste Corner'), A('Leste', 3), A('Leste Corner')] },
      { side: 'L', level: 2, secs: [A('Leste Superior', 5)] },
      { side: 'O', secs: [C('Oeste Inferior'), E('Oeste Central', 2, 1.15), C('Oeste Inferior')] },
      { side: 'O', level: 'cam', secs: [K('Camarotes Oeste', 3)] },
      { side: 'O', level: 2, secs: [C('Oeste Superior', 4)] },
      { side: 'N', secs: [A('Norte Inferior', 4)] },
      { side: 'N', level: 2, secs: [A('Norte Superior', 3)] },
      { side: 'S', secs: [C('Sul Inferior', 4)] },
      { side: 'S', level: 2, secs: [A('Sul Superior', 2), V('Visitante Sul', 1)] },
    ],
    priceLevel: 1.15,
    note: 'O Leste é a arquibancada popular, com os Corners nas pontas.',
  },

  vasco: {
    shape: 'tradicional',
    n: 3.2,
    labels: { N: 'NORTE', S: 'SUL', L: 'ARQUIBANCADA', O: 'SOCIAL • R. GEN. ALMÉRIO DE MOURA' },
    stands: [
      { side: 'O', span: [0.1, 0.9], secs: [C('Social'), E('VIP', 2, 1.1), { ...K('Camarote da Inclusão'), w: 0.6 }, C('Social Principal')] },
      { side: 'N', span: [0, 1], secs: [V('Visitante'), A('Arquibancada Camisas Negras', 3)] },
      { side: 'L', span: [0, 1], secs: [A('Arquibancada Gigante', 2), A('Arquibancada Dinamite Eterno', 2)] },
      { side: 'S', span: [0, 1], secs: [A('Arquibancada Estatutário', 2), A('Arquibancada Norte a Sul', 2)] },
    ],
    note: 'A arquibancada abraça três lados do campo; a Social é o prédio histórico.',
  },

  vitoria: {
    shape: 'oval',
    labels: NSLO,
    stands: [
      { side: 'N', secs: [A('Arquibancada Norte', 4)] },
      { side: 'S', secs: [A('Arquibancada Sul', 2), V('Setor Visitante', 2)] },
      { side: 'L', secs: [A('Arquibancada Leste', 4)] },
      { side: 'O', secs: [C('Cadeira Oeste'), E('Cadeira Central'), { ...K('Camarotes'), w: 0.6 }, E('Cadeira Central'), C('Cadeira Oeste')] },
    ],
    priceLevel: 0.85,
    aprox: true,
  },

  internacional: {
    shape: 'oval',
    labels: { N: 'NORTE • R. OTÁVIO DUTRA', S: 'SUL', L: 'LESTE • AV. EDVALDO P. PAIVA', O: 'OESTE • AV. PADRE CACIQUE' },
    stands: [
      { side: 'N', secs: [A('Inferior Norte', 4)] },
      { side: 'S', secs: [A('Inferior Sul', 4)] },
      { side: 'L', secs: [C('Cadeira Inferior Leste', 4)] },
      { side: 'O', secs: [C('Cadeira Inferior Oeste'), E('Cadeira Central Oeste', 2, 1.1), C('Cadeira Inferior Oeste')] },
      { side: 'L', level: 'cam', secs: [K('Camarotes Leste', 3)] },
      { side: 'N', level: 2, secs: [A('Superior Norte', 2), V('Setor Visitante', 2)] },
      { side: 'S', level: 2, secs: [A('Superior Sul', 4)] },
      { side: 'L', level: 2, secs: [A('Superior Leste', 4)] },
      { side: 'O', level: 2, secs: [C('Superior Oeste', 4)] },
    ],
    note: 'Bacia oval coberta. Visitantes entram pelos portões 6 e 7, no lado Norte.',
  },

  coritiba: {
    shape: 'tradicional',
    n: 3.5,
    labels: { N: 'R. AMÂNCIO MORO', S: 'R. FLORIANO ESSENFELDER', L: 'R. MAUÁ', O: 'R. UBALDINO DO AMARAL' },
    stands: [
      { side: 'N', span: [0, 1], secs: [A('Setor Renato Follador Jr', 4)] },
      { side: 'S', span: [0, 1], secs: [V('Setor Visitante'), A('Curva da Mauá', 3)] },
      { side: 'L', span: [0, 1], secs: [C('Cadeiras da Mauá', 4)] },
      { side: 'L', level: 'cam', span: [0.15, 0.85], secs: [K('Camarotes Mauá', 2)] },
      { side: 'O', span: [0, 1], secs: [C('Evangelino Inferior'), E('Social Central', 2, 1.1), C('Evangelino Inferior')] },
      { side: 'O', level: 'cam', span: [0.15, 0.85], secs: [K('Camarotes Social', 2)] },
      { side: 'O', level: 2, span: [0.1, 0.9], secs: [C('Evangelino Superior', 3)] },
    ],
    note: 'Setor social Evangelino da Costa Neves tem dois andares. Visitante pelo portão 13.',
  },

  'athletico-pr': {
    shape: 'arena',
    labels: { N: 'R. BRASÍLIO ITIBERÊ', S: 'AV. GETÚLIO VARGAS', L: 'R. CEL. DULCÍDIO', O: 'R. BUENOS AIRES' },
    stands: [
      { side: 'N', secs: [A('Brasílio Itiberê', 4)] },
      { side: 'N', level: 2, secs: [V('Visitante Brasílio Itiberê', 2), A('Brasílio Itiberê Superior', 2)] },
      { side: 'S', secs: [A('Getúlio Vargas', 4)] },
      { side: 'S', level: 2, secs: [A('Getúlio Vargas Superior', 4)] },
      { side: 'O', secs: [C('Buenos Aires Fan'), E('Buenos Aires Gold', 2, 1.1), C('Buenos Aires Fan')] },
      { side: 'O', level: 'cam', secs: [K('Camarotes', 3)] },
      { side: 'O', level: 2, secs: [C('Buenos Aires Superior', 4)] },
      { side: 'L', secs: [C('Coronel Dulcídio Fan', 4)] },
      { side: 'L', level: 2, secs: [A('Coronel Dulcídio Red', 4)] },
    ],
    priceLevel: 1.1,
    note: 'Cada lado leva o nome da rua. Gramado sintético e teto retrátil.',
  },

  chapecoense: {
    shape: 'arena',
    n: 4,
    labels: NSLO,
    stands: [
      { side: 'O', secs: [C('Cadeira Oeste'), E('Cadeira Central'), { ...K('Camarotes'), w: 0.6 }, E('Cadeira Central'), C('Cadeira Oeste')] },
      { side: 'L', secs: [A('Arquibancada Leste', 4)] },
      { side: 'N', secs: [A('Arquibancada Norte', 3)] },
      { side: 'S', secs: [A('Arquibancada Sul', 2), V('Setor Visitante', 1)] },
    ],
    priceLevel: 0.85,
    aprox: true,
  },

  remo: {
    shape: 'oval',
    track: true,
    labels: NSLO,
    stands: [
      { side: 'N', secs: [A('Arquibancada Norte', 4)] },
      { side: 'S', secs: [A('Arquibancada Sul', 2), V('Setor Visitante', 2)] },
      { side: 'L', secs: [A('Arquibancada Leste', 4)] },
      { side: 'O', secs: [C('Cadeira Oeste'), E('Cadeira Central', 2), C('Cadeira Oeste')] },
      { side: 'O', level: 'cam', secs: [K('Camarotes', 3)] },
      { side: 'L', level: 2, secs: [A('Superior Leste', 4)] },
      { side: 'O', level: 2, secs: [C('Superior Oeste', 4)] },
    ],
    aprox: true,
    note: 'Pista de atletismo em volta do gramado.',
  },
};

/** Desenho genérico para um clube sem ficha. */
export const FALLBACK_STADIUM: StadiumDef = {
  shape: 'arena',
  n: 4,
  labels: NSLO,
  stands: [
    { side: 'O', secs: [C('Cadeira Oeste'), E('Cadeira Central'), { ...K('Camarotes'), w: 0.6 }, E('Cadeira Central'), C('Cadeira Oeste')] },
    { side: 'L', secs: [A('Arquibancada Leste', 4)] },
    { side: 'N', secs: [A('Arquibancada Norte', 3)] },
    { side: 'S', secs: [A('Arquibancada Sul', 2), V('Setor Visitante', 1)] },
  ],
  aprox: true,
};

/** Sedes neutras que já têm mapa (estádio de clube). */
const VENUE_ALIAS: Record<string, string> = { maracana: 'flamengo', mineirao: 'cruzeiro', 'fonte-nova': 'bahia' };
export const stadiumDefFor = (clubId: string): StadiumDef => STADIUMS[clubId] ?? STADIUMS[VENUE_ALIAS[clubId]] ?? FALLBACK_STADIUM;
