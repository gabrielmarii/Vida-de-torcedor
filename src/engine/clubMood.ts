// Humor do clube: festa de título (carreata, ponto facultativo, churrasco, memória) e crise
// (sequência ruim, protesto pacífico, demissão do técnico, rebaixamento, boicote ao estádio).
// Tudo sem violência. Observador: sim.ts chama clubMoodStep (15 min), clubMoodDaily, clubMoodOnFullTime,
// clubMoodOnCoach e clubMoodOnSeason; o estado mora em s.clubMood (ensureClubMood migra saves).
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { BOSS, syncBossChat } from './conversa';
import { freqMult } from './chatSpont';
import { divisionsOf, standings } from './league';
import { clubHue, recordMemory } from './memories';
import { isFamilyRole } from './people';
import { addMoment, chatForPerson, ensurePhone, followersCeiling, pushMsg } from './phone';
import { chargeAny } from './sim';
import { addPresence, torcidaActive } from './torcida';
import { DAY, HOUR, dayKey, fmtDate, startOfDay } from './time';
import type { Fixture, GameState, Person } from './types';
import { R, clamp, notify } from './util';
import { shiftOn } from './work';

export interface Fest {
  key: string;
  name: string;
  trophy: string;
  tier: 'major' | 'minor';
  t: number;
  /** etapas já disparadas e escolhas feitas */
  sent: string[];
  done?: boolean;
  score?: string;
}

export interface ClubMoodState {
  fests: Fest[];
  /** euforia pós-título (0-100), cai todo dia */
  euphoria: number;
  /** jogos seguidos sem vencer / derrotas seguidas / vitórias seguidas (só do seu time) */
  winless: number;
  losses: number;
  wins: number;
  /** 0 calmo, 1 fase ruim, 2 crise, 3 caos */
  level: 0 | 1 | 2 | 3;
  /** maior nível que já gerou evento nesta crise */
  levelSent: number;
  boycottUntil?: number;
  /** novo técnico: jogos de lua de mel restantes */
  honeymoon?: number;
  log: { t: number; text: string }[];
}

export function ensureClubMood(s: GameState): ClubMoodState {
  if (!s.clubMood || !Array.isArray(s.clubMood.fests)) s.clubMood = { fests: [], euphoria: 0, winless: 0, losses: 0, wins: 0, level: 0, levelSent: 0, log: [] };
  return s.clubMood;
}

const my = (s: GameState) => s.character.clubId;
const clubShort = (s: GameState) => clubById(my(s)).name;

function log(m: ClubMoodState, s: GameState, text: string) {
  m.log.unshift({ t: s.now, text });
  if (m.log.length > 30) m.log.length = 30;
}

function friends(s: GameState, n = 3): Person[] {
  return s.people.filter((p) => (p.role === 'amigo' || p.role === 'parceiro' || p.role === 'irmao') && p.affinity >= 25).sort((a, b) => b.affinity - a.affinity).slice(0, n);
}
function say(s: GameState, who: Person, text: string) {
  ensurePhone(s);
  pushMsg(s, chatForPerson(s, who.id), who.id, text);
}
const boycotting = (s: GameState) => (ensureClubMood(s).boycottUntil ?? 0) > s.now;

function push(s: GameState, id: string, emoji: string, title: string, body: string, options: { label: string; action: string; hint?: string }[], data: Record<string, string | number> = {}) {
  if (s.pendingEvents.some((e) => e.id === id)) return;
  s.pendingEvents.push({ id, t: s.now, title, emoji, body, options, data });
}

// ======================= FESTA DE TÍTULO =======================

const MAJOR_COMPS = new Set(['brasileirao', 'copa', 'libertadores', 'intercontinental', 'mundial', 'champions']);
export const isMajorTitle = (comp: Fixture['comp']) => MAJOR_COMPS.has(comp);

