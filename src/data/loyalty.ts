// Programas de fidelidade das companhias. Os NOMES dos programas e das
// categorias são reais; acúmulo, resgate e exigências são SIMULADOS pelo jogo.

export interface LoyaltyTier {
  name: string;
  /** trechos voados no ano para chegar à categoria */
  segments: number;
  /** bônus sobre as milhas/pontos de cada voo */
  bonus: number;
  /** mala de 23 kg grátis em todo voo */
  freeBag: boolean;
  /** embarque prioritário: não perde o voo na fila sem check-in */
  priority: boolean;
  /** sala VIP nas conexões e atrasos (recupera energia) */
  lounge: boolean;
  /** chance de upgrade para a Executiva no embarque */
  upgrade: number;
}

export interface LoyaltyProgram {
  id: string;
  name: string;
  /** companhias que acumulam neste programa (id em AIRLINES) */
  airlines: string[];
  unit: 'milhas' | 'pontos';
  color: string;
  /** milhas/pontos por R$ 1 de tarifa (sem bônus) */
  earnPerReal: number;
  /** valor de 1 milha/ponto no resgate (R$) */
  value: number;
  tiers: LoyaltyTier[];
}

const T = (name: string, segments: number, bonus: number, freeBag = false, priority = false, lounge = false, upgrade = 0): LoyaltyTier => ({ name, segments, bonus, freeBag, priority, lounge, upgrade });

