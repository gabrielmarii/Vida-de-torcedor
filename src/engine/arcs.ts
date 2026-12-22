// Personagens com história: arcos de amizade, amor e rivalidade em capítulos, com escolhas
// que ficam na memória de cada pessoa e voltam meses ou anos depois (ecos).
// Conteúdo em data/arcs.ts. Estado em s.arcs (ensureArcs cria; saves antigos migram sozinhos).
// sim.ts chama arcsDaily 1x/dia; events.ts chama resolveArcEvent; saga.ts e friendsCrises.ts
// registram decisões de verdade com rememberChoice.
import { ARC_SCRIPTS, scriptById, type ArcCtx, type ArcKind, type ArcOpt, type ArcScript, type ArcTone } from '../data/arcs';
import { clubById, isRival } from '../data/clubs';
import { pushEvent } from './events';
import { charge, earn } from './finance';
import { officeRival } from './media';
import { clubHue, recordMemory } from './memories';
import { shortName } from './people';
import { DAY, HOUR, MONTHS, dateParts, startOfDay } from './time';
import type { GameState, Person } from './types';
import { R, brl, clamp, uid } from './util';

export interface ArcStep { t: number; beat: string; title: string; emoji: string; mark: string; tone: ArcTone; opt: string }

export interface Arc {
  id: string;
  script: string;
  kind: ArcKind;
  personId: string;
  /** nome guardado: a pessoa pode sair da sua vida e a história fica */
  who: string;
  startedAt: number;
  nextAt: number;
  steps: ArcStep[];
  end?: { t: number; title: string; text: string; emoji: string; tone: ArcTone; cut?: boolean };
}

/** Decisão que ainda vai voltar. */
export interface Echo {
  id: string;
  at: number;
  /** quando a decisão foi tomada */
  from: number;
  personId: string;
  tone: ArcTone;
  text: string;
  mark: string;
  gain?: number;
}

export interface PersonMark { t: number; emoji: string; text: string; tone: ArcTone; echo?: boolean }

export interface ArcsState {
  born: number;
  list: Arc[];
  echoes: Echo[];
  /** linha do tempo de cada pessoa (mais recente primeiro) */
  marks: Record<string, PersonMark[]>;
  /** último evento de personagem (espaça as aparições) */
  last: number;
  echoed: number;
}

const FIRST_DAY: Record<ArcKind, number> = { amigo: 6, rival: 18, amor: 28 };
const GAP_BETWEEN = 7;
const MAX_ECHOES = 24;
const MAX_MARKS = 30;
const MAX_ARCS = 24;

export function ensureArcs(s: GameState): ArcsState {
  if (!s.arcs) s.arcs = { born: s.now, list: [], echoes: [], marks: {}, last: 0, echoed: 0 };
  return s.arcs;
}

const personOf = (s: GameState, id: string) => s.people.find((p) => p.id === id);
export const activeArc = (s: GameState, kind: ArcKind) => s.arcs?.list.find((a) => a.kind === kind && !a.end);
export const monthYear = (t: number) => { const d = dateParts(t); return `${MONTHS[d.m - 1].toLowerCase()} de ${d.y}`; };

function ctxOf(s: GameState, a: Arc, p: Person): ArcCtx {
  const f = p.gender === 'f';
  return {
    p: shortName(p), o: f ? 'a' : 'o', ele: f ? 'ela' : 'ele', me: s.character.firstName,
    club: clubById(s.character.clubId).name, their: clubById(p.clubId).name,
    had: (id) => a.steps.some((x) => x.opt === id),
  };
}

export function addMark(s: GameState, personId: string, m: Omit<PersonMark, 't'>) {
  const list = (ensureArcs(s).marks[personId] ??= []);
  list.unshift({ ...m, t: s.now });
  if (list.length > MAX_MARKS) list.length = MAX_MARKS;
}

function addEcho(s: GameState, e: Omit<Echo, 'id' | 'from'>) {
  const g = ensureArcs(s);
  if (g.echoes.length >= MAX_ECHOES) return;
  g.echoes.push({ ...e, id: uid(s, 'eco'), from: s.now });
}

/**
 * Registra uma decisão real (empréstimo, promessa, ajuda numa crise) na história da pessoa.
 * `mark` é uma ação sua no passado, em minúscula ("emprestou R$ 300"); de vez em quando ela volta.
 */
