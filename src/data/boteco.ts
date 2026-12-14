// Boteco do Seu Valdir: nome e dono fictícios, cardápio e níveis de freguesia (preços simulados).

export const BOTECO = {
  name: 'Boteco do Seu Valdir',
  short: 'Seu Valdir',
  owner: 'Seu Valdir',
  emoji: '🍻',
  open: 11,
  /** fecha às 2h da manhã */
  closeNext: 2,
  slogan: 'Cerveja gelada, porção na chapa e o jogo do seu time no som.',
} as const;

export type MenuKind = 'bebida' | 'petisco' | 'refeicao';
export interface MenuItem {
  id: string;
  name: string;
  emoji: string;
  kind: MenuKind;
  price: number;
  /** doses de álcool (0 = sem álcool) */
  units: number;
  satiety: number;
  health: number;
  happiness: number;
  desc: string;
}

export const MENU: MenuItem[] = [
  { id: 'chopp', name: 'Chopp gelado', emoji: '🍺', kind: 'bebida', price: 12, units: 1, satiety: 4, health: -0.3, happiness: 3, desc: 'Tulipa bem tirada, colarinho de dois dedos.' },
  { id: 'longneck', name: 'Long neck', emoji: '🍻', kind: 'bebida', price: 14, units: 1, satiety: 3, health: -0.3, happiness: 3, desc: 'Estupidamente gelada.' },
  { id: 'caipirinha', name: 'Caipirinha', emoji: '🍋', kind: 'bebida', price: 18, units: 1.5, satiety: 2, health: -0.4, happiness: 4, desc: 'Limão, cachaça da região e gelo.' },
  { id: 'refri', name: 'Refrigerante', emoji: '🥤', kind: 'bebida', price: 7, units: 0, satiety: 3, health: -0.2, happiness: 1, desc: 'Lata gelada.' },
  { id: 'agua', name: 'Água com gás', emoji: '💧', kind: 'bebida', price: 5, units: 0, satiety: 0, health: 0.3, happiness: 0, desc: 'Para quem vai dirigir.' },
  { id: 'fritas', name: 'Porção de fritas', emoji: '🍟', kind: 'petisco', price: 32, units: 0, satiety: 26, health: -1, happiness: 3, desc: 'Cheddar e bacon por cima.' },
  { id: 'calabresa', name: 'Calabresa acebolada', emoji: '🌭', kind: 'petisco', price: 38, units: 0, satiety: 30, health: -1, happiness: 3, desc: 'Chega fumegando na tábua.' },
  { id: 'torresmo', name: 'Torresmo crocante', emoji: '🥓', kind: 'petisco', price: 34, units: 0, satiety: 24, health: -1.5, happiness: 4, desc: 'Sequinho, do jeito da casa.' },
  { id: 'pastel', name: 'Pastel de carne', emoji: '🥟', kind: 'petisco', price: 14, units: 0, satiety: 15, health: -0.5, happiness: 2, desc: 'Sai da fritadeira na hora.' },
  { id: 'caldinho', name: 'Caldinho de feijão', emoji: '🍲', kind: 'petisco', price: 16, units: 0, satiety: 18, health: 0.3, happiness: 3, desc: 'O queridinho da madrugada.' },
  { id: 'pf', name: 'PF do Valdir', emoji: '🍛', kind: 'refeicao', price: 28, units: 0, satiety: 48, health: 1, happiness: 2, desc: 'Arroz, feijão, bife acebolado, ovo e batata frita.' },
];

export const menuById = (id: string) => MENU.find((m) => m.id === id)!;

export interface BotecoLevel {
  id: string;
  name: string;
  emoji: string;
  min: number;
  discount: number;
  tabLimit: number;
  perk: string;
}

export const LEVELS: BotecoLevel[] = [
  { id: 'novo', name: 'Cliente novo', emoji: '🙂', min: 0, discount: 0, tabLimit: 0, perk: 'Ainda não te conhecem. Sem fiado e com consumo mínimo na reserva.' },
  { id: 'conhecido', name: 'Conhecido', emoji: '👋', min: 15, discount: 0.03, tabLimit: 80, perk: 'Seu Valdir já sabe seu nome: 3% de desconto e fiado até R$ 80.' },
  { id: 'fregues', name: 'Freguês', emoji: '🤝', min: 35, discount: 0.05, tabLimit: 200, perk: '5% de desconto, fiado até R$ 200 e reserva sem consumo mínimo.' },
  { id: 'casa', name: 'Da casa', emoji: '🏠', min: 60, discount: 0.08, tabLimit: 400, perk: '8% de desconto, fiado até R$ 400 e mesa cativa com a sua placa.' },
  { id: 'lenda', name: 'Lenda do balcão', emoji: '🏆', min: 85, discount: 0.12, tabLimit: 800, perk: '12% de desconto, fiado até R$ 800 e uma saideira por conta da casa.' },
];

export const levelFor = (rapport: number) => [...LEVELS].reverse().find((l) => rapport >= l.min) ?? LEVELS[0];
export const nextLevel = (rapport: number) => LEVELS.find((l) => l.min > rapport) ?? null;
