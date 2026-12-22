// Mensagens espontâneas do Resenha: as pessoas puxam assunto sozinhas conforme
// a hora, o seu humor, o trabalho, a viagem, o jogo do seu time e o que você
// contou antes; cobram resposta quando você some e reagem aos lances ao vivo.

import { scanFind, scanList } from './scan';
import { cityById } from '../data/cities';
import { clubById, isRival } from '../data/clubs';
import { hangoutById } from './hangouts';
import { availability, ensureTalk, followUpLine, personMood } from './conversa';
import { shape, styleOf, STICKER } from './chatStyle';
import { liveFixture } from './live';
import { chatForPerson, chatMembers, pushMsg } from './phone';

import { DAY, HOUR, MIN, hourOf, weekday } from './time';
import type { Chat, ChatFreq, ChatReply, Fixture, GameState, Person } from './types';
import { R, clamp } from './util';

const ELDER = ['mae', 'pai', 'avo', 'tio'];
const g = (p: Person, m: string, f: string) => (p.gender === 'f' ? f : m);

const chip = (label: string, text: string, aff = 2): ChatReply => ({ label, action: `say:${text}:${aff}` });

// ---------- Frequência (Ajustes do Resenha) ----------

/** limite diário de mensagens espontâneas, intervalo mínimo entre elas e chance por hora */
const FREQ: Record<ChatFreq, { cap: number; gap: number; mult: number; live: number; nudgeDays: number }> = {
  off: { cap: 0, gap: 99, mult: 0, live: 0, nudgeDays: 0 },
  baixa: { cap: 2, gap: 5, mult: 0.7, live: 4, nudgeDays: 6 },
  normal: { cap: 3, gap: 3, mult: 1, live: 7, nudgeDays: 4 },
  alta: { cap: 5, gap: 2, mult: 1.4, live: 10, nudgeDays: 3 },
};
export const freqOf = (s: GameState): ChatFreq => s.phone?.freq ?? 'baixa';
export const FREQ_LABEL: Record<ChatFreq, string> = { off: 'Desligada', baixa: 'Baixa', normal: 'Normal', alta: 'Alta' };
export const FREQ_HELP: Record<ChatFreq, string> = {
  off: 'Ninguém puxa assunto: só responde quando você escrever.',
  baixa: 'Até 2 mensagens por dia, bem espaçadas. Quase sem cobrança.',
  normal: 'Até 3 por dia. Só gente bem próxima cobra resposta, de vez em quando.',
  alta: 'Até 5 por dia, como um grupo bem animado.',
};
export const freqMult = (s: GameState) => FREQ[freqOf(s)].mult;

/** Cabe mais uma mensagem espontânea agora? (limite diário + intervalo mínimo; nunca de madrugada) */
export function canSpont(s: GameState, hourStart: number): boolean {
  const f = FREQ[freqOf(s)];
  const hour = hourOf(hourStart);
  if (f.cap <= 0 || hour < 9 || hour > 21) return false;
  const day = Math.floor(hourStart / DAY);
  if (!s.phone.spont || s.phone.spont.day !== day) s.phone.spont = { day, n: 0, last: s.phone.spont?.last };
  const sp = s.phone.spont;
  return sp.n < f.cap && hourStart - (sp.last ?? -Infinity) >= f.gap * HOUR;
}
export function markSpont(s: GameState, hourStart: number) {
  const day = Math.floor(hourStart / DAY);
  if (!s.phone.spont || s.phone.spont.day !== day) s.phone.spont = { day, n: 0 };
  s.phone.spont.n += 1;
  s.phone.spont.last = hourStart;
}

// ---------- Anti-repetição ----------

const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const KEEP = 30 * DAY;

