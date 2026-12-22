// Empresas reais de transporte. Preços, horários, rotas e
// disponibilidade são GERADOS PELO SIMULADOR (não são dados reais).

import { EURO_AIRPORT_CODES } from './euroClubs';
import { LIGAS_ROUTES } from './ligasMundo';
import { EXTRA_ROUTES } from './nationsExtra';

export interface Airline {
  id: string;
  name: string;
  code: string; // prefixo de voo
  color: string;
  hubs: string[]; // aeroportos usados para conexões
  /** aeroportos do Brasil atendidos em voos domésticos ('all' = todos do Brasil) */
  serves: string[] | 'all';
  priceMult: number;
  /** rotas internacionais: aeroportos do Brasil com voo direto para fora e destinos no exterior */
  intl?: { gateways: string[]; dest: string[]; via?: Record<string, string> };
  /** voos domésticos fora do Brasil (ex.: dentro dos EUA) */
  local?: string[];
  /** baixo custo: tarifas curtas na Europa (sem taxa internacional) */
  lowcost?: boolean;
}

export const AIRLINES: Airline[] = [
  { id: 'latam', name: 'LATAM Airlines', code: 'LA', color: '#e3004f', hubs: ['GRU', 'BSB'], serves: ['GRU', 'CGH', 'GIG', 'SDU', 'CNF', 'BSB', 'POA', 'CWB', 'SSA', 'REC', 'FOR', 'BEL', 'GYN', 'FLN', 'MAO', 'NAT', 'CGB', 'VIX', 'XAP', 'SJP', 'RAO', 'LDB', 'UDI', 'SLZ', 'THE', 'JPA', 'MCZ', 'AJU', 'CGR', 'PMW', 'PVH', 'RBR', 'BVB', 'IGU', 'BPS'], priceMult: 1.08, intl: { gateways: ['GRU', 'GIG', 'BSB', 'POA', 'FLN', 'SSA', 'REC'], dest: ['AEP', 'EZE', 'MVD', 'SCL', 'ASU', 'LIM', 'BOG', 'MDE', 'UIO', 'GYE', 'LPB', 'VVI', 'MIA', 'JFK', 'MCO', 'LIS', 'MAD', 'BCN', 'FCO', 'LHR', 'CUZ', 'MEX'], via: { CUZ: 'LIM' } }, local: ['LIM', 'CUZ'] },
  { id: 'gol', name: 'GOL Linhas Aéreas', code: 'G3', color: '#ff7020', hubs: ['GRU', 'GIG', 'BSB'], serves: ['GRU', 'CGH', 'GIG', 'SDU', 'CNF', 'PLU', 'BSB', 'POA', 'CWB', 'SSA', 'REC', 'FOR', 'BEL', 'GYN', 'FLN', 'MAO', 'NAT', 'CGB', 'VIX', 'XAP', 'RAO', 'LDB', 'UDI', 'SLZ', 'THE', 'JPA', 'MCZ', 'AJU', 'CGR', 'PMW', 'PVH', 'RBR', 'BVB', 'IGU', 'BPS', 'BYO', 'JJD'], priceMult: 1.0, intl: { gateways: ['GRU', 'GIG', 'BSB', 'POA', 'FLN'], dest: ['AEP', 'EZE', 'MVD', 'SCL', 'ASU', 'LIM', 'VVI', 'MIA', 'MCO'] } },
  { id: 'azul', name: 'Azul Linhas Aéreas', code: 'AD', color: '#1b5fbf', hubs: ['VCP', 'CNF', 'REC'], serves: 'all', priceMult: 1.04, intl: { gateways: ['VCP', 'POA', 'CNF', 'REC'], dest: ['AEP', 'EZE', 'MVD', 'ASU', 'MCO'] } },
  // estrangeiras: só voos internacionais (não fazem rotas dentro do Brasil)
  { id: 'aerolineas', name: 'Aerolíneas Argentinas', code: 'AR', color: '#2b6cb0', hubs: ['AEP', 'EZE'], serves: [], priceMult: 0.97, intl: { gateways: ['GRU', 'GIG', 'POA', 'FLN', 'SSA'], dest: ['AEP', 'EZE'] } },
  { id: 'avianca', name: 'Avianca', code: 'AV', color: '#d81f26', hubs: ['BOG'], serves: [], priceMult: 1.02, intl: { gateways: ['GRU', 'GIG'], dest: ['BOG', 'MDE', 'LIM', 'UIO', 'GYE', 'LPB', 'CCS', 'BAQ'], via: { CCS: 'BOG', BAQ: 'BOG' } } },
  { id: 'sky', name: 'SKY Airline', code: 'H2', color: '#5b2d8e', hubs: ['SCL'], serves: [], priceMult: 0.9, intl: { gateways: ['GRU', 'GIG', 'FLN'], dest: ['SCL', 'LIM'] } },
  // longa distância (torneios da FIFA): Catar e Estados Unidos
  { id: 'qatar', name: 'Qatar Airways', code: 'QR', color: '#5c0632', hubs: ['DOH'], serves: [], priceMult: 1.12, intl: { gateways: ['GRU'], dest: ['DOH', 'RUH', 'JED', 'BNE', 'IST', 'CMN', 'RAK', 'RBA', 'CAI', 'TUN', 'JNB', 'HND', 'NRT', 'ICN', 'AKL', 'AMM', 'TAS', 'IKA', 'ALG', 'ABV', 'ACC', 'DSS', 'FIH', 'LUN', 'ARN', 'OSL', 'CPH', 'WAW', 'ZAG', 'ESB', 'EDI', 'ZRH', 'PEK', 'PKX', 'ABJ', 'CBR', 'USN', 'PUS'], via: { RUH: 'DOH', JED: 'DOH', BNE: 'DOH', IST: 'DOH', CMN: 'DOH', RAK: 'DOH', RBA: 'DOH' , CAI: 'DOH', TUN: 'DOH', JNB: 'DOH', HND: 'DOH', NRT: 'DOH', ICN: 'DOH', AKL: 'DOH', AMM: 'DOH', TAS: 'DOH', IKA: 'DOH', ALG: 'DOH', ABV: 'DOH', ACC: 'DOH', DSS: 'DOH', FIH: 'DOH', LUN: 'DOH', ARN: 'DOH', OSL: 'DOH', CPH: 'DOH', WAW: 'DOH', ZAG: 'DOH', ESB: 'DOH', EDI: 'DOH', ZRH: 'DOH', PEK: 'DOH', PKX: 'DOH', ABJ: 'DOH', CBR: 'DOH', USN: 'DOH', PUS: 'DOH'} } },
  { id: 'american', name: 'American Airlines', code: 'AA', color: '#0078d2', hubs: ['MIA', 'JFK'], serves: [], priceMult: 1.05, intl: { gateways: ['GRU', 'GIG'], dest: ['MIA', 'JFK', 'LAX', 'CMH', 'BNA', 'STL', 'SJC', 'SAN', 'SEA', 'MEX', 'MTY', 'TLC', 'PTY', 'SJO', 'KIN', 'PAP', 'DCA', 'IAD', 'YOW', 'WLG'], via: { LAX: 'MIA', CMH: 'MIA', BNA: 'MIA', STL: 'MIA', SJC: 'MIA', SAN: 'MIA' , SEA: 'MIA', MEX: 'MIA', MTY: 'MIA', TLC: 'MIA', PTY: 'MIA', SJO: 'MIA', KIN: 'MIA', PAP: 'MIA', DCA: 'MIA', IAD: 'MIA', YOW: 'MIA', WLG: 'MIA'} }, local: ['JFK', 'EWR', 'MIA', 'MCO', 'LAX', 'CMH', 'BNA', 'STL', 'SJC', 'SAN'] },
  // Europa e Oriente Médio (imperdíveis do mundo)
  { id: 'tap', name: 'TAP Air Portugal', code: 'TP', color: '#00a651', hubs: ['LIS'], serves: [], priceMult: 1.0, intl: { gateways: ['GRU', 'GIG', 'BSB', 'CNF', 'REC', 'FOR', 'SSA', 'NAT', 'POA', 'FLN', 'BEL', 'MCZ'], dest: ['LIS', 'OPO', 'CDG', 'FCO', 'MAD', 'BCN', 'LHR', 'AMS', 'BRU', 'MUC', 'BER', 'VIE', 'PRG', 'MXP', 'VCE', 'FLR', 'MAN', 'DTM', 'DUS', 'LPL', 'TRN', 'NAP', 'BGY', 'CGN', 'LEJ', 'FRA', 'EIN', 'GLA', 'NCL', 'BHX', 'MRS', 'NCE', 'CDT', 'VLC', 'BIO', 'OST', 'IST', 'CMN', 'RBA', 'RAK', 'IAD', 'MEX', 'DSS', 'ACC', 'ALG', 'TUN', 'ZRH', 'CPH', 'ARN', 'OSL', 'WAW', 'ZAG', 'EDI', 'KEF', 'ABJ', 'CAI', 'ESB'], via: { DTM: 'LIS', DUS: 'LIS', LPL: 'LIS', TRN: 'LIS', NAP: 'LIS', BGY: 'LIS', CGN: 'LIS', LEJ: 'LIS', FRA: 'LIS', EIN: 'LIS', GLA: 'LIS', NCL: 'LIS', BHX: 'LIS', MRS: 'LIS', NCE: 'LIS', CDT: 'LIS', VLC: 'LIS', BIO: 'LIS', OST: 'LIS', IST: 'LIS', CMN: 'LIS', RBA: 'LIS', RAK: 'LIS', CDG: 'LIS', FCO: 'LIS', MAD: 'LIS', BCN: 'LIS', LHR: 'LIS', AMS: 'LIS', BRU: 'LIS', MUC: 'LIS', BER: 'LIS', VIE: 'LIS', PRG: 'LIS', MXP: 'LIS', VCE: 'LIS', FLR: 'LIS', MAN: 'LIS' , IAD: 'LIS', MEX: 'LIS', DSS: 'LIS', ACC: 'LIS', ALG: 'LIS', TUN: 'LIS', ZRH: 'LIS', CPH: 'LIS', ARN: 'LIS', OSL: 'LIS', WAW: 'LIS', ZAG: 'LIS', EDI: 'LIS', KEF: 'LIS', ABJ: 'LIS', CAI: 'LIS', ESB: 'LIS'} } },
  { id: 'airfrance', name: 'Air France', code: 'AF', color: '#002157', hubs: ['CDG'], serves: [], priceMult: 1.1, intl: { gateways: ['GRU', 'GIG', 'FOR'], dest: ['CDG', 'FCO', 'MAD', 'BCN', 'LIS', 'LHR', 'AMS', 'BRU', 'MXP', 'OPO'], via: { FCO: 'CDG', MAD: 'CDG', BCN: 'CDG', LIS: 'CDG', LHR: 'CDG', AMS: 'CDG', BRU: 'CDG', MXP: 'CDG', OPO: 'CDG' } } },
  { id: 'britishairways', name: 'British Airways', code: 'BA', color: '#075aaa', hubs: ['LHR'], serves: [], priceMult: 1.12, intl: { gateways: ['GRU', 'GIG'], dest: ['LHR', 'MAN'], via: { MAN: 'LHR' } } },
  { id: 'iberia', name: 'Iberia', code: 'IB', color: '#d7192d', hubs: ['MAD'], serves: [], priceMult: 1.02, intl: { gateways: ['GRU', 'GIG'], dest: ['MAD', 'BCN', 'FCO', 'LIS'], via: { BCN: 'MAD', FCO: 'MAD', LIS: 'MAD' } } },
  { id: 'ita', name: 'ITA Airways', code: 'AZ', color: '#0a2d6e', hubs: ['FCO'], serves: [], priceMult: 1.05, intl: { gateways: ['GRU', 'GIG'], dest: ['FCO', 'MXP', 'VCE', 'FLR'], via: { MXP: 'FCO', VCE: 'FCO', FLR: 'FCO' } } },
  // Europa: voos longos (KLM, Lufthansa) e baixo custo entre as cidades da Eurotrip
  { id: 'klm', name: 'KLM', code: 'KL', color: '#00a1de', hubs: ['AMS'], serves: [], priceMult: 1.08, intl: { gateways: ['GRU', 'GIG'], dest: ['AMS', 'BRU', 'BER', 'MUC', 'VIE', 'PRG', 'CDG', 'LHR', 'MAN'], via: { BRU: 'AMS', BER: 'AMS', MUC: 'AMS', VIE: 'AMS', PRG: 'AMS', CDG: 'AMS', LHR: 'AMS', MAN: 'AMS' } } },
  { id: 'lufthansa', name: 'Lufthansa', code: 'LH', color: '#05164d', hubs: ['MUC'], serves: [], priceMult: 1.1, intl: { gateways: ['GRU', 'GIG'], dest: ['MUC', 'BER', 'VIE', 'PRG', 'BRU', 'MXP', 'AMS', 'FCO', 'DTM', 'DUS', 'CGN', 'LEJ', 'FRA', 'EIN', 'IST', 'ZRH', 'CPH', 'ARN', 'OSL', 'WAW', 'ZAG', 'ESB', 'EDI', 'CAI', 'TUN', 'ALG', 'ACC', 'ABV', 'JNB', 'IAD'], via: { DTM: 'MUC', DUS: 'MUC', CGN: 'MUC', LEJ: 'MUC', FRA: 'MUC', EIN: 'MUC', IST: 'MUC', BER: 'MUC', VIE: 'MUC', PRG: 'MUC', BRU: 'MUC', MXP: 'MUC', AMS: 'MUC', FCO: 'MUC' , ZRH: 'MUC', CPH: 'MUC', ARN: 'MUC', OSL: 'MUC', WAW: 'MUC', ZAG: 'MUC', ESB: 'MUC', EDI: 'MUC', CAI: 'MUC', TUN: 'MUC', ALG: 'MUC', ACC: 'MUC', ABV: 'MUC', JNB: 'MUC', IAD: 'MUC'} }, local: ['MUC', 'BER'] },
  { id: 'ryanair', name: 'Ryanair', code: 'FR', color: '#073590', hubs: [], serves: [], priceMult: 0.85, lowcost: true, intl: { gateways: [], dest: ['LIS', 'OPO', 'MAD', 'BCN', 'CDG', 'LHR', 'MAN', 'FCO', 'MXP', 'VCE', 'FLR', 'AMS', 'BRU', 'BER', 'MUC', 'VIE', 'PRG', 'DTM', 'DUS', 'LPL', 'TRN', 'NAP', 'BGY', 'CGN', 'LEJ', 'FRA', 'EIN', 'GLA', 'NCL', 'BHX', 'MRS', 'NCE', 'CDT', 'VLC', 'BIO', 'OST', 'IST', 'CMN', 'RBA', 'RAK'] }, local: ['LIS', 'OPO', 'MAD', 'BCN', 'CDG', 'LHR', 'MAN', 'FCO', 'MXP', 'VCE', 'FLR', 'AMS', 'BRU', 'BER', 'MUC', 'VIE', 'PRG', 'DTM', 'DUS', 'LPL', 'TRN', 'NAP', 'BGY', 'CGN', 'LEJ', 'FRA', 'EIN', 'GLA', 'NCL', 'BHX', 'MRS', 'NCE', 'CDT', 'VLC', 'BIO', 'OST', 'IST', 'CMN', 'RBA', 'RAK'] },
  { id: 'easyjet', name: 'easyJet', code: 'U2', color: '#ff6600', hubs: [], serves: [], priceMult: 0.95, lowcost: true, intl: { gateways: [], dest: ['LIS', 'OPO', 'MAD', 'BCN', 'CDG', 'LHR', 'MAN', 'FCO', 'MXP', 'VCE', 'FLR', 'AMS', 'BRU', 'BER', 'MUC', 'VIE', 'PRG', 'DTM', 'DUS', 'LPL', 'TRN', 'NAP', 'BGY', 'CGN', 'LEJ', 'FRA', 'EIN', 'GLA', 'NCL', 'BHX', 'MRS', 'NCE', 'CDT', 'VLC', 'BIO', 'OST', 'IST', 'CMN', 'RBA', 'RAK'] }, local: ['LIS', 'OPO', 'MAD', 'BCN', 'CDG', 'LHR', 'MAN', 'FCO', 'MXP', 'VCE', 'FLR', 'AMS', 'BRU', 'BER', 'MUC', 'VIE', 'PRG', 'DTM', 'DUS', 'LPL', 'TRN', 'NAP', 'BGY', 'CGN', 'LEJ', 'FRA', 'EIN', 'GLA', 'NCL', 'BHX', 'MRS', 'NCE', 'CDT', 'VLC', 'BIO', 'OST', 'IST', 'CMN', 'RBA', 'RAK'] },
  { id: 'vueling', name: 'Vueling', code: 'VY', color: '#ffcc00', hubs: [], serves: [], priceMult: 1.0, lowcost: true, intl: { gateways: [], dest: ['BCN', 'MAD', 'LIS', 'OPO', 'CDG', 'FCO', 'MXP', 'AMS', 'BRU', 'LHR', 'MUC', 'FLR', 'VCE'] }, local: ['BCN', 'MAD', 'FCO', 'MXP', 'FLR', 'VCE', 'LIS', 'OPO'] },
  { id: 'emirates', name: 'Emirates', code: 'EK', color: '#c8102e', hubs: ['DXB'], serves: [], priceMult: 1.15, intl: { gateways: ['GRU', 'GIG'], dest: ['DXB', 'CAI', 'JNB', 'TUN', 'ICN', 'HND', 'NRT', 'AKL', 'PEK', 'ABV', 'ACC', 'ALG', 'DSS', 'CBR', 'AMM', 'IKA', 'TAS', 'ZRH', 'CPH', 'ARN', 'OSL', 'WAW', 'ZAG', 'ESB', 'EDI', 'FIH', 'LUN', 'KEF'], via: { CAI: 'DXB', JNB: 'DXB', TUN: 'DXB', ICN: 'DXB', HND: 'DXB', NRT: 'DXB', AKL: 'DXB', PEK: 'DXB', ABV: 'DXB', ACC: 'DXB', ALG: 'DXB', DSS: 'DXB', CBR: 'DXB', AMM: 'DXB', IKA: 'DXB', TAS: 'DXB', ZRH: 'DXB', CPH: 'DXB', ARN: 'DXB', OSL: 'DXB', WAW: 'DXB', ZAG: 'DXB', ESB: 'DXB', EDI: 'DXB', FIH: 'DXB', LUN: 'DXB', KEF: 'DXB' } } },
];