export function rememberChoice(s: GameState, personId: string | undefined, emoji: string, mark: string, tone: ArcTone) {
  const p = personId ? personOf(s, personId) : undefined;
  if (!p) return;
  addMark(s, p.id, { emoji, text: mark[0].toUpperCase() + mark.slice(1), tone });
  const r = R(s);
  const g = ensureArcs(s);
  if (g.echoes.some((e) => e.personId === p.id && e.mark === mark) || !r.chance(0.4)) return;
  const text = tone === 'bom'
    ? `No meio da conversa, ${shortName(p)} parou e disse: "Teve uma vez que você ${mark}. Eu não esqueço dessas coisas."`
    : `Num silêncio da conversa, ${shortName(p)} soltou: "Sabe o que ainda me incomoda? Aquela vez que você ${mark}."`;
  addEcho(s, { at: startOfDay(s.now) + r.int(180, 720) * DAY + 18 * HOUR, personId: p.id, tone, text, mark });
}

// ---------------- escolha de quem vive cada história ----------------

function candidate(s: GameState, kind: ArcKind): Person | undefined {
  const g = ensureArcs(s);
  const busy = new Set(g.list.filter((a) => !a.end).map((a) => a.personId));
  const free = (p: Person | undefined) => (p && !busy.has(p.id) ? p : undefined);
  if (kind === 'amor') {
    if (s.relationship.partnerId) return free(personOf(s, s.relationship.partnerId));
    return s.people.filter((p) => p.romance > 0 && p.role !== 'parceiro' && !busy.has(p.id)).sort((a, b) => b.romance - a.romance)[0];
  }
  if (kind === 'rival') {
    const my = s.character.clubId;
    return free(officeRival(s))
      ?? s.people.find((p) => !busy.has(p.id) && p.role === 'rival' && p.clubId !== my)
      ?? s.people.find((p) => !busy.has(p.id) && (p.role === 'colega' || p.role === 'conhecido' || p.role === 'amigo') && isRival(p.clubId, my));
  }
  return s.people.filter((p) => p.role === 'amigo' && !busy.has(p.id)).sort((a, b) => b.affinity - a.affinity)[0];
}

function scriptFor(s: GameState, kind: ArcKind): ArcScript | undefined {
  const partner = !!s.relationship.partnerId;
  const pool = ARC_SCRIPTS.filter((x) => x.kind === kind && (!x.stage || (x.stage === 'casal') === partner));
  const used = ensureArcs(s).list.map((a) => a.script);
  // cada história é vivida uma vez só; a paquera pode recomeçar com outra pessoa
  return pool.find((x) => !used.includes(x.id)) ?? pool.find((x) => x.stage === 'paquera');
}

function startArc(s: GameState, kind: ArcKind): Arc | undefined {
  const g = ensureArcs(s);
  const sc = scriptFor(s, kind);
  const p = sc && candidate(s, kind);
  if (!sc || !p) return undefined;
  if (g.list.some((a) => a.script === sc.id && a.personId === p.id)) return undefined;
  const a: Arc = { id: uid(s, 'arc'), script: sc.id, kind, personId: p.id, who: shortName(p), startedAt: s.now, nextAt: s.now, steps: [] };
  g.list.unshift(a);
  if (g.list.length > MAX_ARCS) g.list.length = MAX_ARCS;
  return a;
}

/** A pessoa saiu da sua vida ou o romance acabou: a história para onde estava. */
function broken(s: GameState, a: Arc): string | null {
  if (!personOf(s, a.personId)) return `${a.who} saiu da sua vida antes do fim da história.`;
  const partner = s.relationship.partnerId;
  if (a.kind === 'amor') {
    if (scriptById(a.script)?.stage === 'casal' ? partner !== a.personId : !!partner && partner !== a.personId) return `A história com ${a.who} terminou antes do último capítulo.`;
  }
  return null;
}

// ---------------- diário ----------------

function pushBeat(s: GameState, a: Arc) {
  const sc = scriptById(a.script)!;
  const p = personOf(s, a.personId)!;
  const b = sc.beats[a.steps.length];
  a.who = shortName(p);
  pushEvent(s, {
    title: b.title, emoji: b.emoji,
    body: b.text(ctxOf(s, a, p)),
    options: b.opts.map((o) => ({ label: o.label, action: `arco:${o.id}`, ...(o.hint || o.cost ? { hint: [o.cost ? brl(o.cost) : '', o.hint ?? ''].filter(Boolean).join(' • ') } : {}) })),
    data: { arcId: a.id, beat: b.id, personId: p.id },
  });
}

