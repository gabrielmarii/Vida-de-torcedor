// Pontos turísticos, comidas típicas e bares das cidades do jogo.
// Os LUGARES são reais e conhecidos; horários, preços, duração e
// deslocamento são SIMULADOS (valores aproximados, só para o jogo).

import { MORE_SPOTS } from './attractionsMore';
import { STADIUM_SPOTS } from './attractionsStadiums';

export type SpotKind = 'mirante' | 'museu' | 'parque' | 'praia' | 'centro' | 'mercado' | 'futebol' | 'religioso' | 'cultura' | 'passeio' | 'comida' | 'bar' | 'natureza' | 'aventura' | 'show' | 'esporte';

export interface Spot {
  id: string;
  cityId: string;
  name: string;
  kind: SpotKind;
  emoji: string;
  /** hora de abertura e fechamento (fechamento > 24 = madrugada do dia seguinte) */
  open: number;
  close: number;
  /** dias da semana fechado (0 = domingo) */
  closed?: number[];
  /** só abre nestes dias (feiras) */
  only?: number[];
  /** só acontece nestes meses (1 = janeiro): festas e eventos de época */
  months?: number[];
  price: number; // por pessoa
  minutes: number; // tempo de visita
  travelMin: number; // deslocamento (ida) a partir do centro/hotel
  /** 1 = comum, 2 = muito conhecido, 3 = cartão-postal */
  star: 1 | 2 | 3;
  desc: string;
  /** frase usada na narração da janelinha "Agora" */
  fact: string;
  /** lembrança liberada na primeira visita (vai para a coleção) */
  souvenir?: string;
}

type Raw = Omit<Spot, 'id' | 'cityId'> & { id: string };

const MON = [1];
const C = (cityId: string, list: Raw[]): Spot[] => list.map((x) => ({ ...x, id: `${cityId}:${x.id}`, cityId }));

