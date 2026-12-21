// Vida de torcedor: orçamento do mês, mala do jogo e superstições.
// Só afeta humor, estresse, energia, dinheiro e memórias: o placar NUNCA muda.
// Estado em s.fanLife (ensureFanLife cria; saves antigos migram sem trocar SAVE_VERSION).
import { clubById } from '../data/clubs';
import { weatherOf } from './climate';
import { ensureClimate } from './climateLife';
import { CAT_LABEL, charge, earn } from './finance';
import { spendHooks } from './spendHooks';
import { isClassic, isFinal } from './league';
import { clubHue, recordMemory } from './memories';
import { chatForPerson, ensurePhone, addMoment, pushMsg } from './phone';
import { shortName } from './people';
import { DAY, dateParts, mk, startOfDay } from './time';
import type { Fixture, GameState, TxCategory } from './types';
import { R, brl, clamp, notify } from './util';
import { venueOf } from './world';
import type { FamilyState } from './fanFamily';
import type { CelebrateState } from './fanCelebrate';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Estado ----------

export type BagId = 'capa' | 'casaco' | 'fone' | 'carregador' | 'bone' | 'bandeirinha' | 'cachecol';
export type CharmId = 'meia' | 'lugar' | 'pe-direito' | 'sem-penalti' | 'amuleto' | 'cumprimento';

export interface FanBudget {
  on: boolean;
  limit: number;
  cats: TxCategory[];
  streak: number;
  best: number;
  closed: { key: string; spent: number; limit: number; ok: boolean }[];
  alerts: string[];
  piggy: number;
  autoSave: boolean;
}
export interface CharmRec { n: number; v: number; e: number; d: number; win: number; cold: number; legend?: boolean; broke: number }
export interface FanLifeState {
  budget: FanBudget;
  bag: { owned: Partial<Record<BagId, boolean>>; auto: boolean; last: BagId[]; packed: Record<string, BagId[]>; forgot: Record<string, BagId[]> };
  charms: { active: CharmId[]; rec: Partial<Record<CharmId, CharmRec>>; broke: Record<string, CharmId[]>; mates: Record<string, { n: number; v: number }>; flagged: string[] };
  log: { t: number; emoji: string; text: string }[];
  family?: FamilyState;
  celebrate?: CelebrateState;
}

export function ensureFanLife(s: GameState): FanLifeState {
  if (!s.fanLife) {
    s.fanLife = {
      budget: { on: false, limit: 1200, cats: ['futebol', 'viagens', 'hospedagem'], streak: 0, best: 0, closed: [], alerts: [], piggy: 0, autoSave: true },
      bag: { owned: {}, auto: true, last: [], packed: {}, forgot: {} },
      charms: { active: [], rec: {}, broke: {}, mates: {}, flagged: [] },
      log: [],
    };
  }
  return s.fanLife;
}

export function flog(s: GameState, emoji: string, text: string) {
  const fl = ensureFanLife(s);
  fl.log.unshift({ t: s.now, emoji, text });
  if (fl.log.length > 40) fl.log.length = 40;
}

const myClub = (s: GameState) => s.character.clubId;
const myGame = (s: GameState, f: Fixture) => f.home === myClub(s) || f.away === myClub(s);

// ======================= 44. ORÇAMENTO DO MÊS =======================

export const BUDGET_CATS: TxCategory[] = ['futebol', 'viagens', 'hospedagem', 'transporte', 'alimentacao', 'compras', 'presentes', 'lazer'];
export const BUDGET_STEPS = [300, 600, 900, 1200, 1800, 2500, 4000, 6000];
const NO_COUNT: TxCategory[] = ['investimento', 'cartao', 'emprestimo', 'salario', 'renda_extra', 'rendimentos', 'negocio', 'loteria'];

/** Gasto das categorias escolhidas entre duas datas (cartão conta na compra). */
export function spendBetween(s: GameState, from: number, to: number, cats: TxCategory[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of s.finance.transactions) {
    if (t.t >= to) continue;
    if (t.t < from) break;
    if (t.amount < 0 && cats.includes(t.category) && !NO_COUNT.includes(t.category)) out[t.category] = (out[t.category] ?? 0) - t.amount;
  }
  return out;
}

