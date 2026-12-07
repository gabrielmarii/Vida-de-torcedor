// Catálogo de presentes (preços simulados) e gostos. Sem marcas reais.
export type GiftTag = 'futebol' | 'bebida' | 'comida' | 'tech' | 'casa' | 'romantico' | 'fofura' | 'estilo' | 'cultura' | 'lazer' | 'saude';

export const TAG_INFO: Record<GiftTag, { label: string; emoji: string }> = {
  futebol: { label: 'futebol', emoji: '⚽' },
  bebida: { label: 'bebidas', emoji: '🍻' },
  comida: { label: 'comida', emoji: '🍰' },
  tech: { label: 'tecnologia', emoji: '🎧' },
  casa: { label: 'coisas de casa', emoji: '🏠' },
  romantico: { label: 'romance', emoji: '💕' },
  fofura: { label: 'mimos', emoji: '🧸' },
  estilo: { label: 'estilo e moda', emoji: '👕' },
  cultura: { label: 'livros e música', emoji: '📚' },
  lazer: { label: 'diversão', emoji: '🎮' },
  saude: { label: 'bem-estar', emoji: '💆' },
};

export const GIFT_TAGS = Object.keys(TAG_INFO) as GiftTag[];

export type GiftFor = 'todos' | 'adulto' | 'amorosa' | 'crianca';

export interface GiftDef {
  id: string;
  name: string;
  emoji: string;
  price: number;
  tags: GiftTag[];
  /** quem faz sentido receber (a criança não ganha vinho; amigo não ganha joia) */
  for: GiftFor;
  /** texto curto de apoio */
  desc: string;
  /** item do clube: 'dele' usa o clube de quem recebe; 'meu' usa o clube do jogador */
  club?: 'dele' | 'meu';
  /** presente barato e feito à mão: vale pelo carinho */
  handmade?: boolean;
}