/** Começa a festa (uma por título). Chamado quando o seu time é campeão. */
export function titleFestStart(s: GameState, info: { key: string; name: string; trophy: string; major: boolean; score?: string }) {
  const m = ensureClubMood(s);
  if (m.fests.some((f) => f.key === info.key)) return;
  m.fests.push({ key: info.key, name: info.name, trophy: info.trophy, tier: info.major ? 'major' : 'minor', t: s.now, sent: [], score: info.score });
  if (m.fests.length > 30) m.fests.splice(0, m.fests.length - 30);
  m.euphoria = Math.max(m.euphoria, info.major ? 100 : 65);
  // título acalma a crise
  m.winless = 0; m.losses = 0; m.level = 0; m.levelSent = 0; m.honeymoon = undefined;
  if (m.boycottUntil) m.boycottUntil = undefined;
  log(m, s, `Campeão: ${info.name}`);
  ensurePhone(s);
  const gain = Math.round((info.major ? 0.04 : 0.015) * s.phone.followers) + R(s).int(10, 60);
  s.phone.followers = Math.min(followersCeiling(s.fan.reputation), s.phone.followers + gain);
}

const activeFests = (m: ClubMoodState) => m.fests.filter((f) => !f.done);
const hasKey = (f: Fest, k: string) => f.sent.some((x) => x === k || x.startsWith(`${k}:`));

/** Passo da simulação (15 min): etapas da festa. */
export function clubMoodStep(s: GameState, _t0: number, t1: number) {
  const m = s.clubMood;
  if (!m || !m.fests.length) return;
  for (const f of activeFests(m)) {
    const day0 = startOfDay(f.t);
    // ponto facultativo: decretado à noite, vale para o dia seguinte
    if (f.tier === 'major' && !f.sent.includes('feriado') && t1 >= f.t + 2 * HOUR) {
      f.sent.push('feriado');
      const next = day0 + DAY;
      const k = dayKey(next);
      const works = !!s.job && !!shiftOn(s.job, next);
      const city = cityById(s.character.homeCityId).name;
      if (s.job && works) {
        s.job.dayOffs.push(k);
        (s.job.paidOffs ??= []).push(k);
        syncBossChat(s);
        const c = s.phone.chats.find((x) => x.id === BOSS);
        if (c) pushMsg(s, c, BOSS, `Parabéns pelo título! A cidade decretou ponto facultativo amanhã (${fmtDate(next)}). Tá liberado, aproveita! 🏆`);
      }
      notify(s, 'Feriado de torcedor 🎺', `${city} amanheceu em festa: ${f.name} vira ponto facultativo em ${fmtDate(next)}.${works ? ' Você está liberado do trabalho, com o dia pago.' : ''}`, 'sucesso');
    }
    // carreata, 17h do dia seguinte
    if (!f.sent.includes('carreata') && t1 >= day0 + DAY + 17 * HOUR && t1 < day0 + 3 * DAY) {
      f.sent.push('carreata');
      const car = !!s.car;
      push(s, `ev-cm-carreata-${f.key}`, '🚗', `Carreata do título: ${f.trophy}`,
        `A cidade se juntou na avenida: buzinas, bandeiras e fogos para comemorar ${f.name}. ${car ? 'Seu carro está pronto para entrar no comboio.' : 'Sem carro, mas a galera te dá carona.'}`,
        [car ? { label: '🚗 Entrar na carreata', action: 'cm:carreata', hint: 'R$ 60 de combustível e bandeira' } : { label: '🚐 Pegar carona com a galera', action: 'cm:carreata', hint: 'R$ 30' },
          { label: '📣 Bandeira na calçada', action: 'cm:calcada', hint: 'de graça' }, { label: '🏠 Ficar em casa', action: 'cm:casa' }], { fest: f.key });
    }
    // churrasco do título (só os grandes), meio-dia do segundo dia
    if (f.tier === 'major' && !f.sent.includes('churrasco') && t1 >= day0 + 2 * DAY + 12 * HOUR && t1 < day0 + 4 * DAY) {
      f.sent.push('churrasco');
      push(s, `ev-cm-churrasco-${f.key}`, '🍖', `Churrasco do título`,
        `Faixa na laje, carvão aceso e cerveja gelada. Com quem você comemora ${f.name}?`,
        [{ label: '👨‍👩‍👧 Com a família', action: 'cm:ch-familia', hint: 'R$ 150' }, { label: '🍻 Com a galera', action: 'cm:ch-galera', hint: 'R$ 120' },
          ...(torcidaActive(s) ? [{ label: '🥁 Com a torcida organizada', action: 'cm:ch-torcida', hint: 'de graça' }] : [])], { fest: f.key });
    }
    // fechamento: memória
    if (!f.done && t1 >= day0 + 4 * DAY && (f.tier === 'minor' || hasKey(f, 'churrasco-ok') || t1 >= day0 + 5 * DAY)) {
      f.done = true;
      const did = f.sent.filter((x) => x.includes(':')).map((x) => x.split(':')[1]);
      recordMemory(s, {
        key: `festa-${f.key}`, category: 'titulo', art: '🎊', hue: clubHue(s), place: cityById(s.character.homeCityId).name,
        title: `A festa do título: ${f.name}`,
        desc: `${f.score ? f.score + '. ' : ''}A cidade parou para ${clubShort(s)}: ${f.tier === 'major' ? 'ponto facultativo, ' : ''}carreata, bandeira na janela e a taça na boca de todo mundo.`,
        details: [{ label: 'Título', value: `${f.trophy} ${s.league.season}` }, ...(did.length ? [{ label: 'Você', value: did.join(', ') }] : [])],
      });
    }
  }
}

