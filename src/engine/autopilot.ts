// Piloto automático de vários dias: o personagem toca a vida sozinho (trabalho, comida, sono,
// contas, saúde, treino, família) enquanto o relógio pula dias, e para quando surge algo importante.
import { DAY, HOUR, MIN, dayKey, hourOf, startOfDay, weekday } from './time';
import { statusAt, step } from './sim';
import { nextMyKickoff } from './live';
import { cardHolders, payBill, payInvoice } from './finance';
import { call, leisure } from './actions';
import { active, ensureHealth, rest, teleconsult, workout } from './health';
import { isFlex } from './work';
import { setAutoWork } from './workFlex';
import { setFoodPrefs } from './food';
import { guardRun, planSoon } from './tripGuard';
import { digestSinks } from './digest';
import type { GameState, TxCategory } from './types';

export type AutoGames = 'parar' | 'simular';

export interface AutoOpts {
  /** parar = o relógio para no apito do seu time (você assiste); simular = resultado na hora. */
  games: AutoGames;
  /** treinar sozinho conforme a saúde/academia */
  train: boolean;
  /** ligar para família e amigos para as relações não esfriarem */
  social: boolean;
  /** teto de gasto diário com lazer (R$) */
  leisureCap: number;
}

export const AUTO_OPTS: AutoOpts = { games: 'parar', train: true, social: true, leisureCap: 60 };

export type StopReason = 'fim' | 'evento' | 'jogo' | 'saude' | 'dinheiro' | 'viagem';

export interface AutoSnap {
  from: number;
  balance: number;
  needs: GameState['needs'];
  perf: number | null;
  fitness: number;
  notifs: number;
  log: Record<string, number>;
}

export interface AutoStop { reason: StopReason; title: string; body: string }

export const AUTO_PRESETS = [1, 2, 3, 7, 14, 30] as const;

export function autoSnap(s: GameState): AutoSnap {
  return {
    from: s.now,
    balance: s.finance.balance,
    needs: { ...s.needs },
    perf: s.job ? s.job.performance : null,
    fitness: ensureHealth(s).fitness,
    notifs: 0,
    log: {},
  };
}

/** Contadores extras (resumo semanal/mensal) que também recebem o que a rotina faz. */
let sinks: Record<string, number>[] = [];
const bump = (snap: AutoSnap, k: string, n = 1) => {
  snap.log[k] = (snap.log[k] ?? 0) + n;
  for (const l of sinks) l[k] = (l[k] ?? 0) + n;
};
let running = false;
export const isAutoRunning = () => running;
export const setAutoSinks = (l: Record<string, number>[]) => { sinks = l; };