export const SPOTS: Spot[] = [
  ...MORE_SPOTS,
  ...STADIUM_SPOTS,
  ...C('sao-paulo', [
    { id: 'paulista-masp', name: 'Avenida Paulista e MASP', kind: 'museu', emoji: '🖼️', open: 10, close: 18, closed: MON, price: 75, minutes: 150, travelMin: 25, star: 3, desc: 'O vão livre mais famoso do país e um acervo de arte de respeito.', fact: 'Embaixo do vão livre do MASP sempre tem feira, música ou protesto.', souvenir: 'Ímã do vão livre do MASP' },
    { id: 'ibirapuera', name: 'Parque Ibirapuera', kind: 'parque', emoji: '🌳', open: 5, close: 24, price: 0, minutes: 150, travelMin: 25, star: 3, desc: 'Lagos, gramados, museus e muita gente correndo e pedalando.', fact: 'Você aluga uma bike e dá a volta no lago do Ibirapuera.', souvenir: 'Cartão-postal do Ibirapuera' },
    { id: 'museu-futebol', name: 'Museu do Futebol (Pacaembu)', kind: 'futebol', emoji: '⚽', open: 9, close: 18, closed: MON, price: 30, minutes: 120, travelMin: 20, star: 3, desc: 'Embaixo das arquibancadas do Pacaembu, a história do futebol brasileiro.', fact: 'Na sala dos gols, a narração do rádio arrepia.', souvenir: 'Réplica de ingresso antigo do Pacaembu' },
    { id: 'centro-historico', name: 'Centro histórico e Theatro Municipal', kind: 'centro', emoji: '🏛️', open: 9, close: 18, price: 0, minutes: 120, travelMin: 15, star: 2, desc: 'Pátio do Colégio, Catedral da Sé, Viaduto do Chá e o Theatro Municipal.', fact: 'Da escadaria da Sé dá para ver a cidade inteira passando com pressa.', souvenir: 'Miniatura do Theatro Municipal' },
    { id: 'beco-batman', name: 'Beco do Batman (Vila Madalena)', kind: 'cultura', emoji: '🎨', open: 8, close: 20, price: 0, minutes: 60, travelMin: 25, star: 2, desc: 'Becos inteiros cobertos de grafite. Ótimo para foto.', fact: 'Cada parede tem um grafite novo desde a sua última visita.', souvenir: 'Adesivo de grafite da Vila Madalena' },
    { id: 'mercadao', name: 'Sanduíche de mortadela no Mercadão', kind: 'comida', emoji: '🥪', open: 6, close: 18, price: 55, minutes: 75, travelMin: 15, star: 3, desc: 'O sanduíche gigante e o pastel de bacalhau do Mercado Municipal.', fact: 'O sanduíche tem mais mortadela do que você imaginava.' },
    { id: 'bar-vila', name: 'Boteco na Vila Madalena', kind: 'bar', emoji: '🍻', open: 17, close: 26, price: 90, minutes: 150, travelMin: 25, star: 2, desc: 'Mesas na calçada, chope gelado e jogo na TV.', fact: 'Na mesa ao lado discutem a tabela do Brasileirão.' },
  ]),
  ...C('rio', [
    { id: 'cristo', name: 'Cristo Redentor', kind: 'mirante', emoji: '✝️', open: 8, close: 19, price: 110, minutes: 150, travelMin: 35, star: 3, desc: 'O trem do Corcovado sobe a mata até a vista mais famosa do Brasil.', fact: 'Lá de cima dá para ver o Maracanã, a Lagoa e o Pão de Açúcar.', souvenir: 'Miniatura do Cristo Redentor' },
    { id: 'pao-acucar', name: 'Bondinho do Pão de Açúcar', kind: 'mirante', emoji: '🚡', open: 8, close: 21, price: 195, minutes: 150, travelMin: 25, star: 3, desc: 'Dois bondinhos até o topo, com a baía de Guanabara aos pés.', fact: 'O pôr do sol no Morro da Urca é aplaudido por todo mundo.', souvenir: 'Chaveiro do bondinho' },
    { id: 'copacabana', name: 'Praia de Copacabana', kind: 'praia', emoji: '🏖️', open: 6, close: 22, price: 0, minutes: 150, travelMin: 25, star: 3, desc: 'Calçadão de ondas, altinha, mate e biscoito de polvilho.', fact: 'Uma roda de altinha aceita você para uns toques na areia.', souvenir: 'Canga de Copacabana' },
    { id: 'selaron', name: 'Escadaria Selarón e Lapa', kind: 'cultura', emoji: '🎨', open: 8, close: 19, price: 0, minutes: 75, travelMin: 15, star: 2, desc: 'Os degraus de azulejos coloridos e os Arcos da Lapa.', fact: 'Entre os azulejos você acha um com a bandeira do seu estado.', souvenir: 'Azulejo da Escadaria Selarón' },
    { id: 'museu-amanha', name: 'Museu do Amanhã', kind: 'museu', emoji: '🔭', open: 10, close: 18, closed: MON, price: 30, minutes: 120, travelMin: 15, star: 2, desc: 'Arquitetura futurista na Praça Mauá, no Porto Maravilha.', fact: 'Da Praça Mauá dá para ver o mural gigante do Boulevard Olímpico.', souvenir: 'Pôster do Museu do Amanhã' },
    { id: 'maracana-tour', name: 'Tour do Maracanã', kind: 'futebol', emoji: '🏟️', open: 9, close: 17, price: 70, minutes: 90, travelMin: 25, star: 3, desc: 'Vestiário, túnel e beira do gramado do templo do futebol.', fact: 'Você sobe o túnel e imagina o estádio lotado.', souvenir: 'Pedaço de cadeira antiga do Maracanã' },
    { id: 'feijoada', name: 'Feijoada no boteco', kind: 'comida', emoji: '🍲', open: 11, close: 17, price: 75, minutes: 90, travelMin: 20, star: 2, desc: 'Feijoada completa, couve, farofa, laranja e caipirinha.', fact: 'O garçom avisa: a feijoada de sábado é sagrada.' },
    { id: 'lapa-bar', name: 'Samba na Lapa', kind: 'bar', emoji: '🥁', open: 19, close: 27, price: 100, minutes: 180, travelMin: 15, star: 2, desc: 'Roda de samba, chope e a noite carioca.', fact: 'A roda puxa um samba-enredo e o bar inteiro canta junto.' },
  ]),
  ...C('belo-horizonte', [
    { id: 'pampulha', name: 'Lagoa da Pampulha e Igrejinha', kind: 'religioso', emoji: '⛪', open: 9, close: 17, closed: MON, price: 6, minutes: 120, travelMin: 30, star: 3, desc: 'O conjunto de Niemeyer com os azulejos de Portinari.', fact: 'Os painéis de Portinari na Igrejinha são ainda mais bonitos de perto.', souvenir: 'Miniatura da Igrejinha da Pampulha' },
    { id: 'mineirao', name: 'Museu Brasileiro do Futebol (Mineirão)', kind: 'futebol', emoji: '🏟️', open: 9, close: 17, closed: MON, price: 30, minutes: 90, travelMin: 30, star: 2, desc: 'Tour pelo Gigante da Pampulha e seu museu.', fact: 'No vestiário, cada armário tem o nome de um craque.', souvenir: 'Flâmula do Mineirão' },
    { id: 'praca-liberdade', name: 'Praça da Liberdade', kind: 'centro', emoji: '🌴', open: 7, close: 22, price: 0, minutes: 75, travelMin: 10, star: 2, desc: 'Palmeiras imperiais, prédios históricos e museus em volta.', fact: 'O circuito cultural tem um museu novo a cada esquina.', souvenir: 'Cartão-postal da Praça da Liberdade' },
    { id: 'praca-papa', name: 'Mirante da Praça do Papa', kind: 'mirante', emoji: '🌄', open: 6, close: 22, price: 0, minutes: 60, travelMin: 20, star: 2, desc: 'A Serra do Curral e a cidade toda lá embaixo.', fact: 'No fim da tarde as luzes de BH começam a acender.' },
    { id: 'mercado-central', name: 'Mercado Central', kind: 'comida', emoji: '🧀', open: 7, close: 18, price: 60, minutes: 90, travelMin: 10, star: 3, desc: 'Queijo da Canastra, cachaça, doces e o famoso fígado com jiló.', fact: 'Você prova três queijos antes de decidir qual levar.', souvenir: 'Queijo da Canastra embalado para viagem' },
    { id: 'boteco-bh', name: 'Boteco em BH', kind: 'bar', emoji: '🍺', open: 17, close: 25, price: 80, minutes: 150, travelMin: 15, star: 2, desc: 'A capital dos botecos: tira-gosto, cerveja e muita conversa.', fact: 'O pastel de angu chega quentinho na mesa.' },
  ]),
  ...C('mirassol', [
    { id: 'maiao', name: 'Visita ao estádio Maião', kind: 'futebol', emoji: '🏟️', open: 9, close: 17, closed: [0], price: 0, minutes: 60, travelMin: 10, star: 2, desc: 'O estádio José Maria de Campos Maia, casa do Leão de Mirassol.', fact: 'Estádio pequeno, mas a torcida faz barulho de gente grande.', souvenir: 'Flâmula do Maião' },
    { id: 'matriz', name: 'Praça e Igreja Matriz', kind: 'centro', emoji: '⛪', open: 7, close: 21, price: 0, minutes: 60, travelMin: 5, star: 1, desc: 'O coração da cidade, com sorveteria e bancos na sombra.', fact: 'Na praça, todo mundo conhece todo mundo.', souvenir: 'Cartão-postal de Mirassol' },
    { id: 'represa-rio-preto', name: 'Represa Municipal (Rio Preto)', kind: 'parque', emoji: '🌅', open: 6, close: 22, price: 0, minutes: 120, travelMin: 25, star: 2, desc: 'A orla da represa de São José do Rio Preto, vizinha de Mirassol.', fact: 'O pôr do sol na represa é programa obrigatório da região.' },
    { id: 'espetinho', name: 'Espetinho e cerveja gelada', kind: 'bar', emoji: '🍢', open: 18, close: 25, price: 45, minutes: 120, travelMin: 10, star: 1, desc: 'No calor do interior paulista, nada melhor.', fact: 'O espetinho de cupim é o mais pedido da casa.' },
  ]),
  ...C('salvador', [
    { id: 'pelourinho', name: 'Pelourinho', kind: 'centro', emoji: '🏘️', open: 9, close: 22, price: 0, minutes: 150, travelMin: 15, star: 3, desc: 'Casarões coloridos, igrejas barrocas e batucada nas ladeiras.', fact: 'Um bloco de percussão passa ensaiando pela ladeira.', souvenir: 'Fitinha do Bonfim' },
    { id: 'elevador', name: 'Elevador Lacerda e Mercado Modelo', kind: 'mirante', emoji: '🛗', open: 7, close: 19, price: 1, minutes: 90, travelMin: 10, star: 3, desc: 'Da Cidade Alta à Cidade Baixa em segundos, com vista para a Baía de Todos-os-Santos.', fact: 'Lá embaixo, o Mercado Modelo tem berimbau, cachaça e artesanato.', souvenir: 'Berimbau em miniatura' },
    { id: 'farol-barra', name: 'Farol da Barra', kind: 'praia', emoji: '🗼', open: 8, close: 22, price: 0, minutes: 120, travelMin: 20, star: 3, desc: 'O pôr do sol mais famoso de Salvador.', fact: 'Quando o sol some no mar, a galera aplaude.', souvenir: 'Miniatura do Farol da Barra' },
    { id: 'bonfim', name: 'Igreja do Bonfim', kind: 'religioso', emoji: '⛪', open: 7, close: 18, price: 0, minutes: 60, travelMin: 25, star: 2, desc: 'As grades cheias de fitinhas e pedidos.', fact: 'Você amarra uma fitinha e faz três pedidos (um deles é título).' },
    { id: 'acaraje', name: 'Acarajé da baiana', kind: 'comida', emoji: '🥘', open: 15, close: 22, price: 25, minutes: 45, travelMin: 15, star: 3, desc: 'Quente ou frio? Vatapá, caruru e camarão.', fact: 'Você pede "quente" e descobre que é MUITO quente.' },
    { id: 'rio-vermelho', name: 'Noite no Rio Vermelho', kind: 'bar', emoji: '🍻', open: 18, close: 26, price: 85, minutes: 150, travelMin: 20, star: 2, desc: 'Bares na orla, música baiana e acarajé de madrugada.', fact: 'O pagode começa e ninguém fica sentado.' },
  ]),
  ...C('porto-alegre', [
    { id: 'orla-guaiba', name: 'Orla do Guaíba e Gasômetro', kind: 'parque', emoji: '🌅', open: 6, close: 23, price: 0, minutes: 120, travelMin: 10, star: 3, desc: 'O pôr do sol do Guaíba, com chimarrão na mão.', fact: 'Todo mundo para o que está fazendo quando o sol encosta no rio.', souvenir: 'Cuia de chimarrão' },
    { id: 'mercado-publico-poa', name: 'Mercado Público', kind: 'mercado', emoji: '🏛️', open: 8, close: 19, closed: [0], price: 0, minutes: 75, travelMin: 5, star: 2, desc: 'Erva-mate, bancas tradicionais e o sorvete famoso do mercado.', fact: 'A banca de erva-mate tem mais tipos do que você imaginava.', souvenir: 'Pacote de erva-mate gaúcha' },
    { id: 'redencao', name: 'Parque da Redenção', kind: 'parque', emoji: '🌳', open: 6, close: 22, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'O parque mais querido da cidade, com o Brique aos domingos.', fact: 'No Brique da Redenção tem antiguidade, artesanato e música.' },
    { id: 'casa-quintana', name: 'Casa de Cultura Mario Quintana', kind: 'cultura', emoji: '📚', open: 10, close: 20, closed: MON, price: 0, minutes: 75, travelMin: 5, star: 1, desc: 'O antigo hotel do poeta virou centro cultural.', fact: 'Do terraço, a vista do Centro Histórico é linda.' },
    { id: 'churrasco-poa', name: 'Churrascaria gaúcha', kind: 'comida', emoji: '🥩', open: 11.5, close: 23, price: 120, minutes: 120, travelMin: 15, star: 3, desc: 'Costela fogo de chão e espeto corrido.', fact: 'O garçom passa com a picanha pela quinta vez.' },
    { id: 'cidade-baixa', name: 'Bares da Cidade Baixa', kind: 'bar', emoji: '🍺', open: 18, close: 26, price: 75, minutes: 150, travelMin: 10, star: 2, desc: 'O bairro boêmio de Porto Alegre.', fact: 'Na rua, gremistas e colorados dividem a mesma calçada.' },
  ]),
  ...C('braganca', [
    { id: 'lago-taboao', name: 'Lago do Taboão', kind: 'parque', emoji: '🦆', open: 6, close: 22, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'O cartão-postal da cidade: pista de caminhada e patos.', fact: 'Os patos do Taboão acham que você trouxe pão.', souvenir: 'Cartão-postal do Lago do Taboão' },
    { id: 'centro-braganca', name: 'Centro histórico e Catedral', kind: 'centro', emoji: '⛪', open: 8, close: 19, price: 0, minutes: 60, travelMin: 5, star: 1, desc: 'Casarões do tempo do café e a Catedral de Bragança.', fact: 'O sino da Catedral marca a hora certinha.' },
    { id: 'linguica', name: 'Linguiça de Bragança', kind: 'comida', emoji: '🌭', open: 10, close: 22, price: 45, minutes: 75, travelMin: 10, star: 3, desc: 'A famosa linguiça bragantina na brasa.', fact: 'Você entende por que a linguiça daqui tem fama no Brasil todo.', souvenir: 'Linguiça bragantina embalada' },
  ]),
  ...C('santos', [
    { id: 'museu-pele', name: 'Museu Pelé', kind: 'futebol', emoji: '👑', open: 10, close: 18, closed: MON, price: 30, minutes: 90, travelMin: 10, star: 3, desc: 'A vida do Rei num casarão restaurado no Valongo.', fact: 'Tem a chuteira de um dos milhares de gols do Rei.', souvenir: 'Pôster do Rei Pelé' },
    { id: 'vila-belmiro', name: 'Memorial das Conquistas (Vila Belmiro)', kind: 'futebol', emoji: '🏆', open: 9, close: 18, price: 25, minutes: 75, travelMin: 10, star: 2, desc: 'Taças, camisas históricas e a beira do gramado da Vila.', fact: 'A Vila é pequena, mas cada degrau tem uma história.', souvenir: 'Flâmula da Vila Belmiro' },
    { id: 'orla-santos', name: 'Jardim da orla e praia', kind: 'praia', emoji: '🏖️', open: 6, close: 22, price: 0, minutes: 120, travelMin: 10, star: 2, desc: 'O maior jardim de praia do mundo, com os prédios tortos.', fact: 'Você confere se o prédio torto está mesmo torto. Está.' },
    { id: 'museu-cafe', name: 'Museu do Café', kind: 'museu', emoji: '☕', open: 9, close: 18, closed: MON, price: 15, minutes: 75, travelMin: 10, star: 2, desc: 'A antiga Bolsa do Café, com cafeteria no térreo.', fact: 'O café da cafeteria do museu é dos melhores da cidade.', souvenir: 'Pacote de café especial' },
    { id: 'peixe', name: 'Peixe e frutos do mar no Gonzaga', kind: 'comida', emoji: '🐟', open: 11.5, close: 23, price: 90, minutes: 90, travelMin: 10, star: 2, desc: 'Porção caprichada de peixe frito com vista para o mar.', fact: 'A porção é "para dois", mas serve quatro.' },
  ]),
  ...C('curitiba', [
    { id: 'jardim-botanico', name: 'Jardim Botânico', kind: 'parque', emoji: '🌺', open: 6, close: 20, price: 0, minutes: 90, travelMin: 15, star: 3, desc: 'A estufa de vidro mais fotografada do Paraná.', fact: 'A estufa brilha no sol mesmo com o frio curitibano.', souvenir: 'Miniatura da estufa do Jardim Botânico' },
    { id: 'opera-arame', name: 'Ópera de Arame', kind: 'cultura', emoji: '🎭', open: 9, close: 18, closed: MON, price: 25, minutes: 60, travelMin: 20, star: 2, desc: 'Teatro de tubos e vidro no meio de uma pedreira.', fact: 'O lago em volta reflete o teatro inteirinho.' },
    { id: 'mon', name: 'Museu Oscar Niemeyer (Olho)', kind: 'museu', emoji: '👁️', open: 10, close: 18, closed: MON, price: 30, minutes: 120, travelMin: 15, star: 2, desc: 'O museu em forma de olho.', fact: 'Dentro do Olho, a exposição muda de cor com a luz.', souvenir: 'Pôster do Museu do Olho' },
    { id: 'largo-ordem', name: 'Largo da Ordem', kind: 'centro', emoji: '🏘️', open: 9, close: 22, price: 0, minutes: 75, travelMin: 5, star: 2, desc: 'Centro histórico; aos domingos tem feirinha de artesanato.', fact: 'Músicos de rua tocam em frente às casas antigas.' },
    { id: 'santa-felicidade', name: 'Jantar em Santa Felicidade', kind: 'comida', emoji: '🍝', open: 11.5, close: 23, price: 95, minutes: 120, travelMin: 25, star: 3, desc: 'Rodízio italiano: frango, polenta frita e massas.', fact: 'A polenta frita chega antes de você sentar.' },
  ]),
  ...C('chapeco', [
    { id: 'desbravador', name: 'Monumento O Desbravador', kind: 'centro', emoji: '🗿', open: 6, close: 23, price: 0, minutes: 45, travelMin: 5, star: 2, desc: 'A grande estátua de madeira no centro da cidade.', fact: 'A estátua de madeira é maior do que parece nas fotos.', souvenir: 'Miniatura do Desbravador' },
    { id: 'catedral-chapeco', name: 'Catedral Santo Antônio', kind: 'religioso', emoji: '⛪', open: 7, close: 19, price: 0, minutes: 45, travelMin: 5, star: 1, desc: 'Com o grande mural da conquista do Oeste.', fact: 'O mural conta a história da colonização da região.' },
    { id: 'arena-conda', name: 'Arena Condá', kind: 'futebol', emoji: '💚', open: 9, close: 17, closed: [0], price: 0, minutes: 60, travelMin: 10, star: 3, desc: 'Casa da Chapecoense, com homenagens às vítimas de 2016.', fact: 'O memorial emociona torcedores de todos os times.', souvenir: 'Cachecol de homenagem da Arena Condá' },
    { id: 'churrasco-chapeco', name: 'Churrasco do Oeste', kind: 'comida', emoji: '🥩', open: 11.5, close: 22, price: 80, minutes: 90, travelMin: 10, star: 2, desc: 'Carne de primeira no interior catarinense.', fact: 'O assador explica cada corte com orgulho.' },
  ]),
  ...C('belem', [
    { id: 'ver-o-peso', name: 'Mercado Ver-o-Peso', kind: 'mercado', emoji: '🐟', open: 5, close: 14, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'O maior mercado a céu aberto da América Latina.', fact: 'As erveiras oferecem banho de cheiro para dar sorte ao time.', souvenir: 'Vidrinho de banho de cheiro' },
    { id: 'docas', name: 'Estação das Docas', kind: 'passeio', emoji: '⚓', open: 10, close: 24, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'Antigos galpões do porto à beira da Baía do Guajará.', fact: 'O sorvete de cupuaçu da Estação é obrigatório.', souvenir: 'Cerâmica marajoara' },
    { id: 'mangal', name: 'Mangal das Garças', kind: 'parque', emoji: '🦩', open: 9, close: 18, closed: MON, price: 15, minutes: 90, travelMin: 10, star: 2, desc: 'Garças, borboletas e um farol-mirante.', fact: 'Do farol do Mangal dá para ver o rio Guamá.' },
    { id: 'theatro-paz', name: 'Theatro da Paz', kind: 'cultura', emoji: '🎭', open: 9, close: 17, closed: MON, price: 6, minutes: 60, travelMin: 5, star: 2, desc: 'O teatro do ciclo da borracha, todo em ouro e cristal.', fact: 'O guia conta que o piso veio da Europa de navio.' },
    { id: 'acai', name: 'Açaí de verdade com peixe', kind: 'comida', emoji: '🍇', open: 10, close: 21, price: 40, minutes: 60, travelMin: 10, star: 3, desc: 'Açaí grosso, sem açúcar, com peixe frito e farinha.', fact: 'Você descobre que açaí de verdade não é sobremesa.' },
  ]),
  ...C('brasilia', [
    { id: 'esplanada', name: 'Esplanada e Congresso Nacional', kind: 'centro', emoji: '🏛️', open: 9, close: 17, price: 0, minutes: 120, travelMin: 10, star: 3, desc: 'As cúpulas do Congresso e a Praça dos Três Poderes.', fact: 'A Esplanada é ainda maior a pé do que parece no mapa.', souvenir: 'Miniatura do Congresso Nacional' },
    { id: 'catedral-bsb', name: 'Catedral de Brasília', kind: 'religioso', emoji: '⛪', open: 8, close: 18, price: 0, minutes: 45, travelMin: 10, star: 3, desc: 'Os vitrais azuis da obra de Niemeyer.', fact: 'Os anjos pendurados parecem flutuar dentro da catedral.' },
    { id: 'ponte-jk', name: 'Ponte JK', kind: 'mirante', emoji: '🌉', open: 6, close: 22, price: 0, minutes: 60, travelMin: 20, star: 2, desc: 'Os arcos sobre o Lago Paranoá, lindos no pôr do sol.', fact: 'O céu de Brasília no fim da tarde fica laranja e enorme.' },
    { id: 'torre-tv', name: 'Torre de TV e feirinha', kind: 'mirante', emoji: '📡', open: 9, close: 18, closed: MON, price: 0, minutes: 75, travelMin: 10, star: 2, desc: 'Mirante do Eixo Monumental e feira de artesanato.', fact: 'Lá de cima, o avião desenhado pelo Plano Piloto aparece.', souvenir: 'Artesanato de capim dourado' },
    { id: 'pastel-rodoviaria', name: 'Pastel e caldo de cana da Rodoviária', kind: 'comida', emoji: '🥟', open: 7, close: 20, price: 20, minutes: 40, travelMin: 10, star: 2, desc: 'Clássico brasiliense, rápido e barato.', fact: 'O pastel é do tamanho do prato.' },
  ]),
  ...C('recife', [
    { id: 'recife-antigo', name: 'Recife Antigo e Marco Zero', kind: 'centro', emoji: '⚓', open: 8, close: 22, price: 0, minutes: 120, travelMin: 10, star: 3, desc: 'Rua do Bom Jesus, Paço do Frevo e o Parque das Esculturas.', fact: 'Um passista de frevo se apresenta no Marco Zero.', souvenir: 'Sombrinha de frevo' },
    { id: 'brennand', name: 'Instituto Ricardo Brennand', kind: 'museu', emoji: '🏰', open: 13, close: 17, closed: MON, price: 50, minutes: 120, travelMin: 30, star: 3, desc: 'Um castelo com armaduras, espadas e pinturas holandesas.', fact: 'A sala das armaduras parece cenário de filme.' },
    { id: 'olinda', name: 'Alto da Sé (Olinda)', kind: 'mirante', emoji: '⛪', open: 8, close: 20, price: 0, minutes: 150, travelMin: 30, star: 3, desc: 'Ladeiras coloridas, bonecos gigantes e vista para o mar.', fact: 'Tapioca na mão e o Recife inteiro ao fundo.', souvenir: 'Boneco gigante de Olinda (miniatura)' },
    { id: 'boa-viagem', name: 'Praia de Boa Viagem', kind: 'praia', emoji: '🏖️', open: 6, close: 22, price: 0, minutes: 120, travelMin: 20, star: 2, desc: 'Piscinas naturais na maré baixa. Atenção às placas!', fact: 'Na maré baixa aparecem as piscinas naturais.' },
    { id: 'bolo-rolo', name: 'Bolo de rolo e tapioca', kind: 'comida', emoji: '🍰', open: 8, close: 20, price: 30, minutes: 45, travelMin: 10, star: 2, desc: 'Fatias finíssimas de goiabada e massa.', fact: 'Você leva um bolo de rolo inteiro para a família.', souvenir: 'Bolo de rolo para viagem' },
  ]),
  ...C('fortaleza', [
    { id: 'beira-mar', name: 'Beira-Mar e feirinha', kind: 'praia', emoji: '🌊', open: 16, close: 23, price: 0, minutes: 120, travelMin: 10, star: 3, desc: 'Calçadão, jangadas e a feira de artesanato à noite.', fact: 'As jangadas voltam do mar no fim da tarde.', souvenir: 'Garrafinha de areia colorida' },
    { id: 'praia-futuro', name: 'Barraca na Praia do Futuro', kind: 'praia', emoji: '🏖️', open: 8, close: 17, price: 40, minutes: 180, travelMin: 20, star: 3, desc: 'Barracas enormes com piscina e caranguejo.', fact: 'O vento do Ceará refresca até no sol do meio-dia.' },
    { id: 'dragao-mar', name: 'Centro Dragão do Mar', kind: 'cultura', emoji: '🐉', open: 9, close: 22, closed: MON, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'Museus, cinema e planetário no centro cultural.', fact: 'À noite, a passarela do Dragão do Mar enche de gente.' },
    { id: 'mercado-central-for', name: 'Mercado Central', kind: 'mercado', emoji: '🧺', open: 8, close: 18, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'Rendas, castanha, cachaça e redes.', fact: 'O vendedor jura que a castanha é a melhor do mundo.', souvenir: 'Rede cearense' },
    { id: 'caranguejo', name: 'Quinta do caranguejo', kind: 'comida', emoji: '🦀', open: 11, close: 23, price: 70, minutes: 90, travelMin: 20, star: 2, desc: 'Martelinho na mão e muito caranguejo.', fact: 'O martelinho espirra caranguejo na camisa do time.' },
  ]),
  ...C('goiania', [
    { id: 'vaca-brava', name: 'Parque Vaca Brava', kind: 'parque', emoji: '🌳', open: 6, close: 22, price: 0, minutes: 75, travelMin: 10, star: 2, desc: 'Lago, pista de caminhada e cafés em volta.', fact: 'Capivaras tomam sol na beira do lago.' },
    { id: 'praca-civica', name: 'Praça Cívica e Centro Art Déco', kind: 'centro', emoji: '🏛️', open: 8, close: 20, price: 0, minutes: 60, travelMin: 5, star: 1, desc: 'O marco zero da capital planejada.', fact: 'Os prédios art déco contam a história de Goiânia.', souvenir: 'Cartão-postal da Praça Cívica' },
    { id: 'feira-hippie', name: 'Feira Hippie', kind: 'mercado', emoji: '🛍️', open: 6, close: 14, only: [0], price: 0, minutes: 120, travelMin: 10, star: 2, desc: 'Uma das maiores feiras ao ar livre do país (domingo).', fact: 'São milhares de barracas: dá para se perder.', souvenir: 'Chapéu de couro da Feira Hippie' },
    { id: 'pamonha', name: 'Pamonha e empadão goiano', kind: 'comida', emoji: '🌽', open: 14, close: 22, price: 30, minutes: 50, travelMin: 10, star: 3, desc: 'Pamonha de sal, doce ou à moda, e o empadão.', fact: 'Na pamonharia, a pamonha "à moda" tem até linguiça.' },
  ]),
  ...C('florianopolis', [
    { id: 'hercilio-luz', name: 'Ponte Hercílio Luz', kind: 'mirante', emoji: '🌉', open: 6, close: 23, price: 0, minutes: 60, travelMin: 10, star: 3, desc: 'O cartão-postal da Ilha, iluminado à noite.', fact: 'À noite, a ponte muda de cor.', souvenir: 'Miniatura da Ponte Hercílio Luz' },
    { id: 'lagoa', name: 'Lagoa da Conceição', kind: 'passeio', emoji: '🛶', open: 8, close: 22, price: 0, minutes: 150, travelMin: 25, star: 3, desc: 'Lagoa, dunas e barzinhos no centrinho.', fact: 'Tem gente descendo as dunas de sandboard.' },
    { id: 'joaquina', name: 'Praia da Joaquina', kind: 'praia', emoji: '🏄', open: 7, close: 19, price: 0, minutes: 150, travelMin: 30, star: 2, desc: 'Ondas para surfe e as dunas ao lado.', fact: 'O mar da Joaca é gelado mesmo no verão.' },
    { id: 'mercado-floripa', name: 'Mercado Público', kind: 'mercado', emoji: '🏛️', open: 9, close: 20, closed: [0], price: 0, minutes: 75, travelMin: 5, star: 2, desc: 'Bancas e bares no centro, com chope e pastel de camarão.', fact: 'O vão central do mercado é ponto de encontro da cidade.' },
    { id: 'ostras', name: 'Ostras em Santo Antônio de Lisboa', kind: 'comida', emoji: '🦪', open: 11.5, close: 22, price: 110, minutes: 120, travelMin: 25, star: 3, desc: 'Ostras frescas com vista para o pôr do sol.', fact: 'As ostras saem da fazenda marinha logo ali na frente.' },
  ]),
  ...C('campinas', [
    { id: 'taquaral', name: 'Parque Taquaral', kind: 'parque', emoji: '🚣', open: 6, close: 20, price: 0, minutes: 90, travelMin: 15, star: 2, desc: 'Lagoa, pedalinho e a réplica de uma caravela.', fact: 'O pedalinho em forma de cisne é obrigatório.', souvenir: 'Cartão-postal da Lagoa do Taquaral' },
    { id: 'torre-castelo', name: 'Torre do Castelo', kind: 'mirante', emoji: '🗼', open: 9, close: 17, price: 0, minutes: 45, travelMin: 10, star: 1, desc: 'Antiga caixa-d’água com mirante da cidade.', fact: 'Lá de cima dá para ver o Brinco de Ouro e o Moisés Lucarelli.' },
    { id: 'mercadao-campinas', name: 'Mercadão de Campinas', kind: 'comida', emoji: '🥪', open: 7, close: 18, price: 35, minutes: 60, travelMin: 5, star: 2, desc: 'Lanches, temperos e frutas no prédio histórico.', fact: 'O pastel de feira do Mercadão sai quentinho.' },
  ]),
  ...C('vitoria-es', [
    { id: 'convento-penha', name: 'Convento da Penha', kind: 'religioso', emoji: '⛰️', open: 6, close: 18, price: 0, minutes: 120, travelMin: 20, star: 3, desc: 'No alto do morro em Vila Velha, com vista das duas cidades.', fact: 'A subida é puxada, mas a vista paga o esforço.', souvenir: 'Medalhinha do Convento da Penha' },
    { id: 'camburi', name: 'Praia de Camburi', kind: 'praia', emoji: '🏖️', open: 6, close: 22, price: 0, minutes: 120, travelMin: 10, star: 2, desc: 'Longa orla com quiosques.', fact: 'Os navios esperam na baía para entrar no porto.' },
    { id: 'garoto', name: 'Fábrica de chocolates Garoto', kind: 'passeio', emoji: '🍫', open: 9, close: 17, closed: [0], price: 20, minutes: 90, travelMin: 20, star: 2, desc: 'Visita à fábrica em Vila Velha e loja de chocolates.', fact: 'O cheiro de chocolate pega a rua inteira.', souvenir: 'Caixa de bombons da fábrica' },
    { id: 'moqueca', name: 'Moqueca capixaba', kind: 'comida', emoji: '🍲', open: 11.5, close: 22, price: 95, minutes: 90, travelMin: 10, star: 3, desc: 'Na panela de barro de Goiabeiras, sem dendê.', fact: 'O garçom avisa: "moqueca capixaba, o resto é peixada".', souvenir: 'Panela de barro de Goiabeiras' },
  ]),
  ...C('manaus', [
    { id: 'teatro-amazonas', name: 'Teatro Amazonas', kind: 'cultura', emoji: '🎭', open: 9, close: 17, closed: MON, price: 20, minutes: 75, travelMin: 10, star: 3, desc: 'A cúpula colorida, símbolo do ciclo da borracha.', fact: 'A cúpula tem as cores da bandeira do Brasil.', souvenir: 'Miniatura do Teatro Amazonas' },
    { id: 'encontro-aguas', name: 'Encontro das Águas (barco)', kind: 'passeio', emoji: '🚤', open: 8, close: 15, price: 180, minutes: 300, travelMin: 20, star: 3, desc: 'Rio Negro e Solimões correndo lado a lado sem misturar.', fact: 'Botos aparecem perto do barco.', souvenir: 'Artesanato de sementes da Amazônia' },
    { id: 'mercado-adolpho', name: 'Mercado Adolpho Lisboa', kind: 'mercado', emoji: '🐠', open: 6, close: 17, price: 0, minutes: 60, travelMin: 10, star: 2, desc: 'Estrutura de ferro à beira do Rio Negro.', fact: 'Os peixes amazônicos são do tamanho de um braço.' },
    { id: 'tambaqui', name: 'Tambaqui assado e x-caboquinho', kind: 'comida', emoji: '🐟', open: 7, close: 22, price: 70, minutes: 75, travelMin: 10, star: 3, desc: 'Costela de tambaqui e o sanduíche com tucumã.', fact: 'O x-caboquinho tem tucumã, queijo coalho e banana.' },
  ]),
  ...C('natal', [
    { id: 'morro-careca', name: 'Ponta Negra e Morro do Careca', kind: 'praia', emoji: '🏖️', open: 6, close: 22, price: 0, minutes: 150, travelMin: 20, star: 3, desc: 'A duna mais famosa do Nordeste.', fact: 'O Morro do Careca brilha no sol da tarde.', souvenir: 'Garrafinha de areia de Natal' },
    { id: 'forte', name: 'Forte dos Reis Magos', kind: 'museu', emoji: '🏰', open: 8, close: 16, price: 10, minutes: 75, travelMin: 15, star: 2, desc: 'Forte em forma de estrela, com vista da Ponte Newton Navarro.', fact: 'Na maré baixa dá para chegar a pé pela areia.' },
    { id: 'genipabu', name: 'Passeio de buggy em Genipabu', kind: 'passeio', emoji: '🏜️', open: 8, close: 16, price: 160, minutes: 240, travelMin: 30, star: 3, desc: '"Com ou sem emoção?" pelas dunas.', fact: 'Você escolhe "com emoção" e se arrepende na primeira duna.', souvenir: 'Foto emoldurada nas dunas de Genipabu' },
    { id: 'carne-sol', name: 'Carne de sol com macaxeira', kind: 'comida', emoji: '🍖', open: 11, close: 22, price: 70, minutes: 75, travelMin: 15, star: 2, desc: 'Com manteiga de garrafa e feijão verde.', fact: 'A manteiga de garrafa faz toda a diferença.' },
  ]),
  ...C('cuiaba', [
    { id: 'mae-bonifacia', name: 'Parque Mãe Bonifácia', kind: 'parque', emoji: '🌳', open: 6, close: 20, price: 0, minutes: 75, travelMin: 10, star: 2, desc: 'Trilhas de cerrado dentro da cidade.', fact: 'Saguis aparecem nas árvores da trilha.' },
    { id: 'centro-geodesico', name: 'Marco do Centro Geodésico', kind: 'centro', emoji: '📍', open: 7, close: 20, price: 0, minutes: 40, travelMin: 5, star: 2, desc: 'O marco do centro da América do Sul.', fact: 'Você tira foto pisando no "centro do continente".', souvenir: 'Ímã do Centro Geodésico' },
    { id: 'chapada', name: 'Chapada dos Guimarães (bate-volta)', kind: 'passeio', emoji: '⛰️', open: 8, close: 17, price: 120, minutes: 300, travelMin: 60, star: 3, desc: 'Cachoeira Véu de Noiva e mirantes do cerrado.', fact: 'A Véu de Noiva despenca de mais de 80 metros.', souvenir: 'Cristal da Chapada' },
    { id: 'pacu', name: 'Ventrecha de pacu', kind: 'comida', emoji: '🐟', open: 11, close: 22, price: 75, minutes: 75, travelMin: 10, star: 2, desc: 'Peixe pantaneiro com farofa de banana.', fact: 'A ventrecha frita é crocante por fora e macia por dentro.' },
  ]),
  ...C('juiz-de-fora', [
    { id: 'mariano-procopio', name: 'Museu Mariano Procópio', kind: 'museu', emoji: '🏛️', open: 9, close: 17, closed: MON, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'Acervo imperial num parque de lagos.', fact: 'O parque do museu tem um lago com ponte de madeira.', souvenir: 'Cartão-postal do Mariano Procópio' },
    { id: 'morro-imperador', name: 'Morro do Imperador', kind: 'mirante', emoji: '🌄', open: 7, close: 21, price: 0, minutes: 60, travelMin: 15, star: 2, desc: 'O Cristo e a vista da cidade inteira.', fact: 'Lá de cima a cidade parece de brinquedo.' },
    { id: 'doce-mineiro', name: 'Queijo e doce de leite', kind: 'comida', emoji: '🍯', open: 8, close: 20, price: 30, minutes: 45, travelMin: 5, star: 1, desc: 'Lanche mineiro caprichado.', fact: 'Queijo com doce de leite: o famoso "Romeu e Julieta mineiro".' },
  ]),
  ...C('ribeirao-preto', [
    { id: 'theatro-pedro', name: 'Theatro Pedro II', kind: 'cultura', emoji: '🎭', open: 9, close: 17, closed: MON, price: 0, minutes: 60, travelMin: 5, star: 2, desc: 'Um dos maiores teatros do país, no Quarteirão Paulista.', fact: 'O teto do Theatro tem uma pintura enorme.', souvenir: 'Cartão-postal do Theatro Pedro II' },
    { id: 'bosque', name: 'Bosque Zoológico Fábio Barreto', kind: 'parque', emoji: '🦜', open: 9, close: 17, closed: MON, price: 0, minutes: 90, travelMin: 10, star: 1, desc: 'Mata e bichos no meio da cidade.', fact: 'Os macacos-prego fazem a festa na árvore.' },
    { id: 'pinguim', name: 'Chope na Choperia Pinguim', kind: 'bar', emoji: '🍺', open: 11, close: 25, price: 70, minutes: 120, travelMin: 5, star: 3, desc: 'O chope mais famoso do interior.', fact: 'O chope vem tão gelado que embaça a tulipa.', souvenir: 'Tulipa de chope da choperia' },
  ]),
  ...C('londrina', [
    { id: 'igapo', name: 'Lago Igapó', kind: 'parque', emoji: '🚣', open: 6, close: 22, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'O lago-cartão-postal, com pista de caminhada.', fact: 'O pôr do sol no Igapó junta muita gente.', souvenir: 'Cartão-postal do Lago Igapó' },
    { id: 'catedral-londrina', name: 'Catedral Metropolitana', kind: 'religioso', emoji: '⛪', open: 7, close: 19, price: 0, minutes: 40, travelMin: 5, star: 1, desc: 'Arquitetura moderna no calçadão.', fact: 'O vitral da Catedral colore o chão à tarde.' },
    { id: 'museu-londrina', name: 'Museu Histórico de Londrina', kind: 'museu', emoji: '🚂', open: 9, close: 17, closed: MON, price: 0, minutes: 60, travelMin: 5, star: 1, desc: 'Na antiga estação ferroviária.', fact: 'A estação conta a história do café no norte do Paraná.' },
  ]),
  ...C('uberlandia', [
    { id: 'sabia', name: 'Parque do Sabiá', kind: 'parque', emoji: '🌳', open: 6, close: 22, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'Grande parque com lagos, trilhas e zoológico.', fact: 'Os patos do Sabiá seguem quem tem pipoca.', souvenir: 'Cartão-postal do Parque do Sabiá' },
    { id: 'praca-tubal', name: 'Praça Tubal Vilela', kind: 'centro', emoji: '⛲', open: 7, close: 22, price: 0, minutes: 45, travelMin: 5, star: 1, desc: 'A praça central da cidade.', fact: 'O chafariz da praça ilumina à noite.' },
    { id: 'pao-queijo', name: 'Pão de queijo com café', kind: 'comida', emoji: '🧀', open: 7, close: 20, price: 20, minutes: 30, travelMin: 5, star: 1, desc: 'O clássico do Triângulo Mineiro.', fact: 'O pão de queijo sai do forno estalando.' },
  ]),
  ...C('itapetininga', [
    { id: 'largo-amores', name: 'Largo dos Amores', kind: 'centro', emoji: '💕', open: 6, close: 23, price: 0, minutes: 60, travelMin: 5, star: 2, desc: 'A praça mais famosa da cidade, no coração do centro.', fact: 'No Largo dos Amores sempre tem alguém conhecido sentado no banco.', souvenir: 'Cartão-postal do Largo dos Amores' },
    { id: 'catedral', name: 'Catedral de Nossa Senhora dos Prazeres', kind: 'religioso', emoji: '⛪', open: 7, close: 19, price: 0, minutes: 45, travelMin: 5, star: 2, desc: 'A catedral da padroeira, marco do centro histórico.', fact: 'O sino da catedral marca a hora para metade da cidade.', souvenir: 'Santinho de Nossa Senhora dos Prazeres' },
    { id: 'museu', name: 'Museu Histórico (Centro Cultural Brazílio Ayres de Aguirre)', kind: 'museu', emoji: '🏛️', open: 9, close: 17, closed: [0, 1], price: 0, minutes: 75, travelMin: 5, star: 1, desc: 'A história de Itapetininga, dos tropeiros aos dias de hoje.', fact: 'Uma foto antiga mostra o centro quando ainda era de terra batida.' },
    { id: 'chapadinha', name: 'Parque Ecológico Regina Freire (Lagoa da Chapadinha)', kind: 'parque', emoji: '🌳', open: 6, close: 19, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'Trilhas, piquenique e a volta na Lagoa da Chapadinha.', fact: 'De manhã cedo a lagoa fica cheia de gente caminhando.', souvenir: 'Foto na Lagoa da Chapadinha' },
    { id: 'pedra-branca', name: 'Parque da Pedra Branca', kind: 'parque', emoji: '🥾', open: 7, close: 18, price: 0, minutes: 120, travelMin: 20, star: 1, desc: 'Área verde com trilhas para fugir da rotina.', fact: 'Na trilha só se ouve passarinho e o vento.' },
    { id: 'rio', name: 'Pescaria no Rio Itapetininga', kind: 'passeio', emoji: '🎣', open: 6, close: 18, price: 40, minutes: 180, travelMin: 15, star: 1, desc: 'Ranchos de pesca a uns 7 km do centro.', fact: 'O peixe não belisca, mas a conversa no rancho rende.' },
    { id: 'pamonha', name: 'Pamonha e curau de milho', kind: 'comida', emoji: '🌽', open: 9, close: 20, price: 25, minutes: 40, travelMin: 5, star: 2, desc: 'A cidade da Festa do Milho leva pamonha a sério.', fact: 'A pamonha sai quentinha, doce ou salgada, você escolhe.' },
    { id: 'boteco', name: 'Boteco no centro', kind: 'bar', emoji: '🍻', open: 17, close: 25, price: 60, minutes: 150, travelMin: 5, star: 1, desc: 'Porção, cerveja gelada e o jogo na TV com a turma.', fact: 'Na mesa do lado já estão discutindo a escalação do seu time.' },
  ]),
  ...C('sorocaba', [
    { id: 'zoo', name: 'Zoológico Quinzinho de Barros', kind: 'parque', emoji: '🦁', open: 9, close: 17, closed: MON, price: 0, minutes: 150, travelMin: 15, star: 3, desc: 'Um dos zoológicos mais tradicionais do interior paulista.', fact: 'As crianças disputam lugar na frente do recinto dos felinos.', souvenir: 'Pelúcia do Zoo de Sorocaba' },
    { id: 'botanico', name: 'Jardim Botânico Irmãos Villas-Bôas', kind: 'parque', emoji: '🌿', open: 8, close: 17, closed: MON, price: 0, minutes: 90, travelMin: 15, star: 2, desc: 'Estufas, lago e trilhas no meio da cidade.', fact: 'O lago do Jardim Botânico rende a melhor foto do dia.' },
    { id: 'parque-aguas', name: 'Parque das Águas', kind: 'parque', emoji: '💧', open: 6, close: 22, price: 0, minutes: 75, travelMin: 10, star: 2, desc: 'Lagos, pista de caminhada e muita gente no fim de tarde.', fact: 'No fim de tarde a pista do parque vira um formigueiro de corredores.' },
    { id: 'mosteiro', name: 'Mosteiro de São Bento e centro histórico', kind: 'religioso', emoji: '⛪', open: 8, close: 18, price: 0, minutes: 60, travelMin: 5, star: 2, desc: 'O mosteiro do século XVII e a Catedral Metropolitana.', fact: 'O mosteiro é mais antigo que a maioria das cidades do estado.', souvenir: 'Medalha de São Bento' },
    { id: 'mercadao', name: 'Mercado Municipal de Sorocaba', kind: 'comida', emoji: '🥟', open: 7, close: 18, closed: [0], price: 35, minutes: 60, travelMin: 5, star: 2, desc: 'Pastel, caldo de cana e as bancas de sempre.', fact: 'O pastel do Mercadão vem com o recheio escapando.' },
  ]),
  ...C('tatui', [
    { id: 'conservatorio', name: 'Conservatório de Tatuí', kind: 'cultura', emoji: '🎻', open: 9, close: 21, closed: [0], price: 0, minutes: 90, travelMin: 5, star: 3, desc: 'A Capital da Música: concertos e recitais quase todo dia.', fact: 'Da calçada já dá para ouvir alguém estudando trompete.', souvenir: 'Programa de concerto do Conservatório' },
    { id: 'museu-paulo-setubal', name: 'Museu Histórico Paulo Setúbal', kind: 'museu', emoji: '🏛️', open: 9, close: 17, closed: MON, price: 0, minutes: 60, travelMin: 5, star: 1, desc: 'Casarão com a história da cidade e do escritor tatuiano.', fact: 'Os móveis antigos do casarão rangem a cada passo.' },
  ]),
  ...C('botucatu', [
    { id: 'cuesta', name: 'Mirante da Cuesta e Gigante Adormecido', kind: 'mirante', emoji: '⛰️', open: 6, close: 19, price: 0, minutes: 120, travelMin: 25, star: 3, desc: 'A serra que, de longe, parece um gigante deitado.', fact: 'Do mirante, o pôr do sol na Cuesta faz todo mundo parar.', souvenir: 'Foto do Gigante Adormecido' },
    { id: 'veu-noiva', name: 'Cachoeira Véu da Noiva', kind: 'passeio', emoji: '💦', open: 8, close: 17, price: 20, minutes: 150, travelMin: 30, star: 2, desc: 'Trilha curta até uma queda d’água no meio da mata.', fact: 'A água da cachoeira é gelada até no verão.' },
  ]),
  ...C('sao-luis', [
    { id: 'praia-grande', name: 'Centro Histórico da Praia Grande', kind: 'centro', emoji: '🏛️', open: 8, close: 19, price: 0, minutes: 120, travelMin: 10, star: 3, desc: 'Casarões cobertos de azulejos portugueses, patrimônio mundial.', fact: 'Cada fachada tem um azulejo de desenho diferente.', souvenir: 'Azulejo de São Luís' },
    { id: 'cuxa', name: 'Arroz de cuxá com peixe', kind: 'comida', emoji: '🍚', open: 11, close: 16, price: 55, minutes: 60, travelMin: 10, star: 2, desc: 'O prato típico maranhense, com vinagreira e camarão seco.', fact: 'O garçom jura que o cuxá da casa é o melhor da ilha.' },
    { id: 'reggae', name: 'Bar de reggae na Praia Grande', kind: 'bar', emoji: '🎶', open: 19, close: 26, price: 50, minutes: 150, travelMin: 10, star: 2, desc: 'A Jamaica brasileira dança agarradinho.', fact: 'O DJ solta uma pedra de reggae e a pista lota.' },
  ]),
  ...C('teresina', [
    { id: 'encontro-rios', name: 'Parque Encontro dos Rios', kind: 'parque', emoji: '🌊', open: 8, close: 18, price: 0, minutes: 90, travelMin: 20, star: 3, desc: 'Onde o Poti encontra o Parnaíba.', fact: 'Dá para ver a cor das águas dos dois rios se misturando.', souvenir: 'Cartão-postal do Encontro dos Rios' },
    { id: 'cajuina', name: 'Cajuína gelada com galinha caipira', kind: 'comida', emoji: '🥤', open: 11, close: 20, price: 45, minutes: 60, travelMin: 10, star: 2, desc: 'A bebida símbolo do Piauí.', fact: 'A cajuína desce gelada no calor de 40 graus.' },
  ]),
  ...C('joao-pessoa', [
    { id: 'seixas', name: 'Ponta do Seixas', kind: 'mirante', emoji: '🌅', open: 5, close: 18, price: 0, minutes: 75, travelMin: 20, star: 3, desc: 'O ponto mais oriental das Américas.', fact: 'Aqui o sol nasce antes do que em qualquer lugar do continente.', souvenir: 'Certificado do ponto mais oriental' },
    { id: 'tambau', name: 'Orla de Tambaú', kind: 'praia', emoji: '🏖️', open: 6, close: 22, price: 0, minutes: 120, travelMin: 10, star: 2, desc: 'Calçadão, coqueiros e mar calmo.', fact: 'Os coqueiros da orla dão sombra para o dia inteiro.' },
    { id: 'estacao', name: 'Estação Cabo Branco', kind: 'cultura', emoji: '🏛️', open: 9, close: 19, price: 0, minutes: 60, travelMin: 15, star: 2, desc: 'Prédio de Niemeyer no alto da falésia.', fact: 'Do terraço da Estação a vista do mar é de tirar o fôlego.' },
  ]),
  ...C('maceio', [
    { id: 'pajucara', name: 'Piscinas naturais da Pajuçara', kind: 'praia', emoji: '🛶', open: 7, close: 15, price: 60, minutes: 150, travelMin: 10, star: 3, desc: 'Jangada até as piscinas naturais de água verde.', fact: 'Os peixinhos nadam em volta do seu pé.', souvenir: 'Miniatura de jangada' },
    { id: 'sururu', name: 'Caldinho de sururu na orla', kind: 'comida', emoji: '🍲', open: 10, close: 22, price: 30, minutes: 45, travelMin: 10, star: 2, desc: 'O marisco da lagoa Mundaú, orgulho alagoano.', fact: 'O caldinho de sururu vem com pimenta da casa.' },
  ]),
  ...C('aracaju', [
    { id: 'atalaia', name: 'Orla de Atalaia', kind: 'praia', emoji: '🏖️', open: 6, close: 23, price: 0, minutes: 120, travelMin: 10, star: 3, desc: 'Uma das orlas mais bonitas do país, cheia de atrações.', fact: 'Os letreiros de Aracaju na orla rendem a foto da viagem.', souvenir: 'Cartão-postal da Orla de Atalaia' },
    { id: 'caranguejo', name: 'Passarela do Caranguejo', kind: 'comida', emoji: '🦀', open: 11, close: 24, price: 70, minutes: 90, travelMin: 10, star: 2, desc: 'Rua de bares com caranguejo na casquinha e no martelinho.', fact: 'Você aprende a quebrar caranguejo com o garçom.' },
    { id: 'mercado', name: 'Mercado Thales Ferraz', kind: 'mercado', emoji: '🧺', open: 7, close: 18, closed: [0], price: 0, minutes: 60, travelMin: 5, star: 2, desc: 'Artesanato, castanhas e forró pé de serra.', fact: 'Um trio de forró toca no meio do mercado.' },
  ]),
  ...C('campo-grande', [
    { id: 'nacoes', name: 'Parque das Nações Indígenas', kind: 'parque', emoji: '🌳', open: 6, close: 21, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'Um dos maiores parques urbanos do país, com capivaras.', fact: 'As capivaras do parque não ligam para os corredores.', souvenir: 'Cartão-postal do Parque das Nações' },
    { id: 'soba', name: 'Sobá na Feira Central', kind: 'comida', emoji: '🍜', open: 17, close: 24, closed: [1, 2], price: 35, minutes: 60, travelMin: 10, star: 2, desc: 'Prato japonês que virou patrimônio da cidade.', fact: 'O sobá vem num tigelão fumegante.' },
  ]),
  ...C('palmas', [
    { id: 'girassois', name: 'Praça dos Girassóis', kind: 'centro', emoji: '🌻', open: 6, close: 22, price: 0, minutes: 60, travelMin: 10, star: 2, desc: 'Uma das maiores praças do mundo, com o Palácio Araguaia.', fact: 'O Palácio Araguaia brilha no fim de tarde.', souvenir: 'Cartão-postal da Praça dos Girassóis' },
    { id: 'graciosa', name: 'Praia da Graciosa', kind: 'praia', emoji: '🏝️', open: 7, close: 22, price: 0, minutes: 120, travelMin: 15, star: 2, desc: 'Praia de rio no lago, com pôr do sol famoso.', fact: 'O sol se põe atrás da ponte e a praia aplaude.' },
  ]),
  ...C('porto-velho', [
    { id: 'madeira-mamore', name: 'Estrada de Ferro Madeira-Mamoré', kind: 'museu', emoji: '🚂', open: 8, close: 18, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'O complexo da ferrovia histórica à beira do Rio Madeira.', fact: 'A locomotiva antiga parece pronta para partir.', souvenir: 'Miniatura de locomotiva da Madeira-Mamoré' },
    { id: 'tambaqui', name: 'Costela de tambaqui', kind: 'comida', emoji: '🐟', open: 11, close: 22, price: 65, minutes: 60, travelMin: 10, star: 2, desc: 'O peixe amazônico assado na brasa.', fact: 'A costela de tambaqui é dividida pela mesa inteira.' },
  ]),
  ...C('rio-branco', [
    { id: 'gameleira', name: 'Calçadão da Gameleira', kind: 'centro', emoji: '🌳', open: 6, close: 23, price: 0, minutes: 60, travelMin: 5, star: 2, desc: 'A árvore centenária onde a cidade nasceu, à beira do Rio Acre.', fact: 'A gameleira é mais velha que a própria cidade.', souvenir: 'Cartão-postal da Gameleira' },
    { id: 'palacio', name: 'Palácio Rio Branco', kind: 'museu', emoji: '🏛️', open: 8, close: 18, closed: [1], price: 0, minutes: 60, travelMin: 5, star: 2, desc: 'Museu da história do Acre no antigo palácio do governo.', fact: 'No palácio você entende como o Acre virou Brasil.' },
  ]),
  ...C('boa-vista', [
    { id: 'orla', name: 'Orla Taumanan', kind: 'bar', emoji: '🌅', open: 16, close: 24, price: 40, minutes: 120, travelMin: 10, star: 2, desc: 'Bares e mirante à beira do Rio Branco.', fact: 'O pôr do sol na orla pinta o rio de laranja.', souvenir: 'Foto na Orla Taumanan' },
    { id: 'pioneiros', name: 'Praça das Águas e Monumento aos Pioneiros', kind: 'centro', emoji: '⛲', open: 6, close: 23, price: 0, minutes: 45, travelMin: 5, star: 2, desc: 'O centro planejado em forma de leque.', fact: 'Do monumento, as avenidas se abrem como um leque.' },
  ]),
  ...C('caxias-do-sul', [
    { id: 'monumento-imigrante', name: 'Monumento Nacional ao Imigrante', kind: 'centro', emoji: '🗿', open: 8, close: 18, price: 0, minutes: 45, travelMin: 10, star: 2, desc: 'Homenagem aos imigrantes italianos que fundaram a Serra Gaúcha.', fact: 'No monumento, o guia conta como chegaram as primeiras famílias italianas.', souvenir: 'Ímã do Monumento ao Imigrante' },
    { id: 'vinicola', name: 'Vinícola e galeteria na Serra', kind: 'comida', emoji: '🍷', open: 11, close: 22, price: 120, minutes: 120, travelMin: 25, star: 2, desc: 'Galeto, sopa de agnolini e vinho da serra.', fact: 'O garçom não para de trazer galeto até você pedir arrego.' },
  ]),
  ...C('criciuma', [
    { id: 'mina-visitacao', name: 'Mina de Visitação Octávio Fontana', kind: 'museu', emoji: '⛏️', open: 9, close: 17, closed: MON, price: 20, minutes: 75, travelMin: 10, star: 2, desc: 'Uma mina de carvão de verdade, aberta para visitação.', fact: 'Dentro da mina, o guia apaga a luz para mostrar como era o escuro do trabalho.', souvenir: 'Pedrinha de carvão da mina' },
  ]),
  ...C('novo-horizonte', [
    { id: 'praca-matriz', name: 'Praça da Matriz', kind: 'centro', emoji: '⛪', open: 6, close: 23, price: 0, minutes: 40, travelMin: 5, star: 1, desc: 'Centrinho tranquilo do interior paulista.', fact: 'Na praça, o papo é sempre sobre o Tigre do Vale.' },
  ]),
  ...C('ponta-grossa', [
    { id: 'vila-velha', name: 'Parque Estadual de Vila Velha', kind: 'parque', emoji: '🪨', open: 8, close: 17, closed: [2], price: 35, minutes: 180, travelMin: 25, star: 3, desc: 'Arenitos esculpidos pelo vento e as Furnas.', fact: 'Você tenta achar a famosa "Taça" entre os arenitos de Vila Velha.', souvenir: 'Cartão-postal da Taça de Vila Velha' },
  ]),
  ...C('sao-joao-del-rei', [
    { id: 'centro-historico', name: 'Centro histórico e Igreja de São Francisco', kind: 'religioso', emoji: '⛪', open: 8, close: 17, price: 10, minutes: 90, travelMin: 5, star: 3, desc: 'Barroco mineiro, sinos tocando e pontes de pedra.', fact: 'Em São João del-Rei dizem que os sinos "conversam" entre as igrejas.', souvenir: 'Miniatura de sino de São João del-Rei' },
    { id: 'maria-fumaca', name: 'Trem Maria Fumaça até Tiradentes', kind: 'passeio', emoji: '🚂', open: 10, close: 16, only: [5, 6, 0], price: 80, minutes: 150, travelMin: 10, star: 3, desc: 'O trem a vapor mais charmoso de Minas.', fact: 'A Maria Fumaça apita e solta fumaça na curva do rio.' },
  ]),
  ...C('feira-de-santana', [
    { id: 'mercado-arte', name: 'Mercado de Arte Popular', kind: 'mercado', emoji: '🧺', open: 8, close: 18, closed: [0], price: 0, minutes: 60, travelMin: 10, star: 2, desc: 'Artesanato do sertão e comida baiana.', fact: 'No Mercado de Arte, o artesão mostra um couro trabalhado à mão.', souvenir: 'Chaveiro de couro de Feira' },
  ]),

  // América do Sul (jogos da Libertadores e da Sul-Americana)
  ...C('buenos-aires', [
    { id: 'la-bombonera', name: 'La Bombonera e Museo de la Pasión Boquense', kind: 'futebol', emoji: '🏟️', open: 10, close: 18, price: 95, minutes: 120, travelMin: 30, star: 3, desc: 'O estádio-caldeirão do Boca, com museu e tour pelo campo.', fact: 'A Bombonera treme quando a torcida canta, e o museu mostra até a camisa do Maradona.', souvenir: 'Ímã da Bombonera' },
    { id: 'plaza-de-mayo', name: 'Plaza de Mayo e Casa Rosada', kind: 'centro', emoji: '🏛️', open: 0, close: 24, price: 0, minutes: 60, travelMin: 20, star: 3, desc: 'O coração político de Buenos Aires, com as Madres da Praça.', fact: 'Toda quinta tem a ronda das Madres de Plaza de Mayo.' },
    { id: 'el-ateneo', name: 'El Ateneo Grand Splendid', kind: 'cultura', emoji: '📚', open: 9, close: 22, price: 0, minutes: 60, travelMin: 20, star: 2, desc: 'Um teatro de 1919 virado livraria, uma das mais bonitas do mundo.', fact: 'O palco do antigo teatro virou café entre as estantes.', souvenir: 'Marcador de livro do Ateneo' },
    { id: 'parrilla', name: 'Parrilla clássica de San Telmo', kind: 'comida', emoji: '🥩', open: 12, close: 25, price: 95, minutes: 90, travelMin: 15, star: 2, desc: 'Bife de chorizo, provoleta e vinho Malbec.', fact: 'Aqui o assado vai à mesa na chapa e ninguém tem pressa.' },
  ]),
  ...C('montevideu', [
    { id: 'rambla', name: 'Rambla de Montevidéu', kind: 'passeio', emoji: '🌊', open: 0, close: 24, price: 0, minutes: 90, travelMin: 15, star: 3, desc: 'Mais de 20 km de orla com o povo tomando mate ao pôr do sol.', fact: 'Todo uruguaio anda com garrafa térmica e cuia debaixo do braço.' },
    { id: 'mercado-puerto', name: 'Mercado del Puerto', kind: 'mercado', emoji: '🍖', open: 10, close: 24, price: 110, minutes: 90, travelMin: 15, star: 3, desc: 'Parrillas lendárias no antigo mercado do porto.', fact: 'A fumaça das grelhas toma o mercado inteiro: o chivito é obrigatório.', souvenir: 'Ímã do Mercado del Puerto' },
    { id: 'estadio-centenario', name: 'Estadio Centenario e Museu do Futebol', kind: 'futebol', emoji: '⚽', open: 10, close: 17, price: 55, minutes: 90, travelMin: 25, star: 3, desc: 'Sede da primeira Copa do Mundo, em 1930, e museu do futebol uruguaio.', fact: 'Aqui o Uruguai ganhou a primeira Copa, em 1930.', souvenir: 'Cartão-postal do Centenário' },
  ]),
  ...C('santiago', [
    { id: 'cerro-san-cristobal', name: 'Cerro San Cristóbal', kind: 'mirante', emoji: '⛰️', open: 8, close: 20, price: 35, minutes: 120, travelMin: 30, star: 3, desc: 'Teleférico e vista da cidade com a Cordilheira dos Andes ao fundo.', fact: 'Num dia limpo os Andes cobertos de neve parecem uma parede.', souvenir: 'Ímã dos Andes' },
    { id: 'plaza-armas', name: 'Plaza de Armas e Catedral', kind: 'centro', emoji: '⛪', open: 8, close: 20, price: 0, minutes: 60, travelMin: 15, star: 2, desc: 'O centro histórico de Santiago.', fact: 'Artistas de rua e enxadristas lotam a praça no fim de semana.' },
    { id: 'barrio-lastarria', name: 'Barrio Lastarria', kind: 'cultura', emoji: '🎨', open: 10, close: 24, price: 40, minutes: 120, travelMin: 20, star: 2, desc: 'Cafés, livrarias e arte de rua.', fact: 'Peça um completo (cachorro-quente chileno) com palta.' },
  ]),
  ...C('assuncao', [
    { id: 'palacio-lopez', name: 'Palácio dos López e Costanera', kind: 'centro', emoji: '🏛️', open: 8, close: 18, price: 0, minutes: 60, travelMin: 15, star: 2, desc: 'O palácio presidencial e a orla do Rio Paraguai.', fact: 'A orla enche no fim da tarde com o tereré gelado.' },
    { id: 'conmebol', name: 'Sede e Museu da Conmebol (Luque)', kind: 'futebol', emoji: '🏆', open: 9, close: 16, price: 0, minutes: 90, travelMin: 35, star: 3, desc: 'A casa do futebol sul-americano, com as taças originais da Libertadores e da Sul-Americana.', fact: 'Tirar foto com a taça da Libertadores é o sonho de qualquer torcedor.', souvenir: 'Réplica da taça da Libertadores' },
    { id: 'chipa', name: 'Chipa guasú e sopa paraguaia', kind: 'comida', emoji: '🥘', open: 11, close: 22, price: 45, minutes: 60, travelMin: 15, star: 2, desc: 'Pratos de milho e queijo bem paraguaios.', fact: 'A sopa paraguaia é sólida e se come de garfo.' },
  ]),
  ...C('medellin', [
    { id: 'comuna-13', name: 'Comuna 13 e escadas rolantes', kind: 'cultura', emoji: '🎨', open: 9, close: 18, price: 60, minutes: 150, travelMin: 35, star: 3, desc: 'Bairro que virou símbolo de superação, cheio de grafite e dança.', fact: 'Cada mural na Comuna 13 conta uma história do bairro.', souvenir: 'Cartão-postal da Comuna 13' },
    { id: 'plaza-botero', name: 'Plaza Botero', kind: 'cultura', emoji: '🗿', open: 9, close: 18, price: 0, minutes: 60, travelMin: 20, star: 3, desc: 'As esculturas gordinhas de Fernando Botero ao ar livre.', fact: 'Tocar no bumbum da escultura dá sorte, dizem os guias.' },
    { id: 'bandeja-paisa', name: 'Bandeja paisa', kind: 'comida', emoji: '🍽️', open: 11, close: 22, price: 55, minutes: 60, travelMin: 15, star: 2, desc: 'Feijão, arroz, carne, ovo, banana e arepa num só prato.', fact: 'Ninguém consegue terminar uma bandeja paisa sozinho.' },
  ]),
  ...C('bogota', [
    { id: 'monserrate', name: 'Cerro de Monserrate', kind: 'mirante', emoji: '⛰️', open: 8, close: 22, price: 45, minutes: 150, travelMin: 35, star: 3, desc: 'Mirante a 3.150 m com santuário e vista de toda a cidade.', fact: 'O teleférico sobe até onde o ar já é bem fino.', souvenir: 'Ímã de Monserrate' },
    { id: 'museo-oro', name: 'Museu do Ouro', kind: 'museu', emoji: '🥇', open: 9, close: 18, price: 0, minutes: 120, travelMin: 20, star: 3, desc: 'A maior coleção de ouro pré-hispânico do mundo.', fact: 'Na sala das oferendas as luzes simulam um ritual dos Muiscas.', souvenir: 'Cartão do Museu do Ouro' },
    { id: 'candelaria', name: 'La Candelaria', kind: 'centro', emoji: '🏘️', open: 9, close: 20, price: 0, minutes: 120, travelMin: 20, star: 2, desc: 'Casinhas coloridas, igrejas e muito grafite.', fact: 'Beba um chocolate santafereño com queijo dentro.' },
  ]),
  ...C('lima', [
    { id: 'miraflores', name: 'Malecón de Miraflores', kind: 'mirante', emoji: '🌅', open: 0, close: 24, price: 0, minutes: 90, travelMin: 25, star: 3, desc: 'Falésias sobre o Pacífico com parques e parapente.', fact: 'No fim da tarde o céu fica cor de laranja sobre o Pacífico.', souvenir: 'Cartão-postal de Miraflores' },
    { id: 'ceviche', name: 'Cevichería tradicional', kind: 'comida', emoji: '🐟', open: 11, close: 17, price: 70, minutes: 75, travelMin: 20, star: 3, desc: 'O prato nacional do Peru, peixe cru marinado no limão.', fact: 'Cevicherias fecham cedo: o ceviche é prato de almoço.' },
    { id: 'centro-lima', name: 'Centro histórico e Plaza Mayor', kind: 'centro', emoji: '⛪', open: 9, close: 18, price: 0, minutes: 90, travelMin: 30, star: 2, desc: 'Patrimônio da humanidade com a catedral e o palácio do governo.', fact: 'Todo dia ao meio-dia tem troca de guarda na Plaza Mayor.' },
  ]),
  ...C('quito', [
    { id: 'mitad-del-mundo', name: 'Mitad del Mundo', kind: 'passeio', emoji: '🌍', open: 9, close: 18, price: 25, minutes: 150, travelMin: 60, star: 3, desc: 'O monumento sobre a linha do Equador, a 25 km do centro.', fact: 'Em Quito você tem um pé em cada hemisfério.', souvenir: 'Ímã da Mitad del Mundo' },
    { id: 'teleferico', name: 'TelefériQo e Pichincha', kind: 'mirante', emoji: '🚠', open: 9, close: 20, price: 45, minutes: 150, travelMin: 35, star: 3, desc: 'Teleférico até 4.000 m e vista dos vulcões.', fact: 'Quem sobe sem se aclimatar sente o coração disparar.' },
    { id: 'centro-quito', name: 'Centro histórico de Quito', kind: 'centro', emoji: '⛪', open: 9, close: 18, price: 0, minutes: 120, travelMin: 15, star: 2, desc: 'Primeiro patrimônio cultural da humanidade da Unesco.', fact: 'A Igreja da Companhia de Jesus tem tanto ouro que ofusca.' },
  ]),
  ...C('guayaquil', [
    { id: 'malecon-2000', name: 'Malecón 2000', kind: 'passeio', emoji: '🌊', open: 7, close: 23, price: 0, minutes: 90, travelMin: 15, star: 3, desc: 'Orla do Rio Guayas com jardins, museus e roda-gigante.', fact: 'No fim da tarde o Malecón lota de famílias passeando.' },
    { id: 'las-penas', name: 'Cerro Santa Ana e Las Peñas', kind: 'mirante', emoji: '🏘️', open: 9, close: 20, price: 0, minutes: 90, travelMin: 20, star: 3, desc: 'Escadaria de 444 degraus com casas coloridas e vista da cidade.', fact: 'Cada degrau tem o número da escada pintado.', souvenir: 'Cartão-postal de Las Peñas' },
  ]),
  ...C('santa-cruz-bol', [
    { id: 'plaza-24-septiembre', name: 'Plaza 24 de Septiembre e Catedral', kind: 'centro', emoji: '⛪', open: 0, close: 24, price: 0, minutes: 60, travelMin: 15, star: 3, desc: 'A praça central de Santa Cruz, com preguiças nas árvores e a catedral de tijolos.', fact: 'Às vezes dá para ver bichos-preguiça nas árvores da praça.' },
    { id: 'guembe', name: 'Biocentro Güembé', kind: 'parque', emoji: '🦋', open: 8, close: 18, price: 90, minutes: 180, travelMin: 30, star: 3, desc: 'Borboletário, piscinas e trilhas na mata, perto da cidade.', fact: 'O borboletário é um dos maiores da América do Sul.', souvenir: 'Ímã de borboleta do Güembé' },
    { id: 'tahuichi-tour', name: 'Estádio Ramón Tahuichi Aguilera', kind: 'futebol', emoji: '🏟️', open: 9, close: 17, price: 20, minutes: 60, travelMin: 15, star: 2, desc: 'O maior estádio de Santa Cruz, palco de clássicos de Blooming e Oriente Petrolero.', fact: 'O nome homenageia o goleiro e fundador da escola de futebol Tahuichi.' },
  ]),
  ...C('la-paz', [
    { id: 'teleferico-lapaz', name: 'Mi Teleférico de La Paz', kind: 'passeio', emoji: '🚠', open: 6, close: 22, price: 10, minutes: 90, travelMin: 15, star: 3, desc: 'O maior teleférico urbano do mundo, ligando La Paz a El Alto.', fact: 'As cabines passam por cima de telhados e quadras de futebol.', souvenir: 'Ímã do Teleférico de La Paz' },
    { id: 'valle-luna', name: 'Valle de la Luna', kind: 'parque', emoji: '🪨', open: 9, close: 17, price: 15, minutes: 120, travelMin: 40, star: 2, desc: 'Formações de rocha moldadas pela erosão na periferia da cidade.', fact: 'Parece outro planeta, a mais de 3.500 m.' },
    { id: 'mercado-brujas', name: 'Mercado de las Brujas', kind: 'mercado', emoji: '🧿', open: 9, close: 19, price: 0, minutes: 60, travelMin: 15, star: 2, desc: 'Ervas, amuletos e fetos de lhama para rituais andinos.', fact: 'Os feitiços do mercado prometem boa sorte ao time.' },
  ]),

  // Sedes dos torneios da FIFA (preços convertidos para reais, aproximados)
  ...C('doha', [
    { id: 'souq-waqif', name: 'Souq Waqif', kind: 'mercado', emoji: '🧺', open: 9, close: 24, price: 0, minutes: 120, travelMin: 15, star: 3, desc: 'O mercado tradicional de Doha: especiarias, falcões e cafés com narguilé.', fact: 'No Souq Waqif tem até hospital de falcões, a ave símbolo do Golfo.', souvenir: 'Lanterna árabe do Souq Waqif' },
    { id: 'museu-arte-islamica', name: 'Museu de Arte Islâmica', kind: 'museu', emoji: '🕌', open: 9, close: 19, closed: [2], price: 0, minutes: 120, travelMin: 15, star: 3, desc: 'Prédio de I. M. Pei à beira-mar, com 1.400 anos de arte islâmica.', fact: 'Do parque do museu se vê o skyline de Doha inteiro.' },
    { id: 'corniche', name: 'Corniche de Doha', kind: 'passeio', emoji: '🌊', open: 0, close: 24, price: 0, minutes: 90, travelMin: 10, star: 2, desc: 'Calçadão de 7 km na baía, com os arranha-céus de West Bay ao fundo.', fact: 'À noite, os dhows (barcos de madeira) acendem luzes coloridas na baía.' },
    { id: 'estadio-974', name: 'Estádio 974', kind: 'futebol', emoji: '🏟️', open: 16, close: 22, price: 60, minutes: 60, travelMin: 20, star: 2, desc: 'O estádio de contêineres da Copa de 2022, à beira do Golfo.', fact: 'O 974 foi montado com contêineres de navio, número igual ao DDI do Catar.', souvenir: 'Miniatura de contêiner do 974' },
  ]),
  ...C('nova-york', [
    { id: 'times-square', name: 'Times Square', kind: 'centro', emoji: '🗽', open: 0, close: 24, price: 0, minutes: 60, travelMin: 15, star: 3, desc: 'Os telões mais famosos do mundo, no meio da Broadway.', fact: 'Em Times Square é dia às 3 da manhã: os telões não apagam nunca.', souvenir: 'Chaveiro do táxi amarelo' },
    { id: 'central-park', name: 'Central Park', kind: 'parque', emoji: '🌳', open: 6, close: 25, price: 0, minutes: 150, travelMin: 15, star: 3, desc: '341 hectares de verde entre os prédios de Manhattan.', fact: 'No verão, tem futebol amador e piquenique em todo gramado do Central Park.' },
    { id: 'estatua-liberdade', name: 'Estátua da Liberdade', kind: 'passeio', emoji: '🗽', open: 9, close: 17, price: 135, minutes: 210, travelMin: 30, star: 3, desc: 'Barco a partir do Battery Park até a Liberty Island.', fact: 'Da balsa, Manhattan inteira aparece de uma vez.', souvenir: 'Miniatura da Estátua da Liberdade' },
    { id: 'pizza-ny', name: 'Fatia de pizza de Nova York', kind: 'comida', emoji: '🍕', open: 10, close: 26, price: 25, minutes: 30, travelMin: 10, star: 2, desc: 'A fatia gigante dobrada ao meio, comida de pé no balcão.', fact: 'Nova-iorquino dobra a fatia ao meio para comer andando.' },
  ]),
  ...C('miami', [
    { id: 'south-beach', name: 'South Beach e Ocean Drive', kind: 'praia', emoji: '🏖️', open: 0, close: 24, price: 0, minutes: 180, travelMin: 25, star: 3, desc: 'Areia branca, salva-vidas coloridos e os prédios art déco.', fact: 'As guaritas dos salva-vidas de South Beach são cada uma de uma cor.' },
    { id: 'little-havana', name: 'Little Havana (Calle Ocho)', kind: 'centro', emoji: '☕', open: 9, close: 24, price: 30, minutes: 90, travelMin: 15, star: 2, desc: 'Café cubano, charutos e dominó no Máximo Gómez Park.', fact: 'Os senhores cubanos jogam dominó o dia inteiro no parque da Calle Ocho.', souvenir: 'Xícara de café cubano' },
    { id: 'wynwood', name: 'Wynwood Walls', kind: 'cultura', emoji: '🎨', open: 10, close: 19, price: 65, minutes: 90, travelMin: 15, star: 2, desc: 'Galeria de grafite a céu aberto, com artistas do mundo todo.', fact: 'Tem brasileiro entre os grafiteiros dos muros de Wynwood.' },
  ]),
  ...C('los-angeles', [
    { id: 'hollywood-walk', name: 'Calçada da Fama de Hollywood', kind: 'centro', emoji: '⭐', open: 0, close: 24, price: 0, minutes: 90, travelMin: 25, star: 3, desc: 'Mais de 2.600 estrelas no chão da Hollywood Boulevard.', fact: 'Tem estrela para cinema, TV, música e até para personagens de desenho.' },
    { id: 'santa-monica', name: 'Santa Monica Pier e Venice Beach', kind: 'praia', emoji: '🎡', open: 8, close: 24, price: 0, minutes: 180, travelMin: 35, star: 3, desc: 'Roda-gigante no píer, praia e o calçadão cheio de artistas de rua.', fact: 'O final da Rota 66 é no píer de Santa Monica.' },
    { id: 'rose-bowl-tour', name: 'Rose Bowl (Pasadena)', kind: 'futebol', emoji: '🏟️', open: 10, close: 17, price: 90, minutes: 90, travelMin: 30, star: 3, desc: 'O estádio da final do futebol olímpico de 2028 e da Copa do Mundo de 1994.', fact: 'Foi no Rose Bowl que a final de 1994 terminou em pênaltis, com o Brasil tetracampeão.' },
  ]),
  ...C('orlando', [
    { id: 'parques-tematicos', name: 'Parques temáticos', kind: 'passeio', emoji: '🎢', open: 9, close: 22, price: 780, minutes: 480, travelMin: 30, star: 3, desc: 'O dia inteiro entre montanhas-russas e personagens.', fact: 'Na fila da montanha-russa, metade das conversas é em português.', souvenir: 'Orelhinha de parque' },
    { id: 'outlets', name: 'Outlets de Orlando', kind: 'mercado', emoji: '🛍️', open: 10, close: 21, price: 0, minutes: 180, travelMin: 20, star: 2, desc: 'A parada obrigatória do brasileiro para encher a mala.', fact: 'No outlet, brasileiro sai com mala nova só para levar as compras.' },
    { id: 'lake-eola', name: 'Lake Eola Park', kind: 'parque', emoji: '🦢', open: 6, close: 24, price: 0, minutes: 60, travelMin: 10, star: 1, desc: 'Lago no centro de Orlando com cisnes e a fonte iluminada.', fact: 'Os pedalinhos de cisne do Lake Eola são a atração do fim de tarde.' },
  ]),
  // cidades turísticas dos Imperdíveis (Brasil e mundo)
  ...DEST_SPOTS,
  ...EURO_SPOTS,
];

