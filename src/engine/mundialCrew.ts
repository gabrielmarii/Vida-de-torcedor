// Galera do Mundial: chamar amigos, parceiro(a) e família para o pacote do
// Mundial de Clubes. Cada um decide (amizade, grana, visto, trabalho, time);
// quem topa entra no pacote e racha a parte por Pix; quem é chamado depois da
// compra fecha o próprio pacote e encontra você lá. Na compra: a galera reage
// no Resenha e os convites que batem com a viagem são desmarcados. Enquanto
// você estiver viajando, ninguém mais chama para rolê como se nada fosse.
import { cityById } from '../data/cities';
import { clubById, isRival } from '../data/clubs';
import { MUNDIAL } from '../data/world';
import { bondGain, friendLevel, isFriendly, recordShared } from './friends';
import { recordMemory } from './memories';
import { isFamily, shortName } from './people';
import { chatForPerson, chatMembers, pushMsg } from './phone';
import { hashSeed } from './rng';
import { tripEnd } from './tripPlanner';
import { DAY, MIN, fmtDate, startOfDay } from './time';
import type { GameState, Person } from './types';
import { R, brl, clamp, notify } from './util';

export type CrewStatus = 'convidado' | 'topou' | 'proprio' | 'recusou';
export interface CrewMember {
  personId: string;
  status: CrewStatus;
  askedAt: number;
  answerAt: number;
  reason?: string;
  /** valor por pessoa citado no convite */
  quote?: number;
  /** chamado depois da compra: se topar, fecha o próprio pacote */
  own?: boolean;
  /** início e duração da viagem citados no convite */
  start?: number;
  days?: number;
}
export interface MundialCrew {
  year: number;
  members: CrewMember[];
  /** cidades em que a galera "por conta" já encontrou você */
  met: string[];
}

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export const CREW_STATUS: Record<CrewStatus, { label: string; emoji: string; tone: string }> = {
  convidado: { label: 'respondendo…', emoji: '⏳', tone: '' },
  topou: { label: 'topou', emoji: '✅', tone: 'good' },
  proprio: { label: 'vai por conta', emoji: '🧳', tone: 'gold' },
  recusou: { label: 'não vai', emoji: '❌', tone: 'bad' },
};

const passOf = (s: GameState) => s.mundialPasses?.find((p) => p.status === 'ativo');

/** Galera do Mundial do ano (zera quando muda a edição). Também puxa quem topou pela aba Viagem da galera. */
export function ensureCrew(s: GameState, year: number): MundialCrew {
  if (!s.mundialCrew || s.mundialCrew.year !== year) s.mundialCrew = { year, members: [], met: [] };
  const c = s.mundialCrew;
  c.met ??= [];
  const crews = s.friends?.crews;
  if (crews) {
    const ids = s.league.fixtures.filter((f) => f.comp === 'mundial' && !f.played && crews[f.id]?.length).flatMap((f) => crews[f.id]);
    for (const id of new Set(ids)) {
      if (c.members.some((m) => m.personId === id) || !s.people.some((p) => p.id === id)) continue;
      c.members.push({ personId: id, status: passOf(s) ? 'proprio' : 'topou', askedAt: s.now, answerAt: s.now, own: !!passOf(s) });
    }
  }
  c.members = c.members.filter((m) => s.people.some((p) => p.id === m.personId));
  return c;
}

export const crewMember = (s: GameState, id: string) => s.mundialCrew?.members.find((m) => m.personId === id);
export const crewWith = (s: GameState, st: CrewStatus) => (s.mundialCrew?.members ?? []).filter((m) => m.status === st).map((m) => m.personId);

/** Quem dá para chamar: amigos, parceiro(a) e família adulta. Rival e crianças ficam de fora. */
export function crewCandidates(s: GameState): Person[] {
  const score = (p: Person) => (p.role === 'parceiro' ? 1000 : 0) + (isFriendly(p) ? friendLevel(s, p) * 40 : 0) + p.affinity;
  return s.people
    .filter((p) => p.role !== 'rival' && p.role !== 'filho' && (isFriendly(p) || isFamily(p) || p.role === 'parceiro'))
    .sort((a, b) => score(b) - score(a));
}