function festOf(s: GameState, data: Record<string, string | number> | undefined): Fest | undefined {
  return ensureClubMood(s).fests.find((f) => f.key === String(data?.fest));
}

// ======================= CRISE =======================

const LEVEL_LABEL = ['Calmo', 'Fase ruim', 'Crise', 'Caos'] as const;
export const crisisLabel = (lvl: number) => LEVEL_LABEL[lvl] ?? 'Calmo';

function inRelegationZone(s: GameState): boolean {
  const L = s.league;
  if (!divisionsOf(L).a.includes(my(s))) return false;
  const rows = standings(L, 'brasileirao');
  const me = rows.findIndex((r) => r.clubId === my(s));
  return me >= rows.length - 4 && rows[me].p >= 10;
}

function computeLevel(s: GameState, m: ClubMoodState): 0 | 1 | 2 | 3 {
  const board = s.league.boardApproval[my(s)] ?? 60;
  let lvl: 0 | 1 | 2 | 3 = 0;
  if (m.winless >= 4 || m.losses >= 3) lvl = 1;
  if (m.winless >= 6 || board < 40 || (m.winless >= 3 && inRelegationZone(s))) lvl = 2;
  if (m.winless >= 9 || (board < 40 && m.winless >= 6)) lvl = 3;
  return lvl;
}

/** Apito final de um jogo do seu time (sim.ts). */
export function clubMoodOnFullTime(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  if (f.home !== my(s) && f.away !== my(s)) return;
  const m = ensureClubMood(s);
  if (result === 'V') { m.winless = 0; m.losses = 0; m.wins++; } else { m.wins = 0; m.winless++; m.losses = result === 'D' ? m.losses + 1 : 0; }
  if (m.honeymoon) m.honeymoon = Math.max(0, m.honeymoon - 1);
  const prev = m.level;
  let lvl = computeLevel(s, m);
  if (result === 'V' && prev > 0) lvl = Math.max(lvl, (prev - 1) as 0 | 1 | 2 | 3) as 0 | 1 | 2 | 3;
  if (result === 'V' && m.wins >= 2) lvl = computeLevel(s, m);
  m.level = lvl;
  if (lvl === 0) m.levelSent = 0;
  else if (lvl < m.levelSent) m.levelSent = lvl;
  if (lvl > m.levelSent) { m.levelSent = lvl; crisisEvent(s, m, lvl as 1 | 2 | 3); }
  // boicote: vitória faz bater a saudade
  if (result === 'V' && boycotting(s)) {
    push(s, `ev-cm-volta-${f.id}`, '💚', 'Bateu a saudade da arquibancada',
      `O time venceu (${f.hg} x ${f.ag}) e você assistiu de longe. Voltar ao estádio?`,
      [{ label: '🏟️ Voltar a torcer no estádio', action: 'cm:volta' }, { label: '⏳ Mais um tempo longe', action: 'cm:ok' }]);
  }
}

