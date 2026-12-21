// Resenha e mídia do torcedor: cabine de rádio, podcast próprio com amigos, debate na TV, jornal do
// dia seguinte, memes virais, rivalidade com colega de trabalho e o grupo da família que briga por
// futebol. Tudo ligado ao resultado dos jogos do seu time. Estado em s.media (ensureMedia migra saves).
// Só torcedor: nada de jogador, técnico ou cargo no clube. Marcas e programas são fictícios.
import { clubById, isRival } from '../data/clubs';
import { conflictsWithWork } from './actions';
import { charge, earn } from './finance';
import { isClassic, isFinal } from './league';
import { isFamily, shortName } from './people';
import { chatForPerson, ensurePhone, followersCeiling, pushMsg, syncAutoGroups } from './phone';
import { knowledgeTotal } from './podcasts';
import { doTimedAction, finishActivity } from './sim';
import { makePerson } from './social';
import { DAY, HOUR, dateParts, fmtDate, startOfDay } from './time';
import type { Fixture, GameState, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type Style = 'emocao' | 'tecnico' | 'humor';
export const STYLE_LABEL: Record<Style, string> = { emocao: '🔥 Emoção', tecnico: '🎯 Técnico', humor: '😂 Humor' };

// ---------- Estado ----------

export interface Clip { id: string; t: number; availableAt: number; fixtureId: string; headline: string; sub: string; tone: 'bom' | 'ruim' | 'neutro'; read?: boolean; kept?: boolean; clubId: string }
export interface Meme { id: string; t: number; fixtureId: string; kind: string; top: string; bottom: string; emoji: string; hue: number; by: string; status: 'novo' | 'postado' | 'descartado' | 'respondido'; viral?: boolean; likes?: number }
export interface RadioLog { t: number; title: string; station: string; score: number; max: number; audience: number; pay: number }
export interface PodLog { t: number; title: string; listeners: number; gain: number }
export interface TvLog { t: number; show: string; share: number; pay: number; line: string }

export interface MediaState {
  radio: { fame: number; bordao?: string; done: string[]; log: RadioLog[] };
  pod: { started: boolean; name: string; cohosts: string[]; listeners: number; eps: number; hits: number; misses: number; streak: number; picks: Record<string, { h: number; a: number }>; lastEp: number; income: number; paidMonth: number; log: PodLog[] };
  tv: { invite?: { id: string; show: string; until: number }; shows: number; best: number; lastInviteAt: number; log: TvLog[] };
  paper: Clip[];
  memes: Meme[];
  memesToday: { day: number; n: number };
  viral: number;
  office: { rivalId?: string; me: number; him: number; warnings: number; bet?: { fixtureId: string; stake: number }; paid: number; lastTalk: number };
  fam: { peace: number; fights: number; silentUntil: number; lastPeace: number; muteUntil: number; lastFight: number };
}

const fresh = (): MediaState => ({
  radio: { fame: 0, done: [], log: [] },
  pod: { started: false, name: '', cohosts: [], listeners: 12, eps: 0, hits: 0, misses: 0, streak: 0, picks: {}, lastEp: 0, income: 0, paidMonth: -1, log: [] },
  tv: { shows: 0, best: 0, lastInviteAt: 0, log: [] },
  paper: [], memes: [], memesToday: { day: -1, n: 0 }, viral: 0,
  office: { me: 0, him: 0, warnings: 0, paid: 0, lastTalk: 0 },
  fam: { peace: 70, fights: 0, silentUntil: 0, lastPeace: 0, muteUntil: 0, lastFight: 0 },
});
/** Leitura sem mexer no estado (a tela recebe o estado congelado). */
export const peekMedia = (s: GameState): MediaState => s.media ?? fresh();
export function ensureMedia(s: GameState): MediaState {
  if (!s.media) s.media = fresh();
  return s.media;
}

const myGames = (s: GameState) => s.league.fixtures.filter((f) => f.home === s.character.clubId || f.away === s.character.clubId);
const first = (p?: Person) => shortName(p) || 'Alguém';
const resultOf = (s: GameState, f: Fixture): 'V' | 'E' | 'D' => {
  const my = s.character.clubId;
  const mine = f.home === my ? f.hg : f.ag, theirs = f.home === my ? f.ag : f.hg;
  if (mine === theirs && f.pens) { const [h, a] = f.pens; return (f.home === my ? h > a : a > h) ? 'V' : 'D'; }
  return mine > theirs ? 'V' : mine < theirs ? 'D' : 'E';
};
const scoreOf = (f: Fixture) => `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`;
const oppOf = (s: GameState, f: Fixture) => clubById(f.home === s.character.clubId ? f.away : f.home);
export const lastPlayed = (s: GameState): Fixture | undefined => {
  let best: Fixture | undefined;
  for (const f of myGames(s)) if (f.played && f.kickoff <= s.now && (!best || f.kickoff > best.kickoff)) best = f;
  return best;
};
export const nextGame = (s: GameState): Fixture | undefined => {
  let best: Fixture | undefined;
  for (const f of myGames(s)) if (!f.played && f.kickoff > s.now && (!best || f.kickoff < best.kickoff)) best = f;
  return best;
};
const dayIndex = (t: number) => Math.floor(t / DAY);

// =====================================================================
// 40. Jornal do dia seguinte
// =====================================================================

function headline(s: GameState, f: Fixture, result: 'V' | 'E' | 'D'): { headline: string; sub: string; tone: Clip['tone'] } {
  const r = R(s);
  const my = clubById(s.character.clubId), opp = oppOf(s, f);
  const mine = f.home === my.id ? f.hg : f.ag, theirs = f.home === my.id ? f.ag : f.hg;
  const diff = Math.abs(mine - theirs);
  const goals = f.events.filter((e) => e.type === 'gol');
  const late = goals.filter((e) => e.minute >= 85).sort((a, b) => b.minute - a.minute)[0];
  const lastMine = goals.filter((e) => (e.side === 'home') === (f.home === my.id)).slice(-1)[0];
  const star = lastMine?.player ?? 'o camisa 10';
  const tag = isFinal(f) ? 'DECISÃO: ' : isClassic(f) ? 'CLÁSSICO: ' : '';
  const score = scoreOf(f);
  let h: string, tone: Clip['tone'];
  if (result === 'V') {
    tone = 'bom';
    if (diff >= 3) h = r.pick([`GOLEADA! ${my.short} passa por cima do ${opp.short}`, `${my.short} dá show e humilha o ${opp.short}`, `Passeio em campo: ${score}`]);
    else if (late && (late.side === 'home') === (f.home === my.id)) h = `No apagar das luzes! ${late.player} aos ${late.minute}' garante o ${my.short}`;
    else h = r.pick([`${star} brilha e ${my.short} vence o ${opp.short}`, `Vitória com sofrimento: ${my.short} bate o ${opp.short}`, `${my.short} faz o dever de casa: ${score}`]);
  } else if (result === 'D') {
    tone = 'ruim';
    if (diff >= 3) h = r.pick([`VEXAME! ${my.short} é atropelado pelo ${opp.short}`, `Noite para esquecer: ${score}`, `Sem reação: ${opp.short} dá aula`]);
    else h = r.pick([`${my.short} tropeça diante do ${opp.short} e a pressão aumenta`, `Torcida vaia: ${my.short} perde por ${theirs}x${mine}`, `Falta de pontaria custa caro ao ${my.short}`]);
  } else {
    tone = 'neutro';
    h = r.pick([`${my.short} e ${opp.short} ficam no empate: ${score}`, `Gosto de pouco: ${score}`, `Tudo igual no placar entre ${my.short} e ${opp.short}`]);
  }
  const sub = `${f.attendance ? `Público de ${f.attendance.toLocaleString('pt-BR')} pessoas. ` : ''}${goals.length ? `Gols: ${goals.map((g) => `${g.player} (${g.minute}')`).join(', ')}.` : 'Sem gols no jogo.'}`;
  return { headline: `${tag}${h}`, sub, tone };
}

function paperOnMatch(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const m = ensureMedia(s);
  if (m.paper.some((c) => c.fixtureId === f.id)) return;
  const h = headline(s, f, result);
  const availableAt = startOfDay(s.now) + DAY + 6 * HOUR;
  m.paper.unshift({ id: uid(s, 'jn'), t: s.now, availableAt, fixtureId: f.id, clubId: s.character.clubId, ...h });
  if (m.paper.length > 40) m.paper.length = 40;
}

export const paperEditions = (s: GameState): Clip[] => peekMedia(s).paper.filter((c) => c.availableAt <= s.now);
export const paperUnread = (s: GameState) => paperEditions(s).filter((c) => !c.read).length;

export function readPaper(s: GameState, id: string): Res {
  const c = ensureMedia(s).paper.find((x) => x.id === id);
  if (!c || c.availableAt > s.now) return fail('Edição ainda não chegou na banca.');
  if (!c.read) {
    c.read = true;
    s.needs.happiness = clamp(s.needs.happiness + (c.tone === 'bom' ? 3 : c.tone === 'ruim' ? -1 : 1));
    s.fan.passion = clamp(s.fan.passion + 0.1);
  }
  return ok('Jornal lido.');
}

/** Guarda a página: vira recorte na coleção (comprar a edição impressa custa R$ 6). */
export function keepClipping(s: GameState, id: string): Res {
  const c = ensureMedia(s).paper.find((x) => x.id === id);
  if (!c || c.availableAt > s.now) return fail('Edição indisponível.');
  if (c.kept) return fail('Você já guardou essa página.');
  const pay = charge(s, 6, 'compras', 'Jornal do dia');
  if (!pay.ok) return fail('Sem saldo para a edição impressa.');
  c.kept = true; c.read = true;
  s.inventory.push({ id: uid(s, 'i'), itemId: 'jornal', name: `Jornal: ${c.headline}`, category: 'historico', acquiredAt: s.now, note: `${fmtDate(c.t)} — ${c.sub}`, displayed: true, value: c.tone === 'bom' ? 25 : 10 });
  return ok('Página guardada na sua coleção 📰');
}

// =====================================================================
// 41. Meme viral do seu time
// =====================================================================

const MEME_SEEDS: Record<string, { emoji: string; tops: string[]; bottoms: string[] }> = {
  goleada: { emoji: '😎', tops: ['Eu chegando no estádio', 'O adversário no vestiário', 'A defesa deles hoje'], bottoms: ['Já saí vendo o 5º gol 🚶', 'Foi ligeiro demais!', 'Tomou tanto que virou treino 🥵'] },
  vexame: { emoji: '🫠', tops: ['Eu no intervalo', 'O torcedor no 4º gol', 'Meu time hoje'], bottoms: ['Ainda tem 45 né? 🥲', 'Vou pra casa mais cedo 🏃', 'Alguém liga pro técnico 📞'] },
  fim: { emoji: '😱', tops: ['Aos 89 minutos', 'Meu coração no fim do jogo'], bottoms: ['Deus escreve certo 🙏', 'Quase tive um treco 🫀', 'Não faça isso comigo de novo 😭'] },
  expulsao: { emoji: '🟥', tops: ['O zagueiro com o cartão', 'Juiz levantando o vermelho'], bottoms: ['Vai tomar um banho, campeão 🚿', 'Foi cedo demais pro chuveiro 🚿', 'Pelo menos descansou 😴'] },
  classico_v: { emoji: '🤡', tops: ['O rival depois do clássico', 'Segunda-feira no trabalho'], bottoms: ['Cadê o amigo que zoava? 👀', 'Hoje o café é por conta dele ☕', 'Bom dia pra quem ganhou 😌'] },
  classico_d: { emoji: '😭', tops: ['Eu abrindo o grupo do trabalho', 'Segunda depois do clássico'], bottoms: ['Alguém abre uma janela? 🫥', 'Silêncio total no escritório 🤐', 'Finge que não me conhece 🙈'] },
  vitoria: { emoji: '💪', tops: ['Meu time', 'Torcedor depois da vitória'], bottoms: ['Pode vir o próximo 🔥', 'Hoje eu durmo bem 😴', 'Que domingo bom! ☀️'] },
  derrota: { emoji: '😔', tops: ['Eu depois de sofrer o gol', 'Torcedor na saída do estádio'], bottoms: ['Já já passa... mentira 💔', 'Só quero chegar em casa 🚌', 'Faz parte, né? 😶'] },
};
const MEME_WEIGHT: Record<string, number> = { goleada: 0.3, vexame: 0.25, fim: 0.35, expulsao: 0.2, classico_v: 0.3, classico_d: 0.2, vitoria: 0.05, derrota: 0.03 };

function memeKind(s: GameState, f: Fixture, result: 'V' | 'E' | 'D'): string | null {
  const my = s.character.clubId;
  const mine = f.home === my ? f.hg : f.ag, theirs = f.home === my ? f.ag : f.hg;
  const diff = Math.abs(mine - theirs);
  const classic = isClassic(f);
  if (diff >= 3) return result === 'V' ? 'goleada' : 'vexame';
  if (f.events.some((e) => e.type === 'gol' && e.minute >= 88)) return 'fim';
  if (f.events.some((e) => e.type === 'vermelho')) return 'expulsao';
  if (classic && result === 'V') return 'classico_v';
  if (classic && result === 'D') return 'classico_d';
  return result === 'V' ? 'vitoria' : result === 'D' ? 'derrota' : null;
}

function addMeme(s: GameState, f: Fixture, kind: string, by: string, top?: string, bottom?: string): Meme {
  const m = ensureMedia(s);
  const seed = MEME_SEEDS[kind] ?? MEME_SEEDS.vitoria;
  const r = R(s);
  const club = clubById(s.character.clubId);
  const meme: Meme = {
    id: uid(s, 'mm'), t: s.now, fixtureId: f.id, kind, by, status: 'novo', emoji: seed.emoji,
    top: top ?? r.pick(seed.tops), bottom: bottom ?? r.pick(seed.bottoms), hue: parseInt(club.colors[0].slice(1, 3), 16) % 360,
  };
  m.memes.unshift(meme);
  if (m.memes.length > 30) m.memes.length = 30;
  return meme;
}

function memeOnMatch(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const kind = memeKind(s, f, result);
  if (!kind) return;
  const m = ensureMedia(s);
  if (m.memes.some((x) => x.fixtureId === f.id)) return;
  const strong = ['goleada', 'vexame', 'fim', 'classico_v', 'classico_d'].includes(kind);
  if (!R(s).chance(strong ? 0.9 : 0.4)) return;
  const meme = addMeme(s, f, kind, 'me');
  notify(s, 'Seu time virou meme 😂', `Saiu um meme do jogo (${meme.top}). Veja na Mídia e decida se posta.`, 'social');
  // rival zoando com meme pronto quando você perde
  const rival = result === 'D' ? s.people.find((p) => isRival(p.clubId, s.character.clubId)) : undefined;
  if (rival && R(s).chance(0.6)) {
    const mine = addMeme(s, f, 'derrota', rival.id, `${first(rival)} te mandando`, 'Chora não, torcedor 🤡');
    pushMsg(s, chatForPerson(ensurePhoneRet(s), rival.id), rival.id, `Olha o que fizeram do seu time 😂 "${mine.top} — ${mine.bottom}"`, {
      replies: [{ label: '😈 Responder com meme', action: `media:meme-rev:${mine.id}` }, { label: '😅 Rir junto', action: 'media:meme-paz:' + mine.id }],
    });
  }
}
function ensurePhoneRet(s: GameState) { ensurePhone(s); return s; }

/** Monta um meme seu sobre o último jogo: tipo + frase de cima e de baixo. */
export function createMeme(s: GameState, kind: string, topIdx: number, bottomIdx: number): Res {
  const m = ensureMedia(s);
  const f = lastPlayed(s);
  const seed = MEME_SEEDS[kind];
  if (!f || !seed) return fail('Sem jogo recente para virar meme.');
  const d = dayIndex(s.now);
  if (m.memesToday.day !== d) m.memesToday = { day: d, n: 0 };
  if (m.memesToday.n >= 3) return fail('Chega de meme por hoje: 3 já está bom 😅');
  m.memesToday.n++;
  addMeme(s, f, kind, 'me', seed.tops[topIdx % seed.tops.length], seed.bottoms[bottomIdx % seed.bottoms.length]);
  return ok('Meme criado! Posta lá na Fotorcida.');
}
export const MEME_KINDS = Object.keys(MEME_SEEDS).map((k) => ({ id: k, ...MEME_SEEDS[k] }));

export function postMeme(s: GameState, id: string): Res {
  const m = ensureMedia(s);
  const ph = ensurePhone(s);
  const meme = m.memes.find((x) => x.id === id);
  if (!meme || meme.by !== 'me') return fail('Meme não encontrado.');
  if (meme.status === 'postado') return fail('Você já postou esse meme.');
  const r = R(s);
  const p = clamp(0.1 + (MEME_WEIGHT[meme.kind] ?? 0.05) + s.fan.reputation / 400 + Math.min(0.15, ph.followers / 60_000), 0, 0.85);
  const viral = r.chance(p);
  const base = Math.round(ph.followers * 0.05 + 12);
  const likes = viral ? Math.round(base * r.int(6, 14) + 120) : Math.round(base * (0.8 + r.next() * 0.8));
  const room = Math.max(0, 1 - ph.followers / followersCeiling(s.fan.reputation));
  const gained = viral ? Math.max(5, Math.round(likes * 0.12 * (0.35 + room))) : Math.round(likes * 0.03 * room);
  const comments: { who: string; text: string; personId?: string }[] = [];
  for (const q of s.people.filter((x) => x.role !== 'conhecido' && x.affinity >= 35).slice(0, 2)) {
    comments.push({ who: first(q), text: isRival(q.clubId, s.character.clubId) ? 'Aff, até o meme é bom 😒' : r.pick(['KKKKKK 😂😂', 'Mandou bem!', 'Salvei pra mandar no grupo', 'Chorei aqui 😭']), personId: q.id });
  }
  if (viral) comments.unshift({ who: `@bolanarede${r.int(10, 99)}`, text: 'Esse meme é a cara do torcedor 😂🔥' }, { who: `@memefc${r.int(10, 99)}`, text: 'Vou compartilhar!! 📣' });
  ph.posts.unshift({ id: uid(s, 'po'), t: s.now, kind: 'zoeira', caption: `${meme.top} — ${meme.bottom}`, place: 'Meme', art: meme.emoji, hue: meme.hue, likes, followersGained: gained, comments });
  if (ph.posts.length > 60) ph.posts.length = 60;
  ph.followers = Math.max(0, ph.followers + gained);
  meme.status = 'postado'; meme.viral = viral; meme.likes = likes;
  s.fan.reputation = clamp(s.fan.reputation + (viral ? 2.5 : 0.4));
  s.needs.happiness = clamp(s.needs.happiness + (viral ? 6 : 1));
  if (viral) {
    m.viral++;
    notify(s, 'Meme VIRALIZOU 🚀', `${likes.toLocaleString('pt-BR')} curtidas e +${gained} seguidores.`, 'social');
    s.inventory.push({ id: uid(s, 'i'), itemId: 'meme', name: `Meme viral: ${meme.bottom}`, category: 'historico', acquiredAt: s.now, note: `${likes.toLocaleString('pt-BR')} curtidas`, displayed: false, value: 0 });
  }
  return ok(viral ? `Viralizou! ${likes.toLocaleString('pt-BR')} curtidas, +${gained} seguidores.` : `Postado: ${likes} curtidas, +${gained} seguidores.`);
}

export function dropMeme(s: GameState, id: string): Res {
  const meme = ensureMedia(s).memes.find((x) => x.id === id);
  if (!meme) return fail('Meme não encontrado.');
  meme.status = 'descartado';
  return ok('Meme guardado no rascunho… ou melhor, na lixeira 🗑️');
}

export const memesNew = (s: GameState) => peekMedia(s).memes.filter((x) => x.by === 'me' && x.status === 'novo').length;

// =====================================================================
// 37. Cabine de rádio e narrador
// =====================================================================

export const BORDOES = ['É GOOOOL do meu timão-coração!', 'Segura que é nosso!', 'Pode escrever, pode apostar!', 'A torcida enlouquece!'];
export const STATIONS = [
  { min: 0, name: 'Rádio Comunitária Jardim FM', base: 40 },
  { min: 12, name: 'Rádio Cidade 98 FM', base: 150 },
  { min: 30, name: 'Rádio Esportiva Nacional', base: 450 },
];
export const stationOf = (fame: number) => STATIONS.filter((x) => fame >= x.min).slice(-1)[0];

export interface Scene { minute: number; text: string; mood: Style; label: string }

export function narrationScenes(s: GameState, f: Fixture): Scene[] {
  const my = s.character.clubId;
  const sc: Scene[] = [];
  const evs = f.events.slice().sort((a, b) => a.minute - b.minute);
  sc.push({ minute: 1, text: 'Bola rolando! A torcida canta e o estádio inteiro vibra.', mood: 'emocao', label: 'Apito inicial' });
  for (const e of evs) {
    const mine = (e.side === 'home') === (f.home === my);
    if (e.type === 'gol') sc.push({ minute: e.minute, text: `${mine ? 'GOL do seu time' : 'Gol do adversário'}! ${e.player} aos ${e.minute}'.`, mood: mine || e.minute >= 80 ? 'emocao' : 'tecnico', label: 'Gol' });
    else if (e.type === 'vermelho') sc.push({ minute: e.minute, text: `Cartão vermelho para ${e.player} aos ${e.minute}'. O jogo muda de cara.`, mood: 'tecnico', label: 'Expulsão' });
    else if (e.type === 'penalti') sc.push({ minute: e.minute, text: `Pênalti marcado aos ${e.minute}'! ${e.player} na bola.`, mood: 'tecnico', label: 'Pênalti' });
    else if (e.type === 'amarelo' && sc.length < 4) sc.push({ minute: e.minute, text: `${e.player} leva o amarelo aos ${e.minute}'. Jogo ficando nervoso.`, mood: 'humor', label: 'Cartão' });
  }
  sc.push({ minute: 90, text: `Fim de papo: ${scoreOf(f)}.`, mood: resultOf(s, f) === 'V' ? 'emocao' : resultOf(s, f) === 'D' ? 'tecnico' : 'humor', label: 'Apito final' });
  // no máximo 5 cenas: apito + 3 melhores lances + final
  const mid = sc.slice(1, -1).slice(0, 3);
  return [sc[0], ...mid, sc[sc.length - 1]].sort((a, b) => a.minute - b.minute);
}

export const narratable = (s: GameState): Fixture[] => myGames(s).filter((f) => f.played && f.kickoff <= s.now && s.now - f.kickoff < 21 * DAY && !peekMedia(s).radio.done.includes(f.id))
  .sort((a, b) => b.kickoff - a.kickoff).slice(0, 5);

export function setBordao(s: GameState, text: string): Res {
  if (!BORDOES.includes(text)) return fail('Bordão inválido.');
  ensureMedia(s).radio.bordao = text;
  return ok('Bordão registrado. A torcida vai repetir! 📻');
}

export function narrate(s: GameState, fixtureId: string, picks: Style[]): Res {
  const m = ensureMedia(s);
  const f = myGames(s).find((x) => x.id === fixtureId);
  if (!f || !f.played) return fail('Escolha um jogo já disputado do seu time.');
  if (m.radio.done.includes(f.id)) return fail('Você já narrou esse jogo.');
  const scenes = narrationScenes(s, f);
  if (picks.length !== scenes.length) return fail('Escolha o estilo de todos os lances.');
  if (s.location.transit) return fail('Em viagem não dá para entrar no ar.');
  if (conflictsWithWork(s, 120)) return fail('Você estaria no trabalho nesse horário.');
  finishActivity(s);
  const r = R(s);
  const st = stationOf(m.radio.fame);
  let score = 0;
  const adj: Record<Style, Style> = { emocao: 'humor', humor: 'tecnico', tecnico: 'emocao' };
  scenes.forEach((sc, i) => { score += picks[i] === sc.mood ? 2 : picks[i] === adj[sc.mood] ? 1 : 0; });
  const max = scenes.length * 2;
  const bordao = !!m.radio.bordao && picks.some((p, i) => p === 'emocao' && scenes[i].label === 'Gol');
  if (bordao) score += 1;
  const q = score / (max + 1);
  const audience = Math.round((30 + m.radio.fame * 7 + peekFollowers(s) * 0.01) * (0.5 + q) * (0.85 + r.next() * 0.3));
  const pay = Math.round(st.base * (0.4 + q) / 5) * 5;
  m.radio.done.push(f.id);
  m.radio.fame += q >= 0.6 ? 3 : q >= 0.35 ? 2 : 1;
  m.radio.log.unshift({ t: s.now, title: scoreOf(f), station: st.name, score, max: max + 1, audience, pay });
  if (m.radio.log.length > 20) m.radio.log.length = 20;
  doTimedAction(s, 'radio', `Na cabine: ${scoreOf(f)}`, 120);
  earn(s, pay, 'renda_extra', `Cabine de rádio: ${st.name}`);
  s.fan.reputation = clamp(s.fan.reputation + (q >= 0.6 ? 1.5 : 0.5));
  s.fan.passion = clamp(s.fan.passion + 0.4);
  s.needs.happiness = clamp(s.needs.happiness + 3 + q * 5);
  s.needs.stress = clamp(s.needs.stress + 2);
  if (m.radio.bordao && bordao) {
    const fan = s.people.find((p) => p.role === 'amigo' || p.role === 'irmao');
    if (fan) { ensurePhone(s); pushMsg(s, chatForPerson(s, fan.id), fan.id, `Ouvi você na ${st.name}! "${m.radio.bordao}" kkkk virou bordão aqui 😂📻`); fan.affinity = clamp(fan.affinity + 2); }
  }
  const verdict = q >= 0.7 ? 'Narração de gala!' : q >= 0.4 ? 'Narração boa.' : 'Narração morna.';
  return ok(`${verdict} ${audience} ouvintes na ${st.name}. +${brl(pay)}.`);
}
const peekFollowers = (s: GameState) => s.phone?.followers ?? 0;

// =====================================================================
// 38. Podcast com amigos
// =====================================================================

export const POD_COST = 150;

export function startPodcast(s: GameState, name: string, cohosts: string[]): Res {
  const m = ensureMedia(s);
  if (m.pod.started) return fail('Seu podcast já existe.');
  const nm = name.trim().slice(0, 32);
  if (nm.length < 3) return fail('Dê um nome ao podcast (mínimo 3 letras).');
  const ids = cohosts.filter((id) => s.people.some((p) => p.id === id)).slice(0, 2);
  const pay = charge(s, POD_COST, 'compras', 'Microfone e edição do podcast');
  if (!pay.ok) return fail(`Precisa de ${brl(POD_COST)} para o microfone.`);
  m.pod = { ...m.pod, started: true, name: nm, cohosts: ids, listeners: 12 + ids.length * 8 };
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id)!;
    p.affinity = clamp(p.affinity + 3);
    ensurePhone(s); pushMsg(s, chatForPerson(s, id), id, `Topei o ${nm}! Bora gravar 🎙️🔥`);
  }
  return ok(`“${nm}” no ar! ${ids.length ? 'Seus amigos toparam.' : 'Você vai sozinho por enquanto.'}`);
}

