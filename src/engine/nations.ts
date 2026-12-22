// Copas de seleções: Copa do Mundo, Copa do Mundo Feminina, Copa América e o
// futebol olímpico (masculino e feminino). O jogador é só torcedor: o Brasil
// entra sozinho na sua TV, dá para comprar ingresso e viajar para a sede.
// Calendário e sedes seguem o oficial quando confirmado (data/nations.ts);
// classificados, sorteio, elencos e resultados são SIMULADOS.

import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { FIRST_F, LAST } from '../data/names';
import {
  BRA_F, BRA_M, CUPS, CUP_ORDER, EDITIONS, NATION_CLUBS, editionOf, editionsIn, isBrazilTeam, isSelId, nationId, nationInfo, nationLabel,
  type CupId, type Edition, type StageDate,
} from '../data/nations';
import { addNews, generateSquad, koFixture, matchWinner, roundRobin, type StandingRow } from './league';
import { createRng, hashSeed } from './rng';
import { DAY, HOUR, mk, startOfDay } from './time';
import { newEuroDraft, type EuroDraft } from './eurotrip';
import { cupTeams, ensureSeletivas } from './seletivas';
import { venueOf } from './world';
import type { Fixture, GameState, LeagueState, NationCupState } from './types';
import { notify } from './util';

export const BRA_TV = ['Globo', 'SporTV', 'CazéTV'];
const OTHER_TV = ['SporTV', 'CazéTV'];
/** Marcação automática para antes do teto de 12, para sobrar espaço para o que você escolher. */
const MAX_AUTO_PICKS = 10;

export const cupGender = (cup: CupId) => CUPS[cup].gender;
const teamIds = (L: LeagueState, ed: Edition) => cupTeams(L, ed).map((c) => nationId(c, cupGender(ed.cup)));
export const braOf = (cup: CupId) => (cupGender(cup) === 'f' ? BRA_F : BRA_M);

const start = (ed: Edition) => mk(ed.year, ed.groupStart[0], ed.groupStart[1]);
const dayOf = (year: number, d: [number, number]) => mk(year, d[0], d[1]);

// ---------- Seleções como clubes ----------

/** Força, elenco e técnico das seleções (criados uma vez; feminino com nomes femininos). */
export function ensureNationTeams(s: GameState) {
  const L = s.league;
  if (L.nationsInit && NATION_CLUBS.every((c) => L.strength[c.id] != null && L.squads[c.id])) return;
  for (const c of NATION_CLUBS) {
    if (L.strength[c.id] != null && L.squads[c.id]) continue;
    const rng = createRng(hashSeed('selecao', c.id, s.createdAt));
    const base = c.strength + rng.int(-2, 2);
    const known = L.strength[c.id] != null;
    L.strength[c.id] ??= base;
    const squad = generateSquad(c.id, L.strength[c.id], s.createdAt);
    if (c.id.endsWith('-f')) for (const p of squad) p.name = `${rng.pick(FIRST_F)} ${rng.pick(LAST)}`;
    L.squads[c.id] = squad;
    if (known) continue; // só o elenco faltava (ele não vai no save)
    L.coaches[c.id] = `${rng.pick(c.id.endsWith('-f') ? FIRST_F : ['Carlos', 'Marcelo', 'Fernando', 'Luis', 'Jorge', 'Rafael', 'Antonio'])} ${rng.pick(LAST)}`;
    L.presidents[c.id] = `${rng.pick(['Carlos', 'Edson', 'Ricardo', 'Pedro'])} ${rng.pick(LAST)}`;
    L.boardApproval[c.id] = rng.int(55, 85);
  }
  L.nationsInit = true;
}

// ---------- Sorteio e tabela de grupos ----------

const GROUP_LETTERS = 'ABCDEFGHIJKL'.split('');