const monthStart = (t: number) => { const { y, m } = dateParts(t); return mk(y, m, 1); };
const nextMonthStart = (t: number) => { const { y, m } = dateParts(t); return m === 12 ? mk(y + 1, 1, 1) : mk(y, m + 1, 1); };
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

export interface BudgetNow {
  on: boolean; limit: number; spent: number; left: number; pct: number; tone: 'ok' | 'warn' | 'bad';
  byCat: { cat: TxCategory; label: string; spent: number }[];
  games: number; perGame: number; projected: number; daysLeft: number;
}

export function budgetNow(s: GameState): BudgetNow {
  const b = ensureFanLife(s).budget;
  const by = spendBetween(s, monthStart(s.now), nextMonthStart(s.now), b.cats);
  const spent = Math.round(sum(by) * 100) / 100;
  // jogos em casa que ainda faltam no mês e ainda sem ingresso
  const end = nextMonthStart(s.now);
  const my = myClub(s);
  const games = s.league.fixtures.filter((f) => !f.played && f.home === my && f.kickoff >= s.now && f.kickoff < end && !s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')).length;
  const paid = s.finance.transactions.filter((t) => t.amount < 0 && t.category === 'futebol' && t.desc.startsWith('Ingresso')).slice(0, 5);
  const perGame = paid.length ? Math.round(paid.reduce((a, t) => a - t.amount, 0) / paid.length) : 60;
  const projected = Math.round(spent + (b.cats.includes('futebol') ? games * perGame : 0));
  const pct = b.limit > 0 ? spent / b.limit : 0;
  return {
    on: b.on, limit: b.limit, spent, left: Math.round((b.limit - spent) * 100) / 100, pct,
    tone: pct >= 1 ? 'bad' : pct >= 0.8 || projected > b.limit ? 'warn' : 'ok',
    byCat: b.cats.map((c) => ({ cat: c, label: CAT_LABEL[c] ?? c, spent: Math.round((by[c] ?? 0) * 100) / 100 })),
    games, perGame, projected, daysLeft: Math.max(0, Math.ceil((end - startOfDay(s.now)) / DAY) - 1),
  };
}

export function setFanBudget(s: GameState, d: { on?: boolean; limit?: number; autoSave?: boolean }): Res {
  const b = ensureFanLife(s).budget;
  if (d.limit != null) { if (!(d.limit >= 100 && d.limit <= 1000000)) return fail('Limite inválido.'); b.limit = Math.round(d.limit); }
  if (d.on != null) b.on = d.on;
  if (d.autoSave != null) b.autoSave = d.autoSave;
  return ok(b.on ? `Orçamento de ${brl(b.limit)} por mês ligado.` : 'Orçamento desligado.');
}

export function toggleBudgetCat(s: GameState, cat: TxCategory): Res {
  const b = ensureFanLife(s).budget;
  if (!BUDGET_CATS.includes(cat)) return fail('Categoria inválida.');
  b.cats = b.cats.includes(cat) ? b.cats.filter((c) => c !== cat) : [...b.cats, cat];
  return ok('Categorias atualizadas.');
}

/** Alerta na hora do gasto (80% e 100% do limite; 130% é "estourou feio"). */
function spendHook(s: GameState, cat: TxCategory) {
  const b = s.fanLife?.budget;
  if (!b || !b.on || !b.cats.includes(cat)) return;
  const now = budgetNow(s);
  const { y, m } = dateParts(s.now);
  const prefix = `${y}-${m}:`;
  b.alerts = b.alerts.filter((a) => a.startsWith(prefix));
  for (const [pct, key] of [[1.3, '130'], [1, '100'], [0.8, '80']] as const) {
    const id = `${prefix}${key}`;
    if (now.pct >= pct && !b.alerts.includes(id)) {
      b.alerts.push(id);
      if (pct < 1.3) b.alerts.push(`${prefix}80`);
      if (pct < 1) { notify(s, 'Orçamento de torcedor: 80% 🟡', `${brl(now.spent)} de ${brl(now.limit)}. Sobram ${brl(now.left)} até o fim do mês.`, 'alerta'); }
      else if (pct < 1.3) { s.needs.stress = clamp(s.needs.stress + 3); notify(s, 'Orçamento de torcedor estourou 🔴', `${brl(now.spent)} de ${brl(now.limit)}. O aperto aparece no estresse.`, 'perigo'); }
      else { s.needs.stress = clamp(s.needs.stress + 3); s.needs.happiness = clamp(s.needs.happiness - 2); notify(s, 'Estourou feio 💸', `${brl(now.spent)} contra ${brl(now.limit)} de limite. Segure o fim do mês.`, 'perigo'); }
      flog(s, pct < 1 ? '🟡' : '🔴', `Orçamento em ${Math.round(now.pct * 100)}% (${brl(now.spent)}).`);
      break;
    }
  }
}
spendHooks.push(spendHook);

/** A compra cabe no orçamento do mês? (null = cabe ou orçamento desligado) */
export function budgetWarning(s: GameState, amount: number, cat: TxCategory): string | null {
  const b = ensureFanLife(s).budget;
  if (!b.on || !b.cats.includes(cat)) return null;
  const now = budgetNow(s);
  if (now.spent + amount <= now.limit) return null;
  return `Passa ${brl(now.spent + amount - now.limit)} do orçamento do mês (${brl(now.limit)}).`;
}

function budgetClose(s: GameState) {
  const b = ensureFanLife(s).budget;
  const to = monthStart(s.now);
  const prevEnd = to - 1;
  const from = monthStart(prevEnd);
  const key = `${dateParts(prevEnd).y}-${dateParts(prevEnd).m}`;
  if (!b.on || b.closed.some((c) => c.key === key)) return;
  const spent = Math.round(sum(spendBetween(s, from, to, b.cats)) * 100) / 100;
  const good = spent <= b.limit;
  b.closed.unshift({ key, spent, limit: b.limit, ok: good });
  if (b.closed.length > 12) b.closed.length = 12;
  if (good) {
    b.streak += 1;
    b.best = Math.max(b.best, b.streak);
    const left = b.limit - spent;
    let saved = 0;
    if (b.autoSave && left >= 50) {
      saved = Math.min(Math.round(left), Math.max(0, Math.floor(s.finance.balance - 500)));
      if (saved > 0 && charge(s, saved, 'investimento', 'Cofrinho do torcedor').ok) b.piggy += saved; else saved = 0;
    }
    notify(s, `Mês no azul ⚽ (${b.streak} seguido${b.streak > 1 ? 's' : ''})`, `Gastou ${brl(spent)} de ${brl(b.limit)}.${saved ? ` ${brl(saved)} foram para o cofrinho do torcedor.` : ''}`, 'sucesso');
    s.needs.happiness = clamp(s.needs.happiness + 2);
    if (b.streak === 3 || b.streak === 6 || b.streak === 12) {
      s.needs.happiness = clamp(s.needs.happiness + 6);
      recordMemory(s, { key: `orcamento-${b.streak}m`, category: 'vida', art: '🐷', title: `${b.streak} meses no orçamento`, desc: `Torcer sem apertar o bolso: ${b.streak} meses seguidos dentro do limite.`, place: '', hue: clubHue(s), details: [{ label: 'Limite mensal', value: brl(b.limit) }, { label: 'Cofrinho', value: brl(b.piggy) }] });
    }
  } else {
    b.streak = 0;
    s.needs.stress = clamp(s.needs.stress + 3);
    notify(s, 'Mês estourado 💸', `Gastou ${brl(spent)} com limite de ${brl(b.limit)}. A sequência zerou.`, 'alerta');
  }
  flog(s, good ? '🟢' : '🔴', `Fechamento ${key}: ${brl(spent)} de ${brl(b.limit)}.`);
}

export function withdrawPiggy(s: GameState, amount: number): Res {
  const b = ensureFanLife(s).budget;
  const v = Math.min(b.piggy, Math.round(amount));
  if (!(v > 0)) return fail('Cofrinho vazio.');
  b.piggy -= v;
  earn(s, v, 'investimento', 'Cofrinho do torcedor (resgate)');
  return ok(`${brl(v)} voltaram para a conta.`);
}

// ======================= 45. MALA DO JOGO =======================

export const BAG: Record<BagId, { name: string; emoji: string; price: number; desc: string; climate?: 'capa' | 'casaco' }> = {
  capa: { name: 'Capa de chuva', emoji: '🧥', price: 0, desc: 'Chove no jogo e você nem liga.', climate: 'capa' },
  casaco: { name: 'Casaco', emoji: '🧣', price: 0, desc: 'Noite fria na arquibancada.', climate: 'casaco' },
  fone: { name: 'Fone com rádio', emoji: '🎧', price: 45, desc: 'Ouve a narração no estádio: alivia derrota e protege do barulho.' },
  carregador: { name: 'Carregador portátil', emoji: '🔋', price: 60, desc: 'Celular vivo para o ingresso digital e a foto do gol.' },
  bone: { name: 'Boné e protetor solar', emoji: '🧢', price: 35, desc: 'Sol de meio-dia castiga na arquibancada.' },
  bandeirinha: { name: 'Bandeirinha', emoji: '🚩', price: 30, desc: 'Balançar a bandeira dá moral na hora do gol.' },
  cachecol: { name: 'Cachecol do clube', emoji: '🧶', price: 55, desc: 'Esquenta e dá aquele visual de torcedor.' },
};
export const BAG_IDS = Object.keys(BAG) as BagId[];

export function bagOwns(s: GameState, id: BagId): boolean {
  const def = BAG[id];
  if (def.climate) return !!ensureClimate(s).owned[def.climate];
  return !!ensureFanLife(s).bag.owned[id];
}
export const ownedBag = (s: GameState) => BAG_IDS.filter((id) => bagOwns(s, id));

export function buyBagItem(s: GameState, id: BagId): Res {
  const def = BAG[id];
  if (def.climate) return fail('Compre em Clima (capa e casaco).');
  const bag = ensureFanLife(s).bag;
  if (bag.owned[id]) return fail('Você já tem.');
  const res = charge(s, def.price, 'compras', def.name);
  if (!res.ok) return fail(res.error ?? 'Saldo insuficiente.');
  bag.owned[id] = true;
  return ok(`${def.emoji} ${def.name} comprado por ${brl(def.price)}.`);
}

/** O que o jogo pede: chuva pede capa, frio pede casaco, sol forte pede boné. */
export function bagNeeds(_s: GameState, f: Fixture): { id: BagId; why: string }[] {
  const w = weatherOf(venueOf(f).cityId, f.kickoff);
  const out: { id: BagId; why: string }[] = [];
  if (w.raining) out.push({ id: 'capa', why: 'previsão de chuva' });
  if (w.cold) out.push({ id: 'casaco', why: 'noite fria' }, { id: 'cachecol', why: 'noite fria' });
  if (w.hot || (w.cond === 'sol' && w.temp >= 29)) out.push({ id: 'bone', why: 'sol forte' });
  if (isClassic(f) || isFinal(f)) out.push({ id: 'fone', why: 'jogo grande e barulhento' });
  return out;
}

export const packedFor = (s: GameState, fixtureId: string): BagId[] => ensureFanLife(s).bag.packed[fixtureId] ?? [];

export function packBag(s: GameState, fixtureId: string, ids: BagId[]): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f || f.played) return fail('Esse jogo já passou.');
  if (s.now >= f.kickoff) return fail('A bola já rolou.');
  const bag = ensureFanLife(s).bag;
  bag.packed[fixtureId] = BAG_IDS.filter((id) => ids.includes(id) && bagOwns(s, id));
  bag.last = [...bag.packed[fixtureId]];
  bag.forgot[fixtureId] = [];
  return ok(`Mala pronta com ${bag.packed[fixtureId].length} item(ns).`);
}

