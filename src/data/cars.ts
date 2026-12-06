// Carros e motos reais do mercado brasileiro. As marcas e modelos são reais,
// mas TODOS os preços, consumos e valores de tabela são simulados pelo jogo
// (inspirados no mercado de 2026, sem integração com FIPE, Detran ou seguradoras).

export type CarSegment = 'compacto' | 'hatch' | 'sedan' | 'suv' | 'picape' | 'moto';
export type CarFuel = 'flex' | 'diesel' | 'eletrico';

export interface CarModel {
  id: string;
  brand: string;
  name: string;
  /** versão de referência */
  version: string;
  segment: CarSegment;
  fuel: CarFuel;
  /** preço 0 km simulado (tabela do jogo, ano corrente) */
  price: number;
  /** km/L na gasolina (flex), no diesel, ou km/kWh (elétrico) — uso misto */
  kmPerL: number;
  /** tanque em litros (ou bateria em kWh) */
  tank: number;
  seats: number;
  /** desvalorização anual depois do 1º ano (0.92 = perde 8% ao ano) */
  keep: number;
  /** risco de roubo (1 = média) — encarece o seguro */
  theft: number;
  /** preço de um jogo de pneus */
  tires: number;
  /** revisão na concessionária (média) */
  service: number;
  /** ainda vendido 0 km? (false = só usado) */
  onSale: boolean;
  /** primeiro e último ano-modelo no mercado de usados */
  years: [number, number];
  emoji: string;
}

const m = (x: Omit<CarModel, 'onSale' | 'emoji'> & { onSale?: boolean; emoji?: string }): CarModel => ({
  onSale: true,
  emoji: x.segment === 'moto' ? '🏍️' : x.segment === 'picape' ? '🛻' : x.segment === 'suv' ? '🚙' : '🚗',
  ...x,
});

