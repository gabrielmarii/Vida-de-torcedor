// Família torcedora: levar o filho ou sobrinho ao primeiro jogo, histórias do avô e amuleto
// de herança, e os presentes de torcedor no seu aniversário. O placar NÃO muda.
import { clubById, isRival } from '../data/clubs';
import { buyTicket } from './actions';
import { addMoment } from './phone';
import { charge } from './finance';
import { sendGift, giftOptions, judgeGift, upcomingOccasions, occasionsNow, type Tier } from './gifts';
import { ensureLife } from './life';
import { clubHue, recordMemory } from './memories';
import { giveKidShirt } from './miniFan';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { shortName } from './people';
import { makePerson } from './social';
import { DAY, ageAt, dateParts, mk, startOfDay } from './time';
import type { Fixture, GameState, OwnedItem, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { venueOf } from './world';
import { weatherOf } from './climate';
import { ensureFanLife, flog } from './fanLife';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export interface MirimInfo { loyalty: number; games: number; shirt?: boolean; moments: { t: number; text: string }[] }
export interface FirstGamePlan { kidId: string; fixtureId: string; abafador: boolean; lanche: boolean; camisa: boolean; cedo: boolean; at: number; status: 'marcado' | 'feito' | 'furou'; joy?: number; text?: string }
export interface Heirloom { name: string; emoji: string; from: string; at: number; itemId: string; passedTo?: string; passedName?: string; passedAt?: number }
export interface FamilyState {
  nephews: string[];
  mirim: Record<string, MirimInfo>;
  plans: FirstGamePlan[];
  stories: number;
  lastStory: number;
  tales: string[];
  heirloom?: Heirloom;
  legacyDone: string[];
  giftYears: number[];
  givenLog: { t: number; from: string; item: string }[];
}

export function fam(s: GameState): FamilyState {
  const fl = ensureFanLife(s);
  fl.family ??= { nephews: [], mirim: {}, plans: [], stories: 0, lastStory: 0, tales: [], legacyDone: [], giftYears: [], givenLog: [] };
  return fl.family;
}

const my = (s: GameState) => s.character.clubId;

// ======================= 48. PRIMEIRO JOGO DO MIRIM =======================

export const PREP = {
  abafador: { name: 'Abafador de ruído', emoji: '🎧', price: 35, desc: 'Orelha protegida do barulho da torcida.' },
  lanche: { name: 'Lanche e sorvete', emoji: '🌭', price: 40, desc: 'Barriga cheia, criança feliz.' },
  camisa: { name: 'Camisa com o nome dele(a)', emoji: '👕', price: 120, desc: 'Vestir a camisa do time pela primeira vez.' },
  cedo: { name: 'Chegar cedo, sem correria', emoji: '⏰', price: 0, desc: 'Ver o aquecimento e achar o lugar com calma.' },
} as const;

export const kidName = (p: Person) => (p.nickname ?? p.name.split(' ')[0]);

/** Filhos e sobrinhos de 3 a 17 anos. */
export function mirinsOf(s: GameState): { p: Person; kind: 'filho' | 'sobrinho'; games: number; loyalty: number; shirt: boolean }[] {
  const L = ensureLife(s);
  const F = fam(s);
  const out: { p: Person; kind: 'filho' | 'sobrinho'; games: number; loyalty: number; shirt: boolean }[] = [];
  for (const p of s.people) {
    const age = ageAt(p.birth, s.now);
    if (age < 3 || age > 17) continue;
    if (p.role === 'filho' && L.kids[p.id]) out.push({ p, kind: 'filho', games: L.kids[p.id].games, loyalty: L.kids[p.id].loyalty, shirt: !!L.kids[p.id].shirt });
    else if (F.nephews.includes(p.id)) { const m = (F.mirim[p.id] ??= { loyalty: 40, games: 0, moments: [] }); out.push({ p, kind: 'sobrinho', games: m.games, loyalty: m.loyalty, shirt: !!m.shirt }); }
  }
  return out;
}

export const planFor = (s: GameState, fixtureId: string) => fam(s).plans.find((x) => x.fixtureId === fixtureId && x.status === 'marcado');

/** Jogos em casa nas próximas semanas onde dá para levar a criança. */
export function firstGameOptions(s: GameState): Fixture[] {
  return s.league.fixtures.filter((f) => !f.played && f.home === my(s) && f.kickoff > s.now + DAY && f.kickoff < s.now + 45 * DAY && !f.venue).slice(0, 8);
}

export function planFirstGame(s: GameState, kidId: string, fixtureId: string, prep: { abafador: boolean; lanche: boolean; camisa: boolean; cedo: boolean }): Res {
  const k = mirinsOf(s).find((x) => x.p.id === kidId);
  if (!k) return fail('Escolha um filho ou sobrinho de 3 a 17 anos.');
  if (k.games > 0) return fail(`${kidName(k.p)} já foi a um jogo. Aqui é só a estreia.`);
  const F = fam(s);
  if (F.plans.some((x) => x.kidId === kidId && x.status === 'marcado')) return fail('Já existe um primeiro jogo marcado para essa criança.');
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f || f.played || f.home !== my(s)) return fail('Escolha um jogo em casa.');
  const age = ageAt(k.p.birth, s.now);
  let cost = 0;
  if (prep.abafador) cost += PREP.abafador.price;
  if (prep.lanche) cost += PREP.lanche.price;
  if (prep.camisa && !k.shirt) cost += PREP.camisa.price;
  // ingresso: usa o que já existe (com lugar para a criança) ou compra dois
  const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'valido');
  if (t) {
    if (!t.companions.includes(kidId)) {
      if (t.companions.length + 1 >= t.qty) return fail('Seu ingresso não tem lugar sobrando. Compre mais um e tente de novo.');
      t.companions.push(kidId);
    }
  } else {
    const r = buyTicket(s, f, 'arquibancada', 2, [kidId], 'uber', { type: 'saldo' });
    if (!r.ok) return fail(r.msg);
  }
  if (cost > 0) {
    const res = charge(s, cost, 'familia', `Primeiro jogo de ${kidName(k.p)}`);
    if (!res.ok) return fail(res.error ?? 'Saldo insuficiente para os preparativos.');
  }
  if (prep.camisa && !k.shirt) {
    if (k.kind === 'filho') giveKidShirt(s, k.p, ensureLife(s).kids[kidId], { name: kidName(k.p).toUpperCase(), number: Math.max(1, Math.min(99, age)), teamId: my(s) });
    else { const m = F.mirim[kidId]; m.shirt = true; k.p.affinity = clamp(k.p.affinity + 7); }
  }
  F.plans.unshift({ kidId, fixtureId, abafador: prep.abafador, lanche: prep.lanche, camisa: prep.camisa || k.shirt, cedo: prep.cedo, at: s.now, status: 'marcado' });
  if (F.plans.length > 12) F.plans.length = 12;
  return ok(`Primeiro jogo de ${kidName(k.p)} marcado: ${clubById(f.home).short} x ${clubById(f.away).short}. ${t ? '' : 'Ingressos comprados.'}`);
}