/** Uma rodada de decisões do personagem (no máximo uma ação por passo). */
export function autopilotDecide(s: GameState, o: AutoOpts, snap: AutoSnap) {
  setAutoSinks(digestSinks(s));
  if (s.location.transit || s.pendingEvents.length) return;
  const day = dayKey(s.now);
  const h = hourOf(s.now);
  const n = s.needs;
  const home = s.location.cityId === s.character.homeCityId;

  // Contas e faturas: pagar tudo que vence nos próximos 3 dias, uma vez ao dia.
  if (h >= 8 && !s.counters['ap-bills-' + day]) {
    s.counters['ap-bills-' + day] = 1;
    for (const b of s.finance.bills) {
      if (b.paid || b.due > s.now + 3 * DAY) continue;
      if (payBill(s, b.id).ok) bump(snap, 'contas');
    }
    for (const hd of cardHolders(s)) {
      for (const inv of hd.invoices) {
        if (inv.status !== 'fechada' || inv.due > s.now + 3 * DAY) continue;
        const left = inv.amount - inv.paid;
        if (left > 0 && s.finance.balance >= left && payInvoice(s, inv.id, left).ok) bump(snap, 'faturas');
      }
    }
  }

  const st = statusAt(s);
  if (st.status === 'trabalho' || st.status === 'sono' || st.status === 'transito') return;
  if (s.activity && s.activity.until > s.now) return;

  // Saúde: doente ou muito baixa vira teleconsulta; sem isso, repouso.
  if ((active(s).length > 0 || n.health < 45) && !s.counters['ap-med-' + day]) {
    s.counters['ap-med-' + day] = 1;
    if (teleconsult(s).ok) { bump(snap, 'consultas'); return; }
  }
  // Viagem ou jogo com ingresso chegando: nada de atividade que atrase a saída.
  const busySoon = planSoon(s, 4 * HOUR);
  if (n.health < 40 || n.energy < 22 || n.sleep < 20) {
    if (!busySoon && rest(s, 2).ok) { bump(snap, 'descansos'); return; }
  }
  if (!home || busySoon) return;

  const wd = weekday(s.now);
  const spent = s.counters['ap-spent-' + day] ?? 0;
  // Treino 3x por semana no fim da tarde
  if (o.train && h >= 18 && h < 20 && [1, 3, 5].includes(wd) && !s.counters['ap-work-' + day] && n.energy > 45 && n.satiety > 25) {
    s.counters['ap-work-' + day] = 1;
    const hl = ensureHealth(s);
    const id = hl.gym !== 'nenhuma' ? 'musculacao' : 'corrida';
    if (workout(s, id).ok || workout(s, 'funcional').ok) { bump(snap, 'treinos'); return; }
  }
  // Família e amigos: uma ligação por dia, a quem está há mais tempo sem contato
  if (o.social && h >= 19 && h < 22 && !s.counters['ap-call-' + day]) {
    s.counters['ap-call-' + day] = 1;
    const pool = s.people.filter((p) => p.role !== 'filho').sort((a, b) => a.lastContact - b.lastContact);
    const p = pool.find((x) => s.now - x.lastContact > 4 * DAY);
    if (p && call(s, p.id).ok) { bump(snap, 'ligações'); return; }
  }
  // Estresse e humor: lazer barato, respeitando o teto diário
  if (h >= 19 && h < 23 && (n.stress > 62 || n.happiness < 38) && !s.counters['ap-lazer-' + day]) {
    s.counters['ap-lazer-' + day] = 1;
    const free = s.inventory.some((i) => i.itemId === 'videogame') ? 'videogame' : 'descansar';
    const cinema = n.happiness < 30 && spent + 45 <= o.leisureCap && s.finance.balance > 1500;
    if (leisure(s, cinema ? 'cinema' : free).ok) {
      if (cinema) s.counters['ap-spent-' + day] = spent + 45;
      bump(snap, 'lazer');
    }
  }
}

/** Prepara o personagem para ficar sozinho: trabalho flexível, mercado e débito automático. */
export function autopilotPrep(s: GameState) {
  const j = s.job;
  if (j && isFlex(j) && !j.auto) setAutoWork(s, { hours: 8, start: 9 });
  setFoodPrefs(s, { autoShop: true, fallbackOut: true });
}

/**
 * Avança até `target` com o piloto ligado. Devolve por que parou.
 * Chamado em lotes pelo relógio: `budgetMs` limita o tempo gasto em cada chamada.
 */
export function autopilotAdvance(s: GameState, target: number, o: AutoOpts, snap: AutoSnap, budgetMs = 45): AutoStop | null {
  const prevAuto = s.finance.autopay;
  s.finance.autopay = true;
  running = true;
  const t0 = performance.now();
  let out: AutoStop | null = null;
  const STEP_MIN = 15 * MIN;
  while (s.now < target) {
    if (s.pendingEvents.length) {
      const e = s.pendingEvents[0];
      out = { reason: 'evento', title: e.title, body: e.body };
      break;
    }
    if (s.needs.health <= 12) { out = { reason: 'saude', title: 'Saúde em risco', body: 'A saúde do personagem está perigosamente baixa.' }; break; }
    const kick = o.games === 'parar' ? nextMyKickoff(s) : null;
    const g = guardRun(s);
    if (g) { out = { reason: 'viagem', title: g.title, body: g.body }; break; }
    autopilotDecide(s, o, snap);
    const dt = Math.min(STEP_MIN - (s.now % STEP_MIN || 0), target - s.now);
    if (kick && kick <= s.now + dt) {
      out = { reason: 'jogo', title: 'Hora do jogo!', body: 'O seu time vai entrar em campo. Dá para acompanhar ao vivo ou simular.' };
      if (kick > s.now) step(s, kick - s.now);
      break;
    }
    step(s, dt);
    if (performance.now() - t0 > budgetMs) break;
  }
  s.finance.autopay = prevAuto;
  running = false;
  return out;
}

