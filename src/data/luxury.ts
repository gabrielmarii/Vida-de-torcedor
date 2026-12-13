// Alto padrão: loja de luxo, experiências e projetos para quem tem milhões.
// Tudo SIMULADO (marcas e itens genéricos; preços fictícios).

export type LuxCat = 'relogio' | 'joia' | 'arte' | 'memorabilia' | 'vinho' | 'estadio' | 'barco' | 'ar';

export interface LuxItem {
  id: string; name: string; emoji: string; cat: LuxCat; desc: string;
  price: number;
  /** patrimônio mínimo (faixa) para a vitrine liberar */
  tier: 1 | 2 | 3 | 4 | 5;
  /** manutenção+seguro+imposto por ano (% do valor de compra) */
  upkeep: number;
  /** valorização (+) ou desvalorização (−) por ano */
  drift: number;
  /** quanto do valor atual recebe ao vender */
  resale: number;
  /** felicidade e status por mês de posse */
  joy: number; status: number; fan: number;
  /** só um deste item */
  unique?: boolean;
}

export const TIERS = [
  { id: 1 as const, name: 'Alto padrão', min: 1_000_000, emoji: '🥈' },
  { id: 2 as const, name: 'Elite', min: 5_000_000, emoji: '🥇' },
  { id: 3 as const, name: 'Magnata', min: 25_000_000, emoji: '💎' },
  { id: 4 as const, name: 'Bilionário', min: 100_000_000, emoji: '👑' },
  { id: 5 as const, name: 'Lenda', min: 500_000_000, emoji: '🌟' },
];

export const LUX_CATS: Record<LuxCat, string> = {
  relogio: '⌚ Relógios', joia: '💍 Joias', arte: '🖼️ Arte', memorabilia: '🏆 Memorabilia', vinho: '🍷 Adega',
  estadio: '🏟️ Estádio', barco: '🛥️ Mar', ar: '✈️ Ar',
};

