// Identidade visual de cada decisão: cada campeonato tem a sua paleta, o seu
// cartaz e o seu "tom de transmissão". As cores são inspiradas nas marcas dos
// campeonatos, mas o jogo as usa só como estilo simulado (não é material oficial).

import type { TitleKey } from './titles';

export type ThemePattern = 'estrelas' | 'louros' | 'listras' | 'diagonais' | 'ondas' | 'globo' | 'hexagonos';

export interface FinalTheme {
  id: string;
  /** nome do campeonato */
  name: string;
  /** nome curto para chips */
  short: string;
  trophy: string;
  emoji: string;
  /** frase de cartaz */
  tagline: string;
  /** "A GRANDE FINAL", "RODADA DECISIVA"... */
  kicker: string;
  /** fundo do cartaz (degradê) */
  c1: string;
  c2: string;
  /** cor de destaque (títulos, bordas, fita) */
  accent: string;
  /** cor do texto sobre o fundo */
  ink: string;
  pattern: ThemePattern;
  /** locução da transmissão para o pré-jogo */
  anthem: string;
  /** apelido dos fãs desse campeonato na resenha */
  fanTag: string;
  /** como se chama o desfile/comemoração do título */
  parade: string;
  /** rótulo da decisão no Estante ("Final da Libertadores") */
  finalName: string;
}