export function setCohosts(s: GameState, ids: string[]): Res {
  const m = ensureMedia(s);
  if (!m.pod.started) return fail('Crie o podcast primeiro.');
  m.pod.cohosts = ids.filter((id) => s.people.some((p) => p.id === id)).slice(0, 2);
  return ok('Mesa de apresentadores atualizada.');
}

export function podPick(s: GameState, fixtureId: string, h: number, a: number): Res {
  const m = ensureMedia(s);
  if (!m.pod.started) return fail('Crie o podcast primeiro.');
  const f = myGames(s).find((x) => x.id === fixtureId);
  if (!f || f.played || f.kickoff <= s.now) return fail('Só dá para palpitar em jogo que ainda não começou.');
  if (!Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0 || h > 9 || a > 9) return fail('Placar inválido.');
  m.pod.picks[fixtureId] = { h, a };
  return ok(`Palpite no ar: ${clubById(f.home).short} ${h} x ${a} ${clubById(f.away).short}.`);
}

export const podUpcoming = (s: GameState): Fixture[] => myGames(s).filter((f) => !f.played && f.kickoff > s.now).sort((a, b) => a.kickoff - b.kickoff).slice(0, 3);

export const podQuality = (s: GameState): number => {
  const p = peekMedia(s).pod;
  const hosts = p.cohosts.map((id) => s.people.find((x) => x.id === id)).filter((x): x is Person => !!x);
  const chem = hosts.length ? hosts.reduce((a, b) => a + b.affinity, 0) / hosts.length / 100 : 0.2;
  return clamp(0.25 + chem * 0.35 + Math.min(0.2, p.streak * 0.04) + Math.min(0.15, knowledgeTotal(s) / 200) + (hosts.length ? 0.05 : 0), 0, 1);
};

