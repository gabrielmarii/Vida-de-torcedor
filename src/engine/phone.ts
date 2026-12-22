// O celular do personagem: conversas (app "Resenha"), convites que viram
// compromissos de verdade, rede social de fotos ("Fotorcida") e reações ao que
// acontece no jogo (partidas, viagens, aniversários).

import { scanFilter } from './scan';
import { venueOf } from './world';
import { albumAdd, type AlbumCtx } from './album';
import { cityById } from '../data/cities';
import { clubById, isRival } from '../data/clubs';
import { earn, charge } from './finance';
import { acceptChance, applyHangout, hangoutById, nameList, overlapsWork } from './hangouts';
import { isClassic, isFinal } from './league';
import { createRng, hashSeed } from './rng';
import { birthdaysOn, makePerson } from './social';
import { DAY, HOUR, MIN, WEEKDAYS, dateParts, fmtTime, fmtWeekdayDate, hourOf, startOfDay, weekday } from './time';
import type { Chat, ChatMsg, ChatReply, Commitment, Fixture, GameState, HangoutKind, Invite, Moment, MomentKind, Person, PhoneState, Post, TravelBooking } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { isFamily, shortName } from './people';
import { conversaStep, ensureTalk, sendText, syncBossChat } from './conversa';
import { stylize, styleOf } from './chatStyle';
import { canSpont, freqMult, freshLine, personCanSpont, rememberSent, liveReactions, markSpont, spontHour } from './chatSpont';
import { bondGain, friendLevel, friendsOnArrive, isFriendly, standUp, zoeiraOnMatch, zoeiraReply } from './friends';
import { friendReply } from './friendsCrises';
import { classicChoose, classicWeek } from './classicWeek';
import { marketChoose } from './market';
import { derbyChoose, derbyOnFullTime, derbyWeek, type Stance } from './derby';
import { mediaOnMatch, mediaReply } from './media';
import { awayOn, awayText, crewJoin, type Away } from './mundialCrew';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

const first = (p?: Person) => shortName(p) || 'Alguém';

// ---------- Estado ----------

export function newPhone(s: Pick<GameState, 'fan'>): PhoneState {
  return { chats: [], invites: [], posts: [], gallery: [], followers: 60 + Math.round(s.fan.reputation * 2), liked: [], notes: [] };
}

/** Garante o celular em saves antigos e cria as conversas básicas. */
export function ensurePhone(s: GameState): PhoneState {
  if (!s.phone) {
    s.phone = newPhone(s);
    const mom = s.people.find((p) => p.role === 'mae') ?? s.people.find((p) => isFamily(p));
    if (mom) pushMsg(s, chatForPerson(s, mom.id), mom.id, `Oi, ${s.character.firstName}! Agora você tem o Resenha, então responde a mãe, hein? 😘`);
    syncAutoGroups(s);
  }
  if (s.phone.boost) {
    // compra de seguidores foi removida: tira os comprados que ainda estavam no perfil
    const fake = Object.values(s.phone.boost.fake ?? {}).reduce((a, n) => a + (n || 0), 0);
    s.phone.followers = Math.max(0, s.phone.followers - fake);
    delete s.phone.boost;
  }
  if (!s.phone.fixedFollowers) {
    // saves inflados (milhões/bilhões): reduz para a escala realista, uma vez só
    s.phone.fixedFollowers = true;
    const cap = followersCeiling(s.fan.reputation);
    if (s.phone.followers > cap) s.phone.followers = cap;
    for (const post of s.phone.posts) {
      post.likes = Math.max(1, Math.min(post.likes, Math.round(s.phone.followers * 0.12 + 30)));
      post.followersGained = Math.max(-50, Math.min(post.followersGained, Math.round(post.likes * 0.1)));
    }
  }
  return s.phone;
}

/** Teto realista de seguidores: cresce com a reputação (centenas no começo, dezenas de milhares com muito esforço). */
export const followersCeiling = (rep: number) => Math.round(1500 + Math.max(0, rep) * 1500);

/** Taxa de engajamento: poucos % e cai conforme a conta cresce. */
const engagement = (followers: number, q: number) => (0.03 + 0.03 * q) / (1 + followers / 40_000);

export function chatTitle(p: Person) {
  return p.nickname?.trim() ? `${p.nickname.trim()} (${p.name})` : p.name;
}

export function chatForPerson(s: GameState, personId: string): Chat {
  const id = 'p-' + personId;
  let c = s.phone.chats.find((x) => x.id === id);
  if (!c) {
    const p = s.people.find((x) => x.id === personId)!;
    c = { id, kind: 'pessoa', personId, title: chatTitle(p), emoji: p.emoji, messages: [], unread: 0, updatedAt: s.now };
    s.phone.chats.push(c);
  }
  return c;
}

/** Membros (ids de pessoas) de uma conversa. */
export function chatMembers(s: GameState, c: Chat): string[] {
  if (c.personId) return [c.personId];
  if (c.id === 'chefe') return [];
  if (c.id === 'familia') return s.people.filter(isFamily).map((p) => p.id);
  if (c.id === 'resenha') return resenhaMembers(s);
  if (c.id === 'trampo') return s.people.filter((p) => p.role === 'colega').map((p) => p.id);
  const g = s.groups.find((x) => x.id === c.groupId);
  return g ? g.members.filter((id) => s.people.some((p) => p.id === id)) : [];
}

function resenhaMembers(s: GameState) {
  const my = s.character.clubId;
  return s.people.filter((p) => p.clubId === my && (p.role === 'amigo' || ((p.role === 'conhecido' || p.role === 'colega') && p.affinity >= 45))).map((p) => p.id);
}

function groupChat(s: GameState, id: string, title: string, emoji: string, groupId?: string): Chat {
  let c = s.phone.chats.find((x) => x.id === id);
  if (!c) {
    c = { id, kind: 'grupo', groupId, title, emoji, messages: [], unread: 0, updatedAt: s.now };
    s.phone.chats.push(c);
  } else c.title = title;
  return c;
}

/** Cria/atualiza os grupos automáticos (família, resenha do time, trabalho) e os grupos criados pelo jogador. */
export function syncAutoGroups(s: GameState) {
  const club = clubById(s.character.clubId);
  if (s.people.filter(isFamily).length >= 2) groupChat(s, 'familia', 'Família ❤️', '👨‍👩‍👧');
  if (resenhaMembers(s).length >= 2) groupChat(s, 'resenha', `Resenha do ${club.short} ⚽`, '⚽');
  if (s.job && s.people.filter((p) => p.role === 'colega').length >= 2) groupChat(s, 'trampo', `Equipe ${s.job.company}`, '💼');
  for (const g of s.groups) groupChat(s, 'g-' + g.id, g.name, '👥', g.id);
  syncBossChat(s);
}

export function pushMsg(s: GameState, c: Chat, from: string, text: string, extra: Partial<ChatMsg> = {}): ChatMsg {
  const m: ChatMsg = { id: uid(s, 'm'), t: s.now, from, text, ...extra };
  c.messages.push(m);
  if (c.messages.length > 80) c.messages.splice(0, c.messages.length - 80);
  if (from !== 'me') c.unread += 1;
  c.updatedAt = s.now;
  return m;
}