/** Orçamento "de viagem" de cada pessoa (estável por save). */
const budgetOf = (p: Person) => (p.role === 'parceiro' ? 25_000 : 4_000) + (hashSeed(p.id, 'grana') % 1000) * 36;
const hasVisa = (p: Person) => hashSeed(p.id, 'visto') % 100 < (p.role === 'parceiro' ? 55 : 35);

/** Chance de topar e o motivo principal de um "não". */
export function crewOdds(s: GameState, p: Person, ctx: { quote: number; days: number; start: number; own: boolean }) {
  let c = 0.15 + p.affinity / 180;
  const reasons: [number, string][] = [];
  if (isFriendly(p)) c += (friendLevel(s, p) - 1) * 0.08;
  if (p.role === 'parceiro') c += 0.35;
  if (p.role === 'mae' || p.role === 'pai' || p.role === 'avo') { c -= 0.12; reasons.push([0.12, p.role === 'avo' ? 'não aguento mais tanta viagem de avião' : 'morro de medo de avião e é muito longe']); }
  if (p.clubId === s.character.clubId) c += 0.15;
  else if (isRival(p.clubId, s.character.clubId)) { c -= 0.3; reasons.push([0.3, `torcer pro ${clubById(s.character.clubId).short} nos EUA? Nem a pau 😂`]); }
  const budget = budgetOf(p);
  if (ctx.quote > budget) { const cut = c * 0.65; c -= cut; reasons.push([cut, `${brl(ctx.quote)} não cabe no meu bolso agora`]); }
  if (ctx.days > 12 && p.role !== 'parceiro') { c -= 0.1; reasons.push([0.1, `não consigo ${ctx.days} dias de folga no trampo`]); }
  if (!hasVisa(p) && ctx.start - s.now < 75 * DAY) { const cut = c * 0.7; c -= cut; reasons.push([cut, 'não tenho visto americano e não dá tempo de tirar']); }
  if (ctx.own) c -= 0.12;
  reasons.sort((a, b) => b[0] - a[0]);
  return { chance: clamp(c, 0.04, 0.95), reason: reasons[0]?.[1] ?? 'não vou conseguir dessa vez' };
}

/** Chama pessoas para o Mundial pelo Resenha. Antes da compra: quem topar entra no pacote. Depois: vai por conta. */
export function inviteCrew(s: GameState, year: number, ids: string[], ctx: { quote: number; start: number; end: number; city: string }): Res {
  const c = ensureCrew(s, year);
  const own = !!passOf(s);
  const fresh = ids.filter((id) => s.people.some((p) => p.id === id) && !c.members.some((m) => m.personId === id && m.status !== 'recusou'));
  if (!fresh.length) return fail('Escolha quem você quer chamar.');
  const r = R(s);
  const dates = `${fmtDate(ctx.start)} a ${fmtDate(ctx.end)}`;
  for (const id of fresh) {
    const p = s.people.find((x) => x.id === id)!;
    const m: CrewMember = { personId: id, status: 'convidado', askedAt: s.now, answerAt: s.now + r.int(15, 100) * MIN, quote: ctx.quote, own, start: ctx.start, days: Math.max(1, Math.round((ctx.end - ctx.start) / DAY) + 1) };
    c.members = c.members.filter((x) => x.personId !== id);
    c.members.push(m);
    p.lastContact = s.now;
    pushMsg(s, chatForPerson(s, id), 'me', own
      ? `Fechei o pacote do ${MUNDIAL.name} ${year} 🌎 (${dates}, começa por ${ctx.city}). Bora junto? Se topar, fecha o seu na Arquibancada Turismo e a gente se encontra lá!`
      : `Tô fechando o pacote do ${MUNDIAL.name} ${year} nos EUA 🇺🇸 (${dates}, começa por ${ctx.city}). Bora junto? Rachando fica uns ${brl(ctx.quote)} por pessoa com voo, hotel e ingressos ✈️🏟️`);
  }
  return ok(`${fresh.length === 1 ? shortName(s.people.find((p) => p.id === fresh[0])) + ' foi chamado(a)' : `${fresh.length} pessoas chamadas`} no Resenha. A resposta chega em até 2 horas do jogo.`);
}