export function recordEpisode(s: GameState): Res {
  const m = ensureMedia(s);
  const p = m.pod;
  if (!p.started) return fail('Crie o podcast primeiro.');
  if (p.lastEp && s.now - p.lastEp < 2 * DAY) return fail('Um episódio a cada 2 dias, ou vira cansaço.');
  if (s.location.transit) return fail('Em viagem não dá para gravar.');
  if (conflictsWithWork(s, 90)) return fail('Você estaria no trabalho nesse horário.');
  finishActivity(s);
  const r = R(s);
  const q = podQuality(s);
  const gain = Math.max(1, Math.round((6 + p.listeners * 0.06) * (0.4 + q) * (0.8 + r.next() * 0.4)));
  p.listeners += gain; p.eps++; p.lastEp = s.now;
  const lp = lastPlayed(s), nx = nextGame(s);
  const topic = nx && nx.kickoff - s.now < 3 * DAY ? `Prévia: ${scoreOfShort(nx)}` : lp ? `Análise: ${scoreOf(lp)}` : 'Papo livre';
  const title = `Ep. ${p.eps} — ${topic}`;
  p.log.unshift({ t: s.now, title, listeners: p.listeners, gain });
  if (p.log.length > 15) p.log.length = 15;
  doTimedAction(s, 'podcast-rec', `Gravando: ${p.name}`, 90);
  s.needs.happiness = clamp(s.needs.happiness + 5);
  s.needs.stress = clamp(s.needs.stress - 3);
  for (const id of p.cohosts) {
    const h = s.people.find((x) => x.id === id);
    if (h) { h.affinity = clamp(h.affinity + 2); h.lastContact = s.now; }
  }
  const h = s.people.find((x) => x.id === p.cohosts[0]);
  if (h && r.chance(0.5)) { ensurePhone(s); pushMsg(s, chatForPerson(s, h.id), h.id, r.pick(['Gravar contigo é a melhor parte da semana 😂🎙️', 'Esse episódio vai bombar, confia!', 'Cortei o trecho da piada, ficou ótimo 😅'])); }
  return ok(`${title} no ar: +${gain} ouvintes (${p.listeners} no total).`);
}
const scoreOfShort = (f: Fixture) => `${clubById(f.home).short} x ${clubById(f.away).short}`;

