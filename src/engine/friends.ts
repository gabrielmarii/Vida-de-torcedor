// Amizades profundas: cada amigo tem um laço (profundidade, confiança, mágoa,
// dívidas, piadas internas e placar da zoeira). A profundidade cresce com o
// que vocês vivem juntos (rolês, jogos, viagens, ajuda em crises) e esfria
// quando você some. O nível libera favores e traz consequências reais.

import { cityById } from '../data/cities';
import { clubById } from '../data/clubs';
import { charge, earn } from './finance';
import { ensureTalk } from './conversa';
import { clubHue, recordMemory } from './memories';
import { addMoment, chatForPerson, ensurePhone, inviteUnlessAway, pushMsg } from './phone';
import { isFamily, shortName } from './people';
import { isClassic } from './league';
import { birthdaysOn } from './social';
import { DAY, HOUR, startOfDay } from './time';
import type { Fixture, GameState, Person } from './types';
import { R, brl, clamp, notify } from './util';
import { crisisDaily } from './friendsCrises';
import { tripEvent } from './friendsEvents';

export interface Zoeira { w: number; d: number; l: number; heat: number }

export interface Bond {
  /** 0-100: quanto vocês viveram juntos. Define o nível da amizade. */
  depth: number;
  /** 0-100: confiança (favores, dívidas pagas, segredos guardados). */
  trust: number;
  /** 0-100: mágoa guardada (furos, calotes, brigas). Trava o crescimento. */
  grudge: number;
  hangouts: number;
  games: number;
  trips: number;
  helped: number;
  last: number;
  since: number;
  level: number;
  /** o que VOCÊ deve a ele(a) */
  iOwe: number;
  iOweSince: number;
  /** o que ele(a) deve a VOCÊ */
  owesMe: number;
  owesMeSince: number;
  remindedAt: number;
  defaulted?: boolean;
  jokes: string[];
  z: Zoeira;
}

export type CrisisKind = 'grana' | 'coracao' | 'carona' | 'mudanca' | 'desabafo';

export interface Crisis {
  id: string;
  personId: string;
  kind: CrisisKind;
  t: number;
  expires: number;
  amount: number;
  status: 'aberta' | 'ajudou' | 'recusou' | 'ignorada';
  chatId?: string;
  msgId?: string;
}

export interface FriendLog { t: number; emoji: string; text: string; personId?: string }

export interface FriendsState {
  bonds: Record<string, Bond>;
  crises: Crisis[];
  log: FriendLog[];
  /** galera que topou a viagem de cada jogo (fixtureId → ids) */
  crews: Record<string, string[]>;
  lastCrisis: number;
}

export interface Res { ok: boolean; msg: string }
export const ok = (msg: string): Res => ({ ok: true, msg });
export const fail = (msg: string): Res => ({ ok: false, msg });

export interface LevelDef { id: number; name: string; emoji: string; min: number; perk: string; loan: number }

export const LEVELS: LevelDef[] = [
  { id: 1, name: 'Conhecido', emoji: '🙂', min: 0, loan: 0, perk: 'Aparece nos seus convites. Ainda não empresta dinheiro.' },
  { id: 2, name: 'Colega de resenha', emoji: '🤝', min: 15, loan: 100, perk: 'Topa rolê com mais facilidade e empresta até R$ 100.' },
  { id: 3, name: 'Amigo', emoji: '😄', min: 35, loan: 300, perk: 'Empresta até R$ 300, hospeda você em viagens, convida para viajar e indica vagas.' },
  { id: 4, name: 'Amigo de fé', emoji: '🤜🤛', min: 58, loan: 800, perk: 'Empresta até R$ 800, visita você doente, chama para espairecer quando você está no limite e lembra do seu aniversário.' },
  { id: 5, name: 'Irmão de torcida', emoji: '🫂', min: 80, loan: 2000, perk: 'Empresta até R$ 2.000, aparece em qualquer aperto e faz parte das suas memórias.' },
];

export const levelDef = (lv: number) => LEVELS[Math.max(1, Math.min(5, lv)) - 1];

/** Quem entra no sistema de amizades (família e parceiro têm regras próprias). */
export const isFriendly = (p: Person) => p.role === 'amigo' || p.role === 'conhecido' || p.role === 'colega' || p.role === 'rival';

const initialDepth = (p: Person) => clamp((p.affinity - 22) * 0.9, 0, 60);

const newBond = (s: GameState, p: Person): Bond => ({
  depth: initialDepth(p), trust: clamp(30 + p.affinity / 3), grudge: 0, hangouts: 0, games: 0, trips: 0, helped: 0,
  last: p.lastContact, since: s.now, level: 1, iOwe: 0, iOweSince: 0, owesMe: 0, owesMeSince: 0, remindedAt: 0,
  jokes: [], z: { w: 0, d: 0, l: 0, heat: 0 },
});

