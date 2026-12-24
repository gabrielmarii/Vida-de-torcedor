// Central dos campeonatos, parte 2: copas (chave, campanha do seu time) e a "voz" do campeonato
// (manchetes, sequências, craque da rodada). Tudo derivado dos jogos já disputados: nada novo vai ao save.
import type { Fixture, LeagueState } from './types';
import { matchWinner, standings } from './league';
import { clubById } from '../data/clubs';
import { compFixtures, playerBoards, type HubComp } from './compHub';

export type CupHub = 'copa' | 'libertadores' | 'sulamericana' | 'champions' | 'copa-sub20' | 'copa-arg' | 'copa-uru' | 'copa-fem';
export const CUP_HUBS: CupHub[] = ['copa', 'libertadores', 'sulamericana', 'champions', 'copa-sub20', 'copa-arg', 'copa-uru', 'copa-fem'];
export const CUP_NAME: Record<CupHub, string> = { copa: 'Copa do Brasil', libertadores: 'Libertadores', sulamericana: 'Sul-Americana', champions: 'Champions League', 'copa-sub20': 'Copa do Brasil Sub-20', 'copa-arg': 'Copa Argentina', 'copa-uru': 'Copa do Uruguai', 'copa-fem': 'Copa do Brasil Feminina' };
export const isCupHub = (c: string): c is CupHub => (CUP_HUBS as string[]).includes(c);

const cupFixtures = (L: LeagueState, comp: Fixture['comp']) => L.fixtures.filter((f) => f.comp === comp);

export interface Tie { stage: string; a: string; b: string; legs: Fixture[]; aggA: number; aggB: number; winner: string | null; pens: boolean }
export interface StageTies { stage: string; round: number; ties: Tie[]; done: boolean }

/** Mata-mata da copa, fase a fase (ida e volta somadas). */
export function cupTies(L: LeagueState, comp: Fixture['comp']): StageTies[] {
  const byStage = new Map<string, Map<string, Fixture[]>>();
  const roundOf = new Map<string, number>();
  for (const f of cupFixtures(L, comp)) {
    if (!f.stage) continue;
    const st = byStage.get(f.stage) ?? new Map<string, Fixture[]>();
    const key = [f.home, f.away].sort().join('|');
    st.set(key, [...(st.get(key) ?? []), f]);
    byStage.set(f.stage, st);
    roundOf.set(f.stage, Math.min(roundOf.get(f.stage) ?? 999, f.round));
  }
  const out: StageTies[] = [];
  for (const [stage, m] of byStage) {
    const ties: Tie[] = [...m.values()].map((legs) => {
      legs.sort((x, y) => x.kickoff - y.kickoff);
      const a = legs[0].home;
      const b = legs[0].away;
      let aggA = 0;
      let aggB = 0;
      for (const f of legs) { if (!f.played) continue; if (f.home === a) { aggA += f.hg; aggB += f.ag; } else { aggA += f.ag; aggB += f.hg; } }
      const all = legs.every((f) => f.played);
      const last = legs[legs.length - 1];
      let winner: string | null = null;
      if (all) winner = aggA > aggB ? a : aggB > aggA ? b : matchWinner(last);
      return { stage, a, b, legs, aggA, aggB, winner, pens: all && aggA === aggB && !!last.pens };
    });
    out.push({ stage, round: roundOf.get(stage) ?? 0, ties, done: ties.every((t) => t.winner) });
  }
  return out.sort((x, y) => x.round - y.round);
}

export interface Campaign { status: 'fora' | 'grupos' | 'vivo' | 'campeao' | 'eliminado'; label: string; next: Fixture | null; played: number }