export function setBagAuto(s: GameState, on: boolean) { ensureFanLife(s).bag.auto = on; }

/** Manhã do jogo no estádio: arruma a mala sozinho (com 15% de esquecer cada item) ou avisa. */
function bagMorning(s: GameState) {
  const bag = ensureFanLife(s).bag;
  const today = startOfDay(s.now);
  for (const t of s.tickets) {
    if (t.status !== 'valido') continue;
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f || f.played || !myGame(s, f) || startOfDay(f.kickoff) !== today || bag.packed[f.id]) continue;
    const owned = ownedBag(s);
    if (!owned.length) continue;
    const needs = bagNeeds(s, f).filter((n) => owned.includes(n.id));
    if (bag.auto) {
      const r = R(s);
      const want = Array.from(new Set([...(bag.last.length ? bag.last : owned), ...needs.map((n) => n.id)])).filter((id) => owned.includes(id));
      const forgot = want.filter(() => r.chance(0.15));
      bag.packed[f.id] = want.filter((id) => !forgot.includes(id));
      bag.forgot[f.id] = forgot;
      if (forgot.length) notify(s, 'Mala do jogo: esqueceu algo 🎒', `Ficou em casa: ${forgot.map((id) => BAG[id].name).join(', ')}. Ainda dá tempo de arrumar em Perfil › Vida de torcedor.`, 'alerta');
    } else if (needs.length) {
      notify(s, 'Mala do jogo 🎒', `${clubById(f.home).short} x ${clubById(f.away).short} hoje: ${needs.map((n) => `${BAG[n.id].name} (${n.why})`).join(', ')}. Arrume a mala antes de sair.`, 'alerta');
    }
  }
}