export function ensureFriends(s: GameState): FriendsState {
  if (!s.friends || typeof s.friends !== 'object' || !s.friends.bonds) s.friends = { bonds: {}, crises: [], log: [], crews: {}, lastCrisis: 0 };
  const f = s.friends;
  f.crises ??= [];
  f.log ??= [];
  f.crews ??= {};
  f.lastCrisis ??= 0;
  // dívidas antigas do chat livre viram dívidas de verdade
  for (const k of Object.keys(s.counters)) {
    if (!k.startsWith('divida-')) continue;
    const p = s.people.find((x) => x.id === k.slice(7));
    const v = s.counters[k];
    delete s.counters[k];
    if (p && isFriendly(p) && v > 0) { const b = bondOf(s, p); b.iOwe += v; b.iOweSince = b.iOweSince || s.now; }
  }
  for (const id of Object.keys(f.bonds)) if (!s.people.some((p) => p.id === id)) delete f.bonds[id];
  return f;
}

export function bondOf(s: GameState, p: Person): Bond {
  const f = ensureFriends(s);
  const b = (f.bonds[p.id] ??= newBond(s, p));
  b.z ??= { w: 0, d: 0, l: 0, heat: 0 };
  b.jokes ??= [];
  if (!b.level) b.level = friendLevel(s, p);
  return b;
}

/** Leitura sem criar estado (a interface pode chamar à vontade). */
export function peekBond(s: GameState, p: Person): Bond {
  return s.friends?.bonds?.[p.id] ?? newBond(s, p);
}

const levelFromDepth = (d: number) => LEVELS.reduce((lv, l) => (d >= l.min ? l.id : lv), 1);

/** Nível atual: profundidade, limitado pela afinidade e pela mágoa. */
export function friendLevel(s: GameState, p: Person): number {
  const b = peekBond(s, p);
  let lv = levelFromDepth(b.depth);
  const cap = p.affinity < 22 ? 1 : p.affinity < 38 ? 2 : p.affinity < 55 ? 3 : p.affinity < 72 ? 4 : 5;
  lv = Math.min(lv, cap);
  if (b.grudge > 60) lv = Math.min(lv, 2);
  return lv;
}

/** Quanto falta para o próximo nível (0-1) e nome dele. */
export function levelProgress(s: GameState, p: Person) {
  const b = peekBond(s, p);
  const lv = friendLevel(s, p);
  const cur = levelDef(lv);
  const next = lv < 5 ? levelDef(lv + 1) : null;
  const pct = next ? clamp(((b.depth - cur.min) / (next.min - cur.min)) * 100) : 100;
  const capped = !!next && b.depth >= next.min;
  return { lv, cur, next, pct, capped };
}

export const loanLimit = (s: GameState, p: Person) => levelDef(friendLevel(s, p)).loan;

export function addLog(s: GameState, emoji: string, text: string, personId?: string) {
  const f = ensureFriends(s);
  f.log.unshift({ t: s.now, emoji, text, personId });
  if (f.log.length > 40) f.log.length = 40;
}

function afterLevelChange(s: GameState, p: Person, before: number) {
  const b = bondOf(s, p);
  const now = friendLevel(s, p);
  b.level = now;
  if (now === before) return;
  const d = levelDef(now);
  if (now > before) {
    notify(s, `Amizade subiu de nível ${d.emoji}`, `${shortName(p)} agora é "${d.name}". ${d.perk}`, 'social');
    addLog(s, d.emoji, `${shortName(p)} virou ${d.name}.`, p.id);
    if ((p.role === 'conhecido' || p.role === 'colega') && now >= 3) p.role = 'amigo';
    if (now === 5) {
      recordMemory(s, {
        key: `amizade:${p.id}:irmao`, category: 'vida', title: `${shortName(p)} virou irmão de torcida`, desc: `Depois de ${b.hangouts} rolês, ${b.games} jogos e ${b.trips} viagens juntos, a amizade com ${p.name} virou irmandade.`,
        place: cityById(s.location.cityId).name, art: '🫂', hue: clubHue(s), details: [{ label: 'Rolês', value: String(b.hangouts) }, { label: 'Jogos juntos', value: String(b.games) }, { label: 'Viagens', value: String(b.trips) }],
      });
    }
  } else {
    notify(s, 'A amizade esfriou 🥶', `${shortName(p)} agora é só "${d.name}". Chame para um rolê antes que se perca.`, 'alerta');
    addLog(s, '🥶', `${shortName(p)} esfriou para ${d.name}.`, p.id);
  }
}

/** Mexe na profundidade/confiança/mágoa e cuida de subida e queda de nível. */
export function bondGain(s: GameState, p: Person, depth: number, o: { trust?: number; grudge?: number } = {}) {
  if (!isFriendly(p)) return;
  const b = bondOf(s, p);
  const before = friendLevel(s, p);
  b.depth = clamp(depth > 0 ? b.depth + depth * (1 - b.depth / 130) * (b.grudge > 40 ? 0.5 : 1) : b.depth + depth);
  if (o.trust) b.trust = clamp(b.trust + o.trust);
  if (o.grudge) b.grudge = clamp(b.grudge + o.grudge);
  afterLevelChange(s, p, before);
}