export const CAR_MODELS: CarModel[] = [
  // ---------- Motos ----------
  m({ id: 'honda-biz', brand: 'Honda', name: 'Biz 125', version: 'ES', segment: 'moto', fuel: 'flex', price: 15990, kmPerL: 42, tank: 5.1, seats: 2, keep: 0.93, theft: 1.6, tires: 420, service: 290, years: [2012, 2026] }),
  m({ id: 'honda-cg160', brand: 'Honda', name: 'CG 160', version: 'Fan', segment: 'moto', fuel: 'flex', price: 18490, kmPerL: 38, tank: 14, seats: 2, keep: 0.94, theft: 2.0, tires: 480, service: 320, years: [2016, 2026] }),
  m({ id: 'yamaha-fazer250', brand: 'Yamaha', name: 'Fazer FZ25', version: 'ABS', segment: 'moto', fuel: 'flex', price: 25990, kmPerL: 31, tank: 14, seats: 2, keep: 0.92, theft: 1.7, tires: 720, service: 420, years: [2018, 2026] }),
  m({ id: 'honda-xre300', brand: 'Honda', name: 'XRE 300 Sahara', version: 'Adventure', segment: 'moto', fuel: 'flex', price: 33490, kmPerL: 28, tank: 13.8, seats: 2, keep: 0.93, theft: 1.5, tires: 950, service: 480, years: [2017, 2026] }),
  // ---------- Compactos ----------
  m({ id: 'fiat-uno', brand: 'Fiat', name: 'Uno', version: 'Attractive 1.0', segment: 'compacto', fuel: 'flex', price: 74000, kmPerL: 12.6, tank: 48, seats: 5, keep: 0.93, theft: 1.3, tires: 1500, service: 620, onSale: false, years: [2011, 2021] }),
  m({ id: 'fiat-mobi', brand: 'Fiat', name: 'Mobi', version: 'Like 1.0', segment: 'compacto', fuel: 'flex', price: 76990, kmPerL: 13.5, tank: 47, seats: 5, keep: 0.92, theft: 1.1, tires: 1500, service: 640, years: [2017, 2026] }),
  m({ id: 'renault-kwid', brand: 'Renault', name: 'Kwid', version: 'Zen 1.0', segment: 'compacto', fuel: 'flex', price: 74990, kmPerL: 14.0, tank: 38, seats: 5, keep: 0.9, theft: 0.9, tires: 1400, service: 600, years: [2018, 2026] }),
  m({ id: 'vw-gol', brand: 'Volkswagen', name: 'Gol', version: '1.0 MPI', segment: 'compacto', fuel: 'flex', price: 79000, kmPerL: 12.9, tank: 55, seats: 5, keep: 0.93, theft: 1.6, tires: 1600, service: 680, onSale: false, years: [2010, 2023] }),
  // ---------- Hatches ----------
  m({ id: 'fiat-argo', brand: 'Fiat', name: 'Argo', version: 'Drive 1.0', segment: 'hatch', fuel: 'flex', price: 89990, kmPerL: 13.3, tank: 48, seats: 5, keep: 0.91, theft: 1.0, tires: 1700, service: 690, years: [2018, 2026] }),
  m({ id: 'vw-polo', brand: 'Volkswagen', name: 'Polo', version: 'Track 1.0', segment: 'hatch', fuel: 'flex', price: 89990, kmPerL: 13.4, tank: 52, seats: 5, keep: 0.92, theft: 1.4, tires: 1800, service: 740, years: [2018, 2026] }),
  m({ id: 'chevrolet-onix', brand: 'Chevrolet', name: 'Onix', version: 'LT 1.0', segment: 'hatch', fuel: 'flex', price: 97990, kmPerL: 13.6, tank: 44, seats: 5, keep: 0.92, theft: 1.7, tires: 1800, service: 720, years: [2013, 2026] }),
  m({ id: 'hyundai-hb20', brand: 'Hyundai', name: 'HB20', version: 'Comfort 1.0', segment: 'hatch', fuel: 'flex', price: 95490, kmPerL: 13.2, tank: 50, seats: 5, keep: 0.92, theft: 1.6, tires: 1800, service: 700, years: [2013, 2026] }),
  m({ id: 'byd-dolphin-mini', brand: 'BYD', name: 'Dolphin Mini', version: 'GS (elétrico)', segment: 'hatch', fuel: 'eletrico', price: 119990, kmPerL: 7.4, tank: 38, seats: 4, keep: 0.88, theft: 0.8, tires: 2100, service: 450, years: [2024, 2026] }),
  // ---------- Sedãs ----------
  m({ id: 'fiat-cronos', brand: 'Fiat', name: 'Cronos', version: 'Drive 1.3', segment: 'sedan', fuel: 'flex', price: 104990, kmPerL: 12.5, tank: 48, seats: 5, keep: 0.9, theft: 0.9, tires: 1900, service: 760, years: [2019, 2026] }),
  m({ id: 'chevrolet-onix-plus', brand: 'Chevrolet', name: 'Onix Plus', version: 'LT 1.0 Turbo', segment: 'sedan', fuel: 'flex', price: 116490, kmPerL: 13.4, tank: 44, seats: 5, keep: 0.91, theft: 1.5, tires: 1900, service: 780, years: [2020, 2026] }),
  m({ id: 'vw-virtus', brand: 'Volkswagen', name: 'Virtus', version: 'TSI', segment: 'sedan', fuel: 'flex', price: 129990, kmPerL: 12.9, tank: 52, seats: 5, keep: 0.91, theft: 1.0, tires: 2100, service: 850, years: [2018, 2026] }),
  m({ id: 'honda-city', brand: 'Honda', name: 'City', version: 'EXL 1.5', segment: 'sedan', fuel: 'flex', price: 139900, kmPerL: 12.8, tank: 44, seats: 5, keep: 0.93, theft: 1.0, tires: 2200, service: 900, years: [2015, 2026] }),
  m({ id: 'toyota-corolla', brand: 'Toyota', name: 'Corolla', version: 'XEi 2.0', segment: 'sedan', fuel: 'flex', price: 179990, kmPerL: 11.6, tank: 50, seats: 5, keep: 0.94, theft: 1.3, tires: 2600, service: 980, years: [2012, 2026] }),
  // ---------- SUVs ----------
  m({ id: 'fiat-pulse', brand: 'Fiat', name: 'Pulse', version: 'Drive 1.3', segment: 'suv', fuel: 'flex', price: 109990, kmPerL: 12.3, tank: 47, seats: 5, keep: 0.9, theft: 0.9, tires: 2200, service: 790, years: [2022, 2026] }),
  m({ id: 'vw-tcross', brand: 'Volkswagen', name: 'T-Cross', version: '200 TSI', segment: 'suv', fuel: 'flex', price: 139990, kmPerL: 12.0, tank: 52, seats: 5, keep: 0.92, theft: 1.1, tires: 2500, service: 900, years: [2020, 2026] }),
  m({ id: 'hyundai-creta', brand: 'Hyundai', name: 'Creta', version: 'Comfort 1.0 Turbo', segment: 'suv', fuel: 'flex', price: 144990, kmPerL: 11.8, tank: 50, seats: 5, keep: 0.92, theft: 1.3, tires: 2500, service: 880, years: [2017, 2026] }),
  m({ id: 'jeep-renegade', brand: 'Jeep', name: 'Renegade', version: 'Longitude 1.3 T270', segment: 'suv', fuel: 'flex', price: 149990, kmPerL: 11.0, tank: 55, seats: 5, keep: 0.89, theft: 1.2, tires: 2700, service: 980, years: [2016, 2026] }),
  m({ id: 'jeep-compass', brand: 'Jeep', name: 'Compass', version: 'Longitude T270', segment: 'suv', fuel: 'flex', price: 199990, kmPerL: 10.5, tank: 60, seats: 5, keep: 0.9, theft: 1.3, tires: 3200, service: 1150, years: [2017, 2026] }),
  m({ id: 'toyota-corolla-cross', brand: 'Toyota', name: 'Corolla Cross', version: 'XRE 2.0', segment: 'suv', fuel: 'flex', price: 199990, kmPerL: 11.2, tank: 47, seats: 5, keep: 0.94, theft: 1.2, tires: 3000, service: 1050, years: [2022, 2026] }),
  // ---------- Picapes ----------
  m({ id: 'fiat-strada', brand: 'Fiat', name: 'Strada', version: 'Freedom 1.3 CD', segment: 'picape', fuel: 'flex', price: 114990, kmPerL: 12.2, tank: 55, seats: 5, keep: 0.95, theft: 1.4, tires: 2100, service: 820, years: [2014, 2026] }),
  m({ id: 'toyota-hilux', brand: 'Toyota', name: 'Hilux', version: 'SRV 2.8 Diesel 4x4', segment: 'picape', fuel: 'diesel', price: 289990, kmPerL: 10.2, tank: 80, seats: 5, keep: 0.95, theft: 1.8, tires: 4200, service: 1400, years: [2012, 2026] }),
];