function bagOnStadium(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const bag = ensureFanLife(s).bag;
  const owned = ownedBag(s);
  if (!owned.length) return;
  const packed = bag.packed[f.id] ?? (bag.auto ? owned.filter(() => R(s).chance(0.85)) : []);
  const needs = bagNeeds(s, f);
  const n = s.needs;
  const good: string[] = [];
  const bad: string[] = [];
  const has = (id: BagId) => owned.includes(id) && packed.includes(id);
  const forgot = (id: BagId) => owned.includes(id) && !packed.includes(id);
  for (const need of needs) {
    if (need.id === 'capa') {
      if (has('capa')) { n.happiness = clamp(n.happiness + 3); good.push('capa na chuva'); }
      else if (forgot('capa')) { n.energy = clamp(n.energy - 12); n.stress = clamp(n.stress + 4); bad.push('ficou ensopado sem a capa'); }
    }
    if (need.id === 'casaco') {
      if (has('casaco')) { n.happiness = clamp(n.happiness + 2); good.push('casaco no frio'); }
      else if (forgot('casaco')) { n.energy = clamp(n.energy - 8); n.stress = clamp(n.stress + 3); bad.push('passou frio sem o casaco'); }
    }
    if (need.id === 'cachecol') {
      if (has('cachecol')) { n.happiness = clamp(n.happiness + 2); good.push('cachecol aquecendo'); }
      else if (forgot('cachecol')) { n.happiness = clamp(n.happiness - 2); bad.push('sem o cachecol na noite fria'); }
    }
    if (need.id === 'bone') {
      if (has('bone')) { n.happiness = clamp(n.happiness + 1); good.push('boné e protetor'); }
      else if (forgot('bone')) { n.energy = clamp(n.energy - 8); n.stress = clamp(n.stress + 2); bad.push('torrou no sol sem boné'); }
    }
    if (need.id === 'fone') {
      if (has('fone')) { n.stress = clamp(n.stress - (result === 'D' ? 3 : 1)); good.push('fone com rádio'); }
      else if (forgot('fone')) { n.stress = clamp(n.stress + 2); bad.push('zumbido no ouvido sem o fone'); }
    }
  }
  if (has('bandeirinha')) { n.happiness = clamp(n.happiness + 2); good.push('bandeirinha no gol'); }
  else if (forgot('bandeirinha')) { n.happiness = clamp(n.happiness - 1); bad.push('sem a bandeirinha'); }
  if (has('carregador')) {
    if (result === 'V') addMoment(s, 'estadio', `Gol do ${clubById(myClub(s)).name} gravado`, venueOf(f).stadium, '📸', clubHue(s), 3);
    good.push('celular vivo');
  } else if (forgot('carregador') && R(s).chance(0.55)) {
    n.stress = clamp(n.stress + 3); bad.push('o celular morreu e a foto do gol foi embora');
  }
  if (!good.length && !bad.length) return;
  const text = [...(good.length ? [`Deu certo: ${good.join(', ')}.`] : []), ...(bad.length ? [`Sofreu: ${bad.join('; ')}.`] : [])].join(' ');
  flog(s, bad.length ? '🎒' : '✅', `${clubById(f.home).short} x ${clubById(f.away).short}: ${text}`);
  notify(s, bad.length ? 'Faltou item na mala 🎒' : 'Mala do jogo 🎒', text, bad.length ? 'alerta' : 'sucesso');
}