export type SharedKind = 'role' | 'jogo' | 'viagem' | 'ajuda' | 'papo';

/** Registra algo vivido junto: sobe a profundidade de cada amigo presente. */
export function recordShared(s: GameState, ids: string[], kind: SharedKind, weight: number) {
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p || !isFriendly(p)) continue;
    const b = bondOf(s, p);
    if (kind === 'role') b.hangouts += 1;
    else if (kind === 'jogo') b.games += 1;
    else if (kind === 'viagem') b.trips += 1;
    else if (kind === 'ajuda') b.helped += 1;
    b.last = s.now;
    p.lastContact = s.now;
    bondGain(s, p, weight, { trust: kind === 'ajuda' ? 4 : 0.5 });
  }
}

/** Piada interna: história que o grupo guarda e usa nas conversas. */
export function addJoke(s: GameState, p: Person, text: string) {
  const b = bondOf(s, p);
  if (b.jokes.includes(text)) return;
  b.jokes.unshift(text);
  if (b.jokes.length > 6) b.jokes.length = 6;
  addLog(s, '😂', `Piada interna com ${shortName(p)}: ${text}`, p.id);
}

/** Bônus (ou castigo) no aceite de convites. */
export function acceptBonus(s: GameState, p: Person): number {
  if (!isFriendly(p)) return 0;
  const b = peekBond(s, p);
  return (friendLevel(s, p) - 1) * 0.04 - b.grudge / 250;
}

/** Você marcou e não apareceu: a galera guarda mágoa. */
export function standUp(s: GameState, ids: string[]) {
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (p && isFriendly(p)) bondGain(s, p, -4, { trust: -6, grudge: 8 });
  }
}

// ---------- Dívidas ----------

export function addIOwe(s: GameState, p: Person, amount: number) {
  const b = bondOf(s, p);
  if (b.iOwe <= 0) { b.iOweSince = s.now; b.remindedAt = 0; b.defaulted = false; }
  b.iOwe += amount;
}

export function addOwesMe(s: GameState, p: Person, amount: number) {
  const b = bondOf(s, p);
  if (b.owesMe <= 0) b.owesMeSince = s.now;
  b.owesMe += amount;
}

export function payDebt(s: GameState, id: string): Res {
  const p = s.people.find((x) => x.id === id);
  if (!p) return fail('Pessoa não encontrada.');
  const b = bondOf(s, p);
  if (b.iOwe <= 0) return fail(`Você não deve nada a ${shortName(p)}.`);
  const v = Math.round(b.iOwe * 100) / 100;
  const res = charge(s, v, 'outros', `Pix para ${shortName(p)} (dívida)`);
  if (!res.ok) return fail(res.error ?? 'Saldo insuficiente.');
  const late = (s.now - b.iOweSince) / DAY > 30;
  b.iOwe = 0; b.iOweSince = 0; b.defaulted = false;
  bondGain(s, p, late ? 1 : 2.5, { trust: late ? 4 : 10, grudge: late ? -6 : -12 });
  ensurePhone(s);
  pushMsg(s, chatForPerson(s, p.id), p.id, late ? `Chegou o Pix de ${brl(v)}. Antes tarde do que nunca 😅` : `Recebi os ${brl(v)}, valeu pela palavra! 🤝`);
  addLog(s, '🤝', `Você pagou ${brl(v)} a ${shortName(p)}.`, p.id);
  return ok(`Dívida de ${brl(v)} paga a ${shortName(p)}. Confiança em alta. 🤝`);
}

export type CollectOutcome = { kind: 'pago'; amount: number } | { kind: 'cedo' } | { kind: 'enrola' } | { kind: 'repetido' } | { kind: 'nada' };

/** Cobra o que um amigo te deve. Serve para o botão da tela e para o chat livre. */
export function tryCollect(s: GameState, p: Person): CollectOutcome {
  const b = bondOf(s, p);
  if (b.owesMe <= 0) return { kind: 'nada' };
  if (s.counters['cobrou-' + p.id] && s.now - s.counters['cobrou-' + p.id] < 5 * DAY) return { kind: 'repetido' };
  s.counters['cobrou-' + p.id] = s.now;
  const days = (s.now - b.owesMeSince) / DAY;
  if (days < 10) { bondGain(s, p, -1.5, { trust: -1 }); return { kind: 'cedo' }; }
  if (R(s).chance(clamp(0.35 + b.trust / 200 + (days > 30 ? 0.2 : 0), 0.2, 0.9))) {
    const v = b.owesMe;
    b.owesMe = 0; b.owesMeSince = 0; b.defaulted = false;
    earn(s, v, 'outros', `Pix de ${shortName(p)} (devolução)`);
    bondGain(s, p, 1, { trust: 3 });
    return { kind: 'pago', amount: v };
  }
  bondGain(s, p, -1, { trust: -3 });
  return { kind: 'enrola' };
}

