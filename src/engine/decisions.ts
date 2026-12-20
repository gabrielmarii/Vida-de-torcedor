// Calendário de decisões: datas de cada fase de mata-mata de todas as
// competições da temporada e sedes das finais únicas. Quando a fase já foi
// sorteada usa os jogos reais do calendário; antes disso, projeta a data com as
// mesmas regras do motor (league.ts / world.ts), marcada como "prevista".

import { CONTINENTAL, CONT_IDS, CUP_STAGES, ESTADUAIS, SUPERCOPA } from '../data/competitions';
import { INTERCONTINENTAL, MUNDIAL, VENUES, isMundialYear, type Venue } from '../data/world';
import { finalInfo, type FinalInfo } from './finals';
import { ESTADUAL_KO, PLAYOFF_STAGE, contDay, continentalOf, estadualKoSize, nextWednesday, wednesdayNear } from './league';
import { EURO_CUPS, EURO_DEFS, EURO_UEFA, UEFA_KO, type EuroCupId, type EuroUefaId } from '../data/euro';
import { CUP_SPECS } from '../data/copas';
import { shiftMs, uefaFinalInfo } from './euro';
import { DAY, HOUR, MIN, mk, startOfDay, weekday } from './time';
import type { Fixture, GameState, LeagueState } from './types';
import { KO_DAYS, KO_ORDER, intercontinentalDay, mundialStart, venueOf } from './world';

export type PhaseStatus = 'jogado' | 'definido' | 'previsto';

export interface PhaseRow {
  stage: string;
  /** primeiro e último jogo da fase */
  from: number;
  to: number;
  legs?: boolean;
  status: PhaseStatus;
  venue?: Venue;
  /** confrontos já definidos */
  games: Fixture[];
}

export interface CompCalendar {
  id: string;
  name: string;
  emoji: string;
  /** o time do jogador está na competição */
  mine: boolean;
  phases: PhaseRow[];
  final?: FinalInfo;
  note?: string;
}

function row(stage: string, games: Fixture[], projected: number[], extra: Partial<PhaseRow> = {}): PhaseRow {
  if (games.length) {
    const ks = games.map((f) => f.kickoff);
    return { stage, from: Math.min(...ks), to: Math.max(...ks), status: games.every((f) => f.played) ? 'jogado' : 'definido', games, ...extra };
  }
  return { stage, from: Math.min(...projected), to: Math.max(...projected), status: 'previsto', games, ...extra };
}

const plays = (f: Fixture, club: string) => f.home === club || f.away === club;

function copa(s: GameState): CompCalendar {
  const L = s.league;
  const fin = finalInfo('copa', L.season, s.createdAt);
  const phases = CUP_STAGES.map((st, i) => {
    const games = L.fixtures.filter((f) => f.comp === 'copa' && f.round === i + 1);
    const t = st.stage === 'Final' ? fin.kickoff : wednesdayNear(L.season, st.month, st.day) + 19 * HOUR + 30 * MIN;
    return row(st.stage, games, [t], st.stage === 'Final' ? { venue: games[0] ? venueOf(games[0]) : fin.venue } : {});
  });
  return { id: 'copa', name: 'Copa do Brasil', emoji: '🏆', mine: L.cupClubs.includes(s.character.clubId), phases, final: fin, note: 'Mata-mata em jogo único; final em campo neutro.' };
}

function supercopa(s: GameState): CompCalendar {
  const L = s.league;
  const fin = finalInfo('supercopa', L.season, s.createdAt);
  const games = L.fixtures.filter((f) => f.comp === 'supercopa');
  const phases = [row('Final', games, [fin.kickoff], { venue: games[0] ? venueOf(games[0]) : fin.venue })];
  const mine = games.some((f) => plays(f, s.character.clubId));
  return { id: 'supercopa', name: SUPERCOPA.full, emoji: SUPERCOPA.emoji, mine, phases, final: fin, note: 'Jogo único em campo neutro: campeão do Brasileirão x campeão da Copa do Brasil do ano anterior (vice do Brasileirão se for o mesmo).' };
}

