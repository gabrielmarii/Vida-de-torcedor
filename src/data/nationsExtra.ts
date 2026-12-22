// Edições da Eurocopa, da Copa Africana, da Copa Ouro e dos Mundiais Sub-20 e Sub-17 (só masculino).
// Datas e sedes oficiais quando a entidade já confirmou (`real`); classificados, sorteio e resultados são SIMULADOS.
import type { Edition, StageDate } from './nations';

const H4 = [13, 16, 19, 22];
const ko = (spec: [string, [number, number], number, number[]][]): StageDate[] => spec.map(([stage, day, perDay, hours]) => ({ stage, day, perDay, hours }));

const EURO_REST = ['ESP', 'FRA', 'POR', 'NED', 'GER', 'BEL', 'CRO', 'ITA', 'SUI', 'DEN', 'AUT', 'NOR', 'TUR', 'SWE', 'POL', 'CZE', 'SRB', 'HUN', 'UKR', 'ROU', 'SVK', 'SVN', 'ALB', 'GEO'];
const euro = (year: number, host: string, real: boolean, hosts: string[], start: [number, number], venues: string[], finalVenue: string, note: string): Edition => ({
  cup: 'eurocopa', year, title: `Eurocopa ${year}`, host, real, note,
  teams: [...hosts, ...EURO_REST.filter((t) => !hosts.includes(t))].slice(0, 24),
  groups: 6, thirds: 4, groupStart: start, groupDays: 12, groupHours: [13, 16, 19],
  ko: ko([['Oitavas', [start[0], start[1] + 17], 2, [13, 16]], ['Quartas', [start[0] + 1, start[1] - 8], 2, [13, 16]], ['Semifinal', [start[0] + 1, start[1] - 4], 1, [16]], ['Disputa do 3º lugar', [start[0] + 1, start[1] - 1], 1, [13]], ['Final', [start[0] + 1, start[1]], 1, [16]]]),
  venues, finalVenue, finalReal: real,
});

const AFCON = ['MAR', 'SEN', 'EGY', 'NGA', 'ALG', 'CIV', 'TUN', 'GHA', 'RSA', 'COD', 'CMR', 'MLI', 'BFA', 'GAB', 'ANG', 'GUI', 'CPV', 'BEN', 'ZAM', 'ZIM', 'MOZ', 'KEN', 'TAN', 'UGA'];
const afcon = (year: number, host: string, hosts: string[], venues: string[], finalVenue: string, note: string): Edition => ({
  cup: 'copa-africana', year, title: `Copa Africana de Nações ${year}`, host, real: false, note,
  teams: [...hosts, ...AFCON.filter((t) => !hosts.includes(t))].slice(0, 24),
  groups: 6, thirds: 4, groupStart: [6, 19], groupDays: 12, groupHours: [9, 12, 15],
  ko: ko([['Oitavas', [7, 1], 2, [9, 12]], ['Quartas', [7, 6], 2, [9, 12]], ['Semifinal', [7, 10], 1, [12]], ['Disputa do 3º lugar', [7, 13], 1, [9]], ['Final', [7, 14], 1, [12]]]),
  venues, finalVenue, finalReal: false,
});

const GOLD = ['USA', 'MEX', 'CAN', 'PAN', 'CRC', 'JAM', 'HAI', 'HON', 'SLV', 'GUA', 'CUW', 'TRI', 'COL', 'ECU', 'KSA', 'QAT'];
const gold = (year: number, hosts: string[]): Edition => ({
  cup: 'copa-ouro', year, title: `Copa Ouro ${year}`, host: 'Estados Unidos (sede simulada)', real: false,
  note: 'A Concacaf ainda não confirmou sede nem datas desta edição. O jogo usa os EUA, de junho a julho. Participantes, convidados e resultados são simulados.',
  teams: [...hosts, ...GOLD.filter((t) => !hosts.includes(t))].slice(0, 16),
  groups: 4, thirds: 0, groupStart: [6, 19], groupDays: 9, groupHours: [18, 21],
  ko: ko([['Quartas', [6, 29], 2, [18, 21]], ['Semifinal', [7, 2], 1, [21]], ['Disputa do 3º lugar', [7, 5], 1, [18]], ['Final', [7, 6], 1, [21]]]),
  venues: ['metlife', 'hard-rock', 'camping-world', 'rose-bowl'], finalVenue: 'hard-rock', finalReal: false,
});