export function collectDebt(s: GameState, id: string): Res {
  const p = s.people.find((x) => x.id === id);
  if (!p) return fail('Pessoa não encontrada.');
  const r = R(s);
  const o = tryCollect(s, p);
  if (o.kind === 'nada') return fail(`${shortName(p)} não te deve nada.`);
  if (o.kind === 'repetido') return fail('Você cobrou há pouco tempo. Espere uns dias.');
  ensurePhone(s);
  const chat = chatForPerson(s, p.id);
  pushMsg(s, chat, 'me', r.pick(['E aquele Pix, hein? 👀', 'Lembra daquela grana que te emprestei?', 'Bora acertar nossa conta? 🤝']));
  if (o.kind === 'cedo') {
    pushMsg(s, chat, p.id, 'Calma, ainda nem deu duas semanas 😅 Devolvo logo!');
    return ok('Cedo demais: ele(a) achou chato. Espere um pouco mais.');
  }
  if (o.kind === 'pago') {
    pushMsg(s, chat, p.id, `Foi mal a demora! Mandei os ${brl(o.amount)} 🙏`);
    return ok(`${shortName(p)} devolveu ${brl(o.amount)}.`);
  }
  pushMsg(s, chat, p.id, r.pick(['Tô apertado esse mês... semana que vem eu mando!', 'Ih, esqueci! Já já te passo 😬']));
  return ok(`${shortName(p)} enrolou de novo. A confiança caiu.`);
}

/** Pedir desculpas e fazer as pazes depois de uma mágoa. */
export function makeUp(s: GameState, id: string): Res {
  const p = s.people.find((x) => x.id === id);
  if (!p) return fail('Pessoa não encontrada.');
  const b = bondOf(s, p);
  if (b.grudge < 8) return fail(`${shortName(p)} não está magoado(a) com você.`);
  if (s.counters['pazes-' + id] && s.now - s.counters['pazes-' + id] < 3 * DAY) return fail('Você já tentou há pouco. Dê uns dias para esfriar.');
  s.counters['pazes-' + id] = s.now;
  ensurePhone(s);
  const chat = chatForPerson(s, id);
  const r = R(s);
  pushMsg(s, chat, 'me', r.pick(['Cara, fui um babaca. Me desculpa? Posso te pagar uma cerveja pra compensar 🍻', 'Errei feio e sei disso. Vamos conversar? 🙏']));
  if (r.chance(clamp(0.45 + b.trust / 220 - b.grudge / 300 + (p.trait === 'Pavio curto' ? -0.1 : 0.05), 0.15, 0.9))) {
    b.grudge = clamp(b.grudge - 25);
    bondGain(s, p, 1.5, { trust: 3 });
    const talk = ensureTalk(s, id);
    if ((talk.angryUntil ?? 0) > s.now) talk.angryUntil = 0;
    pushMsg(s, chat, id, r.pick(['Tá desculpado(a). Mas não vacila de novo, hein 😅', 'Beleza, vamos esquecer isso. A cerveja é por sua conta! 🍻']));
    addLog(s, '🕊️', `Você fez as pazes com ${shortName(p)}.`, id);
    return ok(`${shortName(p)} aceitou as desculpas. Mágoa -25.`);
  }
  b.grudge = clamp(b.grudge - 5);
  pushMsg(s, chat, id, r.pick(['Ainda tô chateado(a). Me dá um tempo.', 'Vou pensar... não é tão simples.']));
  return ok(`${shortName(p)} ainda está magoado(a), mas ouviu você (mágoa -5).`);
}

/** Frases de quem é próximo de verdade (usadas no chat livre). */
export function closeLines(s: GameState, p: Person): string[] {
  if (!isFriendly(p)) return [];
  const b = peekBond(s, p);
  const lv = friendLevel(s, p);
  const out: string[] = [];
  if (lv >= 4) out.push(`Fala, meu irmão! Sumiu, hein 😄`, `Opa! Tava pensando em marcar um rolê contigo`);
  if (lv >= 5) out.push('Meu parceiro de arquibancada!! 🫂 Fala comigo');
  if (b.jokes.length && lv >= 3) out.push(`Lembrei de ${b.jokes[0]} agora kkkkk`);
  return out;
}

export function friendDebts(s: GameState) {
  const out: { person: Person; iOwe: number; owesMe: number; days: number }[] = [];
  for (const p of s.people) {
    const b = s.friends?.bonds?.[p.id];
    if (!b || (b.iOwe <= 0 && b.owesMe <= 0)) continue;
    out.push({ person: p, iOwe: b.iOwe, owesMe: b.owesMe, days: Math.floor((s.now - (b.iOwe > 0 ? b.iOweSince : b.owesMeSince)) / DAY) });
  }
  return out;
}

