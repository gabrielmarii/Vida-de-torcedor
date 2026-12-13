// UEFA Champions League (formato novo, desde 2024): fase de liga com 36 clubes
// (8 jogos cada), playoff (9º ao 24º), oitavas, quartas, semifinais e final
// única. Clubes e estádios são reais; calendário (compactado para caber na
// temporada do jogo), sorteio e resultados são SIMULADOS. Seu clube não joga:
// você acompanha pela TV ou viaja para ver os jogos.

import type { ClubDef } from './clubs';
import type { Venue } from './world';

const club = (id: string, name: string, short: string, cityId: string, stadium: string, capacity: number, colors: [string, string], strength: number, rivals: string[] = []): ClubDef =>
  ({ id, name, short, cityId, stadium, capacity, colors, strength, rivals });

/** Os outros 24 participantes (os 12 primeiros já estão em WORLD_CLUBS). */
export const CHAMPIONS_CLUBS: ClubDef[] = [
  club('benfica', 'Benfica', 'BEN', 'lisboa', 'Estádio da Luz', 64642, ['#e30613', '#ffffff'], 80, ['sporting']),
  club('sporting', 'Sporting', 'SCP', 'lisboa', 'José Alvalade', 50095, ['#00814b', '#ffffff'], 79, ['benfica']),
  club('porto', 'Porto', 'FCP', 'porto', 'Estádio do Dragão', 50033, ['#003893', '#ffffff'], 78),
  club('tottenham', 'Tottenham', 'TOT', 'londres', 'Tottenham Hotspur Stadium', 62850, ['#132257', '#ffffff'], 83, ['arsenal']),
  club('milan', 'Milan', 'MIL', 'milao', 'San Siro (Milan)', 75817, ['#fb090b', '#000000'], 82, ['inter']),
  club('roma', 'Roma', 'ROM', 'roma', 'Estádio Olímpico de Roma', 70634, ['#8e1f2f', '#f0bc42'], 79),
  club('ajax', 'Ajax', 'AJA', 'amsterda', 'Johan Cruyff Arena', 54990, ['#d2122e', '#ffffff'], 77),
  club('slavia', 'Slavia Praga', 'SLA', 'praga', 'Fortuna Arena', 19370, ['#d2122e', '#ffffff'], 70),
  club('man-united', 'Manchester United', 'MUN', 'manchester', 'Old Trafford', 74310, ['#da291c', '#fbe122'], 82, ['man-city', 'liverpool']),
  club('napoli', 'Napoli', 'NAP', 'napoles', 'Diego Armando Maradona', 54726, ['#12a0d7', '#ffffff'], 82),
  club('atalanta', 'Atalanta', 'ATA', 'bergamo', 'Gewiss Stadium', 24950, ['#1e71b8', '#000000'], 80),
  club('leverkusen', 'Bayer Leverkusen', 'B04', 'leverkusen', 'BayArena', 30210, ['#e32221', '#000000'], 82),
  club('leipzig', 'RB Leipzig', 'RBL', 'leipzig', 'Red Bull Arena', 47069, ['#dd0741', '#ffffff'], 78),
  club('frankfurt', 'Eintracht Frankfurt', 'SGE', 'frankfurt', 'Deutsche Bank Park', 58000, ['#e1000f', '#000000'], 74),
  club('psv', 'PSV Eindhoven', 'PSV', 'eindhoven', 'Philips Stadion', 35000, ['#ed1c24', '#ffffff'], 77),
  club('celtic', 'Celtic', 'CEL', 'glasgow', 'Celtic Park', 60411, ['#16844c', '#ffffff'], 70),
  club('newcastle', 'Newcastle', 'NEW', 'newcastle', "St James' Park", 52305, ['#241f20', '#ffffff'], 80),
  club('aston-villa', 'Aston Villa', 'AVL', 'birmingham', 'Villa Park', 42682, ['#670e36', '#95bfe5'], 79),
  club('marseille', 'Olympique de Marselha', 'OM', 'marselha', 'Stade Vélodrome', 67394, ['#2faee0', '#ffffff'], 77, ['psg']),
  club('monaco', 'Monaco', 'MON', 'monaco', 'Stade Louis II', 18523, ['#e30613', '#ffffff'], 74),
  club('villarreal', 'Villarreal', 'VIL', 'villarreal', 'Estadio de la Cerámica', 23500, ['#ffe667', '#005187'], 74),
  club('ath-bilbao', 'Athletic Bilbao', 'ATH', 'bilbao', 'San Mamés', 53289, ['#ee2523', '#ffffff'], 77),
  club('club-brugge', 'Club Brugge', 'BRU', 'bruges', 'Jan Breydel', 29062, ['#0065ad', '#000000'], 71),
  club('galatasaray', 'Galatasaray', 'GAL', 'istambul', 'Rams Park', 52280, ['#f9a01b', '#a90432'], 73),
];