/** Essa pessoa já mandou esse texto (ou muito parecido) nos últimos 30 dias? */
export function wasSent(s: GameState, p: Person, line: string): boolean {
  const k = norm(line);
  return !!ensureTalk(s, p.id).sent?.some((x) => x.k === k && s.now - x.t < KEEP);
}
export function rememberSent(s: GameState, p: Person, lines: string[]) {
  const t = ensureTalk(s, p.id);
  const sent = (t.sent ?? []).filter((x) => s.now - x.t < KEEP);
  for (const l of lines) sent.push({ k: norm(l), t: s.now });
  t.sent = sent.slice(-24);
}
/** Limite por pessoa: intervalo mínimo entre mensagens espontâneas e teto semanal. */
export function personCanSpont(s: GameState, p: Person, hourStart: number): boolean {
  const t = ensureTalk(s, p.id);
  const gap = p.role === 'parceiro' ? 12 : ELDER.includes(p.role) ? 20 : 30;
  if (hourStart - (t.lastSpont ?? -Infinity) < gap * HOUR) return false;
  const week = (t.sent ?? []).filter((x) => s.now - x.t < 7 * DAY).length;
  return week < (p.role === 'parceiro' ? 7 : 3);
}
/** Escolhe uma linha que a pessoa ainda não mandou; undefined se todas já foram. */
export function freshLine(s: GameState, p: Person, pool: string[], r: { pick<T>(a: T[]): T }): string | undefined {
  const ok = pool.filter((l) => !wasSent(s, p, l));
  return ok.length ? r.pick(ok) : undefined;
}

interface Cand { w: number; p: Person; lines: string[]; replies?: ChatReply[]; chat?: Chat; sticker?: string; onSend?: () => void }

/** Manda uma mensagem de uma pessoa, no jeito dela de digitar. Tudo chega junto (relógio do jogo). */
export function sendFrom(s: GameState, chat: Chat, p: Person, lines: string[], opts: { replies?: ChatReply[]; sticker?: string; audio?: boolean } = {}) {
  const r = R(s);
  const st = styleOf(s, p);
  const out = shape(lines, st, r, { mood: personMood(s, p.id).score, canAudio: opts.audio !== false, sticker: opts.sticker });
  out.forEach((m, i) => {
    const msg = pushMsg(s, chat, p.id, m.text, m.media ? { media: m.media } : {});
    if (opts.replies && i === out.length - 1) msg.replies = opts.replies;
  });
  const t = ensureTalk(s, p.id);
  t.lastSpont = s.now;
  rememberSent(s, p, lines);
  p.lastContact = s.now;
}

function myNext(s: GameState, from: number, to: number): Fixture | undefined {
  const my = s.character.clubId;
  const mine = (f: Fixture) => (f.home === my || f.away === my) && f.kickoff >= from && f.kickoff < to;
  return scanFind(s.league.fixtures, (f) => !f.played && mine(f), (f) => !f.played && mine(f));
}
function myLast(s: GameState): Fixture | undefined {
  const my = s.character.clubId;
  let best: Fixture | undefined;
  const now = s.now;
  scanList(s.league.fixtures, (f) => (f.home === my || f.away === my) && f.kickoff <= now, (f) => { if (f.played && f.kickoff <= now && (!best || f.kickoff > best.kickoff)) best = f; });
  return best;
}
const resultOf = (f: Fixture, my: string): 'V' | 'E' | 'D' => {
  const mine = f.home === my ? f.hg : f.ag;
  const theirs = f.home === my ? f.ag : f.hg;
  return mine > theirs ? 'V' : mine < theirs ? 'D' : 'E';
};

// ---------- Assuntos do dia a dia ----------

