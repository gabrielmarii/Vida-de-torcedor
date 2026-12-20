// Torneios de verão, supercopas e amistosos de Datas FIFA. Nomes, sedes, estádios, meses e formatos são os
// reais (Supercopa da Espanha em Jidá, Supercopa da Itália em Riad, Community Shield em Wembley, Troféu Joan
// Gamper, Troféu Santiago Bernabéu, Audi Cup em anos ímpares...). Quem joga em cada edição, os resultados e
// as datas exatas dentro do mês são SIMULADOS (o jogo não conhece o sorteio real do ano que vem).

export type TourKind = 'single' | 'cup4';

export interface TourDef {
  id: string;
  name: string;
  short: string;
  emoji: string;
  kind: TourKind;
  /** a partir deste dia [mês, dia] */
  anchor: [number, number];
  /** dia da semana do jogo (ou da 1ª rodada no cup4): 0 = domingo */
  wd: number;
  /** horário em Brasília */
  time: [number, number];
  /** campo neutro (id em VENUES); sem isso, joga no estádio do mandante `host` */
  venue?: string;
  host?: string;
  /** possíveis participantes (o jogo sorteia por força) */
  pool: string[];
  /** cup4: sempre inclui estes */
  always?: string[];
  /** só em anos ímpares / pares */
  parity?: 'odd' | 'even';
  /** jogo único decidido nos pênaltis se empatar (finais de supercopa) */
  decisive?: boolean;
  tv: string[];
  note: string;
}

const EU_TV = ['ESPN', 'Disney+', 'CazéTV'];

export const TOURS: TourDef[] = [
  {
    id: 'supercopa-espanha', name: 'Supercopa da Espanha', short: 'Supercopa ESP', emoji: '🏆', kind: 'cup4', anchor: [1, 7], wd: 3, time: [14, 30],
    venue: 'king-abdullah', pool: ['real-madrid', 'barcelona', 'atletico-madrid', 'ath-bilbao', 'villarreal'], always: ['real-madrid', 'barcelona'], decisive: true, tv: EU_TV,
    note: 'Quatro clubes em semifinais e final, em janeiro, no King Abdullah Sports City (Jidá, Arábia Saudita), como nas últimas edições.',
  },
  {
    id: 'supercopa-italia', name: 'Supercopa da Itália', short: 'Supercopa ITA', emoji: '🏆', kind: 'cup4', anchor: [1, 2], wd: 5, time: [15, 0],
    venue: 'al-awwal', pool: ['inter', 'milan', 'juventus', 'napoli', 'atalanta', 'roma'], decisive: true, tv: EU_TV,
    note: 'Quatro clubes em semifinais e final, no começo de janeiro, em Riad (Arábia Saudita).',
  },
  {
    id: 'community-shield', name: 'Community Shield', short: 'Community Shield', emoji: '🛡️', kind: 'single', anchor: [8, 9], wd: 0, time: [12, 0],
    venue: 'wembley', pool: ['man-city', 'liverpool', 'arsenal', 'chelsea', 'man-united', 'tottenham', 'newcastle', 'aston-villa'], decisive: true, tv: ['ESPN', 'Disney+'],
    note: 'Campeão inglês contra o campeão da Copa da Inglaterra, em Wembley, na abertura da temporada europeia.',
  },
  {
    id: 'supercopa-alema', name: 'Supercopa da Alemanha', short: 'Supercopa ALE', emoji: '🏆', kind: 'single', anchor: [8, 15], wd: 6, time: [15, 30],
    host: 'bayern', pool: ['dortmund', 'leverkusen', 'leipzig', 'frankfurt'], decisive: true, tv: EU_TV,
    note: 'O campeão alemão recebe o campeão da Copa da Alemanha, no estádio do campeão (Allianz Arena).',
  },
  {
    id: 'supercopa-holanda', name: 'Supercopa da Holanda (Johan Cruijff Schaal)', short: 'Johan Cruijff Schaal', emoji: '🏆', kind: 'single', anchor: [8, 1], wd: 6, time: [13, 0],
    host: 'psv', pool: ['ajax'], decisive: true, tv: ['ESPN', 'Disney+'],
    note: 'Campeão holandês contra o campeão da Copa, no começo de agosto, no estádio do campeão (Philips Stadion).',
  },
  {
    id: 'joan-gamper', name: 'Troféu Joan Gamper', short: 'Troféu Gamper', emoji: '🔵🔴', kind: 'single', anchor: [8, 9], wd: 0, time: [15, 0],
    host: 'barcelona', pool: ['milan', 'roma', 'napoli', 'inter', 'juventus', 'psg', 'porto', 'benfica', 'sporting', 'ajax', 'marseille', 'monaco', 'newcastle', 'atalanta'], tv: EU_TV,
    note: 'Apresentação do Barcelona ao seu torcedor, em agosto, contra um convidado, no estádio do clube.',
  },
  {
    id: 'bernabeu', name: 'Troféu Santiago Bernabéu', short: 'Troféu Bernabéu', emoji: '⚪', kind: 'single', anchor: [8, 16], wd: 6, time: [15, 0],
    host: 'real-madrid', pool: ['milan', 'roma', 'napoli', 'inter', 'juventus', 'psg', 'porto', 'benfica', 'sporting', 'ajax', 'marseille', 'monaco', 'newcastle', 'atalanta'], tv: EU_TV,
    note: 'Amistoso de apresentação do Real Madrid, no Bernabéu, contra um convidado (formato tradicional do torneio).',
  },
  {
    id: 'audi-cup', name: 'Audi Cup', short: 'Audi Cup', emoji: '🔴', kind: 'cup4', anchor: [8, 1], wd: 5, time: [14, 30],
    venue: 'allianz-arena', pool: ['tottenham', 'atletico-madrid', 'milan', 'psg', 'man-city', 'chelsea', 'roma', 'napoli', 'liverpool', 'real-madrid'], always: ['bayern'], parity: 'odd', tv: EU_TV,
    note: 'Quatro clubes em semifinais, final e disputa do 3º lugar, na Allianz Arena, em Munique, em anos ímpares. O Bayern sempre participa.',
  },
];

