// "Estádio dos sonhos": a lista de estádios reais que todo torcedor quer
// conhecer. Os ESTÁDIOS (nome, cidade, capacidade, inauguração) são reais;
// preços, horários e tempo de visita vêm dos passeios do jogo (SIMULADOS).
// Cada estádio aponta para um passeio (tour) e, quando recebe jogos do
// campeonato, para o nome usado no histórico de jogos assistidos.

export type DreamScope = 'brasil' | 'mundo';

export interface DreamStadium {
  id: string;
  scope: DreamScope;
  cityId: string;
  name: string;
  emoji: string;
  /** passeio (Spot) que vale como visita ao estádio */
  spotId: string;
  /** nomes usados no histórico de jogos (assistir a um jogo lá também vale) */
  venues: string[];
  capacity: number;
  opened: number;
  /** quem manda os jogos */
  home: string;
  why: string;
  /** 1 = comum, 2 = sonho de muita gente, 3 = templo */
  tier: 1 | 2 | 3;
  /** coleções temáticas */
  sets: string[];
  /** noites sugeridas para a viagem */
  nights: number;
}

export interface DreamSet { id: string; name: string; emoji: string; desc: string }

export const DREAM_SETS: DreamSet[] = [
  { id: 'copa2014', name: 'Arenas da Copa de 2014', emoji: '🏆', desc: 'Os estádios que receberam o Mundial no Brasil.' },
  { id: 'templos', name: 'Templos do futebol', emoji: '⛪', desc: 'Casas históricas que todo torcedor precisa conhecer.' },
  { id: 'sul', name: 'Caldeirões da América', emoji: '🔥', desc: 'Os estádios mais quentes da América do Sul.' },
  { id: 'europa', name: 'Noites europeias', emoji: '🌍', desc: 'Estádios da Europa onde se decidem as Champions.' },
  { id: 'capitais', name: 'Casas dos gigantes paulistas', emoji: '🔱', desc: 'Corinthians, Palmeiras, São Paulo, Santos e o Pacaembu.' },
];

const D = (
  id: string, scope: DreamScope, cityId: string, name: string, emoji: string, spotId: string, venues: string[], capacity: number, opened: number, home: string,
  why: string, tier: 1 | 2 | 3, sets: string[], nights: number,
): DreamStadium => ({ id, scope, cityId, name, emoji, spotId, venues, capacity, opened, home, why, tier, sets, nights });

