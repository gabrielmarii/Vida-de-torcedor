// Comida: produtos de mercado, lojas e lugares para comer fora.
// Preços de referência simulados (Brasil, fim de 2026). O motor ajusta pelo
// custo de vida da cidade/país. Estabelecimentos genéricos, sem marcas.

export type FoodGroup = 'base' | 'proteina' | 'verdura' | 'cafe' | 'lanche' | 'pronto' | 'marmita';
export type MealSlot = 'cafe' | 'almoco' | 'jantar' | 'lanche';

export interface FoodProduct {
  id: string;
  name: string;
  unit: string;
  emoji: string;
  group: FoodGroup;
  price: number;
  /** porções (refeições de 1 pessoa) que rende */
  portions: number;
  /** dias até estragar depois de comprado */
  shelfDays: number;
  /** -2 (besteira) a +2 (saudável) */
  health: number;
  fresh?: boolean;
}

export const PRODUCTS: FoodProduct[] = [
  { id: 'arroz', name: 'Arroz tipo 1', unit: '5 kg', emoji: '🍚', group: 'base', price: 27.9, portions: 40, shelfDays: 180, health: 0 },
  { id: 'macarrao', name: 'Macarrão espaguete', unit: '500 g', emoji: '🍝', group: 'base', price: 5.29, portions: 5, shelfDays: 180, health: 0 },
  { id: 'batata', name: 'Batata', unit: '2 kg', emoji: '🥔', group: 'base', price: 13.9, portions: 8, shelfDays: 12, health: 1, fresh: true },
  { id: 'feijao', name: 'Feijão carioca', unit: '1 kg', emoji: '🫘', group: 'proteina', price: 8.49, portions: 10, shelfDays: 180, health: 1 },
  { id: 'ovos', name: 'Ovos brancos', unit: '30 un.', emoji: '🥚', group: 'proteina', price: 24.9, portions: 10, shelfDays: 21, health: 1, fresh: true },
  { id: 'frango', name: 'Peito de frango', unit: '1 kg', emoji: '🍗', group: 'proteina', price: 21.9, portions: 5, shelfDays: 4, health: 2 },
  { id: 'carne', name: 'Carne moída (patinho)', unit: '1 kg', emoji: '🥩', group: 'proteina', price: 44.9, portions: 5, shelfDays: 3, health: 1 },
  { id: 'linguica', name: 'Linguiça toscana', unit: '1 kg', emoji: '🌭', group: 'proteina', price: 22.9, portions: 5, shelfDays: 8, health: -1 },
  { id: 'salada', name: 'Alface, tomate e cebola', unit: 'kit', emoji: '🥗', group: 'verdura', price: 16.5, portions: 6, shelfDays: 5, health: 2, fresh: true },
  { id: 'legumes', name: 'Cenoura, abobrinha e brócolis', unit: 'kit', emoji: '🥦', group: 'verdura', price: 19.9, portions: 6, shelfDays: 7, health: 2, fresh: true },
  { id: 'pao-frances', name: 'Pão francês', unit: '10 un.', emoji: '🥖', group: 'cafe', price: 9.9, portions: 5, shelfDays: 2, health: 0, fresh: true },
  { id: 'pao-forma', name: 'Pão de forma', unit: '500 g', emoji: '🍞', group: 'cafe', price: 8.99, portions: 8, shelfDays: 8, health: 0 },
  { id: 'leite', name: 'Leite integral', unit: '1 L', emoji: '🥛', group: 'cafe', price: 5.49, portions: 4, shelfDays: 6, health: 1 },
  { id: 'cafe-po', name: 'Café torrado e moído', unit: '500 g', emoji: '☕', group: 'cafe', price: 32.9, portions: 25, shelfDays: 120, health: 0 },
  { id: 'frutas', name: 'Banana e maçã', unit: 'kit', emoji: '🍌', group: 'lanche', price: 15.9, portions: 8, shelfDays: 6, health: 2, fresh: true },
  { id: 'iogurte', name: 'Iogurte (bandeja)', unit: '6 un.', emoji: '🥣', group: 'lanche', price: 9.9, portions: 6, shelfDays: 15, health: 1 },
  { id: 'biscoito', name: 'Biscoito recheado', unit: '130 g', emoji: '🍪', group: 'lanche', price: 4.49, portions: 3, shelfDays: 90, health: -2 },
  { id: 'lasanha', name: 'Lasanha congelada', unit: '600 g', emoji: '🧀', group: 'pronto', price: 22.9, portions: 2, shelfDays: 90, health: -1 },
  { id: 'pizza-cong', name: 'Pizza congelada', unit: '460 g', emoji: '🍕', group: 'pronto', price: 24.9, portions: 2, shelfDays: 90, health: -2 },
  { id: 'miojo', name: 'Macarrão instantâneo', unit: '85 g', emoji: '🍜', group: 'pronto', price: 2.29, portions: 1, shelfDays: 180, health: -2 },
];