/** Apaga todas as mensagens de uma conversa (ou de todas, sem id). Não mexe em convites, amizades nem memórias. */
export function clearChats(s: GameState, chatId?: string): Res {
  ensurePhone(s);
  const list = chatId ? s.phone.chats.filter((c) => c.id === chatId) : s.phone.chats;
  if (!list.length) return fail('Conversa não encontrada.');
  const ids = new Set(list.map((c) => c.id));
  let n = 0;
  for (const c of list) { n += c.messages.length; c.messages = []; c.unread = 0; }
  if (s.phone.pending) s.phone.pending = s.phone.pending.filter((x) => !ids.has(x.chatId));
  return ok(n ? `${n} mensagem(ns) apagada(s).` : 'Nada para apagar.');
}

export const unreadCount = (s: GameState) => (s.phone?.chats ?? []).reduce((a, c) => a + c.unread, 0);

export function markRead(s: GameState, chatId: string) {
  const c = s.phone.chats.find((x) => x.id === chatId);
  if (c) c.unread = 0;
}

// ---------- Momentos (galeria de fotos) ----------

export function addMoment(s: GameState, kind: MomentKind, title: string, place: string, art: string, hue: number, quality: number, ctx?: AlbumCtx) {
  const g = s.phone.gallery;
  g.unshift({ id: uid(s, 'ph'), t: s.now, kind, title, place, art, hue, quality, posted: false });
  albumAdd(s, g[0], ctx);
  if (g.length > 40) g.length = 40;
}

// ---------- Convites ----------

function inviteText(inv: Invite) {
  const h = hangoutById(inv.kind);
  return `${h.emoji} ${inv.title} • ${fmtWeekdayDate(inv.start)} às ${fmtTime(inv.start)}`;
}

/** Alguém te chama para um programa. Fica pendente até você responder no chat. */
export function incomingInvite(s: GameState, hostId: string, kind: HangoutKind, start: number, chat: Chat, text: string, extra: Partial<Invite> = {}) {
  const h = hangoutById(kind);
  const inv: Invite = {
    id: uid(s, 'iv'), kind, title: extra.title ?? h.name, start, minutes: h.minutes, hostId,
    personIds: extra.personIds ?? [hostId], status: 'pendente', chatId: chat.id, ...extra,
  };
  s.phone.invites.push(inv);
  pushMsg(s, chat, hostId, text, {
    inviteId: inv.id,
    replies: kind === 'viagem-jogo'
      ? [{ label: 'Bora! 🚌', action: `inv:yes:${inv.id}` }, { label: 'Dessa vez não', action: `inv:no:${inv.id}` }]
      : [{ label: 'Bora! ✅', action: `inv:yes:${inv.id}` }, { label: 'Não vai dar ❌', action: `inv:no:${inv.id}` }],
  });
  if (s.phone.invites.length > 60) s.phone.invites.splice(0, s.phone.invites.length - 60);
  notify(s, `Convite de ${first(s.people.find((p) => p.id === hostId))} 📱`, inviteText(inv), 'social');
  return inv;
}

/**
 * Convite que respeita a sua agenda: se você vai estar viajando na data, a
 * pessoa sabe disso e não chama (às vezes manda um recado para a volta).
 */
export function inviteUnlessAway(s: GameState, hostId: string, kind: HangoutKind, start: number, chat: Chat, text: string, extra: Partial<Invite> = {}): Invite | Away {
  const away = awayOn(s, start);
  if (!away) return incomingInvite(s, hostId, kind, start, chat, text, extra);
  const key = `away-msg-${hostId}-${startOfDay(start)}`;
  if (!s.counters[key]) {
    s.counters[key] = 1;
    const r = R(s);
    if (kind === 'aniversario') pushMsg(s, chat, hostId, `Sei que você vai estar ${awayText(away)} no meu aniversário 🎂 Manda um vídeo pelo menos, hein!`);
    else if (kind === 'almoco-familia') pushMsg(s, chat, hostId, `Domingo tem almoço, mas sei que você tá ${awayText(away)}. Guardo um prato pra quando voltar ❤️`);
    else if (r.chance(0.35)) pushMsg(s, chat, hostId, r.pick([`Ia te chamar pra ${hangoutById(kind).name.toLowerCase()}, mas você vai estar ${awayText(away)} 😅 Na volta a gente marca!`, `Aproveita aí ${awayText(away)}! Quando voltar tem ${hangoutById(kind).name.toLowerCase()} 👊`]));
  }
  return away;
}

export function scheduleInvite(s: GameState, inv: Invite) {
  const c: Commitment = {
    id: uid(s, 'c'), kind: 'social', title: `${hangoutById(inv.kind).emoji} ${inv.title}${inv.personIds.length ? ` (${nameList(s, inv.personIds)})` : ''}`,
    start: inv.start, end: inv.start + inv.minutes * MIN, cityId: s.character.homeCityId, payload: { inviteId: inv.id }, done: false, blocking: true,
  };
  s.commitments.push(c);
  inv.commitmentId = c.id;
}

/** `typed`: você respondeu digitando no chat livre (sua mensagem já está na conversa). */
export function answerInvite(s: GameState, inviteId: string, yes: boolean, typed = false): Res {
  const inv = s.phone.invites.find((x) => x.id === inviteId);
  if (!inv) return fail('Convite não encontrado.');
  if (inv.status !== 'pendente') return fail('Esse convite já foi respondido.');
  const chat = s.phone.chats.find((c) => c.id === inv.chatId) ?? chatForPerson(s, inv.hostId!);
  const host = s.people.find((p) => p.id === inv.hostId);
  if (inv.start <= s.now && inv.kind !== 'viagem-jogo') { inv.status = 'expirado'; return fail('Esse convite já passou.'); }
  if (!yes) {
    inv.status = 'recusado';
    if (host) host.affinity = clamp(host.affinity - 2);
    if (!typed) pushMsg(s, chat, 'me', 'Dessa vez não vai dar, foi mal! 😕');
    if (host) pushMsg(s, chat, host.id, R(s).pick(['Tranquilo, fica pra próxima.', 'Poxa... beleza.', 'Sumido(a), hein! 😒', 'Ok 👍']));
    return ok('Convite recusado.');
  }
  inv.status = 'aceito';
  if (host) { host.affinity = clamp(host.affinity + 3); host.lastContact = s.now; }
  const mf = inv.kind === 'viagem-jogo' && inv.fixtureId ? s.league.fixtures.find((f) => f.id === inv.fixtureId && f.comp === 'mundial') : undefined;
  if (mf) {
    crewJoin(s, dateParts(mf.kickoff).y, inv.personIds);
    if (!typed) pushMsg(s, chat, 'me', 'Fechado! Vou montar o pacote do Mundial com você junto 🌎');
    pushMsg(s, chat, inv.hostId!, 'AEEE! Me põe no pacote que eu te passo minha parte no Pix 💸', { replies: [{ label: '🌐 Montar pacote do Mundial', action: 'nav:mundial' }] });
    return ok('Combinado! Quem topou já está na galera do pacote do Mundial (Viagens › Planejar viagem › Pacotes).');
  }
  if (inv.kind === 'viagem-jogo') {
    if (!typed) pushMsg(s, chat, 'me', 'Fechado! Vou ver as passagens 🚌✈️');
    pushMsg(s, chat, inv.hostId!, 'Show! Me inclui como acompanhante quando for comprar 😎', {
      replies: inv.fixtureId ? [{ label: '✈️ Planejar a viagem', action: `nav:viagens:${inv.fixtureId}:${inv.personIds.join(',')}` }] : undefined,
    });
    return ok('Viagem combinada! Compre a passagem em Viagens incluindo seu amigo.');
  }
  scheduleInvite(s, inv);
  if (!typed) pushMsg(s, chat, 'me', R(s).pick(['Bora! 👊', 'Tô dentro!', 'Fechou, tô lá!', 'Vamos!! 🙌']));
  else if (host) pushMsg(s, chat, host.id, R(s).pick(['Aeee! Fechado então 🙌', 'Boa!! Te espero lá', 'Show, combinado! 👊', 'Isso aí! Vai ser top']));
  const work = overlapsWork(s, inv.start, inv.minutes);
  return ok(`Combinado: ${inviteText(inv)}. Está na sua agenda.${work ? ' ⚠️ Bate com seu horário de trabalho!' : ''}`);
}