const FRIEND_MORNING = ['bom dia família', 'acordei destruído hoje kkkk', 'café já? bora começar essa segunda', 'alguém aí acordado?', 'hoje o dia promete'];
const FRIEND_AFTERNOON = ['viu a última do mercado da bola?', 'mano, o que foi aquele vídeo que mandaram no grupo 😂', 'tô morrendo de fome, ideia de lanche?', 'tô procrastinando horrores kkkk', 'sumiu, hein', 'lembrei de você agora, não sei por quê kkk', 'olha esse lance que achei, absurdo 👀'];
const FRIEND_NIGHT = ['tá fazendo o quê?', 'noite parada, bora marcar algo', 'tô vendo uns vídeos de gol antigo, bateu saudade', 'não consigo dormir, e você?', 'amanhã o dia vai ser longo 😩'];
const FRIEND_WEEKEND = ['e o fim de semana, vai fazer o quê?', 'sábado é dia de resenha, bora?', 'vamos combinar algo pro fim de semana?', 'tô sem plano nenhum, me salva'];
const RIVAL_LINES = ['e aí, sumido? seu time ainda existe? 😂', 'tava aqui lembrando daquele clássico... 🤭', 'quando você quiser perder uma aposta, me chama'];
const COLLEAGUE_LINES = ['alguém vai no almoço hoje?', 'o chefe tá de mau humor hoje 😬', 'o sistema caiu de novo, já viu?', 'café depois? preciso desabafar kkkk', 'viu o e-mail que mandaram? que loucura', 'sexta chegando, graças a Deus'];