const U20 = ['BRA', 'ARG', 'URU', 'COL', 'ECU', 'PAR', 'ESP', 'POR', 'FRA', 'ENG', 'ITA', 'GER', 'NED', 'MAR', 'SEN', 'EGY', 'NGA', 'JPN', 'KOR', 'AUS', 'USA', 'MEX', 'UZB', 'KSA'];
const u20 = (year: number, real: boolean): Edition => ({
  cup: 'mundial-sub20', year, title: `Mundial Sub-20 ${year}`, host: real ? 'Azerbaijão e Albânia' : 'Azerbaijão e Albânia (sede simulada)', real: false,
  note: real ? 'As sedes (Azerbaijão e Albânia) são as escolhidas pela FIFA; o jogo usa agosto para não bater com as Datas FIFA. Datas, estádios, classificados e sorteio são simulados.' : 'Sede, datas e participantes são simulados.',
  teams: U20, groups: 6, thirds: 4, groupStart: [8, 7], groupDays: 12, groupHours: [8, 10, 12, 14],
  ko: ko([['Oitavas', [8, 20], 4, [8, 10, 12, 14]], ['Quartas', [8, 24], 2, [8, 11]], ['Semifinal', [8, 27], 2, [8, 11]], ['Disputa do 3º lugar', [8, 30], 1, [8]], ['Final', [8, 31], 1, [11]]]),
  venues: ['baku-olimpico', 'tofiq-bahramov', 'air-albania'], finalVenue: 'baku-olimpico', finalReal: false,
});

const U17 = ['QAT', 'ESP', 'POR', 'MAR', 'URU', 'ARG', 'PAR', 'BRA', 'COL', 'ECU', 'PER', 'FRA', 'ENG', 'NED', 'GER', 'BEL', 'CRO', 'ITA', 'SUI', 'DEN', 'AUT', 'NOR', 'TUR', 'SWE', 'POL',
  'SEN', 'EGY', 'NGA', 'ALG', 'CIV', 'TUN', 'GHA', 'RSA', 'COD', 'JPN', 'KOR', 'AUS', 'IRN', 'KSA', 'UZB', 'JOR', 'USA', 'MEX', 'CAN', 'PAN', 'CRC', 'JAM', 'NZL'];
const u17 = (year: number): Edition => ({
  cup: 'mundial-sub17', year, title: `Mundial Sub-17 ${year}`, host: year <= 2029 ? 'Catar' : 'Catar (sede simulada)', real: false,
  note: year <= 2029 ? 'A FIFA marcou o Mundial Sub-17 no Catar até 2029; o jogo usa janeiro e fevereiro para não bater com as Datas FIFA. Datas, classificados e sorteio são simulados.' : 'Sede, datas e participantes são simulados.',
  teams: U17, groups: 12, thirds: 8, groupStart: [1, 20], groupDays: 14, groupHours: [7, 9, 11, 13],
  ko: ko([['Dezesseis-avos', [2, 4], 4, [7, 9, 11, 13]], ['Oitavas', [2, 8], 4, [8, 10, 12, 14]], ['Quartas', [2, 10], 4, [8, 10, 12, 14]], ['Semifinal', [2, 12], 2, [9, 12]], ['Disputa do 3º lugar', [2, 14], 1, [9]], ['Final', [2, 15], 1, [11]]]),
  venues: ['khalifa-intl', 'ahmad-bin-ali', 'jassim-bin-hamad'], finalVenue: 'khalifa-intl', finalReal: false,
});

void H4;
export const EXTRA_EDITIONS: Edition[] = [
  euro(2028, 'Reino Unido e Irlanda', true, ['ENG', 'SCO', 'WAL', 'IRL'], [6, 9], ['wembley', 'etihad', 'villa-park', 'bramley-moore', 'hampden', 'aviva-dublin', 'principality', 'tottenham-stadium'], 'wembley',
    'Datas (9/06 a 9/07), sedes e a final em Wembley são da UEFA; os 24 classificados e o sorteio são simulados. A disputa do 3º lugar é uma simplificação do jogo.'),
  euro(2032, 'Itália e Turquia (sede simulada)', false, ['ITA', 'TUR'], [6, 11], ['wembley', 'etihad', 'villa-park', 'hampden'], 'wembley', 'Sedes escolhidas pela UEFA (Itália e Turquia); datas, estádios e participantes são simulados.'),
  afcon(2027, 'Quênia, Tanzânia e Uganda', ['KEN', 'TAN', 'UGA'], ['kasarani', 'benjamin-mkapa', 'mandela-kampala'], 'kasarani', 'As sedes (Quênia, Tanzânia e Uganda) são as escolhidas pela CAF; datas, estádios, classificados e sorteio são simulados.'),
  afcon(2029, 'Marrocos (sede simulada)', ['MAR'], ['hassan-ii', 'moulay-abdellah', 'marrakech-estadio'], 'hassan-ii', 'Sede, datas e participantes são simulados.'),
  afcon(2031, 'Senegal (sede simulada)', ['SEN'], ['hassan-ii', 'moulay-abdellah', 'marrakech-estadio'], 'moulay-abdellah', 'Sede, datas e participantes são simulados.'),
  gold(2027, ['USA']), gold(2029, ['MEX']), gold(2031, ['CAN']), gold(2033, ['USA']),
  u20(2027, true), u20(2029, false), u20(2031, false), u20(2033, false),
  ...[2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034].map(u17),
];

