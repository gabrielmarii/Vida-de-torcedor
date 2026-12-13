// Passeios das cidades europeias da Eurotrip (Porto, Amsterdã, Berlim, Munique,
// Milão, Florença, Veneza, Viena, Praga, Bruxelas e Manchester). Lugares reais;
// horários, preços, duração e deslocamento são SIMULADOS (valores aproximados).

import type { Spot } from './attractions';

type Raw = Omit<Spot, 'id' | 'cityId'> & { id: string };
const C = (cityId: string, list: Raw[]): Spot[] => list.map((x) => ({ ...x, id: `${cityId}:${x.id}`, cityId }));

export const EURO_SPOTS: Spot[] = [
  ...C('porto', [
    { id: 'ribeira', name: 'Ribeira e Ponte Dom Luís I', kind: 'centro', emoji: '🌉', open: 9, close: 23, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'A margem do Douro com casinhas coloridas e a ponte de ferro.', fact: 'Os barcos rabelo balançam na beira do rio com barris de vinho.' },
    { id: 'livraria-lello', name: 'Livraria Lello', kind: 'cultura', emoji: '📚', open: 10, close: 19, price: 45, minutes: 60, travelMin: 10, star: 2, desc: 'A escadaria vermelha que inspirou histórias de bruxos.', fact: 'A fila dá a volta no quarteirão: compre o ingresso antes.' },
    { id: 'cais-vinho', name: 'Caves de vinho do Porto (Gaia)', kind: 'bar', emoji: '🍷', open: 10, close: 19, price: 70, minutes: 90, travelMin: 15, star: 3, desc: 'Degustação de vinho do Porto nas caves do outro lado do rio.', fact: 'O guia ensina a diferença entre tawny e ruby.' },
    { id: 'dragao', name: 'Estádio do Dragão (tour do FC Porto)', kind: 'futebol', emoji: '🐉', open: 10, close: 18, price: 95, minutes: 90, travelMin: 25, star: 2, desc: 'Museu, vestiário e o túnel do dragão azul e branco.', fact: 'No museu, as taças da Champions de 1987 e 2004 brilham em fila.' },
    { id: 'francesinha', name: 'Francesinha no Porto', kind: 'comida', emoji: '🥪', open: 12, close: 24, price: 70, minutes: 75, travelMin: 10, star: 2, desc: 'O sanduíche coberto de queijo e molho de cerveja.', fact: 'A primeira garfada vem com um "uau" de quase todo mundo.' },
  ]),
  ...C('amsterda', [
    { id: 'canais', name: 'Passeio de barco pelos canais', kind: 'passeio', emoji: '🚤', open: 9, close: 22, price: 95, minutes: 75, travelMin: 10, star: 3, desc: 'Pontes, casas estreitas e bicicletas por todo lado.', fact: 'A cada ponte, uma bicicleta passa buzinando.' },
    { id: 'van-gogh', name: 'Museu Van Gogh', kind: 'museu', emoji: '🖼️', open: 9, close: 18, price: 120, minutes: 120, travelMin: 15, star: 3, desc: 'Os girassóis e as cartas do pintor holandês.', fact: 'A sala dos autorretratos é a mais fotografada.' },
    { id: 'anne-frank', name: 'Casa de Anne Frank', kind: 'museu', emoji: '📖', open: 9, close: 22, price: 85, minutes: 90, travelMin: 15, star: 2, desc: 'O anexo secreto onde ela escreveu o diário.', fact: 'Reserve com semanas de antecedência: esgota rápido.' },
    { id: 'johan-cruyff', name: 'Johan Cruijff ArenA (tour do Ajax)', kind: 'futebol', emoji: '⚪', open: 10, close: 18, price: 110, minutes: 90, travelMin: 30, star: 3, desc: 'Vestiário, túnel e a história da escola de Cruyff.', fact: 'No túnel, o guia imita o grito de "Ajax!" que faz o corredor vibrar.' },
    { id: 'stroopwafel', name: 'Stroopwafel e queijo no mercado', kind: 'comida', emoji: '🧇', open: 9, close: 18, price: 45, minutes: 60, travelMin: 10, star: 1, desc: 'Waffle quente de caramelo e queijo gouda curado.', fact: 'O vendedor corta e deixa provar antes de pesar.' },
  ]),
  ...C('berlim', [
    { id: 'brandenburgo', name: 'Portão de Brandemburgo e Reichstag', kind: 'centro', emoji: '🏛️', open: 8, close: 22, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'O símbolo da cidade e a cúpula de vidro do parlamento.', fact: 'A cúpula do Reichstag tem fila, mas a vista paga.' },
    { id: 'muro', name: 'Memorial do Muro e East Side Gallery', kind: 'cultura', emoji: '🧱', open: 9, close: 20, price: 0, minutes: 120, travelMin: 15, star: 3, desc: 'Um trecho do Muro coberto de grafites.', fact: 'O beijo famoso na parede é o selfie número um.' },
    { id: 'olimpiastadion', name: 'Olympiastadion (Hertha)', kind: 'futebol', emoji: '🏟️', open: 10, close: 18, price: 75, minutes: 90, travelMin: 30, star: 3, desc: 'O estádio da final da Copa de 2006 e dos Jogos de 1936.', fact: 'Na pista azul, o guia aponta onde Zidane levou o cartão vermelho.' },
    { id: 'currywurst', name: 'Currywurst e cerveja', kind: 'comida', emoji: '🌭', open: 11, close: 26, price: 50, minutes: 60, travelMin: 10, star: 2, desc: 'A salsicha com molho de curry, clássico das barraquinhas.', fact: 'Come-se em pé, com garfinho de madeira.' },
  ]),
  ...C('munique', [
    { id: 'marienplatz', name: 'Marienplatz e Glockenspiel', kind: 'centro', emoji: '🕰️', open: 9, close: 22, price: 0, minutes: 75, travelMin: 10, star: 3, desc: 'A praça do relógio com bonecos dançantes às 11h.', fact: 'Às 11h em ponto, o carrilhão toca e a praça inteira olha para cima.' },
    { id: 'allianz-arena', name: 'Allianz Arena (tour do Bayern)', kind: 'futebol', emoji: '🔴', open: 10, close: 18, price: 110, minutes: 90, travelMin: 35, star: 3, desc: 'Vestiário, túnel e a Hall da Fama do Bayern.', fact: 'A fachada muda de cor conforme o time que joga.' },
    { id: 'hofbrau', name: 'Hofbräuhaus e cerveja', kind: 'bar', emoji: '🍺', open: 10, close: 24, price: 95, minutes: 120, travelMin: 10, star: 3, desc: 'A cervejaria mais famosa do mundo, com banda e canecas de 1 litro.', fact: 'O garçom serve o "Maß" com um braço só.' },
    { id: 'nymphenburg', name: 'Palácio de Nymphenburg', kind: 'cultura', emoji: '🏰', open: 9, close: 18, price: 60, minutes: 90, travelMin: 25, star: 2, desc: 'O palácio de verão dos reis da Baviera.', fact: 'Os cisnes passeiam nos canais do jardim.' },
  ]),
  ...C('milao', [
    { id: 'duomo-milao', name: 'Duomo di Milano e terraços', kind: 'religioso', emoji: '⛪', open: 9, close: 19, price: 75, minutes: 90, travelMin: 10, star: 3, desc: 'A catedral gótica de mármore, com subida ao telhado.', fact: 'No terraço você caminha ao lado das agulhas de mármore.' },
    { id: 'san-siro', name: 'San Siro (Inter e Milan)', kind: 'futebol', emoji: '⚫', open: 10, close: 18, price: 85, minutes: 90, travelMin: 30, star: 3, desc: 'O Giuseppe Meazza: vestiário, arquibancada e museu.', fact: 'O guia jura que o gramado do San Siro é o mais disputado da Itália.' },
    { id: 'ultima-ceia', name: 'A Última Ceia de Leonardo', kind: 'museu', emoji: '🖼️', open: 9, close: 18, price: 110, minutes: 45, travelMin: 15, star: 3, desc: 'O afresco de da Vinci, com visita de 15 minutos por grupo.', fact: 'Só entram 30 pessoas por vez: reserve com semanas.' },
    { id: 'galleria', name: 'Galleria Vittorio Emanuele II e aperitivo', kind: 'comida', emoji: '🍹', open: 10, close: 24, price: 95, minutes: 90, travelMin: 10, star: 2, desc: 'A galeria mais elegante da Europa, com aperol spritz na saída.', fact: 'Pisar no touro do mosaico dá sorte (ou é o que dizem).' },
  ]),
  ...C('florenca', [
    { id: 'duomo-florenca', name: 'Duomo e Cúpula de Brunelleschi', kind: 'religioso', emoji: '⛪', open: 9, close: 19, price: 95, minutes: 120, travelMin: 10, star: 3, desc: 'Subida de 463 degraus até a cúpula.', fact: 'No topo, os telhados laranja da cidade se espalham até o horizonte.' },
    { id: 'uffizi', name: 'Galeria Uffizi', kind: 'museu', emoji: '🖼️', open: 8, close: 18, price: 110, minutes: 150, travelMin: 10, star: 3, desc: 'O Nascimento de Vênus de Botticelli e obras-primas do Renascimento.', fact: 'Quem entra sem reserva espera mais de duas horas.' },
    { id: 'ponte-vecchio', name: 'Ponte Vecchio e Piazzale Michelangelo', kind: 'mirante', emoji: '🌉', open: 8, close: 24, price: 0, minutes: 90, travelMin: 15, star: 3, desc: 'A ponte com joalherias e o mirante com pôr do sol.', fact: 'O Piazzale tem a melhor vista de Florença ao entardecer.' },
    { id: 'bistecca', name: 'Bistecca alla fiorentina', kind: 'comida', emoji: '🥩', open: 12, close: 24, price: 150, minutes: 90, travelMin: 10, star: 2, desc: 'O bifão de T-bone, mal passado, do jeito toscano.', fact: 'O garçom avisa que não existe "bem passado" aqui.' },
  ]),
  ...C('veneza', [
    { id: 'gondola', name: 'Gôndola pelos canais', kind: 'passeio', emoji: '🛶', open: 9, close: 22, price: 350, minutes: 45, travelMin: 10, star: 3, desc: 'O passeio clássico de gôndola ao entardecer.', fact: 'O gondoleiro canta uma frase de "O Sole Mio".' },
    { id: 'sao-marcos', name: 'Praça e Basílica de São Marcos', kind: 'religioso', emoji: '⛪', open: 9, close: 19, price: 80, minutes: 90, travelMin: 10, star: 3, desc: 'A praça mais bonita da Europa, segundo Napoleão.', fact: 'Os pombos disputam migalhas com os turistas.' },
    { id: 'ponte-rialto', name: 'Ponte de Rialto e mercado', kind: 'mercado', emoji: '🌉', open: 8, close: 20, price: 0, minutes: 75, travelMin: 10, star: 2, desc: 'O mercado de peixe e frutas à beira do Grande Canal.', fact: 'Do alto da ponte vê-se o vaivém dos vaporettos.' },
    { id: 'murano', name: 'Ilha de Murano (vidro soprado)', kind: 'cultura', emoji: '🔮', open: 10, close: 18, price: 60, minutes: 120, travelMin: 25, star: 2, desc: 'Mestres sopram vidro colorido na hora.', fact: 'Num minuto, uma bolha vira um cavalinho de vidro.' },
  ]),
  ...C('viena', [
    { id: 'schonbrunn', name: 'Palácio de Schönbrunn', kind: 'cultura', emoji: '🏰', open: 9, close: 17, price: 110, minutes: 150, travelMin: 25, star: 3, desc: 'O palácio de verão dos Habsburgos e seus jardins.', fact: 'Os jardins têm um labirinto e um zoológico imperial.' },
    { id: 'opera-viena', name: 'Ópera de Viena', kind: 'cultura', emoji: '🎭', open: 10, close: 22, price: 80, minutes: 90, travelMin: 10, star: 3, desc: 'Visita guiada à Staatsoper ou balcão em pé.', fact: 'Os ingressos em pé custam o preço de um café.' },
    { id: 'sachertorte', name: 'Café e Sachertorte', kind: 'comida', emoji: '🍰', open: 8, close: 23, price: 70, minutes: 75, travelMin: 10, star: 2, desc: 'O bolo de chocolate tradicional em cafés históricos.', fact: 'O garçom serve o café com um copo de água.' },
    { id: 'ernst-happel', name: 'Ernst-Happel-Stadion', kind: 'futebol', emoji: '🏟️', open: 10, close: 17, price: 60, minutes: 75, travelMin: 35, star: 2, desc: 'O estádio nacional austríaco que recebeu finais europeias.', fact: 'As arquibancadas ainda têm cadeiras com o nome do herói Happel.' },
  ]),
  ...C('praga', [
    { id: 'ponte-carlos', name: 'Ponte Carlos e Cidade Velha', kind: 'centro', emoji: '🌉', open: 8, close: 24, price: 0, minutes: 90, travelMin: 10, star: 3, desc: 'A ponte de pedra com 30 estátuas sobre o Moldava.', fact: 'Tocar a estátua de São João Nepomuceno traz sorte.' },
    { id: 'castelo-praga', name: 'Castelo de Praga', kind: 'cultura', emoji: '🏰', open: 9, close: 17, price: 95, minutes: 150, travelMin: 20, star: 3, desc: 'O maior castelo antigo do mundo, com a catedral gótica.', fact: 'A troca da guarda ao meio-dia é um espetáculo à parte.' },
    { id: 'relogio-astronomico', name: 'Relógio Astronômico', kind: 'centro', emoji: '🕰️', open: 9, close: 23, price: 30, minutes: 45, travelMin: 10, star: 2, desc: 'Os apóstolos dançam a cada hora.', fact: 'A multidão olha para cima, contando as badaladas.' },
    { id: 'cerveja-praga', name: 'Cerveja tcheca numa taverna', kind: 'bar', emoji: '🍺', open: 11, close: 26, price: 45, minutes: 90, travelMin: 10, star: 2, desc: 'Pilsner fresca por preço de refrigerante.', fact: 'A cerveja chega antes de você terminar de pedir.' },
  ]),
  ...C('bruxelas', [
    { id: 'grand-place', name: 'Grand-Place', kind: 'centro', emoji: '🏛️', open: 9, close: 23, price: 0, minutes: 75, travelMin: 10, star: 3, desc: 'A praça de guildas douradas, patrimônio da humanidade.', fact: 'No verão, o tapete de flores cobre a praça.' },
    { id: 'atomium', name: 'Atomium', kind: 'mirante', emoji: '⚛️', open: 10, close: 18, price: 60, minutes: 90, travelMin: 25, star: 2, desc: 'A estrutura de esferas de aço que virou símbolo da cidade.', fact: 'Dentro de uma das esferas há um bar com vista.' },
    { id: 'waffle', name: 'Waffles e chocolate belga', kind: 'comida', emoji: '🧇', open: 9, close: 22, price: 55, minutes: 60, travelMin: 10, star: 3, desc: 'Waffles de Liège e pralinés artesanais.', fact: 'A vitrine de chocolates dá água na boca.' },
    { id: 'manneken-pis', name: 'Manneken Pis', kind: 'centro', emoji: '🗿', open: 8, close: 22, price: 0, minutes: 30, travelMin: 10, star: 1, desc: 'A estátua do menino que faz xixi, com roupinhas trocadas.', fact: 'O menino ganha fantasias de times de futebol em datas especiais.' },
  ]),
  ...C('manchester', [
    { id: 'old-trafford', name: 'Old Trafford (Manchester United)', kind: 'futebol', emoji: '🔴', open: 9, close: 17, price: 120, minutes: 120, travelMin: 30, star: 3, desc: 'O Teatro dos Sonhos: túnel, vestiário e museu.', fact: 'No túnel, o guia imita o rugido da torcida.' },
    { id: 'etihad', name: 'Etihad Stadium (Manchester City)', kind: 'futebol', emoji: '🔵', open: 10, close: 17, price: 110, minutes: 90, travelMin: 30, star: 3, desc: 'Tour pelo estádio do City e pelo centro de treinamento.', fact: 'As taças da Premier League e da Champions ficam lado a lado.' },
    { id: 'museu-futebol-man', name: 'Museu Nacional do Futebol', kind: 'museu', emoji: '⚽', open: 10, close: 17, price: 75, minutes: 90, travelMin: 15, star: 3, desc: 'A história do jogo, de 1863 às copas mundiais.', fact: 'A galeria das camisas famosas é um desfile de lendas.' },
    { id: 'pub-man', name: 'Pub na Northern Quarter', kind: 'bar', emoji: '🍺', open: 12, close: 24, price: 95, minutes: 120, travelMin: 10, star: 2, desc: 'Cerveja local e bate-papo sobre o clássico.', fact: 'O pub inteiro vira vermelho ou azul em dia de derby.' },
  ]),
];