/** Quem aceitou um convite de viagem para jogo do Mundial (vindo de um amigo) entra direto na galera. */
export function crewJoin(s: GameState, year: number, ids: string[]) {
  const c = ensureCrew(s, year);
  const own = !!passOf(s);
  for (const id of ids) {
    if (c.members.some((m) => m.personId === id && m.status !== 'recusou')) continue;
    c.members = c.members.filter((m) => m.personId !== id);
    c.members.push({ personId: id, status: own ? 'proprio' : 'topou', askedAt: s.now, answerAt: s.now, own });
  }
}

/** Respostas que chegaram (rodado a cada passo da simulação). */
export function crewStep(s: GameState) {
  const c = s.mundialCrew;
  if (!c?.members.some((m) => m.status === 'convidado')) return;
  const r = R(s);
  for (const m of c.members) {
    if (m.status !== 'convidado' || m.answerAt > s.now) continue;
    const p = s.people.find((x) => x.id === m.personId);
    if (!p) { m.status = 'recusou'; continue; }
    const { chance, reason } = crewOdds(s, p, { quote: m.quote ?? 0, days: m.days ?? 10, start: m.start ?? s.now + 60 * DAY, own: !!m.own });
    const chat = chatForPerson(s, p.id);
    if (r.chance(chance)) {
      m.status = m.own ? 'proprio' : 'topou';
      bondGain(s, p, 1.5, { trust: 2 });
      p.affinity = clamp(p.affinity + 3);
      if (m.own) pushMsg(s, chat, p.id, r.pick(['Fechei o meu também!! A gente se encontra lá 🇺🇸🔥', 'Comprei!!! Mundial com você, não acredito 🌎', 'Pacote fechado aqui. Te acho na porta do estádio 🏟️']));
      else pushMsg(s, chat, p.id, p.role === 'parceiro'
        ? r.pick(['Vamos sim, amor!! Nossa primeira viagem pros EUA ❤️✈️', 'Claro que eu vou! Já tô vendo roupa 😍'])
        : r.pick(['BORAAA! Mundial com você 🌎🔥 Me põe no pacote que eu te passo minha parte no Pix.', 'Tô dentro!! Me inclui no pacote, acerto contigo no Pix 🙌', 'Isso é sério?? Bora! Racha tudo meio a meio 💸']));
      notify(s, `${shortName(p)} topou o Mundial 🌎`, m.own ? 'Vai por conta e encontra você nos EUA.' : 'Já dá para incluir no pacote (Pacotes › Mundial).', 'social');
    } else {
      m.status = 'recusou';
      m.reason = reason;
      pushMsg(s, chat, p.id, `Queria muito, mas ${reason} 😩 Me traz uma camisa de lá!`);
      notify(s, `${shortName(p)} não vai ao Mundial`, reason, 'social');
    }
  }
}

// ---------- Viagem marcada: agenda ocupada ----------

export interface Away { cityId: string; name: string; mundial: boolean }

/** Onde você vai estar no instante t (viagem reservada ou pacote do Mundial ativo). */
export function awayOn(s: GameState, t: number): Away | null {
  const home = s.character.homeCityId;
  for (const p of s.tripPlans ?? []) {
    if (p.status !== 'reservado' && p.status !== 'em-viagem') continue;
    if (p.draft.cityId === home) continue;
    if (startOfDay(p.draft.start) <= t && t < tripEnd(p.draft) + DAY) return { cityId: p.draft.cityId, name: cityById(p.draft.cityId).name, mundial: !!p.groupId?.startsWith('mp') };
  }
  const pass = passOf(s);
  if (pass?.window && pass.window[0] <= t && t < pass.window[1] + DAY) {
    const city = pass.lastCity ?? 'miami';
    return { cityId: city, name: 'os EUA', mundial: true };
  }
  return null;
}

export const awayText = (a: Away) => (a.mundial ? `no ${MUNDIAL.name} 🌎` : `em ${a.name}`);

/**
 * Desmarca os convites que batem com a viagem (pendentes e aceitos), com
 * mensagem do anfitrião e sem perder amizade. Devolve quantos foram desmarcados.
 */