function firstGameOnStadium(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const F = fam(s);
  const plan = F.plans.find((x) => x.fixtureId === f.id && x.status === 'marcado');
  if (!plan) return;
  const kid = s.people.find((p) => p.id === plan.kidId);
  if (!kid) { plan.status = 'furou'; return; }
  const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
  const name = kidName(kid);
  if (!t || !t.companions.includes(kid.id)) {
    plan.status = 'furou'; plan.text = `${name} ficou em casa esperando.`;
    notify(s, 'O primeiro jogo furou 😞', `${name} ficou na saudade: você foi ao jogo sem levar. Marque outro!`, 'alerta');
    return;
  }
  const age = ageAt(kid.birth, s.now);
  const r = R(s);
  const w = weatherOf(venueOf(f).cityId, f.kickoff);
  let joy = 45 + (result === 'V' ? 22 : result === 'E' ? 6 : -12);
  joy += plan.abafador ? 10 : age < 8 ? -18 : -6;
  joy += plan.lanche ? 8 : -5;
  joy += plan.camisa ? 8 : 0;
  joy += plan.cedo ? 6 : -4;
  if (w.raining) joy -= 6;
  joy = Math.round(clamp(joy + r.int(-6, 6)));
  plan.joy = joy;
  plan.status = 'feito';
  const tier = joy >= 75 ? 'inesquecível' : joy >= 50 ? 'ótimo' : joy >= 30 ? 'cansativo' : 'choroso';
  const flavor = tier === 'inesquecível' ? `${name} gritou o gol com a voz toda e dormiu no colo na volta.` : tier === 'ótimo' ? `${name} se divertiu e pediu pra voltar.` : tier === 'cansativo' ? `${name} bocejou no segundo tempo, mas gostou da pipoca.` : `${name} ${plan.abafador ? 'estranhou a multidão' : 'se assustou com o barulho'} e pediu para ir embora no intervalo.`;
  plan.text = flavor;
  const L = ensureLife(s);
  const info = L.kids[kid.id];
  const gain = Math.round(joy / 4);
  let decided = false;
  if (info) {
    info.loyalty = clamp(info.loyalty + gain);
    info.moments = [{ t: s.now, text: flavor }, ...(info.moments ?? [])].slice(0, 8);
    if (tier === 'inesquecível' && age >= 5 && !info.decided && info.loyalty >= 55) { info.decided = my(s); kid.clubId = my(s); decided = true; }
  } else {
    const m = (F.mirim[kid.id] ??= { loyalty: 40, games: 0, moments: [] });
    m.games += 1;
    m.loyalty = clamp(m.loyalty + gain);
    m.moments = [{ t: s.now, text: flavor }, ...m.moments].slice(0, 8);
    if (tier === 'inesquecível' && age >= 5 && m.loyalty >= 55 && kid.clubId !== my(s)) { kid.clubId = my(s); decided = true; }
  }
  kid.affinity = clamp(kid.affinity + (tier === 'choroso' ? 3 : 8));
  s.needs.happiness = clamp(s.needs.happiness + (joy >= 50 ? 6 : 2));
  s.needs.stress = clamp(s.needs.stress + (tier === 'choroso' ? 4 : -2));
  const stadium = venueOf(f).stadium;
  if (joy >= 50) addMoment(s, 'estadio', `Primeiro jogo de ${name}`, stadium, '🧒', clubHue(s), 3);
  recordMemory(s, {
    key: `primeiro-jogo-mirim:${kid.id}`, category: 'vida', art: '🧒', title: `Primeiro jogo de ${name}`,
    desc: `${flavor} ${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}.`, place: stadium, hue: clubHue(s),
    details: [{ label: 'Clima do dia', value: `${joy} de 100 (${tier})` }, { label: 'Resultado', value: result === 'V' ? 'Vitória' : result === 'E' ? 'Empate' : 'Derrota' }, ...(decided ? [{ label: 'Torcedor novo', value: `Escolheu o ${clubById(my(s)).name}` }] : [])],
  });
  notify(s, `Primeiro jogo de ${name} 🧒🏟️`, `${flavor}${decided ? ` E já escolheu o ${clubById(my(s)).name}! 💪` : ''}`, joy >= 50 ? 'sucesso' : 'info');
  flog(s, '🧒', `Primeiro jogo de ${name}: ${tier} (${joy}/100).`);
}

