// Catálogo do save "Só um campeonato": todos os campeonatos do jogo, quem participa e quais edições dá para começar.
// Tudo sai dos dados que o jogo já usa (nada duplicado aqui). O motor do save fica em engine/focus.ts.

import { CLUBS, SERIE_B_CLUBS } from '../data/clubs';
import { CONTINENTAL, CONT_IDS, ESTADUAIS, RECOPA, SUPERCOPA } from '../data/competitions';
import { COPA_REAL } from '../data/copasSeason';
import { SUPERCOPA_ESP_2027 } from '../data/copas';
import { EURO_CUPS, EURO_DEFS, EURO_LEAGUES, EURO_SUPERS, EURO_UEFA, type EuroComp, type EuroCupId } from '../data/euro';
import { EU_CLUB, EU_LEAGUE, EU_ROWS, EU_SEASON, EU_UEFA } from '../data/euroSeason';
import { LIGAS_DEFS } from '../data/ligasMundo';
import { ARG_IDS, FEM_A1, FEM_A2, URU_IDS } from '../data/mais';
import { CUPS, CUP_ORDER, SEL_IDS, editionOf, editionYears, isSelId, nationId, type CupId, type SelId } from '../data/nations';
import { INTERCONTINENTAL, MUNDIAL } from '../data/world';
import { REG_DEFS, REG_IDS, entrantsOf } from './brasil';
import { MAIS_DEFS, MAIS_IDS, femId, femLibClubs, isLiga, libSub20Clubs, sub17Id, sub20Id, type MaisComp } from './mais';
import { NL27_QF, menOf } from './seletivas';
import { mundialEntries } from './world';
import type { Competition, LeagueState } from './types';

export type FocusCat = 'brasil' | 'estaduais' | 'base' | 'americas' | 'europa' | 'mundo' | 'selecoes';
export const FOCUS_CATS: { id: FocusCat; label: string }[] = [
  { id: 'brasil', label: '🇧🇷 Brasil' }, { id: 'estaduais', label: '📍 Estaduais' }, { id: 'base', label: '👩 Feminino e base' },
  { id: 'americas', label: '🌎 Américas' }, { id: 'europa', label: '🇪🇺 Europa' }, { id: 'mundo', label: '🌐 Mundo' }, { id: 'selecoes', label: '🏳️ Seleções' },
];

export interface FocusDef {
  /** 'brasileirao', 'estadual:SP', 'selecoes:copa-mundo'... */
  key: string;
  comp: Competition;
  uf?: string;
  cup?: CupId;
  cat: FocusCat;
  name: string;
  emoji: string;
  rules: string;
  when: string;
  /** Edições em que dá para começar (a primeira é a sugerida). */
  editions: number[];
  /** Participantes da edição (ids de clube ou seleção). */
  clubs: (edition: number) => string[];
  /** Quem joga é definido fora daqui (ex.: campeão de outra copa): a lista é de candidatos. */
  open?: boolean;
}

const FIRST = 2027;
const divs = () => ({ a: CLUBS.map((c) => c.id), b: SERIE_B_CLUBS.map((c) => c.id) });
const uniq = (l: string[]) => Array.from(new Set(l));

function brasil(): FocusDef[] {
  const d = divs();
  const base = { editions: [FIRST], cat: 'brasil' as const };
  const reg = (id: (typeof REG_IDS)[number]): FocusDef => ({
    ...base, key: id, comp: id, cat: id === 'copinha' ? 'base' : 'brasil', name: REG_DEFS[id].name, emoji: REG_DEFS[id].emoji, rules: REG_DEFS[id].rules, when: REG_DEFS[id].when,
    clubs: () => entrantsOf(id, d),
  });
  return [
    { ...base, key: 'brasileirao', comp: 'brasileirao', name: 'Brasileirão Série A', emoji: '🇧🇷', when: 'janeiro a dezembro', rules: '20 clubes, pontos corridos em turno e returno (38 rodadas). Os 4 últimos caem para a Série B.', clubs: () => d.a },
    { ...base, key: 'serie-b', comp: 'serie-b', name: 'Brasileirão Série B', emoji: '🇧🇷', when: 'janeiro a dezembro', rules: '20 clubes em 38 rodadas. Os 2 primeiros sobem; do 3º ao 6º fazem playoff de acesso em ida e volta. Os 4 últimos caem para a Série C.', clubs: () => d.b },
    reg('serie-c'), reg('serie-d'),
    { ...base, key: 'copa', comp: 'copa', name: 'Copa do Brasil', emoji: '🏆', when: 'abril a outubro', rules: '16 clubes em mata-mata de jogo único: oitavas, quartas, semifinal e final em campo neutro. Empate vai aos pênaltis.', clubs: () => [...d.a, ...d.b], open: true },
    { ...base, key: 'supercopa', comp: 'supercopa', name: SUPERCOPA.name, emoji: SUPERCOPA.emoji, when: 'janeiro', rules: 'Jogo único em campo neutro: campeão do Brasileirão contra o campeão da Copa do Brasil.', clubs: () => [...SUPERCOPA.initial] },
    reg('nordeste'), reg('verde'), reg('copinha'),
  ];
}

