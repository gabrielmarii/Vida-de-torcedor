// Moradia: tipos de imóvel, bairros e mobília. Preços e anúncios são simulados.

export type DwellingType = 'quarto' | 'kitnet' | 'apto1' | 'apto2' | 'casa' | 'sobrado';

export interface DwellingDef {
  id: DwellingType;
  name: string;
  emoji: string;
  /** id usado pelos sistemas antigos (HOUSING em lifestyle.ts) */
  legacy: 'quarto' | 'kitnet' | 'apto' | 'casa';
  area: [number, number];
  rooms: [number, number];
  /** fator sobre o preço/m² */
  priceFactor: number;
  /** pode ser comprado */
  sale: boolean;
  /** pode vir mobiliado */
  furnishable: boolean;
  /** bônus base de descanso (0-8) e felicidade */
  rest: number;
  happiness: number;
}

export const DWELLINGS: DwellingDef[] = [
  { id: 'quarto', name: 'Quarto alugado', emoji: '🛏️', legacy: 'quarto', area: [10, 16], rooms: [1, 1], priceFactor: 1.15, sale: false, furnishable: true, rest: 2, happiness: -2 },
  { id: 'kitnet', name: 'Kitnet / studio', emoji: '🚪', legacy: 'kitnet', area: [20, 32], rooms: [1, 1], priceFactor: 1.1, sale: true, furnishable: true, rest: 4, happiness: 2 },
  { id: 'apto1', name: 'Apartamento 1 quarto', emoji: '🏢', legacy: 'apto', area: [34, 46], rooms: [1, 1], priceFactor: 1, sale: true, furnishable: true, rest: 5, happiness: 3 },
  { id: 'apto2', name: 'Apartamento 2 quartos', emoji: '🏙️', legacy: 'apto', area: [54, 76], rooms: [2, 2], priceFactor: 1, sale: true, furnishable: true, rest: 6, happiness: 5 },
  { id: 'casa', name: 'Casa com quintal', emoji: '🏡', legacy: 'casa', area: [85, 140], rooms: [2, 3], priceFactor: 0.82, sale: true, furnishable: false, rest: 8, happiness: 8 },
  { id: 'sobrado', name: 'Sobrado', emoji: '🏠', legacy: 'casa', area: [130, 200], rooms: [3, 4], priceFactor: 0.8, sale: true, furnishable: false, rest: 8, happiness: 9 },
];
export const dwellingDef = (id: DwellingType) => DWELLINGS.find((d) => d.id === id)!;

export interface HoodDef {
  id: string;
  name: string;
  desc: string;
  priceFactor: number;
  /** minutos até o trabalho (base) */
  commute: number;
  /** minutos até o estádio do seu time (base) */
  stadium: number;
  safety: number; // 0-100
}

export const HOODS: HoodDef[] = [
  { id: 'centro', name: 'Centro', desc: 'Tudo perto, barulho e movimento.', priceFactor: 1.12, commute: 12, stadium: 25, safety: 60 },
  { id: 'residencial', name: 'Bairro residencial', desc: 'Calmo, com mercado e padaria na esquina.', priceFactor: 1, commute: 22, stadium: 30, safety: 75 },
  { id: 'estadio', name: 'Perto do estádio', desc: 'Dia de jogo vira festa na porta de casa.', priceFactor: 1.04, commute: 28, stadium: 8, safety: 65 },
  { id: 'nobre', name: 'Bairro nobre / condomínio', desc: 'Seguro e silencioso, mas caro e mais longe.', priceFactor: 1.4, commute: 32, stadium: 38, safety: 92 },
  { id: 'periferia', name: 'Periferia', desc: 'Preço bom, mas o trajeto cansa.', priceFactor: 0.7, commute: 48, stadium: 50, safety: 45 },
];
export const hoodById = (id: string) => HOODS.find((h) => h.id === id)!;

// ---------- Mobília ----------

export type FurnSlot = 'cama' | 'sala' | 'cozinha' | 'clima' | 'escritorio';

export interface FurnLevel { name: string; price: number; desc: string }
export interface FurnSlotDef {
  id: FurnSlot;
  name: string;
  emoji: string;
  levels: FurnLevel[]; // índice 0 = nada/básico
}

