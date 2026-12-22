// Central dos campeonatos: artilharia, disciplina, resumo da rodada, zonas do regulamento e
// probabilidades (título, vaga, rebaixamento) por simulação de Monte Carlo.
import type { Fixture, LeagueState } from './types';
import { createRng, type Rng } from './rng';
import { divisionsOf, standings, type StandingRow } from './league';

export type HubComp = 'brasileirao' | 'serie-b' | 'estadual' | 'sub20' | 'sub17' | 'fem-a1' | 'fem-a2';

export interface ZoneDef { from: number; to: number; label: string; color: string; short: string }

/** Zonas do regulamento (posição 1 = primeiro). */
export function zonesOf(comp: HubComp, n: number): ZoneDef[] {
  if (comp === 'brasileirao') return [
    { from: 1, to: 4, label: 'Libertadores (fase de grupos)', short: 'LIB', color: 'var(--good)' },
    { from: 5, to: 8, label: 'Libertadores (vagas que sobram dos campeões)', short: 'LIB*', color: 'var(--teal, #2bb5a3)' },
    { from: 9, to: 14, label: 'Sul-Americana', short: 'SUL', color: 'var(--info, #4a9be8)' },
    { from: n - 3, to: n, label: 'Rebaixamento para a Série B', short: 'Z4', color: 'var(--bad)' },
  ];
  if (comp === 'serie-b') return [
    { from: 1, to: 2, label: 'Acesso direto à Série A', short: 'ACE', color: 'var(--good)' },
    { from: 3, to: 6, label: 'Playoff de acesso', short: 'PLA', color: 'var(--gold)' },
    { from: n - 3, to: n, label: 'Rebaixamento para a Série C', short: 'Z4', color: 'var(--bad)' },
  ];
  if (comp === 'sub20' || comp === 'sub17') return [{ from: 1, to: 8, label: 'Mata-mata (quartas, semi e final)', short: 'KO', color: 'var(--good)' }];
  if (comp === 'fem-a1') return [
    { from: 1, to: 4, label: 'Libertadores Feminina do ano seguinte', short: 'LIB', color: 'var(--good)' },
    { from: 5, to: 8, label: 'Mata-mata (quartas, semi e final)', short: 'KO', color: 'var(--teal, #2bb5a3)' },
    { from: n - 1, to: n, label: 'Rebaixamento para a A2', short: 'Z2', color: 'var(--bad)' },
  ];
  if (comp === 'fem-a2') return [{ from: 1, to: 2, label: 'Acesso à A1', short: 'ACE', color: 'var(--good)' }, { from: n - 1, to: n, label: 'Zona de risco', short: 'Z2', color: 'var(--bad)' }];
  const ko = n >= 10 ? 8 : n >= 4 ? 4 : 2;
  return [{ from: 1, to: ko, label: 'Mata-mata', short: 'KO', color: 'var(--good)' }];
}

export const zoneAt = (zones: ZoneDef[], pos: number) => zones.find((z) => pos >= z.from && pos <= z.to);

export const TIEBREAK: Record<HubComp, string[]> = {
  brasileirao: ['Pontos', 'Número de vitórias', 'Saldo de gols', 'Gols pró', 'Confronto direto', 'Menos cartões vermelhos', 'Menos cartões amarelos', 'Sorteio'],
  'serie-b': ['Pontos', 'Número de vitórias', 'Saldo de gols', 'Gols pró', 'Confronto direto', 'Menos cartões vermelhos', 'Menos cartões amarelos', 'Sorteio'],
  estadual: ['Pontos', 'Número de vitórias', 'Saldo de gols', 'Gols pró', 'Confronto direto', 'Sorteio'],
  sub20: ['Pontos', 'Número de vitórias', 'Saldo de gols', 'Gols pró', 'Sorteio'],
  sub17: ['Pontos', 'Número de vitórias', 'Saldo de gols', 'Gols pró', 'Sorteio'],
  'fem-a1': ['Pontos', 'Número de vitórias', 'Saldo de gols', 'Gols pró', 'Confronto direto', 'Sorteio'],
  'fem-a2': ['Pontos', 'Número de vitórias', 'Saldo de gols', 'Gols pró', 'Confronto direto', 'Sorteio'],
};