function candidates(s: GameState, hourStart: number): Cand[] {
  const out: Cand[] = [];
  const hour = hourOf(hourStart);
  const wd = weekday(hourStart);
  const my = s.character.clubId;
  const day = Math.floor(hourStart / DAY);
  const away = s.location.cityId !== s.character.homeCityId && !s.location.transit;
  const workday = wd >= 1 && wd <= 5;
  const nextM = myNext(s, hourStart + 30 * MIN, hourStart + 4 * HOUR);
  const lastM = myLast(s);
  const lastSince = lastM ? hourStart - lastM.kickoff : Infinity;
  for (const p of s.people) {
    if (p.affinity < 20) continue;
    const t = ensureTalk(s, p.id);
    const partner = p.role === 'parceiro';
    const elder = ELDER.includes(p.role);
    if (!personCanSpont(s, p, hourStart)) continue;
    if ((t.angryUntil ?? 0) > s.now || availability(s, p.id) === 'dormindo') continue;
    const chat = s.phone.chats.find((c) => c.personId === p.id);
    if (chat && chat.unread >= 1) continue; // já tem coisa esperando resposta: não empilha
    const mood = personMood(s, p.id);
    const club = p.clubId === my;
    // 1) lembra do que você contou
    const f = followUpLine(s, p.id);
    if (f) out.push({ w: 9, p, lines: [f.line], onSend: f.mark, replies: [chip('😊 Melhorou, obrigado', 'Melhorou sim, valeu por lembrar! 😊', 3), chip('😕 Ainda não', 'Ainda não... mas vai passar', 2)] });
    // 2) o rolê que vocês fizeram
    const inv = s.phone.invites.find((i) => i.status === 'feito' && (i.hostId === p.id || i.personIds.includes(p.id)) && hourStart - i.start > 4 * HOUR && hourStart - i.start < 40 * HOUR && !s.counters[`spont-hang-${i.id}-${p.id}`]);
    if (inv) {
      const h = hangoutById(inv.kind);
      out.push({ w: 8, p, lines: [[`foi muito bom ontem, hein! ${h.emoji}`, `${h.emoji} aquele rolê foi top, bora repetir`, `ainda rindo do ${h.name.toLowerCase()} de ontem kkkk`][hourStart % 3]], replies: [chip('🔥 Bora repetir', 'Bora repetir sim! Foi demais 🔥', 3), chip('😂 Foi top', 'Foi top demais kkkk', 2)], onSend: () => { s.counters[`spont-hang-${inv.id}-${p.id}`] = 1; } });
    }
    // 3) hora do dia
    if (elder) {
      if (hour >= 8 && hour <= 10) out.push({ w: 3, p, lines: ['Bom dia! 🌻 Deus abençoe seu dia'], replies: [chip('❤️ Bom dia', 'Bom dia! Te amo ❤️', 3)] });
      else if (hour >= 12 && hour <= 14) out.push({ w: 4, p, lines: [`Já almoçou, ${s.character.firstName}?`], replies: [chip('🍲 Já comi', 'Já comi sim! Pode ficar tranquila(o) ❤️', 2), chip('😅 Esqueci', 'Ainda não deu tempo kkk', 1)] });
      else if (hour >= 19 && hour <= 21) out.push({ w: 3, p, lines: ['Já jantou? Se alimenta direito, hein 🍲'], replies: [chip('🍲 Já jantei', 'Já jantei! Pode deixar ❤️', 2)] });
    } else if (partner) {
      if (hour >= 8 && hour <= 10) out.push({ w: 4, p, lines: ['Bom dia, amor ☀️ dormiu bem?'], replies: [chip('☀️ Bom dia, amor', 'Bom dia, amor! Dormi bem sim ❤️', 3)] });
      else if (hour >= 12 && hour <= 14) out.push({ w: 3, p, lines: ['Já almoçou, amor? Não vai ficar sem comer, hein'], replies: [chip('🍽️ Já almocei', 'Já almocei sim! E você?', 2)] });
      else if (hour >= 21) out.push({ w: 4, p, lines: ['Boa noite, amor 😘 vai dormir cedo hoje?'], replies: [chip('😘 Boa noite', 'Boa noite, amor! Te amo ❤️', 3)] });
    } else if (p.role === 'amigo' || p.role === 'irmao' || p.role === 'conhecido') {
      if (hour >= 8 && hour <= 10) out.push({ w: 1.5, p, lines: [FRIEND_MORNING[(day + p.id.length) % FRIEND_MORNING.length]] });
      else if (hour >= 13 && hour <= 18) out.push({ w: 2, p, lines: [FRIEND_AFTERNOON[(day * 3 + p.name.length) % FRIEND_AFTERNOON.length]] });
      else if (hour >= 20) out.push({ w: 2, p, lines: [FRIEND_NIGHT[(day * 5 + p.name.length) % FRIEND_NIGHT.length]] });
      if ((wd === 5 || wd === 6) && hour >= 11 && hour <= 20) out.push({ w: 3, p, lines: [FRIEND_WEEKEND[(day + p.name.length) % FRIEND_WEEKEND.length]], replies: [chip('🍻 Bora no bar', 'Bora num bar hoje à noite! 🍻', 2), chip('😴 Vou descansar', 'Vou descansar hoje, semana puxada', 1)] });
    }
    // 4) o jeito que você está
    const n = s.needs;
    if ((partner || elder || (p.affinity >= 55 && !p.role.includes('rival'))) && n.stress > 75) out.push({ w: 5, p, lines: [`Tá tudo bem com você? Você anda meio estressad${s.character.gender === 'f' ? 'a' : 'o'}... se precisar conversar, tô aqui`], replies: [chip('😮‍💨 Tá puxado', 'Tá puxado mesmo... valeu por perguntar', 3), chip('🙂 Tô bem', 'Tô bem, é só correria!', 1)] });
    if (elder && n.satiety < 35) out.push({ w: 6, p, lines: ['Você comeu direito hoje? Não me engana 🍲'], replies: [chip('🍲 Vou comer já', 'Vou comer agora, prometo!', 2)] });
    if ((partner || elder) && n.sleep < 30) out.push({ w: 5, p, lines: ['Vai dormir cedo hoje, tá precisando descansar'], replies: [chip('😴 Vou sim', 'Vou sim, tô morrendo de sono', 2)] });
    if ((partner || elder) && n.health < 45) out.push({ w: 6, p, lines: ['E a saúde, melhorou? Toma o remédio direitinho'], replies: [chip('💊 Tô me cuidando', 'Tô me cuidando, fica tranquilo(a)', 2)] });
    // 5) jogo do seu time
    if (club && nextM && p.affinity >= 35 && !s.counters[`spont-match-${nextM.id}`]) {
      const opp = clubById(nextM.home === my ? nextM.away : nextM.home);
      out.push({ w: 7, p, lines: [[`vai ver o jogo hoje? já tô ansios${g(p, 'o', 'a')} 😬`, `contra o ${opp.short} hoje, hein... confia?`, 'bora combinar onde ver o jogo?'][hour % 3]], replies: [chip('📺 Vou ver sim', 'Vou ver sim! Bora que hoje é nosso 🔥', 2), chip('😬 Tô nervoso', 'Tô nervoso demais com esse jogo kkk', 2)], onSend: () => { s.counters[`spont-match-${nextM.id}`] = 1; } });
    }
    if (club && lastM && lastSince > 10 * HOUR && lastSince < 30 * HOUR && !s.counters[`spont-after-${lastM.id}-${p.id}`]) {
      const res = resultOf(lastM, my);
      const line = res === 'V' ? 'ainda tô comemorando aquele jogo kkkk 🔥' : res === 'D' ? 'ainda não superei o jogo de ontem 😩' : 'aquele empate ainda tá atravessado...';
      out.push({ w: 6, p, lines: [line], sticker: STICKER[res === 'V' ? 'vitoria' : res === 'D' ? 'derrota' : 'susto'][0], replies: [chip(res === 'D' ? '😩 Nem fala' : '🔥 Foi demais', res === 'D' ? 'Nem fala, tô sofrendo ainda' : 'Foi demais, quero mais!', 2)], onSend: () => { s.counters[`spont-after-${lastM.id}-${p.id}`] = 1; } });
    }
    if (isRival(p.clubId, my) && lastM && lastSince < 36 * HOUR && resultOf(lastM, my) === 'D' && !s.counters[`spont-after-${lastM.id}-${p.id}`]) {
      out.push({ w: 6, p, lines: ['e o jogo de ontem, hein? 🤡'], sticker: STICKER.zoa[0], replies: [{ label: '😤 Rebater', action: 'zoa:rebater' }, { label: '😅 Levar na esportiva', action: 'zoa:paz' }], onSend: () => { s.counters[`spont-after-${lastM.id}-${p.id}`] = 1; } });
    }
    if (p.role === 'rival' && workday) out.push({ w: 1.5, p, lines: [RIVAL_LINES[day % RIVAL_LINES.length]], replies: [{ label: '😤 Rebater', action: 'zoa:rebater' }, { label: '😅 Levar na esportiva', action: 'zoa:paz' }] });
    // 6) trabalho
    if (s.job && p.role === 'colega' && workday && hour >= 9 && hour <= 17) {
      const grupo = s.phone.chats.find((c) => c.id === 'trampo');
      out.push({ w: 4, p, lines: [COLLEAGUE_LINES[(day + p.name.length) % COLLEAGUE_LINES.length]], chat: grupo && R(s).chance(0.5) ? grupo : undefined, replies: [chip('😂 Verdade', 'Kkkkk verdade, tá osso', 2), chip('🍽️ Bora almoçar', 'Bora almoçar junto! 12h30?', 2)] });
    }
    // 7) você viajou
    if (away && (p.role === 'amigo' || partner || elder) && !s.counters[`spont-trip-${s.location.cityId}-${p.id}`]) {
      const city = cityById(s.location.cityId).name;
      out.push({ w: 4, p, lines: [`E aí, como tá aí em ${city}? Manda foto! 📸`], replies: [chip('📸 Já mando', 'Já mando as fotos! Tá demais aqui', 2), chip('😅 Tô correndo', 'Tô na correria, depois mando', 1)], onSend: () => { s.counters[`spont-trip-${s.location.cityId}-${p.id}`] = 1; } });
    }
    void mood; void clamp;
  }
  return out;
}