/** Marmita feita em casa (não se compra: sai do fogão). */
export const MARMITA: FoodProduct = { id: 'marmita', name: 'Marmita caseira', unit: '1 un.', emoji: '🍱', group: 'marmita', price: 0, portions: 1, shelfDays: 3, health: 1 };

export const productById = (id: string) => (id === 'marmita' ? MARMITA : PRODUCTS.find((p) => p.id === id)!);

export interface FoodStore {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  /** multiplicador sobre o preço de referência */
  mult: number;
  /** multiplicador extra só para hortifrúti (frutas, verduras, ovos) */
  freshMult?: number;
  /** tempo total (ida, compras, fila, volta) */
  minutes: number;
  open: number;
  close: number;
  /** dias da semana em que abre (0 = domingo); omitido = todos */
  days?: number[];
  /** só vende estes produtos */
  only?: string[];
  /** longe de casa: sem carro paga app ida e volta */
  far?: boolean;
  /** compra pelo app: chega em casa depois, com taxa */
  online?: { fee: number; etaMin: number; minOrder: number };
}

export const STORES: FoodStore[] = [
  { id: 'mercadinho', name: 'Mercadinho do bairro', emoji: '🏪', desc: 'Na esquina de casa. Rápido, mas mais caro.', mult: 1.14, minutes: 25, open: 7, close: 22 },
  { id: 'supermercado', name: 'Supermercado', emoji: '🛒', desc: 'Variedade e preço justo. Fila no caixa no fim de semana.', mult: 1, minutes: 60, open: 7, close: 22 },
  { id: 'atacarejo', name: 'Atacarejo', emoji: '📦', desc: 'Atacado e varejo: o mais barato, mas fica longe e demora.', mult: 0.85, freshMult: 1.05, minutes: 110, open: 7, close: 22, far: true },
  { id: 'hortifruti', name: 'Hortifrúti', emoji: '🥬', desc: 'Frutas, verduras e ovos fresquinhos.', mult: 1, freshMult: 0.85, minutes: 30, open: 7, close: 20, only: ['salada', 'legumes', 'frutas', 'batata', 'ovos'] },
  { id: 'feira', name: 'Feira livre', emoji: '🍅', desc: 'Quarta e domingo de manhã. Hortifrúti barato (e pastel na saída).', mult: 1, freshMult: 0.72, minutes: 50, open: 6, close: 13, days: [0, 3], only: ['salada', 'legumes', 'frutas', 'batata', 'ovos'] },
  { id: 'padaria', name: 'Padaria', emoji: '🥐', desc: 'Pão quentinho de manhã e de tarde, leite e café.', mult: 1.08, minutes: 15, open: 6, close: 21, only: ['pao-frances', 'pao-forma', 'leite', 'cafe-po', 'iogurte'] },
  { id: 'online', name: 'Mercado pelo app', emoji: '📲', desc: 'Entrega em casa em até 2h. Taxa de R$ 12,90 e pedido mínimo de R$ 60.', mult: 1.05, minutes: 10, open: 0, close: 24, online: { fee: 12.9, etaMin: 120, minOrder: 60 } },
];

export const storeById = (id: string) => STORES.find((x) => x.id === id)!;

export interface FoodPlace {
  id: string;
  name: string;
  emoji: string;
  kind: string;
  desc: string;
  price: number;
  satiety: number;
  health: number;
  happiness: number;
  /** tempo no local (sem contar o deslocamento) */
  minutes: number;
  slots: MealSlot[];
  open: number;
  close: number;
  days?: number[];
  /** pede pelo Rango: taxa de entrega e tempo de espera */
  delivery?: { fee: number; eta: number };
  /** pode comer no local */
  dineIn?: boolean;
}

