// Presentes e Pix personalizado. Cada pessoa tem gostos (que você descobre aos
// poucos), as ocasiões importam (aniversário, Natal, Dia das Mães, vitória do
// time...) e o preço precisa caber na relação. A reação chega no Resenha, no
// jeito de digitar da pessoa. Pix: valor livre, conta de origem, limites por
// banco (menor à noite), recado e consequências em dívidas e amizade.

import { bankById, type BankDef } from '../data/banks';
import { cityById } from '../data/cities';
import { clubById, isRival } from '../data/clubs';
import { GIFTS, GIFT_TAGS, TAG_INFO, giftById, type GiftDef, type GiftTag, COMFORT_GIFT } from '../data/gifts';
import { accountLabel } from './banks';
import { availability, ensureTalk, personMood, wakeTime } from './conversa';
import { charge, earn, ensureMoney, mainBalance, type PayMethod, type PayResult } from './finance';
import { addLog, addOwesMe, bondGain, bondOf, friendLevel, isFriendly, peekBond } from './friends';
import { clubHue, recordMemory } from './memories';
import { isFamilyRole, personCity, shortName } from './people';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { hashSeed } from './rng';
import { shape, styleOf, STICKER } from './chatStyle';
import { doTimedAction } from './sim';
import { birthdaysOn } from './social';
import { DAY, HOUR, MIN, ageAt, dateParts, fmtDate, hourOf, mk, startOfDay } from './time';
import type { ChatMedia, GameState, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type Tier = 'amou' | 'gostou' | 'ok' | 'estranhou' | 'ofendeu';
export const TIER_INFO: Record<Tier, { label: string; emoji: string; tone: 'good' | 'gold' | 'muted' | 'warn' | 'bad' }> = {
  amou: { label: 'Amou', emoji: '😍', tone: 'good' },
  gostou: { label: 'Gostou', emoji: '😊', tone: 'good' },
  ok: { label: 'Achou ok', emoji: '🙂', tone: 'muted' },
  estranhou: { label: 'Estranhou', emoji: '😅', tone: 'warn' },
  ofendeu: { label: 'Ofendeu-se', emoji: '😠', tone: 'bad' },
};

export type PixKind = 'presente' | 'ajuda' | 'emprestimo' | 'pagar';
export const PIX_KINDS: { id: PixKind; label: string; emoji: string; desc: string }[] = [
  { id: 'presente', label: 'Presente', emoji: '🎁', desc: 'Carinho em dinheiro. Sobe a afinidade.' },
  { id: 'ajuda', label: 'Ajuda', emoji: '🤝', desc: 'Sem cobrar. Sobe a confiança.' },
  { id: 'emprestimo', label: 'Empréstimo', emoji: '📒', desc: 'Vira dívida dele(a) com você.' },
  { id: 'pagar', label: 'Pagar o que devo', emoji: '💸', desc: 'Abate a sua dívida (parcial ou total).' },
];

// ---------- Estado ----------

export interface GiftLog {
  id: string;
  t: number;
  kind: 'presente' | 'pix';
  personId: string;
  name: string;
  emoji: string;
  amount: number;
  tier?: Tier;
  occasion?: string;
  note?: string;
  /** conta de onde saiu o Pix */
  bank?: string;
  pixKind?: PixKind;
}

export interface Delivery {
  id: string;
  personId: string;
  giftId: string;
  price: number;
  fee: number;
  note: string;
  /** quando chega (relógio do jogo) */
  due: number;
  /** quando o pedido foi feito */
  at: number;
  /** clube usado no item (o do presenteado na hora da compra) */
  clubId?: string;
  /** conta de onde saiu o Pix? não se aplica; só descrição */
  src: string;
}

export interface GiftsState {
  log: GiftLog[];
  deliveries: Delivery[];
  /** gostos que você já descobriu, por pessoa */
  known: Record<string, { loves: GiftTag[]; hates: GiftTag[] }>;
  /** Pix enviado por conta e dia (limite diário) */
  pixUsed: Record<string, { day: number; used: number }>;
  total: number;
  pixTotal: number;
}

export function ensureGifts(s: GameState): GiftsState {
  if (!s.gifts || typeof s.gifts !== 'object') s.gifts = { log: [], deliveries: [], known: {}, pixUsed: {}, total: 0, pixTotal: 0 };
  const g = s.gifts;
  g.log ??= [];
  g.deliveries ??= [];
  g.known ??= {};
  g.pixUsed ??= {};
  g.total ??= 0;
  g.pixTotal ??= 0;
  g.deliveries = g.deliveries.filter((d) => s.people.some((p) => p.id === d.personId));
  return g;
}

const person = (s: GameState, id: string) => s.people.find((p) => p.id === id);
const round2 = (v: number) => Math.round(v * 100) / 100;
const dayNum = (s: GameState) => Math.floor(s.now / DAY);

// ---------- Quem é quem ----------

export type Tone = 'familia' | 'parceiro' | 'amigo' | 'colega' | 'rival';

export function toneOf(s: GameState, p: Person): Tone {
  if (p.role === 'parceiro' || s.relationship.partnerId === p.id) return 'parceiro';
  if (isFamilyRole(p.role)) return 'familia';
  if (p.role === 'colega') return 'colega';
  if (p.role === 'rival') return 'rival';
  return 'amigo';
}

export const isKid = (s: GameState, p: Person) => p.role === 'filho' || ageAt(p.birth, s.now) < 13;
const isRomantic = (s: GameState, p: Person) => p.role === 'parceiro' || s.relationship.partnerId === p.id || p.romance > 0;

/** Valor de presente que "cabe" na relação (acima de 3x fica constrangedor). */
export function comfortGift(s: GameState, p: Person): number {
  if (isKid(s, p)) return COMFORT_GIFT.crianca;
  const t = toneOf(s, p);
  if (t === 'parceiro') return COMFORT_GIFT.parceiro;
  if (t === 'familia') return COMFORT_GIFT.familia;
  if (t === 'colega') return COMFORT_GIFT.colega;
  if (t === 'rival') return COMFORT_GIFT.rival;
  const lv = friendLevel(s, p);
  return COMFORT_GIFT[`amigo${Math.max(1, Math.min(5, lv))}` as 'amigo1'];
}

/** Valor de Pix que "cabe" na relação. */
export function comfortPix(s: GameState, p: Person): number {
  const t = toneOf(s, p);
  if (t === 'parceiro') return 600;
  if (t === 'familia') return 400;
  if (t === 'colega' || t === 'rival') return 40;
  return 30 + friendLevel(s, p) * 70;
}

// ---------- Gostos ----------

const ROLE_BIAS: Partial<Record<Person['role'], Partial<Record<GiftTag, number>>>> = {
  mae: { casa: 0.5, comida: 0.5, fofura: 0.4, saude: 0.2 },
  avo: { casa: 0.5, comida: 0.5, fofura: 0.4, saude: 0.3 },
  pai: { futebol: 0.5, bebida: 0.5, casa: 0.2 },
  tio: { futebol: 0.4, bebida: 0.5, casa: 0.2 },
  irmao: { lazer: 0.3, futebol: 0.3, tech: 0.3 },
  parceiro: { romantico: 0.6, estilo: 0.3, fofura: 0.2 },
  amigo: { bebida: 0.3, futebol: 0.3, lazer: 0.2 },
  colega: { comida: 0.3, cultura: 0.2 },
  rival: { futebol: 0.4, bebida: 0.2 },
};
const TRAIT_BIAS: Record<string, Partial<Record<GiftTag, number>>> = {
  'Cantor da arquibancada': { futebol: 0.5 }, Viajante: { lazer: 0.4 }, Estatístico: { cultura: 0.3, tech: 0.3 }, Calmo: { saude: 0.3, cultura: 0.2 },
  'Resenha boa': { bebida: 0.4 }, Corneteiro: { futebol: 0.4 }, Supersticioso: { futebol: 0.3 }, Otimista: { fofura: 0.2 }, Pessimista: { saude: 0.2 },
};

/** O que a pessoa gosta e não gosta (estável: não muda de um dia para o outro). */
export function tastesOf(s: GameState, p: Person): { loves: GiftTag[]; hates: GiftTag[] } {
  if (isKid(s, p)) return { loves: ['fofura', 'lazer'], hates: ['bebida'] };
  const age = ageAt(p.birth, s.now);
  const w = (t: GiftTag) =>
    (hashSeed('gosto', p.id, t) % 1000) / 1000 + (ROLE_BIAS[p.role]?.[t] ?? 0) + (TRAIT_BIAS[p.trait]?.[t] ?? 0)
    + (age < 30 && (t === 'tech' || t === 'lazer') ? 0.3 : 0) + (age >= 55 && (t === 'casa' || t === 'saude') ? 0.3 : 0) + (age >= 55 && t === 'tech' ? -0.3 : 0);
  const sorted = [...GIFT_TAGS].sort((a, b) => w(b) - w(a));
  const loves = sorted.slice(0, 2);
  const hates = sorted.slice(-4).filter((t) => !loves.includes(t)).slice(-1);
  return { loves, hates };
}

/** O que você já sabe: o descoberto + dicas que vêm com a proximidade. */
export function knownTastes(s: GameState, p: Person): { loves: GiftTag[]; hates: GiftTag[]; hidden: number } {
  const g = ensureGifts(s);
  const real = tastesOf(s, p);
  const mine = g.known[p.id] ?? { loves: [], hates: [] };
  const loves = new Set<GiftTag>(mine.loves);
  const hates = new Set<GiftTag>(mine.hates);
  const close = toneOf(s, p) === 'parceiro' || toneOf(s, p) === 'familia';
  if (p.affinity >= (close ? 20 : 40)) loves.add(real.loves[0]);
  if (p.affinity >= (close ? 45 : 65)) loves.add(real.loves[1]);
  if (p.affinity >= (close ? 60 : 80) && real.hates[0]) hates.add(real.hates[0]);
  const total = real.loves.length + real.hates.length;
  return { loves: [...loves], hates: [...hates], hidden: total - loves.size - hates.size };
}

function learn(s: GameState, p: Person, kind: 'loves' | 'hates', tags: GiftTag[]) {
  const g = ensureGifts(s);
  const k = (g.known[p.id] ??= { loves: [], hates: [] });
  for (const t of tags) if (!k[kind].includes(t)) k[kind].push(t);
}

const LOVE_LINES: Record<GiftTag, string> = {
  futebol: 'Ando precisando de coisa do time, tá tudo velho aqui ⚽', bebida: 'Uma bebida boa nunca é demais 🍻', comida: 'Eu mataria por um docinho bom 🍰',
  tech: 'Meu fone tá morrendo, tô precisando de uns eletrônicos novos 🎧', casa: 'Tô querendo arrumar a casa, qualquer coisa pra ela é bem-vinda 🏠',
  romantico: 'Eu sou fraco(a) por gesto romântico, sabe? 💕', fofura: 'Adoro um mimo, um bilhetinho... 🧸', estilo: 'Tô precisando renovar o estilo, tudo velho 👕',
  cultura: 'Ando querendo ler e ouvir coisa nova 📚', lazer: 'Tô a fim de jogar e passear mais 🎮', saude: 'O corpo tá pedindo descanso, tô precisando relaxar 💆',
};
const HATE_LINES: Record<GiftTag, string> = {
  futebol: 'Futebol? Pra mim já deu 😅', bebida: 'Não curto bebida, só pra constar', comida: 'Tô tentando fugir de doce, sem comida, por favor',
  tech: 'Não ligo pra eletrônico', casa: 'Coisa de casa é chato de ganhar', romantico: 'Não sou muito de romantismo, prefiro coisa prática',
  fofura: 'Pelúcia e bilhete, não é a minha praia', estilo: 'Roupa e perfume não me animam', cultura: 'Livro nunca foi minha praia', lazer: 'Joguinho e passeio? Nem tanto',
  saude: 'Essa de bem-estar eu dispenso',
};

/** Pergunta "o que você quer ganhar?" no Resenha: a pessoa dá uma pista (1 vez por semana). */
export function askIdea(s: GameState, id: string, realNow?: number): Res {
  const p = person(s, id);
  if (!p) return fail('Pessoa não encontrada.');
  ensurePhone(s);
  const k = 'gift-ask-' + id;
  if (s.counters[k] && s.now - s.counters[k] < 7 * DAY) return fail('Você já perguntou essa semana. Ela(e) pode estranhar.');
  s.counters[k] = s.now;
  const chat = chatForPerson(s, id);
  pushMsg(s, chat, 'me', R(s).pick(['E aí, tá querendo o quê de presente? 👀', 'Me dá uma dica do que você gostaria de ganhar 😄', 'Se eu fosse te dar algo, o que você ia gostar?']), { status: 'lida' });
  const real = tastesOf(s, p);
  const known = knownTastes(s, p);
  let line: string;
  if (p.affinity < 22 && toneOf(s, p) !== 'familia') {
    line = 'Haha, qualquer coisa tá bom 😅';
  } else {
    const nextLove = real.loves.find((t) => !known.loves.includes(t));
    const nextHate = real.hates.find((t) => !known.hates.includes(t));
    if (nextLove) { line = LOVE_LINES[nextLove]; learn(s, p, 'loves', [nextLove]); }
    else if (nextHate) { line = HATE_LINES[nextHate]; learn(s, p, 'hates', [nextHate]); }
    else line = 'Você já sabe do que eu gosto, né? 😄';
  }
  sendReaction(s, p, [line], realNow);
  p.lastContact = s.now;
  return ok(`${shortName(p)} deu uma dica no Resenha.`);
}

// ---------- Ocasiões ----------

export type OccId = 'aniversario' | 'namoro' | 'namorados' | 'natal' | 'maes' | 'pais' | 'vitoria' | 'consolo' | 'viagem' | 'pazes';
export interface Occasion { id: OccId; label: string; emoji: string; boost: number; expected: boolean }

const nthSunday = (y: number, m: number, n: number) => {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + (n - 1) * 7;
};

/** Dias desde o último aniversário da pessoa (negativo = faltam dias; só dentro de ±3). */
export function birthdayOffset(p: Person, now: number): number | null {
  const b = dateParts(p.birth);
  const y = dateParts(now).y;
  for (const yy of [y - 1, y, y + 1]) {
    const diff = Math.round((startOfDay(now) - Date.UTC(yy, b.m - 1, b.d)) / DAY);
    if (Math.abs(diff) <= 3) return diff;
  }
  return null;
}

function lastMatchOf(s: GameState, clubId: string) {
  let best;
  for (const f of s.league.fixtures) if (f.played && (f.home === clubId || f.away === clubId) && f.kickoff <= s.now && (!best || f.kickoff > best.kickoff)) best = f;
  return best;
}

/** Ocasiões válidas agora para essa pessoa, da mais forte para a mais fraca. */
export function occasionsNow(s: GameState, p: Person): Occasion[] {
  const out: Occasion[] = [];
  const { y, m, d } = dateParts(s.now);
  const tone = toneOf(s, p);
  const close = tone === 'parceiro' || tone === 'familia' || (isFriendly(p) && friendLevel(s, p) >= 3);
  const off = birthdayOffset(p, s.now);
  if (off !== null && p.role !== 'conhecido') {
    if (off === 0) out.push({ id: 'aniversario', label: 'Aniversário', emoji: '🎂', boost: 1.5, expected: close });
    else if (off === -1) out.push({ id: 'aniversario', label: 'Véspera do aniversário', emoji: '🎂', boost: 1.0, expected: false });
    else if (off > 0) out.push({ id: 'aniversario', label: 'Aniversário (atrasado)', emoji: '🎂', boost: 0.7, expected: false });
  }
  if (tone === 'parceiro') {
    if (m === 6 && d === 12) out.push({ id: 'namorados', label: 'Dia dos Namorados', emoji: '💘', boost: 1.4, expected: true });
    const since = dateParts(s.relationship.since);
    if (s.relationship.status !== 'solteiro' && since.d === d && (since.y !== y || since.m !== m)) {
      out.push({ id: 'namoro', label: since.m === m ? 'Aniversário de namoro' : 'Mêsversário', emoji: '💞', boost: since.m === m ? 1.4 : 0.9, expected: since.m === m });
    }
  }
  if (m === 12 && (d === 24 || d === 25) && (tone === 'familia' || tone === 'parceiro' || close)) out.push({ id: 'natal', label: 'Natal', emoji: '🎄', boost: 1.2, expected: tone === 'familia' || tone === 'parceiro' });
  if (m === 5 && d === nthSunday(y, 5, 2) && p.role === 'mae') out.push({ id: 'maes', label: 'Dia das Mães', emoji: '🌷', boost: 1.5, expected: true });
  if (m === 8 && d === nthSunday(y, 8, 2) && p.role === 'pai') out.push({ id: 'pais', label: 'Dia dos Pais', emoji: '👔', boost: 1.5, expected: true });
  // futebol: depois do jogo de ontem/hoje, com quem torce pro mesmo time
  const my = s.character.clubId;
  if (p.clubId === my) {
    const f = lastMatchOf(s, my);
    if (f && s.now - f.kickoff < 22 * HOUR) {
      const mine = f.home === my ? f.hg : f.ag;
      const theirs = f.home === my ? f.ag : f.hg;
      if (mine > theirs) out.push({ id: 'vitoria', label: 'Vitória do time', emoji: '🏆', boost: 0.7, expected: false });
      else if (mine < theirs) out.push({ id: 'consolo', label: 'Consolo pela derrota', emoji: '🫂', boost: 0.8, expected: false });
    }
  }
  if (s.location.cityId !== s.character.homeCityId && !s.location.transit) out.push({ id: 'viagem', label: 'Lembrança de viagem', emoji: '🧳', boost: 0.6, expected: false });
  const angry = (s.phone?.talk?.[p.id]?.angryUntil ?? 0) > s.now;
  if (isFriendly(p) && (peekBond(s, p).grudge >= 15 || angry)) out.push({ id: 'pazes', label: 'Fazer as pazes', emoji: '🕊️', boost: 0.9, expected: false });
  return out.sort((a, b) => b.boost - a.boost);
}

const OCC_LABEL: Record<OccId, string> = {
  aniversario: 'Aniversário', namoro: 'Namoro', namorados: 'Dia dos Namorados', natal: 'Natal', maes: 'Dia das Mães', pais: 'Dia dos Pais', vitoria: 'Vitória do time', consolo: 'Consolo', viagem: 'Viagem', pazes: 'Pazes',
};
export const occLabel = (id?: string) => (id ? OCC_LABEL[id as OccId] ?? id : '');

/** Próximas datas importantes (aniversários e feriados) nos próximos dias, para a tela de presentes. */
export function upcomingOccasions(s: GameState, days = 21): { personId: string; label: string; emoji: string; inDays: number; expected: boolean }[] {
  const out: { personId: string; label: string; emoji: string; inDays: number; expected: boolean }[] = [];
  const today = startOfDay(s.now);
  for (let i = 0; i <= days; i++) {
    const t = today + i * DAY + 12 * HOUR;
    const { y, m, d } = dateParts(t);
    for (const p of s.people) {
      if (p.role === 'conhecido') continue;
      const tone = toneOf(s, p);
      const close = tone === 'parceiro' || tone === 'familia' || (isFriendly(p) && friendLevel(s, p) >= 3);
      const b = dateParts(p.birth);
      if (b.m === m && b.d === d) out.push({ personId: p.id, label: 'Aniversário', emoji: '🎂', inDays: i, expected: close });
      if (tone === 'parceiro' && m === 6 && d === 12) out.push({ personId: p.id, label: 'Dia dos Namorados', emoji: '💘', inDays: i, expected: true });
      if (p.role === 'mae' && m === 5 && d === nthSunday(y, 5, 2)) out.push({ personId: p.id, label: 'Dia das Mães', emoji: '🌷', inDays: i, expected: true });
      if (p.role === 'pai' && m === 8 && d === nthSunday(y, 8, 2)) out.push({ personId: p.id, label: 'Dia dos Pais', emoji: '👔', inDays: i, expected: true });
      if (m === 12 && d === 25 && (tone === 'familia' || tone === 'parceiro')) out.push({ personId: p.id, label: 'Natal', emoji: '🎄', inDays: i, expected: true });
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays);
}

// ---------- Julgamento do presente ----------

const POS = /(parabens|feliz|te amo|amor|carinho|obrigad|saudade|querid|abraco|beijo|orgulho|especial|melhor|torcendo|lindo|linda|❤)/;
const NEG = /(idiota|chato|burro|odeio|lixo|imbecil|palhaco|nojo|cala a boca)/;
const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Recado do cartão/Pix: quem escreve com carinho ganha pontos. */
export function noteScore(note?: string): number {
  const n = norm(note ?? '').trim();
  if (!n) return 0;
  if (NEG.test(n)) return -1.5;
  return 0.3 + (POS.test(n) ? 0.5 : 0) + (n.length > 25 ? 0.2 : 0);
}

export interface Judged { score: number; tier: Tier; loved: GiftTag[]; hated: GiftTag[]; expensive: boolean; cheap: boolean; repeat: boolean; rivalShirt: boolean; occasion?: Occasion; club?: string }

const tierOf = (sc: number): Tier => (sc >= 4.2 ? 'amou' : sc >= 2.6 ? 'gostou' : sc >= 1 ? 'ok' : sc >= -0.8 ? 'estranhou' : 'ofendeu');

/** Clube do item: "dele" é o do presenteado; "meu" é o do jogador. */
export function giftClub(s: GameState, p: Person, g: GiftDef): string | undefined {
  return g.club === 'dele' ? p.clubId : g.club === 'meu' ? s.character.clubId : undefined;
}

export function giftLabel(s: GameState, p: Person, g: GiftDef): string {
  const club = giftClub(s, p, g);
  if (!club) return g.name;
  const short = clubById(club)?.short ?? '';
  return g.id === 'camisa-meu' ? `Camisa do ${clubById(club)?.name ?? 'meu time'}` : `${g.name.replace(' do clube', '').replace(' do time', '')} do ${clubById(club)?.name ?? short}`;
}

export function judgeGift(s: GameState, p: Person, g: GiftDef, o: { note?: string; occasion?: Occasion; random?: boolean; price?: number } = {}): Judged {
  const g0 = ensureGifts(s);
  const real = tastesOf(s, p);
  const loved = g.tags.filter((t) => real.loves.includes(t));
  const hated = g.tags.filter((t) => real.hates.includes(t));
  const price = o.price ?? g.price;
  const comfort = comfortGift(s, p);
  const ratio = price / comfort;
  const tone = toneOf(s, p);
  const occ = o.occasion ?? occasionsNow(s, p)[0];
  let sc = 1;
  sc += loved.length * 1.6 - hated.length * 1.8;
  if (occ) sc += occ.boost;
  const expensive = ratio >= 3;
  const cheap = ratio < 0.2 && !g.handmade;
  if (expensive) sc -= tone === 'parceiro' || tone === 'familia' ? (occ ? 1 : 1.6) : 2.4;
  else if (ratio >= 1.6) sc -= 0.4;
  else if (ratio >= 0.5) sc += 0.6;
  else if (ratio >= 0.2) sc += 0.1;
  else if (g.handmade) sc += 0.5;
  else sc -= 0.4;
  sc += noteScore(o.note);
  // clube: camisa/cachecol do time DELE agrada; do meu time depende de quem recebe
  let rivalShirt = false;
  const club = giftClub(s, p, g);
  if (club && g.club === 'dele') sc += 1.2;
  if (g.club === 'meu') {
    if (p.clubId === s.character.clubId) sc += 1.2;
    else if (isRival(p.clubId, s.character.clubId)) {
      rivalShirt = true;
      const fun = p.trait === 'Corneteiro' || p.trait === 'Resenha boa' || p.trait === 'Cantor da arquibancada';
      sc += fun ? 0.8 : -4;
    } else sc -= 1;
  }
  // repetir o mesmo presente (ou dar vários em sequência) perde graça
  const recent = g0.log.filter((l) => l.kind === 'presente' && l.personId === p.id);
  const repeat = recent.some((l) => l.name === g.id && s.now - l.t < 90 * DAY);
  if (repeat) sc -= 2.2;
  if (recent.some((l) => s.now - l.t < 2 * DAY)) sc -= 0.8;
  if (o.random !== false) sc += (R(s).next() - 0.5) * 1.4;
  const angry = (ensureTalk(s, p.id).angryUntil ?? 0) > s.now;
  if (angry && !(occ?.id === 'pazes')) sc -= 0.8;
  return { score: sc, tier: tierOf(sc), loved, hated, expensive, cheap, repeat, rivalShirt, occasion: occ, club };
}

/** O que dá para dizer ANTES de comprar, usando só o que você já sabe da pessoa. */
export function previewGift(s: GameState, p: Person, g: GiftDef): { chips: { text: string; tone: 'good' | 'warn' | 'muted' }[] } {
  const kn = knownTastes(s, p);
  const chips: { text: string; tone: 'good' | 'warn' | 'muted' }[] = [];
  const loved = g.tags.filter((t) => kn.loves.includes(t));
  const hated = g.tags.filter((t) => kn.hates.includes(t));
  if (loved.length) chips.push({ text: `Combina: ${TAG_INFO[loved[0]].emoji} ${TAG_INFO[loved[0]].label}`, tone: 'good' });
  if (hated.length) chips.push({ text: `Cuidado: ela(e) não curte ${TAG_INFO[hated[0]].label}`, tone: 'warn' });
  const ratio = g.price / comfortGift(s, p);
  if (ratio >= 3) chips.push({ text: 'Caro demais pra vocês', tone: 'warn' });
  else if (ratio >= 0.5 && ratio < 1.6) chips.push({ text: 'Preço na medida', tone: 'muted' });
  else if (ratio < 0.2 && !g.handmade) chips.push({ text: 'Barato demais?', tone: 'warn' });
  const rep = ensureGifts(s).log.some((l) => l.kind === 'presente' && l.personId === p.id && l.name === g.id && s.now - l.t < 90 * DAY);
  if (rep) chips.push({ text: 'Já deu esse há pouco', tone: 'warn' });
  if (g.club === 'meu' && isRival(p.clubId, s.character.clubId)) chips.push({ text: 'É rival: só funciona na zoeira', tone: 'warn' });
  return { chips };
}

/** Presentes que fazem sentido para essa pessoa, ordenados pelo que combina com o que você sabe. */
export function giftOptions(s: GameState, p: Person): GiftDef[] {
  const romantic = isRomantic(s, p);
  const kid = isKid(s, p);
  const kn = knownTastes(s, p);
  const list = GIFTS.filter((g) => (g.for === 'todos' || (g.for === 'adulto' && !kid) || (g.for === 'amorosa' && romantic) || (g.for === 'crianca' && kid)) && !(g.id === 'camisa-meu' && p.clubId === s.character.clubId));
  const score = (g: GiftDef) => g.tags.filter((t) => kn.loves.includes(t)).length * 3 - g.tags.filter((t) => kn.hates.includes(t)).length * 4 - Math.abs(Math.log(g.price / comfortGift(s, p))) * 0.6;
  return list.sort((a, b) => score(b) - score(a));
}

// ---------- Reação no Resenha ----------

const gnd = (p: Person, m: string, f: string) => (p.gender === 'f' ? f : m);
const fill = (t: string, p: Person, vars: Record<string, string>) => t.replace(/\{o\|a\}/g, gnd(p, 'o', 'a')).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

type LinePool = Record<Tone, string[]>;
const GIFT_LINES: Record<Tier, LinePool> = {
  amou: {
    familia: ['Ai, que lindo!! {item} era tudo que eu queria 🥹 Obrigad{o|a}!', 'Você lembrou de mim e acertou em cheio. Te amo, viu? ❤️', 'Chorei aqui. {item}!! Que capricho 🥹'],
    parceiro: ['Amor, que perfeito!! {item} 😍 Você me conhece demais', 'Tô sem palavras... obrigad{o|a} por pensar em mim assim ❤️', 'Foi a melhor coisa do mês. Vem cá que eu te agradeço pessoalmente 😘'],
    amigo: ['MANOOO {item}!! Você é o cara 🔥', 'Cara, que presente é esse?? Nunca ganhei um tão bom 🙌', 'Fechou comigo pra sempre. Valeu demais!!'],
    colega: ['Uau, que gentileza! Não esperava isso, adorei!', 'Fiquei sem graça de tão legal. Obrigad{o|a} mesmo!'],
    rival: ['Eita... isso foi bonito demais. Obrigad{o|a}, rival 🤝', 'Tá, eu admito: acertou. Valeu!'],
  },
  gostou: {
    familia: ['Que bacana, obrigad{o|a}! Gostei muito do {item} ❤️', 'Ai, não precisava! Mas adorei 😊'],
    parceiro: ['Aaw, adorei o {item}! Obrigad{o|a}, amor ❤️', 'Que fofo! Gostei muito 😘'],
    amigo: ['Opa, valeu demais pelo {item}! 🤜🤛', 'Brabo! Curti muito, valeu mesmo'],
    colega: ['Que legal, obrigad{o|a}! Gostei.', 'Valeu pela lembrança, foi gentil!'],
    rival: ['Hm, até que foi legal. Valeu.', 'Não esperava isso de você. Obrigad{o|a}.'],
  },
  ok: {
    familia: ['Obrigad{o|a} pelo {item}, filho(a)! 🙂', 'Que bom que lembrou de mim, obrigad{o|a}!'],
    parceiro: ['Obrigad{o|a}, amor. Foi uma gentileza 🙂', 'Valeu pela lembrança ❤️'],
    amigo: ['Valeu pela lembrança! 🙂', 'Opa, obrigad{o|a}, mano.'],
    colega: ['Obrigad{o|a} pelo presente.', 'Valeu!'],
    rival: ['Ah, valeu.', 'Tá, obrigad{o|a}.'],
  },
  estranhou: {
    familia: ['Hm... obrigad{o|a}, filho(a), eu acho 😅', 'Nossa, {item}? Interessante... valeu pelo gesto!'],
    parceiro: ['Ah... obrigad{o|a}, amor. É... diferente 😅', 'Nossa, {item}? Eu... vou usar, claro 😬'],
    amigo: ['Kkkk {item}? Valeu pelo gesto, mano 😅', 'Hm, não é muito a minha cara, mas valeu a intenção!'],
    colega: ['Ah... obrigad{o|a}, foi um gesto simpático 😅', 'Nossa, não precisava...'],
    rival: ['Kkkk que isso? Mas valeu.', 'Tá, estranho. Valeu.'],
  },
  ofendeu: {
    familia: ['Sério isso? Nem lembra do que eu gosto... 😕', 'Poxa, filho(a)... achei que você me conhecia melhor.'],
    parceiro: ['Sério, amor? {item}? Nem acredito que você pensou isso 😒', 'Fiquei chatead{o|a}, sinceramente. Depois a gente conversa.'],
    amigo: ['Tá de sacanagem com a minha cara?? 😠', 'Cara, sério? Até pensei que era brincadeira.'],
    colega: ['Hum. Isso foi... deslocado.', 'Não achei legal, desculpa falar.'],
    rival: ['Tá me zoando, né? 😡', 'Só pode ser provocação.'],
  },
};
const OCC_LINES: Partial<Record<OccId, string[]>> = {
  aniversario: ['E ainda no meu aniversário! Melhor dia 🎂', 'Parabéns pra mim, e valeu por lembrar!'],
  maes: ['Dia das Mães com esse carinho todo, só você mesmo 🌷'],
  pais: ['Esse Dia dos Pais ficou especial 👔'],
  natal: ['Feliz Natal pra você também! 🎄'],
  namorados: ['Melhor Dia dos Namorados! 💘'],
  namoro: ['Você lembrou da nossa data 🥹💞'],
  vitoria: ['E olha que dia, hein! Vitória + presente 🏆'],
  consolo: ['Depois dessa derrota, você me animou 🫂'],
  pazes: ['Tá, eu esqueço a briga. Vamos fazer as pazes 🕊️'],
};
const WHY_LINES = {
  loved: (t: GiftTag) => `Como você sabia que eu gosto de ${TAG_INFO[t].label}? ${TAG_INFO[t].emoji}`,
  hated: (t: GiftTag) => `Você sabe que eu não curto ${TAG_INFO[t].label}, né? 😅`,
  expensive: 'Tá maluco(a)?? Isso é caro demais, fiquei sem jeito 😳',
  repeat: 'Esse eu já ganhei de você, lembra? 😅',
  cheap: 'Foi só isso mesmo? Kkk, brincadeira, valeu 😅',
};

function pickLine(s: GameState, arr: string[]) { return R(s).pick(arr); }

/** Linhas da reação ao presente (1 a 3 mensagens). */
export function giftReactionLines(s: GameState, p: Person, g: GiftDef, j: Judged): string[] {
  const tone = toneOf(s, p);
  const item = giftLabel(s, p, g);
  const vars = { item };
  const out: string[] = [];
  if (j.rivalShirt) {
    const fun = j.tier !== 'ofendeu';
    out.push(fun ? pickLine(s, ['Camisa do SEU time?? Kkkkk vou usar pra lavar o carro 😂', 'Ah, não... isso é provocação, né? Kkkk adorei 😈']) : pickLine(s, ['Camisa do seu time? Tá me zoando?? 😡', 'Isso é desrespeito, viu. 😠']));
  } else out.push(fill(pickLine(s, GIFT_LINES[j.tier][tone]), p, vars));
  if (j.tier === 'amou' && j.loved.length) out.push(WHY_LINES.loved(j.loved[0]));
  else if (j.hated.length && (j.tier === 'estranhou' || j.tier === 'ofendeu')) out.push(WHY_LINES.hated(j.hated[0]));
  if (j.expensive && j.tier !== 'amou') out.push(WHY_LINES.expensive);
  else if (j.repeat) out.push(WHY_LINES.repeat);
  else if (j.cheap && (j.tier === 'estranhou' || j.tier === 'ofendeu')) out.push(WHY_LINES.cheap);
  const ol = j.occasion && OCC_LINES[j.occasion.id];
  if (ol && (j.tier === 'amou' || j.tier === 'gostou') && out.length < 3) out.push(fill(pickLine(s, ol), p, vars));
  return out.slice(0, 3);
}

const TIER_REACT: Record<Tier, string> = { amou: '😍', gostou: '👏', ok: '👍', estranhou: '😅', ofendeu: '😡' };
const TIER_STICKER: Record<Tier, string | undefined> = { amou: '🥰', gostou: undefined, ok: undefined, estranhou: undefined, ofendeu: undefined };

/** Manda mensagem(ns) da pessoa para o chat: ao vivo (digitando), ou quando acordar, ou na hora. */
export function sendReaction(s: GameState, p: Person, lines: string[], realNow?: number, sticker?: string) {
  ensurePhone(s);
  const chat = chatForPerson(s, p.id);
  const r = R(s);
  const st = styleOf(s, p);
  const out = shape(lines, st, r, { mood: personMood(s, p.id).score, canAudio: false, sticker, allowTypo: false });
  s.phone.pending ??= [];
  const av = availability(s, p.id);
  if (av === 'dormindo') {
    const at = wakeTime(s) + r.int(0, 40) * MIN;
    out.forEach((m, i) => s.phone.pending!.push({ id: uid(s, 'cp'), chatId: chat.id, who: p.id, msgIds: [], sentAt: 0, readAt: 0, typingAt: 0, due: Number.MAX_SAFE_INTEGER, dueGame: at + i, delivered: true, read: true, text: m.text, media: m.media }));
    return;
  }
  if (realNow === undefined) {
    for (const m of out) pushMsg(s, chat, p.id, m.text, m.media ? { media: m.media } : {});
    return;
  }
  let at = realNow + r.int(900, 2600);
  for (const m of out) {
    at += m.gapMs;
    const typingAt = at;
    at += m.typeMs;
    s.phone.pending.push({ id: uid(s, 'cp'), chatId: chat.id, who: p.id, msgIds: [], sentAt: realNow, delivered: true, read: true, readAt: realNow, typingAt, due: at, text: m.text, media: m.media });
  }
}

// ---------- Pagamento ----------

export type PayChoice = { type: 'saldo'; from: string } | { type: 'credito'; installments: number; bankId?: string };

function debit(s: GameState, amount: number, cat: 'presentes' | 'familia' | 'outros', desc: string, pay: PayChoice): PayResult {
  amount = round2(amount);
  if (pay.type === 'credito') return charge(s, amount, cat, desc, { type: 'credito', installments: Math.max(1, pay.installments), bankId: pay.bankId } as PayMethod);
  const f = ensureMoney(s);
  const src = pay.from === 'main' ? undefined : f.banks!.find((a) => a.id === pay.from);
  if (pay.from !== 'main' && !src) return { ok: false, error: 'Conta não encontrada.' };
  const have = src ? src.balance : mainBalance(s);
  if (have + 0.004 < amount) return { ok: false, error: `Saldo insuficiente no ${accountLabel(s, pay.from)}: ${brl(have, true)}.` };
  if (src) src.balance = round2(src.balance - amount);
  const res = charge(s, amount, cat, `${desc} (${accountLabel(s, pay.from)})`);
  if (!res.ok && src) src.balance = round2(src.balance + amount);
  return res;
}

// ---------- Limites do Pix ----------

const PIX_CAP: Record<BankDef['kind'], { day: number; night: number }> = {
  publico: { day: 3000, night: 1000 }, digital: { day: 5000, night: 1000 }, tradicional: { day: 4000, night: 1000 }, premium: { day: 20000, night: 5000 },
};
export const isNight = (t: number) => hourOf(t) >= 20 || hourOf(t) < 6;

export interface PixAccount { id: string; label: string; bankId: string; balance: number; dayCap: number; nightCap: number; used: number; left: number; night: boolean }

/** Contas de onde dá para mandar Pix, com saldo e quanto ainda cabe no limite de hoje. */
export function pixAccounts(s: GameState): PixAccount[] {
  const f = ensureMoney(s);
  const g = ensureGifts(s);
  const list: { id: string; bankId: string; balance: number }[] = [{ id: 'main', bankId: f.mainBank ?? 'caixa', balance: mainBalance(s) }, ...f.banks!.map((a) => ({ id: a.id, bankId: a.bankId, balance: a.balance }))];
  const night = isNight(s.now);
  return list.map((a) => {
    const cap = PIX_CAP[bankById(a.bankId).kind];
    const rec = g.pixUsed[a.id];
    const used = rec && rec.day === dayNum(s) ? rec.used : 0;
    const eff = night ? Math.min(cap.day, cap.night) : cap.day;
    return { id: a.id, label: bankById(a.bankId).short, bankId: a.bankId, balance: a.balance, dayCap: cap.day, nightCap: cap.night, used, left: Math.max(0, round2(eff - used)), night };
  });
}

// ---------- Efeitos ----------

const AFF: Record<Tier, number> = { amou: 8, gostou: 5, ok: 2, estranhou: -0.5, ofendeu: -5 };
const ROM: Record<Tier, number> = { amou: 7, gostou: 4, ok: 1, estranhou: -1, ofendeu: -5 };
const DEPTH: Record<Tier, number> = { amou: 3, gostou: 1.8, ok: 0.6, estranhou: 0, ofendeu: -1.5 };

function applyEffects(s: GameState, p: Person, tier: Tier, o: { mult?: number; occasion?: Occasion; helped?: boolean; trust?: number }) {
  const day = dayNum(s);
  const k = 'gfx-' + p.id;
  const crowded = s.counters[k] === day; // segundo agrado no mesmo dia vale menos
  s.counters[k] = day;
  let mult = (o.mult ?? 1) * (crowded && tier !== 'ofendeu' ? 0.35 : 1);
  if (o.occasion && tier !== 'ofendeu' && tier !== 'estranhou') mult *= 1 + Math.min(0.4, o.occasion.boost * 0.25);
  p.affinity = clamp(p.affinity + AFF[tier] * mult);
  p.lastContact = s.now;
  if (isRomantic(s, p) && p.role !== 'amigo') p.romance = clamp(p.romance + ROM[tier] * mult);
  const pazes = o.occasion?.id === 'pazes' && (tier === 'amou' || tier === 'gostou');
  if (isFriendly(p)) bondGain(s, p, DEPTH[tier] * mult, { trust: (tier === 'amou' ? 2 : tier === 'gostou' ? 1 : tier === 'ofendeu' ? -2 : 0) + (o.trust ?? 0), grudge: pazes ? -10 : tier === 'ofendeu' ? 5 : 0 });
  if (pazes) { const t = ensureTalk(s, p.id); t.angryUntil = 0; }
  if (tier === 'amou') s.needs.happiness = clamp(s.needs.happiness + 2.5);
  else if (tier === 'gostou') s.needs.happiness = clamp(s.needs.happiness + 1.2);
  else if (tier === 'ofendeu') s.needs.stress = clamp(s.needs.stress + 2);
}

function addLogEntry(s: GameState, e: Omit<GiftLog, 'id' | 't'>) {
  const g = ensureGifts(s);
  g.log.unshift({ id: uid(s, 'gl'), t: s.now, ...e });
  if (g.log.length > 120) g.log.length = 120;
  if (e.kind === 'presente') g.total += e.amount; else g.pixTotal += e.amount;
}

function remember(s: GameState, p: Person, g: GiftDef, j: Judged, label: string) {
  if (j.tier !== 'amou' || !j.occasion || !['aniversario', 'namorados', 'namoro', 'natal', 'maes', 'pais'].includes(j.occasion.id)) return;
  const tone = toneOf(s, p);
  if (!(tone === 'parceiro' || tone === 'familia' || (isFriendly(p) && friendLevel(s, p) >= 4))) return;
  const y = dateParts(s.now).y;
  recordMemory(s, {
    key: `presente:${p.id}:${y}:${j.occasion.id}`, category: 'vida', title: `O presente que ${shortName(p)} amou`, desc: `${j.occasion.label}: ${label} para ${p.name}. A reação foi das melhores.`,
    place: cityById(s.location.cityId).name, art: g.emoji, hue: clubHue(s), details: [{ label: 'Presente', value: label }, { label: 'Ocasião', value: j.occasion.label }, { label: 'Valor', value: brl(g.price) }],
  });
}

// ---------- Presentear ----------

export interface SendGiftOpts {
  mode: 'mao' | 'resenha';
  /** 'agora' ou 'aniversario' (agenda a entrega para 9h do aniversário) */
  when?: 'agora' | 'aniversario';
  note?: string;
  pay: PayChoice;
  realNow?: number;
}

/** Taxa de entrega e prazo (min) conforme a distância. */
export function deliveryQuote(s: GameState, p: Person): { fee: number; hours: number; sameCity: boolean } {
  const sameCity = personCity(p, s.character.homeCityId) === s.location.cityId;
  return sameCity ? { fee: 18, hours: 2, sameCity } : { fee: 42, hours: 30, sameCity };
}

export function nextBirthdayAt(p: Person, now: number): number {
  const b = dateParts(p.birth);
  const y = dateParts(now).y;
  for (const yy of [y, y + 1]) {
    const t = mk(yy, b.m, b.d, 9);
    if (t > now) return t;
  }
  return mk(y + 1, b.m, b.d, 9);
}

export function canHandDeliver(s: GameState, p: Person): string | null {
  if (s.location.transit) return 'Você está em viagem.';
  if (personCity(p, s.character.homeCityId) !== s.location.cityId) return `${shortName(p)} mora em ${cityById(personCity(p, s.character.homeCityId)).name}. Mande pelo Resenha.`;
  return null;
}

export function sendGift(s: GameState, personId: string, giftId: string, o: SendGiftOpts): Res {
  const p = person(s, personId);
  if (!p) return fail('Pessoa não encontrada.');
  const g = giftById(giftId);
  if (!giftOptions(s, p).some((x) => x.id === g.id)) return fail('Esse presente não faz sentido para essa pessoa.');
  ensureGifts(s);
  ensurePhone(s);
  const note = (o.note ?? '').trim().slice(0, 140);
  const label = giftLabel(s, p, g);
  const sched = o.mode === 'resenha' && o.when === 'aniversario';
  if (o.mode === 'mao') {
    const why = canHandDeliver(s, p);
    if (why) return fail(why);
  }
  const q = deliveryQuote(s, p);
  const fee = o.mode === 'resenha' ? q.fee : 0;
  const total = g.price + fee;
  const res = debit(s, total, 'presentes', `Presente para ${shortName(p)}: ${label}${fee ? ' (com entrega)' : ''}`, o.pay);
  if (!res.ok) return fail(res.error ?? 'Não foi possível pagar.');
  const chat = chatForPerson(s, p.id);
  const media: ChatMedia = { kind: 'presente', emoji: g.emoji, name: label };
  if (o.mode === 'mao') {
    pushMsg(s, chat, 'me', note || `Trouxe um presentinho pra você 🎁`, { media, status: 'lida' });
    doTimedAction(s, 'social', `Entregando presente a ${shortName(p)}`, 30);
    return settle(s, p, g, label, note, o.realNow, true);
  }
  const due = sched ? nextBirthdayAt(p, s.now) : s.now + q.hours * HOUR + R(s).int(0, 40) * MIN;
  pushMsg(s, chat, 'me', note || (sched ? 'Seu presente chega no seu dia 🎂' : 'Mandei um presentinho! Deve chegar já já 🎁'), { media, status: 'entregue' });
  ensureGifts(s).deliveries.push({ id: uid(s, 'dl'), personId: p.id, giftId: g.id, price: g.price, fee, note, due, at: s.now, clubId: giftClub(s, p, g), src: accountSrc(s, o.pay) });
  return ok(sched ? `${label} agendado para o aniversário de ${shortName(p)} (${fmtDate(due)}).` : `${label} a caminho de ${shortName(p)}. Chega em ~${q.sameCity ? '2 horas' : '1 dia'}.`);
}

function accountSrc(s: GameState, pay: PayChoice) { return pay.type === 'saldo' ? accountLabel(s, pay.from) : 'cartão'; }

/** Entrega feita (em mãos ou pela transportadora): julga, aplica efeitos e a pessoa reage no Resenha. */
function settle(s: GameState, p: Person, g: GiftDef, label: string, note: string, realNow: number | undefined, inPerson: boolean): Res {
  const j = judgeGift(s, p, g, { note });
  const lines = giftReactionLines(s, p, g, j);
  applyEffects(s, p, j.tier, { occasion: j.occasion });
  // descobertas: o que deu certo ou errado vira gosto conhecido
  if (j.tier === 'amou' || j.tier === 'gostou') learn(s, p, 'loves', j.loved);
  if ((j.tier === 'estranhou' || j.tier === 'ofendeu') && j.hated.length) learn(s, p, 'hates', j.hated);
  addLogEntry(s, { kind: 'presente', personId: p.id, name: g.id, emoji: g.emoji, amount: g.price, tier: j.tier, occasion: j.occasion?.id, note: note || undefined });
  const chat = chatForPerson(s, p.id);
  const mine = [...chat.messages].reverse().find((m) => m.from === 'me' && m.media?.kind === 'presente');
  if (mine) mine.reaction = { by: p.id, emoji: TIER_REACT[j.tier] };
  const sticker = TIER_STICKER[j.tier] ?? (j.tier === 'gostou' ? R(s).pick(STICKER.carinho) : undefined);
  sendReaction(s, p, lines, realNow, inPerson ? undefined : sticker);
  remember(s, p, g, j, label);
  if (isFriendly(p) && j.tier === 'ofendeu') addLog(s, '😠', `${shortName(p)} se ofendeu com o presente (${label}).`, p.id);
  else if (isFriendly(p) && j.tier === 'amou') addLog(s, '🎁', `${shortName(p)} amou o presente (${label}).`, p.id);
  const t = TIER_INFO[j.tier];
  const extra = j.hated.length ? ' Não é a praia dele(a).' : j.loved.length && (j.tier === 'amou' || j.tier === 'gostou') ? ' Combinou com o gosto!' : '';
  return { ok: true, msg: `${t.emoji} ${shortName(p)} ${j.tier === 'ofendeu' ? 'se ofendeu' : j.tier === 'estranhou' ? 'estranhou' : j.tier === 'ok' ? 'achou ok' : j.tier === 'gostou' ? 'gostou' : 'amou'} ${label}.${extra}` };
}

/** Entregas pendentes: chamado a cada passo do relógio. */
export function giftsStep(s: GameState) {
  const g = s.gifts;
  if (!g?.deliveries.length) return;
  const due = g.deliveries.filter((d) => d.due <= s.now);
  if (!due.length) return;
  g.deliveries = g.deliveries.filter((d) => d.due > s.now);
  for (const d of due) {
    const p = person(s, d.personId);
    if (!p) { earn(s, d.price + d.fee, 'presentes', 'Reembolso de presente'); continue; }
    const def = giftById(d.giftId);
    const label = giftLabel(s, p, def);
    const r = settle(s, p, def, label, d.note, undefined, false);
    notify(s, `🎁 ${shortName(p)} recebeu o presente`, r.msg, 'social');
  }
}

// ---------- Pix personalizado ----------

export interface SendPixOpts {
  personId: string;
  amount: number;
  kind: PixKind;
  from: string;
  note?: string;
  realNow?: number;
}

export function pixError(s: GameState, o: Pick<SendPixOpts, 'personId' | 'amount' | 'kind' | 'from'>): string | null {
  const p = person(s, o.personId);
  if (!p) return 'Pessoa não encontrada.';
  const amount = round2(o.amount);
  if (!(amount >= 1)) return 'Informe um valor de pelo menos R$ 1.';
  if (amount > 100000) return 'Valor alto demais para um Pix.';
  const acc = pixAccounts(s).find((a) => a.id === o.from);
  if (!acc) return 'Conta não encontrada.';
  if (o.kind === 'pagar') {
    const owe = peekBond(s, p).iOwe;
    if (owe <= 0) return `Você não deve nada a ${shortName(p)}.`;
    if (amount > owe + 0.004) return `Você deve só ${brl(owe, true)} a ${shortName(p)}.`;
  }
  if (acc.balance + 0.004 < amount) return `Saldo insuficiente no ${acc.label}: ${brl(acc.balance, true)}.`;
  if (amount > acc.left + 0.004) {
    return acc.night && acc.left < acc.dayCap - acc.used
      ? `Limite noturno do Pix no ${acc.label}: restam ${brl(acc.left, true)} até as 6h (de dia o limite é ${brl(acc.dayCap)}).`
      : `Limite diário do Pix no ${acc.label}: restam ${brl(acc.left, true)} hoje (máximo ${brl(acc.dayCap)}).`;
  }
  return null;
}

const NOTE_DEFAULT: Record<PixKind, string> = { presente: 'Um mimo pra você 🎁', ajuda: 'Pra ajudar no que precisar 🤝', emprestimo: 'Depois a gente acerta 😉', pagar: 'Pagando o que te devo 🤝' };

const PIX_LINES: Record<'amou' | 'gostou' | 'ok' | 'estranhou' | 'ofendeu', LinePool> = {
  amou: {
    familia: ['Meu Deus, filho(a)!! Não precisava, mas chegou numa hora tão boa 🥹❤️', 'Que carinho... Obrigad{o|a} de coração!'],
    parceiro: ['Amor!! Que gesto lindo 😍 Obrigad{o|a} de verdade', 'Você é demais, sabia? Te amo ❤️'],
    amigo: ['MANO!! Chegou aqui o Pix, tô emocionado(a) 😭🔥', 'Você é o cara, de verdade. Valeu demais!!'],
    colega: ['Nossa, que gentileza! Valeu mesmo!', 'Fiquei sem palavras, obrigad{o|a}!'],
    rival: ['Tá bom, você ganhou meu respeito 🤝', 'Eita... isso foi bonito. Valeu.'],
  },
  gostou: {
    familia: ['Que bom, filho(a), obrigad{o|a}! ❤️', 'Chegou aqui! Valeu pelo carinho 😊'],
    parceiro: ['Aaw, obrigad{o|a}, amor! ❤️', 'Que fofo! Chegou certinho 😘'],
    amigo: ['Opa, chegou! Valeu demais 🤜🤛', 'Brabo! Obrigad{o|a}, mano.'],
    colega: ['Chegou, valeu! 😊', 'Que legal, obrigad{o|a}!'],
    rival: ['Hm, valeu aí.', 'Não esperava. Obrigad{o|a}.'],
  },
  ok: {
    familia: ['Obrigad{o|a}, filho(a) 🙂', 'Chegou aqui, valeu!'],
    parceiro: ['Obrigad{o|a}, amor 🙂', 'Chegou! Valeu ❤️'],
    amigo: ['Valeu! 🙂', 'Chegou aqui, brigad{o|a}.'],
    colega: ['Valeu!', 'Recebi, obrigad{o|a}.'],
    rival: ['Ah, valeu.', 'Recebi.'],
  },
  estranhou: {
    familia: ['Ué, filho(a), por que esse Pix? Tá tudo bem? 😅', 'Nossa, pouquinho assim? Brincadeira, valeu 😅'],
    parceiro: ['Hm... é um Pix? Sem nem uma flor? 😅', 'Ah... obrigad{o|a}, amor. Foi... prático 😬'],
    amigo: ['Kkkk que isso, um Pix assim do nada? Valeu 😅', 'Opa, obrigad{o|a}. Foi pra quê mesmo?'],
    colega: ['Hã? Obrigad{o|a}, mas pra quê isso? 😅', 'Ficou estranho, mas valeu.'],
    rival: ['Kkkk tá me comprando? 😂', 'Pix de rival... suspeito.'],
  },
  ofendeu: {
    familia: ['Não preciso do seu dinheiro, preciso da sua atenção 😕', 'Isso me magoou, filho(a).'],
    parceiro: ['Pix?? É só isso que você tem pra mim? 😒', 'Fiquei chatead{o|a}. Dinheiro não resolve tudo, amor.'],
    amigo: ['Tá me pagando pra eu te ignorar? 😠', 'Não é assim que se acerta, mano.'],
    colega: ['Isso foi deslocado, desculpa dizer.', 'Não aceito isso, devolvo.'],
    rival: ['Tá tentando me humilhar? 😡', 'Fica com o seu dinheiro.'],
  },
};

function pixTier(s: GameState, p: Person, o: { amount: number; kind: PixKind; note?: string; occasion?: Occasion; crisis?: boolean }): { tier: Tier; ratio: number } {
  const ratio = o.amount / comfortPix(s, p);
  const tone = toneOf(s, p);
  let sc = 1.2;
  if (o.occasion) sc += o.occasion.boost * 0.9;
  if (o.crisis) sc += 2.4;
  if (ratio >= 8) sc -= tone === 'parceiro' || tone === 'familia' ? 0.8 : 3;
  else if (ratio >= 3) sc -= tone === 'parceiro' || tone === 'familia' ? 0 : 1.4;
  else if (ratio >= 0.6) sc += 1;
  else if (ratio >= 0.2) sc += 0.4;
  else sc -= 0.8;
  if (o.kind === 'ajuda' && ratio >= 0.3) sc += 0.6;
  sc += noteScore(o.note);
  if (tone === 'parceiro' && !o.occasion && !o.note?.trim()) sc -= 0.8; // Pix seco para quem você ama
  sc += (R(s).next() - 0.5) * 1.2;
  if ((ensureTalk(s, p.id).angryUntil ?? 0) > s.now) sc -= 1;
  return { tier: tierOf(sc), ratio };
}

const PIX_AFF: Record<Tier, number> = { amou: 6, gostou: 4, ok: 1.5, estranhou: -0.5, ofendeu: -3 };

/** Pix com valor livre, conta de origem, recado e reação da pessoa. */
export function sendPixTo(s: GameState, o: SendPixOpts): Res {
  const err = pixError(s, o);
  if (err) return fail(err);
  const p = person(s, o.personId)!;
  ensureGifts(s);
  ensurePhone(s);
  const amount = round2(o.amount);
  const note = (o.note ?? '').trim().slice(0, 140);
  const family = isFamilyRole(p.role);
  const cat = o.kind === 'emprestimo' || o.kind === 'pagar' ? 'outros' : family ? 'familia' : 'presentes';
  const kindLabel = PIX_KINDS.find((k) => k.id === o.kind)!.label.toLowerCase();
  const res = debit(s, amount, cat, `Pix para ${shortName(p)} (${kindLabel})`, { type: 'saldo', from: o.from });
  if (!res.ok) return fail(res.error ?? 'Não foi possível enviar.');
  const g = s.gifts!;
  const rec = g.pixUsed[o.from];
  g.pixUsed[o.from] = { day: dayNum(s), used: round2((rec && rec.day === dayNum(s) ? rec.used : 0) + amount) };
  const bank = accountLabel(s, o.from);
  const chat = chatForPerson(s, p.id);
  const sent = pushMsg(s, chat, 'me', note || NOTE_DEFAULT[o.kind], { media: { kind: 'pix', amount, bank, label: kindLabel }, status: 'entregue' });
  p.lastContact = s.now;
  const toneP = toneOf(s, p);

  // dívidas
  if (o.kind === 'pagar') {
    const b = bondOf(s, p);
    const left = round2(b.iOwe - amount);
    const full = left <= 0.004;
    b.iOwe = full ? 0 : left;
    if (full) { b.iOweSince = 0; b.defaulted = false; }
    const late = (s.now - b.iOweSince) / DAY > 30;
    bondGain(s, p, (full ? (late ? 1 : 2.5) : 0.8), { trust: full ? (late ? 4 : 10) : 3, grudge: full ? (late ? -6 : -12) : -3 });
    const lines = full
      ? [fill(late ? 'Chegou o Pix de {v}. Antes tarde do que nunca 😅' : 'Recebi os {v}, valeu pela palavra! 🤝', p, { v: brl(amount, true) })]
      : [fill('Chegou {v}! Ainda faltam {r}, mas tô vendo que você tá querendo pagar 👍', p, { v: brl(amount, true), r: brl(left, true) })];
    sendReaction(s, p, lines, o.realNow);
    sent.reaction = { by: p.id, emoji: full ? '🤝' : '👍' };
    addLog(s, '🤝', full ? `Você quitou ${brl(amount, true)} com ${shortName(p)}.` : `Você pagou parte da dívida (${brl(amount, true)}); faltam ${brl(left, true)}.`, p.id);
    addLogEntry(s, { kind: 'pix', personId: p.id, name: kindLabel, emoji: '💸', amount, bank, pixKind: o.kind, note: note || undefined });
    return ok(full ? `Dívida com ${shortName(p)} quitada. Confiança em alta. 🤝` : `Pix de ${brl(amount, true)} abateu a dívida. Faltam ${brl(left, true)}.`);
  }
  if (o.kind === 'emprestimo') {
    const gives = !(['pai', 'mae', 'avo'].includes(p.role) || p.role === 'filho');
    if (gives) addOwesMe(s, p, amount);
    const lv = isFriendly(p) ? friendLevel(s, p) : 3;
    const lines = gives
      ? [fill(R(s).pick(['Salvou minha vida!! Te devolvo logo 🙏', 'Valeu demais! Anota aí que eu te pago 🤝', 'Chegou! Pode deixar que eu devolvo, juro']), p, {}), ...(note ? [] : [])]
      : [fill(R(s).pick(['Obrigad{o|a}, filho(a). Vou guardar direitinho ❤️', 'Chegou, valeu. Mas não precisava devolver nada!']), p, {})];
    if (lv < 2 && gives) lines.push('Eita, confia em mim assim? 😅');
    bondGain(s, p, 1, { trust: 3 });
    p.affinity = clamp(p.affinity + 1.5);
    sendReaction(s, p, lines, o.realNow);
    sent.reaction = { by: p.id, emoji: '🙏' };
    closeCrisis(s, p, amount, 'emprestimo');
    addLogEntry(s, { kind: 'pix', personId: p.id, name: kindLabel, emoji: '📒', amount, bank, pixKind: o.kind, note: note || undefined });
    return ok(gives ? `Emprestou ${brl(amount, true)} para ${shortName(p)}. Cobre depois em Finanças.` : `${brl(amount, true)} enviados para ${shortName(p)}.`);
  }

  // presente / ajuda
  const crisisHelped = closeCrisis(s, p, amount, o.kind);
  const occ = occasionsNow(s, p)[0];
  const { tier, ratio } = pixTier(s, p, { amount, kind: o.kind, note, occasion: occ, crisis: crisisHelped });
  // gente que não é tão próxima devolve o excedente de um Pix exagerado
  let refunded = 0;
  if (ratio >= 4 && !(toneP === 'parceiro' || toneP === 'familia') && !crisisHelped) {
    refunded = round2(Math.min(amount - comfortPix(s, p) * 2, amount * 0.85));
    if (refunded >= 5) earn(s, refunded, 'outros', `Devolução parcial do Pix de ${shortName(p)}`);
    else refunded = 0;
  }
  const pool = PIX_LINES[tier][toneP];
  const lines = [fill(R(s).pick(pool), p, {})];
  if (refunded) lines.push(`Não posso aceitar tudo isso! Devolvi ${brl(refunded, true)}, tá? 🙏`);
  else if (crisisHelped) lines.push('Você apareceu justo quando eu mais precisava. Nunca esqueço 🥹');
  if (occ && (tier === 'amou' || tier === 'gostou') && OCC_LINES[occ.id] && lines.length < 3) lines.push(fill(R(s).pick(OCC_LINES[occ.id]!), p, {}));
  const day = dayNum(s);
  const kx = 'pfx-' + p.id;
  const crowded = s.counters[kx] === day;
  s.counters[kx] = day;
  const mult = (crowded && tier !== 'ofendeu' ? 0.3 : 1) * (o.kind === 'ajuda' ? 0.8 : 1);
  p.affinity = clamp(p.affinity + PIX_AFF[tier] * mult);
  if (toneP === 'parceiro' || (p.romance > 0 && p.role !== 'amigo')) p.romance = clamp(p.romance + (tier === 'amou' ? 4 : tier === 'gostou' ? 2.5 : tier === 'ofendeu' ? -4 : 0.5) * mult);
  if (isFriendly(p)) bondGain(s, p, DEPTH[tier] * 0.7 * mult, { trust: (o.kind === 'ajuda' ? 4 : 1.2) * (tier === 'ofendeu' ? -1 : 1), grudge: occ?.id === 'pazes' && tier !== 'ofendeu' ? -8 : tier === 'ofendeu' ? 4 : 0 });
  if (occ?.id === 'pazes' && (tier === 'amou' || tier === 'gostou')) ensureTalk(s, p.id).angryUntil = 0;
  if (tier === 'amou' || tier === 'gostou') s.needs.happiness = clamp(s.needs.happiness + 1.5);
  sendReaction(s, p, lines, o.realNow, tier === 'amou' ? R(s).pick(STICKER.carinho) : undefined);
  sent.reaction = { by: p.id, emoji: TIER_REACT[tier] };
  const net = round2(amount - refunded);
  addLogEntry(s, { kind: 'pix', personId: p.id, name: kindLabel, emoji: o.kind === 'ajuda' ? '🤝' : '🎁', amount: net, tier, occasion: occ?.id, bank, pixKind: o.kind, note: note || undefined });
  if (o.kind === 'ajuda' && isFriendly(p) && (tier === 'amou' || tier === 'gostou')) addLog(s, '🤝', `Você ajudou ${shortName(p)} com ${brl(net, true)}.`, p.id);
  return { ok: true, msg: `${TIER_INFO[tier].emoji} Pix de ${brl(amount, true)} para ${shortName(p)}${refunded ? ` (devolveu ${brl(refunded, true)})` : ''}. ${TIER_INFO[tier].label}.` };
}

/** Se a pessoa tinha pedido grana (crise aberta), o Pix responde ao pedido. Retorna se ajudou de fato. */
function closeCrisis(s: GameState, p: Person, amount: number, kind: PixKind): boolean {
  const c = s.friends?.crises?.find((x) => x.personId === p.id && x.kind === 'grana' && x.status === 'aberta');
  if (!c) return false;
  const ratio = amount / Math.max(1, c.amount);
  if (ratio < 0.9) { c.amount = Math.max(10, Math.round((c.amount - amount) / 10) * 10); return false; }
  c.status = 'ajudou';
  const m = s.phone.chats.find((x) => x.id === c.chatId)?.messages.find((x) => x.id === c.msgId);
  if (m) m.answered = true;
  bondGain(s, p, kind === 'ajuda' ? 7 : 3, { trust: kind === 'ajuda' ? 10 : 6, grudge: -8 });
  s.fan.reputation = clamp(s.fan.reputation + 0.5);
  addLog(s, '💸', `Você respondeu ao pedido de ${shortName(p)} com ${brl(amount, true)}.`, p.id);
  return true;
}

/** Valores sugeridos para Pix: o que faz sentido agora. */
export function pixSuggestions(s: GameState, p: Person, kind: PixKind): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = [];
  const b = peekBond(s, p);
  if (kind === 'pagar' && b.iOwe > 0) { out.push({ label: 'Tudo', value: round2(b.iOwe) }); if (b.iOwe > 40) out.push({ label: 'Metade', value: round2(b.iOwe / 2) }); return out; }
  const c = s.friends?.crises?.find((x) => x.personId === p.id && x.kind === 'grana' && x.status === 'aberta');
  if (c && (kind === 'ajuda' || kind === 'emprestimo')) out.push({ label: `Pedido: ${brl(c.amount)}`, value: c.amount });
  for (const v of [20, 50, 100, 200, 500]) if (!out.some((x) => x.value === v)) out.push({ label: brl(v), value: v });
  return out;
}

const NOTES_BY_KIND: Record<PixKind, string[]> = {
  presente: ['Parabéns! 🎂', 'Toma uma por minha conta 🍻', 'Pro lanche do jogo ⚽', 'Obrigado por tudo ❤️', 'Pensei em você 💛'],
  ajuda: ['Pra ajudar no aperto 🤝', 'Conta comigo, sempre 🤜🤛', 'Sem pressa, tá? ❤️', 'Amigo é pra essas horas', 'Qualquer coisa me chama'],
  emprestimo: ['Me paga quando der 😉', 'Anota aí, a gente acerta depois 📒', 'Sem juros, só amizade 🤝', 'Até o fim do mês, pode ser?'],
  pagar: ['Foi mal a demora 🙏', 'Tamo quites 🤝', 'Obrigado por esperar', 'Valeu por quebrar o galho'],
};
/** Recados prontos para o Pix: mudam com o tipo e com a ocasião (aniversário primeiro). */
export function pixNotes(kind: PixKind, occasion?: OccId): string[] {
  const base = NOTES_BY_KIND[kind];
  return occasion === 'aniversario' ? ['Parabéns! 🎂', ...base.filter((n) => n !== 'Parabéns! 🎂')] : base;
}

// ---------- Dia a dia ----------

const BACK: { id: string; name: string; category: 'cachecol' | 'camisa' | 'bola' | 'lembranca' | 'eletronico' | 'casa'; value: number; min: number }[] = [
  { id: 'back-cachecol', name: 'Cachecol do clube', category: 'cachecol', value: 95, min: 0 },
  { id: 'back-meias', name: 'Kit de meias do time', category: 'lembranca', value: 45, min: 0 },
  { id: 'back-cerveja', name: 'Caixa de cerveja artesanal', category: 'lembranca', value: 95, min: 0 },
  { id: 'back-planta', name: 'Vaso de planta', category: 'casa', value: 55, min: 0 },
  { id: 'back-bola', name: 'Bola de futebol', category: 'bola', value: 190, min: 150 },
  { id: 'back-fone', name: 'Fone Bluetooth', category: 'eletronico', value: 260, min: 250 },
  { id: 'back-camisa', name: 'Camisa retrô', category: 'camisa', value: 420, min: 400 },
];

/** Quem recebeu presente seu retribui no seu aniversário (item no acervo + mensagem). */
function reciprocity(s: GameState) {
  const g = ensureGifts(s);
  const r = R(s);
  for (const p of s.people) {
    if (p.role === 'conhecido' || p.role === 'rival' || isKid(s, p)) continue;
    const gotYear = g.log.filter((l) => l.personId === p.id && s.now - l.t < 365 * DAY && (l.tier === 'amou' || l.tier === 'gostou' || l.tier === 'ok') && (l.kind === 'presente' || l.pixKind === 'presente'));
    if (!gotYear.length) continue;
    const tone = toneOf(s, p);
    if (!(tone === 'parceiro' || tone === 'familia' || (isFriendly(p) && friendLevel(s, p) >= 3))) continue;
    const spent = gotYear.reduce((a, l) => a + l.amount, 0);
    const budget = Math.min(500, Math.max(50, spent * 0.7));
    const options = BACK.filter((b) => b.value <= budget * 1.3 && b.min <= budget);
    const it = options.length ? r.pick(options) : BACK[0];
    const club = clubById(s.character.clubId);
    const name = it.id === 'back-cachecol' ? `Cachecol do ${club.name} (de ${shortName(p)})` : `${it.name} (de ${shortName(p)})`;
    s.inventory.push({ id: uid(s, 'i'), itemId: it.id, name, category: it.category, acquiredAt: s.now, note: `Presente de aniversário de ${p.name}`, displayed: it.category === 'cachecol' || it.category === 'camisa', value: it.value });
    sendReaction(s, p, [`Parabéns!! 🎂 Seu presente: ${it.name.toLowerCase()}. Retribuindo o carinho de sempre 🎁`], undefined);
    notify(s, `🎁 Presente de ${shortName(p)}`, `${shortName(p)} retribuiu com ${it.name}. Está no seu acervo.`, 'social');
    s.needs.happiness = clamp(s.needs.happiness + 2);
  }
}

/** Todo dia: lembra aniversários importantes e cobra quem esqueceu. */
export function giftsDaily(s: GameState) {
  const g = ensureGifts(s);
  const today = startOfDay(s.now);
  // hoje é aniversário de gente próxima: lembrete
  for (const b of birthdaysOn(s, today)) {
    if (b.self) { reciprocity(s); continue; }
    const p = s.people.find((x) => x.name === b.name);
    if (!p) continue;
    const tone = toneOf(s, p);
    if (!(tone === 'parceiro' || tone === 'familia' || (isFriendly(p) && friendLevel(s, p) >= 3))) continue;
    notify(s, `🎂 Hoje é aniversário de ${shortName(p)}`, 'Que tal um presente ou um Pix com recado? Esquecer pesa.', 'social');
  }
  // ontem foi aniversário de gente próxima e você nem lembrou
  const yesterday = today - DAY;
  for (const b of birthdaysOn(s, yesterday)) {
    if (b.self) continue;
    const p = s.people.find((x) => x.name === b.name);
    if (!p) continue;
    const tone = toneOf(s, p);
    const lv = isFriendly(p) ? friendLevel(s, p) : 0;
    if (!(tone === 'parceiro' || tone === 'familia' || lv >= 4)) continue;
    const gave = g.log.some((l) => l.personId === p.id && l.t >= yesterday && l.t < today + 6 * HOUR);
    const chat = s.phone?.chats.find((c) => c.personId === p.id);
    const wrote = !!chat?.messages.some((m) => m.from === 'me' && m.t >= yesterday && m.t < today);
    const calledOrMet = p.lastContact >= yesterday && p.lastContact < today;
    if (gave || wrote || calledOrMet) continue;
    ensurePhone(s);
    const lines = tone === 'parceiro' ? ['Esqueceu meu aniversário?? 😢', 'Depois a gente conversa, tá?'] : tone === 'familia' ? ['Nem uma mensagem no meu aniversário, hein? 😕'] : ['Nem um parabéns, hein? Tô vendo 👀'];
    sendReaction(s, p, lines, undefined);
    p.affinity = clamp(p.affinity - (tone === 'parceiro' ? 7 : tone === 'familia' ? 3 : 3));
    if (tone === 'parceiro') p.romance = clamp(p.romance - 6);
    if (isFriendly(p)) bondGain(s, p, -0.5, { trust: -2, grudge: 6 });
    notify(s, `Esqueceu o aniversário de ${shortName(p)}? 😬`, `${shortName(p)} ficou chateado(a). Mande uma mensagem, um Pix ou um presente atrasado.`, 'alerta');
  }
  // entradas muito antigas saem do histórico
  g.log = g.log.filter((l) => s.now - l.t < 400 * DAY);
}

/** Resumo para a tela: gasto com presentes/Pix, mais presenteado e entregas a caminho. */
export function giftsSummary(s: GameState) {
  const g = ensureGifts(s);
  const since = s.now - 365 * DAY;
  const recent = g.log.filter((l) => l.t >= since);
  const byPerson: Record<string, number> = {};
  for (const l of recent) byPerson[l.personId] = (byPerson[l.personId] ?? 0) + l.amount;
  const top = Object.entries(byPerson).sort((a, b) => b[1] - a[1])[0];
  return {
    spent: recent.reduce((a, l) => a + l.amount, 0),
    count: recent.length,
    top: top ? { person: person(s, top[0]), amount: top[1] } : null,
    pending: g.deliveries,
  };
}

export { TAG_INFO, GIFT_TAGS };