function podOnMatch(s: GameState, f: Fixture) {
  const p = s.media?.pod;
  const pick = p?.picks[f.id];
  if (!p || !pick) return;
  delete p.picks[f.id];
  const exact = pick.h === f.hg && pick.a === f.ag;
  const out = (a: number, b: number) => (a > b ? 1 : a < b ? -1 : 0);
  const right = out(pick.h, pick.a) === out(f.hg, f.ag);
  if (exact) {
    p.hits++; p.streak++;
    const g = Math.round(p.listeners * 0.12 + 6);
    p.listeners += g;
    notify(s, 'Palpite cravado! 🎯', `Você acertou o placar no ${p.name}: +${g} ouvintes.`, 'sucesso');
  } else if (right) {
    p.hits++; p.streak++;
    const g = Math.round(p.listeners * 0.04 + 2);
    p.listeners += g;
    notify(s, 'Palpite certo 👍', `Acertou o resultado no ${p.name}: +${g} ouvintes.`, 'info');
  } else {
    p.misses++; p.streak = 0;
    const l = Math.round(p.listeners * 0.03);
    p.listeners = Math.max(5, p.listeners - l);
    notify(s, 'Palpite furou 😅', `Os ouvintes do ${p.name} tiraram sarro (-${l}).`, 'info');
  }
}