/** Aeroportos das capitais novas e das cidades-sede (tempos de transfer simulados). */
export const EXTRA_CAPITAL_AIRPORTS: Record<string, { code: string; name: string; transferMin: number }[]> = {
  cze: [{ code: 'PRG', name: 'Václav Havel', transferMin: 35 }], srb: [{ code: 'BEG', name: 'Nikola Tesla', transferMin: 30 }], hun: [{ code: 'BUD', name: 'Ferenc Liszt', transferMin: 40 }],
  ukr: [{ code: 'KBP', name: 'Boryspil', transferMin: 55 }], rou: [{ code: 'OTP', name: 'Henri Coandă', transferMin: 40 }], svk: [{ code: 'BTS', name: 'M. R. Štefánik', transferMin: 25 }],
  svn: [{ code: 'LJU', name: 'Jože Pučnik', transferMin: 35 }], alb: [{ code: 'TIA', name: 'Madre Teresa', transferMin: 30 }], geo: [{ code: 'TBS', name: 'Shota Rustaveli', transferMin: 30 }],
  wal: [{ code: 'CWL', name: 'Cardiff', transferMin: 35 }], irl: [{ code: 'DUB', name: 'Dublin', transferMin: 30 }],
  cmr: [{ code: 'NSI', name: 'Nsimalen', transferMin: 40 }], mli: [{ code: 'BKO', name: 'Modibo Keita', transferMin: 35 }], bfa: [{ code: 'OUA', name: 'Thomas Sankara', transferMin: 25 }],
  gab: [{ code: 'LBV', name: 'Léon-Mba', transferMin: 30 }], ang: [{ code: 'LAD', name: 'Quatro de Fevereiro', transferMin: 40 }], gui: [{ code: 'CKY', name: 'Ahmed Sékou Touré', transferMin: 35 }],
  cpv: [{ code: 'RAI', name: 'Nelson Mandela (Praia)', transferMin: 20 }], ben: [{ code: 'COO', name: 'Cadjehoun (Cotonou)', transferMin: 40 }], zim: [{ code: 'HRE', name: 'Robert Gabriel Mugabe', transferMin: 30 }],
  moz: [{ code: 'MPM', name: 'Maputo', transferMin: 25 }], uga: [{ code: 'EBB', name: 'Entebbe', transferMin: 60 }], ken: [{ code: 'NBO', name: 'Jomo Kenyatta', transferMin: 45 }],
  tan: [{ code: 'DOD', name: 'Dodoma', transferMin: 20 }], hon: [{ code: 'TGU', name: 'Toncontín', transferMin: 25 }], slv: [{ code: 'SAL', name: 'Monseñor Romero', transferMin: 50 }],
  gua: [{ code: 'GUA', name: 'La Aurora', transferMin: 25 }], cuw: [{ code: 'CUR', name: 'Hato', transferMin: 20 }], tri: [{ code: 'POS', name: 'Piarco', transferMin: 40 }],
  // cidades-sede
  dublin: [{ code: 'DUB', name: 'Dublin', transferMin: 30 }], cardiff: [{ code: 'CWL', name: 'Cardiff', transferMin: 35 }], nairobi: [{ code: 'NBO', name: 'Jomo Kenyatta', transferMin: 45 }],
  'dar-es-salaam': [{ code: 'DAR', name: 'Julius Nyerere', transferMin: 40 }], kampala: [{ code: 'EBB', name: 'Entebbe', transferMin: 60 }],
};
/** Rotas aéreas das cidades novas (companhia, conexão, aeroportos). */
export const EXTRA_ROUTES: { airlines: string[]; hub: string; codes: string[] }[] = [
  { airlines: ['lufthansa'], hub: 'MUC', codes: ['PRG', 'BEG', 'BUD', 'KBP', 'OTP', 'BTS', 'LJU', 'TIA', 'TBS', 'CWL', 'DUB'] },
  { airlines: ['qatar'], hub: 'DOH', codes: ['NSI', 'BKO', 'OUA', 'LBV', 'LAD', 'CKY', 'RAI', 'COO', 'HRE', 'MPM', 'EBB', 'NBO', 'DOD', 'DAR'] },
  { airlines: ['american'], hub: 'MIA', codes: ['TGU', 'SAL', 'GUA', 'CUR', 'POS'] },
];