// (import no fim de propósito: o módulo de destinos usa só o tipo Spot daqui)
import { DEST_SPOTS } from './attractionsDest';
import { EURO_SPOTS } from './attractionsEuro';

export const spotById = (id: string) => SPOTS.find((x) => x.id === id);
export const spotsIn = (cityId: string) => SPOTS.filter((x) => x.cityId === cityId);
export const isFood = (sp: Spot) => sp.kind === 'comida' || sp.kind === 'bar';

export const KIND_META: Record<SpotKind, { label: string; grad: string }> = {
  mirante: { label: 'Mirante', grad: 'linear-gradient(135deg, #f08a5d, #6b2d5c)' },
  museu: { label: 'Museu', grad: 'linear-gradient(135deg, #6a4c93, #24133b)' },
  parque: { label: 'Parque', grad: 'linear-gradient(135deg, #2f8f5b, #0f2e22)' },
  praia: { label: 'Praia', grad: 'linear-gradient(135deg, #1fa2c7, #0d3550)' },
  centro: { label: 'Centro histórico', grad: 'linear-gradient(135deg, #b5793b, #3b2410)' },
  mercado: { label: 'Mercado', grad: 'linear-gradient(135deg, #d0a03a, #4a2c08)' },
  futebol: { label: 'Futebol', grad: 'linear-gradient(135deg, #2e9e4f, #10351b)' },
  religioso: { label: 'Igreja', grad: 'linear-gradient(135deg, #8a7fb8, #2b2440)' },
  cultura: { label: 'Cultura', grad: 'linear-gradient(135deg, #d15b8a, #3e1430)' },
  passeio: { label: 'Passeio', grad: 'linear-gradient(135deg, #2b8fbf, #172a4d)' },
  comida: { label: 'Comida típica', grad: 'linear-gradient(135deg, #e0703a, #4a1a0b)' },
  bar: { label: 'Bar', grad: 'linear-gradient(135deg, #d4a23a, #3b1f0b)' },
  natureza: { label: 'Natureza', grad: 'linear-gradient(135deg, #3aa66b, #0b3d3a)' },
  aventura: { label: 'Aventura', grad: 'linear-gradient(135deg, #e0553a, #3a1030)' },
  show: { label: 'Show e evento', grad: 'linear-gradient(135deg, #b84fd6, #2a1060)' },
  esporte: { label: 'Esporte', grad: 'linear-gradient(135deg, #3a7be0, #101d4a)' },
};