// ---------- Sobrinhos ----------

function nephewMonthly(s: GameState) {
  const F = fam(s);
  if (F.nephews.length >= 2) return;
  const sib = s.people.find((p) => p.role === 'irmao' && ageAt(p.birth, s.now) >= 22);
  if (!sib) return;
  const r = R(s);
  if (!r.chance(F.nephews.length ? 0.04 : 0.12)) return;
  const age = r.int(4, 9);
  const { y, m } = dateParts(s.now);
  const last = sib.name.split(' ').pop() ?? 'Silva';
  const kid = makePerson(s, 'primo', { name: last, birth: mk(y - age, r.int(1, 12), r.int(1, 28)), clubId: sib.clubId, affinity: 62, note: `Sobrinho(a), filho(a) de ${shortName(sib)}` });
  kid.emoji = kid.gender === 'm' ? '👦' : '👧';
  kid.trait = 'sapeca';
  s.people.push(kid);
  F.nephews.push(kid.id);
  F.mirim[kid.id] = { loyalty: kid.clubId === my(s) ? 55 : 35, games: 0, moments: [] };
  ensurePhone(s);
  pushMsg(s, chatForPerson(s, sib.id), sib.id, `${kidName(kid)} só fala de futebol e pergunta quando vai ao estádio com o tio/tia. Quando puder, leva? ⚽`);
  notify(s, `Seu sobrinho quer ir ao jogo 🧒`, `${shortName(sib)} contou que ${kidName(kid)} (${age} anos) sonha com a arquibancada. Veja Perfil › Vida de torcedor › Família.`, 'social');
  void m;
}