export const carModel = (id: string) => CAR_MODELS.find((x) => x.id === id);

export const SEGMENT_LABEL: Record<CarSegment, string> = {
  compacto: 'Compacto', hatch: 'Hatch', sedan: 'Sedã', suv: 'SUV', picape: 'Picape', moto: 'Moto',
};

/** Modelos antigos do jogo (antes da garagem) → modelos reais. */
export const LEGACY_CAR: Record<string, { id: string; year: number }> = {
  'popular-usado': { id: 'fiat-uno', year: 2014 },
  popular: { id: 'hyundai-hb20', year: 2021 },
  sedan: { id: 'vw-virtus', year: 2023 },
  suv: { id: 'vw-tcross', year: 0 }, // 0 = ano do jogo
};

export const CAR_COLORS = ['Branco', 'Prata', 'Preto', 'Cinza', 'Vermelho', 'Azul', 'Bege'];

// ---------- Combustível (preços simulados) ----------

export type FuelKind = 'gasolina' | 'etanol' | 'diesel' | 'eletrico';

/** Preço base do litro (ou kWh em eletroposto) — antes do fator do estado e da semana. */
export const FUEL_BASE: Record<FuelKind, number> = { gasolina: 6.29, etanol: 4.19, diesel: 6.09, eletrico: 2.2 };
/** kWh da tomada de casa (recarga noturna). */
export const HOME_KWH = 0.95;
/** Etanol rende ~70% da gasolina. */
export const ETANOL_YIELD = 0.7;