const estaduais = (): FocusDef[] => ESTADUAIS.map((e) => ({
  key: `estadual:${e.uf}`, comp: 'estadual', uf: e.uf, cat: 'estaduais', name: `${e.name} (${e.uf})`, emoji: '📍', editions: [FIRST], when: 'janeiro a abril',
  rules: 'Fase única de até 8 rodadas; os melhores fazem mata-mata em jogo único até a final. Empate vai aos pênaltis.', clubs: () => e.clubs,
}));

function continente(): FocusDef[] {
  const base = { cat: 'americas' as const, editions: [FIRST] };
  const of = (c: (typeof CONT_IDS)[number]) => [...CONTINENTAL[c].initialBr, ...CONTINENTAL[c].foreign];
  return [
    ...CONT_IDS.map((c): FocusDef => ({ ...base, key: c, comp: c, name: CONTINENTAL[c].name, emoji: CONTINENTAL[c].emoji, when: 'abril a novembro', rules: '16 clubes em 4 grupos (ida e volta). Os 2 primeiros vão às quartas; quartas e semifinal em ida e volta e final em jogo único.', clubs: () => of(c) })),
    { ...base, key: 'recopa', comp: 'recopa', name: RECOPA.name, emoji: RECOPA.emoji, when: 'fevereiro', rules: 'Campeão da Libertadores contra o campeão da Sul-Americana, em ida e volta.', clubs: () => [...of('libertadores'), ...of('sulamericana')], open: true },
  ];
}

const AMERICAS: MaisComp[] = ['argentina', 'copa-arg', 'uruguai', 'copa-uru', 'colombia', 'chile', 'paraguai', 'mexico', 'mls'];
const EUROPA: MaisComp[] = ['holanda', 'turquia'];
const MUNDO: MaisComp[] = ['arabia', 'japao'];

/** Participantes iniciais dos campeonatos de engine/mais.ts. */
function maisClubs(c: MaisComp): string[] {
  const d = divs();
  if (isLiga(c)) return LIGAS_DEFS.find((l) => l.id === c)!.clubs;
  switch (c) {
    case 'fem-a1': return FEM_A1.map(femId);
    case 'fem-a2': return FEM_A2.map(femId);
    case 'copa-fem': return [...FEM_A1, ...FEM_A2].map(femId);
    case 'fem-lib': return femLibClubs();
    case 'sub20': return d.a.map(sub20Id);
    case 'sub17': return d.a.map(sub17Id);
    case 'copa-sub20': return [...d.a, ...d.b].map(sub20Id);
    case 'lib-sub20': return libSub20Clubs({ a: d.a });
    case 'uruguai': case 'copa-uru': return URU_IDS;
    default: return ARG_IDS;
  }
}

const mais = (): FocusDef[] => MAIS_IDS.map((c) => {
  const m = MAIS_DEFS[c];
  return {
    key: c, comp: c, cat: AMERICAS.includes(c) ? 'americas' : EUROPA.includes(c) ? 'europa' : MUNDO.includes(c) ? 'mundo' : 'base',
    name: m.name, emoji: m.emoji, rules: m.rules, when: m.when, editions: [FIRST], clubs: () => maisClubs(c), ...(c === 'copa-sub20' ? { open: true } : {}),
  };
});

const euId = (i: number) => EU_CLUB[i];
function euroClubs(c: EuroComp): string[] {
  if ((EURO_LEAGUES as string[]).includes(c)) return EU_LEAGUE[c as keyof typeof EU_LEAGUE].map(euId);
  if ((EURO_UEFA as string[]).includes(c)) return EU_UEFA[c as keyof typeof EU_UEFA].map(euId);
  if ((EURO_CUPS as string[]).includes(c)) return uniq((COPA_REAL[c as EuroCupId]?.[0].ties ?? []).flatMap((t) => [t[0] as string, t[1] as string]));
  if (c === 'super-esp') return SUPERCOPA_ESP_2027.semis.flatMap((x) => [x.home, x.away]);
  return ((EU_ROWS as unknown as Record<string, number[][]>)[c] ?? []).flatMap((r) => [euId(r[0]), euId(r[1])]);
}
const EURO_TXT: Record<'league' | 'uefa' | 'cup' | 'super', [rules: string, when: string]> = {
  league: ['Pontos corridos em turno e returno, com a tabela real de 2026/27 desde a primeira rodada. Os últimos caem.', 'agosto a maio'],
  uefa: ['36 clubes na fase de liga. Os 8 primeiros vão às oitavas; do 9º ao 24º jogam o playoff. Mata-mata em ida e volta e final única.', 'setembro a junho'],
  cup: ['Mata-mata com as datas e os cruzamentos oficiais da primeira fase; os seguintes saem por sorteio no jogo.', 'até maio'],
  super: ['Decisão entre os campeões da temporada anterior.', 'começo da temporada'],
};
const europa = (): FocusDef[] => [...EURO_LEAGUES, ...EURO_UEFA, ...EURO_CUPS, ...EURO_SUPERS].map((c) => {
  const e = EURO_DEFS[c];
  return {
    key: c, comp: c, cat: 'europa', name: e.name, emoji: e.flag, editions: [EU_SEASON], clubs: () => euroClubs(c),
    rules: c === 'super-esp' ? 'Quatro clubes: semifinais e final em campo neutro, em janeiro.' : EURO_TXT[e.kind][0], when: c === 'super-esp' ? 'janeiro' : EURO_TXT[e.kind][1],
  };
});