function draw(L: LeagueState, ed: Edition, seed: number): Record<string, string[]> {
  if (ed.draw) return Object.fromEntries(Object.entries(ed.draw).map(([g, t]) => [g, t.map((c) => nationId(c, cupGender(ed.cup)))]));
  const teams = teamIds(L, ed);
  const rng = createRng(hashSeed('sorteio-selecoes', ed.cup, ed.year, seed));
  const rank = (id: string) => (L.strength[id] ?? clubById(id).strength) + (isBrazilTeam(id) || id === teams[0] ? 100 : 0);
  const ranked = [...teams].sort((a, b) => rank(b) - rank(a));
  const letters = GROUP_LETTERS.slice(0, ed.groups);
  const groups: Record<string, string[]> = Object.fromEntries(letters.map((g) => [g, [] as string[]]));
  const confed = (id: string) => nationInfo(id)!.confed;
  const total: Record<string, number> = {};
  for (const id of teams) total[confed(id)] = (total[confed(id)] ?? 0) + 1;
  for (let pot = 0; pot < 4; pot++) {
    const list = ranked.slice(pot * ed.groups, pot * ed.groups + ed.groups);
    for (let i = list.length - 1; i > 0; i--) { const j = rng.int(0, i); [list[i], list[j]] = [list[j], list[i]]; }
    for (const id of list) {
      const open = letters.filter((g) => groups[g].length === pot);
      const limit = Math.ceil(total[confed(id)] / ed.groups);
      const fits = open.filter((g) => groups[g].filter((x) => confed(x) === confed(id)).length < limit);
      groups[(fits.length ? fits : open)[0]].push(id);
    }
  }
  return groups;
}

export function groupTable(L: LeagueState, cup: CupId, group: string): StandingRow[] {
  const st = L.nations?.[cup];
  const rows: Record<string, StandingRow> = {};
  for (const id of st?.groups[group] ?? []) rows[id] = { clubId: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
  const played = L.fixtures.filter((f) => f.comp === 'selecoes' && f.cup === cup && !f.stage && f.played && f.group === group && rows[f.home] && rows[f.away]).sort((a, b) => a.kickoff - b.kickoff);
  for (const f of played) {
    const h = rows[f.home], a = rows[f.away];
    h.p++; a.p++; h.gf += f.hg; h.ga += f.ag; a.gf += f.ag; a.ga += f.hg;
    if (f.hg > f.ag) { h.w++; a.l++; h.pts += 3; h.form.push('V'); a.form.push('D'); }
    else if (f.hg < f.ag) { a.w++; h.l++; a.pts += 3; a.form.push('V'); h.form.push('D'); }
    else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('E'); a.form.push('E'); }
  }
  return Object.values(rows).map((r) => ({ ...r, form: r.form.slice(-5) })).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || y.w - x.w);
}

// ---------- Calendário ----------

export const tvFor = (home: string, away: string, final = false) => (isBrazilTeam(home) || isBrazilTeam(away) || final ? BRA_TV : OTHER_TV);

export function autoPickBrazil(s: GameState, list: Fixture[]) {
  const picks = (s.tvPicks ??= []);
  // Mundiais de base ficam para você marcar
  for (const f of list) if (!f.cup?.startsWith('mundial-sub') && (isBrazilTeam(f.home) || isBrazilTeam(f.away)) && !f.played && picks.length < MAX_AUTO_PICKS && !picks.includes(f.id)) picks.push(f.id);
}