/** Onde está o seu time na copa: grupos, mata-mata, eliminado ou campeão. */
export function myCampaign(L: LeagueState, comp: CupHub, clubId: string): Campaign {
  const mine = cupFixtures(L, comp).filter((f) => f.home === clubId || f.away === clubId).sort((x, y) => x.kickoff - y.kickoff);
  if (!mine.length) return { status: 'fora', label: `Seu time não disputa a ${CUP_NAME[comp]} nesta temporada.`, next: null, played: 0 };
  const next = mine.find((f) => !f.played) ?? null;
  const played = mine.filter((f) => f.played).length;
  const stages = cupTies(L, comp);
  const mineTies = stages.flatMap((s) => s.ties).filter((t) => t.a === clubId || t.b === clubId);
  const lastTie = mineTies[mineTies.length - 1];
  if (lastTie) {
    if (!lastTie.winner) return { status: 'vivo', label: `Na briga: ${lastTie.stage}.`, next, played };
    if (lastTie.winner === clubId) {
      const final = lastTie.stage === 'Final';
      return final ? { status: 'campeao', label: `Campeão da ${CUP_NAME[comp]}!`, next, played } : { status: 'vivo', label: `Classificado depois de ${lastTie.stage}.`, next, played };
    }
    return { status: 'eliminado', label: lastTie.stage === 'Final' ? 'Vice-campeão.' : `Eliminado em: ${lastTie.stage}.`, next, played };
  }
  const koExists = stages.length > 0;
  if (!next && koExists) return { status: 'eliminado', label: comp === 'champions' ? 'Ficou fora na fase de liga.' : 'Ficou fora na fase de grupos.', next, played };
  return { status: 'grupos', label: comp === 'champions' ? 'Na fase de liga.' : comp === 'copa' ? 'Na copa.' : 'Na fase de grupos.', next, played };
}

/** Artilharia e cartões de todas as fases da copa. */
export function cupBoards(L: LeagueState, comp: Fixture['comp']) {
  const sc: Record<string, { name: string; clubId: string; goals: number; pens: number; games: number }> = {};
  const cd: Record<string, { name: string; clubId: string; yellow: number; red: number }> = {};
  for (const f of cupFixtures(L, comp)) {
    if (!f.played) continue;
    for (const e of f.events) {
      const club = e.side === 'home' ? f.home : f.away;
      const key = `${club}|${e.player}`;
      if (e.type === 'gol' || e.type === 'penalti') {
        const r = (sc[key] ??= { name: e.player, clubId: club, goals: 0, pens: 0, games: 0 });
        r.goals++;
        if (e.type === 'penalti') r.pens++;
      } else {
        const r = (cd[key] ??= { name: e.player, clubId: club, yellow: 0, red: 0 });
        if (e.type === 'amarelo') r.yellow++; else r.red++;
      }
    }
  }
  return {
    scorers: Object.values(sc).sort((a, b) => b.goals - a.goals || a.pens - b.pens || a.name.localeCompare(b.name)),
    cards: Object.values(cd).sort((a, b) => b.red * 3 + b.yellow - (a.red * 3 + a.yellow) || a.name.localeCompare(b.name)),
  };
}

/** Último "dia" de jogos da copa (mesmo estágio e rodada). */
export function cupRound(L: LeagueState, comp: CupHub): { label: string; fixtures: Fixture[]; goals: number; complete: boolean } | null {
  const played = cupFixtures(L, comp).filter((f) => f.played);
  if (!played.length) return null;
  const last = played.reduce((m, f) => (f.kickoff > m.kickoff ? f : m));
  const fixtures = cupFixtures(L, comp).filter((f) => f.round === last.round && (f.stage ?? '') === (last.stage ?? '') && Math.abs(f.kickoff - last.kickoff) < 8 * 86_400_000).sort((a, b) => a.kickoff - b.kickoff);
  const done = fixtures.filter((f) => f.played);
  const label = last.stage ? `${last.stage}${last.leg ? ` (${last.leg === 1 ? 'ida' : 'volta'})` : ''}` : `Rodada ${last.round}${last.group ? ` • Grupo ${last.group}` : ''}`;
  return { label, fixtures, goals: done.reduce((n, f) => n + f.hg + f.ag, 0), complete: done.length === fixtures.length };
}

export interface Streak { clubId: string; unbeaten: number; winless: number; wins: number; scoring: number }