function debtsDaily(s: GameState) {
  const r = R(s);
  for (const p of s.people) {
    const b = s.friends?.bonds?.[p.id];
    if (!b) continue;
    if (b.iOwe > 0) {
      const days = (s.now - b.iOweSince) / DAY;
      if (days >= 21 && s.now - b.remindedAt >= 10 * DAY) {
        b.remindedAt = s.now;
        ensurePhone(s);
        pushMsg(s, chatForPerson(s, p.id), p.id, `E aí, lembra dos ${brl(b.iOwe)} que te emprestei? 👀`, { replies: [{ label: `💸 Pagar ${brl(b.iOwe)}`, action: `fr:pagar:${p.id}` }, { label: '⏳ Semana que vem', action: 'fr:adiar' }] });
        notify(s, 'Cobrança de amigo 💸', `${shortName(p)} lembrou da dívida de ${brl(b.iOwe)}.`, 'dinheiro');
      }
      if (days >= 45 && !b.defaulted) {
        b.defaulted = true;
        bondGain(s, p, -8, { trust: -20, grudge: 25 });
        notify(s, 'Calote 😬', `${shortName(p)} cansou de esperar os ${brl(b.iOwe)} e ficou magoado(a).`, 'alerta');
        addLog(s, '😬', `Você passou 45 dias devendo ${brl(b.iOwe)} a ${shortName(p)}.`, p.id);
      }
    }
    if (b.owesMe > 0) {
      const days = (s.now - b.owesMeSince) / DAY;
      if (days >= 20 && r.chance(clamp(0.12 + b.trust / 400, 0.1, 0.35))) {
        if (!b.defaulted && r.chance(clamp((0.3 - b.trust / 400) * (friendLevel(s, p) >= 4 ? 0.3 : 1), 0.03, 0.3))) {
          // calote: some e fica sem graça
          b.defaulted = true;
          bondGain(s, p, -6, { trust: -10 });
          pushMsg(s, chatForPerson(s, p.id), p.id, 'Cara, tô sem condições de te pagar agora... me desculpa 😔');
          notify(s, 'Ele(a) não vai pagar? 😕', `${shortName(p)} disse que não consegue devolver os ${brl(b.owesMe)} agora.`, 'alerta');
        } else {
          const v = b.owesMe;
          b.owesMe = 0; b.owesMeSince = 0; b.defaulted = false;
          earn(s, v, 'outros', `Pix de ${shortName(p)} (devolução)`);
          pushMsg(s, chatForPerson(s, p.id), p.id, `Tá na mão os ${brl(v)}! Valeu por salvar minha pele 🙏`);
          bondGain(s, p, 3, { trust: 8 });
          notify(s, 'Dívida paga 💸', `${shortName(p)} devolveu ${brl(v)}.`, 'dinheiro');
        }
      }
    }
  }
}

// ---------- Zoeira e rivalidade ----------

export function zoeiraOf(s: GameState, p: Person): Zoeira {
  return peekBond(s, p).z;
}

/** Atualiza o placar da zoeira com os torcedores do clube que você enfrentou. */
export function zoeiraOnMatch(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const my = s.character.clubId;
  const oppId = f.home === my ? f.away : f.home;
  for (const p of s.people) {
    if (p.clubId !== oppId || p.clubId === my || p.role === 'filho') continue;
    const b = bondOf(s, p);
    if (result === 'V') b.z.w += 1; else if (result === 'D') b.z.l += 1; else b.z.d += 1;
    b.z.heat = clamp(b.z.heat + (isClassic(f) ? 8 : 4));
  }
}

export type TauntStyle = 'leve' | 'pesada' | 'meme';

export const TAUNTS: { id: TauntStyle; label: string; emoji: string; desc: string }[] = [
  { id: 'leve', label: 'Zoeira leve', emoji: '😏', desc: 'Brincadeira de amigo. Quase nunca dá problema.' },
  { id: 'pesada', label: 'Zoeira pesada', emoji: '😈', desc: 'Dói mais, rende mais reputação, mas pode acabar em briga.' },
  { id: 'meme', label: 'Meme na Fotorcida', emoji: '🤡', desc: 'Posta o meme e todo mundo vê. Rende foto e risco de exposição.' },
];

