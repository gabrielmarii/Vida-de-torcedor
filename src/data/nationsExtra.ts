// Edições da Eurocopa, da Copa Africana, da Copa Ouro e dos Mundiais Sub-20 e Sub-17 (só masculino).
// Datas e sedes oficiais quando a entidade já confirmou (`real`); classificados, sorteio e resultados são SIMULADOS.
import type { Edition, StageDate } from './nations';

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
  ko: ko([['Oitavas', [7, 2], 2, [9, 12]], ['Quartas', [7, 7], 2, [9, 12]], ['Semifinal', [7, 11], 1, [12]], ['Disputa do 3º lugar', [7, 15], 1, [9]], ['Final', [7, 16], 1, [12]]]),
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
  note: year <= 2029 ? 'A FIFA marcou o Mundial Sub-17 no Catar até 2029; o jogo usa fevereiro e março para não bater com as Datas FIFA. Datas, classificados e sorteio são simulados.' : 'Sede, datas e participantes são simulados.',
  teams: U17, groups: 12, thirds: 8, groupStart: [2, 8], groupDays: 14, groupHours: [7, 9, 11, 13],
  ko: ko([['Dezesseis-avos', [2, 23], 4, [7, 9, 11, 13]], ['Oitavas', [2, 28], 4, [8, 10, 12, 14]], ['Quartas', [3, 3], 4, [8, 10, 12, 14]], ['Semifinal', [3, 6], 2, [9, 12]], ['Disputa do 3º lugar', [3, 9], 1, [9]], ['Final', [3, 10], 1, [11]]]),
  venues: ['khalifa-intl', 'ahmad-bin-ali', 'jassim-bin-hamad'], finalVenue: 'khalifa-intl', finalReal: false,
});

// Copa da Ásia 2027: marcada de 23/12/2027 a 21/01/2028. A temporada do jogo é o ano civil, então ela roda inteira em janeiro de 2028.
const ASIA_KO = ko([['Oitavas', [1, 18], 2, [10, 13]], ['Quartas', [1, 24], 2, [10, 13]], ['Semifinal', [1, 28], 1, [13]], ['Disputa do 3º lugar', [2, 1], 1, [12]], ['Final', [2, 2], 1, [13]]]);
const ASIA_DRAW = {
  A: ['KSA', 'KUW', 'OMA', 'PLE'], B: ['UZB', 'BHR', 'PRK', 'JOR'], C: ['IRN', 'SYR', 'KGZ', 'CHN'],
  D: ['AUS', 'TJK', 'IRQ', 'SGP'], E: ['KOR', 'UAE', 'VIE', 'YEM'], F: ['JPN', 'QAT', 'THA', 'IDN'],
};
const asia = (year: number, title: string, host: string, note: string, draw?: Record<string, string[]>): Edition => ({
  cup: 'copa-asia', year, title, host, real: false, note, teams: Object.values(ASIA_DRAW).flat(), ...(draw ? { draw } : {}),
  groups: 6, thirds: 4, groupStart: [1, 4], groupDays: 12, groupHours: [8, 11, 13], ko: ASIA_KO,
  venues: ['king-fahd', 'king-abdullah', 'aramco-stadium', 'kingdom-arena'], finalVenue: 'king-fahd', finalReal: !!draw,
});

const euroFem = (year: number, host: string, note: string): Edition => ({
  cup: 'euro-feminina', year, title: `Eurocopa Feminina ${year}`, host, real: false, note,
  teams: ['GER', 'ESP', 'ENG', 'FRA', 'NED', 'SWE', 'NOR', 'ITA', 'DEN', 'AUT', 'SUI', 'POR', 'BEL', 'ISL', 'SCO', 'POL'],
  groups: 4, thirds: 0, groupStart: [7, 4], groupDays: 9, groupHours: [13, 16],
  ko: ko([['Quartas', [7, 15], 1, [16]], ['Semifinal', [7, 21], 1, [16]], ['Disputa do 3º lugar', [7, 24], 1, [16]], ['Final', [7, 25], 1, [13]]]),
  venues: ['allianz-arena', 'signal-iduna', 'waldstadion', 'red-bull-arena'], finalVenue: 'allianz-arena', finalReal: year === 2029,
});