/** Participantes do jogo (36): 12 de WORLD_CLUBS + os 24 acima. */
export const CHAMPIONS_FIELD: string[] = [
  'real-madrid', 'barcelona', 'atletico-madrid', 'bayern', 'dortmund', 'psg', 'man-city', 'liverpool', 'arsenal', 'chelsea', 'inter', 'juventus',
  ...CHAMPIONS_CLUBS.map((c) => c.id),
];

/** Cidades-sede sem voos no jogo (só cadastro; seus jogos ficam para a TV). */
export const CHAMPIONS_HOMES: [string, string, string, number, number][] = [
  ['napoles', 'Nápoles', 'Itália', 40.85, 14.27], ['bergamo', 'Bérgamo', 'Itália', 45.7, 9.67], ['leverkusen', 'Leverkusen', 'Alemanha', 51.03, 6.98],
  ['leipzig', 'Leipzig', 'Alemanha', 51.34, 12.37], ['frankfurt', 'Frankfurt', 'Alemanha', 50.11, 8.68], ['eindhoven', 'Eindhoven', 'Holanda', 51.44, 5.48],
  ['glasgow', 'Glasgow', 'Escócia', 55.86, -4.25], ['newcastle', 'Newcastle', 'Inglaterra', 54.98, -1.62], ['birmingham', 'Birmingham', 'Inglaterra', 52.48, -1.9],
  ['marselha', 'Marselha', 'França', 43.3, 5.37], ['monaco', 'Mônaco', 'Mônaco', 43.73, 7.42], ['villarreal', 'Villarreal', 'Espanha', 39.94, -0.1],
  ['bilbao', 'Bilbao', 'Espanha', 43.26, -2.93], ['bruges', 'Bruges', 'Bélgica', 51.21, 3.22], ['istambul', 'Istambul', 'Turquia', 41.01, 28.98],
];

/** Sedes possíveis da final (cidades com voos no jogo). */
export const CHAMPIONS_FINAL_VENUES: Record<string, Venue> = {
  wembley: { id: 'wembley', stadium: 'Estádio de Wembley', cityId: 'londres', capacity: 90000 },
  'allianz-arena': { id: 'allianz-arena', stadium: 'Allianz Arena', cityId: 'munique', capacity: 75024 },
  metropolitano: { id: 'metropolitano', stadium: 'Estádio Metropolitano', cityId: 'madri', capacity: 70460 },
  'san-siro-final': { id: 'san-siro-final', stadium: 'San Siro', cityId: 'milao', capacity: 75817 },
  'estadio-da-luz': { id: 'estadio-da-luz', stadium: 'Estádio da Luz', cityId: 'lisboa', capacity: 64642 },
  olimpico: { id: 'olimpico', stadium: 'Estádio Olímpico de Roma', cityId: 'roma', capacity: 70634 },
  'olympiastadion-berlim': { id: 'olympiastadion-berlim', stadium: 'Olympiastadion Berlin', cityId: 'berlim', capacity: 74475 },
  'stade-de-france': { id: 'stade-de-france', stadium: 'Stade de France', cityId: 'paris', capacity: 80698 },
};

export const CHAMPIONS = {
  id: 'champions' as const,
  name: 'Champions League',
  short: 'Champions',
  full: 'UEFA Champions League',
  emoji: '⭐',
  code: 'UCL',
  trophy: 'Taça da Champions League',
  /** Sede oficial já anunciada (o resto é sorteado pelo jogo). */
  knownFinals: { 2027: 'metropolitano' } as Record<number, string>,
  /** rodadas da fase de liga: [mês, dia] da terça-feira (jogos na terça e na quarta) */
  matchdays: [[2, 10], [2, 24], [3, 10], [3, 24], [4, 7], [4, 21], [5, 5], [5, 19]] as [number, number][],
  /** mata-mata em ida e volta: [mês, dia] da terça da ida (a volta é 7 dias depois) */
  ko: {
    Playoff: [6, 2],
    Oitavas: [7, 21],
    Quartas: [8, 18],
    Semifinal: [9, 15],
  } as Record<string, [number, number]>,
  /** final: sábado a partir desta data */
  finalDate: [10, 10] as [number, number],
  broadcast: ['ESPN', 'Disney+'],
  broadcastFinal: ['ESPN', 'Disney+', 'CazéTV'],
};

export const CHAMPIONS_KO_ORDER = ['Playoff', 'Oitavas', 'Quartas', 'Semifinal', 'Final'];