export function clearConflicts(s: GameState, from: number, to: number, fixtureIds: string[] = []): number {
  if (!s.phone) return 0;
  const r = R(s);
  let n = 0;
  for (const inv of s.phone.invites) {
    if (inv.status !== 'pendente' && inv.status !== 'aceito') continue;
    const inWindow = inv.start >= startOfDay(from) && inv.start < startOfDay(to) + DAY;
    const sameGame = !!inv.fixtureId && fixtureIds.includes(inv.fixtureId);
    if (!inWindow && !sameGame) continue;
    const was = inv.status;
    inv.status = 'expirado';
    if (inv.commitmentId) s.commitments = s.commitments.filter((c) => c.id !== inv.commitmentId);
    const chat = s.phone.chats.find((c) => c.id === inv.chatId);
    const msg = chat?.messages.find((m) => m.inviteId === inv.id);
    if (msg) msg.answered = true;
    const host = inv.hostId ?? inv.personIds[0];
    if (chat && host && s.people.some((p) => p.id === host)) {
      pushMsg(s, chat, host, inv.kind === 'viagem-jogo'
        ? r.pick(['Vi que você já fechou o pacote do Mundial! Então a gente se vê por lá 😎', 'Ah, você já vai pro Mundial com pacote, né? Esquece esse convite então 😂'])
        : was === 'aceito'
          ? r.pick([`Vi que você vai estar fora nessa data, desmarquei o ${inv.title.toLowerCase()} contigo. De boa! Traz uma lembrancinha 😂`, `Relaxa, tirei você do ${inv.title.toLowerCase()}: você vai estar viajando. Marcamos na volta!`])
          : r.pick(['Esquece o convite, vi que você vai viajar! Na volta a gente marca 👊', 'Ah, você vai estar fora, né? Fica pra próxima!']));
    }
    n++;
  }
  return n;
}

/** Mensagens que a galera manda quando sabe da compra. */
export function reactToPass(s: GameState, year: number, companions: string[], firstCity: string) {
  const r = R(s);
  const my = s.character.clubId;
  const crew = ensureCrew(s, year);
  const resenha = s.phone?.chats.find((c) => c.id === 'resenha');
  const going = new Set([...companions, ...crew.members.filter((m) => m.status === 'proprio').map((m) => m.personId)]);
  if (resenha) {
    const members = chatMembers(s, resenha);
    const inCrew = members.filter((id) => going.has(id));
    const out = members.filter((id) => !going.has(id));
    if (inCrew.length) pushMsg(s, resenha, r.pick(inCrew), r.pick([`GALERA, É OFICIAL: MUNDIAL ${year}!! 🌎🔥 Partiu ${cityById(firstCity).name}`, 'Pacote fechado! Vai ser a viagem da nossa vida 🇺🇸⚽']));
    for (const id of out.slice(0, 2)) pushMsg(s, resenha, id, r.pick(['Que inveja!!! Traz uma camisa pra mim 😭', 'Vocês vão pro Mundial e eu aqui... manda foto de tudo!', 'Na próxima eu vou junto, já tô guardando dinheiro 💸', 'Manda vídeo da torcida lá, quero sentir o clima!']));
  }
  // rival não perde a chance
  const rival = s.people.find((p) => p.role === 'rival' || (p.role !== 'parceiro' && isRival(p.clubId, my)));
  if (rival && !going.has(rival.id)) pushMsg(s, chatForPerson(s, rival.id), rival.id, r.pick(['Vai gastar tudo isso pra ver teu time cair na fase de grupos? 😂', 'Mundial?? Leva lenço que vai chorar em inglês 🤡']));
  // mãe se preocupa
  const mom = s.people.find((p) => p.role === 'mae');
  if (mom && !going.has(mom.id)) {
    const chat = s.phone?.chats.find((c) => c.id === 'familia') ?? chatForPerson(s, mom.id);
    pushMsg(s, chat, mom.id, r.pick(['Estados Unidos?! Leva casaco e me liga quando chegar ❤️', 'Meu Deus, Mundial! Cuidado com o passaporte, hein. Te amo ❤️']));
  }
  // parceiro(a) que nem foi chamado(a)
  const partner = s.people.find((p) => p.id === s.relationship.partnerId);
  if (partner && !going.has(partner.id) && !crew.members.some((m) => m.personId === partner.id)) {
    partner.affinity = clamp(partner.affinity - 6);
    pushMsg(s, chatForPerson(s, partner.id), partner.id, r.pick(['Vai pro Mundial e nem me chamou?? 😒', 'Legal... EUA sem mim. Nem perguntou se eu queria ir.']));
    notify(s, `${shortName(partner)} ficou chateado(a) 😒`, 'Você comprou o pacote do Mundial sem chamar. Ainda dá para chamar na tela do pacote.', 'alerta');
  }
  // quem topou mas ficou fora do pacote
  for (const m of crew.members) {
    if (m.status !== 'topou' || companions.includes(m.personId)) continue;
    const p = s.people.find((x) => x.id === m.personId);
    if (!p) continue;
    if (r.chance(0.5)) {
      m.status = 'proprio'; m.own = true;
      pushMsg(s, chatForPerson(s, p.id), p.id, 'Você não me pôs no pacote, então fechei o meu! Nos vemos lá 😤🇺🇸');
    } else {
      m.status = 'recusou'; m.reason = 'ficou de fora do pacote';
      p.affinity = clamp(p.affinity - 5);
      pushMsg(s, chatForPerson(s, p.id), p.id, 'Ué, eu tinha topado e você fechou sem mim? 😕');
    }
  }
}