export const FINAL_THEMES: Record<string, FinalTheme> = {
  libertadores: {
    id: 'libertadores', name: 'Libertadores', short: 'Libertadores', trophy: 'Taça Libertadores', emoji: '🏆',
    tagline: 'A glória eterna', kicker: 'A GRANDE FINAL DA AMÉRICA', c1: '#050b1f', c2: '#14307a', accent: '#e8c25a', ink: '#f4efe0',
    pattern: 'estrelas', anthem: 'Noite de hino, gigantes da América e uma taça que muda a história.', fanTag: 'a América', parade: 'Carreata da glória eterna', finalName: 'Final da Libertadores',
  },
  sulamericana: {
    id: 'sulamericana', name: 'Sul-Americana', short: 'Sul-Americana', trophy: 'Taça Sul-Americana', emoji: '🏆',
    tagline: 'A taça é nossa', kicker: 'A GRANDE FINAL DO CONTINENTE', c1: '#04261f', c2: '#0a6a52', accent: '#9be22b', ink: '#f0fff4',
    pattern: 'ondas', anthem: 'Final continental, sotaque de toda a América do Sul e festa verde nas arquibancadas.', fanTag: 'o continente', parade: 'Carreata sul-americana', finalName: 'Final da Sul-Americana',
  },
  copa: {
    id: 'copa', name: 'Copa do Brasil', short: 'Copa do Brasil', trophy: 'Taça da Copa do Brasil', emoji: '🏆',
    tagline: 'Final', kicker: 'A FINAL DA COPA DO BRASIL', c1: '#07204d', c2: '#0d49a8', accent: '#ffd400', ink: '#ffffff',
    pattern: 'listras', anthem: 'Jogo único, campo neutro e nenhuma segunda chance.', fanTag: 'a Copa', parade: 'Desfile da Copa do Brasil', finalName: 'Final da Copa do Brasil',
  },
  supercopa: {
    id: 'supercopa', name: 'Supercopa do Brasil', short: 'Supercopa', trophy: 'Taça da Supercopa do Brasil', emoji: '🏆',
    tagline: 'Abre a temporada', kicker: 'A SUPERCOPA DO BRASIL', c1: '#140a2e', c2: '#3a1f86', accent: '#f2c94c', ink: '#fff7e0',
    pattern: 'estrelas', anthem: 'Campeão do Brasileirão contra campeão da Copa do Brasil: primeiro título da temporada em jogo único.', fanTag: 'a Supercopa', parade: 'Carreata da Supercopa', finalName: 'Supercopa do Brasil',
  },
  intercontinental: {
    id: 'intercontinental', name: 'Copa Intercontinental', short: 'Intercontinental', trophy: 'Taça Intercontinental', emoji: '🌍',
    tagline: 'O mundo em uma noite', kicker: 'A FINAL INTERCONTINENTAL', c1: '#071225', c2: '#0f3a63', accent: '#34e0c8', ink: '#eaffff',
    pattern: 'globo', anthem: 'Doha acesa, campeões de continentes frente a frente.', fanTag: 'o mundo', parade: 'Desfile intercontinental', finalName: 'Final da Intercontinental',
  },
  mundial: {
    id: 'mundial', name: 'Mundial de Clubes', short: 'Mundial', trophy: 'Taça do Mundial de Clubes', emoji: '🌎',
    tagline: 'O melhor do planeta', kicker: 'A FINAL DO MUNDIAL', c1: '#0b0a1c', c2: '#33135c', accent: '#f6d46a', ink: '#fff8ea',
    pattern: 'hexagonos', anthem: 'A final de todos os continentes, com o mundo de olho em uma única bola.', fanTag: 'o planeta', parade: 'Desfile mundial', finalName: 'Final do Mundial de Clubes',
  },
  champions: {
    id: 'champions', name: 'Champions League', short: 'Champions', trophy: 'Taça da Champions League', emoji: '⭐',
    tagline: 'A noite das estrelas', kicker: 'A FINAL DA CHAMPIONS', c1: '#060b3a', c2: '#2a1a9a', accent: '#d58bff', ink: '#f2f0ff',
    pattern: 'estrelas', anthem: 'A bola de estrelas, o hino e o maior palco do futebol europeu em jogo único.', fanTag: 'a Europa', parade: 'Desfile europeu', finalName: 'Final da Champions League',
  },
  europa: {
    id: 'europa', name: 'Europa League', short: 'Europa League', trophy: 'Taça da Europa League', emoji: '🟠',
    tagline: 'A noite laranja', kicker: 'A FINAL DA EUROPA LEAGUE', c1: '#1d0b00', c2: '#8a3a00', accent: '#ff8a1f', ink: '#fff3e6',
    pattern: 'estrelas', anthem: 'Jogo único e a segunda taça mais cobiçada da Europa.', fanTag: 'a Europa League', parade: 'Desfile da Europa League', finalName: 'Final da Europa League',
  },
  conference: {
    id: 'conference', name: 'Conference League', short: 'Conference', trophy: 'Taça da Conference League', emoji: '🟢',
    tagline: 'Quem chega lá, brilha', kicker: 'A FINAL DA CONFERENCE LEAGUE', c1: '#04200f', c2: '#0c6a34', accent: '#3de08a', ink: '#eafff3',
    pattern: 'louros', anthem: 'A taça do continente para quem sonha com a Europa.', fanTag: 'a Conference', parade: 'Desfile da Conference League', finalName: 'Final da Conference League',
  },
  estadual: {
    id: 'estadual', name: 'Estadual', short: 'Estadual', trophy: 'Taça do Estadual', emoji: '🏆',
    tagline: 'Quem manda no estado', kicker: 'A FINAL DO ESTADUAL', c1: '#2a0508', c2: '#8a1620', accent: '#ffcf4a', ink: '#fff4ee',
    pattern: 'diagonais', anthem: 'Decisão de estado, rivalidade de rua e a taça mais perto de casa.', fanTag: 'o estado', parade: 'Carreata do estadual', finalName: 'Final do Estadual',
  },
  'estadual-sp': {
    id: 'estadual-sp', name: 'Paulistão', short: 'Paulistão', trophy: 'Taça do Paulistão', emoji: '🏆',
    tagline: 'A taça mais disputada do estado', kicker: 'A FINAL DO PAULISTÃO', c1: '#120406', c2: '#9c1111', accent: '#ffffff', ink: '#fff6f6',
    pattern: 'diagonais', anthem: 'Decisão paulista, estádio lotado e o interior e a capital na mesma arquibancada.', fanTag: 'o Paulistão', parade: 'Carreata do Paulistão', finalName: 'Final do Paulistão',
  },
  'copa-mundo': {
    id: 'copa-mundo', name: 'Copa do Mundo', short: 'Copa do Mundo', trophy: 'Taça da Copa do Mundo', emoji: '🏆',
    tagline: 'O mundo inteiro para', kicker: 'A GRANDE FINAL DA COPA DO MUNDO', c1: '#050f2a', c2: '#123f94', accent: '#f4c430', ink: '#f6f1da',
    pattern: 'globo', anthem: 'Hino de cada país, 80 mil vozes e uma taça que só muda de mãos a cada quatro anos.', fanTag: 'a Copa', parade: 'Carreata do mundial de seleções', finalName: 'Final da Copa do Mundo',
  },
  'copa-feminina': {
    id: 'copa-feminina', name: 'Copa do Mundo Feminina', short: 'Copa Feminina', trophy: 'Taça da Copa do Mundo Feminina', emoji: '🏆',
    tagline: 'A bola é delas', kicker: 'A GRANDE FINAL DA COPA FEMININA', c1: '#240a38', c2: '#7b2cbf', accent: '#ffd23f', ink: '#fff4ff',
    pattern: 'ondas', anthem: 'Decisão do mundo, estádio lotado e a taça mais disputada do futebol feminino.', fanTag: 'a Copa Feminina', parade: 'Carreata da Copa Feminina', finalName: 'Final da Copa do Mundo Feminina',
  },
  'copa-america': {
    id: 'copa-america', name: 'Copa América', short: 'Copa América', trophy: 'Taça da Copa América', emoji: '🏆',
    tagline: 'A América em campo', kicker: 'A GRANDE FINAL DA COPA AMÉRICA', c1: '#071a3a', c2: '#0e7c66', accent: '#ffcf3a', ink: '#f2fff8',
    pattern: 'diagonais', anthem: 'Jogo único entre os melhores do continente: quem ganha sai campeão da América.', fanTag: 'a Copa América', parade: 'Carreata da Copa América', finalName: 'Final da Copa América',
  },
  olimpiadas: {
    id: 'olimpiadas', name: 'Olimpíadas', short: 'Olimpíadas', trophy: 'Medalha de ouro olímpica', emoji: '🥇',
    tagline: 'Rumo ao ouro', kicker: 'A FINAL OLÍMPICA', c1: '#0a0f26', c2: '#2144a8', accent: '#f2c14e', ink: '#f4f6ff',
    pattern: 'hexagonos', anthem: 'Pódio, medalha no peito e hino tocando para quem sobe ao degrau mais alto.', fanTag: 'as Olimpíadas', parade: 'Desfile dos medalhistas', finalName: 'Final olímpica',
  },
  'serie-c': {
    id: 'serie-c', name: 'Série C', short: 'Série C', trophy: 'Taça da Série C', emoji: '🏆',
    tagline: 'A final da terceira divisão', kicker: 'A GRANDE FINAL DA SÉRIE C', c1: '#0b1a12', c2: '#1d5a3a', accent: '#8fe36a', ink: '#f2fff7',
    pattern: 'louros', anthem: 'Ida e volta para decidir o campeão da Série C: quem levanta a taça sai de cabeça erguida.', fanTag: 'a Série C', parade: 'Festa do título da Série C', finalName: 'Final da Série C',
  },
  'serie-d': {
    id: 'serie-d', name: 'Série D', short: 'Série D', trophy: 'Taça da Série D', emoji: '🏆',
    tagline: 'Do interior para o Brasil', kicker: 'A GRANDE FINAL DA SÉRIE D', c1: '#141a0b', c2: '#4a5a1d', accent: '#e8e36a', ink: '#fbfff2',
    pattern: 'diagonais', anthem: 'Cidades inteiras param para a final da Série D: ida e volta, cheia de histórias.', fanTag: 'a Série D', parade: 'Festa do título da Série D', finalName: 'Final da Série D',
  },
  nordeste: {
    id: 'nordeste', name: 'Copa do Nordeste', short: 'Nordeste', trophy: 'Taça da Copa do Nordeste', emoji: '🏆',
    tagline: 'O Nordeste em campo', kicker: 'A GRANDE FINAL DA COPA DO NORDESTE', c1: '#2a1004', c2: '#a8481a', accent: '#ffcf3a', ink: '#fff7ec',
    pattern: 'ondas', anthem: 'A taça mais disputada do Nordeste, em ida e volta, com estádio lotado nas duas pontas.', fanTag: 'a Copa do Nordeste', parade: 'Carreata da Copa do Nordeste', finalName: 'Final da Copa do Nordeste',
  },
  verde: {
    id: 'verde', name: 'Copa Verde', short: 'Copa Verde', trophy: 'Taça da Copa Verde', emoji: '🏆',
    tagline: 'Norte e Centro-Oeste decidem', kicker: 'A GRANDE FINAL DA COPA VERDE', c1: '#06180c', c2: '#1d7a3a', accent: '#f5d12e', ink: '#f2fff7',
    pattern: 'louros', anthem: 'Norte, Centro-Oeste e Espírito Santo decidem a Copa Verde em dois jogos.', fanTag: 'a Copa Verde', parade: 'Carreata da Copa Verde', finalName: 'Final da Copa Verde',
  },
  copinha: {
    id: 'copinha', name: 'Copinha', short: 'Copinha', trophy: 'Taça da Copa São Paulo', emoji: '🏆',
    tagline: 'A cada 25 de janeiro, nasce um craque', kicker: 'A GRANDE FINAL DA COPINHA', c1: '#2a0a0c', c2: '#c4161c', accent: '#ffffff', ink: '#fff5f5',
    pattern: 'estrelas', anthem: '25 de janeiro, aniversário de São Paulo: a garotada decide a Copinha no Pacaembu.', fanTag: 'a Copinha', parade: 'Festa da Copinha', finalName: 'Final da Copinha',
  },
  brasileirao: {
    id: 'brasileirao', name: 'Brasileirão', short: 'Brasileirão', trophy: 'Taça do Brasileirão', emoji: '🏆',
    tagline: 'Tudo se decide hoje', kicker: 'RODADA DECISIVA DO BRASILEIRÃO', c1: '#06140f', c2: '#0b5a38', accent: '#f5d12e', ink: '#f2fff7',
    pattern: 'louros', anthem: 'Última rodada, calculadora na mão e todos os jogos ao mesmo tempo.', fanTag: 'o Brasileirão', parade: 'Desfile do Brasileirão', finalName: 'Rodada final do Brasileirão',
  },
  'serie-b': {
    id: 'serie-b', name: 'Série B', short: 'Série B', trophy: 'Taça da Série B', emoji: '🏆',
    tagline: 'O acesso é agora', kicker: 'RODADA DECISIVA DA SÉRIE B', c1: '#0a1510', c2: '#1c5a3a', accent: '#c6f23a', ink: '#f2fff7',
    pattern: 'louros', anthem: 'Rodada final da B: acesso ou mais um ano de luta.', fanTag: 'a Série B', parade: 'Festa do acesso', finalName: 'Rodada final da Série B',
  },
};