function podDaily(s: GameState) {
  const p = s.media?.pod;
  if (!p?.started) return;
  if (p.lastEp && s.now - p.lastEp > 10 * DAY) p.listeners = Math.max(5, Math.round(p.listeners * 0.985));
  const { m } = dateParts(s.now);
  if (p.paidMonth !== m && p.listeners >= 400) {
    const pay = Math.round(p.listeners * 0.5 / 5) * 5;
    p.paidMonth = m; p.income += pay;
    earn(s, pay, 'renda_extra', `Patrocínio do podcast ${p.name}`);
    notify(s, 'Patrocínio do podcast 🎙️', `${brl(pay)} de anunciantes do ${p.name}.`, 'dinheiro');
  } else if (p.paidMonth !== m) p.paidMonth = m;
}

// =====================================================================
// 39. Programa de TV de debate
// =====================================================================

const TV_SHOWS = ['Mesa Redonda Bola Quente', 'Debate Cartola Fechada', 'Resenha na Telinha', 'Arquibancada em Debate'];
const PUNDITS = ['o ex-comentarista Dr. Marcão', 'o colunista Luciano Seca', 'a especialista Vanda Lopes', 'o analista Tavinho Tático'];

export function tvInviteActive(s: GameState) {
  const i = peekMedia(s).tv.invite;
  return i && i.until > s.now ? i : null;
}