/** Provocar alguém de outro time. Uma vez por dia por pessoa. */
export function taunt(s: GameState, id: string, style: TauntStyle = 'leve'): Res {
  const p = s.people.find((x) => x.id === id);
  if (!p) return fail('Pessoa não encontrada.');
  if (p.clubId === s.character.clubId) return fail(`${shortName(p)} torce para o seu time.`);
  if (p.role === 'filho' || p.role === 'parceiro') return fail('Zoeira só com amigos, colegas e rivais. 😅');
  const key = 'zoa-' + id;
  const today = Math.floor(s.now / DAY);
  if (s.counters[key] === today) return fail('Já zoou hoje. Deixa o coitado respirar 😅');
  s.counters[key] = today;
  const r = R(s);
  ensurePhone(s);
  const chat = chatForPerson(s, id);
  const b = bondOf(s, p);
  const my = s.character.clubId;
  const club = clubById(p.clubId);
  const lastRes = (clubId: string) => {
    const f = [...s.league.fixtures].filter((x) => x.played && (x.home === clubId || x.away === clubId)).sort((a, c) => c.kickoff - a.kickoff)[0];
    if (!f) return 0;
    const gf = f.home === clubId ? f.hg : f.ag, ga = f.home === clubId ? f.ag : f.hg;
    return gf > ga ? 1 : gf < ga ? -1 : 0;
  };
  const mine = lastRes(my);
  const his = lastRes(p.clubId);
  const lines = {
    leve: [`Como anda o ${club.short}? Ainda procurando o gol? 😏`, `${club.short}? Quantos títulos mesmo? 🤔`, 'Bora ver quem sobe na tabela esse ano 😂'],
    pesada: [`${club.short} é time de série B disfarçado 🤡`, 'Vocês só ganham no videogame 😂😂', 'Cadê a torcida? Foi pra casa chorar? 😭'],
    meme: [`[meme: torcedor do ${club.short} chorando] 😂😂`, `[meme: tabela do ${club.short}] 🤡`],
  }[style];
  pushMsg(s, chat, 'me', r.pick(lines));
  const nice = p.trait === 'Resenha boa' || p.trait === 'Calmo' || p.trait === 'Otimista';
  const hot = p.trait === 'Pavio curto' || p.trait === 'Corneteiro';
  const power = style === 'leve' ? 0 : style === 'pesada' ? 1 : 0.6;
  let win = 0.45 + mine * 0.15 - his * 0.12 + s.fan.passion / 600;
  win = clamp(win, 0.15, 0.85) * 100;
  const offended = clamp(6 + power * 22 + (hot ? 22 : 0) - (nice ? 12 : 0) + b.z.heat * 0.25 - friendLevel(s, p) * 5 + (mine < 0 ? 6 : 0), 2, 90);
  b.z.heat = clamp(b.z.heat + 4 + power * 6);
  b.last = s.now;
  p.lastContact = s.now;
  if (style === 'meme') addMoment(s, 'zoeira', `Meme contra o ${club.short}`, cityById(s.location.cityId).name, '🤡', clubHue(s), 0.9);
  const roll = r.next() * 100;
  if (roll < offended) {
    if (b.z.heat >= 80 && style !== 'leve') {
      // briga de verdade
      bondGain(s, p, -8, { trust: -8, grudge: 30 });
      ensureTalk(s, id).angryUntil = s.now + 3 * DAY;
      b.z.heat = clamp(b.z.heat - 30);
      s.needs.stress = clamp(s.needs.stress + 8);
      pushMsg(s, chat, id, r.pick(['Passou do limite. Não fala comigo por uns dias.', 'Tem hora que a brincadeira acaba. Tchau. 😠']));
      addLog(s, '💢', `A zoeira com ${shortName(p)} passou do limite e viraram briga.`, id);
      return ok(`Deu ruim: ${shortName(p)} se estressou de verdade e ficou chateado(a) por uns dias.`);
    }
    bondGain(s, p, -2, { grudge: 6 });
    s.needs.stress = clamp(s.needs.stress + 3);
    pushMsg(s, chat, id, r.pick(['Olha quem fala 🤡', 'Vem falar isso no clássico!', 'Que sem graça...']));
    return ok(`${shortName(p)} não gostou da brincadeira. Mágoa +6.`);
  }
  if (roll < offended + (100 - offended) * (1 - win / 100)) {
    s.needs.stress = clamp(s.needs.stress + 3);
    pushMsg(s, chat, id, r.pick([`Kkkkk olha quem fala de time 😂 Seu último jogo foi ${mine < 0 ? 'um vexame' : 'sorte'}`, 'Tá bom, tá bom... Mas a tabela não mente 😎', 'Respondeu com o pé! 😂']));
    bondGain(s, p, 1);
    return ok('A zoeira voltou na sua cara, mas foi na boa. Resenha rendeu.');
  }
  pushMsg(s, chat, id, r.pick(['Kkkkk essa doeu 😂', 'Tá bom, essa eu deixo passar 🤐', 'Hoje não tenho resposta 😅']));
  s.fan.reputation = clamp(s.fan.reputation + (style === 'leve' ? 1 : 2));
  s.needs.happiness = clamp(s.needs.happiness + 4);
  bondGain(s, p, nice ? 2.5 : 1.2);
  if (r.chance(0.2)) addJoke(s, p, `a zoeira sobre o ${club.short}`);
  return ok(`Zoeira certeira! +reputação${nice ? ' e a resenha aproximou vocês' : ''}.`);
}

/** Você respondeu a uma provocação no celular (rebater ou levar na esportiva). */
export function zoeiraReply(s: GameState, p: Person, rebateu: boolean, venceu: boolean) {
  const b = bondOf(s, p);
  b.z.heat = clamp(b.z.heat + (rebateu ? 6 : -6));
  if (!rebateu) { bondGain(s, p, 2, { trust: 2 }); return; }
  if (venceu) bondGain(s, p, p.trait === 'Pavio curto' ? -1 : 1.5);
  else bondGain(s, p, p.trait === 'Pavio curto' ? -4 : 0, { grudge: p.trait === 'Pavio curto' ? 6 : 0 });
}