// ---------- Resumo ----------

export interface AutoReport {
  from: number;
  to: number;
  days: number;
  stopped: AutoStop | null;
  balance: { before: number; after: number; income: number; spent: number; top: { cat: string; v: number }[] };
  needs: { k: string; before: number; after: number }[];
  games: { text: string; how: string }[];
  alerts: { title: string; kind: string }[];
  highlights: string[];
  did: { k: string; n: number }[];
  perf: number | null;
}

const CAT_NAME: Partial<Record<TxCategory, string>> = {};

const NEED_NAMES: [keyof GameState['needs'], string][] = [
  ['health', 'Saúde'], ['energy', 'Energia'], ['happiness', 'Humor'], ['stress', 'Estresse'], ['satiety', 'Fome (saciedade)'], ['sleep', 'Sono'],
];
const DID_NAMES: Record<string, string> = { contas: 'Contas pagas', faturas: 'Faturas pagas', consultas: 'Consultas', descansos: 'Descansos', treinos: 'Treinos', 'ligações': 'Ligações', lazer: 'Momentos de lazer' };

export function autoReport(s: GameState, snap: AutoSnap, stopped: AutoStop | null): AutoReport {
  const from = snap.from;
  let income = 0;
  let spent = 0;
  const cats = new Map<string, number>();
  for (const t of s.finance.transactions) {
    if (t.t < from) break;
    if (t.category === 'investimento' || t.category === 'cartao') continue;
    if (t.amount > 0) income += t.amount;
    else { spent -= t.amount; cats.set(t.category, (cats.get(t.category) ?? 0) - t.amount); }
  }
  const top = [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([cat, v]) => ({ cat: CAT_NAME[cat as TxCategory] ?? cat, v }));
  const my = s.character.clubId;
  const games: AutoReport['games'] = [];
  for (const f of s.league.fixtures) {
    if (!f.played || f.kickoff < from || (f.home !== my && f.away !== my)) continue;
    const e = s.matchLog.find((x) => x.fixtureId === f.id);
    const how = e ? ({ estadio: 'no estádio', tv: 'na TV', bar: 'no bar', radio: 'no rádio', perdeu: 'não viu' } as Record<string, string>)[e.how] ?? e.how : 'não viu';
    games.push({ text: `${f.home.toUpperCase()} ${f.hg} x ${f.ag} ${f.away.toUpperCase()}`, how });
  }
  const notifs = s.notifications.filter((x) => x.t >= from);
  const alerts = notifs.filter((x) => x.kind === 'perigo' || x.kind === 'alerta').slice(0, 8).map((x) => ({ title: x.title, kind: x.kind }));
  const highlights = notifs.filter((x) => ['sucesso', 'trabalho', 'dinheiro', 'social'].includes(x.kind)).slice(0, 8).map((x) => x.title);
  return {
    from,
    to: s.now,
    days: Math.max(0, Math.round((startOfDay(s.now) - startOfDay(from)) / DAY)),
    stopped,
    balance: { before: snap.balance, after: s.finance.balance, income, spent, top },
    needs: NEED_NAMES.map(([k, name]) => ({ k: name, before: Math.round(snap.needs[k]), after: Math.round(s.needs[k]) })),
    games,
    alerts,
    highlights,
    did: Object.entries(snap.log).map(([k, n]) => ({ k: DID_NAMES[k] ?? k, n })),
    perf: s.job && snap.perf !== null ? Math.round(s.job.performance - snap.perf) : null,
  };
}