/** Sequências atuais de cada clube (invicto, sem vencer, vitórias, jogando e marcando). */
export function streaks(fixtures: Fixture[]): Record<string, Streak> {
  const out: Record<string, Streak> = {};
  const sorted = fixtures.filter((f) => f.played).sort((a, b) => a.kickoff - b.kickoff);
  for (const f of sorted) {
    for (const [club, gf, ga] of [[f.home, f.hg, f.ag], [f.away, f.ag, f.hg]] as const) {
      const s = (out[club] ??= { clubId: club, unbeaten: 0, winless: 0, wins: 0, scoring: 0 });
      if (gf > ga) { s.unbeaten++; s.wins++; s.winless = 0; } else if (gf === ga) { s.unbeaten++; s.wins = 0; s.winless++; } else { s.unbeaten = 0; s.wins = 0; s.winless++; }
      s.scoring = gf > 0 ? s.scoring + 1 : 0;
    }
  }
  return out;
}

/** Craque da rodada: quem mais balançou a rede (precisa de 2+ gols). */
export function roundStar(fixtures: Fixture[]): { name: string; clubId: string; goals: number; fixtureId: string } | null {
  let best: { name: string; clubId: string; goals: number; fixtureId: string } | null = null;
  for (const f of fixtures) {
    if (!f.played) continue;
    const c: Record<string, number> = {};
    for (const e of f.events) if (e.type === 'gol' || e.type === 'penalti') c[`${e.side}|${e.player}`] = (c[`${e.side}|${e.player}`] ?? 0) + 1;
    for (const [k, n] of Object.entries(c)) {
      if (n >= 2 && (!best || n > best.goals)) { const [side, name] = k.split('|'); best = { name, clubId: side === 'home' ? f.home : f.away, goals: n, fixtureId: f.id }; }
    }
  }
  return best;
}

export interface Headline { icon: string; text: string; tone?: 'good' | 'bad' | 'warn' }
const nm = (id: string) => clubById(id).name;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Manchetes do campeonato de pontos corridos: o que está acontecendo agora. */
export function leagueHeadlines(L: LeagueState, comp: HubComp, my: string, uf?: string): Headline[] {
  const rows = standings(L, comp, comp === 'estadual' ? uf : undefined);
  const fx = compFixtures(L, comp, uf);
  const played = fx.filter((f) => f.played);
  if (!played.length || rows.length < 2) return [{ icon: '🕐', text: 'A bola ainda não rolou. As manchetes aparecem depois da primeira rodada.' }];
  const out: Headline[] = [];
  const [first, second] = rows;
  const gap = first.pts - second.pts;
  out.push({ icon: '👑', text: gap === 0 ? `${nm(first.clubId)} e ${nm(second.clubId)} dividem a ponta com ${first.pts} pontos.` : `${nm(first.clubId)} lidera com ${first.pts} pontos, ${plural(gap, 'ponto', 'pontos')} à frente do ${nm(second.clubId)}.` });
  const { scorers } = playerBoards(L, comp, uf);
  if (scorers[0]) out.push({ icon: '⚽', text: `${scorers[0].name} (${nm(scorers[0].clubId)}) é o artilheiro com ${plural(scorers[0].goals, 'gol', 'gols')}.` });
  const atk = [...rows].filter((r) => r.p >= 3).sort((a, b) => b.gf / b.p - a.gf / a.p)[0];
  if (atk) out.push({ icon: '🔥', text: `Melhor ataque: ${nm(atk.clubId)}, ${atk.gf} gols em ${atk.p} jogos.` });
  const def = [...rows].filter((r) => r.p >= 3).sort((a, b) => a.ga / a.p - b.ga / b.p)[0];
  if (def) out.push({ icon: '🧤', text: `Melhor defesa: ${nm(def.clubId)}, só ${def.ga} gols sofridos.` });
  const st = Object.values(streaks(fx));
  const hot = st.sort((a, b) => b.unbeaten - a.unbeaten)[0];
  if (hot && hot.unbeaten >= 4) out.push({ icon: '📈', text: `${nm(hot.clubId)} está há ${hot.unbeaten} jogos sem perder.`, tone: hot.clubId === my ? 'good' : undefined });
  const cold = st.sort((a, b) => b.winless - a.winless)[0];
  if (cold && cold.winless >= 4) out.push({ icon: '📉', text: `${nm(cold.clubId)} não vence há ${cold.winless} jogos e a pressão aumenta.`, tone: cold.clubId === my ? 'bad' : 'warn' });
  const big = [...played].sort((a, b) => Math.abs(b.hg - b.ag) - Math.abs(a.hg - a.ag))[0];
  if (big && Math.abs(big.hg - big.ag) >= 4) out.push({ icon: '💥', text: `Maior goleada: ${nm(big.home)} ${big.hg} x ${big.ag} ${nm(big.away)}.` });
  const mi = rows.findIndex((r) => r.clubId === my);
  if (mi >= 0) {
    const me = rows[mi];
    const tone = mi < 4 ? 'good' : mi >= rows.length - 4 ? 'bad' : undefined;
    const ahead = mi > 0 ? rows[mi - 1] : null;
    const gapAhead = ahead ? ahead.pts - me.pts : 0;
    out.push({ icon: '🏠', tone, text: `${nm(my)} é o ${mi + 1}º com ${me.pts} pontos${ahead ? `, a ${plural(gapAhead, 'ponto', 'pontos')} do ${nm(ahead.clubId)}` : ' e quer a taça'}.` });
  }
  return out;
}

