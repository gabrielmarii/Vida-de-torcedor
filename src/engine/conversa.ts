// Chat livre do Resenha: você digita o que quiser e as pessoas do jogo
// respondem na hora, com "digitando…", horário e visto (✓ / ✓✓ / ✓✓ azul).
//
// O motor é 100% offline: entende a intenção da mensagem (convite, carinho,
// briga, pedido de folga, futebol...), responde no estilo de cada pessoa
// (papel, traço, time, afinidade, humor) e aplica as consequências de verdade
// (afinidade, romance, agenda, Pix, namoro, desempenho no trabalho).
//
// Uma IA externa pode só reescrever o TEXTO da resposta (services/chatAI.ts).
// As decisões continuam sendo do motor, para a IA não "furar" as regras do jogo.

import { CLUBS, clubById, isRival } from '../data/clubs';
import { FIRST_F, FIRST_M, LAST, PERSON_EMOJI_F, PERSON_EMOJI_M } from '../data/names';
import { cityById } from '../data/cities';
import { advanceRelationship, breakUp } from './actions';
import { earn } from './finance';
import { acceptChance, hangoutById, nameList, overlapsWork } from './hangouts';
import { compLabel, standings } from './league';
import { isFamily, roleLabel, shortName } from './people';
import { addMoment, answerInvite, chatForPerson, chatMembers, incomingInvite, pushMsg, scheduleInvite } from './phone';
import { hashSeed } from './rng';
import { birthdaysOn } from './social';
import { DAY, HOUR, MIN, WEEKDAYS, ageAt, dayKey, fmtTime, fmtWeekdayDate, hourOf, startOfDay, weekday } from './time';
import { askPromotion, askRaise, fire, requestDayOff, shiftOn } from './work';
import type { Boss, Chat, ChatMedia, ChatPending, Fixture, GameState, HangoutKind, Invite, Person, TalkState } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { addIOwe, closeLines, friendLevel, isFriendly, loanLimit, payDebt, peekBond, tryCollect } from './friends';
import { awayOn } from './mundialCrew';
import { FOLLOW_UP, LATE_OPENERS, STICKER, detectTopics, shape, styleOf } from './chatStyle';

export interface Res { ok: boolean; msg: string }

/** Quem responde: id de pessoa ou o chefe. */
export type Who = string;
export const BOSS = 'chefe';

// ---------- Estado ----------

export function ensureTalk(s: GameState, who: Who): TalkState {
  const ph = s.phone;
  if (!ph.talk) ph.talk = {};
  if (!ph.pending) ph.pending = [];
  if (!ph.talk[who]) ph.talk[who] = { mood: 0, count: 0 };
  return ph.talk[who];
}

/** Cria (ou troca) o chefe quando você tem emprego e mantém a conversa com ele. */
export function ensureBoss(s: GameState): Boss | undefined {
  const j = s.job;
  if (!j) return s.phone.boss;
  if (s.phone.boss && s.phone.boss.company === j.company) return s.phone.boss;
  const r = R(s);
  const gender: 'm' | 'f' = r.chance(0.55) ? 'm' : 'f';
  s.phone.boss = {
    name: `${r.pick(gender === 'm' ? FIRST_M : FIRST_F)} ${r.pick(LAST)}`, gender,
    emoji: r.pick(gender === 'm' ? PERSON_EMOJI_M : PERSON_EMOJI_F), clubId: r.pick(CLUBS).id, company: j.company, mood: 5,
  };
  const old = s.phone.chats.find((c) => c.id === BOSS);
  if (old) { old.messages = []; old.unread = 0; }
  delete s.phone.talk?.[BOSS];
  return s.phone.boss;
}

export function syncBossChat(s: GameState) {
  if (!s.job) return;
  const b = ensureBoss(s);
  if (!b) return;
  let c = s.phone.chats.find((x) => x.id === BOSS);
  const title = `${b.name} (${b.gender === 'f' ? 'chefe' : 'chefe'})`;
  if (!c) {
    c = { id: BOSS, kind: 'pessoa', title, emoji: b.emoji, messages: [], unread: 0, updatedAt: s.now };
    s.phone.chats.push(c);
    pushMsg(s, c, BOSS, `Bom dia, ${s.character.firstName}! Esse é meu número. Qualquer coisa do trabalho (folga, atraso, atestado) me avisa por aqui.`);
  } else { c.title = title; c.emoji = b.emoji; }
}

// ---------- Texto ----------

/** minúsculas, sem acento, sem pontuação repetida e letras esticadas ("oiiii" → "oi"). */
export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/([a-z])\1{2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export type Intent =
  | 'saudacao' | 'comovai' | 'risada' | 'carinho' | 'insulto' | 'desculpa' | 'obrigado' | 'futebol' | 'proximo' | 'provoca'
  | 'convite' | 'sim' | 'nao' | 'namoro' | 'casar' | 'terminar' | 'dinheiro' | 'fazendo' | 'noticia' | 'parabens'
  | 'divida' | 'folga' | 'aumento' | 'promocao' | 'atraso' | 'doente' | 'tchau';

export interface When { start: number; hasDay: boolean; hasTime: boolean }

export interface Analysis {
  n: string;
  intents: Set<Intent>;
  kind?: HangoutKind;
  when?: When;
  amount?: number;
  question: boolean;
  /** pessoas citadas pelo nome (grupos) */
  mentions: string[];
}

const RX: [Intent, RegExp][] = [
  ['saudacao', /^(oi|ola|opa|eai|e ai|eae|fala|salve|hey|alo|bom dia|boa tarde|boa noite|benca|bença|beleza|blz)\b|\b(bom dia|boa tarde|boa noite)\b/],
  ['comovai', /(tudo bem|tudo bom|tudo certo|tudo joia|como (vc|voce|ce|tu|cê) (ta|esta|vai|anda)|como vai|como estao|como esta|como (vc|voce) ta|beleza\?|blz\?|suave\?|tranquilo\?|de boa\?|como foi (o|seu) dia|e ai\?$)/],
  ['carinho', /(te amo|amo (voce|vc|tu)|saudade|lind[oa]|gat[oa]\b|gostos[oa]|beijo|bjs|\bbj\b|meu amor|\bamor\b|\bmo\b|apaixonad|princesa|gosto (muito )?de (voce|vc|tu)|gostei de (voce|vc)|fofo|fofa|(voce|vc) e demais|maravilhos|te adoro|adoro (voce|vc)|melhor (amigo|amiga|mae|pai)|orgulho de (voce|vc))/],
  ['insulto', /(idiota|\bburr[oa]\b|otari[oa]|imbecil|babaca|\blixo\b|ridicul|vai se f|\bvsf\b|vtnc|\bfdp\b|filh[oa] da puta|desgracad|cala (a )?boca|\bodeio\b|te odeio|palhac[oa]|\btrouxa\b|inutil|nojent|\bcorno\b|arrombad|cuzao|retardad|vagabund|mal ?educad|(voce|vc|tu) e (um|uma) (merda|bost))/],
  ['desculpa', /(desculpa|desculpe|foi mal|perdao|me perdoa|sinto muito|nao foi minha intencao|errei|vacilei|pisei na bola)/],
  ['obrigado', /(obrigad|valeu|\bvlw\b|brigad|agradeco|\btmj\b)/],
  ['proximo', /(quando (o \w+ )?(joga|e o jogo|tem jogo)|proximo jogo|que horas (e|eh|vai ser|vai ter) o jogo|joga quando|jogo de hoje|tem jogo (hoje|amanha)|vai passar onde|onde passa o jogo)/],
  ['provoca', /(time pequeno|timinho|fregues|\bchora\b|chorao|cheirinho|rebaixa|segunda divisao|sem mundial|nao tem mundial|apanhou|tomou de|\bvice\b|cade o|piada|varzea|time de varzea|rebaixado|freguesia)/],
  ['futebol', /(\bjogo\b|\bgol\b|golaco|\btime\b|tabela|campeonato|brasileirao|libertadores|\bcopa\b|tecnico|escalacao|vitoria|derrota|empate|classico|rodada|estadio|ingresso|torcida|camisa|zagueiro|atacante|goleiro|\bjuiz\b|arbitr|\bvar\b|titular|reserva|lateral|meia|artilheiro|sul-americana|mundial|paulistao|estadual|futebol)/],
  ['namoro', /(namora comigo|quer namorar|vamos namorar|bora namorar|ser minha namorada|ser meu namorado|namorar comigo|pedido de namoro|ficar comigo|quer ficar comigo)/],
  ['casar', /(casa comigo|quer casar|vamos casar|casar comigo|quer noivar|vamos noivar)/],
  ['terminar', /(quero terminar|vamos terminar|terminar (com voce|com vc|o namoro|tudo)|\bterminar\b|acabou (tudo|a gente|entre nos|o namoro|pra mim)|nao quero mais (voce|vc|ficar com)|vamos dar um tempo|dar um tempo|quero me separar|separar)/],
  ['divida', /(te pago|vou te pagar|te devolvo|devolvendo|devolver|toma o pix|paguei (voce|vc)|quitar|quitando|acertar (com (voce|vc)|a conta|nossa conta)|me paga|me devolve|cade (o|meu) (dinheiro|pix|grana)|ta me devendo|me deve|me devendo)/],
  ['dinheiro', /(empresta|emprestar|emprestimo|me arruma|me ajuda com (uma )?grana|me manda um pix|manda um pix|pix pra mim|\bgrana\b|dinheiro|to liso|to duro|to sem grana|quebrad[oa]|me ajuda com \d+)/],
  ['fazendo', /(fazendo o que|o que (vc|voce|tu|ce) (ta|esta|tá) fazendo|ta fazendo o que|\bta onde\b|onde (vc|voce|tu) (ta|esta)|ta ocupad|ta livre|ta em casa|faz o que|qual a boa|que (vc|voce) ta fazendo|o que (vc|voce) faz)/],
  ['noticia', /(noticia|viu que|contrat|reforco|demitiu|tecnico novo|saiu do time|vendeu|mercado da bola|lesionad|machucou)/],
  ['parabens', /(parabens|feliz aniversario|feliz niver|\bniver\b)/],
  ['folga', /(folga|day off|faltar|nao vou (poder )?trabalhar|nao vou (ir )?(no|ao|pro) trabalho|dispensa|me liberar|liberar (amanha|hoje|sexta|sabado)|sair mais cedo|emendar)/],
  ['aumento', /(aumento|salario|reajuste|ganhar mais)/],
  ['promocao', /(promocao|promover|promovid|subir de cargo|crescer na empresa|plano de carreira)/],
  ['atraso', /(atrasad|atrasar|\batraso\b|chegar tarde|vou demorar|transito|onibus quebrou|perdi o onibus)/],
  ['doente', /(doente|passando mal|febre|gripe|gripad|atestado|medico|hospital|dor de|vomit|virose)/],
  ['tchau', /(tchau|\bflw\b|ate mais|ate amanha|\bfui\b|vou dormir|\bxau\b|ate logo|boa noite,? (vou|to indo))/],
  ['sim', /^(sim|s|bora|vamos|vamo|fechou|fechado|claro|ok|okay|beleza|blz|pode ser|topo|to dentro|com certeza|demorou|partiu|isso|aham|uhum|quero|vou sim|vou|confirmado|combinado|tranquilo|de boa|show|top|massa|dale|bora sim|sim sim|pode|pode sim|aceito)\b/],
  ['nao', /^(nao|n|nem|negativo|nao da|nao vai dar|nao posso|nao rola|nao vou|passo|hoje nao|dessa vez nao|melhor nao|to fora|nao quero)\b/],
];

const INVITE_WORD = /\b(bora|vamos|vamo|partiu|topa|quer ir|vai querer|que tal|cola|colar|chama|marcar|marca|combinar|fazer um|fazer uma|rolar um|rolar uma)\b/;

const KIND_RX: [HangoutKind, RegExp][] = [
  ['happy-hour', /happy ?hour/],
  ['churrasco', /churras/],
  ['pelada', /(pelada|society|bater uma bola|jogar bola|\bfut\b|futebolzinho|racha)/],
  ['jogo-casa', /((ver|assistir|acompanhar) (o |a )?(jogo|partida|clássico|classico|final)|jogo (aqui|la) em casa|ver o \w+ jogar)/],
  ['cinema', /(cinema|cineminha|\bfilme\b)/],
  ['jantar', /(jantar|\bjanta\b|restaurante|pizza|hamburguer|rodizio|sushi|lanche)/],
  ['videogame', /(videogame|video game|fifa|playstation|ps5|campeonato de (game|jogo))/],
  ['sitio', /(sitio|chacara|pescaria|pescar|acampar|acampamento)/],
  ['boliche', /(boliche|boliche)/],
  ['jogos', /(noite de jogos|baralho|truco|jogar (um )?(play|game|truco|baralho))/],
  ['show', /(\bshow\b|balada|festa)/],
  ['karaoke', /karaoke/],
  ['parque', /(parque|caminhada|passear|passeio|pedalar)/],
  ['almoco-familia', /(almoco|almocar)/],
  ['bar', /(\bbar\b|cerveja|breja|gelada|boteco|chopp|chope|beber|\bbeer\b)/],
];

const WD = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

function defaultHour(kind?: HangoutKind) {
  if (kind === 'churrasco' || kind === 'parque') return 13;
  if (kind === 'almoco-familia') return 12;
  if (kind === 'pelada') return 19;
  if (kind === 'happy-hour') return 18.5;
  return 20;
}

/** Entende "hoje", "amanhã", "sábado", "às 20h", "8 da noite"... */
export function parseWhen(s: GameState, n: string, kind?: HangoutKind): When | undefined {
  const today = startOfDay(s.now);
  let day: number | null = null;
  if (/depois de amanha/.test(n)) day = today + 2 * DAY;
  else if (/\bamanha\b/.test(n)) day = today + DAY;
  else if (/\bhoje\b|\bagora\b|\bja\b/.test(n)) day = today;
  else if (/(fim de semana|fds|final de semana)/.test(n)) day = today + (((6 - weekday(s.now)) + 7) % 7) * DAY;
  else {
    for (let i = 0; i < 7; i++) {
      if (new RegExp(`\\b${WD[i]}\\b`).test(n)) {
        let diff = (i - weekday(s.now) + 7) % 7;
        if (/que vem|proxim/.test(n) && diff === 0) diff = 7;
        day = today + diff * DAY;
        break;
      }
    }
  }
  let hour: number | null = null;
  const m = n.match(/\b(?:as|às|a partir das|umas|lá pelas|la pelas)?\s*(\d{1,2})\s*(?:h|:|hrs?|horas)\s*(\d{2})?\b/) ?? n.match(/\bas (\d{1,2})\b/);
  if (m) {
    hour = Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
    if (/(da noite|a noite|de noite|da tarde)/.test(n) && hour < 12) hour += 12;
  } else if (/meio dia|meio-dia/.test(n)) hour = 12;
  else if (/(a noite|de noite|hoje a noite|noitinha)/.test(n)) hour = 20;
  else if (/(a tarde|de tarde|tardezinha)/.test(n)) hour = 15;
  else if (/(de manha|cedo)/.test(n)) hour = 9;
  if (hour !== null && (hour < 0 || hour >= 24)) hour = null;
  if (day === null && hour === null) return undefined;
  const h = hour ?? defaultHour(kind);
  let start = (day ?? today) + Math.round(h * 60) * MIN;
  if (day === null && start <= s.now + 30 * MIN) start += DAY;
  return { start, hasDay: day !== null, hasTime: hour !== null };
}

export function analyze(s: GameState, text: string, members: string[] = []): Analysis {
  const n = normalize(text);
  const intents = new Set<Intent>();
  for (const [id, rx] of RX) if (rx.test(n)) intents.add(id);
  if (/k{3,}|(ha){2,}|\brs\b|😂|🤣/i.test(text)) intents.add('risada');
  if (/[❤️😍😘🥰💕💘]/u.test(text)) intents.add('carinho');
  // palavrões leves só ofendem quando são dirigidos à pessoa
  if (/(merda|porra|caralho|bosta)/.test(n) && /\b(voce|vc|tu|seu|sua)\b/.test(n)) intents.add('insulto');
  // clube citado pelo nome também é papo de futebol
  for (const c of CLUBS) if (n.includes(normalize(c.name))) { intents.add('futebol'); break; }
  let kind: HangoutKind | undefined;
  for (const [k, rx] of KIND_RX) if (rx.test(n)) { kind = k; break; }
  const when = parseWhen(s, n, kind);
  const question = /\?\s*$/.test(text.trim()) || /\b(sera|qual|quando|onde|quem|como|por que|porque|quanto)\b/.test(n);
  if ((INVITE_WORD.test(n) && (kind || when)) || (kind && (when || question))) intents.add('convite');
  if (kind === 'jogo-casa' && intents.has('proximo') && !INVITE_WORD.test(n)) intents.delete('convite');
  const am = n.match(/(?:r\$\s*)?\b(\d{2,5})(?:,\d{2})?\s*(?:reais|conto|pila|mangos|real)?\b/);
  const amount = am && intents.has('dinheiro') ? Number(am[1]) : undefined;
  const mentions: string[] = [];
  for (const id of members) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const names = [p.name.split(' ')[0], p.nickname?.trim()].filter(Boolean).map((x) => normalize(x!));
    if (names.some((x) => x.length >= 2 && new RegExp(`\\b${x}\\b`).test(n))) mentions.push(id);
  }
  return { n, intents, kind, when, amount, question, mentions };
}