/** Que troféu (da Estante) cada tema de decisão disputa. */
export function titleKeyOf(themeId: string): TitleKey {
  const m: Record<string, TitleKey> = { libertadores: 'libertadores', sulamericana: 'sulamericana', copa: 'copa', supercopa: 'supercopa', intercontinental: 'intercontinental', mundial: 'mundial', brasileirao: 'brasileirao', 'serie-b': 'serieb', 'serie-c': 'seriec', 'serie-d': 'seried', nordeste: 'nordeste', verde: 'verde', copinha: 'copinha', 'copa-mundo': 'copa-mundo', 'copa-feminina': 'copa-feminina', 'copa-america': 'copa-america', olimpiadas: 'olimpiadas' };
  return m[themeId] ?? 'estadual';
}

/** Momento da decisão: define o título do cartaz. */
export type FinalStage = 'definida' | 'grande' | 'ao-vivo' | 'encerrada';

export function posterHeadline(stage: FinalStage, final: boolean, themeName: string): [string, string] {
  const f = final ? 'FINAL' : 'RODADA';
  if (stage === 'definida') return final ? ['CONFRONTO', 'DEFINIDO'] : ['RODADA', 'DECISIVA'];
  if (stage === 'ao-vivo') return [f, 'AO VIVO'];
  if (stage === 'encerrada') return final ? ['FINAL', 'ENCERRADA'] : ['RODADA', themeName.toUpperCase()];
  return final ? ['GRANDE', 'FINAL'] : ['RODADA', 'DECISIVA'];
}

export const FINAL_THEME_FALLBACK = FINAL_THEMES.estadual;

/** Tema de uma competição da aba Decisões (ids: copa, libertadores, estadual-sp...). */
export function themeForComp(id: string): FinalTheme {
  if (FINAL_THEMES[id]) return FINAL_THEMES[id];
  if (id === 'estadual-SP') return FINAL_THEMES['estadual-sp'];
  return id.startsWith('estadual') ? FINAL_THEMES.estadual : FINAL_THEME_FALLBACK;
}