export const tourById = (id?: string) => TOURS.find((t) => t.id === id);

/** Datas FIFA (amistosos de seleções). Mês e dia da 1ª sexta; a rodada dupla fecha na terça seguinte. */
export const FIFA_WINDOWS: { id: string; label: string; month: number; day: number; gender: 'm' | 'f' }[] = [
  { id: 'm-mar', label: 'Data FIFA de março', month: 3, day: 22, gender: 'm' },
  { id: 'm-jun', label: 'Data FIFA de junho', month: 6, day: 5, gender: 'm' },
  { id: 'm-set', label: 'Data FIFA de setembro', month: 9, day: 20, gender: 'm' },
  { id: 'm-out', label: 'Data FIFA de outubro', month: 10, day: 11, gender: 'm' },
  { id: 'm-nov', label: 'Data FIFA de novembro', month: 11, day: 8, gender: 'm' },
  { id: 'f-abr', label: 'Data FIFA feminina de abril', month: 4, day: 6, gender: 'f' },
  { id: 'f-out', label: 'Data FIFA feminina de outubro', month: 10, day: 19, gender: 'f' },
  { id: 'f-nov', label: 'Data FIFA feminina de novembro', month: 11, day: 23, gender: 'f' },
];

/** Estádio nacional real de cada seleção (id em VENUES). Seleções sem estádio daqui jogam em campo neutro. */
export const NATIONAL_STADIUM: Record<string, string[]> = {
  BRA: ['maracana', 'mineirao', 'neo-quimica', 'beira-rio', 'mane-garrincha', 'fonte-nova', 'castelao', 'arena-pernambuco'],
  ARG: ['mas-monumental'], URU: ['centenario'], PER: ['monumental-lima'], PAR: ['defensores-del-chaco'], CHI: ['nacional-santiago'], COL: ['metropolitano-barranquilla'],
  ESP: ['metropolitano', 'bernabeu', 'san-mames'], POR: ['estadio-da-luz', 'dragao'], FRA: ['stade-de-france'], ENG: ['wembley'], GER: ['olympiastadion-berlim', 'allianz-arena'],
  ITA: ['olimpico', 'san-siro-final'], NED: ['johan-cruyff-arena'], USA: ['metlife', 'hard-rock', 'camping-world', 'sofi'], MEX: ['azteca'], MAR: ['hassan-ii', 'moulay-abdellah', 'marrakech-estadio'],
  JPN: ['saitama-2002'], KSA: ['king-fahd', 'king-abdullah'],
};
/** Estádios de campo neutro para amistosos (com aeroporto e hospedagem no jogo). */
export const NEUTRAL_STADIUMS = ['metlife', 'hard-rock', 'camping-world', 'sofi', 'wembley', 'stade-de-france', 'bernabeu', 'olimpico'];
