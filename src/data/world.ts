// Torneios da FIFA: Copa Intercontinental (todo ano, em dezembro, no Catar) e
// Copa do Mundo de Clubes (de 4 em 4 anos). Clubes, estádios e formato são
// reais; força, resultados e campeões das outras confederações são SIMULADOS.
// O jogo tem uma edição extra em 2027 (primeira temporada, pedido do jogador,
// com o Corinthians convidado) e depois segue de 4 em 4 anos (2029, 2033...).
// Sede e datas ainda não são oficiais: o jogo usa os EUA (sede de 2025) em
// junho e julho, no formato de 32 clubes.

import type { ClubDef } from './clubs';
import { CHAMPIONS_FINAL_VENUES } from './champions';
import { EURO_VENUES } from './euro';
import { NATION_VENUES } from './nations';

export type Confed = 'UEFA' | 'CONMEBOL' | 'CONCACAF' | 'CAF' | 'AFC' | 'OFC';

const club = (id: string, name: string, short: string, cityId: string, stadium: string, capacity: number, colors: [string, string], strength: number, rivals: string[] = []): ClubDef =>
  ({ id, name, short, cityId, stadium, capacity, colors, strength, rivals });

/** Clubes de fora da América do Sul (só jogam os torneios da FIFA). */
export const WORLD_CLUBS: ClubDef[] = [
  // UEFA
  club('real-madrid', 'Real Madrid', 'RMA', 'madri', 'Santiago Bernabéu', 83186, ['#ffffff', '#febe10'], 90, ['atletico-madrid', 'barcelona']),
  club('barcelona', 'Barcelona', 'BAR', 'barcelona-esp', 'Spotify Camp Nou', 99354, ['#a50044', '#004d98'], 88, ['real-madrid']),
  club('atletico-madrid', 'Atlético de Madrid', 'ATM', 'madri', 'Metropolitano', 70460, ['#cb3524', '#ffffff'], 85, ['real-madrid']),
  club('bayern', 'Bayern de Munique', 'BAY', 'munique', 'Allianz Arena', 75024, ['#dc052d', '#ffffff'], 89, ['dortmund']),
  club('dortmund', 'Borussia Dortmund', 'BVB', 'dortmund', 'Signal Iduna Park', 81365, ['#fde100', '#000000'], 84, ['bayern']),
  club('psg', 'Paris Saint-Germain', 'PSG', 'paris', 'Parc des Princes', 47929, ['#004170', '#da291c'], 90),
  club('man-city', 'Manchester City', 'MCI', 'manchester', 'Etihad Stadium', 53400, ['#6cabdd', '#1c2c5b'], 88),
  club('liverpool', 'Liverpool', 'LIV', 'liverpool-ing', 'Anfield', 61276, ['#c8102e', '#00b2a9'], 88),
  club('arsenal', 'Arsenal', 'ARS', 'londres', 'Emirates Stadium', 60704, ['#ef0107', '#ffffff'], 88, ['chelsea']),
  club('chelsea', 'Chelsea', 'CHE', 'londres', 'Stamford Bridge', 40173, ['#034694', '#ffffff'], 86, ['arsenal']),
  club('inter', 'Inter de Milão', 'INT', 'milao', 'San Siro', 75817, ['#010e80', '#000000'], 86),
  club('juventus', 'Juventus', 'JUV', 'turim', 'Allianz Stadium (Turim)', 41507, ['#000000', '#ffffff'], 83),
  // CONCACAF
  club('toluca', 'Toluca', 'TOL', 'toluca', 'Nemesio Díez', 30000, ['#d8232a', '#ffffff'], 76),
  club('cruz-azul', 'Cruz Azul', 'CAZ', 'cidade-do-mexico', 'Ciudad de los Deportes', 33000, ['#1d4fa3', '#ffffff'], 75),
  club('monterrey', 'Monterrey', 'MTY', 'monterrey', 'Estadio BBVA', 53500, ['#0b2a6b', '#ffffff'], 75),
  club('seattle', 'Seattle Sounders', 'SEA', 'seattle', 'Lumen Field', 68740, ['#5d9741', '#005595'], 71),
  club('inter-miami', 'Inter Miami', 'MIA', 'miami', 'Chase Stadium', 21550, ['#f7b5cd', '#231f20'], 74),
  // CAF
  club('al-ahly', 'Al Ahly', 'AHL', 'cairo', 'Estádio Internacional do Cairo', 75000, ['#d8232a', '#ffffff'], 74),
  club('pyramids', 'Pyramids', 'PYR', 'cairo', 'Estádio 30 de Junho', 30000, ['#0b2a6b', '#ffffff'], 72),
  club('sundowns', 'Mamelodi Sundowns', 'MSU', 'pretoria', 'Loftus Versfeld', 51762, ['#f6c400', '#0b8a3a'], 74),
  club('esperance', 'Espérance de Tunis', 'EDT', 'tunis', 'Estádio de Radès', 60000, ['#d8232a', '#f6c400'], 71),
  // AFC
  club('al-hilal', 'Al-Hilal', 'HIL', 'riad', 'Kingdom Arena', 26000, ['#1d4fa3', '#ffffff'], 79),
  club('al-ahli-sa', 'Al-Ahli', 'AHS', 'jeddah', 'King Abdullah Sports City', 62345, ['#0b8a3a', '#ffffff'], 77),
  club('urawa', 'Urawa Red Diamonds', 'URA', 'saitama', 'Saitama Stadium 2002', 63700, ['#d8232a', '#111111'], 71),
  club('ulsan', 'Ulsan HD', 'ULS', 'ulsan', 'Munsu Football Stadium', 37897, ['#1d4fa3', '#f6c400'], 70),
  // OFC
  club('auckland-city', 'Auckland City', 'AKL', 'auckland', 'Kiwitea Street', 3500, ['#1d4fa3', '#ffffff'], 56),
];