/** A cada hora cheia: talvez alguém puxe assunto com você. */
export function spontHour(s: GameState, hourStart: number) {
  const ph = s.phone;
  const day = Math.floor(hourStart / DAY);
  if (!ph.spont || ph.spont.day !== day) ph.spont = { day, n: 0, last: ph.spont?.last };
  if (!canSpont(s, hourStart)) return;
  const r = R(s);
  const wd = weekday(hourStart);
  const hour = hourOf(hourStart);
  const base = ((wd === 0 || wd === 6 ? 0.2 : 0.13) + (hour >= 19 && hour <= 21 ? 0.05 : 0)) * freqMult(s);
  if (nudges(s, hourStart)) return;
  if (!r.chance(base)) return;
  const list = candidates(s, hourStart).filter((c) => c.lines.every((l) => !wasSent(s, c.p, l)));
  if (!list.length) return;
  let roll = r.next() * list.reduce((a, c) => a + c.w, 0);
  let pick = list[list.length - 1];
  for (const c of list) { roll -= c.w; if (roll <= 0) { pick = c; break; } }
  const { p } = pick;
  const resenha = s.phone.chats.find((c) => c.id === 'resenha');
  const inGroup = !pick.chat && pick.w <= 3 && p.clubId === s.character.clubId && resenha && chatMembers(s, resenha).includes(p.id) && r.chance(0.4);
  const chat = pick.chat ?? (inGroup ? resenha! : chatForPerson(s, p.id));
  sendFrom(s, chat, p, pick.lines, { replies: pick.replies, sticker: pick.sticker });
  pick.onSend?.();
  markSpont(s, hourStart);
}