/** Aposta com um amigo no próximo jogo do seu time (o acerto sai no apito final). */
export function betNext(s: GameState, id: string, stake: number): Res {
  const p = s.people.find((x) => x.id === id);
  if (!p) return fail('Pessoa não encontrada.');
  const my = s.character.clubId;
  const f = s.league.fixtures.filter((x) => !x.played && (x.home === my || x.away === my) && x.kickoff > s.now).sort((a, b) => a.kickoff - b.kickoff)[0];
  if (!f) return fail('Sem jogo marcado para apostar.');
  if (p.clubId === my) return fail('Aposta de zoeira é com quem torce para outro time.');
  const k = `aposta-${id}-${f.id}`;
  if (s.counters[k]) return fail('Vocês já apostaram esse jogo.');
  if (s.finance.balance < stake) return fail('Sem saldo para cobrir a aposta.');
  s.counters[k] = stake;
  ensurePhone(s);
  const chat = chatForPerson(s, id);
  pushMsg(s, chat, 'me', `Aposto ${brl(stake)} que o ${clubById(my).short} não perde! 💸`);
  pushMsg(s, chat, id, R(s).pick(['Fechado, vai separando o Pix 😎', 'Apostado! Depois não chora 😂']));
  bondGain(s, p, 0.8);
  return ok(`Aposta de ${brl(stake)} com ${shortName(p)} no próximo jogo.`);
}

// ---------- Viagem com a galera ----------

/** Chama a galera para ir a um jogo fora: cada amigo decide sozinho. */
export function callCrew(s: GameState, fixtureId: string, ids: string[]): Res & { yes: string[] } {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f || f.played) return { ...fail('Esse jogo não está disponível.'), yes: [] };
  if (!ids.length) return { ...fail('Escolha quem você quer chamar.'), yes: [] };
  const r = R(s);
  ensurePhone(s);
  const yes: string[] = [];
  const crew = (ensureFriends(s).crews[fixtureId] ??= []);
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p || crew.includes(id)) continue;
    const b = bondOf(s, p);
    const lv = friendLevel(s, p);
    const chance = clamp(0.2 + b.depth / 160 + (lv - 1) * 0.07 - b.grudge / 150 + (p.clubId === s.character.clubId ? 0.1 : 0), 0.05, 0.92);
    const chat = chatForPerson(s, id);
    p.lastContact = s.now;
    if (r.chance(chance)) {
      yes.push(id); crew.push(id);
      pushMsg(s, chat, id, r.pick(['Bora!! Já separo a grana 🙌', 'Tô dentro, vai ser épico 🔥', 'Fechou, me avisa quando comprar 🚌']));
    } else pushMsg(s, chat, id, r.pick(['Dessa vez não dá, tô sem grana 😕', 'Tenho compromisso nesse dia, foi mal', 'Passo, mas me conta como foi!']));
  }
  if (!yes.length) return { ...ok('Ninguém topou desta vez. Amigos mais próximos topam mais fácil.'), yes };
  return { ...ok(`${yes.map((i) => shortName(s.people.find((p) => p.id === i))).join(', ')} topou(aram)! Agora é só planejar a viagem.`), yes };
}

/** Chegada de uma viagem com amigos: cresce a amizade e pode virar história. */
export function friendsOnArrive(s: GameState, companions: string[], cityName: string, tripKey: string) {
  const ids = companions.filter((id) => { const p = s.people.find((x) => x.id === id); return p && isFriendly(p); });
  if (!ids.length) return;
  recordShared(s, ids, 'viagem', 6);
  s.counters['fr-trip-' + tripKey] = 1;
  tripEvent(s, ids, cityName);
}

// ---------- Rotina diária ----------

