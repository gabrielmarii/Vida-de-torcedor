// Museu do Futebol Brasileiro: partidas históricas reais (placar, data, local e gols conferidos em
// fontes públicas). Só entram jogos com dados que deu para confirmar; o resto do enredo é só
// a narração do jogo (sem lances inventados). Para somar um jogo, acrescente aqui.
import type { BackdropId } from './compBackdrop';

export interface MuseumSide {
  /** id em CLUBS/world (usa escudo); sem id vira plaquinha com as cores */
  id?: string;
  name: string;
  short: string;
  colors: [string, string];
}

export interface MuseumEvent {
  /** minuto da partida (90 = fim do tempo normal, 105/120 = prorrogação) */
  min: number;
  /** acréscimo (45+4 → min 45, extra 4) */
  extra?: number;
  side: 'home' | 'away';
  kind: 'gol' | 'vermelho';
  player: string;
  /** só em gols: pênalti, de cabeça etc. */
  how?: string;
}

export interface MuseumMatch {
  id: string;
  title: string;
  comp: BackdropId;
  compLabel: string;
  year: number;
  /** data como confirmada (ou mês/ano quando as fontes divergem no dia) */
  date: string;
  venue: string;
  city: string;
  home: MuseumSide;
  away: MuseumSide;
  /** placar final do jogo (com prorrogação, sem pênaltis) */
  score: [number, number];
  pens?: [number, number];
  /** teve prorrogação */
  et?: boolean;
  events: MuseumEvent[];
  /** clubes brasileiros envolvidos (ids de CLUBS), para o filtro */
  clubs: string[];
  /** frase de contexto, só fatos */
  story: string;
  /** emoji do selo */
  badge: string;
}

const S = (name: string, short: string, c1: string, c2: string, id?: string): MuseumSide => ({ id, name, short, colors: [c1, c2] });
const FLA = S('Flamengo', 'FLA', '#c4161c', '#111111', 'flamengo');
const SAO = S('São Paulo', 'SAO', '#d8232a', '#111111', 'sao-paulo');
const COR = S('Corinthians', 'COR', '#111111', '#ffffff', 'corinthians');
const VAS = S('Vasco da Gama', 'VAS', '#111111', '#ffffff', 'vasco');
const INT = S('Internacional', 'INT', '#d8232a', '#ffffff', 'internacional');
const PAL = S('Palmeiras', 'PAL', '#006437', '#ffffff', 'palmeiras');
const SAN = S('Santos', 'SAN', '#ffffff', '#111111', 'santos');
const FLU = S('Fluminense', 'FLU', '#7a1f3d', '#0d6b3d', 'fluminense');
const CAP = S('Athletico-PR', 'CAP', '#c4161c', '#111111', 'athletico-pr');
const BOC = S('Boca Juniors', 'BOC', '#0b2a6b', '#f6c400', 'boca');
const RIV = S('River Plate', 'RIV', '#ffffff', '#d8232a', 'river');
const LIV = S('Liverpool', 'LIV', '#c8102e', '#00b2a9', 'liverpool');
const BAR = S('Barcelona', 'BAR', '#a50044', '#004d98', 'barcelona');
const CHE = S('Chelsea', 'CHE', '#034694', '#ffffff', 'chelsea');
const MIL = S('Milan', 'MIL', '#d8232a', '#111111');

const g = (min: number, side: 'home' | 'away', player: string, extra?: number, how?: string): MuseumEvent => ({ min, extra, side, kind: 'gol', player, how });