// ======================= 46. SUPERSTIÇÕES E AZAR =======================

export const CHARMS: Record<CharmId, { name: string; emoji: string; desc: string; needs?: 'estadio' | 'amuleto' }> = {
  meia: { name: 'Meia da sorte', emoji: '🧦', desc: 'Não lava, não troca. Foi com ela que ganhou.' },
  lugar: { name: 'Mesmo lugar na arquibancada', emoji: '💺', desc: 'Sempre o mesmo cantinho. Só vale no estádio.', needs: 'estadio' },
  'pe-direito': { name: 'Entrar com o pé direito', emoji: '🦶', desc: 'Pé direito primeiro na porta do estádio ou da sala.' },
  'sem-penalti': { name: 'Não olhar pênalti', emoji: '🙈', desc: 'Vira de costas na hora da cobrança.' },
  amuleto: { name: 'Amuleto da família', emoji: '🧿', desc: 'A lembrança do avô no bolso. Precisa ter recebido.', needs: 'amuleto' },
  cumprimento: { name: 'Cumprimentar o mesmo vizinho', emoji: '🤝', desc: 'Aperto de mão no portão, sempre com a mesma pessoa.' },
};
export const CHARM_IDS = Object.keys(CHARMS) as CharmId[];
export const MAX_CHARMS = 3;