/** Você chama alguém (ou um grupo) para um programa. */
export function playerInvite(s: GameState, chatId: string, kind: HangoutKind, start: number): Res {
  const chat = s.phone.chats.find((c) => c.id === chatId);
  if (!chat) return fail('Conversa não encontrada.');
  if (start <= s.now) return fail('Escolha um horário no futuro.');
  const h = hangoutById(kind);
  const members = chatMembers(s, chat);
  if (!members.length) return fail('Ninguém nesta conversa.');
  const r = R(s);
  pushMsg(s, chat, 'me', `${h.emoji} Bora ${h.name.toLowerCase()} ${WEEKDAYS[weekday(start)].toLowerCase()} às ${fmtTime(start)}?`);
  const yes: string[] = [];
  for (const id of members) {
    const p = s.people.find((x) => x.id === id)!;
    if (r.chance(acceptChance(s, p, kind))) {
      yes.push(id);
      pushMsg(s, chat, id, r.pick(['Bora!! 🙌', 'Tô dentro', 'Fechado 👊', 'Opa, vamos!', 'Só se for agora 😎']));
    } else pushMsg(s, chat, id, r.pick(['Não vou conseguir 😕', 'Nesse dia não dá...', 'Passo dessa vez', 'Tô sem grana, foi mal 😅']));
    p.lastContact = s.now;
  }
  if (!yes.length) return ok('Ninguém topou desta vez. Tente outro dia ou aumente a amizade.');
  const inv: Invite = { id: uid(s, 'iv'), kind, title: h.name, start, minutes: h.minutes, hostId: null, personIds: yes, status: 'aceito', chatId };
  s.phone.invites.push(inv);
  scheduleInvite(s, inv);
  const work = overlapsWork(s, start, h.minutes);
  return ok(`${nameList(s, yes)} topou! Marcado na agenda para ${fmtWeekdayDate(start)} às ${fmtTime(start)}.${work ? ' ⚠️ Bate com seu trabalho!' : ''}`);
}

/** Chamado pela simulação quando chega a hora de um programa combinado. */
export function runInviteCommitment(s: GameState, c: Commitment) {
  const inv = s.phone.invites.find((x) => x.id === c.payload?.inviteId);
  if (!inv) return;
  const chat = s.phone.chats.find((x) => x.id === inv.chatId);
  const host = inv.hostId ?? inv.personIds[0];
  if (s.location.transit || s.location.cityId !== c.cityId) {
    inv.status = 'furou';
    for (const id of inv.personIds) { const p = s.people.find((x) => x.id === id); if (p) p.affinity = clamp(p.affinity - 6); }
    standUp(s, inv.personIds);
    if (chat && host) pushMsg(s, chat, host, 'Cadê você?? Tá todo mundo aqui esperando 😒');
    notify(s, 'Você furou o programa 😬', `${inv.title} com ${nameList(s, inv.personIds)}: você não estava na cidade. A galera ficou chateada.`, 'alerta');
    return false;
  }
  const res = applyHangout(s, inv.kind, inv.personIds);
  if (!res.ok) {
    inv.status = 'furou';
    notify(s, 'Sem dinheiro para o programa', `${inv.title}: ${res.msg}`, 'alerta');
    return false;
  }
  inv.status = 'feito';
  const h = hangoutById(inv.kind);
  if (h.moment) addMoment(s, h.moment, `${h.name} com ${nameList(s, inv.personIds)}`, cityById(s.location.cityId).name, h.art, h.hue, 0.8 + Math.min(0.6, inv.personIds.length * 0.1));
  if (chat && host) pushMsg(s, chat, host, R(s).pick(['Valeu pela presença! 🙌', 'Que noite! Repetir logo', 'Foi muito bom, hein!', 'Bora marcar de novo 🔥']));
  notify(s, `${h.emoji} ${h.name}`, res.msg, 'social');
  return true;
}

// ---------- Respostas e mensagens rápidas ----------

export function chooseReply(s: GameState, chatId: string, msgId: string, action: string, realNow = Date.now()): Res {
  const chat = s.phone.chats.find((c) => c.id === chatId);
  const msg = chat?.messages.find((m) => m.id === msgId);
  if (!chat || !msg) return fail('Mensagem não encontrada.');
  if (msg.answered) return fail('Você já respondeu.');
  const [kind, a, b] = action.split(':');
  const sender = s.people.find((p) => p.id === msg.from);
  const r = R(s);
  if (kind === 'inv') {
    const res = answerInvite(s, b, a === 'yes');
    if (res.ok || res.msg.includes('passou') || res.msg.includes('respondido')) msg.answered = true;
    return res;
  }
  msg.answered = true;
  if (kind === 'fr') return friendReply(s, action);
  if (kind === 'media') return mediaReply(s, sender, action);
  if (kind === 'say') {
    const [text, aff] = [a, Number(b ?? 2)];
    if (aff >= 1 && text.length >= 6 && sender) {
      // vira conversa de verdade: a pessoa lê, digita e responde
      sendText(s, chatId, text, realNow);
      for (const id of chatMembers(s, chat)) { const p = s.people.find((x) => x.id === id); if (p) { p.affinity = clamp(p.affinity + aff / 2); p.lastContact = s.now; } }
      return ok('Mensagem enviada.');
    }
    pushMsg(s, chat, 'me', text);
    for (const id of chatMembers(s, chat)) { const p = s.people.find((x) => x.id === id); if (p) { p.affinity = clamp(p.affinity + aff); p.lastContact = s.now; } }
    if (aff < 0 && sender) pushMsg(s, chat, sender.id, r.pick(['Nossa... ok então.', '🙄', 'Tá bom.']));
    return ok('Mensagem enviada.');
  }
  if (kind === 'market') return ok(marketChoose(s, a, b));
  if (kind === 'classic') return ok(classicChoose(s, a, b));
  if (kind === 'derby') {
    const txt = derbyChoose(s, chatId, sender, a as Stance, b);
    return ok(txt || 'Resposta enviada.');
  }
  if (kind === 'zoa') {
    if (!sender) return fail('');
    if (a === 'rebater') {
      pushMsg(s, chat, 'me', r.pick(['Fala isso no próximo clássico 😤', 'Pelo menos meu time tem torcida de verdade!', 'Quantos títulos mesmo? 🤔', 'Vai secar outro, vai!']));
      if (r.chance(0.55)) {
        s.fan.reputation = clamp(s.fan.reputation + 2);
        s.needs.happiness = clamp(s.needs.happiness + 3);
        sender.affinity = clamp(sender.affinity + 1);
        zoeiraReply(s, sender, true, true);
        pushMsg(s, chat, sender.id, r.pick(['Tá bom, essa foi boa 😂', 'Kkkkkkk ok, você venceu', '🤐']));
        return ok('Você ganhou a resenha! +reputação');
      }
      s.needs.stress = clamp(s.needs.stress + 5);
      sender.affinity = clamp(sender.affinity - 3);
      zoeiraReply(s, sender, true, false);
      pushMsg(s, chat, sender.id, r.pick(['Chorou 😭😭', 'Aceita que dói menos 🤡', 'Kkkkkk nem tenta']));
      return ok('Ele(a) ganhou essa... stress +5');
    }
    pushMsg(s, chat, 'me', 'Tá bom, hoje é seu dia 😅🤝');
    sender.affinity = clamp(sender.affinity + 4);
    zoeiraReply(s, sender, false, false);
    pushMsg(s, chat, sender.id, 'Respeito! Mas que foi bom, foi 😂');
    return ok('Levou na esportiva. Afinidade +4');
  }
  if (kind === 'bet') {
    if (!sender) return fail('');
    const fid = a;
    const stake = Number(b);
    if (stake > 0) {
      s.counters[`aposta-${sender.id}-${fid}`] = stake;
      pushMsg(s, chat, 'me', `Apostado! ${brl(stake)} 💸`);
      pushMsg(s, chat, sender.id, 'Pode ir separando o Pix 😎');
      return ok(`Aposta de ${brl(stake)} com ${first(sender)}. Acerta depois do jogo.`);
    }
    pushMsg(s, chat, 'me', 'Não aposto, sou supersticioso(a) 🙏');
    pushMsg(s, chat, sender.id, 'Amarelou! 🐔');
    return ok('Aposta recusada.');
  }
  return ok('');
}