function continental(s: GameState, comp: 'libertadores' | 'sulamericana'): CompCalendar {
  const L = s.league;
  const def = CONTINENTAL[comp];
  const fin = finalInfo(comp, L.season, s.createdAt);
  const games = (stage: string) => L.fixtures.filter((f) => f.comp === comp && f.stage === stage);
  const tie = (m: number, d: number) => {
    const ida = contDay(comp, L.season, m, d) + 19 * HOUR;
    return [ida, ida + 7 * DAY + 2.5 * HOUR];
  };
  const groups = L.fixtures.filter((f) => f.comp === comp && !f.stage);
  const phases = [
    row('Fase de grupos', groups, [contDay(comp, L.season, 4, 20)]),
    row('Quartas de final', games('Quartas de final'), tie(7, 20), { legs: true }),
    row('Semifinal', games('Semifinal'), tie(9, 21), { legs: true }),
    row('Final', games('Final'), [fin.kickoff], { venue: games('Final')[0] ? venueOf(games('Final')[0]) : fin.venue }),
  ];
  return { id: comp, name: def.full, emoji: def.emoji, mine: continentalOf(L, s.character.clubId) === comp, phases, final: fin, note: 'Quartas e semis em ida e volta; final única em sede definida pela Conmebol.' };
}

/** Datas do mata-mata de um estadual: cada fase na quarta livre seguinte. */
function estadual(s: GameState, uf: string, name: string): CompCalendar {
  const L = s.league;
  const all = L.fixtures.filter((f) => f.comp === 'estadual' && f.group === uf);
  const e = ESTADUAIS.find((x) => x.uf === uf)!;
  const stages = ESTADUAL_KO[estadualKoSize(e.clubs.length)];
  let last = all.filter((f) => !f.stage).reduce((m, f) => Math.max(m, f.kickoff), 0);
  const phases = stages.map((stage) => {
    const games = all.filter((f) => f.stage === stage);
    const r = row(stage, games, [nextWednesday(L, last) + 19 * HOUR + 30 * MIN]);
    last = r.to;
    return r;
  });
  return { id: `estadual-${uf}`, name, emoji: '🏅', mine: e.clubs.includes(s.character.clubId), phases };
}

function serieB(s: GameState): CompCalendar | null {
  const L = s.league;
  const b = L.fixtures.filter((f) => f.comp === 'serie-b');
  if (!b.length) return null;
  const games = b.filter((f) => f.stage === PLAYOFF_STAGE);
  const lastRound = b.filter((f) => !f.stage).reduce((m, f) => Math.max(m, f.kickoff), 0);
  const ida = nextWednesday(L, lastRound);
  let volta = ida + 3 * DAY;
  while (weekday(volta) !== 6) volta += DAY;
  const mine = b.some((f) => plays(f, s.character.clubId));
  return {
    id: 'serie-b', name: 'Série B', emoji: '⬆️', mine,
    phases: [row('Última rodada', b.filter((f) => !f.stage && startOfDay(f.kickoff) >= startOfDay(lastRound) - DAY), [lastRound]), row(PLAYOFF_STAGE, games, [ida + 19 * HOUR, volta + 18 * HOUR + 30 * MIN], { legs: true })],
    note: '1º e 2º sobem direto; 3º a 6º jogam o playoff (ida e volta).',
  };
}

function brasileirao(s: GameState): CompCalendar | null {
  const L = s.league;
  const a = L.fixtures.filter((f) => f.comp === 'brasileirao');
  if (!a.length) return null;
  const lastRound = Math.max(...a.map((f) => f.round));
  return {
    id: 'brasileirao', name: 'Brasileirão', emoji: '🇧🇷', mine: a.some((f) => plays(f, s.character.clubId)),
    phases: [row(`Última rodada (${lastRound}ª)`, a.filter((f) => f.round === lastRound), [])],
    note: 'Pontos corridos, sem mata-mata: o título sai na tabela.',
  };
}

function intercontinental(s: GameState): CompCalendar {
  const L = s.league;
  const day = intercontinentalDay(L.season);
  const phases = INTERCONTINENTAL.stages.map((st, i) => {
    const games = L.fixtures.filter((f) => f.comp === 'intercontinental' && f.round === i + 1);
    return row(st.stage, games, [day + st.dayOffset * DAY + st.hour * HOUR], { venue: VENUES[st.venue] });
  });
  const mine = L.fixtures.some((f) => f.comp === 'intercontinental' && plays(f, s.character.clubId));
  return { id: 'intercontinental', name: INTERCONTINENTAL.full, emoji: INTERCONTINENTAL.emoji, mine, phases, note: 'Em Doha (Catar). O campeão da Libertadores entra no Dérbi das Américas.' };
}