// ---------- Personalidade e humor ----------

type Tone = 'familia' | 'parceiro' | 'amigo' | 'rival' | 'chefe';

function personOf(s: GameState, who: Who) { return s.people.find((p) => p.id === who); }

function toneOf(s: GameState, who: Who): Tone {
  if (who === BOSS) return 'chefe';
  const p = personOf(s, who);
  if (!p) return 'amigo';
  if (p.role === 'parceiro') return 'parceiro';
  if (['mae', 'pai', 'avo', 'tio'].includes(p.role)) return 'familia';
  if (p.role === 'rival') return 'rival';
  return 'amigo';
}

function displayName(s: GameState, who: Who) {
  if (who === BOSS) return s.phone.boss?.name.split(' ')[0] ?? 'Chefe';
  return shortName(personOf(s, who)) || 'Alguém';
}

/** Como a pessoa chama você. */
function vocative(s: GameState, who: Who) {
  const me = s.character;
  const tone = toneOf(s, who);
  const p = personOf(s, who);
  if (tone === 'familia') return p?.role === 'tio' ? (me.gender === 'f' ? 'sobrinha' : 'sobrinho') : me.gender === 'f' ? 'minha filha' : 'meu filho';
  if (tone === 'parceiro') return 'amor';
  if (tone === 'chefe') return me.firstName;
  return me.firstName;
}

/** Último jogo e próximo jogo de um clube. */
function lastMatch(s: GameState, clubId: string): Fixture | undefined {
  let best: Fixture | undefined;
  for (const f of s.league.fixtures) if (f.played && (f.home === clubId || f.away === clubId) && (!best || f.kickoff > best.kickoff)) best = f;
  return best;
}
function nextMatch(s: GameState, clubId: string): Fixture | undefined {
  let best: Fixture | undefined;
  for (const f of s.league.fixtures) if (!f.played && f.kickoff > s.now - 2 * HOUR && (f.home === clubId || f.away === clubId) && (!best || f.kickoff < best.kickoff)) best = f;
  return best;
}
function resultFor(f: Fixture, clubId: string): 'V' | 'E' | 'D' {
  const mine = f.home === clubId ? f.hg : f.ag;
  const other = f.home === clubId ? f.ag : f.hg;
  if (f.pens && mine === other) return (f.home === clubId ? f.pens[0] > f.pens[1] : f.pens[1] > f.pens[0]) ? 'V' : 'D';
  return mine > other ? 'V' : mine < other ? 'D' : 'E';
}
const scoreLine = (f: Fixture) => `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`;
function position(s: GameState, clubId: string) {
  const a = standings(s.league, 'brasileirao');
  const i = a.findIndex((r) => r.clubId === clubId);
  if (i >= 0 && a[i].p > 0) return { pos: i + 1, pts: a[i].pts, div: 'A' as const };
  const b = standings(s.league, 'serie-b');
  const j = b.findIndex((r) => r.clubId === clubId);
  if (j >= 0 && b[j].p > 0) return { pos: j + 1, pts: b[j].pts, div: 'B' as const };
  return null;
}

function clubOf(s: GameState, who: Who) {
  if (who === BOSS) return s.phone.boss?.clubId ?? s.character.clubId;
  return personOf(s, who)?.clubId ?? s.character.clubId;
}

export interface Mood { score: number; label: string; emoji: string; angry: boolean }

/** Humor atual da pessoa: conversa recente + resultado do time dela + aniversário. */
export function personMood(s: GameState, who: Who): Mood {
  const t = ensureTalk(s, who);
  let score = t.mood;
  const club = clubOf(s, who);
  const lm = lastMatch(s, club);
  if (lm && s.now - lm.kickoff < 36 * HOUR) { const r = resultFor(lm, club); score += r === 'V' ? 14 : r === 'D' ? -14 : 0; }
  const p = personOf(s, who);
  if (p && birthdaysOn(s, s.now).some((b) => b.name === p.name)) score += 20;
  if (who === BOSS) score += s.phone.boss?.mood ?? 0;
  const angry = (t.angryUntil ?? 0) > s.now;
  if (angry) return { score: Math.min(score, -30), label: 'chateado(a) com você', emoji: '😠', angry };
  if (score >= 25) return { score, label: 'animado(a)', emoji: '🤩', angry };
  if (score >= 8) return { score, label: 'de bom humor', emoji: '😄', angry };
  if (score > -8) return { score, label: 'normal', emoji: '🙂', angry };
  if (score > -25) return { score, label: 'meio pra baixo', emoji: '😕', angry };
  return { score, label: 'chateado(a)', emoji: '😞', angry };
}

/** Acordado e disponível? Define o "online" e o atraso das respostas. */
export function availability(s: GameState, who: Who): 'online' | 'ocupado' | 'dormindo' {
  const h = hourOf(s.now);
  const p = personOf(s, who);
  const elder = p && ['mae', 'pai', 'avo', 'tio'].includes(p.role);
  if (h < 7 || (elder && h >= 23) || (h >= 1 && h < 7)) return 'dormindo';
  if (who === BOSS) {
    const j = s.job;
    if (j && shiftOn(j, s.now) && h >= 8 && h < 19) return 'online';
    return h >= 22 ? 'dormindo' : 'ocupado';
  }
  const wd = weekday(s.now);
  if (p && !elder && p.role !== 'parceiro' && wd >= 1 && wd <= 5 && h >= 9 && h < 18) return 'ocupado';
  return 'online';
}