export interface QuickMsg { label: string; text: string; aff: number; reply: string[] }

/** Mensagens rápidas que você pode mandar em cada conversa. */
export function quickMessages(s: GameState, chat: Chat): QuickMsg[] {
  const p = chat.personId ? s.people.find((x) => x.id === chat.personId) : undefined;
  const club = clubById(s.character.clubId);
  const list: QuickMsg[] = [{ label: '👋 Oi', text: p ? `E aí, ${first(p)}! Tudo certo?` : 'E aí, pessoal! 👋', aff: 2, reply: ['Tudo ótimo! E você?', 'Na correria, mas firme!', 'Opa! Sumido(a), hein 😄'] }];
  list.push({ label: `⚽ Falar do ${club.short}`, text: `E esse ${club.name}, hein? Bora que esse ano vai! 🔥`, aff: p && isRival(p.clubId, club.id) ? -1 : 2, reply: p && isRival(p.clubId, club.id) ? ['Vai sonhando 😂', 'Seu time? Kkkkk'] : ['Vai sim!! 🔥', 'Tô confiante!', 'Só precisa acertar a zaga 😅'] });
  if (p?.role === 'parceiro') list.push({ label: '❤️ Saudade', text: 'Tô com saudade de você ❤️', aff: 3, reply: ['Também tô! ❤️', 'Vem logo pra cá 😘', 'Own 🥰'] });
  if (p && (p.role === 'mae' || p.role === 'pai')) list.push({ label: '🙏 Benção', text: `Bença, ${p.role === 'mae' ? 'mãe' : 'pai'}! Tudo bem aí?`, aff: 3, reply: ['Deus te abençoe, meu filho(a)! ❤️', 'Tudo bem! Vem almoçar domingo?', 'Tá se alimentando direito?'] });
  if (p && isRival(p.clubId, club.id)) list.push({ label: '😈 Provocar', text: `${clubById(p.clubId).short}? Time pequeno 😂`, aff: -2, reply: ['Olha quem fala 🤡', 'Fala isso no clássico!', 'Kkkkkk respeita'] });
  if (chat.kind === 'grupo') list.push({ label: '😂 Meme', text: '[figurinha de torcedor chorando] 😂😂', aff: 1, reply: ['KKKKKKKK', 'Morri 💀', 'Muito bom 😂'] });
  return list;
}

export function sendQuick(s: GameState, chatId: string, idx: number): Res {
  const chat = s.phone.chats.find((c) => c.id === chatId);
  if (!chat) return fail('Conversa não encontrada.');
  const q = quickMessages(s, chat)[idx];
  if (!q) return fail('');
  const r = R(s);
  pushMsg(s, chat, 'me', q.text);
  const members = chatMembers(s, chat);
  const dayN = Math.floor(s.now / DAY);
  for (const id of members) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const key = 'msg-' + id;
    const firstToday = s.counters[key] !== dayN;
    s.counters[key] = dayN;
    p.affinity = clamp(p.affinity + (q.aff < 0 ? q.aff : firstToday ? q.aff : 0.3));
    p.lastContact = s.now;
  }
  const responders = members.slice(0, chat.kind === 'grupo' ? 2 : 1);
  for (const id of responders) if (r.chance(chat.kind === 'grupo' ? 0.7 : 0.95)) pushMsg(s, chat, id, r.pick(q.reply));
  chat.unread = 0;
  return ok('');
}

// ---------- Rotina do celular ----------

function friendsForInvite(s: GameState) {
  return s.people.filter((p) => !isFamily(p) && p.role !== 'rival' && p.affinity >= 35);
}

function myNextFixture(s: GameState, from: number, to: number) {
  const my = s.character.clubId;
  const ok = (f: Fixture) => !f.played && (f.home === my || f.away === my) && f.kickoff >= from && f.kickoff < to;
  return scanFilter(s.league.fixtures, ok, ok).sort((a, b) => a.kickoff - b.kickoff)[0];
}

function randomInvite(s: GameState, hourStart: number) {
  const r = R(s);
  const pool = friendsForInvite(s);
  if (!pool.length) return;
  const p = r.pick(pool);
  const wd = weekday(hourStart);
  const weekend = wd === 0 || wd === 6;
  const kinds: HangoutKind[] = p.role === 'parceiro' ? ['jantar', 'cinema', 'parque', 'show'] : p.role === 'colega' ? ['happy-hour', 'bar'] : weekend ? ['churrasco', 'pelada', 'bar', 'show', 'karaoke', 'parque', 'sitio', 'boliche'] : ['bar', 'pelada', 'jogos', 'cinema', 'karaoke', 'videogame', 'boliche'];
  const kind = r.pick(kinds);
  const day = startOfDay(hourStart) + (hourOf(hourStart) >= 16 ? DAY : 0) + (weekend ? 0 : r.int(0, 2) * DAY);
  const start = day + (kind === 'churrasco' || kind === 'parque' ? 13 : kind === 'sitio' ? 8 : kind === 'pelada' ? 19 : kind === 'happy-hour' ? 18 : 20) * HOUR + (kind === 'happy-hour' ? 30 * MIN : 0);
  if (start <= s.now + HOUR) return;
  if (s.phone.invites.some((i) => i.status === 'pendente' && i.hostId === p.id)) return;
  const h = hangoutById(kind);
  const when = startOfDay(start) === startOfDay(s.now) ? 'hoje' : startOfDay(start) === startOfDay(s.now) + DAY ? 'amanhã' : WEEKDAYS[weekday(start)].toLowerCase();
  const chat = p.role === 'colega' && s.phone.chats.some((c) => c.id === 'trampo') ? s.phone.chats.find((c) => c.id === 'trampo')! : chatForPerson(s, p.id);
  const lines: Record<string, string> = {
    bar: `Bora num bar ${when} às ${fmtTime(start)}? Tô precisando 🍻`,
    pelada: `Pelada ${when} às ${fmtTime(start)}, tá faltando um! Vem? ⚽`,
    churrasco: `Churras lá em casa ${when} às ${fmtTime(start)} 🍖 Rateio de ${brl(h.cost)}. Cola!`,
    jogos: `Noite de jogos ${when} às ${fmtTime(start)}? Traz o baralho 🃏`,
    cinema: `Bora num cineminha ${when} às ${fmtTime(start)}? 🎬`,
    karaoke: `Karaokê ${when} às ${fmtTime(start)}! Ninguém sai sem cantar 🎙️`,
    show: `Vai ter show ${when} às ${fmtTime(start)}, vamos? 🎤 (uns ${brl(h.cost)})`,
    parque: `Que tal um passeio no parque ${when} às ${fmtTime(start)}? 🌳`,
    sitio: `Vou pro sítio ${when} cedinho, pescaria + churrasco. Bora?? 🎣 (${brl(h.cost)} o rateio)`,
    videogame: `Torneio de videogame lá em casa ${when} às ${fmtTime(start)}! Quem perder paga a pizza 🎮`,
    boliche: `Bora num boliche ${when} às ${fmtTime(start)}? 🎳`,
    jantar: `Jantar ${when} às ${fmtTime(start)}? Escolhi um lugar lindo ❤️`,
    'happy-hour': `Happy hour ${when} depois do expediente? 🍺`,
  };
  inviteUnlessAway(s, p.id, kind, start, chat, lines[kind] ?? `${h.name} ${when}?`);
}