export const LOYALTY_PROGRAMS: LoyaltyProgram[] = [
  { id: 'latam-pass', name: 'LATAM Pass', airlines: ['latam'], unit: 'pontos', color: '#e3004f', earnPerReal: 2, value: 0.024, tiers: [T('Básico', 0, 0), T('Gold', 8, 0.25, false, true), T('Platinum', 16, 0.5, true, true, false, 0.1), T('Black', 30, 1, true, true, true, 0.25)] },
  { id: 'smiles', name: 'Smiles', airlines: ['gol'], unit: 'milhas', color: '#ff7020', earnPerReal: 2, value: 0.021, tiers: [T('Smiles', 0, 0), T('Prata', 8, 0.25, false, true), T('Ouro', 16, 0.5, true, true, false, 0.1), T('Diamante', 30, 1, true, true, true, 0.25)] },
  { id: 'azul-fidelidade', name: 'Azul Fidelidade', airlines: ['azul'], unit: 'pontos', color: '#1b5fbf', earnPerReal: 2, value: 0.022, tiers: [T('Azul', 0, 0), T('Topázio', 8, 0.25, false, true), T('Safira', 16, 0.5, true, true, false, 0.1), T('Diamante', 30, 1, true, true, true, 0.25)] },
  { id: 'aerolineas-plus', name: 'Aerolíneas Plus', airlines: ['aerolineas'], unit: 'milhas', color: '#2b6cb0', earnPerReal: 1.5, value: 0.025, tiers: [T('Plus', 0, 0), T('Oro', 8, 0.25, false, true), T('Platino', 16, 0.5, true, true, false, 0.1), T('Diamante', 30, 1, true, true, true, 0.25)] },
  { id: 'lifemiles', name: 'LifeMiles', airlines: ['avianca'], unit: 'milhas', color: '#d81f26', earnPerReal: 1.5, value: 0.025, tiers: [T('Red', 0, 0), T('Silver', 8, 0.25, false, true), T('Gold', 16, 0.5, true, true, false, 0.1), T('Diamond', 30, 1, true, true, true, 0.25)] },
  { id: 'sky-club', name: 'SKY Club', airlines: ['sky'], unit: 'pontos', color: '#5b2d8e', earnPerReal: 1.5, value: 0.024, tiers: [T('Club', 0, 0), T('Plata', 8, 0.25, false, true), T('Oro', 16, 0.5, true, true, false, 0.1), T('Black', 30, 1, true, true, true, 0.25)] },
  { id: 'privilege-club', name: 'Privilege Club', airlines: ['qatar'], unit: 'pontos', color: '#5c0632', earnPerReal: 1.2, value: 0.03, tiers: [T('Burgundy', 0, 0), T('Silver', 8, 0.25, false, true), T('Gold', 16, 0.5, true, true, false, 0.1), T('Platinum', 30, 1, true, true, true, 0.25)] },
  { id: 'aadvantage', name: 'AAdvantage', airlines: ['american'], unit: 'milhas', color: '#0078d2', earnPerReal: 1.2, value: 0.028, tiers: [T('Member', 0, 0), T('Gold', 8, 0.25, false, true), T('Platinum', 16, 0.5, true, true, false, 0.1), T('Executive Platinum', 30, 1, true, true, true, 0.25)] },
  { id: 'tap-miles-go', name: 'TAP Miles&Go', airlines: ['tap'], unit: 'milhas', color: '#00a651', earnPerReal: 1.2, value: 0.026, tiers: [T('Miles&Go', 0, 0), T('Silver', 8, 0.25, false, true), T('Gold', 16, 0.5, true, true, false, 0.1), T('Gold Plus', 30, 1, true, true, true, 0.25)] },
  { id: 'flying-blue', name: 'Flying Blue', airlines: ['airfrance', 'klm'], unit: 'milhas', color: '#002157', earnPerReal: 1.2, value: 0.028, tiers: [T('Explorer', 0, 0), T('Silver', 8, 0.25, false, true), T('Gold', 16, 0.5, true, true, false, 0.1), T('Platinum', 30, 1, true, true, true, 0.25)] },
  { id: 'avios', name: 'Avios (British Airways e Iberia)', airlines: ['britishairways', 'iberia', 'vueling'], unit: 'pontos', color: '#075aaa', earnPerReal: 1.2, value: 0.03, tiers: [T('Blue', 0, 0), T('Bronze', 8, 0.25, false, true), T('Silver', 16, 0.5, true, true, false, 0.1), T('Gold', 30, 1, true, true, true, 0.25)] },
  { id: 'volare', name: 'Volare', airlines: ['ita'], unit: 'pontos', color: '#0a2d6e', earnPerReal: 1.2, value: 0.026, tiers: [T('Smart', 0, 0), T('Plus', 8, 0.25, false, true), T('Premium', 16, 0.5, true, true, false, 0.1), T('Executive', 30, 1, true, true, true, 0.25)] },
  { id: 'miles-and-more', name: 'Miles & More', airlines: ['lufthansa'], unit: 'milhas', color: '#05164d', earnPerReal: 1.2, value: 0.028, tiers: [T('Member', 0, 0), T('Frequent Traveller', 8, 0.25, false, true), T('Senator', 16, 0.5, true, true, false, 0.1), T('HON Circle', 30, 1, true, true, true, 0.2)] },
  { id: 'clube-lowcost', name: 'Clube Low Cost Europa', airlines: ['ryanair', 'easyjet'], unit: 'pontos', color: '#073590', earnPerReal: 1, value: 0.02, tiers: [T('Viajante', 0, 0), T('Frequente', 8, 0.25, false, true), T('Plus', 16, 0.5, true, true, false, 0.05), T('Premium', 30, 1, true, true, false, 0.1)] },
  { id: 'skywards', name: 'Emirates Skywards', airlines: ['emirates'], unit: 'milhas', color: '#c8102e', earnPerReal: 1.2, value: 0.03, tiers: [T('Blue', 0, 0), T('Silver', 8, 0.25, false, true), T('Gold', 16, 0.5, true, true, false, 0.1), T('Platinum', 30, 1, true, true, true, 0.25)] },
];

export const programById = (id: string) => LOYALTY_PROGRAMS.find((p) => p.id === id);
export const programForAirline = (airlineId: string) => LOYALTY_PROGRAMS.find((p) => p.airlines.includes(airlineId));

/** Taxa de embarque cobrada em dinheiro numa passagem emitida com milhas (por pessoa). */
export const AWARD_TAX_DOMESTIC = 45;
export const AWARD_TAX_INTL = 180;
/** Pontos do cartão de crédito por R$ 1 gasto (cartão parceiro do programa). */
export const CARD_EARN = 1;

/** Fidelidade das viações (simulada): a cada N viagens com a mesma empresa, uma passagem grátis. */
export const BUS_TRIPS_PER_VOUCHER = 8;
/** Teto do voucher de ônibus (R$ por passagem). */
export const BUS_VOUCHER_CAP = 220;