// ======================= HERANÇA: O AVÔ E O AMULETO =======================

export function storyteller(s: GameState): Person | undefined {
  return s.people.find((p) => p.role === 'avo' && p.affinity >= 25) ?? s.people.find((p) => p.role === 'pai' && ageAt(p.birth, s.now) >= 55 && p.affinity >= 25);
}
const isGrand = (p: Person) => p.role === 'avo';
const titleOf = (p: Person) => (isGrand(p) ? (p.gender === 'm' ? 'vovô' : 'vovó') : p.gender === 'm' ? 'seu pai' : 'sua mãe');

const TALES = [
  (c: string) => `Contou do dia em que foi ao estádio de bicicleta ver o ${c}, ouvindo o jogo no rádio de pilha.`,
  (c: string) => `Lembrou da final em que o ${c} chorou na arquibancada e depois cantou até a rua esvaziar.`,
  (c: string) => `Falou do primeiro jogo que viu do ${c}: ingresso de papel, sanduíche de mortadela e a bandeira que não cabia no ônibus.`,
  (c: string) => `Revelou o ritual dele: sempre o mesmo cantinho, a mesma meia, e o ${c} nunca perdeu quando ele fez direitinho (ele jura).`,
  (c: string) => `Mostrou uma foto antiga da torcida do ${c} e apontou: "esse sou eu, de cabelo".`,
  (c: string) => `Ensinou o grito de guerra mais antigo do ${c}, aquele que nenhuma torcida nova conhece.`,
];

function pushEv(s: GameState, id: string, emoji: string, title: string, body: string, options: { label: string; action: string }[], data: Record<string, string | number> = {}) {
  if (s.pendingEvents.some((e) => e.id === id)) return;
  s.pendingEvents.push({ id, t: s.now, title, emoji, body, options, data });
}

export function heirloomFor(s: GameState, from: Person): { name: string; emoji: string; category: OwnedItem['category'] } {
  const club = clubById(my(s)).name;
  const pick = (from.name.length + dateParts(from.birth).y) % 3;
  return pick === 0 ? { name: `Camisa velha do ${titleOf(from)} (${club})`, emoji: '👕', category: 'historico' }
    : pick === 1 ? { name: `Cachecol de lã do ${titleOf(from)} (${club})`, emoji: '🧣', category: 'historico' }
      : { name: `Rádio de pilha do ${titleOf(from)}`, emoji: '📻', category: 'lembranca' };
}

function giveHeirloom(s: GameState, from: { name: string; id?: string; gender: 'm' | 'f'; role: string }, legacy: boolean) {
  const F = fam(s);
  if (F.heirloom) return;
  const h = heirloomFor(s, from as Person);
  const itemId = uid(s, 'inv');
  s.inventory.push({ id: itemId, itemId: `heranca:${itemId}`, name: h.name, category: h.category, acquiredAt: s.now, note: legacy ? 'Deixado em herança.' : 'Passado de mão em mão, com história.', displayed: true, value: 0 });
  F.heirloom = { name: h.name, emoji: h.emoji, from: shortName(from as Person), at: s.now, itemId };
  s.needs.happiness = clamp(s.needs.happiness + 8);
  recordMemory(s, { key: 'heranca-familia', category: 'vida', art: h.emoji, title: 'Herança de torcedor', desc: `${h.name}. ${legacy ? 'Veio como última lembrança.' : 'Entregue em mãos, com um abraço.'}`, place: '', hue: clubHue(s), details: [{ label: 'De', value: shortName(from as Person) }, { label: 'Amuleto', value: 'Libera a superstição "Amuleto da família"' }] });
  notify(s, `${h.emoji} Você recebeu: ${h.name}`, 'Agora é seu amuleto. Dá para usar como superstição ou passar adiante para um filho ou sobrinho.', 'sucesso');
}