function crisisEvent(s: GameState, m: ClubMoodState, lvl: 1 | 2 | 3) {
  const club = clubById(my(s));
  const opts = lvl === 1
    ? [{ label: '💪 Postar apoio ao time', action: 'cm:apoiar', hint: 'reputação' }, { label: '😤 Cobrar o time nas redes', action: 'cm:cobrar', hint: 'arriscado' }, { label: '🤐 Não falar no assunto', action: 'cm:ok' }]
    : [{ label: '📣 Protesto pacífico no CT', action: 'cm:protesto', hint: '1h30' }, { label: '👏 Apoiar no treino aberto', action: 'cm:treino', hint: '1h' }, { label: '🚫 Parar de ir ao estádio por 3 semanas', action: 'cm:boicote' }];
  const streak = m.losses >= 3 && m.losses >= m.winless ? `${m.losses} derrotas seguidas` : `${m.winless} jogos sem vitória`;
  const title = lvl === 1 ? `Fase ruim do ${club.name}` : lvl === 2 ? `Crise no ${club.name}` : `Caos no ${club.name}`;
  const body = lvl === 1
    ? `${streak}. A Resenha só fala disso e o humor da torcida pesa. Como reagir?`
    : lvl === 2
      ? `A torcida perdeu a paciência: ${m.winless} jogos sem vencer e a diretoria sob pressão. Organizados chamam um protesto pacífico no CT. Como você lida?`
      : `O clima está pesado: ${streak}, faixas de cobrança e a imprensa pedindo mudanças. O que você faz?`;
  push(s, `ev-cm-crise-${lvl}-${s.now}`, lvl === 1 ? '😟' : lvl === 2 ? '📣' : '🆘', title, body, opts, { lvl });
  const r = R(s);
  if (freqMult(s) > 0) for (const p of friends(s, 2)) say(s, p, r.pick([`Esse time tá me tirando o sono 😩`, `Tá feia a coisa, hein. Dá pra aguentar? 💔`, `Já tô evitando ver notícia do ${club.name}...`]));
  log(m, s, `${LEVEL_LABEL[lvl]}: ${streak}`);
  notify(s, `${LEVEL_LABEL[lvl]} no clube 😟`, body, 'alerta');
}

/** Técnico demitido (sim.ts, depois de maybeCoachChange). */
export function clubMoodOnCoach(s: GameState, oldCoach: string | undefined, newCoach: string) {
  const m = ensureClubMood(s);
  m.honeymoon = 3; m.winless = 0; m.losses = 0;
  m.level = Math.max(0, m.level - 1) as 0 | 1 | 2 | 3;
  m.levelSent = Math.min(m.levelSent, m.level);
  log(m, s, `Técnico: ${oldCoach ?? 'anterior'} sai, ${newCoach} chega`);
  push(s, `ev-cm-tecnico-${s.now}`, '🧢', `${clubShort(s)} demite ${oldCoach ?? 'o técnico'}`,
    `${newCoach} assume o comando. A torcida está dividida entre esperança e desconfiança. Qual é a sua?`,
    [{ label: '👍 Dar um voto de confiança', action: 'cm:confianca' }, { label: '🙄 Duvidar: é sempre a mesma história', action: 'cm:duvida' }, { label: '🤷 Esperar os resultados', action: 'cm:ok' }]);
  if (freqMult(s) > 0) for (const p of friends(s, 2)) say(s, p, `Mudou o técnico! ${newCoach}... será que agora vai? 🤞`);
}