function uefa(s: GameState, L: LeagueState, comp: EuroUefaId): CompCalendar | null {
  const E = L.euro;
  if (!E?.ko[comp]) return null;
  const def = EURO_DEFS[comp];
  const fin = uefaFinalInfo(comp, E.season, s.createdAt);
  const phases = UEFA_KO.map((stage) => {
    const games = L.fixtures.filter((f) => f.comp === comp && f.stage === stage);
    const days = E.ko[comp]![stage];
    if (stage === 'Final') return row(stage, games, [fin.day + 16 * HOUR], { venue: games[0] ? venueOf(games[0]) : VENUES[fin.venue] });
    return row(stage, games, days.map((d) => d + 14 * HOUR), { legs: true });
  });
  const lp = L.fixtures.filter((f) => f.comp === comp && !f.stage);
  const first = lp.length ? new Date(Math.min(...lp.map((f) => f.kickoff))) : null;
  return { id: comp, name: def.full, emoji: def.emoji, mine: false, phases, note: `Calendário real ${E.season}/${String(E.season + 1).slice(2)}${first ? `: fase de liga de ${first.toISOString().slice(5, 7)}/${first.toISOString().slice(0, 4)}` : ''} com ${def.games} jogos por clube. Final em jogo único${fin.real ? ' (sede oficial)' : ' (sede sorteada pelo jogo)'}.` };
}

/** Copa nacional da Europa: fases do calendário oficial, com o que já foi sorteado. */
function euroCup(L: LeagueState, cup: EuroCupId): CompCalendar | null {
  const E = L.euro;
  if (!E) return null;
  const def = EURO_DEFS[cup];
  const spec = CUP_SPECS[cup];
  const phases = spec.stages.map((st) => {
    const games = L.fixtures.filter((f) => f.comp === cup && f.stage === st.name);
    const days = st.days.map((d) => mk(d[0], d[1], d[2]) + shiftMs(E.season) + 20 * HOUR);
    return row(st.name, games, days, { legs: !!st.legs, ...(st.size === 2 && st.venue ? { venue: VENUES[st.venue] } : {}) });
  });
  return { id: cup, name: def.full, emoji: def.emoji, mine: false, phases, note: `${spec.rule} Fases e datas do regulamento ${E.season}/${String(E.season + 1).slice(2)}.` };
}

function mundial(s: GameState, L: LeagueState): CompCalendar | null {
  if (!isMundialYear(L.season)) return null;
  const start = mundialStart(L.season);
  const phases = KO_ORDER.map((stage) => {
    const games = L.fixtures.filter((f) => f.comp === 'mundial' && f.stage === stage);
    const first = start + KO_DAYS[stage] * DAY + 16 * HOUR;
    const span = stage === 'Final' ? 0 : stage === 'Oitavas' ? 3 : 1;
    return row(stage, games, [first, first + span * DAY + 6 * HOUR], stage === 'Final' ? { venue: VENUES[MUNDIAL.finalVenue] } : {});
  });
  return { id: 'mundial', name: MUNDIAL.full, emoji: MUNDIAL.emoji, mine: !!L.mundial?.qualified[s.character.clubId], phases, note: `Nos ${MUNDIAL.host}; sede e datas simuladas.` };
}

/** Todas as competições da temporada com as datas dos mata-matas. */
export function decisionCalendar(s: GameState): CompCalendar[] {
  const L = s.league;
  const out: (CompCalendar | null)[] = [supercopa(s), copa(s), ...(L.continental ? CONT_IDS.map((c) => continental(s, c)) : []), brasileirao(s), serieB(s)];
  for (const e of ESTADUAIS) if (L.fixtures.some((f) => f.comp === 'estadual' && f.group === e.uf)) out.push(estadual(s, e.uf, e.name));
  out.push(...EURO_UEFA.map((c) => uefa(s, L, c)), ...EURO_CUPS.map((c) => euroCup(L, c)), intercontinental(s), mundial(s, L));
  return out.filter((c): c is CompCalendar => !!c);
}

/** Sedes das finais únicas da temporada e da seguinte. */
export function finalsAhead(s: GameState): FinalInfo[][] {
  const y = s.league.season;
  return [y, y + 1].map((season) =>
    (['supercopa', 'copa', 'libertadores', 'sulamericana'] as const).map((c) => {
      const info = finalInfo(c, season, s.createdAt);
      // final já marcada (saves antigos podem ter a final no estádio do clube)
      const f = season === y ? s.league.fixtures.find((x) => x.comp === c && x.stage === 'Final') : undefined;
      return f ? { ...info, venue: venueOf(f), kickoff: f.kickoff, real: info.real && !!f.venue } : info;
    }),
  );
}