export function passHeirloom(s: GameState, kidId: string): Res {
  const F = fam(s);
  const h = F.heirloom;
  if (!h || h.passedTo) return fail('Você não tem uma herança para passar agora.');
  const k = mirinsOf(s).find((x) => x.p.id === kidId);
  if (!k) return fail('Escolha um filho ou sobrinho.');
  s.inventory = s.inventory.filter((i) => i.id !== h.itemId);
  h.passedTo = kidId; h.passedName = kidName(k.p); h.passedAt = s.now;
  const L = ensureLife(s);
  if (k.kind === 'filho' && L.kids[kidId]) { L.kids[kidId].loyalty = clamp(L.kids[kidId].loyalty + 25); L.kids[kidId].moments = [{ t: s.now, text: `Ganhou o amuleto da família: ${h.name}.` }, ...(L.kids[kidId].moments ?? [])].slice(0, 8); }
  else { const m = (F.mirim[kidId] ??= { loyalty: 40, games: 0, moments: [] }); m.loyalty = clamp(m.loyalty + 25); }
  k.p.affinity = clamp(k.p.affinity + 12);
  s.needs.happiness = clamp(s.needs.happiness + 6);
  const c = s.fanLife!.charms;
  c.active = c.active.filter((x) => x !== 'amuleto');
  recordMemory(s, { key: `heranca-passada:${kidId}`, category: 'vida', art: h.emoji, title: `${h.name} passou de geração`, desc: `Você entregou o amuleto da família para ${kidName(k.p)}. A história continua.`, place: '', hue: clubHue(s), details: [{ label: 'Para', value: kidName(k.p) }, { label: 'Origem', value: h.from }] });
  flog(s, h.emoji, `Passou ${h.name} para ${kidName(k.p)}.`);
  return ok(`${kidName(k.p)} guardou o amuleto com as duas mãos. 🥹`);
}

// ======================= 47. PRESENTES DE TORCEDOR NO ANIVERSÁRIO =======================

const birthdayToday = (birth: number, t: number) => { const a = dateParts(birth); const b = dateParts(t); return a.m === b.m && a.d === b.d; };

function giftFor(s: GameState, p: Person): { name: string; category: OwnedItem['category']; value: number; ticket?: boolean; joke?: boolean; emoji: string } {
  const club = clubById(my(s)).name;
  if (p.role === 'amigo' && isRival(my(s), p.clubId) && R(s).chance(0.35)) return { name: `Camisa do ${clubById(p.clubId).short} (zoeira)`, category: 'camisa', value: 0, joke: true, emoji: '😈' };
  if (p.role === 'amigo' || p.role === 'primo') return { name: `Ingresso para o próximo jogo do ${club}`, category: 'ingresso', value: 60, ticket: true, emoji: '🎟️' };
  if (p.role === 'parceiro') return { name: `Camisa retrô do ${club}`, category: 'camisa', value: 320, emoji: '👕' };
  if (p.role === 'irmao') return { name: `Bola do ${club}`, category: 'bola', value: 120, emoji: '⚽' };
  if (p.role === 'avo') return { name: `Cachecol tricotado do ${club}`, category: 'cachecol', value: 70, emoji: '🧣' };
  return { name: `Camisa oficial do ${club}`, category: 'camisa', value: 280, emoji: '👕' };
}