function tvDaily(s: GameState) {
  const m = ensureMedia(s);
  if (m.tv.invite && m.tv.invite.until <= s.now) m.tv.invite = undefined;
  if (m.tv.invite || s.now - m.tv.lastInviteAt < 14 * DAY) return;
  const fame = (m.pod.started && m.pod.listeners >= 120 ? 1 : 0) + (m.radio.fame >= 8 ? 1 : 0) + (m.viral >= 1 ? 1 : 0) + ((s.phone?.followers ?? 0) >= 2500 ? 1 : 0);
  if (!fame || !R(s).chance(0.08 + fame * 0.07)) return;
  const show = R(s).pick(TV_SHOWS);
  m.tv.invite = { id: uid(s, 'tv'), show, until: s.now + 4 * DAY };
  m.tv.lastInviteAt = s.now;
  notify(s, 'Convite de TV 📺', `O “${show}” quer você no debate! Responda em 4 dias na Mídia.`, 'sucesso');
}

export interface Topic { title: string; opts: { id: 'arg' | 'pol' | 'dip'; label: string; hint: string }[] }
export function debateTopics(s: GameState): Topic[] {
  const lp = lastPlayed(s), nx = nextGame(s), club = clubById(s.character.clubId);
  const rival = clubById(club.rivals[0] ?? s.character.clubId);
  const opts: Topic['opts'] = [
    { id: 'arg', label: '🧠 Argumento', hint: 'Dados e história. Rende com cultura de torcedor.' },
    { id: 'pol', label: '🔥 Polêmica', hint: 'Arrisca: ou viraliza, ou queima.' },
    { id: 'dip', label: '🤝 Diplomacia', hint: 'Seguro e sem graça.' },
  ];
  return [
    { title: lp ? `A atuação do ${club.short} em ${scoreOf(lp)} foi boa?` : `O momento do ${club.short} é de crescimento?`, opts },
    { title: nx ? `O ${club.short} é favorito contra ${oppOf(s, nx).short}?` : `O ${club.short} briga por título este ano?`, opts },
    { title: `${club.short} x ${rival.short}: quem vive o melhor momento?`, opts },
  ];
}

export function tvDebate(s: GameState, picks: ('arg' | 'pol' | 'dip')[]): Res {
  const m = ensureMedia(s);
  const inv = tvInviteActive(s);
  if (!inv) return fail('Nenhum convite de TV ativo.');
  const topics = debateTopics(s);
  if (picks.length !== topics.length) return fail('Responda as três perguntas.');
  if (s.location.transit) return fail('Em viagem não dá para ir ao estúdio.');
  if (conflictsWithWork(s, 180)) return fail('Você estaria no trabalho nesse horário.');
  finishActivity(s);
  const r = R(s);
  const know = Math.min(0.4, knowledgeTotal(s) / 100);
  let share = 8, polWin = false, polLose = false;
  const lines: string[] = [];
  picks.forEach((p, i) => {
    if (p === 'arg') { if (r.chance(0.45 + know)) { share += 3; lines.push(`Argumento certeiro sobre “${topics[i].title}”.`); } else lines.push('Argumento até bom, mas ninguém prestou atenção.'); }
    else if (p === 'pol') { if (r.chance(0.5)) { share += 5; polWin = true; lines.push('Sua polêmica incendiou a mesa! 🔥'); } else { share -= 3; polLose = true; lines.push('A polêmica não colou e você levou um chega-pra-lá.'); } }
    else { share += 2; lines.push('Postura equilibrada e educada.'); }
  });
  share = Math.max(2, share);
  const pay = Math.round((300 + share * 40) / 10) * 10;
  const ph = ensurePhone(s);
  const room = Math.max(0, 1 - ph.followers / followersCeiling(s.fan.reputation));
  const gained = Math.round(share * 9 * (0.4 + room));
  ph.followers += gained;
  m.tv.shows++; m.tv.best = Math.max(m.tv.best, share); m.tv.invite = undefined;
  const punditLine = `Contra ${r.pick(PUNDITS)}.`;
  m.tv.log.unshift({ t: s.now, show: inv.show, share, pay, line: `${punditLine} ${lines.join(' ')}` });
  if (m.tv.log.length > 12) m.tv.log.length = 12;
  doTimedAction(s, 'tv', `No estúdio: ${inv.show}`, 180);
  earn(s, pay, 'renda_extra', `Participação no ${inv.show}`);
  s.fan.reputation = clamp(s.fan.reputation + 1 + share / 6);
  s.needs.stress = clamp(s.needs.stress + 4);
  s.needs.happiness = clamp(s.needs.happiness + 5);
  if (polWin) {
    m.viral++;
    const f = lastPlayed(s);
    if (f) addMeme(s, f, 'vitoria', 'me', 'Torcedor no debate da TV', 'Soltou o verbo e a mesa parou 😳');
  }
  if (polLose) {
    const rival = s.people.find((p) => isRival(p.clubId, s.character.clubId));
    if (rival) { ensurePhone(s); pushMsg(s, chatForPerson(s, rival.id), rival.id, 'Te vi na TV falando bobagem 😂📺'); }
  }
  return ok(`Audiência de ${share} pontos! +${brl(pay)} e +${gained} seguidores.`);
}

// =====================================================================
// 42. Rivalidade com colega de trabalho
// =====================================================================

export function officeRival(s: GameState): Person | undefined {
  const id = peekMedia(s).office.rivalId;
  return id ? s.people.find((p) => p.id === id) : undefined;
}

function ensureOfficeRival(s: GameState): Person | undefined {
  if (!s.job) return undefined;
  const m = ensureMedia(s);
  let p = officeRival(s);
  if (p) return p;
  p = s.people.find((x) => x.role === 'colega' && isRival(x.clubId, s.character.clubId));
  if (!p) {
    const rivals = clubById(s.character.clubId).rivals;
    if (!rivals.length) return undefined;
    p = makePerson(s, 'colega', { clubId: R(s).pick(rivals), affinity: 38 });
    s.people.push(p);
    ensurePhone(s);
    syncAutoGroups(s);
    pushMsg(s, chatForPerson(s, p.id), p.id, `E aí, ${s.character.firstName}! Sou ${first(p)}, do ${s.job.company}. Torço pro ${clubById(p.clubId).short}, já sabe: vou te zoar nos jogos 😎`);
  }
  m.office.rivalId = p.id;
  return p;
}

