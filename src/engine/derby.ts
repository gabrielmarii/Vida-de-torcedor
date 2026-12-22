// Rivalidade viva: histórico de cada clássico, provocação na semana do jogo (com consequência no
// pós-jogo), reação do rival e memória de cada derby. Estado em s.derby (ensureDerby migra saves).
// Sem violência: é zoeira e reputação, nunca briga.
import { clubById } from '../data/clubs';
import { recordMemory, clubHue } from './memories';
import { isClassic, matchWinner } from './league';
import { chatForPerson, ensurePhone, followersCeiling, pushMsg } from './phone';
import { makePerson } from './social';
import { HOUR, fmtDateTime, startOfDay } from './time';
import { venueOf } from './world';
import type { Fixture, GameState, Person } from './types';
import { R, clamp, notify } from './util';
import { zoeiraReply } from './friends';
import { derbyInfo } from './classicWeek';

export type Result = 'V' | 'E' | 'D';
export type Stance = 'rebater' | 'paz' | 'ignorar';

export interface DerbyRecord {
  v: number; e: number; d: number; gf: number; ga: number;
  /** últimos resultados, o mais recente primeiro (máx. 8) */
  last: Result[];
  bigWin?: string;
  bigLoss?: string;
  atStadium: number;
}

export interface DerbyState {
  h2h: Record<string, DerbyRecord>;
  /** jogos já contados (não conta duas vezes) */
  seen: string[];
  /** postura escolhida na semana do clássico */
  banter: Record<string, { stance: Stance; personId: string }>;
}

const blank = (): DerbyRecord => ({ v: 0, e: 0, d: 0, gf: 0, ga: 0, last: [], atStadium: 0 });

const resultOf = (s: GameState, f: Fixture): Result => {
  const w = matchWinner(f);
  return w === s.character.clubId ? 'V' : w === null ? 'E' : 'D';
};

function count(rec: DerbyRecord, f: Fixture, my: string, res: Result, score: string, atStadium: boolean) {
  const mine = f.home === my ? f.hg : f.ag, theirs = f.home === my ? f.ag : f.hg;
  rec.gf += mine; rec.ga += theirs;
  if (res === 'V') rec.v++; else if (res === 'D') rec.d++; else rec.e++;
  rec.last.unshift(res);
  rec.last = rec.last.slice(0, 8);
  if (atStadium) rec.atStadium++;
  if (res === 'V' && (!rec.bigWin || mine - theirs >= bigDiff(rec.bigWin))) rec.bigWin = `${score}|${mine - theirs}`;
  if (res === 'D' && (!rec.bigLoss || theirs - mine >= bigDiff(rec.bigLoss))) rec.bigLoss = `${score}|${theirs - mine}`;
}
const bigDiff = (t: string) => Number(t.split('|')[1] ?? 0);
export const bigText = (t?: string) => (t ? t.split('|')[0] : '');

const scoreOf = (f: Fixture) => `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}${f.pens ? ` (pên. ${f.pens[0]}x${f.pens[1]})` : ''}`;

export function ensureDerby(s: GameState): DerbyState {
  if (!s.derby) {
    s.derby = { h2h: {}, seen: [], banter: {} };
    const my = s.character.clubId;
    // saves antigos: aproveita os clássicos já jogados nesta temporada
    for (const f of s.league.fixtures.filter((x) => x.played && isClassic(x) && (x.home === my || x.away === my)).sort((a, b) => a.kickoff - b.kickoff)) {
      const opp = f.home === my ? f.away : f.home;
      count((s.derby.h2h[opp] ??= blank()), f, my, resultOf(s, f), scoreOf(f), false);
      s.derby.seen.push(f.id);
    }
  }
  return s.derby;
}

export const h2hOf = (s: GameState, rivalId: string): DerbyRecord => ensureDerby(s).h2h[rivalId] ?? blank();

/** "5V 2E 3D • gols 14x10" */
export const h2hText = (r: DerbyRecord) => `${r.v}V ${r.e}E ${r.d}D • gols ${r.gf}x${r.ga}`;