/** Durante o pacote: a galera "por conta" encontra você em cada cidade; amigos de casa pedem foto. */
export function crewOnCity(s: GameState, year: number, cityId: string) {
  const c = ensureCrew(s, year);
  if (c.met.includes(cityId)) return;
  c.met.push(cityId);
  const r = R(s);
  const city = cityById(cityId).name;
  const own = c.members.filter((m) => m.status === 'proprio').map((m) => m.personId).filter((id) => s.people.some((p) => p.id === id));
  if (own.length) {
    recordShared(s, own, 'viagem', 4);
    for (const id of own) pushMsg(s, chatForPerson(s, id), id, r.pick([`Cheguei em ${city}! Onde você tá? 📍`, `Tô no hotel aqui em ${city}, bora se encontrar antes do jogo? 🍻`]));
    notify(s, `Galera em ${city} 🧳`, `${own.map((id) => shortName(s.people.find((p) => p.id === id))).join(', ')} também está na cidade.`, 'social');
  }
  const resenha = s.phone?.chats.find((x) => x.id === 'resenha');
  if (resenha) {
    const home = chatMembers(s, resenha).filter((id) => !own.includes(id) && !(passOf(s)?.opts.companions ?? []).includes(id));
    if (home.length) pushMsg(s, resenha, r.pick(home), r.pick([`E aí, como tá ${city}? Manda foto do estádio! 📸`, `Já chegou em ${city}?? Quero vídeo da torcida 🔥`]), {
      replies: [{ label: '📸 Mandar foto', action: `say:Olha isso aqui! 📸🏟️ ${city} tá demais:3` }, { label: '😎 Só curtindo', action: 'say:Depois eu mando, tô curtindo 😎:1' }],
    });
  }
}

/** Fim do pacote: memória com a galera e amizade mais funda. */
export function crewOnEnd(s: GameState, year: number, companions: string[]) {
  const c = s.mundialCrew;
  const own = c && c.year === year ? c.members.filter((m) => m.status === 'proprio').map((m) => m.personId) : [];
  const all = [...new Set([...companions, ...own])].filter((id) => s.people.some((p) => p.id === id));
  if (!all.length) return;
  recordShared(s, all, 'viagem', 10);
  for (const id of all) { const p = s.people.find((x) => x.id === id)!; p.affinity = clamp(p.affinity + 6); p.lastContact = s.now; }
  const names = all.map((id) => shortName(s.people.find((p) => p.id === id))).slice(0, 4).join(', ');
  recordMemory(s, {
    key: `mundial-galera:${year}`, category: 'viagem', art: '🌎', title: `${MUNDIAL.name} ${year} com a galera`, desc: `Atravessou o continente atrás do time com ${names}.`,
    place: 'Estados Unidos', hue: 210, details: [{ label: 'Quem foi', value: names }, { label: 'Edição', value: String(year) }],
  });
}