/** Fim de temporada (sim.ts): título do Brasileirão/Série B, acesso e queda. */
export function clubMoodOnSeason(s: GameState, info: { season: number; champion: boolean; serieBChampion: boolean; promoted: boolean; relegated: boolean }) {
  const m = ensureClubMood(s);
  const club = clubById(my(s));
  if (info.champion) titleFestStart(s, { key: `brasileirao-${info.season}`, name: `Campeonato Brasileiro ${info.season}`, trophy: 'Taça das Bolinhas', major: true });
  else if (info.serieBChampion || info.promoted) titleFestStart(s, { key: `acesso-${info.season}`, name: `acesso à Série A ${info.season + 1}`, trophy: 'Acesso', major: false });
  if (info.relegated) {
    m.level = 3; m.levelSent = 3; m.winless = 0; m.losses = 0; m.euphoria = 0;
    log(m, s, `Rebaixado em ${info.season}`);
    push(s, `ev-cm-queda-${info.season}`, '💔', `${club.name} rebaixado`,
      `A queda foi confirmada. A torcida está de luto e a diretoria promete reconstrução. Qual é o seu papel agora?`,
      [{ label: '💚 Continuo junto, na Série B também', action: 'cm:fica', hint: 'fidelidade' }, { label: '🎗️ Entrar na campanha "Fica, ' + club.name + '"', action: 'cm:campanha', hint: 'R$ 100' }, { label: '🚫 Dar um tempo do estádio (30 dias)', action: 'cm:boicote30' }]);
    if (freqMult(s) > 0) for (const p of friends(s, 3)) say(s, p, R(s).pick([`Caímos... 💔 Mas a gente tá junto.`, `Sem palavras. Vamos voltar mais fortes.`, `Série B, que dor. Vem desabafar.`]));
  }
}

// ======================= DIA A DIA =======================

export function clubMoodDaily(s: GameState) {
  const m = s.clubMood;
  if (!m) return;
  const n = s.needs;
  // euforia: mais felicidade e paixão, vai passando
  if (m.euphoria > 1) {
    n.happiness = clamp(n.happiness + m.euphoria / 70);
    s.fan.passion = clamp(s.fan.passion + 0.08);
    m.euphoria = m.euphoria * 0.86 - 1;
    if (m.euphoria < 1) m.euphoria = 0;
    if (freqMult(s) > 0 && R(s).chance(0.3)) { const p = friends(s, 1)[0]; if (p) say(s, p, R(s).pick([`Ainda tô de ressaca do título 😂🏆`, `Vi o vídeo da carreata de novo, arrepio!`, `${clubShort(s)} campeão... nunca vou me acostumar 😭`])); }
  }
  // crise pesa no humor; honeymoon do técnico alivia
  if (m.level > 0) {
    n.stress = clamp(n.stress + m.level * 0.7 - (boycotting(s) ? 0.5 : 0));
    n.happiness = clamp(n.happiness - m.level * 0.6);
    if (freqMult(s) > 0 && R(s).chance(0.25 * m.level)) { const p = friends(s, 1)[0]; if (p) say(s, p, R(s).pick(['Esse time tá de ressaca desde ontem 🥴', 'Alguém aguenta mais um 0x0?', 'Tô pensando em desistir da torcida... brincadeira, jamais 😅', 'Cadê a garra? 😤'])); }
  }
  if (m.boycottUntil) {
    if (m.boycottUntil <= s.now) { m.boycottUntil = undefined; notify(s, 'Saudade da arquibancada 💚', 'Seu tempo longe do estádio acabou. Que tal voltar para o próximo jogo?', 'info'); }
    else s.fan.passion = clamp(s.fan.passion - 0.35);
  }
}

// ======================= ESCOLHAS =======================

const FAIL = 'Saldo insuficiente.';