function pushEcho(s: GameState, e: Echo) {
  const good = e.tone === 'bom';
  pushEvent(s, {
    title: good ? 'Uma decisão que voltou' : 'Uma conta em aberto', emoji: good ? '✨' : '🌧️',
    body: `${e.text} Você fez essa escolha em ${monthYear(e.from)}.`,
    options: good
      ? [{ label: 'Guardar esse momento', action: 'arco-eco:guardar', hint: e.gain ? `Vira memória • ${brl(e.gain)}` : 'Vira memória' }, { label: 'Sorrir e seguir', action: 'arco-eco:seguir', ...(e.gain ? { hint: `Você recebe ${brl(e.gain)}` } : {}) }]
      : [{ label: 'Pedir desculpas', action: 'arco-eco:desculpa', hint: 'Nunca é tarde' }, { label: 'Não tocar no assunto', action: 'arco-eco:calar' }],
    data: { personId: e.personId, tone: e.tone, mark: e.mark, from: e.from, gain: e.gain ?? 0 },
  });
}

/** No máximo um acontecimento de personagem por vez, espaçado e nunca por cima de outro evento. */
export function arcsDaily(s: GameState) {
  const g = ensureArcs(s);
  for (const a of g.list) {
    if (a.end) continue;
    const why = broken(s, a);
    if (why) a.end = { t: s.now, title: 'História interrompida', text: why, emoji: '🍂', tone: 'ruim', cut: true };
  }
  if (s.pendingEvents.length || s.now - g.last < GAP_BETWEEN * DAY) return;
  const due = g.echoes.filter((e) => e.at <= s.now).sort((a, b) => a.at - b.at)[0];
  if (due) {
    g.echoes = g.echoes.filter((e) => e.id !== due.id);
    if (personOf(s, due.personId)) { g.last = s.now; g.echoed++; pushEcho(s, due); return; }
  }
  const next = g.list.filter((a) => !a.end && a.nextAt <= s.now).sort((a, b) => a.nextAt - b.nextAt)[0];
  if (next) { g.last = s.now; pushBeat(s, next); return; }
  const age = (s.now - g.born) / DAY;
  for (const kind of ['amigo', 'rival', 'amor'] as ArcKind[]) {
    if (age < FIRST_DAY[kind] || activeArc(s, kind)) continue;
    const prev = g.list.find((a) => a.kind === kind);
    if (prev?.end && s.now - prev.end.t < 60 * DAY) continue;
    const a = startArc(s, kind);
    if (a) { g.last = s.now; pushBeat(s, a); return; }
  }
}

// ---------------- escolhas ----------------

function apply(s: GameState, p: Person, o: ArcOpt) {
  p.affinity = clamp(p.affinity + (o.aff ?? 0));
  if (o.romance) p.romance = clamp(p.romance + o.romance);
  if (o.tone === 'bom') p.lastContact = s.now;
  const n = s.needs;
  if (o.happy) n.happiness = clamp(n.happiness + o.happy);
  if (o.stress) n.stress = clamp(n.stress + o.stress);
  if (o.energy) n.energy = clamp(n.energy + o.energy);
  if (o.passion) s.fan.passion = clamp(s.fan.passion + o.passion);
  if (o.rep) s.fan.reputation = clamp(s.fan.reputation + o.rep);
}

function finish(s: GameState, a: Arc, p: Person) {
  const sc = scriptById(a.script)!;
  const goods = a.steps.filter((x) => x.tone === 'bom').length;
  const e = goods * 2 > a.steps.length ? sc.good : sc.bad;
  const text = e.text(ctxOf(s, a, p));
  a.end = { t: s.now, title: e.title, text, emoji: e.emoji, tone: e.tone };
  addMark(s, p.id, { emoji: e.emoji, text: `${sc.name}: ${e.title}`, tone: e.tone });
  p.affinity = clamp(p.affinity + (e.tone === 'bom' ? 6 : -4));
  recordMemory(s, {
    key: `arco-${a.id}`, category: 'vida', title: `${sc.name}: ${e.title}`, desc: text, place: a.who, art: e.emoji, hue: clubHue(s),
    details: [{ label: 'Com', value: p.name }, ...a.steps.map((x) => ({ label: x.title, value: x.mark }))],
  });
}