/** Cria a edição da temporada (sorteio dos grupos e os jogos da fase de grupos). */
export function nationsSetup(s: GameState, ed: Edition) {
  const L = s.league;
  ensureNationTeams(s);
  L.fixtures = L.fixtures.filter((f) => !(f.comp === 'selecoes' && f.cup === ed.cup));
  const groups = draw(L, ed, s.createdAt);
  (L.nations ??= {})[ed.cup] = { year: ed.year, teams: teamIds(L, ed), groups };
  const rng = createRng(hashSeed('jogos-selecoes', ed.cup, ed.year, s.createdAt));
  const t0 = start(ed);
  const letters = Object.keys(groups);
  const perRound = letters.length * 2;
  const baseDays = Math.floor(ed.groupDays / 3);
  const created: Fixture[] = [];
  const used: Record<number, number> = {};
  const rounds = letters.map((g) => roundRobin(rng, groups[g]));
  let vi = 0;
  for (let r = 0; r < 3; r++) {
    const span = r === 2 ? ed.groupDays - 2 * baseDays : baseDays;
    const from = r * baseDays;
    let i = 0;
    letters.forEach((g, gi) => {
      rounds[gi][r].forEach(([home, away]) => {
        const day = from + Math.floor((i * span) / perRound);
        const slot = (used[day] = (used[day] ?? -1) + 1) % ed.groupHours.length;
        created.push({
          id: `SEL-${ed.cup}-${ed.year}-${g}-${r + 1}-${home}`, comp: 'selecoes', cup: ed.cup, group: g, round: r + 1, home, away,
          kickoff: t0 + day * DAY + ed.groupHours[slot] * HOUR, venue: ed.venues[vi++ % ed.venues.length], played: false, hg: 0, ag: 0, events: [], broadcast: tvFor(home, away),
        });
        i++;
      });
    });
  }
  L.fixtures.push(...created);
  autoPickBrazil(s, created);
  const bra = braOf(ed.cup);
  const gBra = letters.find((g) => groups[g].includes(bra));
  addNews(s, null, `Sorteio da ${ed.title}`, `${letters.map((g) => `Grupo ${g}: ${groups[g].map((t) => clubById(t).short).join(', ')}`).join(' • ')}.`, 'geral');
  if (gBra) {
    const adv = groups[gBra].filter((t) => t !== bra).map(nationLabel).join(', ');
    notify(s, `${CUPS[ed.cup].emoji} Sorteio: ${ed.title}`, `${nationLabel(bra)} caiu no Grupo ${gBra}, com ${adv}. ${ed.cup.startsWith('mundial-sub') ? 'Marque na TV os que quiser ver.' : 'Os jogos do Brasil já estão na sua TV.'}`, 'jogo');
  } else if (ed.teams.includes('BRA')) {
    notify(s, `${CUPS[ed.cup].emoji} ${ed.title} sem o Brasil`, 'A seleção não se classificou nas Eliminatórias. É a primeira vez na história.', 'perigo');
  }
}

/** Cria as edições do ano que ainda não foram sorteadas (início da temporada, save antigo). */
export function ensureNations(s: GameState) {
  const L = s.league;
  ensureNationTeams(s);
  for (const ed of editionsIn(L.season)) {
    const st = L.nations?.[ed.cup];
    if (st && st.year === ed.year) continue;
    if (s.now < start(ed) - 12 * HOUR) nationsSetup(s, ed);
  }
  ensureSeletivas(s);
}

// ---------- Mata-mata ----------

function bracketOrder(n: number): number[] {
  let o = [1, 2];
  while (o.length < n) { const m = o.length * 2; o = o.flatMap((x) => [x, m + 1 - x]); }
  return o;
}

const stageGames = (L: LeagueState, cup: CupId, stage: string) =>
  L.fixtures.filter((f) => f.comp === 'selecoes' && f.cup === cup && f.stage === stage).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
const editionFor = (L: LeagueState, cup: CupId) => { const y = L.nations?.[cup]?.year; return y ? editionOf(cup, y) : undefined; };

function stageVenue(ed: Edition, stage: string, i: number, offset: number) {
  const olympic = ed.cup === 'olimp-m' || ed.cup === 'olimp-f';
  if (stage === 'Final' || stage === 'Disputa do 3º lugar' || (stage === 'Semifinal' && olympic)) return ed.finalVenue;
  if (stage === 'Semifinal') return i % 2 === 0 ? ed.finalVenue : ed.venues[1 % ed.venues.length];
  return ed.venues[(offset + i) % ed.venues.length];
}

function addStage(s: GameState, ed: Edition, spec: StageDate, pairs: [string, string][]) {
  const day = dayOf(ed.year, spec.day);
  const idx = ed.ko.indexOf(spec);
  const out: Fixture[] = [];
  pairs.forEach(([home, away], i) => {
    const final = spec.stage === 'Final';
    out.push(koFixture(s, 'selecoes', `SEL-${ed.cup}-${ed.year}-K${idx}-${String(i).padStart(2, '0')}`, spec.stage, 10 + idx, home, away,
      day + Math.floor(i / spec.perDay) * DAY + spec.hours[i % spec.perDay] * HOUR, { cup: ed.cup, venue: stageVenue(ed, spec.stage, i, idx), broadcast: tvFor(home, away, final) }));
  });
  autoPickBrazil(s, out);
  return out;
}