const AR_AIRPORT_CODES = ['ROS', 'COR', 'MDZ', 'TUC', 'SFN', 'SDE'];

// Aeroportos das cidades europeias novas: longa distância via hub (Lufthansa/KLM) e baixo custo entre cidades.
for (const a of AIRLINES) {
  if (!a.intl) continue;
  const add = (hub?: string) => {
    for (const c of EURO_AIRPORT_CODES) if (!a.intl!.dest.includes(c)) { a.intl!.dest.push(c); if (hub) (a.intl!.via ??= {})[c] = hub; }
  };
  if (a.id === 'lufthansa') add('MUC');
  else if (a.id === 'klm') add('AMS');
  else if (a.lowcost) add();
  // Liga argentina: Rosário, Córdoba, Mendoza, Tucumán e Santa Fé, sempre com conexão em Buenos Aires (Aeroparque)
  if (['latam', 'gol', 'azul', 'aerolineas'].includes(a.id)) for (const c of AR_AIRPORT_CODES) if (!a.intl.dest.includes(c)) { a.intl.dest.push(c); (a.intl.via ??= {})[c] = 'AEP'; }
}

// Ligas do mundo (Colômbia, Chile, Paraguai, México, MLS, Arábia, Holanda, Turquia, Japão): voos sempre com conexão no hub da companhia
for (const r of [...LIGAS_ROUTES, ...EXTRA_ROUTES]) {
  for (const a of AIRLINES) {
    if (!a.intl || !r.airlines.includes(a.id)) continue;
    for (const c of r.codes) if (!a.intl.dest.includes(c)) { a.intl.dest.push(c); (a.intl.via ??= {})[c] = r.hub; }
  }
}