export const EXTRA_EDITIONS: Edition[] = [
  euro(2028, 'Reino Unido e Irlanda', true, ['ENG', 'SCO', 'WAL', 'IRL'], [6, 9], ['wembley', 'etihad', 'villa-park', 'bramley-moore', 'hampden', 'aviva-dublin', 'principality', 'tottenham-stadium'], 'wembley',
    'Datas (9/06 a 9/07), sedes e a final em Wembley são da UEFA; os 24 classificados e o sorteio são simulados. A disputa do 3º lugar é uma simplificação do jogo.'),
  euro(2032, 'Itália e Turquia (sede simulada)', false, ['ITA', 'TUR'], [6, 11], ['olimpico', 'san-siro-final'], 'olimpico', 'Sedes escolhidas pela UEFA (Itália e Turquia); datas, estádios (só os italianos) e participantes são simulados.'),
  afcon(2027, 'Quênia, Tanzânia e Uganda', ['KEN', 'TAN', 'UGA'], ['kasarani', 'benjamin-mkapa', 'mandela-kampala'], 'kasarani', 'As sedes (Quênia, Tanzânia e Uganda) são as escolhidas pela CAF; datas, estádios, classificados e sorteio são simulados.'),
  afcon(2029, 'Marrocos (sede simulada)', ['MAR'], ['hassan-ii', 'moulay-abdellah', 'marrakech-estadio'], 'hassan-ii', 'Sede, datas e participantes são simulados.'),
  afcon(2031, 'Senegal (sede simulada)', ['SEN'], ['hassan-ii', 'moulay-abdellah', 'marrakech-estadio'], 'moulay-abdellah', 'Sede, datas e participantes são simulados.'),
  gold(2027, ['USA']), gold(2029, ['MEX']), gold(2031, ['CAN']), gold(2033, ['USA']),
  asia(2028, 'Copa da Ásia 2027', 'Arábia Saudita', 'Sede, seleções, grupos do sorteio e final no Rei Fahd são reais. A AFC marcou de 23/12/2027 a 21/01/2028; o jogo roda tudo em janeiro de 2028. Estádio de cada jogo e resultados são simulados.', ASIA_DRAW),
  asia(2031, 'Copa da Ásia 2031', 'Arábia Saudita (sede simulada)', 'Sede, datas, participantes e sorteio são simulados.'),
  euroFem(2029, 'Alemanha', 'A sede (Alemanha) e a final na Allianz Arena são da UEFA; datas, classificadas e sorteio são simulados. A disputa do 3º lugar é uma simplificação do jogo.'),
  euroFem(2033, 'Alemanha (sede simulada)', 'Sede, datas e participantes são simulados.'),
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
  gre: [{ code: 'ATH', name: 'Elefthérios Venizélos', transferMin: 45 }], nir: [{ code: 'BFS', name: 'Belfast Internacional', transferMin: 35 }], kos: [{ code: 'PRN', name: 'Adem Jashari', transferMin: 25 }], bih: [{ code: 'SJJ', name: 'Sarajevo', transferMin: 20 }],
  mkd: [{ code: 'SKP', name: 'Skopje', transferMin: 30 }], isr: [{ code: 'TLV', name: 'Ben Gurion', transferMin: 45 }], fin: [{ code: 'HEL', name: 'Vantaa', transferMin: 35 }],
  irq: [{ code: 'BGW', name: 'Bagdá', transferMin: 35 }], uae: [{ code: 'AUH', name: 'Zayed', transferMin: 35 }], oma: [{ code: 'MCT', name: 'Mascate', transferMin: 30 }], bhr: [{ code: 'BAH', name: 'Bahrein', transferMin: 20 }],
  prk: [{ code: 'FNJ', name: 'Sunan', transferMin: 35 }], kgz: [{ code: 'FRU', name: 'Manas', transferMin: 35 }], ple: [{ code: 'AMM', name: 'Rainha Alia (Amã)', transferMin: 120 }], syr: [{ code: 'DAM', name: 'Damasco', transferMin: 35 }],
  kuw: [{ code: 'KWI', name: 'Kuwait', transferMin: 25 }], tjk: [{ code: 'DYU', name: 'Duchambe', transferMin: 20 }], sgp: [{ code: 'SIN', name: 'Changi', transferMin: 30 }], vie: [{ code: 'HAN', name: 'Noi Bai', transferMin: 45 }],
  yem: [{ code: 'SAH', name: 'Sanaa', transferMin: 30 }], tha: [{ code: 'BKK', name: 'Suvarnabhumi', transferMin: 45 }], idn: [{ code: 'CGK', name: 'Soekarno-Hatta', transferMin: 60 }], khobar: [{ code: 'DMM', name: 'Rei Fahd (Dammam)', transferMin: 45 }],
  // cidades-sede
  dublin: [{ code: 'DUB', name: 'Dublin', transferMin: 30 }], cardiff: [{ code: 'CWL', name: 'Cardiff', transferMin: 35 }], nairobi: [{ code: 'NBO', name: 'Jomo Kenyatta', transferMin: 45 }],
  'dar-es-salaam': [{ code: 'DAR', name: 'Julius Nyerere', transferMin: 40 }], kampala: [{ code: 'EBB', name: 'Entebbe', transferMin: 60 }],
};
/** Rotas aéreas das cidades novas (companhia, conexão, aeroportos). */
export const EXTRA_ROUTES: { airlines: string[]; hub: string; codes: string[] }[] = [
  { airlines: ['lufthansa'], hub: 'MUC', codes: ['PRG', 'BEG', 'BUD', 'KBP', 'OTP', 'BTS', 'LJU', 'TIA', 'TBS', 'CWL', 'DUB', 'ATH', 'BFS', 'PRN', 'SJJ', 'SKP', 'TLV', 'HEL'] },
  { airlines: ['qatar'], hub: 'DOH', codes: ['NSI', 'BKO', 'OUA', 'LBV', 'LAD', 'CKY', 'RAI', 'COO', 'HRE', 'MPM', 'EBB', 'NBO', 'DOD', 'DAR', 'BGW', 'AUH', 'MCT', 'BAH', 'FNJ', 'FRU', 'AMM', 'DAM', 'KWI', 'DYU', 'SIN', 'HAN', 'SAH', 'BKK', 'CGK', 'DMM'] },
  { airlines: ['american'], hub: 'MIA', codes: ['TGU', 'SAL', 'GUA', 'CUR', 'POS'] },
];