function firstKnockout(s: GameState, ed: Edition) {
  const L = s.league;
  const st = L.nations![ed.cup]!;
  const winners: StandingRow[] = [], seconds: StandingRow[] = [], thirds: StandingRow[] = [];
  const groupOf: Record<string, string> = {};
  for (const g of Object.keys(st.groups)) {
    const t = groupTable(L, ed.cup, g);
    winners.push(t[0]); seconds.push(t[1]); if (t[2]) thirds.push(t[2]);
    for (const r of t) groupOf[r.clubId] = g;
  }
  const rk = (a: StandingRow, b: StandingRow) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || b.w - a.w;
  const seeds = [...winners.sort(rk), ...seconds.sort(rk), ...thirds.sort(rk).slice(0, ed.thirds)].map((r) => r.clubId);
  const order = bracketOrder(seeds.length);
  const pairs: [string, string][] = [];
  for (let k = 0; k < order.length; k += 2) pairs.push([seeds[order[k] - 1], seeds[order[k + 1] - 1]]);
  // mesmo grupo não se cruza de cara: troca o adversário com o de outro jogo
  pairs.forEach((p, k) => {
    if (groupOf[p[0]] !== groupOf[p[1]]) return;
    for (let j = 0; j < pairs.length; j++) {
      if (j === k) continue;
      const q = pairs[j];
      if (groupOf[p[0]] !== groupOf[q[1]] && groupOf[q[0]] !== groupOf[p[1]]) { const t = p[1]; p[1] = q[1]; q[1] = t; return; }
    }
  });
  const stage = ed.ko[0];
  addStage(s, ed, stage, pairs);
  addNews(s, null, `${ed.title}: ${stage.stage.toLowerCase()} definidas`, pairs.map(([a, b]) => `${clubById(a).short} x ${clubById(b).short}`).join(' • '), 'geral');
  const bra = braOf(ed.cup);
  if (seeds.includes(bra)) {
    const f = L.fixtures.find((x) => x.cup === ed.cup && x.stage === stage.stage && (x.home === bra || x.away === bra))!;
    notify(s, `${CUPS[ed.cup].emoji} Brasil nas ${stage.stage.toLowerCase()}`, `${nationLabel(f.home)} x ${nationLabel(f.away)}. Jogo marcado na sua TV.`, 'jogo');
  } else if (st.teams.includes(bra)) {
    notify(s, `${CUPS[ed.cup].emoji} Brasil eliminado na fase de grupos`, `${ed.title}: o Brasil não passou da primeira fase.`, 'perigo');
  }
}

/** Avança a copa quando acaba cada fase (chamado todo dia). */
export function progressNations(s: GameState) {
  const L = s.league;
  for (const cup of CUP_ORDER) {
    const ed = editionFor(L, cup);
    if (!ed || ed.year !== L.nations![cup]!.year) continue;
    const games = L.fixtures.filter((f) => f.comp === 'selecoes' && f.cup === cup);
    if (!games.length || games.some((f) => !f.played)) continue;
    const doneIdx = ed.ko.map((k, i) => (games.some((f) => f.stage === k.stage) ? i : -1)).filter((i) => i >= 0);
    if (!doneIdx.length) { firstKnockout(s, ed); continue; }
    const last = ed.ko[Math.max(...doneIdx)];
    if (last.stage === 'Final') continue;
    const w = stageGames(L, cup, last.stage).map((f) => matchWinner(f)!);
    const lastBra = stageGames(L, cup, last.stage).find((f) => f.home === braOf(cup) || f.away === braOf(cup));
    if (lastBra && matchWinner(lastBra) !== braOf(cup)) {
      const other = lastBra.home === braOf(cup) ? lastBra.away : lastBra.home;
      if (last.stage !== 'Semifinal') notify(s, `${CUPS[cup].emoji} Brasil eliminado`, `${nationLabel(braOf(cup))} caiu nas ${last.stage.toLowerCase()} da ${ed.title}, para ${nationLabel(other)}.`, 'perigo');
    }
    if (last.stage === 'Semifinal') {
      const sf = stageGames(L, cup, 'Semifinal');
      const losers = sf.map((f) => (matchWinner(f) === f.home ? f.away : f.home));
      const third = ed.ko.find((k) => k.stage === 'Disputa do 3º lugar')!;
      const fin = ed.ko.find((k) => k.stage === 'Final')!;
      addStage(s, ed, third, [[losers[0], losers[1]]]);
      addStage(s, ed, fin, [[w[0], w[1]]]);
      addNews(s, null, `${ed.title}: ${nationLabel(w[0])} x ${nationLabel(w[1])} na final`, `Decisão em ${new Date(dayOf(ed.year, fin.day)).toISOString().slice(8, 10)}/${String(fin.day[0]).padStart(2, '0')}, no ${cupVenueName(ed.finalVenue)}.`, 'geral');
      if (w.includes(braOf(cup))) notify(s, `${CUPS[cup].emoji} Brasil na final!`, `${ed.title}: o Brasil chegou à decisão. O jogo já está na sua TV.`, 'sucesso');
      continue;
    }
    const next = ed.ko[Math.max(...doneIdx) + 1];
    const pairs: [string, string][] = [];
    for (let i = 0; i < w.length; i += 2) pairs.push([w[i], w[i + 1]]);
    addStage(s, ed, next, pairs);
    addNews(s, null, `${ed.title}: ${next.stage.toLowerCase()} definidas`, pairs.map(([a, b]) => `${clubById(a).short} x ${clubById(b).short}`).join(' • '), 'geral');
  }
}