// ---------- Cobrança quando você some (rara, só gente bem próxima) ----------

const NUDGE_PARTNER = ['ei, sumiu? 🥺', 'tá corrido aí? me dá um sinal quando puder ❤️', 'saudade de falar com você 😘'];
const NUDGE_CLOSE = ['tá tudo bem? sumiu 🙏', 'quando puder me responde, tá?', 'opa, tá vivo? kkk sem pressa'];

/**
 * Raramente alguém bem próximo pergunta se está tudo bem. No máximo uma cobrança por
 * pessoa a cada vários dias, uma por vez, nunca em sequência, nunca de madrugada.
 * Retorna true se mandou (conta como a mensagem espontânea da hora).
 */
function nudges(s: GameState, hourStart: number): boolean {
  const days = FREQ[freqOf(s)].nudgeDays;
  if (!days || !canSpont(s, hourStart)) return false;
  const r = R(s);
  for (const chat of s.phone.chats) {
    if (chat.kind !== 'pessoa' || !chat.personId) continue;
    const p = s.people.find((x) => x.id === chat.personId);
    const last = chat.messages[chat.messages.length - 1];
    if (!p || !last || last.from !== p.id) continue;
    const t = ensureTalk(s, p.id);
    const partner = p.role === 'parceiro';
    const close = partner || ((ELDER.includes(p.role) || p.role === 'amigo' || p.role === 'irmao') && p.affinity >= 75);
    if (!close) continue;
    const age = hourStart - last.t;
    if (age < 20 * HOUR || age > 60 * HOUR) continue; // dá tempo de você ver e responder
    if (t.nudged === last.id) continue; // só uma por mensagem sem resposta
    if (hourStart - (t.lastNudge ?? -Infinity) < days * DAY) continue;
    if (availability(s, p.id) === 'dormindo' || (t.angryUntil ?? 0) > s.now) continue;
    if (!r.chance(0.12)) continue;
    const lines = (partner ? NUDGE_PARTNER : NUDGE_CLOSE).filter((l) => !wasSent(s, p, l));
    if (!lines.length) continue; // já usou todas: não repete
    t.lastNudge = hourStart;
    sendFrom(s, chat, p, [r.pick(lines)], { audio: false });
    t.nudged = chat.messages[chat.messages.length - 1].id; // a cobrança não é cobrada de novo
    markSpont(s, hourStart);
    return true;
  }
  return false;
}

// ---------- Jogo ao vivo: a galera reage aos lances ----------