export const MUSEUM: MuseumMatch[] = [
  {
    id: 'fla-liverpool-1981', title: 'Flamengo, campeão do mundo', comp: 'intercontinental', compLabel: 'Copa Intercontinental', year: 1981, date: '13/12/1981',
    venue: 'Estádio Nacional', city: 'Tóquio', home: FLA, away: LIV, score: [3, 0], clubs: ['flamengo'], badge: '🌍',
    events: [g(12, 'home', 'Nunes'), g(34, 'home', 'Adílio'), g(41, 'home', 'Nunes')],
    story: 'Três gols no primeiro tempo e o Flamengo de Zico fez 3 a 0 no Liverpool: título mundial de 1981.',
  },
  {
    id: 'sao-barcelona-1992', title: 'Raí vira o jogo em Tóquio', comp: 'intercontinental', compLabel: 'Copa Intercontinental', year: 1992, date: 'dez/1992',
    venue: 'Estádio Nacional', city: 'Tóquio', home: SAO, away: BAR, score: [2, 1], clubs: ['sao-paulo'], badge: '🌍',
    events: [g(13, 'away', 'Stoichkov'), g(27, 'home', 'Raí'), g(79, 'home', 'Raí')],
    story: 'O São Paulo de Telê Santana saiu atrás, empatou e venceu com dois gols de Raí: primeiro título mundial do clube.',
  },
  {
    id: 'sao-milan-1993', title: 'Bicampeão mundial sobre o Milan', comp: 'intercontinental', compLabel: 'Copa Intercontinental', year: 1993, date: '12/12/1993',
    venue: 'Estádio Nacional', city: 'Tóquio', home: SAO, away: MIL, score: [3, 2], clubs: ['sao-paulo'], badge: '🌍',
    events: [g(19, 'home', 'Palhinha'), g(48, 'away', 'Massaro'), g(59, 'home', 'Cerezo'), g(81, 'away', 'Papin', undefined, 'de cabeça'), g(88, 'home', 'Müller', undefined, 'de calcanhar')],
    story: 'Jogo de ida e volta: Milan empatou duas vezes e o Müller decidiu aos 88 minutos.',
  },
  {
    id: 'cor-vasco-2000', title: 'Primeiro Mundial de Clubes da FIFA', comp: 'mundial', compLabel: 'Mundial de Clubes da FIFA', year: 2000, date: '14/01/2000',
    venue: 'Maracanã', city: 'Rio de Janeiro', home: COR, away: VAS, score: [0, 0], pens: [4, 3], clubs: ['corinthians', 'vasco'], badge: '🏆',
    events: [],
    story: 'Final 100% brasileira. 0 a 0 nos 120 minutos e o Corinthians levou nos pênaltis por 4 a 3.',
    et: true,
  },
  {
    id: 'sao-liverpool-2005', title: 'Mineiro derruba o Liverpool', comp: 'mundial', compLabel: 'Mundial de Clubes da FIFA', year: 2005, date: '18/12/2005',
    venue: 'Estádio Internacional de Yokohama', city: 'Yokohama', home: SAO, away: LIV, score: [1, 0], clubs: ['sao-paulo'], badge: '🏆',
    events: [g(27, 'home', 'Mineiro')],
    story: 'O Liverpool teve três gols anulados e o São Paulo segurou o 1 a 0 de Mineiro.',
  },
  {
    id: 'inter-barcelona-2006', title: 'Gabiru e o Inter campeão do mundo', comp: 'mundial', compLabel: 'Mundial de Clubes da FIFA', year: 2006, date: '17/12/2006',
    venue: 'Estádio Internacional de Yokohama', city: 'Yokohama', home: INT, away: BAR, score: [1, 0], clubs: ['internacional'], badge: '🏆',
    events: [g(82, 'home', 'Adriano Gabiru')],
    story: 'Contra-ataque puxado por Iarley e gol de Adriano Gabiru: o Inter tirou o Barcelona de Deco e Ronaldinho.',
  },
  {
    id: 'cor-boca-2012', title: 'Libertadores do Corinthians', comp: 'libertadores', compLabel: 'Libertadores — final (volta)', year: 2012, date: '04/07/2012',
    venue: 'Pacaembu', city: 'São Paulo', home: COR, away: BOC, score: [2, 0], clubs: ['corinthians'], badge: '🏆',
    events: [g(53, 'home', 'Emerson Sheik'), g(72, 'home', 'Emerson Sheik')],
    story: 'Depois do 1 a 1 na Bombonera, dois gols de Emerson no Pacaembu deram ao Corinthians a primeira Libertadores (3 a 1 no agregado), invicto.',
  },
  {
    id: 'cor-chelsea-2012', title: 'Guerrero e Cássio param o Chelsea', comp: 'mundial', compLabel: 'Mundial de Clubes da FIFA — final', year: 2012, date: '16/12/2012',
    venue: 'Estádio Internacional de Yokohama', city: 'Yokohama', home: COR, away: CHE, score: [1, 0], clubs: ['corinthians'], badge: '🏆',
    events: [g(69, 'home', 'Guerrero', undefined, 'de cabeça')],
    story: 'Chute de Danilo desviou e Guerrero cabeceou para o gol de Cech: Corinthians bicampeão mundial.',
  },
  {
    id: 'river-fla-2019', title: 'Gabigol em dois minutos', comp: 'libertadores', compLabel: 'Libertadores — final', year: 2019, date: '23/11/2019',
    venue: 'Estádio Monumental', city: 'Lima', home: RIV, away: FLA, score: [1, 2], clubs: ['flamengo'], badge: '🏆',
    events: [g(14, 'home', 'Borré'), g(89, 'away', 'Gabigol'), g(90, 'away', 'Gabigol', 2)],
    story: 'Atrás até os 89 minutos, o Flamengo virou com dois gols de Gabigol e foi campeão da América pela segunda vez.',
  },
  {
    id: 'pal-santos-2020', title: 'Breno Lopes aos 90+9', comp: 'libertadores', compLabel: 'Libertadores — final', year: 2020, date: '30/01/2021',
    venue: 'Maracanã', city: 'Rio de Janeiro', home: PAL, away: SAN, score: [1, 0], clubs: ['palmeiras', 'santos'], badge: '🏆',
    events: [g(90, 'home', 'Breno Lopes', 9, 'de cabeça')],
    story: 'Final paulista, adiada pela pandemia. O gol saiu no nono minuto de acréscimos e deu a segunda Libertadores ao Palmeiras.',
  },
  {
    id: 'pal-fla-2021', title: 'Deyverson na prorrogação', comp: 'libertadores', compLabel: 'Libertadores — final', year: 2021, date: '27/11/2021',
    venue: 'Estádio Centenario', city: 'Montevidéu', home: PAL, away: FLA, score: [2, 1], et: true, clubs: ['palmeiras', 'flamengo'], badge: '🏆',
    events: [g(6, 'home', 'Raphael Veiga'), g(72, 'away', 'Gabigol'), g(95, 'home', 'Deyverson')],
    story: 'Veiga abriu, Gabigol empatou e Deyverson decidiu na prorrogação: bicampeonato seguido do Palmeiras.',
  },
  {
    id: 'fla-cap-2022', title: 'Gabigol resolve em Guayaquil', comp: 'libertadores', compLabel: 'Libertadores — final', year: 2022, date: '29/10/2022',
    venue: 'Estádio Monumental Banco Pichincha', city: 'Guayaquil', home: FLA, away: CAP, score: [1, 0], clubs: ['flamengo', 'athletico-pr'], badge: '🏆',
    events: [{ min: 43, side: 'away', kind: 'vermelho', player: 'Pedro Henrique' }, g(45, 'home', 'Gabigol', 4)],
    story: 'Com um a mais depois do segundo amarelo de Pedro Henrique, o Flamengo marcou aos 45+4 e levou a terceira Libertadores.',
  },
  {
    id: 'flu-boca-2023', title: 'Fluminense, campeão da América', comp: 'libertadores', compLabel: 'Libertadores — final', year: 2023, date: '04/11/2023',
    venue: 'Maracanã', city: 'Rio de Janeiro', home: FLU, away: BOC, score: [2, 1], et: true, clubs: ['fluminense'], badge: '🏆',
    events: [g(36, 'home', 'Germán Cano'), g(72, 'away', 'Advíncula'), g(99, 'home', 'John Kennedy')],
    story: 'Cano abriu, Advíncula empatou e John Kennedy, que tinha acabado de entrar, fez o gol do primeiro título continental do Flu. Foi expulso na comemoração.',
  },
  {
    id: 'vas-cor-2025', title: 'Corinthians tetra da Copa do Brasil', comp: 'copa', compLabel: 'Copa do Brasil — final (volta)', year: 2025, date: '21/12/2025',
    venue: 'Maracanã', city: 'Rio de Janeiro', home: VAS, away: COR, score: [1, 2], clubs: ['corinthians', 'vasco'], badge: '🏆',
    events: [g(18, 'away', 'Yuri Alberto'), g(41, 'home', 'Nuno Moreira'), g(63, 'away', 'Memphis Depay')],
    story: 'Depois do 0 a 0 em Itaquera, o Corinthians venceu o Vasco no Maracanã e levou a quarta Copa do Brasil (2 a 1 no agregado).',
  },
];

export const MUSEUM_COMPS: { id: BackdropId; label: string }[] = [
  { id: 'libertadores', label: 'Libertadores' },
  { id: 'mundial', label: 'Mundial' },
  { id: 'intercontinental', label: 'Intercontinental' },
  { id: 'copa', label: 'Copa do Brasil' },
];
