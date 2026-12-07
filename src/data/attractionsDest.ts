// Passeios das cidades turísticas "imperdíveis" (Brasil e exterior).
// Os LUGARES são reais e conhecidos; horários, preços, duração e
// deslocamento são SIMULADOS (valores aproximados, só para o jogo).

import type { Spot } from './attractions';

type Raw = Omit<Spot, 'id' | 'cityId'> & { id: string };
const C = (cityId: string, list: Raw[]): Spot[] => list.map((x) => ({ ...x, id: `${cityId}:${x.id}`, cityId }));
const MON = [1];
const TUE = [2];

export const DEST_SPOTS: Spot[] = [
  // ---------- Brasil ----------
  ...C('foz-do-iguacu', [
    { id: 'cataratas', name: 'Cataratas do Iguaçu (lado brasileiro)', kind: 'parque', emoji: '💦', open: 9, close: 17, price: 115, minutes: 210, travelMin: 30, star: 3, desc: 'A trilha que termina na passarela sobre a Garganta do Diabo. Uma das Sete Maravilhas da Natureza.', fact: 'Na passarela, a névoa da Garganta do Diabo molha você inteiro.', souvenir: 'Capa de chuva das Cataratas' },
    { id: 'macuco', name: 'Macuco Safari (barco nas quedas)', kind: 'passeio', emoji: '🚤', open: 9, close: 17, price: 470, minutes: 120, travelMin: 35, star: 2, desc: 'Bote que entra embaixo das quedas. Você volta encharcado e rindo.', fact: 'O piloto avisa: "segura o celular!" e acelera para baixo da cachoeira.' },
    { id: 'parque-aves', name: 'Parque das Aves', kind: 'parque', emoji: '🦜', open: 8, close: 17, price: 95, minutes: 120, travelMin: 30, star: 2, desc: 'Viveiros gigantes com tucanos, araras e flamingos da Mata Atlântica.', fact: 'Um tucano pousa a um palmo da sua cabeça no viveiro.', souvenir: 'Pelúcia de tucano' },
    { id: 'itaipu', name: 'Usina de Itaipu', kind: 'passeio', emoji: '⚡', open: 8, close: 17, price: 60, minutes: 120, travelMin: 25, star: 2, desc: 'A visita panorâmica à hidrelétrica binacional e ao vertedouro.', fact: 'O guia conta que o concreto da barragem daria para 210 Maracanãs.' },
    { id: 'marco-fronteiras', name: 'Marco das Três Fronteiras', kind: 'mirante', emoji: '🌅', open: 14, close: 23, price: 45, minutes: 90, travelMin: 15, star: 2, desc: 'Brasil, Argentina e Paraguai de um só ponto, com show de luzes à noite.', fact: 'Do mirante você vê três países ao mesmo tempo no pôr do sol.' },
    { id: 'churrascaria-foz', name: 'Rodízio com show (bufê típico)', kind: 'comida', emoji: '🥩', open: 19, close: 24, price: 160, minutes: 120, travelMin: 15, star: 1, desc: 'Churrasco e danças típicas da América do Sul no palco.', fact: 'O show passa por tango, guarânia e samba no mesmo jantar.' },
  ]),
  ...C('gramado', [
    { id: 'lago-negro', name: 'Lago Negro', kind: 'parque', emoji: '🦢', open: 8, close: 18, price: 0, minutes: 75, travelMin: 10, star: 3, desc: 'Pedalinhos de cisne entre pinheiros e hortênsias.', fact: 'Você aluga um pedalinho de cisne e dá a volta no lago.', souvenir: 'Ímã do Lago Negro' },
    { id: 'rua-coberta', name: 'Rua Coberta e Avenida Borges de Medeiros', kind: 'centro', emoji: '🏘️', open: 9, close: 23, price: 0, minutes: 90, travelMin: 5, star: 3, desc: 'O centrinho de chocolate, arquitetura enxaimel e luzes de Natal.', fact: 'As lojas de chocolate dão degustação a cada porta.', souvenir: 'Caixa de chocolate de Gramado' },
    { id: 'caracol', name: 'Cascata do Caracol (Canela)', kind: 'parque', emoji: '🏞️', open: 9, close: 17, price: 75, minutes: 120, travelMin: 25, star: 3, desc: 'Uma queda de 131 m no meio da mata, no parque da cidade vizinha.', fact: 'Do mirante, a cascata parece cair em câmera lenta.' },
    { id: 'catedral-pedra', name: 'Catedral de Pedra (Canela)', kind: 'religioso', emoji: '⛪', open: 8, close: 20, price: 0, minutes: 45, travelMin: 20, star: 2, desc: 'Igreja em estilo gótico inglês feita de basalto.', fact: 'O carrilhão toca justo quando você chega na praça.' },
    { id: 'mini-mundo', name: 'Mini Mundo', kind: 'cultura', emoji: '🏰', open: 9, close: 17, price: 70, minutes: 75, travelMin: 10, star: 2, desc: 'Cidadezinha em miniatura com trens, castelos e aeroporto.', fact: 'Tem até um estádio de futebol em miniatura no meio da maquete.' },
    { id: 'fondue', name: 'Sequência de fondue', kind: 'comida', emoji: '🫕', open: 19, close: 24, price: 160, minutes: 120, travelMin: 10, star: 3, desc: 'Queijo, carnes na pedra e chocolate com frutas. Programa obrigatório no frio.', fact: 'O garçom avisa: "quem derrubar o pão no queijo paga a próxima".' },
  ]),
  ...C('ouro-preto', [
    { id: 'sao-francisco', name: 'Igreja de São Francisco de Assis', kind: 'religioso', emoji: '⛪', open: 9, close: 17, closed: MON, price: 20, minutes: 60, travelMin: 5, star: 3, desc: 'A obra-prima de Aleijadinho e Mestre Ataíde, no centro histórico tombado pela Unesco.', fact: 'O teto pintado por Ataíde parece se abrir para o céu.', souvenir: 'Peça de pedra-sabão' },
    { id: 'praca-tiradentes', name: 'Praça Tiradentes e Museu da Inconfidência', kind: 'museu', emoji: '🏛️', open: 10, close: 18, closed: MON, price: 20, minutes: 105, travelMin: 5, star: 3, desc: 'O coração da cidade e o museu do movimento dos inconfidentes.', fact: 'As ladeiras de pedra fazem as pernas arderem na volta.' },
    { id: 'mina-passagem', name: 'Mina da Passagem (Mariana)', kind: 'passeio', emoji: '⛏️', open: 9, close: 17, price: 110, minutes: 90, travelMin: 25, star: 2, desc: 'Desce de trolinho até 120 m dentro de uma antiga mina de ouro.', fact: 'Lá embaixo tem um lago de água cristalina dentro da rocha.' },
    { id: 'tutu', name: 'Tutu com torresmo no casarão', kind: 'comida', emoji: '🍲', open: 11, close: 22, price: 70, minutes: 75, travelMin: 5, star: 2, desc: 'Comida mineira no fogão a lenha, com doce de leite na saída.', fact: 'O dono insiste: "come mais um pouquinho, sô".' },
    { id: 'republica', name: 'Noite nas repúblicas e bares', kind: 'bar', emoji: '🍻', open: 19, close: 26, price: 70, minutes: 150, travelMin: 5, star: 1, desc: 'Cidade universitária: bar cheio e cachaça de alambique.', fact: 'Uma república toca rock no volume máximo na ladeira.' },
  ]),
  ...C('paraty', [
    { id: 'centro-paraty', name: 'Centro histórico de Paraty', kind: 'centro', emoji: '🏘️', open: 8, close: 23, price: 0, minutes: 120, travelMin: 5, star: 3, desc: 'Ruas de pedra pé-de-moleque, casarões coloniais e a maré entrando nas ruas.', fact: 'Na lua cheia, a maré alta invade as ruas do centro.', souvenir: 'Garrafinha de cachaça de Paraty' },
    { id: 'escuna', name: 'Passeio de escuna pelas ilhas', kind: 'passeio', emoji: '⛵', open: 10, close: 17, price: 110, minutes: 300, travelMin: 5, star: 3, desc: 'Paradas para mergulho em praias e ilhas da baía.', fact: 'A escuna para numa ilha com água verde-esmeralda.' },
    { id: 'trindade', name: 'Piscina natural do Cachadaço (Trindade)', kind: 'praia', emoji: '🏝️', open: 8, close: 17, price: 30, minutes: 210, travelMin: 45, star: 3, desc: 'Trilha curta até uma piscina natural entre pedras.', fact: 'Os peixinhos nadam entre os seus pés na piscina natural.' },
    { id: 'toboga', name: 'Cachoeira do Tobogã', kind: 'parque', emoji: '🌊', open: 8, close: 17, price: 0, minutes: 90, travelMin: 20, star: 2, desc: 'Escorregador natural de pedra. Os locais descem em pé.', fact: 'Um moleque desce o tobogã em pé e a galera aplaude.' },
    { id: 'alambique', name: 'Alambique e degustação de cachaça', kind: 'bar', emoji: '🥃', open: 10, close: 18, price: 40, minutes: 75, travelMin: 20, star: 2, desc: 'A terra da cachaça: Gabriela, envelhecidas e licores.', fact: 'A cachaça com cravo e canela leva o nome de Gabriela.' },
  ]),
  ...C('bonito', [
    { id: 'lago-azul', name: 'Gruta do Lago Azul', kind: 'parque', emoji: '💙', open: 7, close: 14, price: 130, minutes: 90, travelMin: 25, star: 3, desc: 'Descida até um lago de azul impossível dentro da gruta.', fact: 'Quando o sol bate, o lago fica azul neon.', souvenir: 'Pôster da Gruta do Lago Azul' },
    { id: 'rio-prata', name: 'Flutuação no Rio da Prata', kind: 'passeio', emoji: '🤿', open: 8, close: 15, price: 420, minutes: 240, travelMin: 50, star: 3, desc: 'Máscara, snorkel e um rio transparente cheio de peixes.', fact: 'Um dourado enorme passa nadando do seu lado.' },
    { id: 'buraco-araras', name: 'Buraco das Araras', kind: 'mirante', emoji: '🦜', open: 8, close: 17, price: 120, minutes: 90, travelMin: 45, star: 2, desc: 'Uma dolina gigante onde araras vermelhas fazem ninho.', fact: 'As araras voam em casais dentro da cratera.' },
    { id: 'balneario', name: 'Balneário Municipal', kind: 'praia', emoji: '🐟', open: 8, close: 17, price: 50, minutes: 150, travelMin: 10, star: 2, desc: 'Rio de água cristalina com peixes, deck e boia. O mais barato da cidade.', fact: 'Os piraputangas vêm conferir se você trouxe comida.' },
    { id: 'pintado', name: 'Peixe pintado na brasa', kind: 'comida', emoji: '🐠', open: 11, close: 23, price: 90, minutes: 75, travelMin: 5, star: 2, desc: 'Pintado ou pacu, com farofa de banana e mandioca.', fact: 'O garçom recomenda o "pintado à urucum".' },
  ]),
  ...C('barreirinhas', [
    { id: 'lagoa-azul', name: 'Lençóis Maranhenses: Lagoa Azul', kind: 'parque', emoji: '🏜️', open: 8, close: 18, price: 120, minutes: 270, travelMin: 60, star: 3, desc: 'Jardineira 4x4 até dunas brancas cheias de lagoas de chuva (cheias de maio a setembro).', fact: 'Do alto da duna, as lagoas parecem espelhos azuis até o horizonte.', souvenir: 'Garrafinha de areia dos Lençóis' },
    { id: 'lagoa-bonita', name: 'Lagoa Bonita e pôr do sol nas dunas', kind: 'mirante', emoji: '🌅', open: 13, close: 19, price: 130, minutes: 240, travelMin: 70, star: 3, desc: 'Subida na corda até o topo e o sol se pondo sobre as dunas.', fact: 'Na hora do pôr do sol, o grupo inteiro fica em silêncio.' },
    { id: 'preguicas', name: 'Rio Preguiças de voadeira (Caburé e Vassouras)', kind: 'passeio', emoji: '🚤', open: 8, close: 16, price: 110, minutes: 360, travelMin: 10, star: 2, desc: 'Barco rio abaixo até os Pequenos Lençóis, macacos-prego e o farol de Mandacaru.', fact: 'Os macaquinhos de Vassouras pegam banana da sua mão.' },
    { id: 'peixada', name: 'Peixada maranhense e juçara', kind: 'comida', emoji: '🍲', open: 11, close: 22, price: 70, minutes: 75, travelMin: 5, star: 1, desc: 'Peixe, arroz de cuxá e o açaí local, a juçara.', fact: 'O arroz de cuxá leva vinagreira, e você pede o segundo.' },
  ]),
  ...C('jericoacoara', [
    { id: 'duna-por-sol', name: 'Duna do Pôr do Sol', kind: 'mirante', emoji: '🌅', open: 15, close: 19, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'A vila inteira sobe a duna para aplaudir o sol caindo no mar.', fact: 'Um grupo de capoeira começa a roda no alto da duna.', souvenir: 'Rede colorida de Jeri' },
    { id: 'pedra-furada', name: 'Pedra Furada', kind: 'praia', emoji: '🪨', open: 7, close: 18, price: 0, minutes: 150, travelMin: 40, star: 3, desc: 'O arco de pedra famoso, alcançado a pé na maré baixa.', fact: 'Só na maré baixa dá para passar pelas pedras até o arco.' },
    { id: 'lagoa-paraiso', name: 'Lagoa do Paraíso (redes na água)', kind: 'praia', emoji: '🏝️', open: 9, close: 17, price: 120, minutes: 240, travelMin: 40, star: 3, desc: 'Buggy até a lagoa de água azul com redes penduradas dentro dela.', fact: 'Você deita numa rede com os pés dentro da lagoa.' },
    { id: 'tapioca-jeri', name: 'Tapioca e caipirinha na rua das barracas', kind: 'bar', emoji: '🍹', open: 18, close: 26, price: 60, minutes: 120, travelMin: 5, star: 2, desc: 'A noite de Jeri é na areia, com forró e barraquinhas.', fact: 'As ruas não têm asfalto: todo mundo anda descalço à noite.' },
  ]),
  ...C('porto-seguro', [
    { id: 'centro-historico-ps', name: 'Cidade Histórica e marco do descobrimento', kind: 'centro', emoji: '⛵', open: 9, close: 18, price: 15, minutes: 90, travelMin: 10, star: 2, desc: 'Igrejas e casinhas do século XVI no alto da colina.', fact: 'O marco de pedra é de 1503, trazido de Portugal.' },
    { id: 'arraial', name: 'Arraial d\'Ajuda (balsa + praias)', kind: 'praia', emoji: '🏖️', open: 8, close: 18, price: 20, minutes: 240, travelMin: 30, star: 3, desc: 'Balsa sobre o rio Buranhém, praias de falésia e o Beco das Cores.', fact: 'Na Praia do Mucugê o som das barracas não para.' },
    { id: 'trancoso', name: 'Quadrado de Trancoso', kind: 'centro', emoji: '⛪', open: 10, close: 23, price: 0, minutes: 150, travelMin: 50, star: 3, desc: 'O gramado com a igrejinha branca e casinhas coloridas, de frente para o mar.', fact: 'O Quadrado acende as luzes e vira um restaurante a céu aberto.', souvenir: 'Fitinha do Quadrado de Trancoso' },
    { id: 'recife-fora', name: 'Recife de Fora (piscinas naturais)', kind: 'passeio', emoji: '🐠', open: 8, close: 15, price: 130, minutes: 210, travelMin: 15, star: 2, desc: 'Barco até os corais na maré baixa, com snorkel.', fact: 'Um peixe-cirurgião azul aparece no meio dos corais.' },
    { id: 'axe-moi', name: 'Noite na Passarela do Álcool', kind: 'bar', emoji: '🍹', open: 19, close: 27, price: 80, minutes: 150, travelMin: 10, star: 2, desc: 'Barracas de capeta, artesanato e axé até tarde.', fact: 'O capeta (bebida de guaraná em pó) vem com canela por cima.' },
  ]),
  ...C('campos-do-jordao', [
    { id: 'capivari', name: 'Vila Capivari', kind: 'centro', emoji: '🏔️', open: 9, close: 24, price: 0, minutes: 120, travelMin: 10, star: 3, desc: 'O centrinho em estilo europeu, com chocolate quente e lareira.', fact: 'Tem fila para tirar foto no portal de Capivari.', souvenir: 'Caneca de Campos do Jordão' },
    { id: 'morro-elefante', name: 'Teleférico do Morro do Elefante', kind: 'mirante', emoji: '🚡', open: 9, close: 17, price: 40, minutes: 75, travelMin: 10, star: 2, desc: 'Cadeirinha aberta até o mirante da cidade.', fact: 'Lá de cima, as casas parecem de brinquedo.' },
    { id: 'amantikir', name: 'Jardins de Amantikir', kind: 'parque', emoji: '🌷', open: 8, close: 17, price: 75, minutes: 120, travelMin: 20, star: 2, desc: 'Jardins temáticos do mundo inteiro num vale da Mantiqueira.', fact: 'O labirinto de plantas engana até quem tem mapa.' },
    { id: 'horto', name: 'Horto Florestal', kind: 'parque', emoji: '🌲', open: 8, close: 17, price: 20, minutes: 120, travelMin: 25, star: 1, desc: 'Trilhas entre araucárias e riachos gelados.', fact: 'A água do riacho é tão gelada que dói o pé.' },
    { id: 'fondue-cj', name: 'Fondue e vinho na serra', kind: 'comida', emoji: '🫕', open: 18, close: 24, price: 150, minutes: 120, travelMin: 10, star: 2, desc: 'Noite fria pede fondue de queijo e de chocolate.', fact: 'O termômetro marca 6 °C e o restaurante está lotado.' },
  ]),
  // ---------- Mundo ----------
  ...C('lisboa', [
    { id: 'belem', name: 'Torre de Belém e Jerónimos', kind: 'museu', emoji: '🏰', open: 10, close: 18, closed: MON, price: 95, minutes: 150, travelMin: 25, star: 3, desc: 'A torre manuelina à beira do Tejo e o mosteiro dos navegadores.', fact: 'Daqui partiram as caravelas que chegaram ao Brasil.', souvenir: 'Azulejo português' },
    { id: 'pasteis', name: 'Pastéis de Belém', kind: 'comida', emoji: '🥮', open: 8, close: 23, price: 30, minutes: 45, travelMin: 25, star: 3, desc: 'A receita secreta de 1837, com canela e açúcar por cima.', fact: 'A fila anda rápido: saem 20 mil pastéis por dia.' },
    { id: 'alfama', name: 'Alfama e elétrico 28', kind: 'centro', emoji: '🚋', open: 8, close: 22, price: 20, minutes: 120, travelMin: 10, star: 3, desc: 'Bondinho amarelo pelas ladeiras e miradouros do bairro mais antigo.', fact: 'O elétrico passa a centímetros das paredes das casas.' },
    { id: 'da-luz', name: 'Estádio da Luz (tour do Benfica)', kind: 'futebol', emoji: '🦅', open: 10, close: 18, price: 110, minutes: 90, travelMin: 20, star: 2, desc: 'Museu Cosme Damião, vestiário e o voo da águia Vitória.', fact: 'Na sala de troféus, o guia fala com orgulho dos títulos europeus.' },
    { id: 'fado', name: 'Noite de fado no Bairro Alto', kind: 'bar', emoji: '🎶', open: 20, close: 26, price: 160, minutes: 150, travelMin: 10, star: 2, desc: 'Casa de fado, vinho verde e silêncio quando a fadista canta.', fact: 'Quando a fadista começa, até o garçom para de andar.' },
  ]),
  ...C('paris', [
    { id: 'torre-eiffel', name: 'Torre Eiffel', kind: 'mirante', emoji: '🗼', open: 9, close: 24, price: 210, minutes: 150, travelMin: 25, star: 3, desc: 'Elevador até o topo e Paris inteira aos seus pés.', fact: 'Na hora cheia, a torre pisca com milhares de luzes.', souvenir: 'Torre Eiffel em miniatura' },
    { id: 'louvre', name: 'Museu do Louvre', kind: 'museu', emoji: '🖼️', open: 9, close: 18, closed: TUE, price: 130, minutes: 210, travelMin: 20, star: 3, desc: 'A pirâmide de vidro, a Mona Lisa e quilômetros de arte.', fact: 'A Mona Lisa é bem menor do que você imaginava.', souvenir: 'Pôster da Mona Lisa' },
    { id: 'montmartre', name: 'Montmartre e Sacré-Cœur', kind: 'religioso', emoji: '⛪', open: 7, close: 22, price: 0, minutes: 120, travelMin: 25, star: 3, desc: 'A basílica branca no alto do morro dos pintores.', fact: 'Um pintor de rua oferece fazer seu retrato em 10 minutos.' },
    { id: 'parc-princes', name: 'Parc des Princes (tour do PSG)', kind: 'futebol', emoji: '⚽', open: 10, close: 18, price: 170, minutes: 90, travelMin: 30, star: 2, desc: 'Vestiário, túnel e a beira do gramado do Paris Saint-Germain.', fact: 'No vestiário, a camisa de um craque brasileiro ganha destaque.' },
    { id: 'croissant', name: 'Croissant e café num bistrô', kind: 'comida', emoji: '🥐', open: 7, close: 23, price: 75, minutes: 60, travelMin: 10, star: 2, desc: 'Mesinha na calçada, croissant amanteigado e café crème.', fact: 'O garçom responde em francês mesmo você pedindo em português.' },
  ]),
  ...C('londres', [
    { id: 'big-ben', name: 'Big Ben, Westminster e London Eye', kind: 'mirante', emoji: '🕰️', open: 9, close: 22, price: 230, minutes: 180, travelMin: 20, star: 3, desc: 'O relógio mais famoso do mundo e a roda-gigante na beira do Tâmisa.', fact: 'O Big Ben toca a hora cheia enquanto a sua cabine sobe.', souvenir: 'Ônibus vermelho de Londres em miniatura' },
    { id: 'wembley', name: 'Tour de Wembley', kind: 'futebol', emoji: '🏟️', open: 10, close: 17, price: 190, minutes: 90, travelMin: 40, star: 3, desc: 'O templo do futebol inglês: vestiário, túnel e a tribuna da taça.', fact: 'Você sobe os 107 degraus da tribuna onde se levanta a taça.' },
    { id: 'british-museum', name: 'British Museum', kind: 'museu', emoji: '🏛️', open: 10, close: 17, price: 0, minutes: 180, travelMin: 20, star: 2, desc: 'Da Pedra de Roseta às múmias, com entrada gratuita.', fact: 'A Pedra de Roseta tem mais gente em volta do que a Mona Lisa.' },
    { id: 'tower-bridge', name: 'Tower Bridge e Torre de Londres', kind: 'centro', emoji: '🌉', open: 9, close: 17, price: 210, minutes: 150, travelMin: 20, star: 2, desc: 'A ponte levadiça e as joias da Coroa.', fact: 'Os corvos da Torre têm até guarda própria.' },
    { id: 'pub', name: 'Pub com fish and chips', kind: 'bar', emoji: '🍺', open: 12, close: 23, price: 140, minutes: 120, travelMin: 10, star: 2, desc: 'Cerveja tirada na hora e jogo da Premier League na TV.', fact: 'O pub inteiro canta quando sai gol na TV.' },
  ]),
  ...C('roma', [
    { id: 'coliseu', name: 'Coliseu e Fórum Romano', kind: 'museu', emoji: '🏟️', open: 9, close: 18, price: 130, minutes: 180, travelMin: 15, star: 3, desc: 'O anfiteatro de 2 mil anos e as ruínas do império.', fact: 'Você imagina 50 mil pessoas gritando, como num clássico.', souvenir: 'Miniatura do Coliseu' },
    { id: 'vaticano', name: 'Vaticano: Capela Sistina e Basílica de São Pedro', kind: 'religioso', emoji: '⛪', open: 8, close: 18, closed: [0], price: 150, minutes: 210, travelMin: 20, star: 3, desc: 'O teto de Michelangelo e a maior igreja do mundo.', fact: 'Na Capela Sistina, todo mundo fica olhando para cima em silêncio.' },
    { id: 'fontana-trevi', name: 'Fontana di Trevi e Panteão', kind: 'centro', emoji: '⛲', open: 7, close: 23, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'Jogue a moeda de costas para garantir a volta a Roma.', fact: 'Você joga a moeda de costas, como manda a tradição.' },
    { id: 'olimpico', name: 'Stadio Olimpico (Roma e Lazio)', kind: 'futebol', emoji: '⚽', open: 10, close: 17, price: 90, minutes: 75, travelMin: 25, star: 2, desc: 'O estádio da final da Copa de 1990 e do clássico da capital.', fact: 'O guia jura que o dérbi de Roma é o mais quente da Itália.' },
    { id: 'carbonara', name: 'Carbonara e gelato no Trastevere', kind: 'comida', emoji: '🍝', open: 12, close: 24, price: 110, minutes: 90, travelMin: 15, star: 2, desc: 'A carbonara de verdade, sem creme de leite, e gelato de sobremesa.', fact: 'O garçom fica ofendido quando alguém pede creme de leite.' },
  ]),
  ...C('madri', [
    { id: 'bernabeu', name: 'Tour do Santiago Bernabéu', kind: 'futebol', emoji: '🏟️', open: 10, close: 19, price: 190, minutes: 120, travelMin: 20, star: 3, desc: 'Sala de troféus com as Champions do Real Madrid e o estádio de teto retrátil.', fact: 'A sala das Champions tem taça que não acaba mais.', souvenir: 'Cachecol do Bernabéu' },
    { id: 'prado', name: 'Museu do Prado', kind: 'museu', emoji: '🖼️', open: 10, close: 20, price: 90, minutes: 150, travelMin: 15, star: 3, desc: 'Velázquez, Goya e El Greco no maior museu da Espanha.', fact: '"As Meninas" de Velázquez é maior do que você pensava.' },
    { id: 'retiro', name: 'Parque del Retiro e Palácio de Cristal', kind: 'parque', emoji: '🌳', open: 7, close: 22, price: 0, minutes: 120, travelMin: 15, star: 2, desc: 'Barquinhos no lago e o palácio de vidro no meio do parque.', fact: 'Um músico toca violão espanhol na beira do lago.' },
    { id: 'tapas', name: 'Tapas e churros com chocolate', kind: 'comida', emoji: '🥘', open: 12, close: 26, price: 90, minutes: 90, travelMin: 10, star: 2, desc: 'Bar em bar pela Plaza Mayor, e churros de madrugada.', fact: 'Cada caña de cerveja vem com uma tapa de cortesia.' },
  ]),
  ...C('barcelona-esp', [
    { id: 'sagrada-familia', name: 'Sagrada Família', kind: 'religioso', emoji: '⛪', open: 9, close: 20, price: 170, minutes: 120, travelMin: 15, star: 3, desc: 'A basílica de Gaudí, em obra desde 1882.', fact: 'Os vitrais pintam o chão de cores no fim da tarde.', souvenir: 'Lagartixa de Gaudí em mosaico' },
    { id: 'camp-nou', name: 'Camp Nou e Museu do Barça', kind: 'futebol', emoji: '🔵', open: 10, close: 19, price: 180, minutes: 120, travelMin: 20, star: 3, desc: 'O museu com as Bolas de Ouro e o maior estádio da Europa.', fact: 'Na sala das Bolas de Ouro, a do Ronaldinho tem fila para foto.' },
    { id: 'park-guell', name: 'Park Güell', kind: 'parque', emoji: '🦎', open: 9, close: 19, price: 110, minutes: 120, travelMin: 25, star: 3, desc: 'Mosaicos de Gaudí com vista para a cidade e o mar.', fact: 'O banco ondulado de mosaico é o lugar mais disputado do parque.' },
    { id: 'ramblas', name: 'Las Ramblas e Mercado da Boqueria', kind: 'mercado', emoji: '🍓', open: 8, close: 20, closed: [0], price: 45, minutes: 90, travelMin: 10, star: 2, desc: 'Sucos de fruta, jamón e o vaivém da avenida mais famosa.', fact: 'Um suco de manga custa um euro e meio na Boqueria.' },
  ]),
  ...C('cusco', [
    { id: 'machu-picchu', name: 'Machu Picchu (trem + ônibus)', kind: 'passeio', emoji: '🏔️', open: 6, close: 22, price: 1450, minutes: 600, travelMin: 30, star: 3, desc: 'Trem pelo Vale Sagrado até Águas Calientes, ônibus de subida e a cidadela inca nas nuvens. Dia inteiro.', fact: 'A névoa abre e a cidadela aparece inteira na sua frente.', souvenir: 'Lhama de lã de alpaca' },
    { id: 'plaza-armas-cusco', name: 'Plaza de Armas e Catedral de Cusco', kind: 'centro', emoji: '⛪', open: 8, close: 22, price: 30, minutes: 90, travelMin: 5, star: 3, desc: 'A antiga capital inca com igrejas coloniais sobre muros de pedra.', fact: 'As pedras incas se encaixam sem nenhum cimento.' },
    { id: 'sacsayhuaman', name: 'Sacsayhuamán', kind: 'mirante', emoji: '🗿', open: 7, close: 17, price: 70, minutes: 120, travelMin: 20, star: 2, desc: 'Fortaleza inca de pedras gigantes com vista para Cusco.', fact: 'Uma pedra do muro pesa mais que um ônibus.' },
    { id: 'montanha-colorida', name: 'Montanha Colorida (Vinicunca)', kind: 'passeio', emoji: '🌈', open: 4, close: 18, price: 260, minutes: 600, travelMin: 30, star: 2, desc: 'Trilha a 5.000 m até a montanha listrada de cores. Puxado.', fact: 'Cada passo a 5.000 m de altitude parece um pique de 100 m.' },
    { id: 'cuy', name: 'Almoço andino (alpaca e chicha)', kind: 'comida', emoji: '🍲', open: 11, close: 22, price: 70, minutes: 75, travelMin: 5, star: 1, desc: 'Sopa quente, alpaca grelhada e chá de coca para a altitude.', fact: 'O chá de coca é servido de boas-vindas em todo lugar.' },
  ]),
  ...C('dubai', [
    { id: 'burj-khalifa', name: 'Burj Khalifa (At the Top)', kind: 'mirante', emoji: '🏙️', open: 9, close: 24, price: 280, minutes: 120, travelMin: 20, star: 3, desc: 'O prédio mais alto do mundo, com mirante no 124º andar.', fact: 'Lá de cima, os outros arranha-céus parecem de Lego.', souvenir: 'Miniatura do Burj Khalifa' },
    { id: 'fonte-dubai', name: 'Fonte de Dubai e Dubai Mall', kind: 'cultura', emoji: '⛲', open: 10, close: 24, price: 0, minutes: 120, travelMin: 20, star: 3, desc: 'O show de águas dançantes no pé do Burj Khalifa.', fact: 'Os jatos dançam ao som de música árabe e todo mundo filma.' },
    { id: 'safari-deserto', name: 'Safári no deserto', kind: 'passeio', emoji: '🐪', open: 14, close: 22, price: 380, minutes: 360, travelMin: 45, star: 3, desc: '4x4 nas dunas, camelo, sandboard e jantar no acampamento.', fact: 'O 4x4 desce a duna de lado e todo mundo grita.' },
    { id: 'souk', name: 'Souks do ouro e das especiarias', kind: 'mercado', emoji: '🪙', open: 10, close: 22, price: 10, minutes: 90, travelMin: 20, star: 2, desc: 'Travessia de abra (o barquinho local) pelo Creek e vitrines inteiras de ouro.', fact: 'O vendedor pede três vezes o preço e espera você pechinchar.' },
  ]),
];