export function friendsDaily(s: GameState) {
  const f = ensureFriends(s);
  const r = R(s);
  const today = startOfDay(s.now);
  for (const p of s.people) {
    const b = f.bonds[p.id];
    if (!b) continue;
    const before = friendLevel(s, p);
    const idle = (s.now - b.last) / DAY;
    if (idle > 21 && b.depth > 0) b.depth = clamp(b.depth - (before >= 4 ? 0.7 : 0.4));
    b.grudge = clamp(b.grudge - 0.6);
    b.z.heat = clamp(b.z.heat - 1.2);
    afterLevelChange(s, p, before);
  }
  debtsDaily(s);
  crisisDaily(s);
  const friends = s.people.filter((p) => isFriendly(p) && f.bonds[p.id]);
  const closeAt = (lv: number) => friends.filter((p) => friendLevel(s, p) >= lv);
  const needsStress = s.needs.stress >= 75;
  // amigo de fé percebe que você está no limite e chama para espairecer
  if (needsStress && !(s.counters['fr-vent'] && s.now - s.counters['fr-vent'] < 6 * DAY)) {
    const pool = closeAt(4);
    if (pool.length) {
      const p = r.pick(pool);
      s.counters['fr-vent'] = s.now;
      ensurePhone(s);
      const kind = r.pick(['bar', 'parque', 'pelada'] as const);
      inviteUnlessAway(s, p.id, kind, today + DAY + 19 * HOUR, chatForPerson(s, p.id), 'Tô vendo que você tá no limite... bora espairecer amanhã? Eu pago a primeira 🍻', { title: 'Espairecer com ' + shortName(p) });
    }
  }
  // visita quando você está doente
  const sick = s.health?.conditions?.some((c) => c.defId !== 'ressaca' && c.defId !== 'dor-muscular');
  if (sick && !(s.counters['fr-visit'] && s.now - s.counters['fr-visit'] < 5 * DAY)) {
    const pool = closeAt(4).filter((p) => (p.cityId ?? s.character.homeCityId) === s.location.cityId);
    if (pool.length && r.chance(0.5)) {
      const p = r.pick(pool);
      s.counters['fr-visit'] = s.now;
      s.needs.happiness = clamp(s.needs.happiness + 6);
      s.needs.stress = clamp(s.needs.stress - 6);
      s.needs.health = clamp(s.needs.health + 4);
      bondGain(s, p, 2.5, { trust: 4 });
      ensurePhone(s);
      pushMsg(s, chatForPerson(s, p.id), p.id, 'Passei aí pra ver se você tá vivo(a)! Deixei uma canja na porta 🍲');
      notify(s, 'Visita de amigo 🍲', `${shortName(p)} passou para ver como você está. Humor e saúde melhoraram.`, 'social');
      addLog(s, '🍲', `${shortName(p)} te visitou doente.`, p.id);
    }
  }
  // indicação de emprego
  if (!s.job && !(s.counters['fr-job'] && s.now - s.counters['fr-job'] < 20 * DAY) && s.jobOffers.length < 4) {
    const pool = closeAt(3);
    if (pool.length && r.chance(0.12)) {
      const p = r.pick(pool);
      s.counters['fr-job'] = s.now;
      notify(s, 'Indicação de amigo 💼', `${shortName(p)} soube de uma vaga e indicou você. Veja em Trabalho.`, 'trabalho');
      pushMsg(s, chatForPerson(s, p.id), p.id, 'Falei de você pro pessoal lá do trampo, passa o currículo! 💼');
    }
  }
  // aniversário do jogador
  if (birthdaysOn(s, today).some((b) => b.self)) {
    for (const p of closeAt(4)) {
      ensurePhone(s);
      const gift = friendLevel(s, p) >= 5;
      pushMsg(s, chatForPerson(s, p.id), p.id, gift ? 'PARABÉNS, IRMÃO! 🎂🥳 Te mandei um Pix pra tomar uma por minha conta 🍻' : 'Parabéns!! 🎂🥳 Muita saúde, paz e títulos pro seu time!');
      if (gift) { earn(s, 100, 'outros', `Presente de ${shortName(p)}`); s.needs.happiness = clamp(s.needs.happiness + 3); }
      bondGain(s, p, 1, { trust: 1 });
    }
  }
  // solidão: sumir da vida social pesa na cabeça
  const social = s.people.filter((p) => !isFamily(p) && p.role !== 'filho');
  const lastSocial = social.reduce((m, p) => Math.max(m, p.lastContact, f.bonds[p.id]?.last ?? 0), 0);
  const idle = lastSocial ? (s.now - lastSocial) / DAY : 99;
  if (idle > 12) {
    s.needs.happiness = clamp(s.needs.happiness - Math.min(1.2, (idle - 12) * 0.1));
    s.needs.stress = clamp(s.needs.stress + 0.4);
    if (!(s.counters['fr-lonely'] && s.now - s.counters['fr-lonely'] < 10 * DAY)) {
      s.counters['fr-lonely'] = s.now;
      notify(s, 'Você anda sumido(a) 😔', 'Faz mais de 12 dias sem rolê ou resenha com ninguém. Isso pesa no humor. Chame a galera!', 'social');
    }
  }
}

/** Resumo para a interface: níveis e quem está esfriando. */
export function friendsSummary(s: GameState) {
  const list = s.people.filter(isFriendly);
  const byLevel = [0, 0, 0, 0, 0];
  for (const p of list) byLevel[friendLevel(s, p) - 1] += 1;
  const cooling = list.filter((p) => friendLevel(s, p) >= 3 && (s.now - peekBond(s, p).last) / DAY > 14).sort((a, c) => peekBond(s, a).last - peekBond(s, c).last);
  const open = (s.friends?.crises ?? []).filter((c) => c.status === 'aberta');
  return { list, byLevel, cooling, open };
}

export const daysSince = (s: GameState, t: number) => Math.max(0, Math.floor((s.now - t) / DAY));
