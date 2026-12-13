// Moradia: tipos de imóvel, bairros e mobília. Preços e anúncios são simulados.

export type DwellingType = 'quarto' | 'republica' | 'kitnet' | 'loft' | 'apto1' | 'apto2' | 'cobertura' | 'casa' | 'casacond' | 'sobrado' | 'chacara';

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
  { id: 'republica', name: 'Vaga em república', emoji: '🛋️', legacy: 'quarto', area: [9, 14], rooms: [1, 1], priceFactor: 0.9, sale: false, furnishable: true, rest: 2, happiness: 0 },
  { id: 'kitnet', name: 'Kitnet / studio', emoji: '🚪', legacy: 'kitnet', area: [20, 32], rooms: [1, 1], priceFactor: 1.1, sale: true, furnishable: true, rest: 4, happiness: 2 },
  { id: 'loft', name: 'Loft moderno', emoji: '🏬', legacy: 'apto', area: [38, 60], rooms: [1, 1], priceFactor: 1.3, sale: true, furnishable: true, rest: 6, happiness: 5 },
  { id: 'apto1', name: 'Apartamento 1 quarto', emoji: '🏢', legacy: 'apto', area: [34, 46], rooms: [1, 1], priceFactor: 1, sale: true, furnishable: true, rest: 5, happiness: 3 },
  { id: 'apto2', name: 'Apartamento 2 quartos', emoji: '🏙️', legacy: 'apto', area: [54, 76], rooms: [2, 2], priceFactor: 1, sale: true, furnishable: true, rest: 6, happiness: 5 },
  { id: 'cobertura', name: 'Cobertura', emoji: '🌆', legacy: 'apto', area: [110, 190], rooms: [3, 4], priceFactor: 1.5, sale: true, furnishable: false, rest: 8, happiness: 9 },
  { id: 'casa', name: 'Casa com quintal', emoji: '🏡', legacy: 'casa', area: [85, 140], rooms: [2, 3], priceFactor: 0.82, sale: true, furnishable: false, rest: 8, happiness: 8 },
  { id: 'casacond', name: 'Casa em condomínio', emoji: '🏘️', legacy: 'casa', area: [120, 220], rooms: [3, 4], priceFactor: 1.05, sale: true, furnishable: false, rest: 8, happiness: 10 },
  { id: 'sobrado', name: 'Sobrado', emoji: '🏠', legacy: 'casa', area: [130, 200], rooms: [3, 4], priceFactor: 0.8, sale: true, furnishable: false, rest: 8, happiness: 9 },
  { id: 'chacara', name: 'Chácara / sítio', emoji: '🌳', legacy: 'casa', area: [1000, 5000], rooms: [2, 4], priceFactor: 0.07, sale: true, furnishable: false, rest: 8, happiness: 10 },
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

// ---------- Itens da casa (eletro, móveis, decoração, lazer, torcedor, segurança) ----------

export type ItemCat = 'eletro' | 'moveis' | 'decor' | 'lazer' | 'torcedor' | 'seguranca';
export const ITEM_CATS: { id: ItemCat; name: string; emoji: string }[] = [
  { id: 'eletro', name: 'Eletrodomésticos', emoji: '🔌' },
  { id: 'moveis', name: 'Móveis', emoji: '🛋️' },
  { id: 'decor', name: 'Decoração', emoji: '🖼️' },
  { id: 'lazer', name: 'Lazer', emoji: '🎮' },
  { id: 'torcedor', name: 'Cantinho do torcedor', emoji: '⚽' },
  { id: 'seguranca', name: 'Segurança e tecnologia', emoji: '🛡️' },
];

export interface HomeItemDef {
  id: string;
  cat: ItemCat;
  name: string;
  emoji: string;
  price: number;
  desc: string;
  /** pontos de conforto (soma limitada) */
  comfort: number;
  /** humor diário (soma limitada) */
  happy: number;
  /** muda a conta de energia (ex.: -0.3 = 30% menor) */
  energy?: number;
  /** pontos de segurança */
  safety?: number;
  /** evita esse problema da casa */
  prevents?: string;
  /** reduz o estresse todo dia (pontos/dia) */
  calm?: number;
  /** exige tipo de imóvel */
  need?: 'casa' | 'proprio';
}

const I = (id: string, cat: ItemCat, emoji: string, name: string, price: number, desc: string, comfort: number, happy: number, x: Partial<HomeItemDef> = {}): HomeItemDef =>
  ({ id, cat, emoji, name, price, desc, comfort, happy, ...x });