/** Etanol é mais barato perto das usinas (SP, GO, MG, MT, MS, PR) e caro no Norte/Nordeste. */
export const ETANOL_STATE: Record<string, number> = { SP: 0.93, GO: 0.95, MT: 0.95, MS: 0.97, MG: 0.98, PR: 0.99 };
export const FUEL_STATE: Record<string, number> = { SP: 0.98, RJ: 1.03, AC: 1.12, AM: 1.06, RO: 1.06, RR: 1.05, PA: 1.03, TO: 1.03, DF: 1.01, BA: 1.0 };

// ---------- Impostos e taxas (alíquotas reais por estado; valores simulados) ----------

/** Alíquota do IPVA para carros por estado (motos pagam metade, mínimo 1%). */
export const IPVA_RATE: Record<string, number> = {
  SP: 0.04, RJ: 0.04, MG: 0.04, PR: 0.019, RS: 0.03, SC: 0.02, BA: 0.025, DF: 0.035, GO: 0.0375, PE: 0.024, CE: 0.03, ES: 0.02,
  AM: 0.03, PA: 0.025, MT: 0.03, MS: 0.03, PB: 0.025, RN: 0.03, AL: 0.03, SE: 0.025, PI: 0.025, MA: 0.025, TO: 0.02, RO: 0.03, AC: 0.02, RR: 0.03, AP: 0.03,
};
export const ipvaRate = (state: string, segment: CarSegment) => {
  const base = IPVA_RATE[state] ?? 0.03;
  return segment === 'moto' ? Math.max(0.01, base / 2) : base;
};

/** Taxa de licenciamento anual (CRLV-e) — simulada. */
export const LICENSING_FEE = 160;

/** Mês do licenciamento pelo final da placa (calendário no estilo de SP). */
export const LICENSING_MONTH: Record<string, number> = { '1': 7, '2': 7, '3': 8, '4': 8, '5': 9, '6': 9, '7': 10, '8': 10, '9': 11, '0': 12 };

/** Rodízio municipal de São Paulo (dia da semana pelo final da placa; 1 = segunda). */
export const RODIZIO_DAY: Record<string, number> = { '1': 1, '2': 1, '3': 2, '4': 2, '5': 3, '6': 3, '7': 4, '8': 4, '9': 5, '0': 5 };

// ---------- Multas (valores e pontos do CTB; frequência simulada) ----------

export type FineLevel = 'leve' | 'media' | 'grave' | 'gravissima';
export interface Infraction {
  id: string;
  desc: string;
  level: FineLevel;
  value: number;
  points: number;
  /** suspende a CNH direto (sem somar pontos) */
  suspends?: boolean;
  /** onde acontece */
  where: ('cidade' | 'estrada')[];
  /** peso do sorteio */
  weight: number;
}

export const INFRACTIONS: Infraction[] = [
  { id: 'vel20', desc: 'Velocidade até 20% acima do limite (radar)', level: 'media', value: 130.16, points: 4, where: ['cidade', 'estrada'], weight: 10 },
  { id: 'vel50', desc: 'Velocidade de 20% a 50% acima do limite (radar)', level: 'grave', value: 195.23, points: 5, where: ['estrada', 'cidade'], weight: 4 },
  { id: 'vel50mais', desc: 'Velocidade mais de 50% acima do limite', level: 'gravissima', value: 880.41, points: 7, suspends: true, where: ['estrada'], weight: 0.7 },
  { id: 'celular', desc: 'Dirigir segurando o celular', level: 'gravissima', value: 293.47, points: 7, where: ['cidade', 'estrada'], weight: 2 },
  { id: 'sinal', desc: 'Avançar o sinal vermelho', level: 'gravissima', value: 293.47, points: 7, where: ['cidade'], weight: 2.5 },
  { id: 'estacionar', desc: 'Estacionar em local proibido', level: 'media', value: 130.16, points: 4, where: ['cidade'], weight: 5 },
  { id: 'zona-azul', desc: 'Estacionar sem cartão de Zona Azul', level: 'grave', value: 195.23, points: 5, where: ['cidade'], weight: 3 },
  { id: 'cinto', desc: 'Sem cinto de segurança', level: 'grave', value: 195.23, points: 5, where: ['cidade', 'estrada'], weight: 1.5 },
  { id: 'faixa-onibus', desc: 'Andar na faixa exclusiva de ônibus', level: 'gravissima', value: 293.47, points: 7, where: ['cidade'], weight: 1.2 },
  { id: 'farol', desc: 'Farol apagado na rodovia durante o dia', level: 'media', value: 130.16, points: 4, where: ['estrada'], weight: 2 },
  { id: 'ultrapassagem', desc: 'Ultrapassagem em faixa contínua', level: 'gravissima', value: 1467.35, points: 7, where: ['estrada'], weight: 0.6 },
  { id: 'free-flow', desc: 'Passar no pedágio free flow sem pagar em 30 dias', level: 'grave', value: 195.23, points: 5, where: ['estrada'], weight: 0 },
  { id: 'rodizio', desc: 'Desrespeitar o rodízio municipal', level: 'media', value: 130.16, points: 4, where: ['cidade'], weight: 0 },
  { id: 'licenciamento', desc: 'Conduzir veículo sem licenciamento', level: 'gravissima', value: 293.47, points: 7, where: ['cidade', 'estrada'], weight: 0 },
];
export const infraction = (id: string) => INFRACTIONS.find((x) => x.id === id)!;