export const CONFED_OF: Record<string, Confed> = {
  'real-madrid': 'UEFA', barcelona: 'UEFA', 'atletico-madrid': 'UEFA', bayern: 'UEFA', dortmund: 'UEFA', psg: 'UEFA', 'man-city': 'UEFA', liverpool: 'UEFA', arsenal: 'UEFA', chelsea: 'UEFA', inter: 'UEFA', juventus: 'UEFA',
  toluca: 'CONCACAF', 'cruz-azul': 'CONCACAF', monterrey: 'CONCACAF', seattle: 'CONCACAF', 'inter-miami': 'CONCACAF',
  'al-ahly': 'CAF', pyramids: 'CAF', sundowns: 'CAF', esperance: 'CAF',
  'al-hilal': 'AFC', 'al-ahli-sa': 'AFC', urawa: 'AFC', ulsan: 'AFC',
  'auckland-city': 'OFC',
};
/** Confederação do clube (todo clube fora da lista é sul-americano). */
export const confedOf = (clubId: string): Confed => CONFED_OF[clubId] ?? 'CONMEBOL';

// ---------- Estádios neutros ----------

export interface Venue { id: string; stadium: string; cityId: string; capacity: number }

export const VENUES: Record<string, Venue> = {
  ...CHAMPIONS_FINAL_VENUES,
  ...EURO_VENUES,
  ...NATION_VENUES,
  'jassim-bin-hamad': { id: 'jassim-bin-hamad', stadium: 'Estádio Jassim bin Hamad (Al Sadd)', cityId: 'doha', capacity: 12946 },
  'ahmad-bin-ali': { id: 'ahmad-bin-ali', stadium: 'Estádio Ahmad bin Ali (Al Rayyan)', cityId: 'doha', capacity: 45032 },
  metlife: { id: 'metlife', stadium: 'MetLife Stadium (East Rutherford)', cityId: 'nova-york', capacity: 82500 },
  'hard-rock': { id: 'hard-rock', stadium: 'Hard Rock Stadium', cityId: 'miami', capacity: 64767 },
  'camping-world': { id: 'camping-world', stadium: 'Camping World Stadium', cityId: 'orlando', capacity: 60219 },
  'inter-co': { id: 'inter-co', stadium: 'Inter&Co Stadium', cityId: 'orlando', capacity: 25500 },
  // supercopas, torneios de verão e Datas FIFA (estádios reais)
  'al-awwal': { id: 'al-awwal', stadium: 'Al-Awwal Park (Riad)', cityId: 'riad', capacity: 25000 },
  'johan-cruyff-arena': { id: 'johan-cruyff-arena', stadium: 'Johan Cruyff Arena', cityId: 'amsterda', capacity: 54990 },
  azteca: { id: 'azteca', stadium: 'Estadio Ciudad de México (Azteca)', cityId: 'cidade-do-mexico', capacity: 83264 },
  'saitama-2002': { id: 'saitama-2002', stadium: 'Saitama Stadium 2002', cityId: 'saitama', capacity: 63700 },
  // sedes de finais únicas (Copa do Brasil, Libertadores e Sul-Americana)
  pacaembu: { id: 'pacaembu', stadium: 'Estádio do Pacaembu', cityId: 'sao-paulo', capacity: 40000 },
  maracana: { id: 'maracana', stadium: 'Maracanã', cityId: 'rio', capacity: 78838 },
  'mane-garrincha': { id: 'mane-garrincha', stadium: 'Arena BRB Mané Garrincha', cityId: 'brasilia', capacity: 72788 },
  mineirao: { id: 'mineirao', stadium: 'Mineirão', cityId: 'belo-horizonte', capacity: 61846 },
  'fonte-nova': { id: 'fonte-nova', stadium: 'Arena Fonte Nova', cityId: 'salvador', capacity: 47907 },
  castelao: { id: 'castelao', stadium: 'Arena Castelão', cityId: 'fortaleza', capacity: 57876 },
  'arena-amazonia': { id: 'arena-amazonia', stadium: 'Arena da Amazônia', cityId: 'manaus', capacity: 44000 },
  centenario: { id: 'centenario', stadium: 'Estadio Centenario', cityId: 'montevideu', capacity: 60235 },
  'mas-monumental': { id: 'mas-monumental', stadium: 'Estadio Más Monumental', cityId: 'buenos-aires', capacity: 85018 },
  'monumental-lima': { id: 'monumental-lima', stadium: 'Estadio Monumental (Lima)', cityId: 'lima', capacity: 80093 },
  'defensores-del-chaco': { id: 'defensores-del-chaco', stadium: 'Estadio Defensores del Chaco', cityId: 'assuncao', capacity: 42354 },
  'nacional-santiago': { id: 'nacional-santiago', stadium: 'Estadio Nacional (Santiago)', cityId: 'santiago', capacity: 48665 },
  'madre-de-ciudades': { id: 'madre-de-ciudades', stadium: 'Estadio Único Madre de Ciudades', cityId: 'santiago-del-estero', capacity: 30000 },
  tahuichi: { id: 'tahuichi', stadium: 'Estadio Ramón Tahuichi Aguilera', cityId: 'santa-cruz-bol', capacity: 38500 },
  'metropolitano-barranquilla': { id: 'metropolitano-barranquilla', stadium: 'Estadio Metropolitano Roberto Meléndez', cityId: 'barranquilla', capacity: 46692 },
};