export const HOME_ITEMS: HomeItemDef[] = [
  I('fogao', 'eletro', '🔥', 'Fogão 5 bocas', 1300, 'Cozinhar de verdade.', 2, 0),
  I('micro', 'eletro', '📟', 'Micro-ondas', 480, 'Esquenta a marmita em 2 minutos.', 1, 0),
  I('maqlavar', 'eletro', '🧺', 'Máquina de lavar', 1900, 'Chega de lavanderia.', 3, 0),
  I('lavalouca', 'eletro', '🍽️', 'Lava-louças', 3200, 'Sobra tempo e paciência.', 2, 0, { calm: 0.3 }),
  I('robo', 'eletro', '🤖', 'Robô aspirador', 1800, 'Casa limpa sozinha.', 3, 0, { calm: 0.2 }),
  I('cafe', 'eletro', '☕', 'Cafeteira expresso', 650, 'Manhã mais feliz.', 1, 0.3),
  I('airfryer', 'eletro', '🍟', 'Air fryer', 480, 'Petisco de jogo em 10 minutos.', 1, 0.3),
  I('adega', 'eletro', '🍺', 'Cervejeira', 1700, 'Cerveja gelada para a resenha.', 1, 0.4),
  I('guarda', 'moveis', '🚪', 'Guarda-roupa', 1500, 'Roupa e camisas organizadas.', 3, 0),
  I('estante', 'moveis', '📚', 'Estante e rack', 900, 'Lugar para tudo.', 2, 0),
  I('mesa', 'moveis', '🪑', 'Mesa de jantar 4 lugares', 1400, 'Receber a galera sentado.', 3, 0.2),
  I('poltrona', 'moveis', '💺', 'Poltrona reclinável', 1600, 'Soneca depois do almoço.', 2, 0.3, { calm: 0.2 }),
  I('sofacama', 'moveis', '🛏️', 'Sofá-cama', 2400, 'Amigo dorme em casa.', 2, 0.2),
  I('escriv', 'moveis', '🖥️', 'Escrivaninha gamer', 1700, 'Setup bonito.', 2, 0.3),
  I('tapete', 'decor', '🟫', 'Tapete', 380, 'Sala mais aconchegante.', 2, 0),
  I('cortina', 'decor', '🪟', 'Cortinas blackout', 520, 'Dorme até mais tarde.', 2, 0),
  I('quadros', 'decor', '🖼️', 'Quadros e porta-retratos', 450, 'Cara de lar.', 1, 0.4),
  I('plantas', 'decor', '🪴', 'Plantas', 260, 'Verde dentro de casa.', 1, 0.4, { calm: 0.2 }),
  I('luz', 'decor', '💡', 'Iluminação em LED', 700, 'Clima bom à noite.', 2, 0.2, { energy: -0.04 }),
  I('espelho', 'decor', '🪞', 'Espelho grande', 350, 'Ajuda na hora de sair.', 1, 0.1),
  I('reforma', 'decor', '🎨', 'Pintura premium', 2800, 'Paredes novas.', 3, 0.4),
  I('video', 'lazer', '🎮', 'Videogame', 3800, 'FIFA com a galera.', 1, 1),
  I('som', 'lazer', '🔊', 'Caixa de som / soundbar', 1200, 'Música e jogo no talo.', 1, 0.6),
  I('rede', 'lazer', '🏝️', 'Rede de descanso', 220, 'Preguiça na varanda.', 1, 0.3, { calm: 0.3 }),
  I('sinuca', 'lazer', '🎱', 'Mesa de sinuca', 5200, 'Diversão em casa.', 1, 1.2, { need: 'casa' }),
  I('churras', 'lazer', '🥩', 'Churrasqueira', 2600, 'Churrasco antes do jogo.', 2, 1.2, { need: 'casa' }),
  I('piscina', 'lazer', '🏊', 'Piscina', 28000, 'Fim de semana de resort.', 4, 2, { need: 'casa' }),
  I('horta', 'lazer', '🥬', 'Horta e pomar', 900, 'Tempero fresco.', 1, 0.5, { need: 'casa', calm: 0.3 }),
  I('bandeira', 'torcedor', '🏴', 'Bandeira do time', 180, 'Paixão na parede.', 0, 0.8),
  I('camisa', 'torcedor', '👕', 'Camisa emoldurada', 650, 'Camisa de jogo histórica.', 1, 1),
  I('taca', 'torcedor', '🏆', 'Sala de troféus', 1800, 'Estante só dos seus títulos.', 1, 1.4),
  I('neon', 'torcedor', '✨', 'Painel de neon do clube', 900, 'Brilha no escuro.', 1, 0.9),
  I('estadiomini', 'torcedor', '🏟️', 'Maquete do estádio', 1400, 'Réplica em escala.', 0, 1.1),
  I('barzinho', 'torcedor', '🍻', 'Barzinho do time', 4200, 'Boteco temático em casa.', 2, 1.6),
  I('telao', 'torcedor', '📽️', 'Projetor 120"', 5200, 'Jogo no tamanho do estádio.', 1, 1.8),
  I('camera', 'seguranca', '📹', 'Câmeras de segurança', 1200, 'Olho em tudo.', 0, 0, { safety: 8, prevents: 'furto' }),
  I('alarme', 'seguranca', '🚨', 'Alarme monitorado', 1600, 'Dorme tranquilo.', 0, 0.2, { safety: 10, prevents: 'furto' }),
  I('cerca', 'seguranca', '⚡', 'Cerca elétrica e portão', 2800, 'Casa blindada.', 0, 0.2, { safety: 10, need: 'casa' }),
  I('solar', 'seguranca', '☀️', 'Energia solar', 18000, 'Conta de luz cai 70%.', 0, 0.3, { energy: -0.7, need: 'proprio' }),
  I('cisterna', 'seguranca', '💧', 'Calhas e cisterna', 2400, 'Evita alagamento.', 1, 0, { prevents: 'alagamento', need: 'casa' }),
  I('smart', 'seguranca', '📱', 'Casa inteligente', 3000, 'Luz e ar no celular.', 1, 0.5, { energy: -0.08 }),
];
export const itemById = (id: string) => HOME_ITEMS.find((i) => i.id === id)!;
