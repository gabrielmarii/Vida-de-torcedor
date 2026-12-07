// "Imperdíveis": os pontos turísticos mais famosos do Brasil e alguns dos
// principais do mundo. Os LUGARES são reais; custos, tempos e horários do
// jogo são SIMULADOS. Cada imperdível aponta para um passeio (Spot) real
// do jogo, então visitar conta para a coleção e para as conquistas.

export type HighlightScope = 'brasil' | 'mundo';

export interface Highlight {
  id: string;
  scope: HighlightScope;
  /** passeio do jogo (id de Spot) que "carimba" o imperdível */
  spotId: string;
  cityId: string;
  name: string;
  emoji: string;
  /** região do Brasil ou continente */
  region: string;
  /** por que ir (uma frase) */
  why: string;
  /** melhores meses (1 = janeiro) */
  best: number[];
  /** noites sugeridas para conhecer com calma */
  nights: number;
  tags: string[];
}

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const HIGHLIGHTS: Highlight[] = [
  // ---------- Brasil ----------
  { id: 'cristo', scope: 'brasil', spotId: 'rio:cristo', cityId: 'rio', name: 'Cristo Redentor', emoji: '✝️', region: 'Sudeste', why: 'Uma das Sete Maravilhas do Mundo Moderno, com o Rio inteiro aos pés.', best: [4, 5, 6, 7, 8, 9, 10], nights: 3, tags: ['cartão-postal', 'mirante'] },
  { id: 'pao-acucar', scope: 'brasil', spotId: 'rio:pao-acucar', cityId: 'rio', name: 'Pão de Açúcar', emoji: '🚡', region: 'Sudeste', why: 'Bondinho sobre a Baía de Guanabara e o pôr do sol mais aplaudido do Rio.', best: ALL, nights: 3, tags: ['mirante'] },
  { id: 'maracana', scope: 'brasil', spotId: 'rio:maracana-tour', cityId: 'rio', name: 'Maracanã', emoji: '🏟️', region: 'Sudeste', why: 'O templo do futebol brasileiro: vestiário, túnel e gramado.', best: ALL, nights: 2, tags: ['futebol'] },
  { id: 'cataratas', scope: 'brasil', spotId: 'foz-do-iguacu:cataratas', cityId: 'foz-do-iguacu', name: 'Cataratas do Iguaçu', emoji: '💦', region: 'Sul', why: 'Uma das Sete Maravilhas da Natureza: 275 quedas e a Garganta do Diabo.', best: [3, 4, 5, 9, 10, 11], nights: 3, tags: ['natureza', 'cartão-postal'] },
  { id: 'lencois', scope: 'brasil', spotId: 'barreirinhas:lagoa-azul', cityId: 'barreirinhas', name: 'Lençóis Maranhenses', emoji: '🏜️', region: 'Nordeste', why: 'Dunas brancas com lagoas azuis de chuva. Só existe algo assim aqui.', best: [5, 6, 7, 8, 9], nights: 3, tags: ['natureza'] },
  { id: 'pelourinho', scope: 'brasil', spotId: 'salvador:pelourinho', cityId: 'salvador', name: 'Pelourinho', emoji: '🏘️', region: 'Nordeste', why: 'Casarões coloridos, igrejas barrocas e batucada: patrimônio da humanidade.', best: [9, 10, 11, 12, 1, 2, 3], nights: 3, tags: ['história', 'cultura'] },
  { id: 'bonito', scope: 'brasil', spotId: 'bonito:lago-azul', cityId: 'bonito', name: 'Bonito e a Gruta do Lago Azul', emoji: '💙', region: 'Centro-Oeste', why: 'Rios transparentes para flutuar no meio dos peixes.', best: [12, 1, 2, 3, 4], nights: 4, tags: ['natureza', 'aventura'] },
  { id: 'gramado', scope: 'brasil', spotId: 'gramado:rua-coberta', cityId: 'gramado', name: 'Gramado e Canela', emoji: '🫕', region: 'Sul', why: 'Serra gaúcha de chocolate, fondue, hortênsias e Natal Luz.', best: [5, 6, 7, 8, 11, 12], nights: 3, tags: ['serra', 'gastronomia'] },
  { id: 'ouro-preto', scope: 'brasil', spotId: 'ouro-preto:sao-francisco', cityId: 'ouro-preto', name: 'Ouro Preto', emoji: '⛪', region: 'Sudeste', why: 'Barroco de Aleijadinho nas ladeiras do ciclo do ouro.', best: [4, 5, 6, 7, 8, 9], nights: 2, tags: ['história'] },
  { id: 'paraty', scope: 'brasil', spotId: 'paraty:centro-paraty', cityId: 'paraty', name: 'Paraty', emoji: '⛵', region: 'Sudeste', why: 'Centro colonial de pedra e ilhas de água verde na Costa Verde.', best: [12, 1, 2, 3, 4, 7], nights: 3, tags: ['praia', 'história'] },
  { id: 'jericoacoara', scope: 'brasil', spotId: 'jericoacoara:duna-por-sol', cityId: 'jericoacoara', name: 'Jericoacoara', emoji: '🌅', region: 'Nordeste', why: 'Vila sem asfalto, lagoas com redes e o pôr do sol na duna.', best: [7, 8, 9, 10, 11, 12], nights: 4, tags: ['praia'] },
  { id: 'trancoso', scope: 'brasil', spotId: 'porto-seguro:trancoso', cityId: 'porto-seguro', name: 'Trancoso e Arraial d\'Ajuda', emoji: '🏖️', region: 'Nordeste', why: 'Falésias, o Quadrado e a costa onde o Brasil começou.', best: [9, 10, 11, 12, 1, 2, 3], nights: 4, tags: ['praia'] },
  { id: 'amazonas', scope: 'brasil', spotId: 'manaus:encontro-aguas', cityId: 'manaus', name: 'Encontro das Águas (Amazônia)', emoji: '🌳', region: 'Norte', why: 'Os rios Negro e Solimões correm lado a lado sem se misturar.', best: [6, 7, 8, 9, 10], nights: 3, tags: ['natureza'] },
  { id: 'brasilia', scope: 'brasil', spotId: 'brasilia:esplanada', cityId: 'brasilia', name: 'Esplanada e Congresso (Brasília)', emoji: '🏛️', region: 'Centro-Oeste', why: 'A capital modernista de Niemeyer e Lúcio Costa.', best: [5, 6, 7, 8, 9], nights: 2, tags: ['arquitetura'] },
  { id: 'olinda', scope: 'brasil', spotId: 'recife:olinda', cityId: 'recife', name: 'Olinda e Recife Antigo', emoji: '🎭', region: 'Nordeste', why: 'Ladeiras coloridas, bonecos gigantes e frevo.', best: [9, 10, 11, 12, 1, 2], nights: 3, tags: ['cultura', 'história'] },
  { id: 'floripa', scope: 'brasil', spotId: 'florianopolis:lagoa', cityId: 'florianopolis', name: 'Florianópolis e a Lagoa', emoji: '🏝️', region: 'Sul', why: 'Ilha de 42 praias, ostras e a Lagoa da Conceição.', best: [12, 1, 2, 3], nights: 4, tags: ['praia'] },
  { id: 'museu-futebol', scope: 'brasil', spotId: 'sao-paulo:museu-futebol', cityId: 'sao-paulo', name: 'Museu do Futebol', emoji: '⚽', region: 'Sudeste', why: 'Embaixo das arquibancadas do Pacaembu, a história do nosso futebol.', best: ALL, nights: 1, tags: ['futebol'] },
  { id: 'campos', scope: 'brasil', spotId: 'campos-do-jordao:capivari', cityId: 'campos-do-jordao', name: 'Campos do Jordão', emoji: '🏔️', region: 'Sudeste', why: 'A "Suíça brasileira" na Serra da Mantiqueira, com fondue e frio.', best: [5, 6, 7, 8], nights: 2, tags: ['serra'] },
  { id: 'genipabu', scope: 'brasil', spotId: 'natal:genipabu', cityId: 'natal', name: 'Dunas de Genipabu', emoji: '🏜️', region: 'Nordeste', why: 'Buggy "com emoção" nas dunas e lagoas do litoral potiguar.', best: [9, 10, 11, 12, 1, 2], nights: 3, tags: ['praia', 'aventura'] },
  // ---------- Mundo ----------
  { id: 'machu-picchu', scope: 'mundo', spotId: 'cusco:machu-picchu', cityId: 'cusco', name: 'Machu Picchu', emoji: '🏔️', region: 'América do Sul', why: 'A cidadela inca nas nuvens. Vá pelo RG mesmo (Peru é Mercosul associado).', best: [4, 5, 6, 7, 8, 9, 10], nights: 4, tags: ['maravilha', 'aventura'] },
  { id: 'bombonera', scope: 'mundo', spotId: 'buenos-aires:la-bombonera', cityId: 'buenos-aires', name: 'La Bombonera (Buenos Aires)', emoji: '💙', region: 'América do Sul', why: 'O estádio que "não treme, pulsa", no bairro do Caminito.', best: ALL, nights: 3, tags: ['futebol'] },
  { id: 'torre-eiffel', scope: 'mundo', spotId: 'paris:torre-eiffel', cityId: 'paris', name: 'Torre Eiffel', emoji: '🗼', region: 'Europa', why: 'O cartão-postal mais famoso do planeta, piscando à noite.', best: [4, 5, 6, 9, 10], nights: 5, tags: ['cartão-postal'] },
  { id: 'coliseu', scope: 'mundo', spotId: 'roma:coliseu', cityId: 'roma', name: 'Coliseu (Roma)', emoji: '🏟️', region: 'Europa', why: 'O "estádio" de 2 mil anos, com Vaticano e Trevi ali perto.', best: [4, 5, 6, 9, 10], nights: 4, tags: ['história', 'maravilha'] },
  { id: 'sagrada', scope: 'mundo', spotId: 'barcelona-esp:sagrada-familia', cityId: 'barcelona-esp', name: 'Sagrada Família e Camp Nou', emoji: '⛪', region: 'Europa', why: 'Gaudí de manhã, museu do Barça de tarde.', best: [4, 5, 6, 9, 10], nights: 4, tags: ['arquitetura', 'futebol'] },
  { id: 'bernabeu', scope: 'mundo', spotId: 'madri:bernabeu', cityId: 'madri', name: 'Santiago Bernabéu (Madri)', emoji: '👑', region: 'Europa', why: 'A sala de troféus mais pesada da Europa.', best: [3, 4, 5, 9, 10, 11], nights: 3, tags: ['futebol'] },
  { id: 'wembley', scope: 'mundo', spotId: 'londres:wembley', cityId: 'londres', name: 'Wembley e Big Ben (Londres)', emoji: '🕰️', region: 'Europa', why: 'O berço do futebol, os pubs e o Big Ben.', best: [5, 6, 7, 8, 9], nights: 5, tags: ['futebol', 'cartão-postal'] },
  { id: 'belem-lisboa', scope: 'mundo', spotId: 'lisboa:belem', cityId: 'lisboa', name: 'Torre de Belém (Lisboa)', emoji: '🏰', region: 'Europa', why: 'De onde saíram as caravelas, com pastel de Belém na saída.', best: [4, 5, 6, 9, 10], nights: 4, tags: ['história'] },
  { id: 'estatua-liberdade', scope: 'mundo', spotId: 'nova-york:estatua-liberdade', cityId: 'nova-york', name: 'Estátua da Liberdade (Nova York)', emoji: '🗽', region: 'América do Norte', why: 'A balsa até a ilha e a vista de Manhattan. Exige visto americano.', best: [4, 5, 6, 9, 10, 12], nights: 5, tags: ['cartão-postal'] },
  { id: 'orlando', scope: 'mundo', spotId: 'orlando:parques-tematicos', cityId: 'orlando', name: 'Parques de Orlando', emoji: '🎢', region: 'América do Norte', why: 'Montanha-russa, castelo e outlet. Exige visto americano.', best: [1, 2, 3, 4, 5, 9, 10, 11], nights: 6, tags: ['diversão'] },
  { id: 'burj-khalifa', scope: 'mundo', spotId: 'dubai:burj-khalifa', cityId: 'dubai', name: 'Burj Khalifa (Dubai)', emoji: '🏙️', region: 'Oriente Médio', why: 'O prédio mais alto do mundo e safári no deserto.', best: [11, 12, 1, 2, 3], nights: 4, tags: ['arquitetura'] },
  { id: 'andes', scope: 'mundo', spotId: 'santiago:cerro-san-cristobal', cityId: 'santiago', name: 'Cordilheira dos Andes (Santiago)', emoji: '🏔️', region: 'América do Sul', why: 'A cidade ao pé dos Andes, com neve no inverno.', best: [6, 7, 8, 9, 12, 1], nights: 4, tags: ['natureza'] },
];

export const highlightById = (id: string) => HIGHLIGHTS.find((h) => h.id === id);
export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
