export const HOUSING = [
  { id: 'pais', name: 'Morar com os pais', rent: 0, utilities: 0.3, happiness: -6, rest: 0 },
  { id: 'quarto', name: 'Quarto alugado', rent: 750, utilities: 0.5, happiness: -2, rest: 2 },
  { id: 'kitnet', name: 'Kitnet', rent: 1200, utilities: 0.8, happiness: 2, rest: 4 },
  { id: 'apto', name: 'Apartamento 2 quartos', rent: 2300, utilities: 1, happiness: 5, rest: 6 },
  { id: 'casa', name: 'Casa com quintal (churrasqueira)', rent: 3600, utilities: 1.3, happiness: 8, rest: 8 },
];
export const housingById = (id: string) => HOUSING.find((h) => h.id === id)!;

export const CARS = [
  { id: 'popular-usado', name: 'Hatch popular usado (2014)', price: 32000, kmPerL: 12, tank: 45, condition: 60 },
  { id: 'popular', name: 'Hatch 1.0 seminovo (2021)', price: 62000, kmPerL: 13.5, tank: 47, condition: 85 },
  { id: 'sedan', name: 'Sedã médio (2023)', price: 118000, kmPerL: 11.5, tank: 55, condition: 95 },
  { id: 'suv', name: 'SUV compacto (0 km)', price: 158000, kmPerL: 10.8, tank: 55, condition: 100 },
];

export const FUEL_PRICE = 6.29; // preço simulado do litro

export interface ShopItem {
  id: string;
  name: string;
  price: number;
  category: 'camisa' | 'cachecol' | 'bola' | 'oficial' | 'historico' | 'casa' | 'eletronico' | 'servico';
  emoji: string;
  clubItem: boolean; // personalizado com o time do jogador
  effect?: Partial<Record<'happiness' | 'passion' | 'reputation' | 'health' | 'energy' | 'stress' | 'tvBonus', number>>;
  desc: string;
}

export const SHOP: ShopItem[] = [
  { id: 'camisa-1', name: 'Camisa oficial I (titular)', price: 399, category: 'camisa', emoji: '👕', clubItem: true, effect: { passion: 4, happiness: 4, reputation: 2 }, desc: 'Modelo da temporada atual.' },
  { id: 'camisa-2', name: 'Camisa oficial II (reserva)', price: 399, category: 'camisa', emoji: '👕', clubItem: true, effect: { passion: 3, happiness: 3, reputation: 1 }, desc: 'Uniforme reserva da temporada.' },
  { id: 'camisa-retro', name: 'Camisa retrô', price: 249, category: 'camisa', emoji: '🎽', clubItem: true, effect: { passion: 3, happiness: 3, reputation: 2 }, desc: 'Réplica de uma camisa histórica.' },
  { id: 'cachecol', name: 'Cachecol do clube', price: 89, category: 'cachecol', emoji: '🧣', clubItem: true, effect: { passion: 2, happiness: 2 }, desc: 'Indispensável na arquibancada.' },
  { id: 'bola', name: 'Bola oficial do clube', price: 179, category: 'bola', emoji: '⚽', clubItem: true, effect: { happiness: 2 }, desc: 'Para pelada e coleção.' },
  { id: 'bone', name: 'Boné oficial', price: 129, category: 'oficial', emoji: '🧢', clubItem: true, effect: { passion: 1, happiness: 1 }, desc: 'Produto oficial licenciado.' },
  { id: 'bandeira', name: 'Bandeira 1,5 m', price: 149, category: 'oficial', emoji: '🚩', clubItem: true, effect: { passion: 2, reputation: 1 }, desc: 'Para levar ao estádio ou decorar o quarto.' },
  { id: 'caneca', name: 'Caneca do clube', price: 59, category: 'oficial', emoji: '☕', clubItem: true, effect: { happiness: 1 }, desc: 'Café com escudo.' },
  { id: 'quadro', name: 'Quadro de título histórico', price: 320, category: 'historico', emoji: '🖼️', clubItem: true, effect: { passion: 3, happiness: 2 }, desc: 'Pôster emoldurado de uma conquista do clube.' },
  { id: 'chuteira', name: 'Chuteira para pelada', price: 289, category: 'oficial', emoji: '👟', clubItem: false, effect: { health: 2 }, desc: 'Melhora o rendimento na pelada de quinta.' },
  { id: 'tv', name: 'Smart TV 55"', price: 2999, category: 'eletronico', emoji: '📺', clubItem: false, effect: { happiness: 6, tvBonus: 1 }, desc: 'Assistir aos jogos em casa fica muito melhor.' },
  { id: 'streaming', name: 'Assinatura de streaming esportivo (anual)', price: 359, category: 'servico', emoji: '📡', clubItem: false, effect: { tvBonus: 1, happiness: 2 }, desc: 'Garante todos os jogos na TV.' },
  { id: 'videogame', name: 'Videogame + jogo de futebol', price: 3899, category: 'eletronico', emoji: '🎮', clubItem: false, effect: { happiness: 8, stress: -6 }, desc: 'Diversão e alívio de estresse.' },
  { id: 'celular', name: 'Celular novo', price: 2499, category: 'eletronico', emoji: '📱', clubItem: false, effect: { happiness: 5 }, desc: 'Fotos melhores no estádio.' },
  { id: 'sofa', name: 'Sofá retrátil', price: 2190, category: 'casa', emoji: '🛋️', clubItem: false, effect: { happiness: 4, energy: 2 }, desc: 'Conforto para os jogos em casa.' },
  { id: 'churrasqueira', name: 'Churrasqueira portátil', price: 449, category: 'casa', emoji: '🔥', clubItem: false, effect: { happiness: 2 }, desc: 'Libera churrascos mais baratos com amigos.' },
  { id: 'estante', name: 'Estante para coleção', price: 690, category: 'casa', emoji: '🗄️', clubItem: false, effect: { happiness: 2 }, desc: 'Aumenta o limite de itens expostos no quarto.' },
  { id: 'roupas', name: 'Roupas novas', price: 450, category: 'casa', emoji: '👖', clubItem: false, effect: { happiness: 4 }, desc: 'Ajuda em encontros e entrevistas.' },
];

export const MEALS = [
  { id: 'casa', name: 'Cozinhar em casa', price: 0, satiety: 45, health: 1, happiness: 0, minutes: 50 },
  { id: 'delivery', name: 'Pedir delivery', price: 42, satiety: 50, health: -1, happiness: 3, minutes: 40 },
  { id: 'restaurante', name: 'Restaurante', price: 75, satiety: 55, health: 0, happiness: 5, minutes: 80 },
  { id: 'lanche', name: 'Lanche rápido', price: 22, satiety: 25, health: -2, happiness: 1, minutes: 15 },
];