function officeOnMatch(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const p = ensureOfficeRival(s);
  if (!p) return;
  const m = ensureMedia(s);
  const o = m.office;
  ensurePhone(s);
  const chat = chatForPerson(s, p.id);
  const club = clubById(s.character.clubId), his = clubById(p.clubId);
  const score = scoreOf(f);
  const classic = isClassic(f) && (f.home === p.clubId || f.away === p.clubId);
  const pts = classic ? 2 : 1;
  if (result === 'V') o.me += pts; else if (result === 'D') o.him += pts;
  // aposta do almoço
  if (o.bet && o.bet.fixtureId === f.id) {
    const { stake } = o.bet;
    o.bet = undefined;
    if (result === 'V') { earn(s, stake, 'outros', `Aposta com ${first(p)}`); o.paid += stake; pushMsg(s, chat, p.id, `Tá, tá... Pix de ${brl(stake)} enviado. O café de hoje é por minha conta 😤☕`); }
    else if (result === 'D') { charge(s, stake, 'outros', `Aposta com ${first(p)}`); o.paid -= stake; pushMsg(s, chat, p.id, `${brl(stake)} caindo na minha conta! Quem manda ser ${club.short}? 🤡`); }
    else pushMsg(s, chat, p.id, 'Empatou, aposta cancelada. Fica pra próxima 🤝');
  }
  if (!R(s).chance(0.75) && !classic) return;
  if (result === 'D') {
    pushMsg(s, chat, p.id, R(s).pick([`${score} 🤡 Segunda-feira vou trazer pão de queijo... pra comemorar!`, `Pelo menos o ${club.short} tem um bom cantor... de choro 😂`, `Pode vir cedo, que a resenha de segunda vai ser longa 😈`]), {
      replies: [{ label: '😤 Rebater', action: `media:off:rebater:${f.id}` }, { label: '🤝 Levar na esportiva', action: `media:off:paz:${f.id}` }],
    });
  } else if (result === 'V' && (p.clubId === (f.home === s.character.clubId ? f.away : f.home) || R(s).chance(0.5))) {
    pushMsg(s, chat, p.id, R(s).pick([`Nem fala comigo hoje... ${his.short} também joga no escritório? 😒`, 'Foi sorte! Segunda você vai ver 😤', `${score}... tá, vou pagar o cafezinho de segunda ☕😤`]), {
      replies: [{ label: '😈 Zoar', action: `media:off:zoar:${f.id}` }, { label: '☕ Chamar pro café', action: `media:off:paz:${f.id}` }],
    });
  }
}

function officeDaily(s: GameState) {
  if (!s.job) return;
  const p = ensureOfficeRival(s);
  if (!p) return;
  const o = ensureMedia(s).office;
  const nx = nextGame(s);
  if (!nx || o.bet || nx.kickoff - s.now > 3 * DAY || s.now - o.lastTalk < 4 * DAY || !R(s).chance(0.35)) return;
  o.lastTalk = s.now;
  const stake = isClassic(nx) ? 50 : 30;
  pushMsg(s, chatForPerson(s, p.id), p.id, `Bora apostar? Quem perder ${scoreOfShort(nx)} paga ${brl(stake)} no Pix e o café da semana ☕`, {
    replies: [{ label: `✅ Fechado (${brl(stake)})`, action: `media:off:bet:${nx.id}:${stake}` }, { label: '🙅 Não aposto', action: `media:off:nobet:${nx.id}` }],
  });
}

// =====================================================================
// 43. Grupo da família que briga por futebol
// =====================================================================

function famOnMatch(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const fam = s.people.filter(isFamily);
  if (fam.length < 2) return;
  const m = ensureMedia(s);
  const fm = m.fam;
  if (fm.silentUntil > s.now || fm.muteUntil > s.now) return;
  const classic = isClassic(f);
  if (!R(s).chance(classic ? 0.9 : result === 'E' ? 0.2 : 0.45)) return;
  ensurePhone(s);
  syncAutoGroups(s);
  const chat = s.phone.chats.find((c) => c.id === 'familia');
  if (!chat) return;
  const r = R(s);
  const club = clubById(s.character.clubId);
  const other = fam.filter((p) => p.clubId !== s.character.clubId);
  const a = other.length ? r.pick(other) : r.pick(fam);
  const b = r.pick(fam.filter((p) => p.id !== a.id));
  const score = scoreOf(f);
  const rivalClub = clubById(a.clubId).short;
  const l1 = result === 'D'
    ? r.pick([`${score}! Eu avisei que esse ${club.short} não ia a lugar nenhum 😤`, `Hahaha o ${club.short}? Vergonha da família 😂`, `Quem manda torcer pra ${club.short}, né? ${rivalClub} é que é time`])
    : result === 'V'
      ? r.pick([`Tá, ganhou. Mas foi no sufoco, hein! ${score} 🙄`, `Juiz ajudou, sem dúvida. ${rivalClub} é que merecia...`, `Hoje foi sorte do ${club.short}, vai por mim`])
      : r.pick([`Empate? Quem sabe jogar é ${rivalClub} 😒`, `${score}... time sem graça`]);
  const l2 = r.pick(['Aí não, hein! Respeita o time do menino(a)!', 'Domingo é dia de paz, gente 🙏', 'Kkkkk lá vem esse papo de novo', `${club.short} é muito melhor que isso que você tá falando!`, 'Para de briga, que o almoço tá esfriando 🍖']);
  pushMsg(s, chat, a.id, l1, {
    replies: [{ label: '🔥 Entrar na briga', action: `media:fam:briga:${a.id}` }, { label: '🕊️ Apaziguar', action: `media:fam:paz:${a.id}` }, { label: '🔇 Silenciar 1 dia', action: `media:fam:mute:${a.id}` }],
  });
  pushMsg(s, chat, b.id, l2);
  fm.fights++; fm.lastFight = s.now;
  fm.peace = clamp(fm.peace - (classic ? 5 : 2) - (result === 'D' ? 2 : 0));
  if (fm.peace < 20) {
    fm.silentUntil = s.now + 3 * DAY;
    notify(s, 'Família sem se falar 😶', 'A briga do grupo esfriou o clima. Tente fazer as pazes na Mídia.', 'info');
  }
}

export function famPeace(s: GameState): Res {
  const fm = ensureMedia(s).fam;
  if (s.now - fm.lastPeace < 5 * DAY) return fail('Já fez as pazes há pouco. Espere uns dias.');
  if (s.location.transit) return fail('Em viagem não dá para reunir a família.');
  const fam = s.people.filter(isFamily);
  if (!fam.length) return fail('Sem família cadastrada.');
  if (conflictsWithWork(s, 150)) return fail('Você estaria no trabalho nesse horário.');
  const pay = charge(s, 80, 'familia', 'Churrasco das pazes');
  if (!pay.ok) return fail('Sem saldo para o churrasco (R$ 80).');
  finishActivity(s);
  doTimedAction(s, 'familia', 'Churrasco das pazes', 150);
  fm.peace = clamp(fm.peace + 35);
  fm.silentUntil = 0; fm.lastPeace = s.now;
  for (const p of fam) { p.affinity = clamp(p.affinity + 4); p.lastContact = s.now; }
  s.needs.happiness = clamp(s.needs.happiness + 6);
  s.needs.stress = clamp(s.needs.stress - 5);
  ensurePhone(s);
  const chat = s.phone.chats.find((c) => c.id === 'familia');
  if (chat) pushMsg(s, chat, fam[0].id, 'Foi bom reunir todo mundo. Futebol só se discute depois da sobremesa 😂❤️');
  return ok('Pazes feitas com churrasco. Clima da família renovado 🍖');
}