const CHATTER_FRIEND = ['Viu a última do mercado da bola? 👀', 'Hoje o trampo tá osso 😩', 'Saudade de uma resenha, bora marcar algo', 'Olha esse gol que achei 😂 [vídeo]', 'Comprei a camisa nova! 😍', 'Você viu a tabela? Tá apertada demais'];
const CHATTER_MOM = ['Tá comendo direito? 🍲', 'Liga pra sua mãe de vez em quando, hein ❤️', 'Domingo tem almoço aqui, vem!', 'Seu pai tá xingando o juiz de novo 😂', 'Bom dia! 🌻 Deus abençoe seu dia'];
const CHATTER_PARTNER = ['Bom dia, amor ☀️', 'Pensando em você 😘', 'Hoje à noite a gente faz algo?', 'Tô com saudade ❤️', 'Viu o que postei? 😍'];

const styled = (s: GameState, p: Person, text: string) => stylize(text, styleOf(s, p), R(s));

function chatter(s: GameState) {
  const r = R(s);
  const send = (p: Person, chat: Chat, pool: string[], replies: ChatReply[]) => {
    if (!personCanSpont(s, p, s.now)) return;
    const raw = freshLine(s, p, pool, r);
    if (!raw) return;
    pushMsg(s, chat, p.id, styled(s, p, raw), { replies });
    ensureTalk(s, p.id).lastSpont = s.now;
    rememberSent(s, p, [raw]);
  };
  const partner = s.people.find((p) => p.id === s.relationship.partnerId);
  const roll = r.next();
  if (partner && roll < 0.35) return send(partner, chatForPerson(s, partner.id), CHATTER_PARTNER, [{ label: '❤️ Responder com carinho', action: `say:Também tô com saudade ❤️:3` }, { label: '👍', action: 'say:👍:0' }]);
  const mom = s.people.find((p) => p.role === 'mae');
  if (mom && roll < 0.55) return send(mom, chatForPerson(s, mom.id), CHATTER_MOM, [{ label: '❤️ Te amo, mãe', action: 'say:Te amo, mãe! Tá tudo certo ❤️:3' }, { label: '👍', action: 'say:👍:0' }]);
  const friends = s.people.filter((p) => (p.role === 'amigo' || p.role === 'irmao') && p.affinity >= 30);
  if (friends.length) {
    const p = r.pick(friends);
    const resenha = s.phone.chats.find((c) => c.id === 'resenha');
    const target = resenha && resenhaMembers(s).includes(p.id) && r.chance(0.5) ? resenha : chatForPerson(s, p.id);
    send(p, target, CHATTER_FRIEND, [{ label: '😂 Kkkk', action: 'say:Kkkkkkk 😂:2' }, { label: '👀 Me conta', action: 'say:Sério? Me conta mais!:2' }]);
  }
}

function matchDayMessage(s: GameState, f: Fixture) {
  const r = R(s);
  const my = s.character.clubId;
  const opp = clubById(f.home === my ? f.away : f.home);
  const resenha = s.phone.chats.find((c) => c.id === 'resenha');
  const friends = resenhaMembers(s);
  const ticket = s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
  if (resenha && friends.length) {
    const p = r.pick(friends);
    pushMsg(s, resenha, p, `HOJE TEM ${clubById(my).short.toUpperCase()}! ${fmtTime(f.kickoff)} contra o ${opp.name}. ${isClassic(f) ? 'É CLÁSSICO!! 🔥🔥' : 'Vai ver onde?'}`, {
      replies: ticket ? [{ label: '🏟️ Tô indo no estádio!', action: 'say:Tô indo no estádio! 🏟️🔥:2' }] : s.location.transit || s.location.cityId !== s.character.homeCityId ? [{ label: '✈️ Tô viajando, vejo daqui', action: `say:Tô ${s.location.transit ? 'viajando' : 'em ' + cityById(s.location.cityId).name}, vou ver daqui! 📱🔥:2` }] : [{ label: '📺 Bora ver aqui em casa', action: 'say:Bora ver aqui em casa! Traz a cerveja 🍺:3' }, { label: '😬 Vou ver no trampo', action: 'say:Vou acompanhar pelo celular no trampo 😬:1' }],
    });
  }
  // rival provoca antes do clássico e propõe aposta
  const rival = s.people.find((p) => p.role === 'rival' || (isRival(p.clubId, my) && p.clubId === opp.id));
  if (rival && rival.clubId === opp.id && !s.counters[`aposta-${rival.id}-${f.id}`]) {
    pushMsg(s, chatForPerson(s, rival.id), rival.id, `Hoje vocês vão tomar um passeio 😂 Aposta ${brl(50)}?`, {
      replies: [{ label: `💸 Apostar ${brl(50)}`, action: `bet:${f.id}:50` }, { label: `💸 Apostar ${brl(100)}`, action: `bet:${f.id}:100` }, { label: 'Não aposto', action: `bet:${f.id}:0` }],
    });
  }
}

function birthdayInvites(s: GameState) {
  const day = startOfDay(s.now) + 2 * DAY;
  for (const b of birthdaysOn(s, day)) {
    if (b.self) continue;
    const p = s.people.find((x) => x.name === b.name && x.role !== 'filho');
    if (!p || p.affinity < 30) continue;
    inviteUnlessAway(s, p.id, 'aniversario', day + 20 * HOUR, chatForPerson(s, p.id), 'Depois de amanhã é meu aniversário! 🎂 Festa às 20h, conto com você!', { title: `Aniversário de ${first(p)}` });
  }
}