/** Sequência atual: positivo = invicto, negativo = sem vencer; só mostra a partir de 3. */
export function streakOf(r: DerbyRecord): { n: number; kind: 'invicto' | 'jejum' | 'vitorias' | 'derrotas' } | null {
  let n = 0;
  const first = r.last[0];
  if (!first) return null;
  if (first === 'V') { for (const x of r.last) { if (x === 'V') n++; else break; } return n >= 2 ? { n, kind: 'vitorias' } : null; }
  if (first === 'D') { for (const x of r.last) { if (x === 'D') n++; else break; } return n >= 2 ? { n, kind: 'derrotas' } : null; }
  return null;
}

/** Frase curta de contexto para quem vê o clássico. */
export function derbyLine(s: GameState, f: Fixture): string | null {
  const my = s.character.clubId;
  if (!isClassic(f) || (f.home !== my && f.away !== my)) return null;
  const opp = f.home === my ? f.away : f.home;
  const r = h2hOf(s, opp);
  const st = streakOf(r);
  const tail = st ? ` • ${st.n} ${st.kind === 'vitorias' ? 'vitórias seguidas' : 'derrotas seguidas'}` : '';
  return r.v + r.e + r.d === 0 ? 'Primeiro clássico do seu histórico' : `Seu histórico: ${h2hText(r)}${tail}`;
}

function rivalPerson(s: GameState, oppId: string): Person {
  const found = s.people.find((p) => p.clubId === oppId && p.role !== 'filho' && p.role !== 'parceiro' && !['pai', 'mae', 'irmao', 'avo', 'tio', 'primo'].includes(p.role));
  if (found) return found;
  const p = makePerson(s, 'rival', { clubId: oppId });
  s.people.push(p);
  return p;
}

/** Semana do clássico: 1 a 2 dias antes o rival provoca e o grupo esquenta. Chamado de hora em hora. */
export function derbyWeek(s: GameState, hourStart: number) {
  const my = s.character.clubId;
  const f = s.league.fixtures
    .filter((x) => !x.played && (x.home === my || x.away === my) && isClassic(x) && x.kickoff > hourStart + 20 * HOUR && x.kickoff <= hourStart + 52 * HOUR)
    .sort((a, b) => a.kickoff - b.kickoff)[0];
  if (!f) return;
  ensureDerby(s);
  const key = `derby:pre:${f.id}`;
  if (s.counters[key]) return;
  s.counters[key] = 1;
  ensurePhone(s);
  const r = R(s);
  const oppId = f.home === my ? f.away : f.home;
  const opp = clubById(oppId);
  const rec = h2hOf(s, oppId);
  const p = rivalPerson(s, oppId);
  const when = fmtDateTime(f.kickoff);
  const hist = rec.v + rec.e + rec.d > 0 ? ` Pelo seu histórico: ${h2hText(rec)}.` : '';
  const lines = rec.d > rec.v
    ? [`Clássico ${when}. Prepara o coração, que o ${opp.short} tá em cima 😈${hist}`, 'Já aceita a derrota que dói menos, hein? 🤡']
    : [`Clássico ${when}! Dessa vez o ${opp.short} não perde 😤${hist}`, `Semana de ${clubById(my).short} x ${opp.short}. Quero ver esse papo no apito 😏`];
  pushMsg(s, chatForPerson(s, p.id), p.id, r.pick(lines), {
    replies: [
      { label: '😤 Rebater', action: `derby:rebater:${f.id}` },
      { label: '🤝 Zoar com respeito', action: `derby:paz:${f.id}` },
      { label: '🙈 Ignorar', action: `derby:ignorar:${f.id}` },
    ],
  });
  const resenha = s.phone.chats.find((c) => c.id === 'resenha');
  const mates = s.people.filter((x) => x.clubId === my && (x.role === 'amigo' || x.role === 'irmao') && x.affinity >= 35);
  if (resenha && mates.length) {
    const m = r.pick(mates);
    pushMsg(s, resenha, m.id, r.pick([`SEMANA DE CLÁSSICO! ${opp.short} ${when} 🔥${hist}`, `Clássico contra o ${opp.name} em ${when}. Quem vai?`, `Dormi pensando no ${opp.short}... é dia de ${clubById(my).short}! 🔥`]));
  }
  notify(s, 'Semana de clássico ⚔️', `${clubById(my).short} x ${opp.short} (${when}). O rival já começou a zoeira, veja o Resenha.`, 'jogo');
}