export const hasHeirloom = (s: GameState) => { const h = s.fanLife?.family?.heirloom; return !!h && !h.passedTo; };

export function toggleCharm(s: GameState, id: CharmId): Res {
  const c = ensureFanLife(s).charms;
  if (c.active.includes(id)) { c.active = c.active.filter((x) => x !== id); return ok(`${CHARMS[id].name} aposentado.`); }
  if (CHARMS[id].needs === 'amuleto' && !hasHeirloom(s)) return fail('Você ainda não recebeu o amuleto da família.');
  if (c.active.length >= MAX_CHARMS) return fail(`Só ${MAX_CHARMS} superstições por vez: ninguém aguenta tanto ritual.`);
  c.active.push(id);
  return ok(`${CHARMS[id].emoji} ${CHARMS[id].name} valendo a partir do próximo jogo.`);
}

/** Marca (ou desmarca) que hoje você vai quebrar o ritual. */
export function breakCharm(s: GameState, fixtureId: string, id: CharmId): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f || f.played) return fail('Jogo indisponível.');
  const c = ensureFanLife(s).charms;
  const list = (c.broke[fixtureId] ??= []);
  c.broke[fixtureId] = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  return ok(list.includes(id) ? 'Ritual mantido.' : 'Ritual quebrado hoje. Vai com fé.');
}

export const charmBelief = (r?: CharmRec) => (r && r.n >= 3 ? Math.round(((r.v + r.e * 0.4) / r.n) * 100) : null);

const GUILT = ['Quebrou o ritual e olha o resultado... 😂', 'Falei que não era pra mexer na meia!', 'A culpa é sua, tá provado.'];
const RELIEF = ['Nem precisava do ritual, hein?', 'Ritual quebrado e vitória. A ciência agradece.'];

