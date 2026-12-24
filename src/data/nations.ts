// Seleções: Copa do Mundo masculina, Copa do Mundo Feminina, Copa América e
// futebol olímpico (masculino e feminino). Datas, sedes e estádios seguem o
// calendário oficial quando a entidade já confirmou (marcado em `real`).
// O resto é SIMULADO: classificados, sorteio dos grupos, resultados e elencos.
// O jogador é só torcedor: acompanha o Brasil pela TV, no estádio ou viajando.

import type { ClubDef } from './clubs';
import type { Confed } from './world';
import type { City } from './cities';
import type { Venue } from './world';
import { EXTRA_EDITIONS } from './nationsExtra';

export type CupId = 'copa-mundo' | 'copa-feminina' | 'copa-america' | 'olimp-m' | 'olimp-f' | 'eurocopa' | 'copa-africana' | 'copa-ouro' | 'mundial-sub20' | 'mundial-sub17' | 'copa-asia' | 'euro-feminina' | SelId;
/** Seletivas e Liga das Nações: atravessam temporadas, sem edição em EDITIONS (engine/seletivas.ts). */
export type SelId = 'eliminatorias' | 'elim-europa' | 'nations-league';
export const SEL_IDS: SelId[] = ['eliminatorias', 'elim-europa', 'nations-league'];
export const isSelId = (c?: string): c is SelId => (SEL_IDS as (string | undefined)[]).includes(c);
/** Id do tema visual (fundo, cartaz, trilha): as duas Olimpíadas dividem o mesmo. */
export type CupTheme = 'copa-mundo' | 'copa-feminina' | 'copa-america' | 'olimpiadas';
export const cupTheme = (c: CupId): CupTheme => {
  switch (c) {
    case 'olimp-m': case 'olimp-f': return 'olimpiadas';
    case 'eurocopa': case 'copa-africana': case 'copa-ouro': case 'copa-asia': case 'nations-league': return 'copa-america';
    case 'mundial-sub20': case 'mundial-sub17': case 'eliminatorias': case 'elim-europa': return 'copa-mundo';
    case 'euro-feminina': return 'copa-feminina';
    default: return c;
  }
};

export type Gender = 'm' | 'f';
type Row = [code: string, name: string, flag: string, confed: Confed, men: number, women: number, c1: string, c2: string, capital: string, lat: number, lon: number];