export const LUX_ITEMS: LuxItem[] = [
  // relógios
  { id: 'rel-classico', name: 'Relógio suíço clássico', emoji: '⌚', cat: 'relogio', desc: 'Automático, caixa de ouro. Peça de herança.', price: 180_000, tier: 1, upkeep: 0.01, drift: 0.05, resale: 0.9, joy: 0.3, status: 2, fan: 0 },
  { id: 'rel-colecao', name: 'Relógio de coleção (edição limitada)', emoji: '⌚', cat: 'relogio', desc: 'Complicação rara, lista de espera de anos. Valoriza.', price: 1_400_000, tier: 2, upkeep: 0.012, drift: 0.09, resale: 0.92, joy: 0.5, status: 6, fan: 0 },
  // joias
  { id: 'joia-colar', name: 'Colar de diamantes', emoji: '💎', cat: 'joia', desc: 'Para presentear ou exibir em gala.', price: 450_000, tier: 1, upkeep: 0.015, drift: 0.03, resale: 0.8, joy: 0.4, status: 3, fan: 0 },
  { id: 'joia-anel', name: 'Anel de diamante raro', emoji: '💍', cat: 'joia', desc: 'Pedra lapidada sob medida.', price: 2_200_000, tier: 2, upkeep: 0.015, drift: 0.04, resale: 0.82, joy: 0.6, status: 6, fan: 0 },
  { id: 'joia-taca', name: 'Taça de ouro maciço (réplica do seu clube)', emoji: '🏆', cat: 'joia', desc: 'Réplica em ouro 18k da taça mais sonhada pela torcida.', price: 3_000_000, tier: 2, upkeep: 0.01, drift: 0.04, resale: 0.85, joy: 0.8, status: 5, fan: 0.3 },
  // arte
  { id: 'arte-moderna', name: 'Tela de arte moderna', emoji: '🖼️', cat: 'arte', desc: 'Pintor brasileiro consagrado, leilão de Nova York.', price: 2_500_000, tier: 2, upkeep: 0.008, drift: 0.07, resale: 0.88, joy: 0.5, status: 5, fan: 0 },
  { id: 'arte-escultura', name: 'Escultura em bronze', emoji: '🗿', cat: 'arte', desc: 'Peça única para o jardim ou saguão.', price: 6_000_000, tier: 3, upkeep: 0.008, drift: 0.06, resale: 0.85, joy: 0.6, status: 8, fan: 0 },
  { id: 'arte-mestre', name: 'Obra de mestre europeu', emoji: '🎨', cat: 'arte', desc: 'Museu ofereceu emprestar; você disse não.', price: 45_000_000, tier: 4, upkeep: 0.01, drift: 0.08, resale: 0.9, joy: 1, status: 20, fan: 0 },
  // memorabilia
  { id: 'mem-chuteira', name: 'Chuteira de decisão (leilão)', emoji: '👟', cat: 'memorabilia', desc: 'Usada por um craque numa final histórica, com certificado.', price: 350_000, tier: 1, upkeep: 0.005, drift: 0.06, resale: 0.85, joy: 0.5, status: 2, fan: 0.4 },
  { id: 'mem-camisa', name: 'Camisa histórica leiloada', emoji: '👕', cat: 'memorabilia', desc: 'Camisa de título do seu clube, suada e autenticada.', price: 800_000, tier: 1, upkeep: 0.005, drift: 0.08, resale: 0.88, joy: 0.8, status: 3, fan: 0.6 },
  { id: 'mem-bola', name: 'Bola de final de Copa (leilão)', emoji: '⚽', cat: 'memorabilia', desc: 'A bola que rolou na decisão. Vitrine blindada.', price: 4_500_000, tier: 2, upkeep: 0.006, drift: 0.07, resale: 0.88, joy: 1, status: 6, fan: 0.8 },
  { id: 'mem-museu', name: 'Sala-museu do seu clube', emoji: '🏛️', cat: 'memorabilia', desc: 'Coleção completa de relíquias com curador e guia.', price: 18_000_000, tier: 3, upkeep: 0.02, drift: 0.03, resale: 0.6, joy: 1.5, status: 10, fan: 1.5, unique: true },
  // adega
  { id: 'vinho-adega', name: 'Adega climatizada com rótulos raros', emoji: '🍷', cat: 'vinho', desc: 'Safras antigas; abre uma por boas ocasiões.', price: 900_000, tier: 1, upkeep: 0.02, drift: 0.05, resale: 0.8, joy: 0.5, status: 3, fan: 0 },
  // estádio
  { id: 'cad-cativa', name: 'Cadeira cativa vitalícia', emoji: '💺', cat: 'estadio', desc: 'Seu lugar no estádio do seu time, pela vida toda.', price: 1_200_000, tier: 1, upkeep: 0.01, drift: 0, resale: 0.5, joy: 1, status: 3, fan: 0.5, unique: true },
  { id: 'camarote', name: 'Camarote vitalício', emoji: '🥂', cat: 'estadio', desc: 'Camarote privativo no estádio do seu time, com buffet e vista do gramado.', price: 5_500_000, tier: 2, upkeep: 0.03, drift: 0.01, resale: 0.5, joy: 2, status: 8, fan: 1, unique: true },
  { id: 'naming', name: 'Naming rights de um setor do estádio', emoji: '🏷️', cat: 'estadio', desc: 'O setor leva o seu nome. A torcida canta.', price: 30_000_000, tier: 3, upkeep: 0.02, drift: 0, resale: 0.3, joy: 2, status: 14, fan: 3, unique: true },
  // mar
  { id: 'lancha', name: 'Lancha esportiva', emoji: '🚤', cat: 'barco', desc: 'Final de semana no litoral, marina própria.', price: 1_800_000, tier: 1, upkeep: 0.08, drift: -0.08, resale: 0.7, joy: 1.2, status: 5, fan: 0 },
  { id: 'iate', name: 'Iate de 80 pés', emoji: '🛥️', cat: 'barco', desc: 'Tripulação, cabines e heliponto pequeno. Custa caro manter.', price: 35_000_000, tier: 3, upkeep: 0.1, drift: -0.07, resale: 0.65, joy: 3, status: 16, fan: 0.5 },
  { id: 'superiate', name: 'Superiate com piscina', emoji: '🚢', cat: 'barco', desc: 'Dá a volta ao mundo seguindo o seu time.', price: 220_000_000, tier: 5, upkeep: 0.09, drift: -0.06, resale: 0.6, joy: 6, status: 40, fan: 1, unique: true },
  // ar
  { id: 'heli', name: 'Helicóptero particular', emoji: '🚁', cat: 'ar', desc: 'Do heliponto do prédio ao estádio sem trânsito.', price: 12_000_000, tier: 3, upkeep: 0.07, drift: -0.05, resale: 0.7, joy: 2, status: 12, fan: 0.4 },
  { id: 'jatinho', name: 'Jatinho executivo', emoji: '🛩️', cat: 'ar', desc: 'Tripulação e hangar. O time joga no Norte? Você chega antes do ônibus.', price: 85_000_000, tier: 4, upkeep: 0.07, drift: -0.05, resale: 0.7, joy: 4, status: 30, fan: 0.8, unique: true },
  { id: 'jato-grande', name: 'Jato de longo alcance', emoji: '✈️', cat: 'ar', desc: 'Atravessa o Atlântico sem escala para ver a final.', price: 300_000_000, tier: 5, upkeep: 0.06, drift: -0.04, resale: 0.7, joy: 6, status: 50, fan: 1, unique: true },
];

