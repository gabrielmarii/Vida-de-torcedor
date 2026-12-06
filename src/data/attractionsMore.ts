// Mais passeios, experiências e eventos (PR passeios + amigos).
// Os LUGARES e eventos são reais; horários, preços, duração e deslocamento são SIMULADOS.

import type { Spot, SpotKind } from './attractions';

type Extra = { closed?: number[]; only?: number[]; months?: number[]; souvenir?: string };
const MON = [1];
const FRI_SUN = [5, 6, 0];

/** [id, nome, tipo, emoji, abre, fecha, preço, minutos de visita, deslocamento (ida), estrelas, descrição, curiosidade, extras] */
type Row = [string, string, SpotKind, string, number, number, number, number, number, 1 | 2 | 3, string, string, Extra?];

const C = (cityId: string, rows: Row[]): Spot[] =>
  rows.map(([id, name, kind, emoji, open, close, price, minutes, travelMin, star, desc, fact, x]) => ({
    id: `${cityId}:${id}`, cityId, name, kind, emoji, open, close, price, minutes, travelMin, star, desc, fact, ...(x ?? {}),
  }));

export const MORE_SPOTS: Spot[] = [
  ...C('sao-paulo', [
    ['pinacoteca', 'Pinacoteca do Estado', 'museu', '🖼️', 10, 18, 20, 100, 20, 2, 'O museu de arte mais antigo da cidade, no prédio de tijolos da Luz.', 'O jardim da Estação da Luz é o refúgio dos fins de tarde.', { closed: [2] }],
    ['liberdade', 'Bairro da Liberdade e feira oriental', 'mercado', '🏮', 9, 19, 35, 90, 20, 2, 'Lanternas vermelhas, yakisoba e a feirinha de domingo.', 'A feira da Praça da Liberdade vende espetinho e pastel gigante.', { souvenir: 'Lanterna japonesa da Liberdade' }],
    ['allianz', 'Tour Allianz Parque', 'futebol', '🏟️', 9, 17, 60, 80, 30, 2, 'Vestiário, túnel e museu do estádio do Palmeiras.', 'Do túnel dá para sentir a pressão da torcida verde.'],
    ['morumbis-tour', 'Tour do Morumbis', 'futebol', '🏟️', 10, 17, 60, 80, 35, 2, 'O maior estádio particular do país, com museu do São Paulo.', 'Do alto das arquibancadas dá para ver o bairro inteiro.'],
    ['neo-quimica-tour', 'Museu do Corinthians (Neo Química Arena)', 'futebol', '⚽', 9, 18, 70, 90, 40, 3, 'Troféus, a taça do Mundial de 2012 e o túnel da Fiel.', 'A sala da Fiel Torcida tem a bola mais famosa da Libertadores de 2012.', { souvenir: 'Chaveiro da Fiel' }],
    ['parque-villa-lobos', 'Parque Villa-Lobos', 'parque', '🚴', 5, 20, 0, 120, 25, 1, 'Ciclovia, quadras e pista de skate na zona oeste.', 'Aos domingos o parque vira um grande piquenique.'],
    ['sp-show', 'Show em casa de espetáculos', 'show', '🎤', 20, 27, 180, 210, 25, 2, 'Show de uma banda nacional numa das casas mais animadas da cidade.', 'A galera já sabe todas as músicas de cor.', { only: [5, 6] }],
    ['sp-pizza', 'Pizza paulistana no Bexiga', 'comida', '🍕', 18, 25, 80, 90, 20, 2, 'A capital da pizza: massa fina, borda recheada e vinho da casa.', 'Paulistano não discute: pizza é com guaraná ou chope.'],
    ['feira-domingo-sp', 'Feira de domingo no bairro', 'mercado', '🧺', 8, 14, 20, 90, 20, 1, 'Pastéis, frutas e artesanato na feira de domingo.', 'A fila do pastel anda mais rápido do que parece.', { only: [0] }],
  ]),
  ...C('rio', [
    ['ipanema', 'Praia de Ipanema e Arpoador', 'praia', '🌅', 6, 22, 0, 150, 25, 3, 'Pôr do sol aplaudido no Arpoador e o clima de Ipanema.', 'Quando o sol se põe, o Arpoador inteiro bate palma.'],
    ['jardim-botanico', 'Jardim Botânico do Rio', 'parque', '🌴', 8, 17, 30, 120, 25, 2, 'Palmeiras imperiais, orquidário e vista do Cristo entre as árvores.', 'As palmeiras imperiais formam um corredor de cartão-postal.', { closed: MON }],
    ['santa-teresa', 'Bondinho de Santa Teresa', 'passeio', '🚋', 9, 18, 20, 100, 20, 2, 'O bondinho amarelo sobe o bairro boêmio de Santa Teresa.', 'Os moradores seguem pendurados no estribo, como sempre.', { souvenir: 'Miniatura do bondinho de Santa Teresa' }],
    ['feira-sao-cristovao', 'Feira de São Cristóvão', 'mercado', '🥁', 10, 26, 40, 150, 25, 2, 'Forró, carne de sol e tapioca no pavilhão nordestino do Rio.', 'Aqui o Rio vira Nordeste do sábado de manhã à madrugada.', { only: FRI_SUN }],
    ['flamengo-tour', 'Museu do Flamengo e Gávea', 'futebol', '🔴', 9, 17, 40, 80, 35, 2, 'Troféus rubro-negros e a história do Mengão.', 'A camisa de Zico é a que atrai mais selfies.'],
    ['carnaval-sambodromo', 'Sambódromo: desfile do Carnaval', 'show', '🎭', 20, 30, 380, 300, 30, 3, 'Noite de desfile na Marquês de Sapucaí, com as escolas de samba.', 'Quando a bateria entra o chão treme.', { months: [2, 3], souvenir: 'Pluma do Carnaval carioca' }],
    ['trilha-pedra-bonita', 'Trilha da Pedra Bonita (rampa de voo livre)', 'aventura', '🪂', 6, 17, 0, 180, 35, 2, 'Trilha curta com uma das melhores vistas da cidade.', 'Do alto dá para ver os parapentes decolando.'],
  ]),
  ...C('belo-horizonte', [
    ['inhotim', 'Instituto Inhotim (Brumadinho)', 'cultura', '🌿', 9, 17, 80, 300, 70, 3, 'O maior museu a céu aberto da América Latina.', 'Cada galeria fica no meio do jardim, com uma obra imensa.', { closed: MON, souvenir: 'Livreto do Inhotim' }],
    ['comida-di-buteco', 'Boteco de comida mineira (Comida di Buteco)', 'bar', '🍺', 17, 26, 85, 150, 20, 2, 'Torresmo, tropeiro e cerveja gelada no boteco mais votado.', 'O concurso de petiscos é levado a sério por toda BH.'],
    ['atletico-arena', 'Arena MRV (Atlético-MG)', 'futebol', '🐔', 10, 17, 55, 80, 35, 2, 'O estádio novo do Galo, com museu e tour.', 'A torcida garante que o barulho aqui é diferente.'],
    ['feira-hippie-bh', 'Feira Hippie da Afonso Pena', 'mercado', '🧶', 8, 14, 0, 100, 15, 1, 'Artesanato, bordados e comidinhas na avenida central.', 'A feira acontece aos domingos desde 1969.', { only: [0] }],
  ]),
  ...C('salvador', [
    ['arena-fonte-nova-tour', 'Tour da Arena Fonte Nova', 'futebol', '🏟️', 9, 17, 40, 70, 20, 2, 'Visita ao estádio de Bahia e Vitória, com vista para o Dique.', 'O estádio fica colado na Baía.'],
    ['lavagem-bonfim', 'Lavagem do Bonfim', 'show', '⛪', 6, 18, 0, 240, 25, 3, 'A festa de janeiro em que baianas lavam a escadaria da igreja.', 'A caminhada de 8 km sai da Conceição da Praia.', { months: [1], only: [4], souvenir: 'Fita do Senhor do Bonfim' }],
    ['carnaval-salvador', 'Carnaval de Salvador (Circuito Barra-Ondina)', 'show', '🎉', 14, 30, 450, 300, 25, 3, 'O maior carnaval de rua do mundo, com trio elétrico.', 'No trio, o corda vira o melhor amigo.', { months: [2, 3] }],
  ]),
  ...C('porto-alegre', [
    ['beira-rio-tour', 'Museu do Inter e Beira-Rio', 'futebol', '🔴', 9, 17, 50, 80, 25, 2, 'Visita ao estádio colorado, com o salão de troféus.', 'O Beira-Rio fica à beira do Guaíba.'],
    ['arena-gremio-tour', 'Museu do Grêmio (Arena)', 'futebol', '🔵', 9, 17, 50, 80, 30, 2, 'Troféus gremistas e a Libertadores de 2017.', 'Do camarote dá para ver o campo inteiro.'],
  ]),
  ...C('curitiba', [
    ['mercado-municipal-cwb', 'Mercado Municipal de Curitiba', 'mercado', '🧺', 7, 19, 40, 80, 15, 2, 'Pastéis, queijos e lanches variados.', 'Tem um pão com linguiça famoso entre os curitibanos.'],
    ['ligga-arena', 'Ligga Arena (Athletico)', 'futebol', '🔴', 9, 17, 50, 70, 25, 2, 'A Arena da Baixada e o museu rubro-negro.', 'O estádio é referência na modernização do futebol.'],
    ['morretes-trem', 'Trem Curitiba–Morretes', 'passeio', '🚂', 8, 18, 220, 480, 20, 3, 'A viagem de trem mais famosa do Sul pela Serra do Mar.', 'O barreado é o prato obrigatório em Morretes.', { souvenir: 'Maria-fumaça em miniatura' }],
  ]),
  ...C('recife', [
    ['rua-do-bom-jesus', 'Rua do Bom Jesus e Sinagoga Kahal Zur Israel', 'cultura', '🕍', 9, 17, 15, 60, 15, 2, 'A rua mais bonita do Brasil e a primeira sinagoga das Américas.', 'A rua foi eleita uma das mais bonitas do mundo.', { closed: [6, 0] }],
    ['porto-galinhas', 'Piscinas naturais de Porto de Galinhas', 'natureza', '🐠', 7, 17, 90, 300, 80, 3, 'Jangada até as piscinas e mergulho com peixes coloridos.', 'Na maré baixa, os peixinhos comem de sua mão.', { souvenir: 'Concha de Porto de Galinhas' }],
    ['carnaval-recife', 'Galo da Madrugada (Carnaval do Recife)', 'show', '🐓', 6, 20, 0, 360, 25, 3, 'O maior bloco de carnaval do mundo, com frevo e orquestra.', 'O Galo atrai mais de um milhão de foliões.', { months: [2, 3], only: [6] }],
    ['arena-pernambuco', 'Ilha do Retiro (Sport)', 'futebol', '🦁', 9, 17, 40, 70, 25, 2, 'O estádio do Leão da Ilha, com museu do Sport.', 'A Ilha tem a atmosfera mais passional do Nordeste.'],
  ]),
  ...C('fortaleza', [
    ['cumbuco', 'Cumbuco e passeio de buggy', 'aventura', '🏜️', 8, 18, 250, 300, 60, 3, 'Dunas, lagoas e buggy radical na costa oeste.', 'O passeio termina com caipirinha no alto da duna.'],
    ['arena-castelao', 'Arena Castelão e museu do Ceará e Fortaleza', 'futebol', '🏟️', 9, 17, 40, 70, 30, 2, 'Visita ao estádio dos tricolores e leões.', 'O Castelão tem 63 mil lugares.'],
  ]),
  ...C('brasilia', [
    ['mane-garrincha-tour', 'Estádio Mané Garrincha', 'futebol', '🏟️', 9, 17, 50, 70, 25, 2, 'O estádio da Copa 2014, com visita guiada.', 'O nome homenageia o craque da Seleção.'],
  ]),
  ...C('belem', [
    ['tacaca-belem', 'Tacacá e açaí na rua', 'comida', '🥣', 14, 22, 25, 45, 15, 3, 'Caldo de tucupi com jambu, camarão e goma.', 'O jambu faz a língua formigar.'],
    ['mangueirao-tour', 'Mangueirão (Remo e Paysandu)', 'futebol', '⚽', 9, 17, 40, 70, 30, 2, 'O gigante do Pará, palco do Re-Pa.', 'O Re-Pa é um dos clássicos mais intensos do país.'],
    ['cirio-nazare', 'Círio de Nazaré', 'show', '⛪', 5, 18, 0, 300, 20, 3, 'A maior procissão católica do Brasil, em outubro.', 'A corda do Círio atrai milhões de devotos.', { months: [10], only: [0] }],
  ]),
  ...C('manaus', [
    ['arena-amazonia', 'Arena da Amazônia', 'futebol', '🏟️', 9, 17, 40, 70, 30, 2, 'O estádio-cesta da Copa de 2014.', 'A estrutura imita um cesto indígena.'],
  ]),
  ...C('florianopolis', [
    ['trilha-lagoinha', 'Trilha da Lagoinha do Leste', 'natureza', '🥾', 7, 16, 0, 240, 45, 3, 'Trilha de 3 km até uma das praias mais selvagens da ilha.', 'A praia só se alcança caminhando.'],
  ]),
  ...C('natal', [
    ['camarao-natal', 'Camarão ao molho no Potengi', 'comida', '🦐', 11, 23, 90, 90, 20, 2, 'Camarão frito, caranguejo e cerveja à beira do rio.', 'O rio Potengi vive cheio de barcos de pescadores.'],
  ]),
  ...C('cuiaba', [
    ['pantanal-passeio', 'Passeio de barco no Pantanal (Porto Jofre)', 'natureza', '🐊', 6, 17, 350, 480, 90, 3, 'Jacarés, ariranhas e aves em passeio de barco.', 'Os jacarés ficam sentados à beira do rio, esperando o sol.', { souvenir: 'Pelúcia de tuiuiú' }],
    ['arena-pantanal', 'Arena Pantanal', 'futebol', '🏟️', 9, 17, 35, 60, 25, 1, 'O estádio da Copa 2014, na capital de Mato Grosso.', 'A arena tem o mesmo padrão dos estádios modernos.'],
    ['mercado-peixe-cuiaba', 'Mercado do Porto e peixe pintado', 'comida', '🐟', 11, 22, 75, 90, 20, 2, 'Pintado na brasa, pacu assado e mojica de pintado.', 'A mojica de pintado é o prato típico.'],
  ]),
  ...C('goiania', [
    ['parque-flamboyant', 'Parque Flamboyant e Bosque dos Buritis', 'parque', '🌳', 6, 22, 0, 90, 15, 2, 'Pista de caminhada, lagos e muito verde no centro.', 'Os goianienses adoram caminhar aqui no fim da tarde.'],
    ['serra-dourada', 'Estádio Serra Dourada', 'futebol', '⚽', 9, 17, 35, 60, 20, 1, 'Casa de Goiás, Vila Nova e Atlético-GO.', 'O Serra Dourada vibra nos clássicos goianos.'],
  ]),
  ...C('campinas', [
    ['bosque-jequitibas', 'Bosque dos Jequitibás', 'parque', '🌲', 7, 17, 5, 90, 15, 1, 'Zoológico e parque no centro da cidade.', 'Os jequitibás têm mais de 400 anos.'],
    ['moises-lucarelli', 'Estádio Moisés Lucarelli (Ponte Preta)', 'futebol', '⚫', 9, 17, 30, 60, 20, 1, 'O estádio da Macaca, o mais antigo do interior de SP.', 'A Ponte Preta é a mais antiga do país ainda em atividade.'],
  ]),
  ...C('santos', [
    ['aquario-santos', 'Aquário de Santos', 'museu', '🐟', 9, 18, 70, 100, 15, 2, 'Peixes e tubarões a poucos passos da praia.', 'Aos domingos fica lotado de crianças.'],
    ['bondes-turisticos', 'Bonde turístico de Santos', 'passeio', '🚋', 10, 17, 15, 60, 10, 1, 'Passeio nos bondes históricos pelo centro.', 'Santos é uma das cidades com bondes turísticos do país.'],
  ]),
  ...C('itapetininga', [
    ['praca-peixoto', 'Praça Peixoto Gomide e Catedral', 'centro', '⛪', 6, 22, 0, 60, 8, 2, 'O coração da cidade, com a catedral e coretos.', 'A praça é o ponto de encontro dos itapetininganos.'],
    ['pastel-feira-itape', 'Pastel de feira em Itapetininga', 'comida', '🥟', 7, 14, 20, 40, 8, 2, 'Pastel de feira com caldo de cana na feira livre.', 'Domingo é dia de feira.', { only: [0, 6] }],
  ]),
  ...C('botucatu', [
    ['rubiao-junior', 'Estádio Rubião Júnior', 'futebol', '⚽', 9, 17, 15, 40, 15, 1, 'O estádio da cidade, com clima de interior.', 'Jogo no interior tem churrasquinho na entrada.'],
  ]),
  ...C('chapeco', [
    ['rota-gastronomica', 'Rota gastronômica do Oeste', 'comida', '🥩', 11, 22, 80, 100, 25, 2, 'Salame, queijos coloniais e cuca de chapecó.', 'A cuca de Chapecó é famosa em Santa Catarina.'],
  ]),
  ...C('mirassol', [
    ['lanche-mirassol', 'Pastel e caldo de cana em Mirassol', 'comida', '🥪', 8, 22, 30, 60, 8, 1, 'Pastel e caldo de cana em Mirassol.', 'Cidade pequena de bom lanche.'],
  ]),
  ...C('juiz-de-fora', [
    ['cine-teatro-central', 'Cine-teatro Central', 'cultura', '🎬', 14, 23, 25, 120, 15, 1, 'Cinema e espetáculos no centro.', 'É um dos mais antigos teatros de Minas.'],
  ]),
  ...C('londrina', [
    ['cafe-londrina', 'Museu do Café e Cafés especiais', 'museu', '☕', 9, 17, 10, 70, 15, 1, 'Café, história e café coado.', 'A região foi grande produtora de café.', { closed: MON }],
  ]),
  ...C('sao-luis', [
    ['centro-historico-sl', 'Centro histórico e azulejos de São Luís', 'centro', '🏛️', 8, 20, 0, 150, 15, 3, 'Casarões azulejados, Patrimônio da Humanidade.', 'São Luís tem a maior concentração de azulejos do país.', { souvenir: 'Azulejo de São Luís' }],
    ['lencois-maranhenses', 'Lençóis Maranhenses (Barreirinhas)', 'natureza', '🏜️', 6, 17, 350, 600, 240, 3, 'Dunas brancas e lagoas azuis, em passeio de 4x4.', 'Na época das chuvas, as lagoas se enchem de água azul.', { souvenir: 'Foto das lagoas dos Lençóis' }],
  ]),
  ...C('teresina', [
    ['arena-pi', 'Albertão e Lindolfo Monteiro', 'futebol', '⚽', 9, 17, 25, 60, 20, 1, 'Estádios dos clubes piauienses.', 'O Albertão já viu grandes clássicos.'],
  ]),
  ...C('joao-pessoa', [
    ['tambaba', 'Praia de Tambaba', 'praia', '🏖️', 7, 17, 15, 240, 60, 2, 'Falésias vermelhas e praia selvagem.', 'Tambaba é conhecida pela paisagem.'],
    ['sao-joao-jp', 'São João do Nordeste', 'show', '🔥', 18, 28, 0, 240, 25, 3, 'Quadrilhas, forró e fogueiras em junho.', 'A festa junina deixa a cidade vestida de bandeirinhas.', { months: [6], only: [5, 6] }],
  ]),
  ...C('maceio', [
    ['maragogi', 'Galés de Maragogi', 'natureza', '🐟', 8, 16, 240, 300, 120, 3, 'O Caribe brasileiro, com peixes e águas cristalinas.', 'Quanto mais cedo você vai, menos gente tem.'],
  ]),
  ...C('aracaju', [
    ['arraia-aju', 'Arraiá do Povo (São João de Aracaju)', 'show', '🎇', 18, 28, 0, 240, 20, 3, 'Show de forró e quadrilha em junho.', 'É um dos maiores São Joões do Brasil.', { months: [6] }],
  ]),
  ...C('campo-grande', [
    ['bioparque-pantanal', 'Bioparque Pantanal', 'museu', '🐟', 9, 17, 70, 120, 25, 3, 'O maior aquário de água doce do mundo.', 'Mostra a fauna do Pantanal e do Cerrado.', { closed: MON }],
  ]),
  ...C('palmas', [
    ['jalapao', 'Jalapão (fervedouros)', 'natureza', '💧', 6, 17, 450, 600, 240, 3, 'Fervedouros onde ninguém afunda e dunas douradas.', 'A água do fervedouro empurra para cima.'],
  ]),
  ...C('caxias-do-sul', [
    ['vinicolas', 'Vinícolas do Vale dos Vinhedos', 'passeio', '🍷', 9, 18, 150, 240, 50, 3, 'Degustação de vinhos e espumantes na serra gaúcha.', 'A região é conhecida pelos espumantes brasileiros.', { souvenir: 'Rolha de vinho da Serra' }],
    ['cafe-colonial', 'Café colonial', 'comida', '🍰', 14, 20, 90, 120, 20, 3, 'Mesa farta de pães, cucas, queijos e tortas.', 'O café colonial é um banquete da tarde.'],
  ]),
  ...C('sao-joao-del-rei', [
    ['igreja-sao-francisco', 'Igreja de São Francisco de Assis', 'religioso', '⛪', 9, 17, 5, 60, 10, 2, 'Barroco mineiro e obras de Aleijadinho.', 'A fachada tem o toque do Aleijadinho.'],
  ]),
  ...C('feira-de-santana', [
    ['feira-livre-fs', 'Feira Livre e Centro de Abastecimento', 'mercado', '🧺', 5, 16, 20, 90, 15, 2, 'Uma das maiores feiras livres do país.', 'A cidade nasceu da feira de gado.'],
  ]),
  ...C('buenos-aires', [
    ['la-boca', 'La Boca e Caminito', 'cultura', '🎨', 9, 19, 0, 90, 25, 3, 'Casas coloridas e tango de rua.', 'A Bombonera fica pertinho.', { souvenir: 'Ímã do Caminito' }],
    ['tango-show', 'Show de tango em San Telmo', 'show', '💃', 20, 27, 300, 150, 20, 3, 'Jantar e show de tango autêntico.', 'A dança é de tirar o fôlego.'],
    ['recoleta', 'Cemitério da Recoleta', 'cultura', '🪦', 7, 18, 0, 70, 20, 2, 'O túmulo de Evita e mausoléus de mármore.', 'Os gatos são a atração extra.'],
  ]),
  ...C('santiago', [
    ['vina-valparaiso', 'Valparaíso e Viña del Mar (dia)', 'passeio', '🌊', 8, 20, 120, 480, 120, 3, 'Casas coloridas, elevadores e praia a 2 horas de Santiago.', 'Valparaíso é Patrimônio da Humanidade.', { souvenir: 'Ímã de Valparaíso' }],
    ['mercado-central-scl', 'Mercado Central de Santiago', 'mercado', '🐟', 8, 18, 50, 80, 15, 2, 'Frutos do mar frescos e caldillo de congrio.', 'O caldillo de congrio inspirou um poema de Neruda.'],
  ]),
  ...C('assuncao', [
    ['defensores-chaco', 'Estádio Defensores del Chaco', 'futebol', '⚽', 9, 17, 15, 60, 20, 1, 'O estádio nacional do Paraguai.', 'A Albirroja recebe aqui.'],
  ]),
  ...C('medellin', [
    ['guatape', 'Piedra del Peñol e Guatapé', 'natureza', '🪨', 7, 17, 90, 480, 120, 3, 'Subida de 740 degraus ao topo da pedra gigante.', 'Do topo se vê a represa inteira.'],
    ['metrocable', 'Metrocable e Parque Arví', 'passeio', '🚠', 9, 18, 20, 180, 25, 2, 'Teleférico urbano e parque na montanha.', 'O metrô é orgulho paisa.'],
  ]),
  ...C('bogota', [
    ['catedral-sal', 'Catedral de Sal de Zipaquirá', 'religioso', '🧂', 9, 17, 70, 240, 80, 3, 'Catedral esculpida numa mina de sal.', 'É uma das maravilhas da Colômbia.'],
  ]),
  ...C('lima', [
    ['ceviche-lima', 'Ceviche e pisco sour', 'comida', '🐟', 11, 17, 90, 80, 15, 3, 'O ceviche peruano, patrimônio gastronômico mundial.', 'Cevicheria só abre no almoço.'],
  ]),
  ...C('doha', [
    ['katara', 'Vila Cultural Katara', 'cultura', '🎭', 9, 24, 0, 100, 20, 2, 'Anfiteatro, praia e restaurantes à beira-mar.', 'Katara é a vila cultural de Doha.'],
  ]),
  ...C('nova-york', [
    ['empire-state', 'Empire State Building', 'mirante', '🏙️', 9, 26, 270, 120, 20, 3, 'Vista de 360º do alto do arranha-céu mais icônico.', 'À noite, o prédio muda de cor.', { souvenir: 'Miniatura do Empire State' }],
    ['brooklyn-bridge', 'Brooklyn Bridge e DUMBO', 'passeio', '🌉', 0, 24, 0, 100, 25, 3, 'Atravesse a ponte a pé, com o skyline ao fundo.', 'A foto clássica é da ponta de DUMBO.'],
    ['madison-square', 'Madison Square Garden (jogo de basquete)', 'esporte', '🏀', 19, 24, 480, 180, 25, 3, 'Jogo do Knicks no templo do esporte americano.', 'A arena é chamada de "a arena mais famosa do mundo".', { only: [2, 4, 6] }],
    ['broadway', 'Musical na Broadway', 'show', '🎭', 19, 24, 650, 180, 20, 3, 'Show de musical premiado em Times Square.', 'A fila do TKTS é mais curta que a de bilheteria.', { closed: MON }],
    ['hot-dog-ny', 'Hot dog e pretzel de rua', 'comida', '🌭', 8, 24, 15, 20, 8, 1, 'Comida de carrinho: hot dog, pretzel e café.', 'O carrinho de hot dog é parte da paisagem.'],
  ]),
  ...C('miami', [
    ['everglades', 'Everglades (passeio de aerobarco)', 'natureza', '🐊', 9, 17, 60, 180, 50, 3, 'Passeio de aerobarco entre jacarés.', 'Os jacarés vivem por todo lado.'],
    ['hard-rock-stadium', 'Hard Rock Stadium (Inter Miami)', 'futebol', '⚽', 10, 17, 40, 80, 40, 2, 'Casa do Inter Miami e do Super Bowl.', 'Messi joga aqui.'],
  ]),
  ...C('orlando', [
    ['kennedy', 'Kennedy Space Center', 'museu', '🚀', 9, 18, 330, 360, 60, 3, 'Foguetes, ônibus espaciais e simulador de lançamento.', 'O Atlantis está no mesmo local.', { souvenir: 'Foguete em miniatura' }],
    ['icon-park', 'ICON Park (roda-gigante)', 'mirante', '🎡', 10, 24, 120, 90, 20, 2, 'A roda-gigante mais alta da Flórida.', 'No topo dá para ver os fogos dos parques.'],
  ]),
  ...C('guayaquil', [
    ['iguanas', 'Parque Seminário (das iguanas)', 'parque', '🦎', 7, 19, 0, 60, 15, 2, 'Iguanas gigantes soltas no meio da praça.', 'As iguanas dormem nos galhos.'],
  ]),
  ...C('santa-cruz-bol', [
    ['samaipata', 'Fuerte de Samaipata', 'cultura', '🪨', 9, 16, 20, 300, 120, 2, 'Sítio pré-colombiano com esculturas em rocha.', 'O local é Patrimônio da Humanidade.'],
  ]),
  ...C('la-paz', [
    ['uyuni', 'Salar de Uyuni (excursão de 1 dia)', 'natureza', '🧂', 5, 20, 400, 720, 300, 3, 'O maior deserto de sal do mundo.', 'A foto com perspectiva é clássica.', { souvenir: 'Sal de Uyuni' }],
  ]),
  ...C('criciuma', [
    ['heriberto-hulse', 'Estádio Heriberto Hülse (Criciúma EC)', 'futebol', '🟡', 9, 17, 25, 60, 15, 2, 'Casa do Tigre, campeão da Copa do Brasil de 1991.', 'A torcida do Tigre faz o Heriberto tremer.'],
    ['vinho-urussanga', 'Vinícolas de Urussanga', 'passeio', '🍷', 9, 18, 70, 180, 45, 2, 'Vinhos Goethe, os únicos do Brasil com denominação de origem.', 'A cidade tem forte herança italiana.'],
  ]),
  ...C('novo-horizonte', [
    ['jorge-ismael', 'Estádio Jorge Ismael de Biasi (Novorizontino)', 'futebol', '🐯', 9, 17, 25, 60, 10, 2, 'Casa do Tigre do Vale, o time que encantou o país.', 'A cidade inteira para em dia de jogo.'],
    ['sorvete-nh', 'Sorvete e açaí na praça', 'comida', '🍨', 12, 23, 18, 40, 6, 1, 'A sorveteria da praça é parada obrigatória.', 'No verão a fila vai até a calçada.'],
  ]),
  ...C('ponta-grossa', [
    ['buraco-padre', 'Buraco do Padre', 'natureza', '🕳️', 9, 17, 40, 120, 25, 3, 'Furna gigante com cachoeira que cai dentro de uma caverna.', 'O nome vem de uma lenda sobre um padre.', { closed: MON }],
    ['canion-guartela', 'Cânion Guartelá', 'natureza', '🏞️', 8, 17, 30, 240, 90, 3, 'Um dos maiores cânions do Brasil, com mirantes de tirar o fôlego.', 'A trilha desce até o rio no fundo do cânion.'],
  ]),
  ...C('tatui', [
    ['rio-sorocaba-tatui', 'Parque às margens do Rio Sorocaba', 'parque', '🌳', 6, 19, 0, 90, 8, 1, 'Caminhada e piquenique à beira do rio.', 'A cidade é pequena e tranquila.'],
    ['festa-tatui', 'Quermesse e festa junina de rua', 'show', '🎪', 18, 26, 15, 180, 8, 1, 'Barraquinhas, música ao vivo e pastel de festa junina.', 'Todo mundo se conhece na quermesse.', { only: [5, 6], months: [6, 7] }],
  ]),
  ...C('porto-velho', [
    ['rio-madeira', 'Passeio de barco no Rio Madeira', 'passeio', '🚤', 8, 17, 90, 150, 15, 2, 'Pôr do sol e pesca no rio Madeira.', 'O rio é um dos maiores afluentes do Amazonas.'],
    ['mercado-cultural', 'Mercado Cultural e peixaria', 'mercado', '🐟', 6, 17, 20, 70, 12, 1, 'Peixes amazônicos e frutas regionais.', 'O tambaqui é o astro da peixaria.'],
  ]),
  ...C('rio-branco', [
    ['parque-zoobotanico', 'Parque Zoobotânico (UFAC)', 'parque', '🌴', 8, 17, 0, 90, 15, 1, 'Mata e fauna do Acre dentro da universidade.', 'A mata ainda preserva árvores centenárias.'],
    ['baixaria-acre', 'Baixaria e pratos acreanos', 'comida', '🥘', 11, 22, 45, 80, 12, 1, 'A baixaria é prato típico do Acre, com ovo, carne e farinha.', 'Quem prova repete.'],
  ]),
  ...C('boa-vista', [
    ['monte-roraima', 'Excursão ao Monte Roraima', 'natureza', '⛰️', 5, 20, 350, 600, 240, 3, 'Excursão até a base do tepui mais famoso do país.', 'No alto o tempo muda a cada hora.'],
    ['centro-civico', 'Praça do Centro Cívico', 'centro', '⛲', 6, 22, 0, 60, 10, 1, 'O desenho da cidade em formato de leque.', 'Boa Vista foi planejada em forma de leque.'],
  ]),
  ...C('ribeirao-preto', [
    ['bosque-fabio-barreto', 'Bosque Municipal Fábio Barreto', 'parque', '🌿', 6, 18, 0, 90, 12, 1, 'Passeio no bosque, com lago e sombra.', 'É perfeito para um piquenique.'],
    ['santa-cruz-rp', 'Estádio Santa Cruz (Botafogo-SP)', 'futebol', '⚽', 9, 17, 25, 60, 15, 1, 'Casa do Pantera, o clube mais tradicional da cidade.', 'O Santa Cruz é um dos estádios mais antigos do interior.'],
  ]),
  ...C('uberlandia', [
    ['trilhas-cerrado', 'Trilhas do cerrado no Parque do Pau Furado', 'natureza', '🦜', 7, 18, 0, 120, 20, 1, 'Trilhas e aves do cerrado perto da cidade.', 'No fim do dia as araras aparecem.'],
    ['culinaria-triangulo', 'Culinária do Triângulo Mineiro', 'comida', '🍲', 11, 22, 55, 90, 12, 1, 'Pamonha, pão de queijo e galinhada à moda.', 'O pão de queijo daqui compete com o de BH.'],
  ]),
  ...C('maceio', [
    ['praia-gunga', 'Praia do Gunga', 'praia', '🏖️', 8, 17, 30, 240, 45, 3, 'Falésia, coqueiral e mar azul de cartão-postal.', 'O passeio de buggy faz o charme do lugar.'],
  ]),
  ...C('teresina', [
    ['potycabana', 'Parque Potycabana', 'parque', '🌳', 6, 22, 0, 90, 12, 2, 'Pista de caminhada, lago e quadras no coração da cidade.', 'No pôr do sol o parque fica lotado.'],
  ]),
  ...C('vitoria-es', [
    ['prainha-vv', 'Prainha de Vila Velha', 'praia', '⚓', 7, 19, 0, 150, 20, 2, 'Praia pequena e tranquila, com vista do Convento da Penha.', 'Cidade vizinha de Vitória do outro lado da baía.'],
    ['ilhas-vitoria', 'Passeio de barco pelas ilhas de Vitória', 'passeio', '⛵', 8, 17, 70, 180, 15, 2, 'Passeio de barco pela baía, com pôr do sol.', 'A baía é calma e linda no fim da tarde.'],
  ]),
  ...C('montevideu', [
    ['ciudad-vieja', 'Ciudad Vieja e Plaza Independencia', 'centro', '🏛️', 9, 20, 0, 120, 15, 2, 'Ruas de pedra, ateliês e cafés.', 'A Plaza Independencia fica logo ali.'],
  ]),
  ...C('quito', [
    ['basilica-voto', 'Basílica del Voto Nacional', 'religioso', '⛪', 9, 17, 15, 90, 12, 2, 'Basílica gótica com gárgulas de animais equatorianos.', 'Dá para subir até as torres e ver a cidade.'],
  ]),
  ...C('sao-paulo', [
    ['museu-ipiranga', 'Museu do Ipiranga', 'museu', '🏛️', 10, 17, 20, 120, 25, 2, 'O museu da Independência, restaurado e cheio de história.', 'O grito do Ipiranga ganhou uma nova sala.', { closed: [2] }],
    ['aquario-sp', 'Aquário de São Paulo', 'museu', '🐠', 9, 18, 70, 100, 25, 1, 'Um dos maiores aquários do país, com mais de 200 espécies.', 'As crianças ficam hipnotizadas pelo túnel.'],
    ['edificio-altino', 'Mirante do Edifício Altino Arantes', 'mirante', '🏙️', 10, 17, 20, 60, 20, 2, 'Vista de 360º da cidade, no centro histórico.', 'A vista do alto mostra o tamanho da metrópole.', { only: [1, 2, 3, 4, 5] }],
    ['parque-aclimacao', 'Parque da Aclimação', 'parque', '🦆', 5, 20, 0, 90, 18, 1, 'Lago, patinhos e domingo de bike.', 'Os patos são os donos do lago.'],
  ]),
  ...C('rio', [
    ['lagoa-pedalinho', 'Lagoa Rodrigo de Freitas (pedalinho)', 'parque', '🦢', 6, 22, 30, 120, 22, 2, 'Pedalinho de cisne com o Cristo ao fundo.', 'Os pedalinhos de cisne são a cara da Lagoa.'],
    ['asa-delta', 'Voo de asa-delta (Pedra Bonita)', 'aventura', '🪂', 8, 16, 650, 120, 40, 3, 'Voo duplo com instrutor e pouso na Praia do Pepino.', 'A vista de cima é a mais bonita que existe.'],
    ['colombo', 'Confeitaria Colombo', 'comida', '🍰', 9, 19, 60, 70, 15, 2, 'Salão de 1894, com bolos e chá da tarde.', 'Os espelhos belgas dão um ar de Belle Époque.', { closed: [0] }],
  ]),
  ...C('salvador', [
    ['farol-itapua', 'Farol de Itapuã e praia', 'praia', '🏝️', 6, 19, 0, 150, 30, 2, 'Praia tranquila com farol e acarajé famoso.', 'O pôr do sol aqui é o preferido dos baianos.'],
    ['itaparica', 'Ilha de Itaparica (ferry-boat)', 'passeio', '⛴️', 7, 18, 40, 300, 30, 2, 'Travessia de ferry, praia e moqueca de frutos do mar.', 'O ferry é parte do passeio.'],
  ]),
  ...C('belo-horizonte', [
    ['mangabeiras', 'Mirante do Parque das Mangabeiras', 'mirante', '🌄', 6, 18, 0, 90, 20, 2, 'Trilhas e vista de BH do alto da serra.', 'A vista noturna é um clássico.'],
  ]),
  ...C('nova-york', [
    ['high-line', 'High Line e Chelsea Market', 'passeio', '🚶', 7, 25, 25, 120, 20, 2, 'Parque suspenso numa antiga linha de trem, com arte e comida.', 'O Chelsea Market é um paraíso gastronômico.'],
    ['met', 'Metropolitan Museum of Art (Met)', 'museu', '🖼️', 10, 17, 140, 180, 20, 3, 'Um dos maiores museus do mundo.', 'Ninguém consegue ver o Met inteiro num dia.', { closed: [3] }],
  ]),
  ...C('miami', [
    ['vizcaya', 'Vizcaya Museum & Gardens', 'museu', '🏰', 10, 16, 110, 120, 25, 2, 'Mansão italiana e jardins à beira da baía.', 'A mansão foi construída em 1916.', { closed: [2] }],
  ]),
  ...C('orlando', [
    ['airboat-orlando', 'Passeio de aerobarco no Rio St. Johns', 'natureza', '🐊', 9, 17, 80, 120, 40, 2, 'Jacarés e aves em passeio de aerobarco.', 'A Flórida é o paraíso dos jacarés.'],
  ]),
  ...C('buenos-aires', [
    ['teatro-colon', 'Teatro Colón', 'cultura', '🎭', 9, 17, 60, 80, 20, 3, 'Um dos teatros de ópera mais bonitos do mundo.', 'A acústica é considerada uma das melhores do planeta.'],
    ['feira-san-telmo', 'Feira de San Telmo (domingo)', 'mercado', '🧺', 10, 18, 25, 120, 20, 2, 'Antiguidades, artistas de rua e tango na praça Dorrego.', 'No domingo a rua Defensa vira feira a céu aberto.', { only: [0] }],
  ]),
  ...C('santiago', [
    ['lastarria', 'Bairro Lastarria e Bellavista', 'cultura', '🎨', 10, 24, 0, 120, 15, 2, 'Cafés, artesanato e a casa de Neruda (La Chascona).', 'Neruda construiu a casa para a mulher amada.'],
  ]),
  ...C('lima', [
    ['huaca-pucllana', 'Huaca Pucllana', 'museu', '🧱', 9, 17, 30, 70, 20, 2, 'Pirâmide de adobe de 1.500 anos no meio da cidade.', 'Tem um restaurante com vista para a pirâmide.', { closed: [2] }],
  ]),
];