// ---------- Afinidade ----------

/** Ganhos positivos contam uma vez por dia por assunto (evita "farmar" afinidade). */
function bond(s: GameState, who: Who, delta: number, key: string) {
  if (who === BOSS) { const b = s.phone.boss; if (b) b.mood = clamp(b.mood + delta, -50, 50); return; }
  const p = personOf(s, who);
  if (!p) return;
  if (delta > 0) {
    const k = `chat-${key}-${who}`;
    const day = Math.floor(s.now / DAY);
    if (s.counters[k] === day) delta = Math.min(delta, 0.3);
    s.counters[k] = day;
  }
  p.affinity = clamp(p.affinity + delta);
  p.lastContact = s.now;
}

function romance(s: GameState, who: Who, delta: number) {
  const p = personOf(s, who);
  if (!p || (p.role !== 'parceiro' && p.romance <= 0)) return;
  const k = `chat-rom-${who}`;
  const day = Math.floor(s.now / DAY);
  if (delta > 0 && s.counters[k] === day) delta = Math.min(delta, 0.5);
  s.counters[k] = day;
  p.romance = clamp(p.romance + delta);
}

// ---------- Envio ----------

/** Quem vai responder sua mensagem nesta conversa. */
function responders(s: GameState, chat: Chat, a: Analysis): Who[] {
  if (chat.id === BOSS) return s.job ? [BOSS] : [];
  const members = chatMembers(s, chat);
  if (chat.kind === 'pessoa') return members;
  const r = R(s);
  if (a.intents.has('convite')) return members.slice(0, 6);
  const out = [...a.mentions];
  const pool = members.filter((id) => !out.includes(id)).sort((x, y) => (personOf(s, y)?.affinity ?? 0) - (personOf(s, x)?.affinity ?? 0));
  const want = Math.max(1, Math.min(pool.length, a.intents.has('provoca') || a.intents.has('futebol') ? 3 : 2));
  while (out.length < want && pool.length) {
    const i = r.chance(0.6) ? 0 : r.int(0, pool.length - 1);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

const NEVER = Number.MAX_SAFE_INTEGER;

export function wakeTime(s: GameState) {
  const today = startOfDay(s.now);
  const h = hourOf(s.now);
  return (h >= 7 ? today + DAY : today) + 7 * HOUR + 30 * MIN;
}

function schedule(s: GameState, chat: Chat, who: Who, msgId: string, realNow: number, idx: number, a: Analysis): ChatPending {
  const r = R(s);
  const t = ensureTalk(s, who);
  const av = availability(s, who);
  const e: ChatPending = { id: uid(s, 'cp'), chatId: chat.id, who, msgIds: [msgId], sentAt: realNow, readAt: 0, typingAt: 0, due: 0 };
  const urgent = a.intents.has('desculpa') || a.intents.has('insulto') || a.intents.has('terminar');
  if (av === 'dormindo' && !(toneOf(s, who) === 'parceiro' && r.chance(0.25))) {
    e.readAt = e.typingAt = e.due = NEVER;
    e.dueGame = wakeTime(s) + r.int(0, 50) * MIN;
    return e;
  }
  if (av === 'ocupado' && !urgent && r.chance(who === BOSS ? 0.5 : 0.35)) {
    e.readAt = e.typingAt = e.due = NEVER;
    e.dueGame = s.now + r.int(15, who === BOSS ? 150 : 90) * MIN;
    return e;
  }
  const quick = toneOf(s, who) === 'parceiro' ? 0.6 : 1;
  e.readAt = realNow + Math.round((700 + r.int(200, 2000) + idx * 900) * quick);
  // viu e só responde mais tarde ("foi mal, só vi agora"), mais comum com gente menos próxima
  const p = personOf(s, who);
  const lateP = who === BOSS ? 0.06 : p ? (toneOf(s, who) === 'parceiro' ? 0.03 : p.affinity < 40 ? 0.14 : 0.07) : 0;
  if (!urgent && !a.intents.has('convite') && !a.intents.has('dinheiro') && !s.phone.invites.some((i) => i.status === 'pendente' && i.hostId === who) && chat.kind === 'pessoa' && r.chance(lateP)) {
    e.typingAt = e.due = NEVER;
    e.dueGame = s.now + r.int(25, 200) * MIN;
    e.late = true;
    return e;
  }
  if ((t.angryUntil ?? 0) > s.now && !a.intents.has('desculpa') && r.chance(0.45)) {
    e.ignore = true; // visualizou e não respondeu
    e.typingAt = e.due = e.readAt + 400;
    return e;
  }
  e.typingAt = e.readAt + r.int(400, 1300);
  e.due = e.typingAt + r.int(1300, 3400);
  return e;
}

/** Você digitou e mandou uma mensagem. As respostas chegam depois (deliverDue). */
export function sendText(s: GameState, chatId: string, raw: string, realNow: number, media?: ChatMedia): Res {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!text) return { ok: false, msg: '' };
  const chat = s.phone.chats.find((c) => c.id === chatId);
  if (!chat) return { ok: false, msg: 'Conversa não encontrada.' };
  ensureTalk(s, BOSS);
  const m = pushMsg(s, chat, 'me', text, { status: 'enviada', ...(media ? { media } : {}) });
  chat.unread = 0;
  const a = analyze(s, text, chatMembers(s, chat));
  const list = responders(s, chat, a);
  const pend = s.phone.pending!;
  list.forEach((who, i) => {
    // já ia responder: lê tudo junto e responde uma vez só (como gente de verdade)
    const open = pend.find((p) => p.chatId === chatId && p.who === who && !p.ignore && p.text === undefined && (p.dueGame || p.due > realNow));
    if (open) {
      open.msgIds.push(m.id);
      open.sentAt = realNow;
      if (!open.dueGame) {
        if (open.read) { open.typingAt = Math.max(open.typingAt, realNow + 600); open.due = Math.max(open.due, open.typingAt + 1500); }
      }
      return;
    }
    pend.push(schedule(s, chat, who, m.id, realNow, i, a));
  });
  if (!list.length) m.status = 'entregue';
  return { ok: true, msg: '' };
}

// ---------- Entrega ----------

export interface AIJob { chatId: string; msgId: string; who: Who; ctx: AIContext }
export interface DeliverOut { toasts: string[]; ai: AIJob[] }

function setStatus(s: GameState, e: ChatPending, status: 'entregue' | 'lida') {
  const chat = s.phone.chats.find((c) => c.id === e.chatId);
  if (!chat) return;
  for (const id of e.msgIds) {
    const m = chat.messages.find((x) => x.id === id);
    if (!m || m.status === 'lida') continue;
    if (status === 'lida' && chat.kind === 'grupo') {
      // no grupo, "lida" só quando todo mundo que vai responder já leu
      const others = (s.phone.pending ?? []).filter((p) => p !== e && p.chatId === e.chatId && p.msgIds.includes(id) && !p.read);
      if (others.length) { m.status = 'entregue'; continue; }
    }
    m.status = status;
  }
}

/** Há algo para atualizar agora? (evita recriar o estado à toa) */
export function needsChatUpdate(s: GameState, realNow: number) {
  for (const e of s.phone?.pending ?? []) {
    if (e.dueGame) { if (!e.delivered || (!e.read && e.readAt < NEVER && realNow >= e.readAt)) return true; continue; }
    if (!e.delivered && realNow >= e.sentAt + 500) return true;
    if (!e.read && realNow >= e.readAt) return true;
    if (realNow >= e.due) return true;
  }
  return false;
}

/** Chamado pela interface a cada ~300 ms com o relógio real. */
export function deliverDue(s: GameState, realNow: number, aiOn = false): DeliverOut {
  const out: DeliverOut = { toasts: [], ai: [] };
  const pend = s.phone.pending ?? [];
  for (const e of [...pend]) {
    if (!e.delivered && (e.dueGame || realNow >= e.sentAt + 500)) { e.delivered = true; setStatus(s, e, 'entregue'); }
    if (e.dueGame) {
      // viu na hora e responde depois: os tiques já ficam azuis
      if (!e.read && e.readAt < NEVER && realNow >= e.readAt) { e.read = true; setStatus(s, e, 'lida'); }
      continue;
    }
    if (!e.read && e.text === undefined && realNow >= e.readAt) { e.read = true; setStatus(s, e, 'lida'); }
    if (realNow < e.due) continue;
    pend.splice(pend.indexOf(e), 1);
    if (e.text !== undefined) { // mensagem seguinte da sequência (já pronta)
      const ch = s.phone.chats.find((x) => x.id === e.chatId);
      if (ch) pushMsg(s, ch, e.who, e.text, e.media ? { media: e.media } : {});
      continue;
    }
    if (e.ignore) { ensureTalk(s, e.who).lastSeen = s.now; continue; }
    const res = respond(s, e, aiOn, realNow);
    if (res.toast) out.toasts.push(res.toast);
    if (res.ai) out.ai.push(res.ai);
  }
  return out;
}

/** Respostas de quem estava dormindo/ocupado chegam no relógio do jogo. */
export function conversaStep(s: GameState) {
  const pend = s.phone.pending;
  if (pend?.length) {
    for (const e of [...pend]) {
      if (!e.dueGame || e.dueGame > s.now) continue;
      pend.splice(pend.indexOf(e), 1);
      if (e.text !== undefined) { // mensagem já pronta que só espera a pessoa acordar (presente, Pix)
        const ch = s.phone.chats.find((x) => x.id === e.chatId);
        if (ch) {
          const m = pushMsg(s, ch, e.who, e.text, e.media ? { media: e.media } : {});
          if (ch.messages.length && e.msgIds.length === 0 && ch.unread === 1) notify(s, `💬 ${displayName(s, e.who)}`, m.text.slice(0, 90), 'social');
        }
        continue;
      }
      e.read = true;
      setStatus(s, e, 'lida');
      const res = respond(s, e, false, undefined);
      const chat = s.phone.chats.find((c) => c.id === e.chatId);
      const last = chat?.messages[chat.messages.length - 1];
      if (last && last.from === e.who) notify(s, `💬 ${displayName(s, e.who)} respondeu`, last.text.slice(0, 90), 'social');
      if (res.toast) notify(s, 'Conversa', res.toast, 'social');
    }
  }
  // humor volta ao normal aos poucos; perguntas em aberto expiram
  const day = Math.floor(s.now / DAY);
  if (s.counters['talk-day'] !== day && s.phone.talk) {
    s.counters['talk-day'] = day;
    for (const t of Object.values(s.phone.talk)) {
      t.mood = Math.round(t.mood * 0.6);
      if (t.askedPlan && s.now - t.askedPlan.t > DAY) delete t.askedPlan;
      if (t.askedBreakup && s.now - t.askedBreakup > 6 * HOUR) delete t.askedBreakup;
    }
    if (s.phone.boss) s.phone.boss.mood = Math.round(s.phone.boss.mood * 0.85);
  }
}

// ---------- Presença (cabeçalho do chat) ----------

export function typingWho(s: GameState, chatId: string, realNow: number): Who[] {
  const out: Who[] = [];
  for (const e of s.phone?.pending ?? []) if (e.chatId === chatId && !e.dueGame && !e.ignore && realNow >= e.typingAt && realNow < e.due) out.push(e.who);
  const chat = s.phone?.chats.find((c) => c.id === chatId);
  for (const m of chat?.messages ?? []) if (m.ai && !out.includes(m.from)) out.push(m.from);
  return out;
}

export function presence(s: GameState, chat: Chat, realNow: number): string {
  const typing = typingWho(s, chat.id, realNow);
  if (chat.kind === 'grupo') {
    if (typing.length) return `${typing.map((w) => displayName(s, w)).join(', ')} ${typing.length > 1 ? 'estão' : 'está'} digitando…`;
    return '';
  }
  const who = chat.id === BOSS ? BOSS : chat.personId;
  if (!who) return '';
  if (typing.length) return (s.phone.pending ?? []).some((e) => e.chatId === chat.id && e.media?.kind === 'audio' && realNow >= e.typingAt && realNow < e.due) ? 'gravando áudio…' : 'digitando…';
  const av = availability(s, who);
  const recent = s.now - (ensureTalk(s, who).lastSeen ?? -Infinity) < 10 * MIN;
  if (av !== 'dormindo' && (recent || hashSeed(who, Math.floor(s.now / (20 * MIN))) % 3 !== 0 || (s.phone.pending ?? []).some((e) => e.chatId === chat.id && e.read && !e.dueGame))) return 'online';
  const seen = ensureTalk(s, who).lastSeen ?? (personOf(s, who)?.lastContact ?? s.now - 3 * HOUR);
  const base = Math.min(seen, s.now - 7 * MIN);
  const d = Math.floor((startOfDay(s.now) - startOfDay(base)) / DAY);
  return `visto por último ${d === 0 ? 'hoje' : d === 1 ? 'ontem' : fmtWeekdayDate(base)} às ${fmtTime(base)}`;
}

// ---------- Respostas ----------

interface Ctx {
  s: GameState;
  chat: Chat;
  who: Who;
  p?: Person;
  tone: Tone;
  a: Analysis;
  text: string;
  mood: Mood;
  lines: string[];
  toast?: string;
  /** o que aconteceu de concreto (vai para a IA manter a decisão) */
  facts: string[];
}

const pick = <T,>(s: GameState, arr: T[]) => R(s).pick(arr);

function byTone(c: Ctx, pools: Partial<Record<Tone, string[]>> & { amigo: string[] }) {
  return pick(c.s, pools[c.tone] ?? pools.amigo);
}

function say(c: Ctx, line: string) { c.lines.push(line); }

function traitSpice(c: Ctx, line: string) {
  const t = c.p?.trait;
  const r = R(c.s);
  if (t === 'Resenha boa' && r.chance(0.35) && !line.includes('kk')) return line + ' kkkk';
  if (t === 'Pavio curto' && r.chance(0.3)) return line.replace(/!+(\s*)$/, '.$1');
  return line;
}

function rememberTopics(s: GameState, who: Who, n: string) {
  if (who === BOSS) return;
  const t = ensureTalk(s, who);
  for (const tp of detectTopics(n)) {
    const list = (t.topics ??= []).filter((x) => x.k !== tp.k);
    list.push({ k: tp.k, t: s.now, txt: tp.label });
    t.topics = list.slice(-4);
  }
}

/** Figurinha que combina com o clima da conversa (ou nada). */
function stickerFor(c: Ctx): string | undefined {
  const { s, a, who } = c;
  const st = styleOf(s, c.p);
  if (who === BOSS || c.facts.length || !R(s).chance(st.sticker)) return undefined;
  const pk = (k: keyof typeof STICKER) => pick(s, STICKER[k]);
  if (a.intents.has('risada')) return pk('riso');
  if (a.intents.has('carinho')) return pk('carinho');
  if (a.intents.has('parabens')) return pk('festa');
  if (a.intents.has('provoca') || c.tone === 'rival') return pk('zoa');
  if (a.intents.has('obrigado') || a.intents.has('sim')) return pk('ok');
  const lm = lastMatch(s, clubOf(s, who));
  if (a.intents.has('futebol') && lm && s.now - lm.kickoff < 36 * HOUR) return pk(resultFor(lm, clubOf(s, who)) === 'V' ? 'vitoria' : resultFor(lm, clubOf(s, who)) === 'D' ? 'derrota' : 'susto');
  return undefined;
}

/** Só reage com emoji (sem escrever) quando a mensagem pede só isso. */
function reactionOnly(c: Ctx): string | undefined {
  const { a, s } = c;
  if (c.who === BOSS || c.facts.length || c.lines.length !== 1 || a.question) return undefined;
  const short = a.n.length <= 14;
  let emoji: string | undefined;
  if (a.intents.has('risada') && short) emoji = '😂';
  else if (a.intents.has('obrigado') && short) emoji = '👍';
  else if (a.intents.has('tchau') && c.tone === 'parceiro') emoji = '❤️';
  else if (a.intents.has('sim') && short && c.tone !== 'parceiro') emoji = '👍';
  else if (a.intents.has('carinho') && short && c.tone === 'familia') emoji = '❤️';
  return emoji && R(s).chance(0.45) ? emoji : undefined;
}

/** Empurra as mensagens seguintes de uma resposta como "digitando…" em sequência. */
function queueRest(c: Ctx, rest: ReturnType<typeof shape>, realNow: number, who: Who = c.who, start = realNow) {
  const s = c.s;
  let at = start;
  for (const m of rest) {
    at += m.gapMs;
    const typingAt = at;
    at += m.typeMs;
    s.phone.pending!.push({ id: uid(s, 'cp'), chatId: c.chat.id, who, msgIds: [], sentAt: realNow, delivered: true, read: true, readAt: realNow, typingAt, due: at, text: m.text, media: m.media });
  }
  return at;
}

const SIDE_COMMENTS: Record<'riso' | 'concorda' | 'neutro', string[]> = {
  riso: ['kkkkkkk', 'morri', 'kkkk esse aí', '😂😂', 'Kkkkkk'],
  concorda: ['verdade', 'é isso aí', 'concordo', 'falou tudo', 'exato'],
  neutro: ['hm', 'opa', 'tô de olho aqui 👀', 'sério?', 'só acompanhando'],
};

function respond(s: GameState, e: ChatPending, aiOn: boolean, realNow?: number): { toast?: string; ai?: AIJob } {
  const chat = s.phone.chats.find((x) => x.id === e.chatId);
  if (!chat) return {};
  const who = e.who;
  if (who !== BOSS && !personOf(s, who)) return {};
  const text = e.msgIds.map((id) => chat.messages.find((m) => m.id === id)?.text ?? '').join(' \n ');
  const a = analyze(s, text, chatMembers(s, chat));
  const c: Ctx = { s, chat, who, p: personOf(s, who), tone: toneOf(s, who), a, text, mood: personMood(s, who), lines: [], facts: [] };
  rememberTopics(s, who, a.n);
  const handled = who === BOSS ? bossReply(c) : personReply(c);
  if (!handled && !c.lines.length) fallback(c);
  const t = ensureTalk(s, who);
  t.count += 1;
  t.lastSeen = s.now;
  const r = R(s);
  if (e.late && c.lines.length) c.lines.unshift(pick(s, LATE_OPENERS));
  let ai: AIJob | undefined;
  if (aiOn && c.lines.length) {
    const offline = c.lines.map((l) => traitSpice(c, l));
    const m = pushMsg(s, chat, who, offline.join(' '), { ai: true });
    ai = { chatId: chat.id, msgId: m.id, who, ctx: aiContext(s, chat, who, offline.join(' '), c.facts) };
    return { toast: c.toast, ai };
  }
  const react = reactionOnly(c);
  if (react) {
    const mine = [...chat.messages].reverse().find((m) => m.from === 'me');
    if (mine) { mine.reaction = { by: who, emoji: react }; return { toast: c.toast }; }
  }
  const lines = c.lines.map((l) => traitSpice(c, l));
  const st = styleOf(s, c.p, who === BOSS);
  const out = shape(lines, st, r, { mood: c.mood.score, canAudio: who !== BOSS && !c.mood.angry && c.facts.length === 0, sticker: stickerFor(c) });
  if (!out.length) return { toast: c.toast };
  const [first, ...rest] = out;
  pushMsg(s, chat, who, first.text, first.media ? { media: first.media } : {});
  if (rest.length) {
    if (realNow === undefined) for (const m of rest) pushMsg(s, chat, who, m.text, m.media ? { media: m.media } : {});
    else queueRest(c, rest, realNow);
  }
  // no grupo, outra pessoa comenta em cima
  if (realNow !== undefined && chat.kind === 'grupo' && who !== BOSS && r.chance(0.32)) {
    const busy = new Set((s.phone.pending ?? []).filter((x) => x.chatId === chat.id).map((x) => x.who));
    const others = chatMembers(s, chat).filter((id) => id !== who && !busy.has(id) && availability(s, id) === 'online');
    if (others.length) {
      const o = r.pick(others);
      const kind = a.intents.has('risada') || a.intents.has('provoca') ? 'riso' : r.chance(0.5) ? 'concorda' : 'neutro';
      const ost = styleOf(s, personOf(s, o));
      const line = shape([pick(s, SIDE_COMMENTS[kind])], ost, r, { mood: 0, canAudio: false, allowTypo: false });
      queueRest(c, line.map((m, i) => ({ ...m, gapMs: i === 0 ? r.int(1500, 4500) : m.gapMs })), realNow, o);
    }
  }
  return { toast: c.toast };
}

function personReply(c: Ctx): boolean {
  const { s, a, who, p, tone } = c;
  const t = ensureTalk(s, who);
  const has = (i: Intent) => a.intents.has(i);
  if (!p) return false;

  // 1) "tá falando sério?" depois de falar em terminar
  if (t.askedBreakup && (has('sim') || has('nao') || has('desculpa'))) {
    delete t.askedBreakup;
    if (has('sim') && !has('nao')) {
      const res = breakUp(s);
      say(c, pick(s, ['Nossa... por mensagem? Tá bom então. Adeus.', 'Ok. Não precisa me procurar mais.', 'Eu não acredito que você tá fazendo isso por aqui... Tchau.']));
      c.facts.push('A pessoa aceitou o término do namoro (vocês terminaram).');
      c.toast = `💔 ${res.msg}`;
      addMoment(s, 'social', `Print: fim do namoro com ${shortName(p)}`, cityById(s.location.cityId).name, '💔', 350, 0.3);
      return true;
    }
    p.romance = clamp(p.romance - 5);
    say(c, pick(s, ['Nunca mais brinca com isso, sério 😠', 'Que susto... não faz mais isso.', 'Ufa. Mas a gente precisa conversar depois.']));
    c.facts.push('Você voltou atrás no término; a pessoa ficou abalada (romance -5).');
    return true;
  }

  // 2) resposta a convite pendente dessa pessoa
  const inv = s.phone.invites.find((i) => i.status === 'pendente' && i.hostId === who && i.chatId === c.chat.id);
  if (inv && (has('sim') || has('nao') || (has('convite') && !a.kind)) && !has('insulto')) {
    const yes = !has('nao');
    const res = answerInvite(s, inv.id, yes, true);
    const msg = c.chat.messages.find((m) => m.inviteId === inv.id);
    if (msg) msg.answered = true;
    c.toast = res.msg;
    c.facts.push(yes ? `Você aceitou o convite: ${inv.title} em ${fmtWeekdayDate(inv.start)} às ${fmtTime(inv.start)}.` : 'Você recusou o convite.');
    return true; // answerInvite já escreveu a resposta da pessoa
  }

  // 3) insulto: briga
  if (has('insulto')) {
    const hot = p.trait === 'Pavio curto';
    const close = p.affinity >= 75 && has('risada');
    if (close) {
      say(c, pick(s, ['Kkkkk idiota é você 😂', 'Olha o respeito, hein 😂', 'Te amo também, otário(a) 😂']));
      c.facts.push('A pessoa entendeu como brincadeira entre amigos próximos.');
      return true;
    }
    bond(c.s, who, hot ? -10 : -6, 'insulto');
    t.mood = clamp(t.mood - (hot ? 30 : 20), -50, 50);
    t.angryUntil = s.now + (hot ? 24 : 8) * HOUR;
    if (tone === 'parceiro') p.romance = clamp(p.romance - 8);
    say(c, byTone(c, {
      familia: ['Isso é jeito de falar comigo?? Eu não te criei assim.', 'Quando você se acalmar a gente conversa.', 'Fiquei muito triste com isso...'],
      parceiro: ['Nossa. Sério que você falou isso pra mim?', 'Não fala comigo agora.', 'Eu não mereço isso. 😢'],
      rival: ['Perdeu a linha só porque seu time é ruim? 🤡', 'Chora mais, vai.'],
      amigo: hot ? ['Repete isso na minha cara!! 😡', 'Vai se catar. Não fala mais comigo.', 'Tá maluco(a)? Me esquece.'] : ['Pô, pegou pesado. 😒', 'Que isso, cara? Desnecessário.', 'Ok então. Valeu pela consideração.'],
    }));
    c.facts.push(`Você ofendeu a pessoa: ela ficou brava com você (afinidade ${hot ? -10 : -6}) e vai ficar de cara feia por algumas horas.`);
    c.toast = `${shortName(p)} ficou chateado(a) com você 😠`;
    return true;
  }

  // 4) pedido de desculpas
  if (has('desculpa')) {
    if ((t.angryUntil ?? 0) > s.now) {
      if (R(s).chance(0.35 + p.affinity / 140)) {
        delete t.angryUntil;
        t.mood = clamp(t.mood + 15, -50, 50);
        bond(s, who, 3, 'desculpa');
        say(c, byTone(c, { familia: ['Tá bom, eu te perdoo. Mas não faz mais isso ❤️'], parceiro: ['Tá... eu te desculpo. Mas me magoou.', 'Ok. Vem cá depois pra gente conversar direito ❤️'], amigo: ['Tranquilo, passou. Mas pensa antes de falar 🤝', 'De boa, já foi. Esquece isso.'] }));
        c.facts.push('A pessoa aceitou as desculpas e fez as pazes.');
        c.toast = `Vocês fizeram as pazes com ${shortName(p)} 🤝`;
      } else {
        say(c, pick(s, ['Agora não. Ainda tô chateado(a).', 'Depois a gente conversa.', 'Desculpa não apaga o que você falou.']));
        c.facts.push('A pessoa ainda não aceitou as desculpas.');
      }
      return true;
    }
    say(c, pick(s, ['Relaxa, tá tudo certo 😅', 'Desculpa pelo quê? Kkkk', 'De boa, nem esquenta.']));
    return true;
  }

  // ainda brava: respostas secas
  if ((t.angryUntil ?? 0) > s.now) {
    say(c, pick(s, ['Hm.', 'Tá.', '👍', 'Agora quer conversar?', 'Ok.']));
    c.facts.push('A pessoa ainda está brava com você e responde seco.');
    return true;
  }

  // 5) término
  if (has('terminar') && tone === 'parceiro') {
    t.askedBreakup = s.now;
    say(c, pick(s, ['Como assim?? Você tá falando sério?', 'Peraí... é sério isso?? 😳', 'Você quer terminar comigo?? Responde direito.']));
    c.facts.push('A pessoa perguntou se é sério; o término só acontece se você confirmar.');
    return true;
  }

  // 6) namoro / casamento
  if (has('namoro')) return askOut(c);
  if (has('casar')) {
    if (tone === 'parceiro') {
      romance(s, who, 2);
      const rel = s.relationship;
      say(c, rel.status === 'noivo' ? 'A gente já tá noivo(a), bobo(a)! Falta marcar a data 💍' : rel.status === 'casado' ? 'Já casamos, esqueceu?? 😂❤️' : pick(s, ['Pedido por mensagem não vale! Pede direito, olhando no meu olho 😂💍', 'Ai que fofo... mas quero pedido de verdade, hein! 💍']));
      c.facts.push('Pedido de casamento por mensagem não vale; tem que ser pessoalmente (aba Social).');
    } else {
      bond(s, who, -1, 'casar');
      say(c, pick(s, ['Kkkkk tá doido(a)? 😂', 'Oi?? 😳']));
    }
    return true;
  }

  // 7) completar um convite que ficou no ar ("que dia?")
  if (t.askedPlan && (a.when || a.kind || has('sim')) && !has('nao')) {
    const kind = a.kind ?? t.askedPlan.kind ?? 'bar';
    const when = a.when?.start ?? t.askedPlan.when;
    delete t.askedPlan;
    if (when) return invite(c, kind, when);
    t.askedPlan = { kind, t: s.now };
    say(c, pick(s, ['Fechou, mas que dia e que horas?', 'Bora! Qual dia?']));
    return true;
  }
  if (t.askedPlan && has('nao')) { delete t.askedPlan; say(c, pick(s, ['Ah, beleza. Fica pra próxima.', 'Tranquilo!'])); return true; }

  // 8) convite digitado
  if (has('convite')) {
    if (a.kind && a.when) return invite(c, a.kind, a.when.start);
    t.askedPlan = { kind: a.kind, when: a.when?.start, t: s.now };
    say(c, a.kind ? pick(s, [`${hangoutById(a.kind).emoji} Bora! Que dia?`, 'Opa, topo! Quando?', 'Pode ser! Qual dia e horário?']) : pick(s, ['Bora! Mas fazer o quê?', 'Opa! Bar, pelada, cinema...? O que você tá pensando?']));
    c.facts.push('A pessoa topou a ideia e perguntou o que falta (dia ou programa).');
    return true;
  }

  // 9) dinheiro
  if (has('divida') && debtTalk(c)) return true;
  if (has('dinheiro') && (/\b(me |pra mim|empresta|emprestar|arruma)/.test(a.n) || a.amount)) return lend(c);

  // 10) aniversário
  if (has('parabens')) {
    const bday = birthdaysOn(s, s.now).some((b) => b.name === p.name);
    if (bday) {
      const k = `parabens-${who}-${Math.floor(s.now / (365 * DAY))}`;
      if (!s.counters[k]) { s.counters[k] = 1; p.affinity = clamp(p.affinity + 6); t.mood = clamp(t.mood + 15, -50, 50); }
      say(c, byTone(c, { familia: ['Obrigada(o), meu amor! Lembrou da sua mãe/pai ❤️🎂'], parceiro: ['Ai, obrigado(a), amor!! Te amo ❤️🎂'], amigo: ['Valeeeu!! 🎂🎉 Tamo junto!', 'Obrigado(a)!! Vai ter bolo, aparece 🎂'] }));
      c.facts.push('Hoje é aniversário da pessoa e você lembrou (afinidade +6).');
    } else say(c, pick(s, ['Parabéns por quê? Kkkk meu niver não é hoje 😂', 'Kkkk errou o dia, hein!']));
    return true;
  }

  if (has('proximo')) return football(c, true);
  if (has('provoca')) return banter(c);
  if (has('noticia')) return news(c);
  if (has('futebol')) return football(c, false);
  if (has('fazendo')) return doing(c);

  if (has('carinho')) {
    if (tone === 'parceiro' || p.romance > 0) {
      romance(s, who, 3);
      bond(s, who, 2, 'carinho');
      say(c, p.romance > 0 && tone !== 'parceiro' && p.romance < 25 ? pick(s, ['Ai, para 🙈', 'Hmm... 😳😊', 'Você é um(a) fofo(a), sabia?']) : byTone(c, { parceiro: ['Também te amo ❤️', 'Own 🥰 Também tô com saudade!', 'Vem logo me ver 😘', 'Você é tudo pra mim ❤️'], amigo: ['Aiii 🥰 Também gosto muito de você', 'Que fofo(a)! 😍 Bora se ver logo?'] }));
      c.facts.push('A pessoa gostou do carinho (romance +).');
    } else {
      bond(s, who, 2, 'carinho');
      say(c, byTone(c, { familia: ['Também te amo muito ❤️ Deus te abençoe!', 'Own, que coisa boa de ler 🥹❤️'], rival: ['Kkkk tá carente? 😂', 'Mesmo assim vou secar seu time 😂'], amigo: ['Kkkk também te amo, mano(a) 🤝', 'Tá carente, é? 😂 Tamo junto!', 'Ô loco, que meloso(a) hoje 😂❤️'] }));
    }
    return true;
  }

  if (has('comovai')) {
    bond(s, who, 2, 'oi');
    say(c, howAmI(c));
    if (!followUp(c) && R(s).chance(0.6)) say(c, pick(s, ['E você?', 'E aí, como você tá?', 'E por aí?']));
    return true;
  }
  if (has('obrigado')) { bond(s, who, 1, 'obg'); say(c, pick(s, ['Nada! 😉', 'Imagina!', 'Tmj 🤝', 'Disponha!'])); return true; }
  if (has('tchau')) { say(c, byTone(c, { familia: ['Vai com Deus! ❤️', 'Beijo, se cuida!'], parceiro: ['Beijo, amor ❤️ Dorme bem', 'Tchau, te amo 😘'], amigo: ['Falou! 👋', 'Tmj, até!', 'Flw 🤙'] })); return true; }
  if (has('saudacao')) {
    bond(s, who, 2, 'oi');
    say(c, greet(c));
    followUp(c);
    return true;
  }
  if (has('risada')) { bond(s, who, 0.5, 'kk'); say(c, pick(s, ['KKKKKKK', 'Kkkkk 😂', 'Morri 💀', 'Hahaha']));  return true; }
  if (has('sim')) { say(c, pick(s, ['Show 👍', 'Boa!', 'Beleza então!', 'Fechou!'])); return true; }
  if (has('nao')) { say(c, pick(s, ['Ah, ok.', 'Tranquilo.', 'Beleza 👍'])); return true; }
  return false;
}

function greet(c: Ctx) {
  const { s } = c;
  const h = hourOf(s.now);
  const part = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  return byTone(c, {
    familia: [`${part}, ${vocative(s, c.who)}! ❤️`, `Oi, ${vocative(s, c.who)}! Que bom que lembrou de mim 😊`, `${part}! Tudo bem por aí?`],
    parceiro: ['Oi, amor ❤️', `${part}, amor! 😘`, 'Oiii, tava pensando em você 🥰'],
    rival: ['Fala, sofredor 😂', 'Opa. Veio chorar? 😂'],
    amigo: [`Fala, ${s.character.firstName}!`, 'E aí!! 👋', 'Opa, salve!', `${part}! Beleza?`, ...(c.p ? closeLines(s, c.p) : [])],
  });
}

/** A pessoa lembra de algo que você contou antes e pergunta (uma vez só). */
export function followUpLine(s: GameState, who: Who): { line: string; mark: () => void } | null {
  const tk = s.phone.talk?.[who];
  const tp = tk?.topics?.find((x) => !x.done && s.now - x.t > 10 * HOUR && s.now - x.t < 6 * DAY);
  if (!tp) return null;
  return { line: pick(s, FOLLOW_UP[tp.k] ?? FOLLOW_UP.humor), mark: () => { tp.done = true; } };
}

function followUp(c: Ctx): boolean {
  if (c.who === BOSS || c.mood.angry) return false;
  const f = followUpLine(c.s, c.who);
  if (!f) return false;
  f.mark();
  say(c, f.line);
  c.facts.push('A pessoa lembrou de um assunto que você contou antes e perguntou como ficou.');
  return true;
}

function howAmI(c: Ctx) {
  const { s, mood, p } = c;
  const club = clubById(clubOf(s, c.who));
  const lm = lastMatch(s, club.id);
  const recent = lm && s.now - lm.kickoff < 36 * HOUR ? resultFor(lm, club.id) : null;
  if (recent === 'V' && p && p.clubId !== s.character.clubId) return `Tô ótimo(a)! O ${club.short} ganhou, né 😎 ${scoreLine(lm!)}`;
  if (recent === 'V') return pick(s, [`Feliz demais com a vitória! ${scoreLine(lm!)} 🔥`, 'Depois desse resultado, tô nas nuvens 😍']);
  if (recent === 'D') return pick(s, [`Mais ou menos... ainda engasgado(a) com ${scoreLine(lm!)} 😩`, 'Tirando o futebol, tudo bem 😅']);
  if (mood.score >= 8) return pick(s, ['Tudo ótimo!', 'Tô bem demais! 😄', 'Na paz, graças a Deus 🙏']);
  if (mood.score <= -8) return pick(s, ['Meio cansado(a)...', 'Já tive dias melhores 😮‍💨', 'Na luta, né.']);
  return byTone(c, { familia: ['Tudo bem, graças a Deus! E você, tá se alimentando direito?', 'Tudo em paz por aqui 🙏'], amigo: ['Tudo certo! Na correria', 'De boa! E aí?', 'Firmeza!'] });
}

function doing(c: Ctx): boolean {
  const { s, who } = c;
  const av = availability(s, who);
  const h = hourOf(s.now);
  const club = clubById(clubOf(s, who));
  const nm = nextMatch(s, club.id);
  if (nm && Math.abs(nm.kickoff - s.now) < 2 * HOUR) say(c, `Vendo ${clubById(nm.home).short} x ${clubById(nm.away).short}, ué! ${nm.kickoff > s.now ? 'Já já começa' : 'Tá rolando'} ⚽`);
  else if (av === 'ocupado') say(c, pick(s, ['Trabalhando 😩 Não vejo a hora de sair', 'No trampo, mas dá pra responder escondido 🤫', 'Reunião chata... salva eu']));
  else if (h >= 22) say(c, pick(s, ['Deitado(a) vendo série', 'Já indo dormir 😴', 'Rolando o feed antes de dormir']));
  else if (h < 12) say(c, pick(s, ['Tomando café ☕', 'Acordando ainda kkk', 'Arrumando as coisas aqui']));
  else say(c, byTone(c, { familia: ['Fazendo o almoço/janta aqui. Quer vir comer? 🍲', 'Vendo novela 📺'], parceiro: ['Pensando em você 😘', 'Nada, morrendo de tédio. Vem pra cá?'], amigo: ['Nada de mais, de boa em casa', 'Vendo uns vídeos de gol', 'Sem fazer nada. Bora fazer algo?'] }));
  return true;
}

function invite(c: Ctx, kind: HangoutKind, start: number): boolean {
  const { s, who, p, chat } = c;
  if (!p) return false;
  const h = hangoutById(kind);
  const r = R(s);
  if (start <= s.now + 20 * MIN) {
    say(c, pick(s, ['Agora não dá, muito em cima. Marca outro horário?', 'Assim de última hora não consigo 😅 Outro dia?']));
    ensureTalk(s, who).askedPlan = { kind, t: s.now };
    return true;
  }
  let chance = acceptChance(s, p, kind);
  if (c.mood.score >= 15) chance += 0.08;
  if (c.mood.score <= -15) chance -= 0.12;
  if (kind === 'jantar' && p.role !== 'parceiro' && p.romance <= 0 && !isFamily(p)) chance -= 0.2;
  const busyThen = availabilityAt(p, start);
  if (busyThen) chance -= 0.35;
  const yes = r.chance(Math.max(0.05, Math.min(0.95, chance)));
  const when = whenLabel(s, start);
  if (!yes) {
    bond(s, who, -0.5, 'convite-nao');
    const When = when.charAt(0).toUpperCase() + when.slice(1);
    say(c, busyThen ? pick(s, [`${When} eu trabalho, não vai dar 😕`, `Nesse horário tô no trampo... outro dia?`]) : pick(s, [`${When} não vou conseguir 😕`, 'Tô sem grana esse mês, foi mal 😅', 'Passo dessa vez, mas me chama na próxima!', 'Já tenho compromisso, que pena!']));
    c.facts.push(`A pessoa recusou o convite (${h.name}, ${when}).`);
    return true;
  }
  // grupo: quem topar entra no mesmo programa
  let inv: Invite | undefined = s.phone.invites.find((i) => i.chatId === chat.id && i.hostId === null && i.kind === kind && i.start === start && i.status === 'aceito');
  if (inv) {
    if (!inv.personIds.includes(who)) inv.personIds.push(who);
    const cm = s.commitments.find((x) => x.id === inv!.commitmentId);
    if (cm) cm.title = `${h.emoji} ${inv.title} (${nameList(s, inv.personIds)})`;
  } else {
    inv = { id: uid(s, 'iv'), kind, title: h.name, start, minutes: h.minutes, hostId: null, personIds: [who], status: 'aceito', chatId: chat.id };
    s.phone.invites.push(inv);
    scheduleInvite(s, inv);
  }
  p.lastContact = s.now;
  bond(s, who, 1, 'convite');
  const When = when.charAt(0).toUpperCase() + when.slice(1);
  say(c, pick(s, [`Bora!! ${When}, fechado ${h.emoji}`, `Tô dentro! ${When} então 🙌`, `Fechou! ${h.emoji} ${When}, não vai furar, hein!`, `Opa, demorou! ${When} 👊`]));
  const work = overlapsWork(s, start, h.minutes);
  c.facts.push(`A pessoa aceitou: ${h.name} ${when} (entrou na sua agenda).`);
  c.toast = `${h.emoji} ${shortName(p)} topou: ${h.name} ${when}. Está na agenda.${work ? ' ⚠️ Bate com seu trabalho!' : ''}`;
  return true;
}

function availabilityAt(p: Person, t: number) {
  if (isFamily(p) || p.role === 'parceiro') return false;
  const wd = weekday(t);
  const h = hourOf(t);
  return wd >= 1 && wd <= 5 && h >= 9 && h < 17;
}

function whenLabel(s: GameState, t: number) {
  const d = Math.round((startOfDay(t) - startOfDay(s.now)) / DAY);
  const day = d === 0 ? 'hoje' : d === 1 ? 'amanhã' : d < 7 ? WEEKDAYS[weekday(t)].toLowerCase() : fmtWeekdayDate(t);
  return `${day} às ${fmtTime(t)}`;
}

function askOut(c: Ctx): boolean {
  const { s, who, p, tone } = c;
  if (!p) return false;
  if (tone === 'parceiro') { romance(s, who, 2); say(c, 'A gente já namora, bobo(a)! 😂❤️'); return true; }
  if (s.relationship.status !== 'solteiro') {
    bond(s, who, -4, 'namoro');
    say(c, pick(s, ['Você não tá namorando?? Que feio 😒', 'Hã? Você é comprometido(a)!']));
    c.facts.push('Você está em um relacionamento; a pessoa achou feio.');
    return true;
  }
  if (p.romance <= 0 || isFamily(p)) {
    bond(s, who, -2, 'namoro');
    say(c, isFamily(p) ? 'Que brincadeira é essa? 😂' : pick(s, ['Oi?? 😅 Acho que você entendeu errado...', 'Kkkk vamos com calma, a gente mal se conhece 😅']));
    c.facts.push('A pessoa não tem interesse romântico em você.');
    return true;
  }
  const res = advanceRelationship(s, who);
  if (res.ok) {
    say(c, pick(s, ['SIIIM!! 😍❤️ Aceito!', 'Achei que você nunca ia pedir! ❤️ Sim!', 'Por mensagem?? Kkkk mas SIM ❤️']));
    c.facts.push('A pessoa aceitou namorar com você.');
    c.toast = `❤️ Vocês estão namorando!`;
    addMoment(s, 'selfie', `Print: começamos a namorar ❤️ (${shortName(p)})`, cityById(s.location.cityId).name, '💌', 340, 2);
    notify(s, 'Namoro começou ❤️', `${p.name} aceitou o pedido pelo Resenha.`, 'sucesso');
  } else {
    say(c, p.romance < 45 ? pick(s, ['Calma... ainda tô te conhecendo 😊 Me chama pra sair primeiro?', 'Ai, gosto de você, mas vamos devagar? 🙈']) : pick(s, ['Preciso pensar um pouquinho... 🙈', 'Vamos com calma? 😊']));
    c.facts.push(`A pessoa ainda não quer namorar (${res.msg}).`);
  }
  return true;
}

/** "te devolvo", "me paga": acerta contas de empréstimo conversando. */
function debtTalk(c: Ctx): boolean {
  const { s, who, p } = c;
  if (!p || !isFriendly(p)) return false;
  const b = peekBond(s, p);
  const paying = /(te pago|vou te pagar|te devolvo|devolvendo|toma o pix|paguei|quitar|quitando|acertar)/.test(c.a.n);
  if (paying) {
    if (b.iOwe <= 0) { say(c, pick(s, ['Você não me deve nada, doido(a) 😂', 'Que dívida? Tá maluco(a)? Kkkk'])); return true; }
    const v = b.iOwe;
    const res = payDebt(s, who);
    if (!res.ok) { say(c, pick(s, ['Beleza, quando conseguir me passa 👍', 'Sem pressa, mas não esquece hein 😅'])); c.facts.push(`Você tentou pagar a dívida mas: ${res.msg}`); return true; }
    say(c, pick(s, [`Chegou o Pix de ${brl(v)}! Valeu pela palavra 🤝`, `Recebido! Tamo quites 😉`]));
    c.facts.push(`Você pagou a dívida de ${brl(v)}.`);
    c.toast = `💸 ${res.msg}`;
    return true;
  }
  if (b.owesMe > 0) {
    const o = tryCollect(s, p);
    if (o.kind === 'pago') { say(c, `Foi mal a demora! Mandei ${brl(o.amount)} agora 🙏`); c.toast = `💸 ${shortName(p)} devolveu ${brl(o.amount)}`; c.facts.push(`A pessoa devolveu ${brl(o.amount)}.`); }
    else if (o.kind === 'cedo') say(c, pick(s, ['Calma, ainda nem deu duas semanas 😅', 'Já já eu te passo, relaxa!']));
    else if (o.kind === 'repetido') say(c, pick(s, ['Você já me cobrou, hein... eu lembro 😬', 'Vou pagar, juro! Me dá uns dias']));
    else say(c, pick(s, ['Tô apertado esse mês... semana que vem eu mando!', 'Ih, esqueci! Já já te passo 😬']));
    return true;
  }
  if (b.iOwe > 0) { say(c, pick(s, [`Você tá me devendo ${brl(b.iOwe)}, hein 👀`, 'Não esqueci da grana, tá? Quando puder me passa 😉'])); return true; }
  return false;
}

function lend(c: Ctx): boolean {
  const { s, who, p, tone } = c;
  if (!p) return false;
  const r = R(s);
  const friendly = isFriendly(p);
  const lvl = friendLevel(s, p);
  const cap = tone === 'familia' ? 1000 : friendly ? loanLimit(s, p) : 500;
  if (tone !== 'familia' && tone !== 'parceiro' && friendly) {
    const b = peekBond(s, p);
    if (cap <= 0) {
      bond(s, who, -1, 'grana');
      say(c, pick(s, ['A gente mal se conhece, né 😅 Peça pra outra pessoa.', 'Hmm, não tenho essa intimidade pra emprestar dinheiro não, foi mal']));
      c.facts.push('A amizade ainda é muito nova (nível 1): a pessoa não empresta dinheiro.');
      return true;
    }
    if (b.iOwe > 0 && (s.now - b.iOweSince) / DAY > 14) {
      bond(s, who, -2, 'grana');
      say(c, pick(s, [`Primeiro me paga os ${brl(b.iOwe)} que você já me deve, né? 😒`, 'Não vou emprestar de novo antes de você me pagar.']));
      c.facts.push('Você ainda deve dinheiro à pessoa e ela recusou emprestar mais.');
      return true;
    }
  }
  const asked = c.a.amount ?? 100;
  const amount = Math.max(20, Math.min(asked, cap));
  const week = Math.floor(s.now / (7 * DAY));
  const k = `emprestimo-${who}-${week}`;
  if (s.counters[k]) {
    bond(s, who, -2, 'grana');
    say(c, pick(s, ['De novo?? Essa semana já te ajudei 😒', 'Agora não dá, já te mandei essa semana.']));
    c.facts.push('Já te emprestou essa semana; recusou.');
    return true;
  }
  const base = tone === 'familia' ? 0.25 + p.affinity / 110 : tone === 'parceiro' ? 0.2 + p.affinity / 140 : tone === 'rival' ? 0.02 : 0.08 + lvl * 0.1 + p.affinity / 300;
  const chance = base - (amount > 300 ? 0.2 : amount > 150 ? 0.08 : 0);
  if (r.chance(Math.max(0.02, Math.min(0.9, chance)))) {
    s.counters[k] = amount;
    earn(s, amount, 'outros', `Pix de ${shortName(p)}`);
    if (tone !== 'familia' && friendly) addIOwe(s, p, amount);
    bond(s, who, tone === 'familia' ? 0 : -1, 'grana');
    if (amount < asked) say(c, `Só consigo mandar ${brl(amount)} agora, tá?`);
    say(c, byTone(c, { familia: [`Mandei ${brl(amount)} agora. Juízo com esse dinheiro, hein! ❤️`, `Tá aí ${brl(amount)}. Não precisa devolver, mas não gasta à toa!`], parceiro: [`Mandei ${brl(amount)}, amor. Depois você me paga um jantar 😘`], amigo: [`Mandei ${brl(amount)} no Pix. Me devolve até o fim do mês, hein! 🤝`, `Tá na mão: ${brl(amount)}. Vou anotar aqui kkkk`] }));
    c.facts.push(`A pessoa mandou ${brl(amount)} no Pix para você.`);
    c.toast = `💸 ${shortName(p)} te mandou ${brl(amount)} no Pix`;
  } else {
    bond(s, who, -1, 'grana');
    say(c, byTone(c, { familia: ['Esse mês tá apertado aqui também, filho(a)... 😕', 'Já te falei pra guardar dinheiro!'], rival: ['Kkkkk pede pro seu time 😂'], amigo: ['Tô liso também, foi mal 😅', 'Agora não dá, mano(a). Tô devendo até a alma', 'Se eu tivesse te emprestava 😕'] }));
    c.facts.push('A pessoa não emprestou dinheiro.');
  }
  return true;
}

function football(c: Ctx, askNext: boolean): boolean {
  const { s, who, p } = c;
  const my = s.character.clubId;
  const theirs = clubOf(s, who);
  const same = theirs === my;
  const rival = isRival(theirs, my);
  const myClub = clubById(my);
  const r = R(s);
  const trait = p?.trait;
  if (askNext) {
    const nm = nextMatch(s, my);
    if (!nm) { say(c, 'Agora não tem jogo marcado, tá na pausa 😩'); return true; }
    const opp = clubById(nm.home === my ? nm.away : nm.home);
    const when = whenLabel(s, nm.kickoff);
    say(c, `${clubById(nm.home).short} x ${clubById(nm.away).short} ${when}, pelo ${compLabel(nm)}${nm.broadcast?.length ? ` (passa na ${nm.broadcast[0]})` : ''} 📺`);
    c.facts.push(`Próximo jogo do seu time: ${myClub.name} x ${opp.name}, ${when}.`);
    // amigo do mesmo time chama pra ver junto
    if (same && p && !isFamily(p) && p.affinity >= 40 && nm.kickoff > s.now + 2 * HOUR && !s.tickets.some((t) => t.fixtureId === nm.id && t.status === 'valido') && !awayOn(s, nm.kickoff) && r.chance(0.55)
      && !s.phone.invites.some((i) => i.status === 'pendente' && i.hostId === who)) {
      const chat = c.chat.kind === 'pessoa' ? c.chat : chatForPerson(s, who);
      incomingInvite(s, who, 'jogo-casa', nm.kickoff - 30 * MIN, chat, `Bora ver junto aqui em casa? Chega meia hora antes 📺🍕`, { title: `${myClub.short} x ${opp.short} na casa de ${shortName(p)}`, fixtureId: nm.id });
      c.facts.push('A pessoa convidou você para ver o jogo na casa dela (convite pendente no chat).');
    } else if (rival) say(c, 'Vou secar, óbvio 😈');
    return true;
  }
  const lm = lastMatch(s, my);
  const res = lm ? resultFor(lm, my) : null;
  const pos = position(s, my);
  const posTxt = pos ? `${pos.pos}º${pos.div === 'B' ? ' da Série B' : ''} com ${pos.pts} pontos` : '';
  if (rival) {
    say(c, res === 'D' ? pick(s, [`${scoreLine(lm!)} 🤡 nem vem falar de futebol comigo hoje`, 'Seu time? Kkkkkk sério que você quer falar disso?']) : pick(s, [`Sorte. Na próxima vocês caem 😂`, `Aproveita enquanto dá, ${myClub.short} 😂`, 'Juiz ajudou, todo mundo viu 🙄']));
    c.facts.push('A pessoa é rival e zoou seu time.');
  } else if (same) {
    bond(s, who, 1.5, 'futebol');
    const lines: string[] = [];
    if (res === 'V') lines.push(...[`Que jogo!! ${scoreLine(lm!)} 🔥`, 'Esse time tá voando! 🔥', `Ganhamos! ${posTxt ? `Já somos ${posTxt}` : ''} 😍`]);
    else if (res === 'D') lines.push(...[`Nem me fala de ${scoreLine(lm!)}... 😩`, 'Esse técnico tem que cair, sério', 'Vergonha. Mas a gente segue apoiando 💪']);
    else lines.push(...['Tá faltando um camisa 9 de verdade', `Do jeito que tá, dá pra brigar lá em cima ${posTxt ? `(${posTxt})` : ''}`, 'Esse ano vai! 🔥']);
    if (trait === 'Estatístico' && posTxt) lines.push(`Pelas minhas contas, ${posTxt}. Se ganhar os próximos 3, sobe forte 📊`);
    if (trait === 'Corneteiro') lines.push('Eu avisei que esse meio-campo não ia aguentar 🙄');
    if (trait === 'Pessimista') lines.push('Sei não... esse ano eu tô com medo 😬');
    if (trait === 'Otimista') lines.push('Vai dar bom, confia! Esse ano é nosso 🏆');
    if (trait === 'Supersticioso') lines.push('Só não lava a camisa da sorte, pelo amor de Deus 🙏');
    say(c, pick(s, lines).replace(/\s+/g, ' ').trim());
    c.facts.push(`Mesma torcida: conversaram sobre o ${myClub.name}.`);
  } else {
    const their = clubById(theirs);
    const tl = lastMatch(s, theirs);
    say(c, tl ? pick(s, [`O meu ${their.short} ${resultFor(tl, theirs) === 'V' ? 'ganhou' : resultFor(tl, theirs) === 'D' ? 'perdeu' : 'empatou'}: ${scoreLine(tl)}. E o seu?`, `Seu ${myClub.short} tá ${res === 'V' ? 'bem' : 'meio mal'}, hein. Eu fico com meu ${their.short} 😎`]) : `Eu sou ${their.name}, você sabe 😎`);
  }
  return true;
}

function banter(c: Ctx): boolean {
  const { s, who, p } = c;
  const my = s.character.clubId;
  const theirs = clubOf(s, who);
  const r = R(s);
  if (theirs === my) { say(c, pick(s, ['Ué, tá zoando o próprio time? 😂', 'Calma, somos do mesmo time! Kkkk'])); return true; }
  // você provocou: dá pra ganhar ou perder a resenha
  const k = `chat-zoa-${who}-${Math.floor(s.now / DAY)}`;
  if (r.chance(0.5)) {
    if (!s.counters[k]) { s.counters[k] = 1; s.fan.reputation = clamp(s.fan.reputation + 1); s.needs.happiness = clamp(s.needs.happiness + 3); }
    say(c, pick(s, ['Tá bom, essa doeu 😂', 'Kkkkkkk ok, hoje você venceu', '🤐', 'Golpe baixo, hein 😂']));
    c.facts.push('Você ganhou a resenha (+reputação).');
  } else {
    if (!s.counters[k]) { s.counters[k] = 1; s.needs.stress = clamp(s.needs.stress + 3); }
    const tl = lastMatch(s, my);
    say(c, pick(s, [tl && resultFor(tl, my) === 'D' ? `Falou o torcedor do time que perdeu de ${scoreLine(tl)} 🤡` : 'Olha quem fala 🤡', 'Quantos títulos mesmo? 🤔', 'Chora não, torcedor 😭😂', 'Fala isso no próximo clássico!']));
    c.facts.push('A pessoa rebateu a provocação.');
  }
  if (p?.trait === 'Pavio curto' && r.chance(0.3)) { bond(s, who, -3, 'zoa'); say(c, 'E para de encher o saco 😤'); }
  else bond(s, who, 0.5, 'zoa');
  return true;
}

function news(c: Ctx): boolean {
  const { s, who } = c;
  const my = s.character.clubId;
  const theirs = clubOf(s, who);
  const items = s.league.news.filter((x) => x.clubId === my || x.clubId === theirs).slice(0, 6);
  const n = items[0];
  if (!n) { say(c, 'Não vi nada de novo, o que rolou? 👀'); return true; }
  say(c, pick(s, [`Vi! "${n.title}" 👀`, `Sim! ${n.title}. ${n.clubId === my ? 'O que você achou?' : 'Vamos ver no que dá'}`]));
  c.facts.push(`Notícia recente: ${n.title}.`);
  return true;
}

function fallback(c: Ctx) {
  const { s, a } = c;
  bond(s, c.who, 0.5, 'papo');
  if (a.question) {
    say(c, byTone(c, { familia: ['Não sei, meu filho(a)... pergunta pro seu pai 😂', 'Hmm, acho que sim!', 'Depois me explica melhor, que eu não entendi 😅'], parceiro: ['Hmm, o que você acha? 🤔', 'Depende... me conta mais 😊', 'Acho que sim, amor!'], chefe: ['Me explica melhor amanhã no escritório.'], amigo: ['Boa pergunta 🤔', 'Sei lá kkkk, o que você acha?', 'Acho que sim, por quê?', 'Hmm, depende 😅'] }));
    return;
  }
  say(c, byTone(c, { familia: ['Entendi ❤️', 'Hum, tá bom!', 'Que bom! Se cuida, hein'], parceiro: ['Ah, entendi 😊', 'Sério? Me conta mais', 'Hmm 🥰'], rival: ['E eu com isso? 😂', 'Tá.'], amigo: ['Sério? 😂', 'Pior que é verdade', 'Ah, mano(a)... entendi', 'Kkkk demais', 'Hmm, saquei'] }));
}

// ---------- Chefe ----------

function bossReply(c: Ctx): boolean {
  const { s, a } = c;
  const j = s.job;
  const b = s.phone.boss;
  if (!j || !b) { say(c, 'Você não faz mais parte da equipe. Boa sorte! 👋'); return true; }
  const has = (i: Intent) => a.intents.has(i);
  if (has('insulto')) {
    b.mood = clamp(b.mood - 25, -50, 50);
    j.performance = clamp(j.performance - 8);
    const recent = s.counters['chefe-ofensa'] && s.now - s.counters['chefe-ofensa'] < 30 * DAY;
    s.counters['chefe-ofensa'] = s.now;
    if (recent || b.mood <= -40) {
      say(c, 'Já chega. Passa no RH amanhã. Você está demitido(a).');
      fire(s, 'falta de respeito com a chefia pelo celular', true);
      c.facts.push('Você foi demitido(a) por justa causa por ofender a chefia.');
      c.toast = 'Você foi demitido(a) 😬';
      return true;
    }
    say(c, 'Olha o tom. Isso vai para a sua avaliação. Próxima vez é rua.');
    c.facts.push('O chefe registrou advertência (desempenho -8). Uma segunda ofensa em 30 dias = demissão.');
    c.toast = '⚠️ Advertência do chefe: desempenho −8';
    return true;
  }
  if (has('desculpa')) { b.mood = clamp(b.mood + 6, -50, 50); say(c, 'Tudo bem. Vamos seguir com profissionalismo.'); return true; }
  if (has('folga')) {
    const day = a.when ? startOfDay(a.when.start) : startOfDay(s.now) + DAY;
    const res = requestDayOff(s, day);
    say(c, res.ok ? pick(s, [`Pode folgar ${whenLabel(s, day).split(' às')[0]}. ${res.msg.includes('banco') ? 'Vou descontar do banco de horas.' : 'Deixa tudo organizado antes.'}`, 'Ok, aprovado. Só não deixa pendência, combinado?']) : res.msg.includes('não trabalha') ? 'Você nem trabalha nesse dia 😅' : pick(s, ['Não vai dar, estamos com a equipe apertada.', 'Nessa data não consigo liberar, desculpa.']));
    c.facts.push(`Pedido de folga: ${res.msg}`);
    c.toast = res.msg;
    return true;
  }
  if (has('aumento')) {
    const res = askRaise(s);
    say(c, res.ok ? 'Você tem feito um bom trabalho. Vou aprovar o reajuste.' : res.msg.includes('3 meses') ? 'Conversamos sobre isso há pouco tempo. Vamos esperar.' : 'Agora não é o momento. Melhora os resultados que a gente volta a conversar.');
    c.facts.push(`Pedido de aumento: ${res.msg}`);
    c.toast = res.msg;
    return true;
  }
  if (has('promocao')) {
    const res = askPromotion(s);
    say(c, res.ok ? 'Parabéns! Vamos formalizar a promoção amanhã 👏' : 'Ainda não. ' + res.msg);
    c.facts.push(`Pedido de promoção: ${res.msg}`);
    c.toast = res.msg;
    return true;
  }
  if (has('doente')) {
    const today = startOfDay(s.now);
    if (shiftOn(j, s.now)) {
      const k = `atestado-${Math.floor(s.now / DAY)}`;
      if (!s.counters[k]) { s.counters[k] = 1; if (!j.dayOffs.includes(dayKey(today))) j.dayOffs.push(dayKey(today)); }
      say(c, 'Melhoras! Fica em casa hoje e traz o atestado depois.');
      c.facts.push('O chefe liberou o dia de hoje por doença (folga sem salário do dia se não houver atestado).');
      c.toast = 'Chefe liberou o dia de hoje 🤒';
    } else say(c, 'Melhoras! Se cuida.');
    return true;
  }
  if (has('atraso')) {
    b.mood = clamp(b.mood - 2, -50, 50);
    say(c, pick(s, ['Ok, obrigado por avisar. Tenta não repetir.', 'Tudo bem. Chega assim que puder.']));
    c.facts.push('Você avisou o atraso; o chefe aceitou (avisar é melhor que sumir).');
    return true;
  }
  if (has('futebol') || has('proximo') || has('provoca')) {
    const bc = clubById(b.clubId);
    const mine = s.character.clubId;
    say(c, b.clubId === mine ? `Também sou ${bc.name}! Mas foco no trabalho, hein 😄` : isRival(b.clubId, mine) ? `Sou ${bc.name}. Não vou comentar seu time aqui 😏` : `Eu torço pro ${bc.name}. Depois a gente conversa disso no café ☕`);
    b.mood = clamp(b.mood + 1, -50, 50);
    return true;
  }
  if (has('carinho')) { b.mood = clamp(b.mood - 4, -50, 50); say(c, 'Vamos manter o profissionalismo, por favor.'); return true; }
  if (has('obrigado')) { b.mood = clamp(b.mood + 1, -50, 50); say(c, 'Por nada!'); return true; }
  if (has('saudacao') || has('comovai')) { say(c, pick(s, [`Oi, ${s.character.firstName}. Pode falar.`, 'Bom dia! Tudo certo por aí?', 'Oi! Precisa de algo?'])); return true; }
  if (has('convite')) { say(c, a.kind === 'happy-hour' || a.kind === 'bar' ? 'Quem sabe no happy hour da equipe! Combina com o pessoal 🍺' : 'Agradeço, mas vou passar dessa 🙂'); return true; }
  say(c, a.question ? 'Me procura amanhã que eu vejo isso com calma.' : pick(s, ['Ok.', 'Certo, anotado.', 'Entendido.']));
  return true;
}

// ---------- Contexto para a IA ----------

export interface AIContext {
  persona: { name: string; papel: string; genero: string; idade?: number; traco?: string; time: string; rivalDoJogador: boolean; afinidade?: number; romance?: number; humor: string; cidade?: string; apelido?: string };
  jogador: { nome: string; time: string; cidade: string; emprego?: string };
  conversa: { de: string; texto: string }[];
  fatos: string[];
  respostaOffline: string;
  regras: string;
}

export function aiContext(s: GameState, chat: Chat, who: Who, offline: string, facts: string[]): AIContext {
  const p = personOf(s, who);
  const b = s.phone.boss;
  const club = clubById(clubOf(s, who));
  const mood = personMood(s, who);
  const my = clubById(s.character.clubId);
  const lm = lastMatch(s, my.id);
  const nm = nextMatch(s, my.id);
  const pending = s.phone.invites.filter((i) => i.status === 'pendente' && i.hostId === who).map((i) => `convite pendente: ${i.title} ${whenLabel(s, i.start)}`);
  const conversa = chat.messages.filter((m) => !m.ai && m.from !== 'sys').slice(-12).map((m) => ({ de: m.from === 'me' ? s.character.firstName : displayName(s, m.from), texto: m.text }));
  return {
    persona: who === BOSS && b
      ? { name: b.name, papel: `chefe na ${b.company}`, genero: b.gender, time: clubById(b.clubId).name, rivalDoJogador: isRival(b.clubId, my.id), humor: mood.label }
      : { name: p?.name ?? '', apelido: p?.nickname, papel: p ? roleLabel(p.role, p.gender) : '', genero: p?.gender ?? 'm', idade: p ? ageAt(p.birth, s.now) : undefined, traco: p?.trait, time: club.name, rivalDoJogador: p ? isRival(p.clubId, my.id) : false, afinidade: p ? Math.round(p.affinity) : undefined, romance: p && p.romance > 0 ? Math.round(p.romance) : undefined, humor: mood.label, cidade: p?.cityId ? cityById(p.cityId).name : undefined },
    jogador: { nome: s.character.firstName, time: my.name, cidade: cityById(s.location.cityId).name, emprego: s.job ? `${s.job.title} na ${s.job.company}` : undefined },
    conversa,
    fatos: [
      ...facts,
      ...(lm ? [`último jogo do ${my.short}: ${scoreLine(lm)}`] : []),
      ...(nm ? [`próximo jogo do ${my.short}: ${clubById(nm.home).short} x ${clubById(nm.away).short} ${whenLabel(s, nm.kickoff)}`] : []),
      ...pending,
      `agora: ${WEEKDAYS[weekday(s.now)]} ${fmtTime(s.now)}`,
    ],
    respostaOffline: offline,
    regras: 'Responda como essa pessoa num app de mensagens, em português do Brasil informal, 1 a 2 frases curtas. Mantenha EXATAMENTE as decisões descritas em "fatos" e na resposta offline (aceitou/recusou, valores, datas, horários). Não invente compromissos, valores ou fatos novos.',
  };
}

/** A IA devolveu o texto: troca o texto offline e libera a mensagem. */
export function applyAIText(s: GameState, chatId: string, msgId: string, text: string | null) {
  const chat = s.phone.chats.find((c) => c.id === chatId);
  const m = chat?.messages.find((x) => x.id === msgId);
  if (!m) return;
  if (text && text.trim()) m.text = text.trim().slice(0, 400);
  delete m.ai;
}

/** Sugestões de mensagem para o chefe (preenchem a caixa de texto). */
export function bossSuggestions(): string[] {
  return ['Posso folgar amanhã?', 'Vou me atrasar uns 20 minutos', 'Acordei passando mal, posso ficar em casa?', 'Queria conversar sobre um aumento', 'Tem chance de promoção pra mim?'];
}

/** Migra saves antigos (chat livre + chefe). */
export function ensureConversa(s: GameState) {
  if (!s.phone) return;
  if (!s.phone.pending) s.phone.pending = [];
  if (!s.phone.talk) s.phone.talk = {};
  syncBossChat(s);
}