export const compFixtures = (L: LeagueState, comp: HubComp, uf?: string) =>
  L.fixtures.filter((f) => f.comp === comp && !f.stage && (comp !== 'estadual' || f.group === uf));

export interface ScorerRow { name: string; clubId: string; goals: number; pens: number; games: number }
export interface CardRow { name: string; clubId: string; yellow: number; red: number }

/** Artilharia e disciplina, contadas dos eventos das partidas já jogadas da fase de pontos corridos. */
export function playerBoards(L: LeagueState, comp: HubComp, uf?: string) {
  const sc: Record<string, ScorerRow> = {};
  const cd: Record<string, CardRow> = {};
  for (const f of compFixtures(L, comp, uf)) {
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
  const scorers = Object.values(sc).sort((a, b) => b.goals - a.goals || a.pens - b.pens || a.name.localeCompare(b.name));
  const cards = Object.values(cd).sort((a, b) => b.red * 3 + b.yellow - (a.red * 3 + a.yellow) || a.name.localeCompare(b.name));
  return { scorers, cards };
}

export interface RoundHighlight { icon: string; title: string; fixtureId: string }
export interface RoundSummary { round: number; of: number; fixtures: Fixture[]; highlights: RoundHighlight[]; goals: number; complete: boolean }

/** Última rodada com jogos disputados (ou a rodada em andamento) e seus destaques. */
export function roundSummary(L: LeagueState, comp: HubComp, uf?: string): RoundSummary | null {
  const all = compFixtures(L, comp, uf);
  const played = all.filter((f) => f.played);
  if (!played.length) return null;
  const round = Math.max(...played.map((f) => f.round));
  const fixtures = all.filter((f) => f.round === round).sort((a, b) => a.kickoff - b.kickoff);
  const rounds = new Set(all.map((f) => f.round)).size;
  const done = fixtures.filter((f) => f.played);
  const hl: RoundHighlight[] = [];
  const big = [...done].sort((a, b) => Math.abs(b.hg - b.ag) - Math.abs(a.hg - a.ag) || b.hg + b.ag - (a.hg + a.ag))[0];
  if (big && Math.abs(big.hg - big.ag) >= 3) hl.push({ icon: '💥', title: 'Goleada', fixtureId: big.id });
  const zebra = done.filter((f) => f.hg !== f.ag).map((f) => {
    const w = f.hg > f.ag ? f.home : f.away;
    const l = f.hg > f.ag ? f.away : f.home;
    return { f, gap: (L.strength[l] ?? 0) - (L.strength[w] ?? 0) };
  }).sort((a, b) => b.gap - a.gap)[0];
  if (zebra && zebra.gap >= 4) hl.push({ icon: '🦓', title: 'Zebra da rodada', fixtureId: zebra.f.id });
  const rich = [...done].sort((a, b) => b.hg + b.ag - (a.hg + a.ag))[0];
  if (rich && rich.hg + rich.ag >= 5 && rich.id !== big?.id) hl.push({ icon: '🎆', title: 'Jogo mais movimentado', fixtureId: rich.id });
  const red = done.find((f) => f.events.filter((e) => e.type === 'vermelho').length >= 2);
  if (red) hl.push({ icon: '🟥', title: 'Jogo quente (2+ expulsões)', fixtureId: red.id });
  return { round, of: rounds, fixtures, highlights: hl, goals: done.reduce((n, f) => n + f.hg + f.ag, 0), complete: done.length === fixtures.length };
}

export interface ChanceRow { clubId: string; title: number; top4: number; top8: number; top14: number; z4: number; up2: number; playoff: number; avgPos: number; avgPts: number }

function poisson(r: Rng, lambda: number) {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do { k++; p *= r.next(); } while (p > L && k < 12);
  return k - 1;
}

/** Simula o resto da fase de pontos corridos `runs` vezes com o mesmo modelo de força do jogo. */
export function chances(L: LeagueState, comp: 'brasileirao' | 'serie-b', runs = 300, seed = 7): ChanceRow[] {
  const clubs = comp === 'brasileirao' ? divisionsOf(L).a : divisionsOf(L).b;
  const base = Object.fromEntries(standings(L, comp).map((r) => [r.clubId, r])) as Record<string, StandingRow>;
  const left = L.fixtures.filter((f) => f.comp === comp && !f.stage && !f.played && base[f.home] && base[f.away]);
  const played = L.fixtures.filter((f) => f.comp === comp && !f.stage && f.played).length;
  const rng = createRng(seed + played * 31);
  const n = clubs.length;
  const acc: Record<string, ChanceRow> = {};
  for (const c of clubs) acc[c] = { clubId: c, title: 0, top4: 0, top8: 0, top14: 0, z4: 0, up2: 0, playoff: 0, avgPos: 0, avgPts: 0 };
  const runsN = left.length === 0 ? 1 : runs;
  for (let it = 0; it < runsN; it++) {
    const t: Record<string, { pts: number; w: number; gd: number; gf: number }> = {};
    for (const c of clubs) { const b = base[c]; t[c] = { pts: b.pts, w: b.w, gd: b.gf - b.ga, gf: b.gf }; }
    for (const f of left) {
      const diff = Math.max(-2.6, Math.min(2.6, ((L.strength[f.home] ?? 70) - (L.strength[f.away] ?? 70)) / 10));
      const hg = Math.min(7, poisson(rng, Math.exp(0.2 + 0.19 * diff + 0.17)));
      const ag = Math.min(7, poisson(rng, Math.exp(0.07 - 0.19 * diff)));
      const h = t[f.home];
      const a = t[f.away];
      h.gf += hg; a.gf += ag; h.gd += hg - ag; a.gd += ag - hg;
      if (hg > ag) { h.pts += 3; h.w++; } else if (hg < ag) { a.pts += 3; a.w++; } else { h.pts++; a.pts++; }
    }
    const order = [...clubs].sort((x, y) => t[y].pts - t[x].pts || t[y].w - t[x].w || t[y].gd - t[x].gd || t[y].gf - t[x].gf || rng.next() - 0.5);
    order.forEach((c, i) => {
      const r = acc[c];
      r.avgPos += i + 1; r.avgPts += t[c].pts;
      if (i === 0) r.title++;
      if (i < 4) r.top4++;
      if (i < 8) r.top8++;
      if (i < 14) r.top14++;
      if (i >= n - 4) r.z4++;
      if (i < 2) r.up2++;
      if (i >= 2 && i < 6) r.playoff++;
    });
  }
  return Object.values(acc).map((r) => ({
    ...r,
    title: r.title / runsN, top4: r.top4 / runsN, top8: r.top8 / runsN, top14: r.top14 / runsN,
    z4: r.z4 / runsN, up2: r.up2 / runsN, playoff: r.playoff / runsN, avgPos: r.avgPos / runsN, avgPts: r.avgPts / runsN,
  })).sort((a, b) => a.avgPos - b.avgPos);
}

/** Matemática do campeonato: já é campeão? já escapou? já está rebaixado? */
export function mathStatus(L: LeagueState, comp: 'brasileirao' | 'serie-b', clubId: string): string | null {
  const rows = standings(L, comp);
  const left = (id: string) => L.fixtures.filter((f) => f.comp === comp && !f.stage && !f.played && (f.home === id || f.away === id)).length;
  const i = rows.findIndex((r) => r.clubId === clubId);
  if (i < 0) return null;
  const me = rows[i];
  const maxMe = me.pts + 3 * left(clubId);
  const n = rows.length;
  if (i === 0 && rows.slice(1).every((r) => r.pts + 3 * left(r.clubId) < me.pts)) return 'Campeão matematicamente';
  if (i >= n - 4 && rows.filter((r) => r.clubId !== clubId && r.pts > maxMe).length >= n - 4) return 'Rebaixado matematicamente';
  if (i < n - 4 && rows.filter((r) => r.clubId !== clubId && r.pts + 3 * left(r.clubId) < me.pts).length >= 4) return 'Livre do rebaixamento';
  return null;
}