export const luxItem = (id: string) => LUX_ITEMS.find((x) => x.id === id);

// ---------- Experiências (gasto único, memória e efeito imediato) ----------

export interface LuxExp {
  id: string; name: string; emoji: string; desc: string;
  price: number; tier: 1 | 2 | 3 | 4 | 5;
  joy: number; fan: number; xp: number;
  /** dias até poder repetir */
  cooldown: number;
  /** tema da memória na estante */
  art: string; hue: number;
}

export const LUX_EXPS: LuxExp[] = [
  { id: 'jantar-chef', name: 'Jantar de chef estrelado', emoji: '🍽️', desc: 'Menu degustação com harmonização para você e quem quiser levar.', price: 40_000, tier: 1, joy: 8, fan: 0, xp: 15, cooldown: 10, art: '🍽️', hue: 30 },
  { id: 'camarote-vip', name: 'Camarote VIP + hospitalidade num jogo', emoji: '🥂', desc: 'Camarote, buffet e bebidas liberadas, cumprimentando a diretoria.', price: 120_000, tier: 1, joy: 14, fan: 1, xp: 30, cooldown: 7, art: '🥂', hue: 45 },
  { id: 'tour-exclusivo', name: 'Tour exclusivo pelo estádio e vestiários', emoji: '🏟️', desc: 'Gramado, túnel e vestiário só para você e seus convidados, com guia.', price: 90_000, tier: 1, joy: 12, fan: 1, xp: 30, cooldown: 14, art: '🏟️', hue: 140 },
  { id: 'jantar-lenda', name: 'Jantar com uma lenda do clube', emoji: '🌟', desc: 'Uma noite de histórias com um ídolo de gerações passadas.', price: 350_000, tier: 2, joy: 20, fan: 3, xp: 60, cooldown: 60, art: '🌟', hue: 50 },
  { id: 'final-mundo', name: 'Pacote VIP: ver uma final no mundo', emoji: '🌍', desc: 'Voo executivo, hotel cinco estrelas, ingresso premium e traslado privativo para uma decisão fora do país.', price: 650_000, tier: 2, joy: 28, fan: 4, xp: 100, cooldown: 45, art: '🌍', hue: 210 },
  { id: 'jatinho-fretado', name: 'Jatinho fretado para um jogo fora', emoji: '🛩️', desc: 'Fretamento de ida e volta, sem fila nem escala.', price: 260_000, tier: 2, joy: 16, fan: 1, xp: 40, cooldown: 14, art: '🛩️', hue: 200 },
  { id: 'hospedagem-luxo', name: 'Fim de semana em hotel de luxo', emoji: '🏨', desc: 'Suíte presidencial, spa e restaurante privativo.', price: 85_000, tier: 1, joy: 18, fan: 0, xp: 20, cooldown: 14, art: '🏨', hue: 280 },
  { id: 'show-privado', name: 'Show privado da banda favorita', emoji: '🎤', desc: 'Para você e 50 convidados no seu salão.', price: 900_000, tier: 2, joy: 24, fan: 1, xp: 60, cooldown: 90, art: '🎤', hue: 320 },
  { id: 'eurotrip-luxo', name: 'Volta ao mundo dos estádios (luxo)', emoji: '🧳', desc: 'Um mês visitando os maiores templos do futebol em primeira classe.', price: 2_800_000, tier: 3, joy: 35, fan: 6, xp: 200, cooldown: 180, art: '🧳', hue: 190 },
  { id: 'treino-aberto', name: 'Treino exclusivo com o elenco', emoji: '⚽', desc: 'Participar de um rachão beneficente com os jogadores do seu time.', price: 1_500_000, tier: 3, joy: 30, fan: 5, xp: 150, cooldown: 120, art: '⚽', hue: 120 },
  { id: 'carreata-titulo', name: 'Festa da torcida para o título', emoji: '🎉', desc: 'Bancar carreata, trio elétrico e feijoada da torcida inteira.', price: 4_000_000, tier: 3, joy: 25, fan: 10, xp: 180, cooldown: 120, art: '🎉', hue: 0 },
  { id: 'doar-hospital', name: 'Doar equipamentos a um hospital infantil', emoji: '🏥', desc: 'Sua família vira notícia por uma boa causa.', price: 3_000_000, tier: 3, joy: 22, fan: 8, xp: 160, cooldown: 120, art: '🏥', hue: 170 },
  { id: 'reformar-campo', name: 'Reformar campos de várzea da cidade', emoji: '🥅', desc: 'Grama nova, vestiário e rede para dezenas de campinhos.', price: 8_000_000, tier: 4, joy: 30, fan: 12, xp: 250, cooldown: 180, art: '🥅', hue: 100 },
  { id: 'show-estadio', name: 'Alugar o estádio para uma festa privada', emoji: '🎆', desc: 'Fogos, DJ e o seu nome no telão.', price: 20_000_000, tier: 4, joy: 40, fan: 8, xp: 300, cooldown: 365, art: '🎆', hue: 260 },
];
export const luxExp = (id: string) => LUX_EXPS.find((x) => x.id === id);