// ---------- respostas das conversas (chips 'media:*') ----------

export function mediaReply(s: GameState, sender: Person | undefined, action: string): Res {
  const [, group, a, b, c] = action.split(':');
  const m = ensureMedia(s);
  const r = R(s);
  ensurePhone(s);
  if (group === 'fam') {
    const fm = m.fam;
    const fam = s.people.filter(isFamily);
    const chat = s.phone.chats.find((x) => x.id === 'familia');
    if (a === 'briga') {
      fm.peace = clamp(fm.peace - 8);
      for (const p of fam) if (p.id === b) p.affinity = clamp(p.affinity - 3);
      s.fan.passion = clamp(s.fan.passion + 0.5);
      s.needs.stress = clamp(s.needs.stress + 4);
      if (chat) pushMsg(s, chat, 'me', r.pick(['Respeita meu time! Hoje não é dia pra isso 😤', 'Pode vir, que eu tenho argumento até pra ontem ⚽']));
      if (fm.peace < 20) { fm.silentUntil = s.now + 3 * DAY; notify(s, 'Família sem se falar 😶', 'A discussão azedou. Faça as pazes na Mídia.', 'info'); }
      return ok('Você entrou na briga. Paz da família caiu.');
    }
    if (a === 'paz') {
      fm.peace = clamp(fm.peace + 8);
      for (const p of fam) p.affinity = clamp(p.affinity + (p.id === b ? 3 : 1));
      if (chat) pushMsg(s, chat, 'me', r.pick(['Gente, é só futebol! Bora comer um bolo 🍰', 'Cada um com seu time e todo mundo em paz 🕊️']));
      return ok('Você acalmou a família. Paz +8.');
    }
    fm.muteUntil = s.now + DAY;
    fm.peace = clamp(fm.peace + 2);
    return ok('Grupo silenciado por 1 dia.');
  }
  if (group === 'off' && sender) {
    const o = m.office;
    const chat = chatForPerson(s, sender.id);
    if (a === 'rebater' || a === 'zoar') {
      pushMsg(s, chat, 'me', a === 'zoar' ? r.pick(['Segunda o café é por sua conta, hein? ☕😈', 'Vou imprimir o placar e colar na sua mesa 😂']) : r.pick(['Quem ri por último ri melhor, colega 😤', 'Aproveita enquanto dura!']));
      sender.affinity = clamp(sender.affinity - 2);
      s.fan.reputation = clamp(s.fan.reputation + 1);
      s.needs.happiness = clamp(s.needs.happiness + 3);
      // provocar demais chama a atenção do chefe
      if (s.job && r.chance(0.12 + o.warnings * 0.08)) {
        o.warnings++;
        s.job.performance = clamp(s.job.performance - 4);
        notify(s, 'O chefe ouviu a zoeira 😬', 'A resenha de futebol atrapalhou o expediente. Desempenho -4.', 'info');
        return ok('A zoeira rendeu... e o chefe ouviu. Desempenho -4.');
      }
      return ok('Zoeira trocada. Cuidado para não passar do ponto.');
    }
    if (a === 'paz') {
      pushMsg(s, chat, 'me', r.pick(['Faz parte! Segunda a gente toma um café ☕🤝', 'Respeito seu time, pode crer 🤝']));
      sender.affinity = clamp(sender.affinity + 4);
      s.needs.stress = clamp(s.needs.stress - 2);
      return ok(`${first(sender)} gostou da postura. Afinidade +4.`);
    }
    if (a === 'bet') {
      const stake = Number(c);
      if (!b || !(stake > 0)) return fail('Aposta inválida.');
      o.bet = { fixtureId: b, stake };
      pushMsg(s, chat, 'me', `Fechado! ${brl(stake)} e o café 😎`);
      pushMsg(s, chat, sender.id, 'Pode ir separando o dinheiro 😏');
      return ok(`Aposta de ${brl(stake)} com ${first(sender)}.`);
    }
    if (a === 'nobet') { pushMsg(s, chat, 'me', 'Hoje passo, valeu 🙏'); pushMsg(s, chat, sender.id, 'Amarelou! 🐔'); return ok('Aposta recusada.'); }
  }
  if (group === 'meme-rev' || group === 'meme-paz') {
    const meme = m.memes.find((x) => x.id === a);
    if (!meme) return fail('Meme não encontrado.');
    meme.status = 'respondido';
    if (sender) {
      const chat = chatForPerson(s, sender.id);
      if (group === 'meme-rev') {
        const win = r.chance(0.5 + s.fan.reputation / 400);
        pushMsg(s, chat, 'me', 'Toma essa 😈 [meme: "O rival olhando a tabela" — "Quem era mesmo o time pequeno?"]');
        pushMsg(s, chat, sender.id, win ? 'Kkkkk essa foi boa, admito 😂' : 'Meme fraco, tenta de novo 🥱');
        sender.affinity = clamp(sender.affinity + (win ? 2 : -2));
        s.needs.happiness = clamp(s.needs.happiness + (win ? 3 : -1));
        return ok(win ? 'Seu meme calou o rival!' : 'O rival não curtiu o seu meme.');
      }
      pushMsg(s, chat, 'me', 'Kkkkk essa foi boa, tá perdoado 😂');
      sender.affinity = clamp(sender.affinity + 3);
      return ok('Você riu junto. Afinidade +3.');
    }
    return ok('Respondido.');
  }
  return ok('');
}

// =====================================================================
// Ganchos do motor
// =====================================================================

export function mediaOnMatch(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  ensureMedia(s);
  paperOnMatch(s, f, result);
  memeOnMatch(s, f, result);
  podOnMatch(s, f);
  officeOnMatch(s, f, result);
  famOnMatch(s, f, result);
}

export function mediaDaily(s: GameState) {
  const m = ensureMedia(s);
  podDaily(s);
  tvDaily(s);
  officeDaily(s);
  if (m.fam.peace < 70 && m.fam.silentUntil < s.now) m.fam.peace = clamp(m.fam.peace + 1);
  // jornais velhos saem da pilha (mantém os guardados)
  m.paper = m.paper.filter((c) => c.kept || s.now - c.t < 60 * DAY);
}

/** Selo do app Mídia: edições novas, memes novos e convite de TV. */
export const mediaBadge = (s: GameState) => paperUnread(s) + memesNew(s) + (tvInviteActive(s) ? 1 : 0);