export const PLACES: FoodPlace[] = [
  { id: 'padaria-cafe', name: 'Pão na chapa + pingado', emoji: '☕', kind: 'Padaria', desc: 'Clássico do balcão da padaria.', price: 14, satiety: 25, health: 0, happiness: 2, minutes: 20, slots: ['cafe', 'lanche'], open: 6, close: 21, dineIn: true },
  { id: 'salgado', name: 'Coxinha + suco', emoji: '🥟', kind: 'Lanchonete', desc: 'Lanche rápido no balcão.', price: 15, satiety: 18, health: -1, happiness: 2, minutes: 15, slots: ['lanche', 'cafe'], open: 7, close: 22, dineIn: true },
  { id: 'pf', name: 'Prato feito (PF)', emoji: '🍛', kind: 'Boteco', desc: 'Arroz, feijão, bife, salada e batata frita.', price: 26, satiety: 48, health: 1, happiness: 2, minutes: 35, slots: ['almoco', 'jantar'], open: 11, close: 22, dineIn: true },
  { id: 'quilo', name: 'Self-service por quilo', emoji: '⚖️', kind: 'Restaurante', desc: 'Uns 500 g a R$ 69,90/kg + bebida. Dá para montar um prato saudável.', price: 39, satiety: 48, health: 2, happiness: 2, minutes: 40, slots: ['almoco'], open: 11, close: 15, dineIn: true },
  { id: 'executivo', name: 'Prato executivo', emoji: '🍽️', kind: 'Restaurante', desc: 'Restaurante com garçom: prato, suco e sobremesa.', price: 52, satiety: 55, health: 1, happiness: 4, minutes: 60, slots: ['almoco', 'jantar'], open: 11, close: 23, dineIn: true },
  { id: 'lanchonete', name: 'X-salada + refrigerante', emoji: '🍔', kind: 'Lanchonete', desc: 'Lanche de chapa com fritas.', price: 34, satiety: 40, health: -2, happiness: 4, minutes: 35, slots: ['almoco', 'jantar', 'lanche'], open: 10, close: 24, dineIn: true },
  { id: 'pastel', name: 'Pastel + caldo de cana', emoji: '🥠', kind: 'Feira', desc: 'Só na feira (quarta e domingo de manhã).', price: 22, satiety: 30, health: -1, happiness: 4, minutes: 25, slots: ['lanche', 'almoco'], open: 7, close: 13, days: [0, 3], dineIn: true },
  { id: 'acai', name: 'Açaí 500 ml', emoji: '🍇', kind: 'Açaiteria', desc: 'Com granola e banana.', price: 26, satiety: 25, health: 1, happiness: 4, minutes: 20, slots: ['lanche'], open: 10, close: 23, dineIn: true, delivery: { fee: 5.99, eta: 35 } },
  { id: 'marmitex', name: 'Marmitex caprichada', emoji: '🍱', kind: 'Delivery', desc: 'Comida caseira entregue em casa.', price: 27, satiety: 48, health: 1, happiness: 2, minutes: 20, slots: ['almoco', 'jantar'], open: 10, close: 22, delivery: { fee: 6.99, eta: 40 } },
  { id: 'hamburguer', name: 'Hambúrguer artesanal', emoji: '🍔', kind: 'Hamburgueria', desc: 'Smash duplo com fritas.', price: 49, satiety: 50, health: -2, happiness: 6, minutes: 50, slots: ['jantar', 'almoco'], open: 18, close: 24, dineIn: true, delivery: { fee: 7.99, eta: 45 } },
  { id: 'pizza', name: 'Pizza grande', emoji: '🍕', kind: 'Pizzaria', desc: 'Inteira: sobra para o café de amanhã.', price: 72, satiety: 60, health: -3, happiness: 6, minutes: 30, slots: ['jantar'], open: 18, close: 24, delivery: { fee: 8.99, eta: 50 } },
  { id: 'rodizio-pizza', name: 'Rodízio de pizza', emoji: '🍕', kind: 'Pizzaria', desc: 'Come até não aguentar mais.', price: 79, satiety: 65, health: -3, happiness: 7, minutes: 110, slots: ['jantar'], open: 18, close: 24, dineIn: true },
  { id: 'japones', name: 'Combinado japonês', emoji: '🍣', kind: 'Japonês', desc: '30 peças variadas.', price: 92, satiety: 45, health: 2, happiness: 6, minutes: 70, slots: ['almoco', 'jantar'], open: 11, close: 23, dineIn: true, delivery: { fee: 9.99, eta: 55 } },
  { id: 'churrascaria', name: 'Churrascaria rodízio', emoji: '🥩', kind: 'Churrascaria', desc: 'Picanha, fraldinha e buffet completo.', price: 139, satiety: 70, health: -2, happiness: 9, minutes: 120, slots: ['almoco', 'jantar'], open: 11, close: 23, dineIn: true },
];

export const placeById = (id: string) => PLACES.find((x) => x.id === id)!;

/** Refeição feita no fogão de casa (arroz/macarrão + proteína, salada opcional). */
export const COOK = { satiety: 45, minutes: 45, perMarmita: 10 };
export const AT_HOME = {
  cafe: { satiety: 25, minutes: 15 },
  lanche: { satiety: 12, minutes: 5 },
  pronto: { satiety: 38, minutes: 12 },
  marmita: { satiety: 42, minutes: 15 },
};

export const SLOT_LABEL: Record<MealSlot, string> = { cafe: 'Café da manhã', almoco: 'Almoço', jantar: 'Jantar', lanche: 'Lanche' };