/** No seu aniversário, quem gosta de você dá um presente de torcedor. */
function birthdayGifts(s: GameState) {
  const F = fam(s);
  const { y } = dateParts(s.now);
  if (!birthdayToday(s.character.birth, s.now) || F.giftYears.includes(y)) return;
  F.giftYears.push(y);
  const r = R(s);
  const givers = s.people
    .filter((p) => ['pai', 'mae', 'irmao', 'avo', 'tio', 'primo', 'amigo', 'parceiro'].includes(p.role) && p.affinity >= 45 && ageAt(p.birth, s.now) >= 14)
    .sort((a, b) => b.affinity - a.affinity).slice(0, 4);
  if (!givers.length) return;
  const received: string[] = [];
  const nextHome = s.league.fixtures.find((f) => !f.played && f.home === my(s) && f.kickoff > s.now + DAY && f.kickoff < s.now + 40 * DAY && !s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido'));
  ensurePhone(s);
  for (const p of givers) {
    if (!r.chance(0.5 + p.affinity / 200)) continue;
    let g = giftFor(s, p);
    if (g.ticket && !nextHome) g = { name: `Bola do ${clubById(my(s)).name}`, category: 'bola', value: 120, emoji: '⚽' };
    if (g.ticket && nextHome) {
      s.tickets.push({ id: uid(s, 'tk'), fixtureId: nextHome.id, sector: 'arquibancada', qty: 2, companions: [p.id], price: 0, boughtAt: s.now, urbanMode: 'metro', status: 'valido', gift: true });
      g.name = `Ingresso para ${clubById(nextHome.home).short} x ${clubById(nextHome.away).short}`;
    } else {
      s.inventory.push({ id: uid(s, 'inv'), itemId: `aniv:${y}:${p.id}`, name: g.name, category: g.category, acquiredAt: s.now, note: `Presente de ${shortName(p)} no seu aniversário de ${y}.`, displayed: false, value: g.value });
    }
    p.affinity = clamp(p.affinity + (g.joke ? 3 : 2));
    p.lastContact = s.now;
    pushMsg(s, chatForPerson(s, p.id), p.id, g.joke ? `Parabéns! 🎂 Trouxe a camisa do meu time pra você. Tô brincando... ou não 😂` : g.ticket ? `Parabéns! 🎂 Seu presente é ver o jogo comigo: ingresso comprado pra nós dois 🎟️` : `Parabéns! 🎂 Separei algo de torcedor pra você: ${g.name} ${g.emoji}`);
    received.push(`${shortName(p)}: ${g.name}`);
    F.givenLog.unshift({ t: s.now, from: shortName(p), item: g.name });
  }
  if (F.givenLog.length > 15) F.givenLog.length = 15;
  if (!received.length) return;
  s.needs.happiness = clamp(s.needs.happiness + Math.min(8, received.length * 3));
  recordMemory(s, { key: `aniversario-torcedor:${y}`, category: 'vida', art: '🎁', title: `Aniversário de ${y}: presentes de torcedor`, desc: received.join(' • '), place: '', hue: clubHue(s), details: received.map((x) => ({ label: 'Ganhou', value: x })) });
  notify(s, 'Presentes de torcedor 🎁', received.join(' • '), 'social');
  flog(s, '🎁', `Aniversário: ${received.length} presente(s) de torcedor.`);
}

// ---------- Presentear no aniversário dos outros ----------

export interface FanGiftIdea { personId: string; name: string; days: number; gift: string; giftId: string; price: number; score: number; tier: Tier; label: string }

/** Para cada aniversariante dos próximos 21 dias, o melhor presente de torcedor (camisa, bola, ingresso...) pelo gosto da pessoa. */
export function fanGiftIdeas(s: GameState): FanGiftIdea[] {
  const out: FanGiftIdea[] = [];
  for (const o of upcomingOccasions(s, 21)) {
    if (o.label !== 'Aniversário') continue;
    const p = s.people.find((x) => x.id === o.personId);
    if (!p || p.role === 'rival') continue;
    const occ = occasionsNow(s, p).find((x) => x.id === 'aniversario');
    const opts = giftOptions(s, p).filter((g) => g.club && g.price <= 400);
    let best: { g: (typeof opts)[number]; score: number; tier: Tier } | null = null;
    for (const g of opts) {
      const j = judgeGift(s, p, g, { occasion: occ, random: false });
      if (!best || j.score > best.score) best = { g, score: j.score, tier: j.tier };
    }
    if (best) out.push({ personId: p.id, name: shortName(p), days: o.inDays, gift: `${best.g.emoji} ${best.g.name}`, giftId: best.g.id, price: best.g.price, score: best.score, tier: best.tier, label: o.inDays === 0 ? 'hoje' : `em ${o.inDays} dia(s)` });
  }
  return out.slice(0, 8);
}

export function sendFanGift(s: GameState, personId: string, giftId: string): Res {
  return sendGift(s, personId, giftId, { mode: 'resenha', when: 'aniversario', pay: { type: 'saldo', from: 'main' } });
}

// ======================= Eventos e hooks =======================

export function resolveFamilyEvent(s: GameState, action: string, data: Record<string, string | number> | undefined, start: (kind: string, label: string, minutes: number) => void): string | null {
  if (!action.startsWith('fl:story') && !action.startsWith('fl:heir')) return null;
  const F = fam(s);
  const who = s.people.find((p) => p.id === data?.personId);
  switch (action) {
    case 'fl:story:ouvir': {
      if (!who) return 'A conversa ficou para depois.';
      const tale = TALES[F.stories % TALES.length](clubById(my(s)).name);
      F.stories += 1; F.lastStory = s.now;
      F.tales.unshift(`${shortName(who)}: ${tale}`); if (F.tales.length > 8) F.tales.length = 8;
      who.affinity = clamp(who.affinity + 8); who.lastContact = s.now;
      s.needs.happiness = clamp(s.needs.happiness + 4); s.needs.stress = clamp(s.needs.stress - 4);
      start('social', `Histórias de ${shortName(who)}`, 90);
      flog(s, '👴', tale);
      return tale;
    }
    case 'fl:story:depois': F.lastStory = s.now - 7 * DAY; return 'Fica para a próxima.';
    case 'fl:heir:aceitar': {
      if (!who) return 'A conversa ficou para depois.';
      giveHeirloom(s, who, false);
      start('social', `Conversa com ${shortName(who)}`, 60);
      return `${shortName(who)} entregou o amuleto da família.`;
    }
    default: return 'Ok.';
  }
}

export function fanFamilyOnStadium(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  firstGameOnStadium(s, f, result);
  // sobrinhos contam o jogo mesmo fora do plano
  const F = fam(s);
  const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
  if (!t) return;
  for (const id of t.companions) {
    const m = F.mirim[id];
    if (m && !F.plans.some((p) => p.kidId === id && p.fixtureId === f.id && p.status === 'feito')) { m.games += 1; m.loyalty = clamp(m.loyalty + 6); }
  }
}

export function fanFamilyDaily(s: GameState) {
  const F = fam(s);
  const { d } = dateParts(s.now);
  if (d === 1) nephewMonthly(s);
  // planos que passaram sem acontecer
  for (const p of F.plans) if (p.status === 'marcado') {
    const f = s.league.fixtures.find((x) => x.id === p.fixtureId);
    if (f && f.played && s.now > f.kickoff + DAY) p.status = 'furou';
  }
  birthdayGifts(s);
  // herança deixada por avô que partiu
  if (!F.heirloom) {
    for (const lost of s.life?.lost ?? []) {
      if (lost.role !== 'avo' || F.legacyDone.includes(lost.id) || s.now - lost.died > 90 * DAY) continue;
      F.legacyDone.push(lost.id);
      giveHeirloom(s, { name: lost.name, gender: 'm', role: 'avo' }, true);
      break;
    }
  }
  // histórias do avô (ou do pai), a cada duas semanas e com chance
  const t = storyteller(s);
  if (t && s.now - F.lastStory >= 14 * DAY && R(s).chance(0.2)) {
    if (!F.heirloom && F.stories >= 3 && t.affinity >= 55) {
      pushEv(s, `ev-fl-heir-${startOfDay(s.now)}`, '🧿', `${shortName(t)} quer te dar uma coisa`, `Depois de tantas histórias, ${titleOf(t)} chamou você no canto: tem um amuleto de torcedor que quer passar para você.`, [{ label: 'Aceitar com respeito', action: 'fl:heir:aceitar' }], { personId: t.id });
    } else {
      pushEv(s, `ev-fl-story-${startOfDay(s.now)}`, '👴', `${shortName(t)} quer contar uma história`, `${titleOf(t)} sentou do seu lado e começou: "Isso eu nunca te contei do nosso time..."`, [{ label: 'Ouvir com atenção (1h30)', action: 'fl:story:ouvir' }, { label: 'Deixar para depois', action: 'fl:story:depois' }], { personId: t.id });
    }
    F.lastStory = s.now;
  }
  void brl;
}