function charmsOnGame(s: GameState, f: Fixture, result: 'V' | 'E' | 'D', how: string) {
  const c = ensureFanLife(s).charms;
  const broke = c.broke[f.id] ?? [];
  const r = R(s);
  const fr = s.people.filter((p) => p.role === 'amigo' && p.affinity >= 25);
  for (const id of c.active) {
    const def = CHARMS[id];
    if (def.needs === 'estadio' && how !== 'estadio') continue;
    if (def.needs === 'amuleto' && !hasHeirloom(s)) continue;
    const rec = (c.rec[id] ??= { n: 0, v: 0, e: 0, d: 0, win: 0, cold: 0, broke: 0 });
    if (broke.includes(id)) {
      rec.broke += 1;
      if (result === 'D') {
        s.needs.stress = clamp(s.needs.stress + 5); s.needs.happiness = clamp(s.needs.happiness - 2);
        notify(s, `${def.emoji} Quebrou o ritual e perdeu`, `${def.name}: a culpa é sua (ninguém prova, mas ninguém duvida).`, 'alerta');
        if (fr.length) { ensurePhone(s); const who = r.pick(fr); pushMsg(s, chatForPerson(s, who.id), who.id, r.pick(GUILT)); }
        flog(s, '😬', `${def.name} quebrado na derrota. Culpa sua.`);
      } else if (result === 'V') {
        s.needs.happiness = clamp(s.needs.happiness + 1);
        flog(s, '🤷', `${def.name} quebrado e o time ganhou mesmo assim. ${r.pick(RELIEF)}`);
      }
      continue;
    }
    rec.n += 1;
    if (result === 'V') { rec.v += 1; rec.win += 1; rec.cold = 0; s.needs.happiness = clamp(s.needs.happiness + 1.5); }
    else if (result === 'E') { rec.e += 1; rec.cold += 1; rec.win = 0; }
    else { rec.d += 1; rec.cold += 1; rec.win = 0; s.needs.stress = clamp(s.needs.stress + 1); }
    if (rec.win >= 5 && !rec.legend) {
      rec.legend = true;
      s.needs.happiness = clamp(s.needs.happiness + 6);
      recordMemory(s, { key: `lenda:${id}`, category: 'vida', art: def.emoji, title: `${def.name} virou lenda`, desc: `Cinco vitórias seguidas com o ritual. Agora ninguém mexe nisso.`, place: venueOf(f).stadium, hue: clubHue(s), details: [{ label: 'Ritual', value: def.name }, { label: 'Retrospecto', value: `${rec.v}V ${rec.e}E ${rec.d}D` }] });
      notify(s, `${def.emoji} ${def.name} virou lenda!`, '5 vitórias seguidas praticando o ritual. Vai para as Memórias.', 'sucesso');
    }
    if (rec.cold === 4) {
      notify(s, `${def.emoji} O ritual anda azarado`, `${def.name}: 4 jogos sem vitória. Troque de superstição ou insista na fé.`, 'alerta');
      flog(s, '🥶', `${def.name} está há 4 jogos sem vencer.`);
    }
  }
  delete c.broke[f.id];
}

/** Azar e sorte de companhia: quem vai ao estádio com você e quase nunca vê vitória vira pé-frio. */
function matesOnGame(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const c = ensureFanLife(s).charms;
  const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
  if (!t) return;
  for (const pid of t.companions) {
    const p = s.people.find((x) => x.id === pid);
    if (!p) continue;
    const m = (c.mates[pid] ??= { n: 0, v: 0 });
    m.n += 1;
    if (result === 'V') m.v += 1;
    const key = `${pid}:${m.n >= 4 && m.v / m.n <= 0.25 ? 'frio' : m.n >= 4 && m.v / m.n >= 0.8 ? 'quente' : ''}`;
    if (key.endsWith(':') || c.flagged.includes(key)) continue;
    c.flagged.push(key);
    const frio = key.endsWith('frio');
    notify(s, frio ? `🥶 ${shortName(p)} é pé-frio?` : `🔥 ${shortName(p)} é pé-quente!`, frio ? `${m.v} vitória(s) em ${m.n} jogos juntos. Ninguém acredita, mas ninguém arrisca.` : `${m.v} vitórias em ${m.n} jogos juntos. Leva sempre!`, 'info');
    flog(s, frio ? '🥶' : '🔥', `${shortName(p)}: ${m.v}V em ${m.n} jogos com você.`);
  }
}

export const mateTag = (s: GameState, pid: string): 'frio' | 'quente' | null => {
  const m = s.fanLife?.charms.mates[pid];
  if (!m || m.n < 4) return null;
  return m.v / m.n <= 0.25 ? 'frio' : m.v / m.n >= 0.8 ? 'quente' : null;
};

// ======================= Ganchos =======================

/** Jogo do seu time terminou (how = como você viu). */
export function fanLifeOnFullTime(s: GameState, f: Fixture, result: 'V' | 'E' | 'D', how: string) {
  if (how === 'perdeu') return;
  ensureFanLife(s);
  charmsOnGame(s, f, result, how);
  if (how === 'estadio') { bagOnStadium(s, f, result); matesOnGame(s, f, result); }
  const bag = s.fanLife!.bag;
  delete bag.packed[f.id];
  delete bag.forgot[f.id];
}

export function fanLifeDaily(s: GameState) {
  ensureFanLife(s);
  if (dateParts(s.now).d === 1) budgetClose(s);
  bagMorning(s);
}