const cupVenueName = (id: string) => venueOf({ home: '', venue: id }).stadium;

// ---------- Resultados ----------

const finalOf = (L: LeagueState, cup: CupId) => L.fixtures.find((f) => f.comp === 'selecoes' && f.cup === cup && f.stage === 'Final');
const thirdOf = (L: LeagueState, cup: CupId) => L.fixtures.find((f) => f.comp === 'selecoes' && f.cup === cup && f.stage === 'Disputa do 3º lugar');

export function cupChampion(L: LeagueState, cup: CupId): string | null {
  const f = finalOf(L, cup);
  return f?.played ? matchWinner(f) : null;
}
export function cupVice(L: LeagueState, cup: CupId): string | null {
  const f = finalOf(L, cup);
  return f?.played ? (matchWinner(f) === f.home ? f.away : f.home) : null;
}

/** Campanha de uma seleção na edição atual (null = não joga). */
export function cupRun(L: LeagueState, cup: CupId, team: string): string | null {
  const st = L.nations?.[cup];
  if (!st || !st.teams.includes(team)) return null;
  if (cupChampion(L, cup) === team) return 'Campeã' + (cupGender(cup) === 'f' ? '' : 'o');
  if (cupVice(L, cup) === team) return 'Vice-campeão';
  const third = thirdOf(L, cup);
  if (third?.played) { if (matchWinner(third) === team) return '3º lugar'; if (third.home === team || third.away === team) return '4º lugar'; }
  const ko = L.fixtures.filter((f) => f.comp === 'selecoes' && f.cup === cup && f.stage && f.stage !== 'Disputa do 3º lugar' && (f.home === team || f.away === team)).sort((a, b) => b.round - a.round)[0];
  if (ko) return ko.played && matchWinner(ko) !== team ? `Eliminado: ${ko.stage}` : ko.stage!;
  const groupDone = L.fixtures.filter((f) => f.comp === 'selecoes' && f.cup === cup && !f.stage && (f.home === team || f.away === team)).every((f) => f.played);
  return groupDone ? 'Eliminado: fase de grupos' : 'Fase de grupos';
}

/** Fim da temporada: guarda campeão e vice, registra os títulos do Brasil e apaga a edição. */
export function nationsClose(s: GameState) {
  const L = s.league;
  for (const cup of CUP_ORDER) {
    const st = L.nations?.[cup];
    if (!st || st.year !== L.season) continue;
    const champ = cupChampion(L, cup);
    if (!champ) continue;
    const ed = editionOf(cup, st.year)!;
    const bra = braOf(cup);
    const third = thirdOf(L, cup);
    (L.nationsHistory ??= []).unshift({ cup, year: st.year, champion: champ, vice: cupVice(L, cup)!, third: third?.played ? matchWinner(third) ?? undefined : undefined, bra: cupRun(L, cup, bra) });
    if (champ === bra) {
      (L.titles[bra] ??= []).push(`${CUPS[cup].titleName} ${st.year}`);
      addNews(s, null, `${nationLabel(bra)} é campeão: ${ed.title}!`, `A seleção brasileira levantou a taça. Título na sua Estante.`, 'titulo');
    }
    delete L.nations![cup];
  }
}