const GOAL_MINE = ['GOOOOOOL!!!! 🔥🔥', 'VAAAAAAI!!!! 🙌', 'É DO NOSSO TIME!!!', 'PRA CIMAAAA', 'GOLAÇO!!! ⚽', 'ISSO AÍÍÍ'];
const GOAL_AGAINST = ['não acredito... 🤦', 'que frango 😤', 'marcação lamentável', 'calma, ainda dá tempo!', 'pqp, de novo isso?', 'esse técnico não aprende'];
const RED_MINE = ['expulso?? não pode ser 🤬', 'ai ai ai, ficamos com um a menos 😰', 'vermelho?! juiz tá louco'];
const RED_THEIRS = ['eita, expulsaram! 🟥 agora vai', 'um a mais! aproveita!!', 'bem feito 😂 agora é nosso'];

/** A cada passo do relógio: lances do jogo ao vivo viram mensagens no Resenha. */
export function liveReactions(s: GameState, t0: number, t1: number) {
  const f = liveFixture(s);
  if (!f?.live) return;
  const my = s.character.clubId;
  const e0 = (t0 - f.kickoff) / MIN;
  const e1 = (t1 - f.kickoff) / MIN;
  const key = `live-msgs-${f.id}`;
  const r = R(s);
  const resenha = s.phone.chats.find((c) => c.id === 'resenha');
  const fans = (resenha ? chatMembers(s, resenha) : s.people.filter((p) => p.clubId === my && p.role === 'amigo').map((p) => p.id))
    .map((id) => s.people.find((p) => p.id === id)!).filter((p) => p && p.clubId === my && availability(s, p.id) !== 'dormindo');
  const opp = f.home === my ? f.away : f.home;
  const rivals = s.people.filter((p) => p.clubId === opp || (p.role === 'rival' && isRival(p.clubId, my)));
  for (const it of f.live.feed) {
    if (it.at <= e0 || it.at > e1 || (s.counters[key] ?? 0) >= FREQ[freqOf(s)].live) continue;
    const mine = it.side ? (it.side === 'home' ? f.home : f.away) === my : false;
    const room = (p: Person) => resenha && chatMembers(s, resenha).includes(p.id) ? resenha : chatForPerson(s, p.id);
    const post = (p: Person, text: string, extra: Parameters<typeof sendFrom>[4] = {}) => { sendFrom(s, room(p), p, [text], { audio: false, ...extra }); s.counters[key] = (s.counters[key] ?? 0) + 1; };
    if ((it.kind === 'gol' || it.kind === 'penalti') && fans.length) {
      const score = it.score ? `${clubById(f.home).short} ${it.score[0]} x ${it.score[1]} ${clubById(f.away).short}` : '';
      if (mine) {
        const n = Math.min(fans.length, r.chance(0.4) ? 2 : 1);
        [...fans].sort(() => r.next() - 0.5).slice(0, n).forEach((p, i) => post(p, i === 0 && it.player ? `É DO ${it.player.split(' ').slice(-1)[0].toUpperCase()}!!! ${r.pick(GOAL_MINE)}` : r.pick(GOAL_MINE), { sticker: r.chance(0.35) ? '🔥' : undefined }));
      } else {
        post(r.pick(fans), r.pick(GOAL_AGAINST), { sticker: r.chance(0.3) ? '😭' : undefined });
        const riv = rivals[0];
        if (riv && r.chance(0.7)) sendFrom(s, chatForPerson(s, riv.id), riv, [`${score} 🤡🤡`], { audio: false, replies: [{ label: '😤 Rebater', action: 'zoa:rebater' }, { label: '😅 Levar na esportiva', action: 'zoa:paz' }] });
      }
    } else if (it.kind === 'vermelho' && fans.length) post(r.pick(fans), r.pick(mine ? RED_MINE : RED_THEIRS));
    else if (it.kind === 'intervalo' && fans.length && r.chance(0.4)) {
      const [a, b] = it.score ?? [0, 0];
      const diff = f.home === my ? a - b : b - a;
      post(r.pick(fans), diff > 0 ? 'tá bom, mas não pode relaxar no segundo tempo' : diff < 0 ? 'time dormindo em campo 😴 acorda!' : 'jogo truncado, precisa de mais velocidade');
    }
  }
}


