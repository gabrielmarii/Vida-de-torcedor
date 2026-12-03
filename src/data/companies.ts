// Empresas reais de transporte. Preços, horários, rotas e
// disponibilidade são GERADOS PELO SIMULADOR (não são dados reais).

export interface Airline {
  id: string;
  name: string;
  code: string; // prefixo de voo
  color: string;
  hubs: string[]; // aeroportos usados para conexões
  serves: string[] | 'all';
  priceMult: number;
}

export const AIRLINES: Airline[] = [
  { id: 'latam', name: 'LATAM Airlines', code: 'LA', color: '#e3004f', hubs: ['GRU', 'BSB'], serves: ['GRU', 'CGH', 'GIG', 'SDU', 'CNF', 'BSB', 'POA', 'CWB', 'SSA', 'REC', 'FOR', 'BEL', 'GYN', 'FLN', 'MAO', 'NAT', 'CGB', 'VIX', 'XAP', 'SJP', 'RAO', 'LDB', 'UDI', 'SLZ', 'THE', 'JPA', 'MCZ', 'AJU', 'CGR', 'PMW', 'PVH', 'RBR', 'BVB'], priceMult: 1.08 },
  { id: 'gol', name: 'GOL Linhas Aéreas', code: 'G3', color: '#ff7020', hubs: ['GRU', 'GIG', 'BSB'], serves: ['GRU', 'CGH', 'GIG', 'SDU', 'CNF', 'PLU', 'BSB', 'POA', 'CWB', 'SSA', 'REC', 'FOR', 'BEL', 'GYN', 'FLN', 'MAO', 'NAT', 'CGB', 'VIX', 'XAP', 'RAO', 'LDB', 'UDI', 'SLZ', 'THE', 'JPA', 'MCZ', 'AJU', 'CGR', 'PMW', 'PVH', 'RBR', 'BVB'], priceMult: 1.0 },
  { id: 'azul', name: 'Azul Linhas Aéreas', code: 'AD', color: '#1b5fbf', hubs: ['VCP', 'CNF', 'REC'], serves: 'all', priceMult: 1.04 },
];

export const BUS_CATEGORIES = [
  { id: 'convencional', name: 'Convencional', mult: 1, seats: 46, comfort: 0 },
  { id: 'executivo', name: 'Executivo', mult: 1.25, seats: 44, comfort: 1 },
  { id: 'semi-leito', name: 'Semi-leito', mult: 1.5, seats: 42, comfort: 2 },
  { id: 'leito', name: 'Leito', mult: 2.0, seats: 28, comfort: 3 },
  { id: 'leito-cama', name: 'Leito-cama', mult: 2.6, seats: 24, comfort: 4 },
] as const;

export interface BusCompany {
  id: string;
  name: string;
  color: string;
  states: string[];
  categories: string[];
  /** linha regional: só atende estas cidades (entre si) */
  cities?: string[];
}

export const BUS_COMPANIES: BusCompany[] = [
  { id: 'cometa', name: 'Viação Cometa', color: '#1d4fa3', states: ['SP', 'RJ', 'MG', 'PR'], categories: ['convencional', 'executivo', 'semi-leito', 'leito'] },
  { id: '1001', name: 'Viação 1001', color: '#d8232a', states: ['RJ', 'SP', 'MG', 'ES'], categories: ['convencional', 'executivo', 'semi-leito', 'leito-cama'] },
  { id: 'aguia', name: 'Águia Branca', color: '#00843d', states: ['ES', 'BA', 'MG', 'RJ', 'SP'], categories: ['convencional', 'executivo', 'leito', 'leito-cama'] },
  { id: 'gontijo', name: 'Gontijo', color: '#f2a900', states: ['MG', 'SP', 'BA', 'GO', 'DF', 'PE', 'CE', 'RN', 'ES', 'RJ', 'PA', 'MT'], categories: ['convencional', 'executivo', 'semi-leito', 'leito'] },
  { id: 'transpen', name: 'Transpen', color: '#0a7d4f', states: ['SP', 'PR'], categories: ['convencional', 'executivo'], cities: ['itapetininga', 'sorocaba', 'tatui', 'botucatu', 'sao-paulo', 'campinas', 'curitiba', 'londrina'] },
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