export const BUS_CATEGORIES = [
  { id: 'convencional', name: 'Convencional', mult: 1, seats: 46, comfort: 0 },
  { id: 'executivo', name: 'Executivo', mult: 1.25, seats: 44, comfort: 1 },
  { id: 'semi-leito', name: 'Semi-leito', mult: 1.5, seats: 42, comfort: 2 },
  { id: 'leito', name: 'Leito', mult: 2.0, seats: 28, comfort: 3 },
  { id: 'leito-cama', name: 'Leito-cama', mult: 2.6, seats: 24, comfort: 4 },
  { id: 'trem-2a', name: 'Trem 2ª classe', mult: 1, seats: 200, comfort: 2 },
  { id: 'trem-1a', name: 'Trem 1ª classe', mult: 1.6, seats: 80, comfort: 3 },
] as const;

export interface BusCompany {
  id: string;
  name: string;
  color: string;
  states: string[];
  categories: string[];
  /** linha regional: só atende estas cidades (entre si) */
  cities?: string[];
  /** faz linhas internacionais (para os países em `states`) */
  intl?: boolean;
  /** trem (estação do centro, rápido, sem postos de estrada) */
  rail?: boolean;
}

export const BUS_COMPANIES: BusCompany[] = [
  { id: 'cometa', name: 'Viação Cometa', color: '#1d4fa3', states: ['SP', 'RJ', 'MG', 'PR'], categories: ['convencional', 'executivo', 'semi-leito', 'leito'] },
  { id: '1001', name: 'Viação 1001', color: '#d8232a', states: ['RJ', 'SP', 'MG', 'ES'], categories: ['convencional', 'executivo', 'semi-leito', 'leito-cama'] },
  { id: 'aguia', name: 'Águia Branca', color: '#00843d', states: ['ES', 'BA', 'MG', 'RJ', 'SP'], categories: ['convencional', 'executivo', 'leito', 'leito-cama'] },
  { id: 'gontijo', name: 'Gontijo', color: '#f2a900', states: ['MG', 'SP', 'BA', 'GO', 'DF', 'PE', 'CE', 'RN', 'ES', 'RJ', 'PA', 'MT'], categories: ['convencional', 'executivo', 'semi-leito', 'leito'] },
  { id: 'transpen', name: 'Transpen', color: '#0a7d4f', states: ['SP', 'PR'], categories: ['convencional', 'executivo'], cities: ['itapetininga', 'sorocaba', 'tatui', 'botucatu', 'sao-paulo', 'campinas', 'curitiba', 'londrina'] },
  // linhas internacionais (Brasil ⇄ Mercosul)
  { id: 'crucero', name: 'Crucero del Norte', color: '#c8102e', states: ['SP', 'PR', 'SC', 'RS', 'ARG', 'PAR'], categories: ['semi-leito', 'leito'], intl: true },
  { id: 'pluma', name: 'Pluma', color: '#1f8a4c', states: ['SP', 'PR', 'SC', 'RS', 'PAR', 'ARG', 'CHI'], categories: ['executivo', 'semi-leito', 'leito'], intl: true },
  { id: 'ega', name: 'EGA', color: '#0f4c81', states: ['SP', 'PR', 'SC', 'RS', 'URU'], categories: ['semi-leito', 'leito'], intl: true },
  // Estados Unidos (deslocamento entre as sedes do Mundial de Clubes)
  { id: 'greyhound', name: 'Greyhound', color: '#0a3d91', states: ['EUA'], categories: ['convencional', 'executivo'] },
  // Europa: ônibus e trem entre as cidades da Eurotrip (Schengen sem fronteira)
  { id: 'flixbus', name: 'FlixBus', color: '#73d700', states: ['POR', 'ESP', 'FRA', 'ITA', 'HOL', 'ALE', 'AUT', 'TCH', 'BEL', 'ING'], categories: ['convencional', 'executivo'], intl: true },
  { id: 'flixbus-nac', name: 'FlixBus (linhas nacionais)', color: '#73d700', states: ['POR', 'ESP', 'FRA', 'ITA', 'HOL', 'ALE', 'AUT', 'TCH', 'BEL', 'ING'], categories: ['convencional', 'executivo'] },
  { id: 'eurostar', name: 'Eurostar', color: '#00a3e0', states: ['ING', 'FRA', 'BEL', 'HOL', 'ALE'], categories: ['trem-2a', 'trem-1a'], intl: true, rail: true },
  { id: 'tgv', name: 'SNCF TGV inOui', color: '#8e1537', states: ['FRA', 'ESP', 'ITA', 'ALE', 'BEL', 'HOL'], categories: ['trem-2a', 'trem-1a'], intl: true, rail: true },
  { id: 'italo', name: 'Italo', color: '#a30d2d', states: ['ITA'], categories: ['trem-2a', 'trem-1a'], rail: true },
  { id: 'renfe', name: 'Renfe AVE', color: '#7c0a4b', states: ['ESP'], categories: ['trem-2a', 'trem-1a'], rail: true },
  { id: 'cp', name: 'CP Comboios de Portugal', color: '#1a6b3a', states: ['POR'], categories: ['trem-2a', 'trem-1a'], rail: true },
  { id: 'db', name: 'Deutsche Bahn ICE', color: '#ec0016', states: ['ALE'], categories: ['trem-2a', 'trem-1a'], rail: true },
  { id: 'railjet', name: 'ÖBB Railjet', color: '#d4001f', states: ['AUT', 'ALE', 'TCH', 'ITA'], categories: ['trem-2a', 'trem-1a'], intl: true, rail: true },
  { id: 'ns', name: 'NS International', color: '#003082', states: ['HOL', 'BEL', 'ALE'], categories: ['trem-2a', 'trem-1a'], intl: true, rail: true },
  { id: 'avanti', name: 'Avanti West Coast', color: '#005a7a', states: ['ING'], categories: ['trem-2a', 'trem-1a'], rail: true },
  { id: 'catarinense', name: 'Catarinense', color: '#0074c8', states: ['SC', 'PR', 'RS', 'SP'], categories: ['convencional', 'executivo', 'semi-leito', 'leito-cama'] },
];

export const BAGGAGE = [
  { id: 'mochila', name: 'Só bagagem de mão (10 kg)', price: 0 },
  { id: 'mala23', name: '1 mala despachada (23 kg)', price: 129 },
  { id: 'mala2x23', name: '2 malas despachadas (23 kg)', price: 239 },
];

export const URBAN_MODES = [
  { id: 'uber', name: 'Uber', base: 7, perMin: 1.25, timeMult: 1 },
  { id: 'taxi', name: 'Táxi', base: 9, perMin: 2.0, timeMult: 0.95 },
  { id: 'onibus-urbano', name: 'Ônibus urbano', base: 5.0, perMin: 0, timeMult: 1.7 },
  { id: 'metro', name: 'Metrô / trem', base: 5.4, perMin: 0, timeMult: 1.2 },
  { id: 'carro', name: 'Carro próprio (+ estacionamento)', base: 40, perMin: 0.35, timeMult: 1.05 },
  { id: 'a-pe', name: 'A pé', base: 0, perMin: 0, timeMult: 3 },
] as const;
