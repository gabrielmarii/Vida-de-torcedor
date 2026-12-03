// Locadoras reais. Diárias, disponibilidade, lojas e taxas são
// GERADAS PELO SIMULADOR (não são preços reais). Os carros são
// genéricos ("ou similar"), como nas reservas das locadoras.

export interface RentalCompany {
  id: string;
  name: string;
  short: string;
  color: string;
  priceMult: number;
  /** 'all' = todas as cidades; senão, só estas cidades */
  cities: string[] | 'all';
  /** atende em balcão de aeroporto */
  airports: boolean;
  /** atende em rodoviária */
  busStations: boolean;
}

const CAPITALS = ['sao-paulo', 'rio', 'belo-horizonte', 'salvador', 'porto-alegre', 'curitiba', 'belem', 'brasilia', 'recife', 'fortaleza', 'goiania', 'florianopolis', 'vitoria-es', 'manaus', 'natal', 'cuiaba', 'sao-luis', 'teresina', 'joao-pessoa', 'maceio', 'aracaju', 'campo-grande', 'palmas', 'porto-velho', 'rio-branco', 'boa-vista'];

export const RENTAL_COMPANIES: RentalCompany[] = [
  { id: 'localiza', name: 'Localiza', short: 'LZ', color: '#00a651', priceMult: 1.08, cities: 'all', airports: true, busStations: false },
  { id: 'movida', name: 'Movida', short: 'MV', color: '#f26a21', priceMult: 1.0, cities: [...CAPITALS, 'campinas', 'ribeirao-preto', 'londrina', 'uberlandia', 'sorocaba', 'santos', 'chapeco', 'juiz-de-fora', 'mirassol'], airports: true, busStations: true },
  { id: 'unidas', name: 'Unidas', short: 'UN', color: '#1c4f9c', priceMult: 0.96, cities: [...CAPITALS, 'campinas', 'ribeirao-preto', 'sorocaba', 'itapetininga', 'tatui', 'botucatu', 'braganca', 'santos', 'londrina'], airports: true, busStations: false },
];

export interface RentalGroup {
  id: string;
  name: string;
  car: string;
  base: number; // diária base (simulada)
  kmPerL: number;
  seats: number;
  bags: number;
  auto: boolean;
  deposit: number; // caução
}

export const RENTAL_GROUPS: RentalGroup[] = [
  { id: 'economico', name: 'Econômico', car: 'Hatch 1.0 manual ou similar', base: 112, kmPerL: 13.5, seats: 5, bags: 1, auto: false, deposit: 700 },
  { id: 'compacto', name: 'Compacto automático', car: 'Hatch 1.0 turbo automático ou similar', base: 158, kmPerL: 12.8, seats: 5, bags: 2, auto: true, deposit: 900 },
  { id: 'seda', name: 'Sedã', car: 'Sedã médio automático ou similar', base: 205, kmPerL: 12, seats: 5, bags: 3, auto: true, deposit: 1200 },
  { id: 'suv', name: 'SUV', car: 'SUV compacto automático ou similar', base: 262, kmPerL: 10.8, seats: 5, bags: 3, auto: true, deposit: 1500 },
  { id: 'minivan', name: 'Minivan 7 lugares', car: 'Minivan 7 lugares ou similar', base: 345, kmPerL: 9.6, seats: 7, bags: 4, auto: true, deposit: 2000 },
];

export const rentalCompanyById = (id: string) => RENTAL_COMPANIES.find((c) => c.id === id)!;
export const rentalGroupById = (id: string) => RENTAL_GROUPS.find((g) => g.id === id)!;

/** Proteção completa (franquia reduzida) por dia. A básica já vem na diária. */
export const FULL_PROTECTION_DAY = 49;
/** Condutor adicional por dia. */
export const EXTRA_DRIVER_DAY = 25;
/** Taxa de serviço cobrada na retirada em aeroporto. */
export const AIRPORT_FEE = 0.12;
/** Franquia (o quanto você paga num sinistro) em cada proteção. */
export const DEDUCTIBLE = { basica: 3500, completa: 0 } as const;
/** Idade mínima exigida pelas locadoras. */
export const RENTAL_MIN_AGE = 21;