/** Resolve as escolhas "cm:*" (events.ts). Devolve null se não for deste módulo. */
export function resolveClubMoodEvent(s: GameState, action: string, data: Record<string, string | number> | undefined, start: (kind: string, label: string, minutes: number) => void): string | null {
  if (!action.startsWith('cm:')) return null;
  const m = ensureClubMood(s);
  const n = s.needs;
  const r = R(s);
  ensurePhone(s);
  const club = clubById(my(s));
  const addFollowers = (d: number) => { s.phone.followers = clamp(s.phone.followers + d, 0, followersCeiling(s.fan.reputation)); };
  switch (action) {
    // ---- festa ----
    case 'cm:carreata': {
      const f = festOf(s, data);
      const cost = s.car ? 60 : 30;
      if (!chargeAny(s, cost, 'lazer', 'Carreata do título')) return FAIL;
      if (f) f.sent.push('carreata:carreata');
      n.happiness = clamp(n.happiness + 9); s.fan.passion = clamp(s.fan.passion + 2); s.fan.reputation = clamp(s.fan.reputation + 2); n.energy = clamp(n.energy - 6);
      addPresence(s, 10, 'bateria');
      addMoment(s, 'selfie', 'Carreata do título', cityById(s.location.cityId).name, '🚗', clubHue(s), 3);
      for (const p of friends(s, 3)) { p.affinity = clamp(p.affinity + 3); p.lastContact = s.now; }
      start('social', 'Carreata do título', 120);
      return 'Buzina, bandeira na janela e a avenida inteira cantando. Que noite! 🚗🎺';
    }
    case 'cm:calcada': {
      const f = festOf(s, data); if (f) f.sent.push('carreata:calçada');
      n.happiness = clamp(n.happiness + 5); s.fan.passion = clamp(s.fan.passion + 1);
      start('social', 'Bandeira na calçada', 45);
      return 'Bandeira na mão, vendo o comboio passar. Arrepio. 📣';
    }
    case 'cm:casa': { const f = festOf(s, data); if (f) f.sent.push('carreata:em casa'); n.happiness = clamp(n.happiness + 2); return 'Você curtiu a festa pela janela.'; }
    case 'cm:ch-familia': case 'cm:ch-galera': case 'cm:ch-torcida': {
      const f = festOf(s, data);
      const kind = action.slice(6);
      if (kind !== 'torcida' && !chargeAny(s, kind === 'familia' ? 150 : 120, 'lazer', 'Churrasco do título')) return FAIL;
      if (f) f.sent.push(`churrasco-ok`, `churrasco:${kind === 'familia' ? 'churrasco em família' : kind === 'galera' ? 'churrasco com a galera' : 'festa com a torcida'}`);
      const crowd = kind === 'familia' ? s.people.filter((p) => isFamilyRole(p.role)) : kind === 'galera' ? friends(s, 5) : [];
      for (const p of crowd) { p.affinity = clamp(p.affinity + 6); p.lastContact = s.now; }
      if (kind === 'torcida') { addPresence(s, 14, 'bateria'); s.fan.reputation = clamp(s.fan.reputation + 2); }
      n.happiness = clamp(n.happiness + 8); n.stress = clamp(n.stress - 6); n.energy = clamp(n.energy - 6);
      start('social', 'Churrasco do título', 180);
      return 'Fumaça, samba e a taça no centro da mesa. Campeão a gente não esquece! 🍖';
    }
    // ---- crise ----
    case 'cm:apoiar':
      s.fan.reputation = clamp(s.fan.reputation + 1); s.fan.passion = clamp(s.fan.passion + 1); addFollowers(r.int(5, 30));
      return `Você postou apoio ao ${club.name}. Tem gente que agradece e gente que ri, mas fica a atitude. 💪`;
    case 'cm:cobrar': {
      n.stress = clamp(n.stress - 3);
      if (r.chance(0.5)) { const g = r.int(20, 120); addFollowers(g); return `Seu desabafo viralizou: +${g} seguidores na Fotorcida. 😤`; }
      const l = Math.min(s.phone.followers, r.int(10, 50)); s.phone.followers -= l; s.fan.reputation = clamp(s.fan.reputation - 1);
      return `Seu post foi mal interpretado: -${l} seguidores e -1 reputação. Melhor respirar. 😬`;
    }
    case 'cm:protesto': {
      s.fan.reputation = clamp(s.fan.reputation + 2); n.stress = clamp(n.stress - 6); n.energy = clamp(n.energy - 5); addPresence(s, 8);
      addFollowers(r.int(15, 90));
      recordMemory(s, { key: `protesto-${s.now}`, category: 'clube', art: '📣', hue: clubHue(s), place: club.name, title: `Protesto pacífico no CT do ${club.name}`, desc: 'Faixas, cantos e respeito: a torcida cobrou o time sem violência e foi ouvida pela diretoria.', details: [{ label: 'Sequência', value: `${m.winless} jogos sem vencer` }] });
      s.league.boardApproval[my(s)] = clamp((s.league.boardApproval[my(s)] ?? 60) - 3);
      start('social', 'Protesto pacífico no CT', 90);
      return 'Você foi ao protesto pacífico: voz ouvida, +2 reputação. A diretoria sentiu a pressão. 📣';
    }
    case 'cm:treino':
      s.fan.passion = clamp(s.fan.passion + 3); s.fan.reputation = clamp(s.fan.reputation + 1); n.stress = clamp(n.stress - 2);
      s.league.strength[my(s)] = clamp((s.league.strength[my(s)] ?? 70) + 0.2, 40, 99);
      start('social', 'Treino aberto: apoio ao time', 60);
      return 'Você aplaudiu o elenco no treino aberto. Os jogadores agradeceram a força. 👏';
    case 'cm:boicote': case 'cm:boicote30': {
      m.boycottUntil = s.now + (action === 'cm:boicote30' ? 30 : 21) * DAY;
      log(m, s, 'Você deu um tempo do estádio');
      n.stress = clamp(n.stress - 3);
      return `Você vai dar um tempo do estádio (${action === 'cm:boicote30' ? 30 : 21} dias). Paixão cai aos poucos, e um bom resultado pode te trazer de volta.`;
    }
    case 'cm:volta': m.boycottUntil = undefined; s.fan.passion = clamp(s.fan.passion + 2); n.happiness = clamp(n.happiness + 3); return 'De volta à arquibancada! 💚';
    case 'cm:confianca': m.level = Math.max(0, m.level - 1) as 0 | 1 | 2 | 3; s.fan.passion = clamp(s.fan.passion + 1); n.happiness = clamp(n.happiness + 3); return 'Voto de confiança dado. Até as vaias esperam um pouco. 👍';
    case 'cm:duvida': n.stress = clamp(n.stress + 2); return 'Você segue desconfiado. Só os resultados vão convencer. 🙄';
    case 'cm:fica': s.fan.passion = clamp(s.fan.passion + 3); s.fan.reputation = clamp(s.fan.reputation + 2); n.stress = clamp(n.stress + 4); return `Você segue junto, na Série B também. A torcida reconhece quem fica. 💚`;
    case 'cm:campanha': {
      if (!chargeAny(s, 100, 'futebol', `Campanha "Fica, ${club.name}"`)) return FAIL;
      s.fan.reputation = clamp(s.fan.reputation + 3); addFollowers(r.int(60, 220)); addPresence(s, 8);
      recordMemory(s, { key: `fica-${s.league.season}`, category: 'clube', art: '🎗️', hue: clubHue(s), place: club.name, title: `Campanha "Fica, ${club.name}"`, desc: 'No ano da queda, a torcida se juntou para manter sócios e ingressos. A dor virou união.', details: [{ label: 'Temporada', value: String(s.league.season) }] });
      return 'A campanha bombou: +3 reputação e muita gente junto. 🎗️';
    }
    default:
      return 'Ok.';
  }
}