// ---------- Seguro (seguradoras reais; preços simulados) ----------

export interface Insurer { id: string; name: string; factor: number; color: string; perk: string }
export const INSURERS: Insurer[] = [
  { id: 'porto', name: 'Porto Seguro', factor: 1.08, color: '#0a3d91', perk: 'Guincho ilimitado e carro reserva de 15 dias' },
  { id: 'azul', name: 'Azul Seguros', factor: 0.9, color: '#1aa0e0', perk: 'Mais barata, guincho até 400 km' },
  { id: 'allianz', name: 'Allianz', factor: 1.0, color: '#003781', perk: 'Franquia reduzida em vidros e faróis' },
  { id: 'tokio', name: 'Tokio Marine', factor: 0.97, color: '#d4001a', perk: 'Desconto para quem roda pouco' },
];

export type Coverage = 'completo' | 'roubo' | 'terceiros';
export const COVERAGE: Record<Coverage, { label: string; desc: string; mult: number }> = {
  completo: { label: 'Completo', desc: 'Colisão, roubo/furto, terceiros, guincho e carro reserva', mult: 1 },
  roubo: { label: 'Roubo e furto', desc: 'Só roubo/furto (paga a tabela) + guincho', mult: 0.42 },
  terceiros: { label: 'Só terceiros', desc: 'Danos que você causar a outros carros (até R$ 100 mil)', mult: 0.22 },
};

// ---------- Oficina ----------

export interface ServiceDef { id: string; label: string; emoji: string; desc: string; minutes: number }
export const SERVICES: ServiceDef[] = [
  { id: 'revisao', label: 'Revisão completa', emoji: '🔧', desc: 'Óleo, filtros, freios e checagem geral (a cada 10.000 km ou 12 meses)', minutes: 180 },
  { id: 'oleo', label: 'Troca de óleo e filtro', emoji: '🛢️', desc: 'Rápida e barata; segura o desgaste do motor', minutes: 45 },
  { id: 'pneus', label: 'Jogo de pneus novos', emoji: '🛞', desc: 'Pneu careca derrapa, fura e reprova na blitz', minutes: 90 },
  { id: 'alinhamento', label: 'Alinhamento e balanceamento', emoji: '📐', desc: 'Pneu dura mais e o carro para de puxar', minutes: 45 },
  { id: 'funilaria', label: 'Funilaria e pintura', emoji: '🎨', desc: 'Some com os amassados (valoriza na venda)', minutes: 480 },
  { id: 'lavagem', label: 'Lavagem completa', emoji: '🧽', desc: 'Carro limpo, motorista feliz', minutes: 60 },
];

// ---------- Tag de pedágio (empresas reais; mensalidade simulada) ----------

export interface TollTag { id: string; name: string; monthly: number; off: number }
export const TOLL_TAGS: TollTag[] = [
  { id: 'semparar', name: 'Sem Parar', monthly: 29.9, off: 0.05 },
  { id: 'conectcar', name: 'ConectCar', monthly: 16.9, off: 0.05 },
  { id: 'veloe', name: 'Veloe', monthly: 12.9, off: 0.05 },
];