/** Resposta do chip "derby:<postura>:<jogo>" no Resenha. */
export function derbyChoose(s: GameState, chatId: string, sender: Person | undefined, stance: Stance, fixtureId: string): string {
  const d = ensureDerby(s);
  const chat = s.phone.chats.find((c) => c.id === chatId);
  const r = R(s);
  if (!sender || !chat) return '';
  d.banter[fixtureId] = { stance, personId: sender.id };
  if (stance === 'rebater') {
    pushMsg(s, chat, 'me', r.pick(['Fala no apito, que eu quero ver 😤', 'Vai chorar na quarta, tô avisando 🤡', 'Guarda essa coragem pro placar!', 'Clássico é clássico, mas quem ganha sou eu 😎']));
    pushMsg(s, chat, sender.id, r.pick(['Então tá marcado. Quem perder paga a zoeira 🤝😈', 'Anotado! Depois não vem com desculpa 😂', 'Hoje não tem choro não, hein!']));
    s.needs.stress = clamp(s.needs.stress + 1);
    return 'Zoeira aberta: se ganhar, fama; se perder, o rival não perdoa.';
  }
  if (stance === 'paz') {
    pushMsg(s, chat, 'me', 'Bora fazer um clássico bonito! Mas sabe que a gente leva 😏🤝');
    pushMsg(s, chat, sender.id, r.pick(['Fechou. Respeito sempre, zoeira só depois 🤝', 'Gosto assim! Depois a primeira é minha 🍻']));
    sender.affinity = clamp(sender.affinity + 3);
    return 'Zoeira com respeito: amizade +3.';
  }
  return 'Você deixou no vácuo.';
}

const bigGame = (f: Fixture) => Math.abs(f.hg - f.ag) >= 3;