export function resolveArcEvent(s: GameState, action: string, data: Record<string, string | number> | undefined): string | null {
  if (action.startsWith('arco-eco:')) return resolveEcho(s, action.slice(9), data);
  if (!action.startsWith('arco:')) return null;
  const g = ensureArcs(s);
  const a = g.list.find((x) => x.id === data?.arcId);
  const p = a && personOf(s, a.personId);
  const sc = a && scriptById(a.script);
  const b = sc?.beats[a!.steps.length];
  const o = b?.opts.find((x) => x.id === action.slice(5));
  if (!a || !p || !sc || !b || !o || a.end || b.id !== data?.beat) return 'Esse momento já passou.';
  const c = ctxOf(s, a, p);
  if (o.cost) {
    const res = charge(s, o.cost, a.kind === 'amor' ? 'presentes' : 'lazer', `${sc.name}: ${b.title}`);
    if (!res.ok) {
      a.nextAt = s.now + 5 * DAY;
      return `${res.error} ${c.p} vai tocar no assunto de novo daqui a alguns dias.`;
    }
  }
  apply(s, p, o);
  a.steps.push({ t: s.now, beat: b.id, title: b.title, emoji: b.emoji, mark: o.mark, tone: o.tone, opt: o.id });
  addMark(s, p.id, { emoji: b.emoji, text: o.mark, tone: o.tone });
  const r = R(s);
  if (o.echo) addEcho(s, { at: startOfDay(s.now) + r.int(...o.echo.days) * DAY + 18 * HOUR, personId: p.id, tone: o.echo.tone, text: o.echo.text(c), mark: o.mark, gain: o.echo.gain });
  const out = o.out(c);
  const nb = sc.beats[a.steps.length];
  if (nb) { a.nextAt = startOfDay(s.now) + r.int(...nb.gap) * DAY; return out; }
  finish(s, a, p);
  return `${out} ${a.end!.text}`;
}

function resolveEcho(s: GameState, opt: string, data: Record<string, string | number> | undefined): string {
  const p = personOf(s, String(data?.personId ?? ''));
  if (!p) return 'Esse momento já passou.';
  const from = Number(data?.from ?? s.now), mark = String(data?.mark ?? ''), gain = Number(data?.gain ?? 0);
  const name = shortName(p);
  if (gain > 0) earn(s, gain, 'outros', `Retorno de ${name}`);
  const paid = gain > 0 ? ` Caíram ${brl(gain)} na sua conta.` : '';
  const quote = `${mark[0]?.toLowerCase() ?? ''}${mark.slice(1)}`;
  if (opt === 'guardar') {
    p.affinity = clamp(p.affinity + 6); p.lastContact = s.now;
    s.needs.happiness = clamp(s.needs.happiness + 8);
    addMark(s, p.id, { emoji: '✨', text: `Lembrou de quando você ${quote}`, tone: 'bom', echo: true });
    recordMemory(s, {
      key: `eco-${p.id}-${from}`, category: 'vida', title: `${name} não esqueceu`, desc: `Em ${monthYear(from)} você ${quote}. Tempos depois, isso voltou.`, place: name, art: '✨', hue: clubHue(s),
      details: [{ label: 'Decisão', value: mark }, { label: 'Quando', value: monthYear(from) }],
    });
    return `Tem coisa que só o tempo mostra. Memória guardada.${paid}`;
  }
  if (opt === 'seguir') {
    p.affinity = clamp(p.affinity + 3); s.needs.happiness = clamp(s.needs.happiness + 4);
    addMark(s, p.id, { emoji: '✨', text: `Lembrou de quando você ${quote}`, tone: 'bom', echo: true });
    return `Vocês sorriram e a conversa seguiu.${paid}`;
  }
  if (opt === 'desculpa') {
    p.affinity = clamp(p.affinity + 7); p.lastContact = s.now;
    const b = s.friends?.bonds[p.id];
    if (b) { b.grudge = clamp(b.grudge - 15); b.trust = clamp(b.trust + 5); }
    s.needs.stress = clamp(s.needs.stress - 4);
    addMark(s, p.id, { emoji: '🕊️', text: 'Pediu desculpas por algo antigo', tone: 'bom', echo: true });
    return `${name} demorou para responder. "Obrigado por falar. Eu precisava ouvir isso."`.replace('Obrigado', p.gender === 'f' ? 'Obrigada' : 'Obrigado');
  }
  p.affinity = clamp(p.affinity - 5);
  s.needs.stress = clamp(s.needs.stress + 3);
  addMark(s, p.id, { emoji: '🌧️', text: 'Deixou uma mágoa antiga sem resposta', tone: 'ruim', echo: true });
  return `O assunto passou, a mágoa não. ${name} foi embora mais cedo.`;
}

/** História de vocês, da mais recente para a mais antiga. */
export const marksOf = (s: GameState, personId: string): PersonMark[] => s.arcs?.marks[personId] ?? [];

/** Resumo para a UI (somente leitura). */
export function arcsView(s: GameState) {
  const list = s.arcs?.list ?? [];
  return { active: list.filter((a) => !a.end), ended: list.filter((a) => a.end), waiting: s.arcs?.echoes.length ?? 0, echoed: s.arcs?.echoed ?? 0 };
}