// ---------- Projetos recorrentes ----------

export interface LuxProject {
  id: string; name: string; emoji: string; desc: string;
  setup: number; monthly: number; tier: 1 | 2 | 3 | 4 | 5;
  /** reputação por mês, torcida (humor do clube) e felicidade */
  rep: number; joy: number;
}
export const LUX_PROJECTS: LuxProject[] = [
  { id: 'varzea', name: 'Time de várzea do bairro', emoji: '🥅', desc: 'Camisas, bolas e churrasco depois do jogo.', setup: 120_000, monthly: 6_000, tier: 1, rep: 0.2, joy: 0.5 },
  { id: 'torcida', name: 'Patrocínio da torcida organizada', emoji: '🥁', desc: 'Faixas, bateria, mosaicos e ônibus para a caravana.', setup: 400_000, monthly: 30_000, tier: 1, rep: 0.4, joy: 0.8 },
  { id: 'escolinha', name: 'Escolinha de futebol gratuita', emoji: '👦', desc: 'Crianças da região treinam de graça. De vez em quando surge um talento.', setup: 1_200_000, monthly: 45_000, tier: 2, rep: 0.8, joy: 1.2 },
  { id: 'fundacao', name: 'Fundação social', emoji: '🤝', desc: 'Bolsas de estudo, cestas básicas e saúde para famílias.', setup: 3_500_000, monthly: 150_000, tier: 3, rep: 1.5, joy: 2 },
];
export const luxProject = (id: string) => LUX_PROJECTS.find((x) => x.id === id);