/** Você já vai a esse jogo (ingresso, viagem reservada ou pacote do Mundial): ninguém precisa chamar. */
function alreadyGoing(s: GameState, f: Fixture) {
  if (s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')) return true;
  if (s.mundialPasses?.some((p) => p.status === 'ativo' && (p.fixtureIds.includes(f.id) || (f.comp === 'mundial' && p.year === dateParts(f.kickoff).y)))) return true;
  if (s.tripPlans?.some((p) => (p.status === 'reservado' || p.status === 'em-viagem') && p.draft.fixtureIds.includes(f.id))) return true;
  return !!awayOn(s, f.kickoff);
}

/** Você já tem ingresso, pacote ou roteiro para esse jogo (amigos não devem convidar de novo). */
export function fixtureCovered(s: GameState, f: Fixture): boolean {
  if (s.tickets.some((t) => t.fixtureId === f.id && (t.status === 'valido' || t.status === 'usado'))) return true;
  if ((s.mundialPasses ?? []).some((p) => p.status === 'ativo' && p.fixtureIds.includes(f.id))) return true;
  return (s.tripPlans ?? []).some((pl) => pl.draft.fixtureIds.includes(f.id));
}

function tripProposal(s: GameState) {
  const my = s.character.clubId;
  const home = s.character.homeCityId;
  const lo = s.now + 5 * DAY, hi = s.now + 20 * DAY;
  const f = scanFilter(s.league.fixtures, (x) => !x.played && x.away === my && x.kickoff > lo && x.kickoff < hi,
    (x) => !x.played && x.away === my && venueOf(x).cityId !== home && x.kickoff > lo && x.kickoff < hi && !s.counters['trip-prop-' + x.id] && !alreadyGoing(s, x))
    .sort((a, b) => a.kickoff - b.kickoff)[0];
  if (!f) return;
  const r = R(s);
  const pool = s.people.filter((p) => !isFamily(p) && isFriendly(p) && (p.clubId === my ? p.affinity >= 50 : friendLevel(s, p) >= 4));
  if (!pool.length || !r.chance(0.35)) return;
  const p = r.pick(pool);
  const others = pool.filter((x) => x.id !== p.id && friendLevel(s, x) >= 3).sort(() => r.next() - 0.5).slice(0, r.int(0, 2));
  s.counters['trip-prop-' + f.id] = 1;
  const city = cityById(venueOf(f).cityId).name;
  if (f.comp === 'mundial') {
    incomingInvite(s, p.id, 'viagem-jogo', f.kickoff, chatForPerson(s, p.id), `Mano, o ${clubById(my).short} no Mundial!! Bora pros EUA ver ${clubById(f.home).short} x ${clubById(f.away).short} em ${city} (${fmtWeekdayDate(f.kickoff)})? Fecha o pacote do Mundial e me põe junto, eu racho tudo 🌎💸${others.length ? ` ${others.map((o) => first(o)).join(' e ')} também quer ir!` : ''}`, { title: `Mundial em ${city}`, fixtureId: f.id, minutes: 0, personIds: [p.id, ...others.map((o) => o.id)] });
    return;
  }
  incomingInvite(s, p.id, 'viagem-jogo', f.kickoff, chatForPerson(s, p.id), `E aí, bora pra ${city} ver ${clubById(f.home).short} x ${clubById(f.away).short}? ${fmtWeekdayDate(f.kickoff)} às ${fmtTime(f.kickoff)} 🏟️${others.length ? ` Já chamei ${others.map((o) => first(o)).join(' e ')} também, vai ser a galera toda!` : ' Rachamos tudo!'}`, { title: `Viagem para ${city}`, fixtureId: f.id, minutes: 0, personIds: [p.id, ...others.map((o) => o.id)] });
}

function familyLunch(s: GameState) {
  const mom = s.people.find((p) => p.role === 'mae') ?? s.people.find((p) => p.role === 'pai');
  if (!mom || s.location.cityId !== s.character.homeCityId) return;
  const sunday = startOfDay(s.now) + ((7 - weekday(s.now)) % 7 || 7) * DAY;
  if (s.phone.invites.some((i) => i.kind === 'almoco-familia' && startOfDay(i.start) === sunday)) return;
  const chat = s.phone.chats.find((c) => c.id === 'familia') ?? chatForPerson(s, mom.id);
  inviteUnlessAway(s, mom.id, 'almoco-familia', sunday + 12 * HOUR, chat, 'Domingo tem almoço aqui em casa, 12h. Vem todo mundo! 🍝❤️', { personIds: s.people.filter(isFamily).map((p) => p.id) });
}

/** Avança o celular junto com o relógio (chamado a cada passo da simulação). */
export function phoneStep(s: GameState, t0: number, t1: number) {
  ensurePhone(s);
  conversaStep(s);
  liveReactions(s, t0, t1);
  for (const inv of s.phone.invites) {
    // convite para um jogo que você já organizou (pacote, ingresso ou roteiro): a galera vê e cancela
    if (inv.status === 'pendente' && inv.kind === 'viagem-jogo' && inv.fixtureId) {
      const fx = s.league.fixtures.find((x) => x.id === inv.fixtureId);
      if (fx && fixtureCovered(s, fx)) {
        inv.status = 'expirado';
        const chat = s.phone.chats.find((c) => c.id === inv.chatId);
        const msg = chat?.messages.find((m) => m.inviteId === inv.id);
        if (msg) msg.answered = true;
        if (chat && inv.hostId) pushMsg(s, chat, inv.hostId, 'Vi que você já tá com a viagem toda reservada! 🔥 Se sobrar vaga, me avisa que eu vou junto!');
        continue;
      }
    }
    if (inv.status === 'pendente' && inv.start <= t1) {
      inv.status = 'expirado';
      const host = s.people.find((p) => p.id === inv.hostId);
      if (host && inv.kind !== 'viagem-jogo') host.affinity = clamp(host.affinity - 1);
      const chat = s.phone.chats.find((c) => c.id === inv.chatId);
      const msg = chat?.messages.find((m) => m.inviteId === inv.id);
      if (msg) msg.answered = true;
    }
  }
  const h0 = Math.floor(t0 / HOUR);
  const h1 = Math.floor(t1 / HOUR);
  if (h1 === h0) return;
  const hourStart = h1 * HOUR;
  const hour = hourOf(hourStart);
  if (hour < 8 || hour >= 23) return;
  const r = R(s);
  if (hour === 9) {
    const f = myNextFixture(s, startOfDay(hourStart), startOfDay(hourStart) + DAY);
    if (f && f.kickoff > hourStart) matchDayMessage(s, f);
  }
  if (hour === 10) birthdayInvites(s);
  if (hour === 11) { derbyWeek(s, hourStart); classicWeek(s, hourStart); }
  if (hour === 12) tripProposal(s);
  if (hour === 18 && weekday(hourStart) === 4 && r.chance(0.5)) familyLunch(s);
  spontHour(s, hourStart);
  if (canSpont(s, hourStart) && r.chance(0.025 * freqMult(s))) { chatter(s); markSpont(s, hourStart); }
  if (r.chance(0.03 * Math.min(1, freqMult(s)))) randomInvite(s, hourStart);
}

export function phoneDaily(s: GameState) {
  ensurePhone(s);
  const r = R(s);
  // colegas de trabalho aparecem quando você tem emprego
  if (s.job && s.people.filter((p) => p.role === 'colega').length < 2) {
    for (let i = 0; i < 2; i++) s.people.push(makePerson(s, 'colega', { affinity: r.int(25, 45) }));
  }
  syncAutoGroups(s);
  // seguidores crescem devagar com a reputação
  const ph = s.phone;
  const room = Math.max(0, 1 - ph.followers / followersCeiling(s.fan.reputation));
  ph.followers = Math.max(0, ph.followers + Math.round((s.fan.reputation / 40 + r.int(-1, 2)) * room));
  if (ph.liked.length > 300) ph.liked.splice(0, ph.liked.length - 300);
}

// ---------- Reações a partidas e viagens ----------

export function phoneOnMatch(s: GameState, f: Fixture, result: 'V' | 'E' | 'D', how: string) {
  derbyOnFullTime(s, f, how);
  ensurePhone(s);
  const r = R(s);
  const my = s.character.clubId;
  const club = clubById(my);
  const opp = clubById(f.home === my ? f.away : f.home);
  const score = `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`;
  const classic = isClassic(f);
  zoeiraOnMatch(s, f, result);
  mediaOnMatch(s, f, result);
  // apostas com rivais
  for (const k of Object.keys(s.counters)) {
    if (!k.startsWith('aposta-') || !k.endsWith('-' + f.id)) continue;
    const pid = k.slice(7, k.length - f.id.length - 1);
    const stake = s.counters[k];
    delete s.counters[k];
    const p = s.people.find((x) => x.id === pid);
    if (!p) continue;
    const chat = chatForPerson(s, p.id);
    if (result === 'V') {
      earn(s, stake, 'outros', `Aposta ganha de ${first(p)}`);
      pushMsg(s, chat, p.id, `Tá aqui o Pix de ${brl(stake)}... 😤`);
      notify(s, 'Aposta ganha 💸', `${first(p)} te pagou ${brl(stake)}.`, 'dinheiro');
      bondGain(s, p, 1.2);
    } else if (result === 'D') {
      charge(s, stake, 'outros', `Aposta perdida para ${first(p)}`);
      pushMsg(s, chat, p.id, `Cadê meu Pix de ${brl(stake)}? 😂🤑`);
      notify(s, 'Aposta perdida 💸', `Você pagou ${brl(stake)} para ${first(p)}.`, 'dinheiro');
      bondGain(s, p, 1.2);
    } else pushMsg(s, chat, p.id, 'Empate... aposta anulada 🤝');
  }
  // rivais zoam ou são zoados
  const rivals = s.people.filter((p) => p.clubId === opp.id || (p.role === 'rival' && isRival(p.clubId, my)));
  for (const p of rivals.slice(0, 2)) {
    if (result === 'D' && r.chance(classic ? 0.9 : 0.5)) {
      pushMsg(s, chatForPerson(s, p.id), p.id, r.pick([`${score} 🤡🤡🤡`, `Hahaha e o ${club.short}? Cadê? 😂`, 'Chora não, torcedor! 😭', `Foi passeio, hein! ${score}`]), {
        replies: [{ label: '😤 Rebater', action: 'zoa:rebater' }, { label: '😅 Levar na esportiva', action: 'zoa:paz' }],
      });
    } else if (result === 'V' && p.clubId === opp.id && r.chance(0.5)) {
      pushMsg(s, chatForPerson(s, p.id), p.id, r.pick(['Nem fala comigo hoje 😤', 'Foi roubado!! 😡', 'Juiz comprado...']), {
        replies: [{ label: '😈 Zoar de volta', action: `say:${score} 🤡 chora mais!:-2` }, { label: '🤝 Ser educado', action: 'say:Faz parte! Próxima é vocês 🤝:3' }],
      });
    }
  }
  // amigos e grupo
  const resenha = s.phone.chats.find((c) => c.id === 'resenha');
  const friends = resenhaMembers(s);
  if (resenha && friends.length) {
    const p = r.pick(friends);
    const text = result === 'V' ? r.pick([`VAMOOOO ${club.short.toUpperCase()}!!! ${score} 🔥🔥`, 'Que jogo, meu Deus! 😍', `É o ${club.name}, porra! ⚽`]) : result === 'D' ? r.pick(['Que vergonha... 😞', 'Esse técnico tem que sair!', `${score}... nem quero falar`]) : r.pick(['Empate com gosto de derrota 😐', 'Pelo menos não perdemos...', 'Faltou vontade']);
    pushMsg(s, resenha, p, text, { replies: [{ label: result === 'V' ? '🔥 Vamooo' : result === 'D' ? '😤 Corneta' : '😐 Pois é', action: `say:${result === 'V' ? 'VAMOOOOO 🔥🔥🔥' : result === 'D' ? 'Time sem vergonha! 😤' : 'Faltou tudo hoje...'}:2` }] });
  }
  if (how === 'estadio') {
    const away = f.home !== my;
    const q = 1 + (classic ? 0.4 : 0) + (isFinal(f) ? 0.8 : 0) + (away ? 0.3 : 0) + (result === 'V' ? 0.2 : 0);
    addMoment(s, 'estadio', `${score} no ${venueOf(f).stadium}`, venueOf(f).stadium, result === 'V' ? '🏟️🔥' : '🏟️', parseInt(club.colors[0].slice(1, 3), 16) % 360, q);
    if (r.chance(0.5)) addMoment(s, 'selfie', `Selfie com a camisa do ${club.short}`, venueOf(f).stadium, '🤳', 350, 0.9);
  }
}

export function phoneOnArrive(s: GameState, b: TravelBooking) {
  ensurePhone(s);
  const o = b.option;
  const city = cityById(o.toCity).name;
  if (o.toCity === s.character.homeCityId) return;
  addMoment(s, 'viagem', o.mode === 'aviao' ? `Pousando em ${city} ✈️` : o.mode === 'caravana' ? `Caravana chegando em ${city}` : `Chegando em ${city}`, city, o.mode === 'aviao' ? '✈️' : o.mode === 'caravana' ? '🚐' : o.mode === 'onibus' ? '🚌' : '🚗', 200, 1 + (o.mode === 'caravana' ? 0.3 : 0));
  if (b.companions.length && !s.counters['fr-trip-' + b.id]) { s.counters['fr-trip-' + b.id] = 1; friendsOnArrive(s, b.companions, city, b.id); }
  const mom = s.people.find((p) => p.role === 'mae');
  if (mom && R(s).chance(0.6)) pushMsg(s, chatForPerson(s, mom.id), mom.id, `Chegou bem em ${city}? Me avisa! 🙏`, { replies: [{ label: '✅ Cheguei bem', action: 'say:Cheguei bem, mãe! ❤️:2' }] });
}

// ---------- Fotorcida (rede social de fotos) ----------

export function publishPost(s: GameState, momentId: string | null, caption: string, kind: MomentKind = 'resenha'): Res {
  ensurePhone(s);
  const ph = s.phone;
  const r = R(s);
  const m: Moment | undefined = momentId ? ph.gallery.find((x) => x.id === momentId) : undefined;
  if (momentId && !m) return fail('Foto não encontrada.');
  if (m?.posted) return fail('Você já postou essa foto.');
  const k = m?.kind ?? kind;
  const q = m?.quality ?? (k === 'zoeira' ? 1 : 0.6);
  const known = s.people.filter((p) => p.role !== 'conhecido').length;
  let likes = Math.round((ph.followers * engagement(ph.followers, q) + known * 1.5) * (0.75 + r.next() * 0.6));
  const room = Math.max(0, 1 - ph.followers / followersCeiling(s.fan.reputation));
  let gained = Math.round(likes * (0.03 + 0.04 * q) * (0.5 + s.fan.reputation / 100) * room);
  if (room > 0.05 && gained < 1) gained = r.int(1, 3);
  let rep = k === 'estadio' ? 1 + q * 0.5 : k === 'viagem' || k === 'turismo' ? 1 : k === 'zoeira' ? 1 : 0.3;
  const comments: Post['comments'] = [];
  const friends = s.people.filter((p) => p.role !== 'conhecido' && p.affinity >= 35);
  for (const p of friends.slice().sort(() => r.next() - 0.5).slice(0, r.int(1, 3))) {
    const rival = isRival(p.clubId, s.character.clubId);
    const text = rival ? r.pick(['Time pequeno 😂', 'Aproveita enquanto dá 🤡', 'Hmm... 🙄']) : p.role === 'mae' ? r.pick(['Que lindo, meu filho(a)! ❤️', 'Cuidado aí, hein! 🙏']) : p.role === 'parceiro' ? r.pick(['Lindo(a) demais 😍', 'Meu amor ❤️']) : r.pick(['Que demais!! 🔥', 'Inveja 😍', 'Próxima eu vou junto!', 'Brabo 👏', 'Aí sim!']);
    comments.push({ who: first(p), text, personId: p.id });
    p.affinity = clamp(p.affinity + 0.5);
  }
  if (k === 'zoeira') {
    const rival = s.people.find((p) => p.role === 'rival' || isRival(p.clubId, s.character.clubId));
    if (rival && r.chance(0.4)) {
      gained -= r.int(5, 25);
      rival.affinity = clamp(rival.affinity - 8);
      rep += 1;
      comments.push({ who: first(rival), text: 'Apaga isso aí que é melhor 😡', personId: rival.id });
      likes = Math.round(likes * 1.4);
    }
  }
  if (r.chance(0.3)) comments.push({ who: `@torcedor${r.int(10, 999)}`, text: r.pick(['Que foto! 📸', 'Segue de volta? 👀', 'Vamo time!! 🔥', '👏👏👏']) });
  const post: Post = {
    id: uid(s, 'po'), t: s.now, kind: k, caption: caption.trim() || m?.title || 'Resenha do dia', place: m?.place ?? cityById(s.location.cityId).name,
    art: m?.art ?? (k === 'zoeira' ? '😈' : '💬'), hue: m?.hue ?? 260, likes: Math.max(1, likes), followersGained: gained, comments,
  };
  ph.posts.unshift(post);
  if (ph.posts.length > 60) ph.posts.length = 60;
  if (m) m.posted = true;
  ph.followers = Math.max(0, ph.followers + gained);
  s.fan.reputation = clamp(s.fan.reputation + rep);
  s.needs.happiness = clamp(s.needs.happiness + 2 + Math.min(5, likes / 100));
  return ok(`Postado! ${gained >= 0 ? `+${gained}` : gained} seguidores.`);
}

/** Posta várias fotos de uma vez (cada uma vira um post). Sem ids = todas as não postadas. */
export function publishMany(s: GameState, ids?: string[]): Res {
  ensurePhone(s);
  const list = s.phone.gallery.filter((m) => !m.posted && (!ids || ids.includes(m.id)));
  if (!list.length) return fail('Nenhuma foto para postar.');
  const f0 = s.phone.followers;
  list.forEach((m) => { publishPost(s, m.id, '', m.kind); });
  const g = s.phone.followers - f0;
  return ok(`${list.length} foto(s) postada(s)! ${g >= 0 ? `+${g}` : g} seguidores.`);
}

/** Curtidas exibidas: crescem nas primeiras 6 horas depois do post. */
export const shownLikes = (p: Post, now: number) => Math.max(1, Math.round(p.likes * Math.min(1, 0.15 + (now - p.t) / (6 * HOUR))));

export interface FeedItem {
  key: string;
  t: number;
  who: string;
  emoji: string;
  personId?: string;
  clubId?: string;
  caption: string;
  art: string;
  hue: number;
  likes: number;
  place: string;
  mine?: Post;
}

const FEED_SAME = ['Dia de jogo é sagrado 🙏', 'Camisa nova chegou 😍', 'Rumo ao estádio! 🏟️', 'Esse ano é nosso! 🔥', 'Resenha pós-jogo 🍻'];
const FEED_RIVAL = ['Aqui é {club} 💪', 'Secando vocês hoje 😂', 'Maior do estado, sem discussão', 'Sábado tem! {club} 🔥'];
const FEED_LIFE = ['Churrasco de domingo 🍖', 'Academia pago 💪', 'Café e trabalho ☕', 'Pôr do sol 🌅', 'Praia com a família ☀️', 'Viagem marcada ✈️', 'Pizza de sexta 🍕', 'Meu cachorro 🐶'];
const ART: Record<string, string> = { '🍖': '🍖', '💪': '🏋️', '☕': '☕', '🌅': '🌅', '☀️': '🏖️', '✈️': '✈️', '🍕': '🍕', '🐶': '🐶' };

/** Linha do tempo: seus posts + posts gerados de quem você conhece + conta oficial do clube. */
export function buildFeed(s: GameState): FeedItem[] {
  const items: FeedItem[] = [];
  const my = s.character.clubId;
  const today = startOfDay(s.now);
  const people = s.people.filter((p) => p.role !== 'conhecido' && p.role !== 'filho').slice(0, 16);
  for (const day of [today, today - DAY, today - 2 * DAY]) {
    for (const p of people) {
      const rng = createRng(hashSeed('feed', p.id, day));
      if (!rng.chance(0.4)) continue;
      const t = day + rng.int(8, 22) * HOUR + rng.int(0, 59) * MIN;
      if (t > s.now) continue;
      const same = p.clubId === my;
      const rival = isRival(p.clubId, my);
      const pool = rng.chance(0.5) ? (same ? FEED_SAME : rival ? FEED_RIVAL : FEED_LIFE) : FEED_LIFE;
      const caption = rng.pick(pool).replace('{club}', clubById(p.clubId).name);
      const tail = caption.split(' ').pop() ?? '';
      const art = ART[tail] ?? (pool === FEED_LIFE ? '📷' : same || rival ? '⚽' : '📷');
      items.push({ key: `f-${p.id}-${day}`, t, who: p.name, emoji: p.emoji, personId: p.id, caption, art, hue: rng.int(0, 359), likes: rng.int(8, 260), place: cityById(s.character.homeCityId).name });
    }
  }
  const club = clubById(my);
  for (const n of s.league.news.filter((x) => x.clubId === my && s.now - x.t < 3 * DAY).slice(0, 3)) {
    items.push({ key: 'n-' + n.id, t: n.t, who: `${club.name} (oficial)`, emoji: '🛡️', clubId: my, caption: n.title, art: n.kind === 'resultado' ? '⚽' : n.kind === 'contratacao' ? '✍️' : '📰', hue: parseInt(club.colors[0].slice(1, 3), 16) % 360, likes: 3000 + (hashSeed(n.id) % 40000), place: club.stadium });
  }
  for (const p of s.phone.posts) items.push({ key: p.id, t: p.t, who: `${s.character.firstName} ${s.character.lastName}`, emoji: s.character.avatar.emoji, caption: p.caption, art: p.art, hue: p.hue, likes: shownLikes(p, s.now), place: p.place, mine: p });
  return items.sort((a, b) => b.t - a.t).slice(0, 40);
}

export function likeFeed(s: GameState, key: string, personId?: string): Res {
  const ph = ensurePhone(s);
  if (ph.liked.includes(key)) {
    ph.liked = ph.liked.filter((k) => k !== key);
    return ok('');
  }
  ph.liked.push(key);
  const p = personId ? s.people.find((x) => x.id === personId) : undefined;
  if (p) { p.affinity = clamp(p.affinity + 1); }
  return ok('');
}

export function addNote(s: GameState, text: string): Res {
  if (!text.trim()) return fail('Escreva algo.');
  ensurePhone(s).notes.unshift({ id: uid(s, 'nt'), t: s.now, text: text.trim().slice(0, 400) });
  return ok('Nota salva.');
}

export function removeNote(s: GameState, id: string): Res {
  s.phone.notes = s.phone.notes.filter((n) => n.id !== id);
  return ok('Nota apagada.');
}

export const momentAge = (t: number, now: number) => {
  const h = Math.floor((now - t) / HOUR);
  if (h < 1) return 'agora';
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}d` : `${dateParts(t).d}/${dateParts(t).m}`;
};