/** Para a UI: volta a torcer antes do fim do prazo. */
export function endBoycott(s: GameState): { ok: boolean; msg: string } {
  const m = ensureClubMood(s);
  if (!boycotting(s)) return { ok: false, msg: 'Você não está afastado.' };
  m.boycottUntil = undefined;
  s.fan.passion = clamp(s.fan.passion + 1);
  return { ok: true, msg: 'De volta à arquibancada! 💚' };
}

export interface MoodSummary {
  fest?: { name: string; trophy: string; major: boolean; euphoria: number };
  crisis?: { level: number; label: string; winless: number; coach?: string; honeymoon: boolean };
  boycottUntil?: number;
}

/** Resumo para o card da tela inicial. */
export function moodSummary(s: GameState): MoodSummary {
  const m = s.clubMood;
  if (!m) return {};
  const out: MoodSummary = {};
  const f = m.fests.filter((x) => s.now - x.t < 10 * DAY).sort((a, b) => b.t - a.t)[0];
  if (f && m.euphoria > 3) out.fest = { name: f.name, trophy: f.trophy, major: f.tier === 'major', euphoria: Math.round(m.euphoria) };
  if (m.level > 0) out.crisis = { level: m.level, label: crisisLabel(m.level), winless: m.winless, coach: s.league.coaches[my(s)], honeymoon: !!m.honeymoon };
  else if (m.honeymoon) out.crisis = { level: 0, label: 'Novo técnico', winless: 0, coach: s.league.coaches[my(s)], honeymoon: true };
  if (boycotting(s)) out.boycottUntil = m.boycottUntil;
  return out;
}