/** Manchetes de copa. */
export function cupHeadlines(L: LeagueState, comp: CupHub, my: string): Headline[] {
  const played = cupFixtures(L, comp).filter((f) => f.played);
  if (!played.length) return [{ icon: '🕐', text: `A ${CUP_NAME[comp]} ainda não começou.` }];
  const out: Headline[] = [];
  const stages = cupTies(L, comp);
  const final = stages.find((s) => s.stage === 'Final')?.ties[0];
  if (final?.winner) out.push({ icon: '🏆', text: `${nm(final.winner)} é o campeão da ${CUP_NAME[comp]}.`, tone: final.winner === my ? 'good' : undefined });
  const live = stages.filter((s) => !s.done).slice(-1)[0] ?? stages[stages.length - 1];
  if (live && !final?.winner) out.push({ icon: '🎯', text: `Fase atual: ${live.stage}, ${plural(live.ties.length, 'confronto', 'confrontos')}.` });
  const { scorers } = cupBoards(L, comp);
  if (scorers[0]) out.push({ icon: '⚽', text: `${scorers[0].name} (${nm(scorers[0].clubId)}) lidera a artilharia com ${plural(scorers[0].goals, 'gol', 'gols')}.` });
  const pk = stages.flatMap((s) => s.ties).filter((t) => t.pens).slice(-1)[0];
  if (pk) out.push({ icon: '🥅', text: `Decisão nos pênaltis: ${nm(pk.a)} x ${nm(pk.b)} (${pk.stage}).` });
  const zebra = stages.flatMap((s) => s.ties).filter((t) => t.winner).map((t) => {
    const w = t.winner!;
    const l = w === t.a ? t.b : t.a;
    return { t, w, gap: (L.strength[l] ?? 0) - (L.strength[w] ?? 0) };
  }).sort((a, b) => b.gap - a.gap)[0];
  if (zebra && zebra.gap >= 6) out.push({ icon: '🦓', text: `Zebra: ${nm(zebra.w)} eliminou o ${nm(zebra.w === zebra.t.a ? zebra.t.b : zebra.t.a)} (${zebra.t.stage}).` });
  const big = [...played].sort((a, b) => Math.abs(b.hg - b.ag) - Math.abs(a.hg - a.ag))[0];
  if (big && Math.abs(big.hg - big.ag) >= 4) out.push({ icon: '💥', text: `Maior goleada: ${nm(big.home)} ${big.hg} x ${big.ag} ${nm(big.away)}.` });
  const c = myCampaign(L, comp, my);
  if (c.status !== 'fora') out.push({ icon: '🏠', text: `${nm(my)}: ${c.label}`, tone: c.status === 'campeao' || c.status === 'vivo' ? 'good' : c.status === 'eliminado' ? 'bad' : undefined });
  return out;
}