const mundo = (): FocusDef[] => [
  { key: 'mundial', comp: 'mundial', cat: 'mundo', name: MUNDIAL.name, emoji: MUNDIAL.emoji, editions: [FIRST], when: 'junho e julho', rules: '32 clubes em 8 grupos de 4. Os 2 primeiros vão às oitavas; mata-mata em jogo único até a final.',
    clubs: () => mundialEntries({ season: FIRST, history: [], fixtures: [] } as unknown as LeagueState, FIRST).map((e) => e.clubId) },
  { key: 'intercontinental', comp: 'intercontinental', cat: 'mundo', name: INTERCONTINENTAL.name, emoji: INTERCONTINENTAL.emoji, editions: [FIRST], when: 'dezembro', open: true,
    rules: 'Campeões dos continentes em Doha: Dérbi das Américas, Copa Challenger e a final contra o campeão europeu, que já espera na decisão.',
    clubs: () => uniq([...CONTINENTAL.libertadores.initialBr, ...CONTINENTAL.libertadores.foreign, ...INTERCONTINENTAL.pools.concacaf, ...INTERCONTINENTAL.pools.challenger, ...INTERCONTINENTAL.pools.uefa]) },
];

const SEL_TXT: Record<SelId, [rules: string, when: string]> = {
  eliminatorias: ['As 10 seleções da América do Sul em 18 rodadas de ida e volta, ao longo de três anos, por vaga na Copa do Mundo.', 'setembro de 2027 a junho de 2029'],
  'elim-europa': ['36 seleções europeias em 3 grupos, 6 jogos cada, por vaga na Copa do Mundo.', 'setembro a novembro'],
  'nations-league': ['Edição 2027: quartas em ida e volta e finais em junho. Edição 2029: Ligas A e B em grupos e finais no ano seguinte.', 'datas FIFA'],
};
const SEL_ED: Record<SelId, number[]> = { eliminatorias: [2030, 2034], 'elim-europa': [2030, 2034], 'nations-league': [2027, 2029] };
const selClubs = (id: SelId, ed: number) => (id === 'eliminatorias' ? menOf('CONMEBOL') : id === 'nations-league' && ed === 2027 ? NL27_QF.flatMap(([a, b]) => [nationId(a, 'm'), nationId(b, 'm')]) : menOf('UEFA'));

const selecoes = (): FocusDef[] => [...CUP_ORDER, ...SEL_IDS].map((cup) => {
  const base = { key: `selecoes:${cup}`, comp: 'selecoes' as const, cup, cat: 'selecoes' as const, name: CUPS[cup].name, emoji: CUPS[cup].emoji };
  if (isSelId(cup)) return { ...base, rules: SEL_TXT[cup][0], when: SEL_TXT[cup][1], editions: SEL_ED[cup], clubs: (ed) => selClubs(cup, ed) };
  const editions = editionYears(cup);
  const e0 = editionOf(cup, editions[0])!;
  return {
    ...base, editions, when: `${MONTHS[e0.groupStart[0] - 1]} (${editions.length} edições)`,
    rules: `${e0.teams.length} seleções em ${e0.groups} grupos. Avançam os 2 primeiros${e0.thirds ? ` e os ${e0.thirds} melhores terceiros` : ''}; mata-mata em jogo único até a final.`,
    clubs: (ed) => editionOf(cup, ed)!.teams.map((t) => nationId(t, CUPS[cup].gender)),
  };
});
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

let cache: FocusDef[] | null = null;
/** Todos os campeonatos que dá para jogar num save só dele. */
export const focusCatalog = (): FocusDef[] => (cache ??= [...brasil(), ...estaduais(), ...continente(), ...mais(), ...europa(), ...mundo(), ...selecoes()]);
export const focusDef = (key: string): FocusDef => focusCatalog().find((d) => d.key === key)!;

/** Campeonato europeu de temporada partida (ago–mai): a edição leva o ano em que começa. */
export const isEuroFocus = (key: string) => key in EURO_DEFS;

/** Rótulo da edição: "2026/27", "2027" ou "Copa de 2030". */
export function editionLabel(key: string, edition: number): string {
  if (isEuroFocus(key)) return `${edition}/${String(edition + 1).slice(2)}`;
  if (key === 'selecoes:eliminatorias' || key === 'selecoes:elim-europa') return `Copa de ${edition}`;
  return String(edition);
}