export const GIFTS: GiftDef[] = [
  { id: 'cartao', name: 'Cartão escrito à mão', emoji: '💌', price: 15, tags: ['fofura'], for: 'todos', desc: 'Barato, mas pesa no coração.', handmade: true },
  { id: 'meias', name: 'Kit de meias do time', emoji: '🧦', price: 45, tags: ['futebol', 'estilo'], for: 'adulto', desc: 'Presente clássico de torcedor.', club: 'dele' },
  { id: 'cachecol', name: 'Cachecol do clube', emoji: '🧣', price: 95, tags: ['futebol', 'estilo'], for: 'todos', desc: 'Pro frio da arquibancada.', club: 'dele' },
  { id: 'camisa', name: 'Camisa oficial do clube', emoji: '👕', price: 349, tags: ['futebol', 'estilo'], for: 'todos', desc: 'A do time DELE(A).', club: 'dele' },
  { id: 'camisa-meu', name: 'Camisa do meu time', emoji: '😏', price: 349, tags: ['futebol', 'estilo'], for: 'adulto', desc: 'Pra converter. Vai cair bem?', club: 'meu' },
  { id: 'camisa-retro', name: 'Camisa retrô', emoji: '🏆', price: 420, tags: ['futebol', 'estilo', 'cultura'], for: 'adulto', desc: 'Edição saudosista de clube.', club: 'dele' },
  { id: 'bola', name: 'Bola de futebol', emoji: '⚽', price: 190, tags: ['futebol', 'lazer'], for: 'todos', desc: 'Pra pelada de domingo.' },
  { id: 'cerveja', name: 'Caixa de cerveja artesanal', emoji: '🍺', price: 95, tags: ['bebida', 'comida'], for: 'adulto', desc: 'Seis rótulos diferentes.' },
  { id: 'churrasco', name: 'Kit churrasco', emoji: '🥩', price: 160, tags: ['comida', 'bebida', 'casa'], for: 'adulto', desc: 'Carne, tempero e carvão.' },
  { id: 'vinho', name: 'Vinho de boa safra', emoji: '🍷', price: 170, tags: ['bebida', 'romantico'], for: 'adulto', desc: 'Pra abrir com calma.' },
  { id: 'bolo', name: 'Bolo confeitado', emoji: '🎂', price: 75, tags: ['comida', 'fofura'], for: 'todos', desc: 'Com a sua mensagem em cima.' },
  { id: 'cesta', name: 'Cesta de café da manhã', emoji: '🧺', price: 130, tags: ['comida', 'fofura', 'casa'], for: 'todos', desc: 'Chega quentinha na porta.' },
  { id: 'chocolate', name: 'Caixa de chocolates', emoji: '🍫', price: 65, tags: ['comida', 'romantico', 'fofura'], for: 'todos', desc: 'Nunca erra muito.' },
  { id: 'flores', name: 'Buquê de flores', emoji: '💐', price: 95, tags: ['romantico', 'fofura', 'casa'], for: 'todos', desc: 'Bonito e perfumado.' },
  { id: 'planta', name: 'Vaso de planta', emoji: '🪴', price: 55, tags: ['casa', 'fofura'], for: 'todos', desc: 'Dá vida pra casa.' },
  { id: 'perfume', name: 'Perfume', emoji: '🧴', price: 290, tags: ['estilo', 'romantico'], for: 'adulto', desc: 'Frasco grande, cheiro bom.' },
  { id: 'fone', name: 'Fone Bluetooth', emoji: '🎧', price: 260, tags: ['tech', 'lazer'], for: 'adulto', desc: 'Som bom e sem fio.' },
  { id: 'powerbank', name: 'Carregador portátil', emoji: '🔋', price: 120, tags: ['tech'], for: 'adulto', desc: 'Salva viagem e dia de jogo.' },
  { id: 'jogo', name: 'Jogo de videogame', emoji: '🎮', price: 250, tags: ['lazer', 'tech'], for: 'adulto', desc: 'Lançamento da temporada.' },
  { id: 'livro', name: 'Livro', emoji: '📖', price: 60, tags: ['cultura'], for: 'todos', desc: 'Um bom romance ou uma biografia.' },
  { id: 'vinil', name: 'Disco de vinil', emoji: '💿', price: 130, tags: ['cultura', 'estilo'], for: 'adulto', desc: 'Pra quem gosta de música de verdade.' },
  { id: 'panelas', name: 'Jogo de panelas', emoji: '🍳', price: 210, tags: ['casa', 'comida'], for: 'adulto', desc: 'Útil de verdade.' },
  { id: 'air-fryer', name: 'Fritadeira elétrica', emoji: '🍟', price: 390, tags: ['casa', 'comida', 'tech'], for: 'adulto', desc: 'Todo mundo quer uma.' },
  { id: 'massagem', name: 'Vale-massagem', emoji: '💆', price: 170, tags: ['saude', 'fofura'], for: 'adulto', desc: 'Uma tarde de descanso.' },
  { id: 'jantar', name: 'Vale-jantar para dois', emoji: '🍽️', price: 240, tags: ['romantico', 'comida', 'lazer'], for: 'amorosa', desc: 'Restaurante com vela e tudo.' },
  { id: 'joia', name: 'Joia (colar ou relógio)', emoji: '💍', price: 680, tags: ['romantico', 'estilo'], for: 'amorosa', desc: 'Presente pra marcar data.' },
  { id: 'fimdesemana', name: 'Fim de semana a dois', emoji: '🏨', price: 1250, tags: ['romantico', 'lazer'], for: 'amorosa', desc: 'Pousada, café e sem relógio.' },
  { id: 'pelucia', name: 'Pelúcia', emoji: '🧸', price: 70, tags: ['fofura'], for: 'todos', desc: 'Macia e inofensiva.' },
  { id: 'brinquedo', name: 'Brinquedo', emoji: '🚗', price: 110, tags: ['lazer', 'fofura'], for: 'crianca', desc: 'Pra brincar sem parar.' },
  { id: 'kit-torcedor', name: 'Kit mini torcedor', emoji: '🥅', price: 150, tags: ['futebol', 'lazer'], for: 'crianca', desc: 'Camisetinha, bola e bandeira.', club: 'dele' },
];

export const giftById = (id: string): GiftDef => GIFTS.find((g) => g.id === id) ?? GIFTS[0];

/** Presentes simples para amigos de infância / sem ocasião: preço de referência por proximidade (R$). */
export const COMFORT_GIFT = { amigo1: 60, amigo2: 100, amigo3: 180, amigo4: 300, amigo5: 500, colega: 60, rival: 60, familia: 220, parceiro: 450, crianca: 150 };