// ---------- Copa Intercontinental ----------
// Formato real (desde 2024): Dérbi das Américas (campeão da Libertadores x
// campeão da Concacaf), Copa Challenger (vencedor x campeão do playoff
// África-Ásia-Pacífico) e final contra o campeão da Champions League.
// Datas e estádios seguem a edição de 2026 (Catar); horários em Brasília.

export const INTERCONTINENTAL = {
  name: 'Intercontinental',
  full: 'Copa Intercontinental da FIFA',
  emoji: '🌍',
  code: 'ITC',
  stages: [
    { stage: 'Dérbi das Américas', venue: 'jassim-bin-hamad', dayOffset: 0, hour: 14 },
    { stage: 'Copa Challenger', venue: 'jassim-bin-hamad', dayOffset: 3, hour: 14 },
    { stage: 'Final', venue: 'ahmad-bin-ali', dayOffset: 7, hour: 13 },
  ],
  /** quarta-feira a partir desta data (mês, dia) */
  start: [12, 8] as [number, number],
  pools: {
    concacaf: ['toluca', 'cruz-azul', 'monterrey', 'seattle', 'inter-miami'],
    challenger: ['sundowns', 'al-ahly', 'pyramids', 'esperance', 'al-hilal', 'al-ahli-sa', 'urawa', 'ulsan'],
    uefa: ['psg', 'real-madrid', 'bayern', 'man-city', 'liverpool', 'arsenal', 'barcelona', 'inter', 'chelsea', 'atletico-madrid', 'dortmund', 'juventus'],
  },
};

// ---------- Copa do Mundo de Clubes ----------
// 32 clubes (formato de 2025): 8 grupos de 4, os 2 primeiros às oitavas;
// mata-mata em jogo único até a final. De 4 em 4 anos.

export const MUNDIAL = {
  name: 'Mundial de Clubes',
  full: 'Copa do Mundo de Clubes da FIFA',
  emoji: '🌐',
  code: 'CWC',
  firstEdition: 2025,
  every: 4,
  /** edições fora do ciclo de 4 anos (só no jogo) */
  extraEditions: [2027],
  /** vaga de convite por edição (fora do ranking) */
  invited: { 2027: 'corinthians' } as Record<number, string>,
  host: 'Estados Unidos',
  /** abertura (mês, dia) e quantos dias até a final */
  start: [6, 15] as [number, number],
  venues: ['metlife', 'hard-rock', 'camping-world', 'inter-co'],
  finalVenue: 'metlife',
  /** vagas por confederação (sem contar a do país-sede) */
  slots: { UEFA: 12, CONMEBOL: 6, CONCACAF: 4, CAF: 4, AFC: 4, OFC: 1 } as Record<Confed, number>,
  hostClub: 'inter-miami',
  /** campeões da Libertadores antes do jogo começar (reais) */
  realLibChampions: { 2023: 'fluminense', 2024: 'botafogo', 2025: 'flamengo', 2026: 'palmeiras' } as Record<number, string>,
  /** pontos de ranking da Conmebol já somados nas edições reais (2025 e 2026) */
  seedRanking: { palmeiras: 52, flamengo: 46, estudiantes: 30, racing: 22, ldu: 22, river: 16, 'sao-paulo': 14, velez: 12, botafogo: 10, internacional: 10, 'atletico-mg': 8, 'cerro-porteno': 8 } as Record<string, number>,
};

export const isMundialYear = (season: number) => MUNDIAL.extraEditions.includes(season) || (season >= MUNDIAL.firstEdition && (season - MUNDIAL.firstEdition) % MUNDIAL.every === 0);
export const nextMundialYear = (season: number) => {
  let y = season;
  while (!isMundialYear(y)) y++;
  return y;
};

export const isWorldComp = (comp: string): comp is 'intercontinental' | 'mundial' => comp === 'intercontinental' || comp === 'mundial';