export const DREAM_STADIUMS: DreamStadium[] = [
  // ---------- Brasil ----------
  D('maracana', 'brasil', 'rio', 'Maracanã', '🏟️', 'rio:maracana-tour', ['Maracanã'], 78838, 1950, 'Flamengo e Fluminense', 'O templo do futebol brasileiro: Copa de 1950, Pelé, Zico e dois Mundiais.', 3, ['copa2014', 'templos'], 3),
  D('neo-quimica', 'brasil', 'sao-paulo', 'Neo Química Arena', '🖤', 'sao-paulo:neo-quimica-tour', ['Neo Química Arena'], 49205, 2014, 'Corinthians', 'A casa da Fiel em Itaquera: abriu a Copa de 2014 e tem o Museu do Corinthians.', 3, ['copa2014', 'capitais'], 1),
  D('morumbis', 'brasil', 'sao-paulo', 'Morumbi', '🔴', 'sao-paulo:morumbis-tour', ['MorumBIS'], 66795, 1960, 'São Paulo', 'O maior estádio particular do país, três vezes campeão do mundo.', 2, ['capitais'], 1),
  D('allianz', 'brasil', 'sao-paulo', 'Allianz Parque', '🟢', 'sao-paulo:allianz', ['Allianz Parque'], 43713, 2014, 'Palmeiras', 'A arena do Palmeiras, no terreno do antigo Palestra Itália.', 2, ['capitais'], 1),
  D('pacaembu', 'brasil', 'sao-paulo', 'Pacaembu', '⚽', 'sao-paulo:museu-futebol', ['Estádio do Pacaembu'], 40000, 1940, 'Museu do Futebol', 'O estádio-museu de 1940: arquibancada de concreto e a história inteira do futebol.', 2, ['capitais', 'templos'], 1),
  D('vila-belmiro', 'brasil', 'santos', 'Vila Belmiro', '⚪', 'santos:vila-belmiro', ['Vila Belmiro'], 16068, 1916, 'Santos', 'O alçapão do Peixe, onde Pelé e Neymar começaram.', 3, ['capitais', 'templos'], 1),
  D('mineirao', 'brasil', 'belo-horizonte', 'Mineirão', '💙', 'belo-horizonte:mineirao', ['Mineirão'], 61846, 1965, 'Cruzeiro', 'O Gigante da Pampulha, palco do 7 a 1 e de tantas finais.', 3, ['copa2014', 'templos'], 2),
  D('arena-mrv', 'brasil', 'belo-horizonte', 'Arena MRV', '🐔', 'belo-horizonte:atletico-arena', ['Arena MRV'], 46000, 2023, 'Atlético-MG', 'A casa nova do Galo, com museu e muito barulho.', 2, [], 2),
  D('beira-rio', 'brasil', 'porto-alegre', 'Beira-Rio', '🔴', 'porto-alegre:beira-rio-tour', ['Beira-Rio'], 50128, 1969, 'Internacional', 'O estádio colorado à beira do Guaíba, sede da Copa de 2014.', 2, ['copa2014'], 2),
  D('arena-gremio', 'brasil', 'porto-alegre', 'Arena do Grêmio', '🔵', 'porto-alegre:arena-gremio-tour', ['Arena do Grêmio'], 55662, 2012, 'Grêmio', 'A casa tricolor, com museu e a energia da Geral.', 2, [], 2),
  D('fonte-nova', 'brasil', 'salvador', 'Arena Fonte Nova', '🔷', 'salvador:arena-fonte-nova-tour', ['Arena Fonte Nova'], 47907, 2013, 'Bahia e Vitória', 'O estádio de Salvador, colado no Dique do Tororó.', 2, ['copa2014'], 3),
  D('barradao', 'brasil', 'salvador', 'Barradão', '🔴', 'salvador:barradao', ['Barradão'], 30618, 1986, 'Vitória', 'O estádio do Leão da Barra.', 1, [], 3),
  D('arena-baixada', 'brasil', 'curitiba', 'Ligga Arena (Arena da Baixada)', '🔴', 'curitiba:ligga-arena', ['Ligga Arena'], 42372, 1914, 'Athletico-PR', 'O estádio mais moderno do futebol brasileiro nos anos 2000, sede da Copa de 2014.', 2, ['copa2014'], 2),
  D('couto-pereira', 'brasil', 'curitiba', 'Couto Pereira', '💚', 'curitiba:couto-pereira', ['Couto Pereira'], 40502, 1932, 'Coritiba', 'A casa do Coxa Branca.', 1, [], 2),
  D('sao-januario', 'brasil', 'rio', 'São Januário', '⚫', 'rio:sao-januario', ['São Januário'], 21880, 1927, 'Vasco', 'O estádio histórico da Colina e da Cruz de Malta.', 2, ['templos'], 3),
  D('nilton-santos', 'brasil', 'rio', 'Nilton Santos', '⭐', 'rio:nilton-santos', ['Nilton Santos'], 44661, 2007, 'Botafogo', 'O Engenhão, da Olimpíada de 2016 e da estrela solitária.', 1, [], 3),
  D('castelao', 'brasil', 'fortaleza', 'Arena Castelão', '🦁', 'fortaleza:arena-castelao', ['Arena Castelão'], 57876, 1973, 'Fortaleza e Ceará', 'O Gigante do Nordeste, reformado para a Copa de 2014.', 2, ['copa2014'], 3),
  D('mane-garrincha', 'brasil', 'brasilia', 'Mané Garrincha', '🏟️', 'brasilia:mane-garrincha-tour', ['Arena BRB Mané Garrincha'], 72788, 1974, 'Seleção e Brasiliense', 'O estádio da capital, que já sediou finais e a abertura de eventos nacionais.', 2, ['copa2014'], 2),
  D('arena-amazonia', 'brasil', 'manaus', 'Arena da Amazônia', '🌴', 'manaus:arena-amazonia', ['Arena da Amazônia'], 44000, 2014, 'Clubes amazonenses', 'O estádio em forma de cesto indígena, no meio da floresta.', 2, ['copa2014'], 4),
  D('arena-pantanal', 'brasil', 'cuiaba', 'Arena Pantanal', '🐊', 'cuiaba:arena-pantanal', ['Arena Pantanal'], 44000, 2014, 'Cuiabá', 'A arena da Copa de 2014 na capital de Mato Grosso.', 1, ['copa2014'], 2),
  D('arena-dunas', 'brasil', 'natal', 'Arena das Dunas', '🏜️', 'natal:arena-dunas', ['Arena das Dunas'], 31375, 2014, 'ABC e América-RN', 'O estádio das dunas, ligado à Copa de 2014.', 1, ['copa2014'], 3),
  D('arena-pernambuco', 'brasil', 'recife', 'Arena Pernambuco', '🏟️', 'recife:arena-pe-copa', ['Arena Pernambuco'], 44300, 2013, 'Seleção e clubes locais', 'A arena da Copa de 2014 em São Lourenço da Mata.', 1, ['copa2014'], 3),
  D('ilha-retiro', 'brasil', 'recife', 'Ilha do Retiro', '🦁', 'recife:arena-pernambuco', ['Ilha do Retiro'], 32000, 1937, 'Sport', 'O estádio do Leão da Ilha, a atmosfera mais passional do Nordeste.', 2, ['templos'], 3),
  D('mangueirao', 'brasil', 'belem', 'Mangueirão', '🌳', 'belem:mangueirao-tour', ['Mangueirão'], 53635, 1978, 'Remo e Paysandu', 'O Olímpico do Pará, um dos maiores do Norte.', 2, [], 3),
  D('arena-conda', 'brasil', 'chapeco', 'Arena Condá', '💚', 'chapeco:arena-conda', ['Arena Condá'], 20089, 1976, 'Chapecoense', 'A casa da Chape, símbolo de superação.', 2, [], 2),
  D('maiao', 'brasil', 'mirassol', 'Maião', '🌻', 'mirassol:maiao', ['Maião'], 15000, 1992, 'Mirassol', 'O estádio pequeno e acolhedor do Leão de Mirassol.', 1, [], 1),

  // ---------- Mundo ----------
  D('bombonera', 'mundo', 'buenos-aires', 'La Bombonera', '💛', 'buenos-aires:la-bombonera', ['La Bombonera'], 54000, 1940, 'Boca Juniors', 'O estádio que treme: três arquibancadas em pé, uma de cada lado do campo.', 3, ['sul', 'templos'], 3),
  D('monumental-nunez', 'mundo', 'buenos-aires', 'Más Monumental', '🔴', 'buenos-aires:monumental-nunez', ['Estadio Más Monumental'], 85018, 1938, 'River Plate', 'Casa do River e da final da Copa de 1978.', 3, ['sul'], 3),
  D('centenario', 'mundo', 'montevideu', 'Estadio Centenario', '🇺🇾', 'montevideu:estadio-centenario', ['Estadio Centenario'], 60235, 1930, 'Seleção do Uruguai', 'A casa da primeira Copa do Mundo, em 1930.', 3, ['sul', 'templos'], 3),
  D('defensores', 'mundo', 'assuncao', 'Defensores del Chaco', '🇵🇾', 'assuncao:defensores-chaco', ['Estadio Defensores del Chaco'], 42354, 1917, 'Seleção do Paraguai', 'O estádio da Albirroja, de pé desde 1917.', 2, ['sul'], 2),
  D('nacional-santiago', 'mundo', 'santiago', 'Estadio Nacional', '🇨🇱', 'santiago:nacional-santiago', ['Estadio Nacional (Santiago)'], 48665, 1938, 'Seleção do Chile', 'Sede da final da Copa de 1962.', 2, ['sul'], 3),
  D('monumental-lima', 'mundo', 'lima', 'Monumental de Lima', '🟤', 'lima:monumental-lima', ['Estadio Monumental (Lima)'], 80093, 2000, 'Universitario', 'O maior estádio do Peru, casa da U.', 2, ['sul'], 3),
  D('tahuichi', 'mundo', 'santa-cruz-bol', 'Tahuichi Aguilera', '🇧🇴', 'santa-cruz-bol:tahuichi-tour', ['Estadio Ramón Tahuichi Aguilera'], 38500, 1977, 'Blooming e Oriente Petrolero', 'O estádio da Bolívia que recebe grandes noites de Libertadores.', 1, ['sul'], 2),
  D('el-campin', 'mundo', 'bogota', 'El Campín', '🇨🇴', 'bogota:el-campin', ['Estadio El Campín'], 36000, 1938, 'Millonarios e Santa Fe', 'O estádio de Bogotá, a 2.600 metros de altitude.', 2, ['sul'], 2),
  D('atanasio', 'mundo', 'medellin', 'Atanasio Girardot', '🟢', 'medellin:atanasio-girardot', ['Estadio Atanasio Girardot'], 45000, 1953, 'Atlético Nacional', 'O caldeirão de Medellín.', 1, ['sul'], 2),
  D('bernabeu', 'mundo', 'madri', 'Santiago Bernabéu', '⚪', 'madri:bernabeu', ['Santiago Bernabéu'], 83186, 1947, 'Real Madrid', 'O palácio das 15 Champions, com teto retrátil.', 3, ['europa', 'templos'], 3),
  D('camp-nou', 'mundo', 'barcelona-esp', 'Spotify Camp Nou', '🔵', 'barcelona-esp:camp-nou', ['Spotify Camp Nou'], 99354, 1957, 'Barcelona', 'O maior estádio da Europa, casa de Messi por vinte anos.', 3, ['europa', 'templos'], 3),
  D('wembley', 'mundo', 'londres', 'Wembley', '🏰', 'londres:wembley', ['Estádio de Wembley'], 90000, 2007, 'Seleção da Inglaterra', 'O estádio das finais, com o arco mais famoso do futebol.', 3, ['europa', 'templos'], 3),
  D('parc-princes', 'mundo', 'paris', 'Parc des Princes', '🗼', 'paris:parc-princes', ['Parc des Princes'], 47929, 1972, 'Paris Saint-Germain', 'A casa do PSG, no coração de Paris.', 2, ['europa'], 3),
  D('da-luz', 'mundo', 'lisboa', 'Estádio da Luz', '🦅', 'lisboa:da-luz', ['Estádio da Luz'], 64642, 2003, 'Benfica', 'O estádio da águia Vitória, em Lisboa.', 2, ['europa'], 3),
  D('olimpico-roma', 'mundo', 'roma', 'Stadio Olimpico', '🏛️', 'roma:olimpico', ['Stadio Olimpico'], 70634, 1953, 'Roma e Lazio', 'O estádio da final da Copa de 1990 e do dérbi da capital.', 2, ['europa'], 3),
  D('metlife', 'mundo', 'nova-york', 'MetLife Stadium', '🗽', 'nova-york:metlife', ['MetLife Stadium (East Rutherford)'], 82500, 2010, 'Giants e Jets', 'Palco da final do Mundial de Clubes de 2025.', 2, [], 3),
  D('hard-rock', 'mundo', 'miami', 'Hard Rock Stadium', '🌴', 'miami:hard-rock-stadium', ['Hard Rock Stadium'], 64767, 1987, 'Dolphins e Inter Miami (jogos grandes)', 'Casa de grandes finais e de jogos do Mundial de Clubes.', 2, [], 3),
  D('estadio-974', 'mundo', 'doha', 'Estádio 974', '🧱', 'doha:estadio-974', ['Estádio 974'], 44089, 2021, 'Copa do Mundo de 2022', 'O estádio de contêineres desmontável da Copa do Catar.', 2, [], 3),
];

export const dreamById = (id: string) => DREAM_STADIUMS.find((d) => d.id === id);