/** Jogos de seleções ainda por vir (ou em andamento), do mais próximo. */
export const nationsUpcoming = (L: LeagueState, cup: CupId, now: number) =>
  L.fixtures.filter((f) => f.comp === 'selecoes' && f.cup === cup && !f.played && f.kickoff > now - 2 * HOUR).sort((a, b) => a.kickoff - b.kickoff);

/** Algum jogo de seleções acontece por perto (para o fundo e a trilha da semana). */
export function cupInWeek(L: LeagueState, now: number): CupId | null {
  const f = L.fixtures.find((x) => x.comp === 'selecoes' && x.kickoff > now - 12 * HOUR && x.kickoff < now + 36 * HOUR && (!isSelId(x.cup) || isBrazilTeam(x.home) || isBrazilTeam(x.away)));
  return f?.cup ?? null;
}

/** Próxima edição de cada copa (para o calendário da tela). */
export function nextEditions(season: number) {
  return CUP_ORDER.map((cup) => EDITIONS.filter((e) => e.cup === cup && e.year >= season).sort((a, b) => a.year - b.year)[0]).filter((e): e is Edition => !!e);
}

// ---------- Pacote de viagem ----------

/** Rascunho da Eurotrip de uma parada só: chega na véspera e fica 3 noites na cidade do jogo. */
export function nationsPackageDraft(s: GameState, f: Fixture, over: Partial<EuroDraft> = {}): EuroDraft {
  const city = venueOf(f).cityId;
  return newEuroDraft(s, { start: startOfDay(f.kickoff) - DAY, stops: [{ cityId: city, nights: 3 }], modes: [], spots: 1, matches: [`sel-${f.id}`], stay: 'hotel', food: 'medio', ...over });
}

/** Pacote só para cidade de fora do Brasil, com aeroporto e jogo futuro. */
export const nationsPackageOk = (s: GameState, f: Fixture) => {
  const c = cityById(venueOf(f).cityId);
  return !f.played && f.kickoff > s.now + 2 * DAY && c.airports.length > 0 && c.country !== 'Brasil';
};

/** Reação do torcedor ao jogo do Brasil visto pela TV ou no estádio. */
export function braReaction(s: GameState, f: Fixture, watched: boolean) {
  if (f.comp !== 'selecoes' || !(isBrazilTeam(f.home) || isBrazilTeam(f.away))) return;
  const bra = f.home === BRA_M || f.home === BRA_F ? f.home : f.away;
  const w = matchWinner(f);
  const opp = nationLabel(bra === f.home ? f.away : f.home);
  const score = `${f.hg} x ${f.ag}${f.pens ? ` (pên. ${f.pens[0]}x${f.pens[1]})` : ''}`;
  const sign = w === bra ? 1 : w === null ? 0 : -1;
  const k = (watched ? 1 : 0.4) * (f.stage === 'Final' ? 2 : f.stage ? 1.4 : 1);
  s.needs.happiness = Math.max(0, Math.min(100, s.needs.happiness + sign * 5 * k + (sign === 0 ? 0.5 : 0)));
  s.needs.stress = Math.max(0, Math.min(100, s.needs.stress - sign * 3 * k));
  s.fan.passion = Math.max(0, Math.min(100, s.fan.passion + (sign > 0 ? 0.6 * k : 0.2)));
  notify(s, sign > 0 ? 'Vitória do Brasil! 🇧🇷' : sign < 0 ? 'Derrota do Brasil 😞' : 'Brasil empata', `${nationLabel(bra)} ${score} ${opp}.`, sign > 0 ? 'sucesso' : sign < 0 ? 'perigo' : 'jogo');
}

export type { NationCupState };