/** [código, nome, bandeira, confederação, força masc., força fem. (0 = sem time), cores, capital]. Forças SIMULADAS. */
const ROWS: Row[] = [
  ['BRA', 'Brasil', '🇧🇷', 'CONMEBOL', 86, 80, '#f6c400', '#0b8a3a', 'Brasília', -15.79, -47.88],
  ['ARG', 'Argentina', '🇦🇷', 'CONMEBOL', 90, 67, '#74acdf', '#ffffff', 'Buenos Aires', -34.6, -58.38],
  ['URU', 'Uruguai', '🇺🇾', 'CONMEBOL', 83, 54, '#5aa7e0', '#111111', 'Montevidéu', -34.9, -56.16],
  ['COL', 'Colômbia', '🇨🇴', 'CONMEBOL', 82, 74, '#fcd116', '#003893', 'Bogotá', 4.71, -74.07],
  ['ECU', 'Equador', '🇪🇨', 'CONMEBOL', 77, 56, '#ffd100', '#034ea2', 'Quito', -0.18, -78.47],
  ['PAR', 'Paraguai', '🇵🇾', 'CONMEBOL', 72, 52, '#d52b1e', '#0038a8', 'Assunção', -25.26, -57.58],
  ['PER', 'Peru', '🇵🇪', 'CONMEBOL', 68, 52, '#d91023', '#ffffff', 'Lima', -12.05, -77.04],
  ['CHI', 'Chile', '🇨🇱', 'CONMEBOL', 68, 60, '#d52b1e', '#0039a6', 'Santiago', -33.45, -70.67],
  ['VEN', 'Venezuela', '🇻🇪', 'CONMEBOL', 66, 58, '#7a1f3d', '#f6c400', 'Caracas', 10.48, -66.9],
  ['BOL', 'Bolívia', '🇧🇴', 'CONMEBOL', 60, 0, '#007934', '#d52b1e', 'La Paz', -16.5, -68.15],
  ['ESP', 'Espanha', '🇪🇸', 'UEFA', 91, 90, '#c60b1e', '#f1bf00', 'Madri', 40.42, -3.7],
  ['POR', 'Portugal', '🇵🇹', 'UEFA', 87, 68, '#aa151b', '#046a38', 'Lisboa', 38.72, -9.14],
  ['FRA', 'França', '🇫🇷', 'UEFA', 90, 82, '#0b2a6b', '#ffffff', 'Paris', 48.86, 2.35],
  ['ENG', 'Inglaterra', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'UEFA', 88, 86, '#ffffff', '#cf081f', 'Londres', 51.51, -0.13],
  ['NED', 'Holanda', '🇳🇱', 'UEFA', 85, 80, '#f36c21', '#ffffff', 'Amsterdã', 52.37, 4.9],
  ['GER', 'Alemanha', '🇩🇪', 'UEFA', 85, 84, '#ffffff', '#111111', 'Berlim', 52.52, 13.4],
  ['BEL', 'Bélgica', '🇧🇪', 'UEFA', 80, 68, '#e30613', '#111111', 'Bruxelas', 50.85, 4.35],
  ['CRO', 'Croácia', '🇭🇷', 'UEFA', 80, 0, '#ffffff', '#d52b1e', 'Zagreb', 45.81, 15.98],
  ['ITA', 'Itália', '🇮🇹', 'UEFA', 82, 75, '#0b5fb0', '#ffffff', 'Roma', 41.9, 12.5],
  ['SUI', 'Suíça', '🇨🇭', 'UEFA', 77, 70, '#d52b1e', '#ffffff', 'Berna', 46.95, 7.45],
  ['DEN', 'Dinamarca', '🇩🇰', 'UEFA', 77, 73, '#c8102e', '#ffffff', 'Copenhague', 55.68, 12.57],
  ['AUT', 'Áustria', '🇦🇹', 'UEFA', 75, 70, '#ed2939', '#ffffff', 'Viena', 48.21, 16.37],
  ['NOR', 'Noruega', '🇳🇴', 'UEFA', 78, 77, '#ba0c2f', '#00205b', 'Oslo', 59.91, 10.75],
  ['TUR', 'Turquia', '🇹🇷', 'UEFA', 75, 0, '#e30a17', '#ffffff', 'Ancara', 39.93, 32.86],
  ['SWE', 'Suécia', '🇸🇪', 'UEFA', 72, 82, '#006aa7', '#fecc00', 'Estocolmo', 59.33, 18.07],
  ['POL', 'Polônia', '🇵🇱', 'UEFA', 72, 66, '#ffffff', '#dc143c', 'Varsóvia', 52.23, 21.01],
  ['SCO', 'Escócia', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', 'UEFA', 70, 66, '#0b2a6b', '#ffffff', 'Edimburgo', 55.95, -3.19],
  ['ISL', 'Islândia', '🇮🇸', 'UEFA', 64, 68, '#02529c', '#dc1e35', 'Reykjavik', 64.15, -21.94],
  ['MAR', 'Marrocos', '🇲🇦', 'CAF', 82, 66, '#c1272d', '#006233', 'Rabat', 34.02, -6.84],
  ['SEN', 'Senegal', '🇸🇳', 'CAF', 77, 0, '#00853f', '#fdef42', 'Dacar', 14.72, -17.47],
  ['EGY', 'Egito', '🇪🇬', 'CAF', 72, 0, '#ce1126', '#ffffff', 'Cairo', 30.04, 31.24],
  ['NGA', 'Nigéria', '🇳🇬', 'CAF', 72, 71, '#008751', '#ffffff', 'Abuja', 9.08, 7.4],
  ['ALG', 'Argélia', '🇩🇿', 'CAF', 72, 0, '#006233', '#ffffff', 'Argel', 36.75, 3.06],
  ['CIV', 'Costa do Marfim', '🇨🇮', 'CAF', 74, 0, '#f77f00', '#009e60', 'Yamoussoukro', 6.82, -5.28],
  ['TUN', 'Tunísia', '🇹🇳', 'CAF', 70, 0, '#e70013', '#ffffff', 'Túnis', 36.81, 10.18],
  ['GHA', 'Gana', '🇬🇭', 'CAF', 70, 0, '#ffffff', '#111111', 'Acra', 5.6, -0.19],
  ['RSA', 'África do Sul', '🇿🇦', 'CAF', 62, 63, '#ffb612', '#007749', 'Pretória', -25.75, 28.19],
  ['COD', 'RD Congo', '🇨🇩', 'CAF', 64, 0, '#007fff', '#ce1021', 'Kinshasa', -4.44, 15.27],
  ['ZAM', 'Zâmbia', '🇿🇲', 'CAF', 60, 66, '#198a00', '#ef7d00', 'Lusaka', -15.39, 28.32],
  ['JPN', 'Japão', '🇯🇵', 'AFC', 78, 79, '#0b2a6b', '#ffffff', 'Tóquio', 35.68, 139.69],
  ['KOR', 'Coreia do Sul', '🇰🇷', 'AFC', 75, 72, '#c60c30', '#ffffff', 'Seul', 37.57, 126.98],
  ['AUS', 'Austrália', '🇦🇺', 'AFC', 72, 77, '#ffcd00', '#00843d', 'Camberra', -35.28, 149.13],
  ['IRN', 'Irã', '🇮🇷', 'AFC', 72, 0, '#ffffff', '#da0000', 'Teerã', 35.69, 51.39],
  ['KSA', 'Arábia Saudita', '🇸🇦', 'AFC', 66, 0, '#006c35', '#ffffff', 'Riad', 24.71, 46.68],
  ['UZB', 'Uzbequistão', '🇺🇿', 'AFC', 64, 52, '#1eb53a', '#0099b5', 'Tashkent', 41.3, 69.24],
  ['JOR', 'Jordânia', '🇯🇴', 'AFC', 62, 0, '#ce1126', '#007a3d', 'Amã', 31.95, 35.93],
  ['QAT', 'Catar', '🇶🇦', 'AFC', 62, 0, '#8a1538', '#ffffff', 'Doha', 25.29, 51.53],
  ['CHN', 'China', '🇨🇳', 'AFC', 62, 71, '#de2910', '#ffde00', 'Pequim', 39.9, 116.4],
  ['USA', 'Estados Unidos', '🇺🇸', 'CONCACAF', 76, 85, '#0a3161', '#b31942', 'Washington', 38.9, -77.04],
  ['MEX', 'México', '🇲🇽', 'CONCACAF', 76, 68, '#006847', '#ce1126', 'Cidade do México', 19.43, -99.13],
  ['CAN', 'Canadá', '🇨🇦', 'CONCACAF', 72, 78, '#d52b1e', '#ffffff', 'Ottawa', 45.42, -75.7],
  ['PAN', 'Panamá', '🇵🇦', 'CONCACAF', 64, 55, '#d21034', '#005293', 'Cidade do Panamá', 8.98, -79.52],
  ['CRC', 'Costa Rica', '🇨🇷', 'CONCACAF', 62, 58, '#002b7f', '#ce1126', 'San José', 9.93, -84.08],
  ['JAM', 'Jamaica', '🇯🇲', 'CONCACAF', 60, 58, '#fed100', '#009b3a', 'Kingston', 17.97, -76.79],
  ['HAI', 'Haiti', '🇭🇹', 'CONCACAF', 56, 56, '#00209f', '#d21034', 'Porto Príncipe', 18.54, -72.34],
  ['NZL', 'Nova Zelândia', '🇳🇿', 'OFC', 55, 62, '#111111', '#ffffff', 'Wellington', -41.29, 174.78],
  // seleções que entraram com a Eurocopa, a Copa Africana, a Copa Ouro e os Mundiais de base (só masculino)
  ['CZE', 'Tchéquia', '🇨🇿', 'UEFA', 72, 0, '#d7141a', '#11457e', 'Praga', 50.08, 14.44],
  ['SRB', 'Sérvia', '🇷🇸', 'UEFA', 74, 0, '#c6363c', '#0c4076', 'Belgrado', 44.79, 20.45],
  ['HUN', 'Hungria', '🇭🇺', 'UEFA', 72, 0, '#cd2a3e', '#436f4d', 'Budapeste', 47.5, 19.04],
  ['UKR', 'Ucrânia', '🇺🇦', 'UEFA', 73, 0, '#0057b7', '#ffd700', 'Kiev', 50.45, 30.52],
  ['ROU', 'Romênia', '🇷🇴', 'UEFA', 68, 0, '#002b7f', '#fcd116', 'Bucareste', 44.43, 26.1],
  ['SVK', 'Eslováquia', '🇸🇰', 'UEFA', 66, 0, '#0b4ea2', '#ee1c25', 'Bratislava', 48.15, 17.11],
  ['SVN', 'Eslovênia', '🇸🇮', 'UEFA', 65, 0, '#005ce6', '#ffffff', 'Liubliana', 46.06, 14.51],
  ['ALB', 'Albânia', '🇦🇱', 'UEFA', 65, 0, '#e41e20', '#111111', 'Tirana', 41.33, 19.82],
  ['GEO', 'Geórgia', '🇬🇪', 'UEFA', 64, 0, '#ffffff', '#e8112d', 'Tbilisi', 41.72, 44.79],
  ['WAL', 'País de Gales', '🏴󠁧󠁢󠁷󠁬󠁳󠁿', 'UEFA', 66, 0, '#d52b1e', '#ffffff', 'Cardiff', 51.48, -3.18],
  ['IRL', 'Irlanda', '🇮🇪', 'UEFA', 64, 0, '#169b62', '#ff883e', 'Dublin', 53.35, -6.26],
  ['CMR', 'Camarões', '🇨🇲', 'CAF', 73, 0, '#007a5e', '#ce1126', 'Yaoundé', 3.87, 11.52],
  ['MLI', 'Mali', '🇲🇱', 'CAF', 68, 0, '#14b53a', '#fcd116', 'Bamaco', 12.64, -8.0],
  ['BFA', 'Burkina Faso', '🇧🇫', 'CAF', 64, 0, '#ef2b2d', '#009e49', 'Uagadugu', 12.37, -1.52],
  ['GAB', 'Gabão', '🇬🇦', 'CAF', 62, 0, '#009e60', '#fcd116', 'Libreville', 0.39, 9.45],
  ['ANG', 'Angola', '🇦🇴', 'CAF', 62, 0, '#cc092f', '#111111', 'Luanda', -8.84, 13.23],
  ['GUI', 'Guiné', '🇬🇳', 'CAF', 62, 0, '#ce1126', '#fcd116', 'Conacri', 9.64, -13.58],
  ['CPV', 'Cabo Verde', '🇨🇻', 'CAF', 62, 0, '#003893', '#cf2027', 'Praia', 14.93, -23.51],
  ['BEN', 'Benin', '🇧🇯', 'CAF', 60, 0, '#008751', '#fcd116', 'Porto Novo', 6.5, 2.6],
  ['ZIM', 'Zimbábue', '🇿🇼', 'CAF', 56, 0, '#006400', '#ffd200', 'Harare', -17.83, 31.05],
  ['MOZ', 'Moçambique', '🇲🇿', 'CAF', 56, 0, '#007168', '#fce100', 'Maputo', -25.97, 32.57],
  ['UGA', 'Uganda', '🇺🇬', 'CAF', 58, 0, '#fcdc04', '#111111', 'Kampala', 0.35, 32.58],
  ['KEN', 'Quênia', '🇰🇪', 'CAF', 58, 0, '#bb0000', '#006600', 'Nairóbi', -1.29, 36.82],
  ['TAN', 'Tanzânia', '🇹🇿', 'CAF', 58, 0, '#1eb53a', '#00a3dd', 'Dodoma', -6.16, 35.75],
  ['HON', 'Honduras', '🇭🇳', 'CONCACAF', 62, 0, '#0073cf', '#ffffff', 'Tegucigalpa', 14.07, -87.19],
  ['SLV', 'El Salvador', '🇸🇻', 'CONCACAF', 60, 0, '#0f47af', '#ffffff', 'San Salvador', 13.69, -89.19],
  ['GUA', 'Guatemala', '🇬🇹', 'CONCACAF', 60, 0, '#4997d0', '#ffffff', 'Cidade da Guatemala', 14.63, -90.51],
  ['CUW', 'Curaçao', '🇨🇼', 'CONCACAF', 60, 0, '#002b7f', '#f9e814', 'Willemstad', 12.11, -68.93],
  ['TRI', 'Trinidad e Tobago', '🇹🇹', 'CONCACAF', 56, 0, '#ce1126', '#111111', 'Port of Spain', 10.66, -61.51],
  // seleções que entraram com a Nations League, as Eliminatórias europeias e a Copa da Ásia (só masculino)
  ['GRE', 'Grécia', '🇬🇷', 'UEFA', 74, 0, '#0d5eaf', '#ffffff', 'Atenas', 37.98, 23.73],
  ['NIR', 'Irlanda do Norte', '🇬🇧', 'UEFA', 66, 0, '#00843d', '#ffffff', 'Belfast', 54.6, -5.93],
  ['KOS', 'Kosovo', '🇽🇰', 'UEFA', 66, 0, '#244aa5', '#d0a650', 'Pristina', 42.66, 21.17],
  ['BIH', 'Bósnia e Herzegovina', '🇧🇦', 'UEFA', 67, 0, '#002f6c', '#fecb00', 'Sarajevo', 43.86, 18.41],
  ['MKD', 'Macedônia do Norte', '🇲🇰', 'UEFA', 64, 0, '#d20000', '#ffe600', 'Skopje', 41.99, 21.43],
  ['ISR', 'Israel', '🇮🇱', 'UEFA', 65, 0, '#0038b8', '#ffffff', 'Jerusalém', 31.77, 35.21],
  ['FIN', 'Finlândia', '🇫🇮', 'UEFA', 64, 0, '#ffffff', '#003580', 'Helsinque', 60.17, 24.94],
  ['IRQ', 'Iraque', '🇮🇶', 'AFC', 64, 0, '#007a3d', '#ffffff', 'Bagdá', 33.31, 44.36],
  ['UAE', 'Emirados Árabes', '🇦🇪', 'AFC', 63, 0, '#ffffff', '#ff0000', 'Abu Dhabi', 24.45, 54.38],
  ['OMA', 'Omã', '🇴🇲', 'AFC', 59, 0, '#db161b', '#008000', 'Mascate', 23.59, 58.41],
  ['BHR', 'Bahrein', '🇧🇭', 'AFC', 58, 0, '#ce1126', '#ffffff', 'Manama', 26.23, 50.59],
  ['PRK', 'Coreia do Norte', '🇰🇵', 'AFC', 56, 0, '#ed1c27', '#024fa2', 'Pyongyang', 39.04, 125.76],
  ['KGZ', 'Quirguistão', '🇰🇬', 'AFC', 55, 0, '#e8112d', '#ffef00', 'Bishkek', 42.87, 74.59],
  ['PLE', 'Palestina', '🇵🇸', 'AFC', 57, 0, '#ce1126', '#007a3d', 'Ramallah', 31.9, 35.2],
  ['SYR', 'Síria', '🇸🇾', 'AFC', 57, 0, '#007a3d', '#ffffff', 'Damasco', 33.51, 36.29],
  ['KUW', 'Kuwait', '🇰🇼', 'AFC', 54, 0, '#007a3d', '#ffffff', 'Cidade do Kuwait', 29.38, 47.99],
  ['TJK', 'Tajiquistão', '🇹🇯', 'AFC', 55, 0, '#cc0000', '#006600', 'Duchambe', 38.56, 68.79],
  ['SGP', 'Singapura', '🇸🇬', 'AFC', 50, 0, '#ed2939', '#ffffff', 'Singapura', 1.35, 103.82],
  ['VIE', 'Vietnã', '🇻🇳', 'AFC', 55, 0, '#da251d', '#ffff00', 'Hanói', 21.03, 105.85],
  ['YEM', 'Iêmen', '🇾🇪', 'AFC', 50, 0, '#ce1126', '#111111', 'Sanaa', 15.37, 44.19],
  ['THA', 'Tailândia', '🇹🇭', 'AFC', 56, 0, '#241d4f', '#ed1c24', 'Bangkok', 13.76, 100.5],
  ['IDN', 'Indonésia', '🇮🇩', 'AFC', 58, 0, '#ce1126', '#ffffff', 'Jacarta', -6.21, 106.85],
];

/** Estádio nacional na capital: nome e capacidade reais (os demais ficam como "Estádio Nacional"). */
const NATIONAL_NAMES: Record<string, [string, number]> = {
  BOL: ['Hernando Siles', 41143], ECU: ['Rodrigo Paz Delgado', 41575], VEN: ['Olímpico de la UCV', 23940],
  BEL: ['Rei Balduíno', 50093], CRO: ['Maksimir', 24851], SUI: ['Wankdorf', 31500], DEN: ['Parken', 38065], AUT: ['Ernst Happel', 50865], NOR: ['Ullevaal', 28000], SWE: ['Strawberry Arena', 50000],
  POL: ['PGE Narodowy', 58580], TUR: ['Eryaman', 20560], CZE: ['epet ARENA', 18944], SRB: ['Rajko Mitić', 51755], HUN: ['Puskás Aréna', 67215], UKR: ['Olímpico de Kiev', 70050], ROU: ['Arena Națională', 55634],
  SVK: ['Tehelné pole', 22500], SVN: ['Stožice', 16038], GEO: ['Boris Paichadze', 54202], GRE: ['Olímpico de Atenas', 69618], NIR: ['Windsor Park', 18500], KOS: ['Fadil Vokrri', 13500], BIH: ['Asim Ferhatović Hase', 34500],
  MKD: ['Toše Proeski', 33460], ISR: ['Teddy', 31733], FIN: ['Olímpico de Helsinque', 36200], ISL: ['Laugardalsvöllur', 9800],
};
/** Capitais altas: o visitante de baixo sofre (mesma regra da Libertadores). */
const ALTITUDE: Record<string, number> = { BOL: 3640, ECU: 2850, COL: 2640 };

const maleId = (code: string) => `sel-${code.toLowerCase()}`;
const femaleId = (code: string) => `sel-${code.toLowerCase()}-f`;
export const nationId = (code: string, g: Gender) => (g === 'm' ? maleId(code) : femaleId(code));
export const BRA_M = maleId('BRA');
export const BRA_F = femaleId('BRA');
export const isNationId = (id: string) => id.startsWith('sel-');
export const isBrazilTeam = (id: string) => id === BRA_M || id === BRA_F;

export interface NationInfo { code: string; name: string; flag: string; confed: Confed; gender: Gender }
const INFO = new Map<string, NationInfo>();
const club = (r: Row, g: Gender): ClubDef => {
  const id = nationId(r[0], g);
  INFO.set(id, { code: r[0], name: r[1], flag: r[2], confed: r[3], gender: g });
  return { id, name: g === 'f' ? `${r[1]} (fem.)` : r[1], short: r[0], cityId: `cap-${r[0].toLowerCase()}`, stadium: NATIONAL_NAMES[r[0]]?.[0] ?? `Estádio Nacional (${r[8]})`, capacity: NATIONAL_NAMES[r[0]]?.[1] ?? 50000, colors: [r[6], r[7]], strength: g === 'm' ? r[4] : r[5], rivals: [] };
};

/** Todas as seleções como clubes (entram no clubById; não aparecem como times do jogador). */
export const NATION_CLUBS: ClubDef[] = ROWS.flatMap((r) => [...(r[4] ? [club(r, 'm')] : []), ...(r[5] ? [club(r, 'f')] : [])]);
export const nationInfo = (id: string): NationInfo | undefined => INFO.get(id);
/** Bandeira + nome ("🇧🇷 Brasil"). */
export const nationLabel = (id: string) => { const n = INFO.get(id); return n ? `${n.flag} ${n.name}` : id; };

/** Capitais (cadastro das seleções; sem viagem). */
export const NATION_HOMES: City[] = ROWS.map((r) => ({ id: `cap-${r[0].toLowerCase()}`, name: r[8], state: '', country: r[1], lat: r[9], lon: r[10], airports: [], busStation: '', metro: false, ...(ALTITUDE[r[0]] ? { altitude: ALTITUDE[r[0]] } : {}) }));

// ---------- Estádios ----------

/** Estádios das sedes (os que já existem em VENUES não se repetem aqui). */
export const NATION_VENUES: Record<string, Venue> = {
  // Copa do Mundo Feminina 2027 (Brasil)
  'neo-quimica': { id: 'neo-quimica', stadium: 'Neo Química Arena', cityId: 'sao-paulo', capacity: 49205 },
  'beira-rio': { id: 'beira-rio', stadium: 'Beira-Rio', cityId: 'porto-alegre', capacity: 50128 },
  'arena-pernambuco': { id: 'arena-pernambuco', stadium: 'Arena de Pernambuco', cityId: 'recife', capacity: 44300 },
  // Copa do Mundo 2030 (Espanha, Portugal, Marrocos)
  bernabeu: { id: 'bernabeu', stadium: 'Santiago Bernabéu', cityId: 'madri', capacity: 83186 },
  'camp-nou': { id: 'camp-nou', stadium: 'Spotify Camp Nou', cityId: 'barcelona-esp', capacity: 99354 },
  dragao: { id: 'dragao', stadium: 'Estádio do Dragão', cityId: 'porto', capacity: 50033 },
  'san-mames': { id: 'san-mames', stadium: 'San Mamés', cityId: 'bilbao', capacity: 53289 },
  'hassan-ii': { id: 'hassan-ii', stadium: 'Grande Estádio Hassan II', cityId: 'casablanca', capacity: 115000 },
  'moulay-abdellah': { id: 'moulay-abdellah', stadium: 'Estádio Príncipe Moulay Abdellah', cityId: 'rabat', capacity: 68700 },
  'marrakech-estadio': { id: 'marrakech-estadio', stadium: 'Grande Estádio de Marrakech', cityId: 'marrakech', capacity: 45240 },
  // Copa América 2028 e Olimpíadas 2028 (EUA)
  'rose-bowl': { id: 'rose-bowl', stadium: 'Rose Bowl (Pasadena)', cityId: 'los-angeles', capacity: 89702 },
  'sofi': { id: 'sofi', stadium: 'SoFi Stadium', cityId: 'los-angeles', capacity: 70240 },
  'etihad-park': { id: 'etihad-park', stadium: 'Etihad Park (Nova York)', cityId: 'nova-york', capacity: 25000 },
  'lower-field': { id: 'lower-field', stadium: 'Lower.com Field (Columbus)', cityId: 'columbus', capacity: 20371 },
  'geodis-park': { id: 'geodis-park', stadium: 'Geodis Park (Nashville)', cityId: 'nashville', capacity: 30109 },
  citypark: { id: 'citypark', stadium: 'CityPark (St. Louis)', cityId: 'st-louis', capacity: 22500 },
  'paypal-park': { id: 'paypal-park', stadium: 'PayPal Park (San Jose)', cityId: 'san-jose', capacity: 18000 },
  snapdragon: { id: 'snapdragon', stadium: 'Snapdragon Stadium (San Diego)', cityId: 'san-diego', capacity: 35000 },
  // edições seguintes (simuladas)
  'king-fahd': { id: 'king-fahd', stadium: 'Estádio Rei Fahd (Riad)', cityId: 'riad', capacity: 70000 },
  'king-abdullah': { id: 'king-abdullah', stadium: 'King Abdullah Sports City', cityId: 'jeddah', capacity: 62345 },
  gabba: { id: 'gabba', stadium: 'The Gabba (Brisbane)', cityId: 'brisbane', capacity: 42000 },
  // Eurocopa (Reino Unido e Irlanda), Copa Africana (África Oriental) e Mundiais de base
  wembley: { id: 'wembley', stadium: 'Wembley Stadium', cityId: 'londres', capacity: 90000 },
  'tottenham-stadium': { id: 'tottenham-stadium', stadium: 'Tottenham Hotspur Stadium', cityId: 'londres', capacity: 62850 },
  etihad: { id: 'etihad', stadium: 'Etihad Stadium', cityId: 'manchester', capacity: 53400 },
  'villa-park': { id: 'villa-park', stadium: 'Villa Park', cityId: 'birmingham', capacity: 42785 },
  'bramley-moore': { id: 'bramley-moore', stadium: 'Hill Dickinson Stadium', cityId: 'liverpool-ing', capacity: 52769 },
  hampden: { id: 'hampden', stadium: 'Hampden Park', cityId: 'glasgow', capacity: 51866 },
  'aviva-dublin': { id: 'aviva-dublin', stadium: 'Aviva Stadium', cityId: 'dublin', capacity: 51700 },
  principality: { id: 'principality', stadium: 'Principality Stadium', cityId: 'cardiff', capacity: 73931 },
  kasarani: { id: 'kasarani', stadium: 'Moi International Sports Centre (Kasarani)', cityId: 'nairobi', capacity: 60000 },
  'benjamin-mkapa': { id: 'benjamin-mkapa', stadium: 'Benjamin Mkapa', cityId: 'dar-es-salaam', capacity: 60000 },
  'mandela-kampala': { id: 'mandela-kampala', stadium: 'Mandela National Stadium', cityId: 'kampala', capacity: 45202 },
  'baku-olimpico': { id: 'baku-olimpico', stadium: 'Estádio Olímpico de Baku', cityId: 'baku', capacity: 68700 },
  'tofiq-bahramov': { id: 'tofiq-bahramov', stadium: 'Tofiq Bahramov (Baku)', cityId: 'baku', capacity: 31200 },
  'air-albania': { id: 'air-albania', stadium: 'Air Albania Stadium', cityId: 'tirana', capacity: 22500 },
  'khalifa-intl': { id: 'khalifa-intl', stadium: 'Khalifa International (Doha)', cityId: 'doha', capacity: 45416 },
  // Copa da Ásia (Arábia Saudita)
  'aramco-stadium': { id: 'aramco-stadium', stadium: 'Aramco Stadium (Khobar)', cityId: 'khobar', capacity: 45000 },
  'kingdom-arena': { id: 'kingdom-arena', stadium: 'Kingdom Arena (Riad)', cityId: 'riad', capacity: 30000 },
  // Eurocopa Feminina (Alemanha)
  'signal-iduna': { id: 'signal-iduna', stadium: 'Signal Iduna Park', cityId: 'dortmund', capacity: 62000 },
  'red-bull-arena': { id: 'red-bull-arena', stadium: 'Red Bull Arena (Leipzig)', cityId: 'leipzig', capacity: 41193 },
  'suncorp': { id: 'suncorp', stadium: 'Suncorp Stadium (Brisbane)', cityId: 'brisbane', capacity: 52500 },
};

/** Cidades-sede que só existem no cadastro (jogos pela TV). */
export const NATION_VENUE_HOMES: [string, string, string, number, number][] = [
  ['casablanca', 'Casablanca', 'Marrocos', 33.57, -7.59], ['rabat', 'Rabat', 'Marrocos', 34.02, -6.84], ['marrakech', 'Marrakech', 'Marrocos', 31.63, -8.0],
  ['columbus', 'Columbus', 'Estados Unidos', 39.96, -83.0], ['nashville', 'Nashville', 'Estados Unidos', 36.16, -86.78], ['st-louis', 'St. Louis', 'Estados Unidos', 38.63, -90.2],
  ['khobar', 'Khobar', 'Arábia Saudita', 26.22, 50.2], ['dublin', 'Dublin', 'Irlanda', 53.35, -6.26], ['cardiff', 'Cardiff', 'País de Gales', 51.48, -3.18], ['nairobi', 'Nairóbi', 'Quênia', -1.29, 36.82], ['dar-es-salaam', 'Dar es Salaam', 'Tanzânia', -6.79, 39.21], ['kampala', 'Kampala', 'Uganda', 0.35, 32.58],
  ['san-jose', 'San José (EUA)', 'Estados Unidos', 37.34, -121.89], ['san-diego', 'San Diego', 'Estados Unidos', 32.72, -117.16], ['brisbane', 'Brisbane', 'Austrália', -27.47, 153.03],
];

// ---------- Edições ----------

export interface StageDate { stage: string; day: [number, number]; perDay: number; hours: number[] }

export interface Edition {
  cup: CupId;
  year: number;
  /** nome da competição nesta edição */
  title: string;
  host: string;
  /** datas e sede confirmadas pela entidade? senão, são do jogo */
  real: boolean;
  /** o que é simulado nesta edição, em uma frase */
  note: string;
  /** classificados (códigos); a lista é SIMULADA nas edições futuras */
  teams: string[];
  /** sorteio real dos grupos, quando já aconteceu (códigos); sem isso o jogo sorteia */
  draw?: Record<string, string[]>;
  groups: number;
  /** melhores terceiros que avançam além dos 2 primeiros de cada grupo */
  thirds: number;
  groupStart: [number, number];
  groupDays: number;
  groupHours: number[];
  /** fases do mata-mata; a final e a disputa do 3º lugar vêm por último */
  ko: StageDate[];
  venues: string[];
  /** estádio das semifinais, da disputa do 3º lugar e da final */
  finalVenue: string;
  finalReal: boolean;
}

const H4 = [13, 16, 19, 22];

/** Edições escritas à mão, com o que já se sabe de cada sede. */
const BASE_EDITIONS: Edition[] = [
  ...EXTRA_EDITIONS,
  {
    cup: 'copa-feminina', year: 2027, title: 'Copa do Mundo Feminina 2027', host: 'Brasil', real: true,
    note: 'Datas, sedes e estádios são os confirmados pela FIFA; os 32 classificados e o sorteio são simulados.',
    teams: ['BRA', 'ESP', 'USA', 'ENG', 'GER', 'SWE', 'FRA', 'NED', 'JPN', 'CAN', 'NOR', 'AUS', 'ITA', 'DEN', 'COL', 'KOR', 'CHN', 'NGA', 'MEX', 'ARG', 'ZAM', 'MAR', 'ISL', 'AUT', 'POR', 'BEL', 'SUI', 'SCO', 'NZL', 'RSA', 'HAI', 'CHI'],
    groups: 8, thirds: 0, groupStart: [6, 24], groupDays: 15, groupHours: [13, 16, 19, 21],
    ko: [
      { stage: 'Oitavas', day: [7, 10], perDay: 2, hours: [16, 20] }, { stage: 'Quartas', day: [7, 16], perDay: 2, hours: [16, 20] },
      { stage: 'Semifinal', day: [7, 20], perDay: 1, hours: [20] }, { stage: 'Disputa do 3º lugar', day: [7, 24], perDay: 1, hours: [16] }, { stage: 'Final', day: [7, 25], perDay: 1, hours: [16] },
    ],
    venues: ['maracana', 'neo-quimica', 'mineirao', 'beira-rio', 'mane-garrincha', 'castelao', 'arena-pernambuco', 'fonte-nova'], finalVenue: 'maracana', finalReal: true,
  },
  {
    cup: 'copa-america', year: 2028, title: 'Copa América 2028', host: 'Estados Unidos (sede ainda não oficial)', real: false,
    note: 'A Conmebol ainda não confirmou sede nem datas. O jogo usa os EUA, de junho a julho, antes das Olimpíadas. Participantes e resultados são simulados.',
    teams: ['ARG', 'BRA', 'URU', 'COL', 'ECU', 'PAR', 'PER', 'CHI', 'VEN', 'BOL', 'USA', 'MEX', 'CAN', 'PAN', 'CRC', 'JAM'],
    groups: 4, thirds: 0, groupStart: [6, 11], groupDays: 12, groupHours: [18, 21],
    ko: [
      { stage: 'Quartas', day: [6, 26], perDay: 2, hours: [18, 21] }, { stage: 'Semifinal', day: [7, 1], perDay: 1, hours: [21] },
      { stage: 'Disputa do 3º lugar', day: [7, 4], perDay: 1, hours: [18] }, { stage: 'Final', day: [7, 5], perDay: 1, hours: [21] },
    ],
    venues: ['metlife', 'hard-rock', 'camping-world', 'rose-bowl'], finalVenue: 'hard-rock', finalReal: false,
  },
  {
    cup: 'olimp-m', year: 2028, title: 'Olimpíadas LA 2028 • futebol masculino', host: 'Estados Unidos (Los Angeles)', real: true,
    note: 'Datas (10 a 29/07), sedes e finais no Rose Bowl são do comitê LA28; os 12 times e o sorteio são simulados.',
    teams: ['USA', 'BRA', 'ARG', 'FRA', 'ESP', 'ITA', 'JPN', 'MAR', 'EGY', 'MEX', 'UZB', 'AUS'],
    groups: 3, thirds: 2, groupStart: [7, 10], groupDays: 9, groupHours: [16, 22],
    ko: [
      { stage: 'Quartas', day: [7, 21], perDay: 2, hours: [17, 22] }, { stage: 'Semifinal', day: [7, 24], perDay: 2, hours: [17, 22] },
      { stage: 'Disputa do 3º lugar', day: [7, 27], perDay: 1, hours: [16] }, { stage: 'Final', day: [7, 28], perDay: 1, hours: [17] },
    ],
    venues: ['rose-bowl', 'etihad-park', 'lower-field', 'geodis-park', 'citypark', 'paypal-park', 'snapdragon'], finalVenue: 'rose-bowl', finalReal: true,
  },
  {
    cup: 'olimp-f', year: 2028, title: 'Olimpíadas LA 2028 • futebol feminino', host: 'Estados Unidos (Los Angeles)', real: true,
    note: 'Datas (11 a 29/07), sedes e final no Rose Bowl são do comitê LA28; os 16 times e o sorteio são simulados.',
    teams: ['USA', 'BRA', 'ESP', 'GER', 'FRA', 'JPN', 'CAN', 'AUS', 'COL', 'NGA', 'ZAM', 'KOR', 'MEX', 'NZL', 'ITA', 'MAR'],
    groups: 4, thirds: 0, groupStart: [7, 11], groupDays: 9, groupHours: [15, 18, 21],
    ko: [
      { stage: 'Quartas', day: [7, 22], perDay: 2, hours: [17, 22] }, { stage: 'Semifinal', day: [7, 25], perDay: 2, hours: [17, 22] },
      { stage: 'Disputa do 3º lugar', day: [7, 28], perDay: 1, hours: [14] }, { stage: 'Final', day: [7, 29], perDay: 1, hours: [17] },
    ],
    venues: ['rose-bowl', 'etihad-park', 'lower-field', 'geodis-park', 'citypark', 'paypal-park', 'snapdragon'], finalVenue: 'rose-bowl', finalReal: true,
  },
  {
    cup: 'copa-mundo', year: 2030, title: 'Copa do Mundo 2030', host: 'Espanha, Portugal e Marrocos', real: false,
    note: 'Sedes e a final em 21/07 vêm da FIFA, mas a abertura e o estádio da final ainda não são oficiais (o jogo usa o Bernabéu). Classificados e sorteio são simulados; os 3 jogos do centenário na América do Sul ficam de fora.',
    teams: ['ESP', 'POR', 'MAR', 'URU', 'ARG', 'PAR', 'BRA', 'COL', 'ECU', 'PER', 'FRA', 'ENG', 'NED', 'GER', 'BEL', 'CRO', 'ITA', 'SUI', 'DEN', 'AUT', 'NOR', 'TUR', 'SWE', 'POL',
      'SEN', 'EGY', 'NGA', 'ALG', 'CIV', 'TUN', 'GHA', 'RSA', 'COD', 'JPN', 'KOR', 'AUS', 'IRN', 'KSA', 'UZB', 'JOR', 'QAT', 'USA', 'MEX', 'CAN', 'PAN', 'CRC', 'JAM', 'NZL'],
    groups: 12, thirds: 8, groupStart: [6, 13], groupDays: 18, groupHours: H4,
    ko: [
      { stage: 'Dezesseis-avos', day: [7, 2], perDay: 4, hours: H4 }, { stage: 'Oitavas', day: [7, 7], perDay: 2, hours: [16, 20] },
      { stage: 'Quartas', day: [7, 12], perDay: 2, hours: [16, 20] }, { stage: 'Semifinal', day: [7, 16], perDay: 1, hours: [16] },
      { stage: 'Disputa do 3º lugar', day: [7, 20], perDay: 1, hours: [13] }, { stage: 'Final', day: [7, 21], perDay: 1, hours: [16] },
    ],
    venues: ['bernabeu', 'camp-nou', 'metropolitano', 'san-mames', 'estadio-da-luz', 'dragao', 'hassan-ii', 'moulay-abdellah', 'marrakech-estadio'], finalVenue: 'bernabeu', finalReal: false,
  },
  {
    cup: 'copa-feminina', year: 2031, title: 'Copa do Mundo Feminina 2031', host: 'Estados Unidos', real: false,
    note: 'A sede (EUA) é a escolhida pela FIFA; datas, estádios, classificados e sorteio são simulados.',
    teams: ['USA', 'BRA', 'ESP', 'ENG', 'GER', 'SWE', 'FRA', 'NED', 'JPN', 'CAN', 'NOR', 'AUS', 'ITA', 'DEN', 'COL', 'KOR', 'CHN', 'NGA', 'MEX', 'ARG', 'ZAM', 'MAR', 'ISL', 'AUT', 'POR', 'BEL', 'SUI', 'SCO', 'NZL', 'RSA', 'HAI', 'CHI'],
    groups: 8, thirds: 0, groupStart: [6, 13], groupDays: 15, groupHours: [13, 16, 19, 21],
    ko: [
      { stage: 'Oitavas', day: [6, 29], perDay: 2, hours: [16, 20] }, { stage: 'Quartas', day: [7, 5], perDay: 2, hours: [16, 20] },
      { stage: 'Semifinal', day: [7, 9], perDay: 1, hours: [20] }, { stage: 'Disputa do 3º lugar', day: [7, 12], perDay: 1, hours: [16] }, { stage: 'Final', day: [7, 13], perDay: 1, hours: [16] },
    ],
    venues: ['metlife', 'hard-rock', 'camping-world', 'rose-bowl'], finalVenue: 'metlife', finalReal: false,
  },
  {
    cup: 'copa-america', year: 2032, title: 'Copa América 2032', host: 'Estados Unidos (sede simulada)', real: false,
    note: 'Sede, datas e participantes são simulados.',
    teams: ['ARG', 'BRA', 'URU', 'COL', 'ECU', 'PAR', 'PER', 'CHI', 'VEN', 'BOL', 'USA', 'MEX', 'CAN', 'PAN', 'CRC', 'JAM'],
    groups: 4, thirds: 0, groupStart: [6, 11], groupDays: 12, groupHours: [18, 21],
    ko: [
      { stage: 'Quartas', day: [6, 26], perDay: 2, hours: [18, 21] }, { stage: 'Semifinal', day: [7, 1], perDay: 1, hours: [21] },
      { stage: 'Disputa do 3º lugar', day: [7, 4], perDay: 1, hours: [18] }, { stage: 'Final', day: [7, 5], perDay: 1, hours: [21] },
    ],
    venues: ['metlife', 'hard-rock', 'camping-world', 'rose-bowl'], finalVenue: 'metlife', finalReal: false,
  },
  {
    cup: 'olimp-m', year: 2032, title: 'Olimpíadas Brisbane 2032 • futebol masculino', host: 'Austrália (Brisbane)', real: false,
    note: 'A sede (Brisbane) é a escolhida pelo COI; datas, times e resultados são simulados.',
    teams: ['AUS', 'BRA', 'ARG', 'FRA', 'ESP', 'ITA', 'JPN', 'MAR', 'EGY', 'MEX', 'UZB', 'USA'],
    groups: 3, thirds: 2, groupStart: [7, 22], groupDays: 9, groupHours: [16, 22],
    ko: [
      { stage: 'Quartas', day: [8, 2], perDay: 2, hours: [17, 22] }, { stage: 'Semifinal', day: [8, 5], perDay: 2, hours: [17, 22] },
      { stage: 'Disputa do 3º lugar', day: [8, 7], perDay: 1, hours: [16] }, { stage: 'Final', day: [8, 8], perDay: 1, hours: [17] },
    ],
    venues: ['gabba', 'suncorp'], finalVenue: 'suncorp', finalReal: false,
  },
  {
    cup: 'olimp-f', year: 2032, title: 'Olimpíadas Brisbane 2032 • futebol feminino', host: 'Austrália (Brisbane)', real: false,
    note: 'A sede (Brisbane) é a escolhida pelo COI; datas, times e resultados são simulados.',
    teams: ['AUS', 'BRA', 'ESP', 'GER', 'FRA', 'JPN', 'CAN', 'USA', 'COL', 'NGA', 'ZAM', 'KOR', 'MEX', 'NZL', 'ITA', 'MAR'],
    groups: 4, thirds: 0, groupStart: [7, 23], groupDays: 9, groupHours: [15, 18, 21],
    ko: [
      { stage: 'Quartas', day: [8, 3], perDay: 2, hours: [17, 22] }, { stage: 'Semifinal', day: [8, 6], perDay: 2, hours: [17, 22] },
      { stage: 'Disputa do 3º lugar', day: [8, 8], perDay: 1, hours: [14] }, { stage: 'Final', day: [8, 9], perDay: 1, hours: [17] },
    ],
    venues: ['gabba', 'suncorp'], finalVenue: 'suncorp', finalReal: false,
  },
  {
    cup: 'copa-mundo', year: 2034, title: 'Copa do Mundo 2034', host: 'Arábia Saudita', real: false,
    note: 'A sede (Arábia Saudita) é a escolhida pela FIFA; datas, estádios, classificados e sorteio são simulados.',
    teams: ['KSA', 'BRA', 'ARG', 'URU', 'COL', 'ECU', 'PAR', 'PER', 'ESP', 'POR', 'FRA', 'ENG', 'NED', 'GER', 'BEL', 'CRO', 'ITA', 'SUI', 'DEN', 'AUT', 'NOR', 'TUR', 'SWE', 'POL',
      'MAR', 'SEN', 'EGY', 'NGA', 'ALG', 'CIV', 'TUN', 'GHA', 'RSA', 'JPN', 'KOR', 'AUS', 'IRN', 'UZB', 'JOR', 'QAT', 'USA', 'MEX', 'CAN', 'PAN', 'CRC', 'JAM', 'NZL', 'COD'],
    groups: 12, thirds: 8, groupStart: [11, 21], groupDays: 18, groupHours: H4,
    ko: [
      { stage: 'Dezesseis-avos', day: [12, 10], perDay: 4, hours: H4 }, { stage: 'Oitavas', day: [12, 15], perDay: 2, hours: [16, 20] },
      { stage: 'Quartas', day: [12, 20], perDay: 2, hours: [16, 20] }, { stage: 'Semifinal', day: [12, 24], perDay: 1, hours: [16] },
      { stage: 'Disputa do 3º lugar', day: [12, 28], perDay: 1, hours: [13] }, { stage: 'Final', day: [12, 29], perDay: 1, hours: [16] },
    ],
    venues: ['king-fahd', 'king-abdullah'], finalVenue: 'king-fahd', finalReal: false,
  },
];

/** Última temporada com todas as copas de seleções: 100 temporadas a partir de 2027. */
export const LAST_CUP_YEAR = 2126;
/** De quantos em quantos anos cada copa volta (sem valor aqui: 4). */
const EVERY: Partial<Record<CupId, number>> = { 'copa-ouro': 2, 'mundial-sub20': 2, 'mundial-sub17': 1 };
/** Depois da última edição escrita à mão, a copa continua no mesmo intervalo, alternando as sedes e datas já usadas. */
function laterEditions(base: Edition[]): Edition[] {
  return [...new Set(base.map((e) => e.cup))].flatMap((cup) => {
    const known = base.filter((e) => e.cup === cup).sort((a, b) => a.year - b.year);
    const step = EVERY[cup] ?? 4;
    const out: Edition[] = [];
    for (let year = known[known.length - 1].year + step, i = 0; year <= LAST_CUP_YEAR; year += step, i++) {
      const { draw: _, ...from } = known[i % known.length];
      out.push({
        ...from, year, title: from.title.replace(/(LA |Brisbane )?\d{4}/, String(year)), host: `${from.host.replace(/ \(.*\)$/, '')} (sede simulada)`,
        real: false, finalReal: false, note: 'Sede, datas, participantes e sorteio são simulados.',
      });
    }
    return out;
  });
}
export const EDITIONS: Edition[] = [...BASE_EDITIONS, ...laterEditions(BASE_EDITIONS)];

/** Anos das edições escritas à mão de uma copa, em ordem (as que dá para escolher ao criar um save só dela). */
export const editionYears = (cup: CupId) => BASE_EDITIONS.filter((e) => e.cup === cup).map((e) => e.year).sort((a, b) => a - b);
export const editionOf = (cup: CupId, year: number) => EDITIONS.find((e) => e.cup === cup && e.year === year);
export const editionsIn = (year: number) => EDITIONS.filter((e) => e.year === year);

export interface CupMeta { id: CupId; theme: CupTheme; name: string; short: string; emoji: string; gender: Gender; trophy: string; titleName: string }
export const CUPS: Record<CupId, CupMeta> = {
  'copa-mundo': { id: 'copa-mundo', theme: 'copa-mundo', name: 'Copa do Mundo', short: 'Copa do Mundo', emoji: '🏆', gender: 'm', trophy: 'Taça da Copa do Mundo', titleName: 'Copa do Mundo' },
  'copa-feminina': { id: 'copa-feminina', theme: 'copa-feminina', name: 'Copa do Mundo Feminina', short: 'Copa Feminina', emoji: '🏆', gender: 'f', trophy: 'Taça da Copa do Mundo Feminina', titleName: 'Copa do Mundo Feminina' },
  'copa-america': { id: 'copa-america', theme: 'copa-america', name: 'Copa América', short: 'Copa América', emoji: '🏆', gender: 'm', trophy: 'Taça da Copa América', titleName: 'Copa América' },
  'olimp-m': { id: 'olimp-m', theme: 'olimpiadas', name: 'Olimpíadas • masculino', short: 'Olimpíadas M', emoji: '🥇', gender: 'm', trophy: 'Medalha de ouro olímpica', titleName: 'Olimpíadas' },
  eurocopa: { id: 'eurocopa', theme: 'copa-america', name: 'Eurocopa', short: 'Eurocopa', emoji: '🇪🇺', gender: 'm', trophy: 'Taça Henri Delaunay', titleName: 'Eurocopa' },
  'copa-africana': { id: 'copa-africana', theme: 'copa-america', name: 'Copa Africana de Nações', short: 'Copa Africana', emoji: '🌍', gender: 'm', trophy: 'Taça da Copa Africana', titleName: 'Copa Africana' },
  'copa-ouro': { id: 'copa-ouro', theme: 'copa-america', name: 'Copa Ouro', short: 'Copa Ouro', emoji: '🥇', gender: 'm', trophy: 'Taça da Copa Ouro', titleName: 'Copa Ouro' },
  'mundial-sub20': { id: 'mundial-sub20', theme: 'copa-mundo', name: 'Mundial Sub-20', short: 'Mundial Sub-20', emoji: '🧒', gender: 'm', trophy: 'Taça do Mundial Sub-20', titleName: 'Mundial Sub-20' },
  'mundial-sub17': { id: 'mundial-sub17', theme: 'copa-mundo', name: 'Mundial Sub-17', short: 'Mundial Sub-17', emoji: '👦', gender: 'm', trophy: 'Taça do Mundial Sub-17', titleName: 'Mundial Sub-17' },
  'copa-asia': { id: 'copa-asia', theme: 'copa-america', name: 'Copa da Ásia', short: 'Copa da Ásia', emoji: '🌏', gender: 'm', trophy: 'Taça da Copa da Ásia', titleName: 'Copa da Ásia' },
  'euro-feminina': { id: 'euro-feminina', theme: 'copa-feminina', name: 'Eurocopa Feminina', short: 'Euro Feminina', emoji: '🇪🇺', gender: 'f', trophy: 'Taça da Eurocopa Feminina', titleName: 'Eurocopa Feminina' },
  eliminatorias: { id: 'eliminatorias', theme: 'copa-mundo', name: 'Eliminatórias Sul-Americanas', short: 'Eliminatórias', emoji: '🌎', gender: 'm', trophy: 'Vaga na Copa do Mundo', titleName: 'Eliminatórias' },
  'elim-europa': { id: 'elim-europa', theme: 'copa-mundo', name: 'Eliminatórias Europeias', short: 'Elim. Europa', emoji: '🎯', gender: 'm', trophy: 'Vaga na Copa do Mundo', titleName: 'Eliminatórias Europeias' },
  'nations-league': { id: 'nations-league', theme: 'copa-america', name: 'Nations League', short: 'Nations League', emoji: '🛡️', gender: 'm', trophy: 'Taça da Nations League', titleName: 'Nations League' },
  'olimp-f': { id: 'olimp-f', theme: 'olimpiadas', name: 'Olimpíadas • feminino', short: 'Olimpíadas F', emoji: '🥇', gender: 'f', trophy: 'Medalha de ouro olímpica', titleName: 'Olimpíadas' },
};
export const CUP_ORDER: CupId[] = ['copa-mundo', 'copa-feminina', 'copa-america', 'olimp-m', 'olimp-f', 'eurocopa', 'copa-africana', 'copa-ouro', 'copa-asia', 'euro-feminina', 'mundial-sub20', 'mundial-sub17'];

/** Edições passadas reais (pesquisadas até 2026). `bra` = campanha do Brasil. */
export interface PastEdition { cup: CupId; year: number; champion: string; vice: string; bra: string; note?: string }
export const PAST: PastEdition[] = [
  { cup: 'nations-league', year: 2025, champion: 'POR', vice: 'ESP', bra: 'não joga' },
  { cup: 'nations-league', year: 2023, champion: 'ESP', vice: 'CRO', bra: 'não joga' },
  { cup: 'nations-league', year: 2021, champion: 'FRA', vice: 'ESP', bra: 'não joga' },
  { cup: 'nations-league', year: 2019, champion: 'POR', vice: 'NED', bra: 'não joga' },
  { cup: 'eliminatorias', year: 2026, champion: 'ARG', vice: 'ECU', bra: '5º lugar' },
  { cup: 'copa-asia', year: 2023, champion: 'QAT', vice: 'JOR', bra: 'não joga' },
  { cup: 'euro-feminina', year: 2025, champion: 'ENG', vice: 'ESP', bra: 'não joga' },
  { cup: 'euro-feminina', year: 2022, champion: 'ENG', vice: 'GER', bra: 'não joga' },
  { cup: 'copa-mundo', year: 2026, champion: 'ESP', vice: 'ARG', bra: 'Oitavas de final', note: 'Espanha 1 x 0 Argentina (prorrogação), MetLife Stadium. O Brasil perdeu da Noruega por 2 x 1.' },
  { cup: 'copa-america', year: 2024, champion: 'ARG', vice: 'COL', bra: 'Quartas de final' },
  { cup: 'copa-feminina', year: 2023, champion: 'ESP', vice: 'ENG', bra: 'Fase de grupos' },
  { cup: 'olimp-f', year: 2024, champion: 'USA', vice: 'BRA', bra: 'Medalha de prata' },
  { cup: 'olimp-m', year: 2024, champion: 'ESP', vice: 'FRA', bra: 'Não se classificou' },
];