/** Apito final de um clássico do seu time: histórico, consequências da provocação e memória. */
export function derbyOnFullTime(s: GameState, f: Fixture, how: string) {
  const my = s.character.clubId;
  if (!isClassic(f) || (f.home !== my && f.away !== my)) return;
  const d = ensureDerby(s);
  if (d.seen.includes(f.id)) return;
  d.seen.push(f.id);
  if (d.seen.length > 200) d.seen.splice(0, d.seen.length - 200);
  ensurePhone(s);
  const res = resultOf(s, f);
  const oppId = f.home === my ? f.away : f.home;
  const opp = clubById(oppId);
  const rec = (d.h2h[oppId] ??= blank());
  const score = scoreOf(f);
  count(rec, f, my, res, score, how === 'estadio');
  const r = R(s);
  const st = streakOf(rec);
  const bt = d.banter[f.id];
  delete d.banter[f.id];
  const rival = bt ? s.people.find((p) => p.id === bt.personId) : undefined;
  const extra: string[] = [];
  if (bt && rival) {
    const chat = chatForPerson(s, rival.id);
    if (bt.stance === 'rebater') {
      if (res === 'V') {
        s.fan.reputation = clamp(s.fan.reputation + 3);
        s.needs.happiness = clamp(s.needs.happiness + 4);
        const gain = Math.max(5, Math.min(120, Math.round(s.phone.followers * 0.01) + r.int(8, 40)));
        s.phone.followers = Math.min(followersCeiling(s.fan.reputation), s.phone.followers + gain);
        zoeiraReply(s, rival, true, true);
        pushMsg(s, chat, rival.id, r.pick([`Tá, vocês venceram. ${score}. Pago a rodada 🍻`, 'Falei demais... parabéns pelo jogo 😒', 'Hoje foi seu dia. Mas a revanche vem 😤']));
        extra.push(`Você cumpriu o que falou: +3 reputação e +${gain} seguidores na Fotorcida.`);
      } else if (res === 'D') {
        s.fan.reputation = clamp(s.fan.reputation - 2);
        s.needs.stress = clamp(s.needs.stress + 5);
        const loss = Math.min(s.phone.followers, r.int(10, 40));
        s.phone.followers -= loss;
        zoeiraReply(s, rival, true, false);
        pushMsg(s, chat, rival.id, r.pick([`${score} 🤡 e o papo, hein?`, 'Cadê a coragem de segunda-feira? 😂', 'Tá aqui o print da sua conversa pra postar 🙃']));
        extra.push(`Cantou de galo e perdeu: -2 reputação, stress +5 e -${loss} seguidores.`);
      } else extra.push('Empate: ninguém cantou vitória, ficou tudo em aberto.');
    } else if (bt.stance === 'paz') {
      rival.affinity = clamp(rival.affinity + (res === 'D' ? 4 : 2));
      pushMsg(s, chat, rival.id, res === 'V' ? 'Perdemos, mas jogaram bem. Respeito! 🤝' : res === 'D' ? 'Valeu pela classe antes do jogo. Tá pago o churrasco 🍻' : 'Jogo duro dos dois lados 🤝');
    }
  }
  if (st && (st.kind === 'vitorias' || st.kind === 'derrotas')) {
    const resenha = s.phone.chats.find((c) => c.id === 'resenha');
    const mate = s.people.find((p) => p.clubId === my && (p.role === 'amigo' || p.role === 'irmao') && p.affinity >= 35);
    if (resenha && mate) pushMsg(s, resenha, mate.id, st.kind === 'vitorias' ? `${st.n} clássicos seguidos contra o ${opp.short}! Freguesia 😎🔥` : `${st.n} clássicos seguidos sem vencer o ${opp.short}... isso tem que acabar 😞`);
  }
  const resTxt = res === 'V' ? 'Vitória' : res === 'E' ? 'Empate' : 'Derrota';
  const art = res === 'V' ? '⚔️🔥' : res === 'D' ? '⚔️😞' : '⚔️';
  const stadium = how === 'estadio';
  const memTitle = `Clássico: ${clubById(my).short} x ${opp.short}`;
  recordMemory(s, {
    key: `derby:${f.id}`, category: 'clube', art, hue: clubHue(s),
    title: bigGame(f) ? `${memTitle} (${f.hg}x${f.ag})` : memTitle,
    desc: `${resTxt} contra o ${opp.name}: ${score}. ${stadium ? 'Você estava lá.' : how === 'tv' ? 'Visto pela TV.' : how === 'bar' ? 'Visto no bar com a galera.' : 'Acompanhado de longe.'} Retrospecto: ${h2hText(rec)}.${extra.length ? ' ' + extra.join(' ') : ''}`,
    place: venueOf(f).stadium,
    details: [
      { label: 'Clássico', value: derbyInfo(my, oppId).name },
      { label: 'Placar', value: score },
      { label: 'Data', value: fmtDateTime(f.kickoff) },
      { label: 'Retrospecto', value: h2hText(rec) },
      ...(bt ? [{ label: 'Resenha da semana', value: bt.stance === 'rebater' ? 'Você rebateu' : bt.stance === 'paz' ? 'Zoeira com respeito' : 'Ignorou' }] : []),
    ],
    silent: !stadium,
  });
  for (const t of extra) notify(s, 'Resenha do clássico ⚔️', t, res === 'V' ? 'sucesso' : 'perigo');
}

/** Limpa posturas de jogos que já passaram sem apito (ex.: jogo cancelado). */
export function derbyCleanup(s: GameState) {
  const d = ensureDerby(s);
  const day = startOfDay(s.now);
  for (const id of Object.keys(d.banter)) {
    const f = s.league.fixtures.find((x) => x.id === id);
    if (!f || (f.kickoff < day - 2 * 24 * HOUR && !f.played)) delete d.banter[id];
  }
}