export const FURNITURE: FurnSlotDef[] = [
  { id: 'cama', name: 'Cama e colchão', emoji: '🛌', levels: [
    { name: 'Colchão simples', price: 0, desc: 'Dá para dormir, mas a coluna reclama.' },
    { name: 'Cama box', price: 1200, desc: 'Sono melhor.' },
    { name: 'Cama ortopédica', price: 3500, desc: 'Acorda descansado de verdade.' },
  ] },
  { id: 'sala', name: 'Sala e TV', emoji: '📺', levels: [
    { name: 'Sem sofá, TV pequena', price: 0, desc: 'Jogo no celular.' },
    { name: 'Sofá usado + TV 32"', price: 1800, desc: 'Dá para ver o jogo sentado.' },
    { name: 'Sofá + TV 50"', price: 4200, desc: 'Resenha com a galera em casa.' },
    { name: 'Home theater + TV 65"', price: 9000, desc: 'Parece o estádio na sala.' },
  ] },
  { id: 'cozinha', name: 'Cozinha e geladeira', emoji: '🧊', levels: [
    { name: 'Geladeira básica', price: 0, desc: 'Comida estraga mais rápido.' },
    { name: 'Geladeira frost free', price: 2800, desc: 'Comida dura ~25% mais.' },
    { name: 'Cozinha completa + air fryer', price: 6000, desc: 'Comida dura ~40% mais e cozinhar rende.' },
  ] },
  { id: 'clima', name: 'Clima', emoji: '❄️', levels: [
    { name: 'Nada', price: 0, desc: 'Noite quente atrapalha o sono.' },
    { name: 'Ventilador', price: 220, desc: 'Ajuda no calor.' },
    { name: 'Ar-condicionado', price: 2600, desc: 'Sono ótimo, conta de luz sobe.' },
  ] },
  { id: 'escritorio', name: 'Cantinho de trabalho', emoji: '💻', levels: [
    { name: 'Nada', price: 0, desc: 'Notebook no colo.' },
    { name: 'Mesa e cadeira', price: 900, desc: 'Menos dor nas costas.' },
    { name: 'Home office completo', price: 3500, desc: 'Menos estresse com trabalho e estudo.' },
  ] },
];
export const furnSlot = (id: FurnSlot) => FURNITURE.find((f) => f.id === id)!;

// ---------- Problemas da casa ----------

export interface IssueDef {
  id: string;
  title: string;
  emoji: string;
  /** estrutural: no aluguel quem paga é o proprietário */
  structural: boolean;
  cost: [number, number];
  /** sinistro coberto pelo seguro residencial */
  claim: boolean;
  /** efeito diário no conforto enquanto não é resolvido */
  comfort: number;
}

export const ISSUES: IssueDef[] = [
  { id: 'vazamento', title: 'Vazamento no encanamento', emoji: '🚰', structural: true, cost: [280, 900], claim: false, comfort: 6 },
  { id: 'eletrica', title: 'Curto na rede elétrica', emoji: '⚡', structural: true, cost: [350, 1400], claim: true, comfort: 8 },
  { id: 'infiltracao', title: 'Infiltração na parede', emoji: '💧', structural: true, cost: [600, 2600], claim: false, comfort: 7 },
  { id: 'telhado', title: 'Telhado com goteira', emoji: '🌧️', structural: true, cost: [900, 3800], claim: true, comfort: 9 },
  { id: 'chuveiro', title: 'Chuveiro queimou', emoji: '🚿', structural: false, cost: [90, 220], claim: false, comfort: 3 },
  { id: 'fechadura', title: 'Fechadura quebrada', emoji: '🔑', structural: false, cost: [120, 380], claim: false, comfort: 3 },
  { id: 'pragas', title: 'Praga (cupim/barata)', emoji: '🐜', structural: false, cost: [200, 650], claim: false, comfort: 4 },
  { id: 'alagamento', title: 'Alagamento na chuva forte', emoji: '🌊', structural: false, cost: [800, 3200], claim: true, comfort: 10 },
  { id: 'furto', title: 'Tentativa de furto', emoji: '🥷', structural: false, cost: [500, 2400], claim: true, comfort: 5 },
];
export const issueDef = (id: string) => ISSUES.find((i) => i.id === id)!;
