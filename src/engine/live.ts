// Jogo ao vivo: no apito inicial o resultado é sorteado (como antes), mas
// fica guardado em `fixture.live` e é revelado lance a lance conforme o
// relógio do jogo avança. Ao fim (115 min após o início) o resultado é
// aplicado normalmente pelo motor.

import { scanList, scanWindow } from './scan';
import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { hashSeed, createRng } from './rng';
import { rollOutcome, squadOf, strengthOf } from './league';
import { MIN } from './time';
import type { Fixture, GameState, LiveItem, LiveMatch, MatchLogEntry, SquadPlayer } from './types';
import { R, clamp } from './util';
import { buildSheet, type TeamSheet } from './lineup';
import { polemicOf } from './varPolemic';
import { AMARELO, CHANCE, CHANCE_EXTRA, FALTA_EXTRA, SITUACIONAL, DEFESA, ESCANTEIO, FALTA, IMPEDIMENTO, PEN_FOR, REPLAY, TRAVE, VAR_OK, VERMELHO, fillTpl, goalContext, goalText, toneOf } from './narrator';

/** Duração (em minutos reais) de cada fase. */
export const FIRST_HALF_END = 47; // 45 + 2 de acréscimo
export const SECOND_HALF_START = 62; // 15 min de intervalo
export const MATCH_END = 112; // 90 + 4 de acréscimo no 2º tempo
export const FULL_TIME = 115; // quando o motor aplica o resultado

/** Minuto de jogo → minutos reais desde o apito inicial. */
export function offsetOf(minute: number) {
  return minute <= 45 ? minute : SECOND_HALF_START + (minute - 45);
}

export type Phase = 'pre' | '1T' | 'INT' | '2T' | 'FIM';

export function matchClock(kickoff: number, now: number): { phase: Phase; minute: number; label: string; elapsed: number; progress: number } {
  const e = (now - kickoff) / MIN;
  const progress = clamp(e / MATCH_END, 0, 1);
  if (e < 0) return { phase: 'pre', minute: 0, label: 'Pré-jogo', elapsed: e, progress: 0 };
  if (e <= FIRST_HALF_END) {
    const m = Math.max(1, Math.floor(e) + (e === 0 ? 0 : 0));
    return { phase: '1T', minute: m, label: m > 45 ? `45+${m - 45}'` : `${m}'`, elapsed: e, progress };
  }
  if (e < SECOND_HALF_START) return { phase: 'INT', minute: 45, label: 'Intervalo', elapsed: e, progress };
  if (e < MATCH_END) {
    const m = 45 + Math.max(1, Math.floor(e - SECOND_HALF_START));
    return { phase: '2T', minute: m, label: m > 90 ? `90+${m - 90}'` : `${m}'`, elapsed: e, progress };
  }
  return { phase: 'FIM', minute: 90, label: 'Fim de jogo', elapsed: e, progress: 1 };
}

const pick = <T,>(arr: readonly T[], n: number) => arr[Math.abs(n) % arr.length];

function attacker(r: () => number, sheet: TeamSheet) {
  const pool = sheet.starters.filter((p) => p.pos === 'ATA' || p.pos === 'MEI');
  const list = pool.length ? pool : sheet.starters;
  return list[Math.floor(r() * list.length)];
}

/** Sorteia o resultado e gera toda a narração da partida. */
export function buildLive(s: GameState, f: Fixture): LiveMatch {
  const outcome = rollOutcome(s, f);
  const r = R(s);
  const L = s.league;
  const home = clubById(f.home);
  const away = clubById(f.away);
  const clubOf = (side: 'home' | 'away') => (side === 'home' ? home : away);
  const other = (side: 'home' | 'away') => (side === 'home' ? away : home);
  const squad = (side: 'home' | 'away') => squadOf(L, f, side === 'home' ? f.home : f.away);
  const sheets = { home: buildSheet(f.home, squad('home'), f.id), away: buildSheet(f.away, squad('away'), f.id) };
  const fill = (tpl: string, side: 'home' | 'away', p: string) => tpl.replaceAll('{p}', p).replaceAll('{c}', clubOf(side).name).replaceAll('{o}', other(side).name);
  const rnd = () => r.next();
  const items: LiveItem[] = [];
  const push = (minute: number, kind: LiveItem['kind'], text: string, side?: 'home' | 'away', at = offsetOf(minute)) => items.push({ minute, at, kind, side, text });

  push(0, 'apito', `Rola a bola no ${venueOf(f).stadium}! Começa ${home.name} x ${away.name}.`, undefined, 0);

  // Gols e cartões do resultado sorteado (frases variam por competição e contexto do placar)
  const tone = toneOf(f.comp, f.stage);
  const nr = createRng(hashSeed('narr', f.id));
  let sh = 0, sa = 0;
  const trailed = { home: false, away: false };
  for (const e of [...outcome.events].sort((a, b) => a.minute - b.minute)) {
    const seed = nr.int(0, 9999);
    if (e.type === 'gol' || e.type === 'penalti') {
      const mine = e.side === 'home' ? sh : sa;
      const theirs = e.side === 'home' ? sa : sh;
      const ctx = goalContext(e.minute, mine, theirs, trailed[e.side]);
      const txt = goalText(clubOf(e.side).name, e.player, tone, ctx, seed, e.type === 'penalti');
      if (e.type === 'penalti') push(e.minute, 'penalti', `${fill(pick(PEN_FOR, seed), e.side, e.player)} ${txt}`, e.side);
      else push(e.minute, 'gol', txt, e.side);
      if (e.side === 'home') sh++; else sa++;
      if (sh > sa) trailed.away = true; else if (sa > sh) trailed.home = true;
    } else if (e.type === 'amarelo') push(e.minute, 'amarelo', fill(pick(AMARELO, seed), e.side, e.player), e.side);
    else push(e.minute, 'vermelho', fill(pick(VERMELHO, seed), e.side, e.player), e.side);
    items[items.length - 1].player = e.player;
    if (e.type === 'gol' || e.type === 'penalti') {
      const it = items[items.length - 1];
      if (nr.chance(0.12)) push(e.minute, 'var', pick(VAR_OK, seed), e.side, it.at + 1);
      push(e.minute, 'replay', fillTpl(pick(REPLAY, seed >> 2), { p: e.player }), e.side, it.at + (nr.chance(0.12) ? 2 : 1.4));
      items[items.length - 1].player = e.player;
    }
  }

  // VAR polêmico (determinístico pelo jogo; os Bastidores usam a mesma semente no apito final)
  const pol = polemicOf(f.id, home.name, away.name, outcome.events.filter((e) => e.type === 'gol' || e.type === 'penalti').map((e) => ({ minute: e.minute, side: e.side })));
  if (pol) push(pol.minute, 'var', pol.text, pol.hurt);

  // Lances de perigo (proporcionais à força dos times)
  const hs = strengthOf(L, f.home);
  const as = strengthOf(L, f.away);
  const pHome = clamp(0.55 + (hs - as) / 60, 0.25, 0.8);
  const shots: [number, number] = [0, 0];
  const onTarget: [number, number] = [0, 0];
  const corners: [number, number] = [0, 0];
  const nChances = r.int(9, 15);
  for (let i = 0; i < nChances; i++) {
    const side: 'home' | 'away' = r.chance(pHome) ? 'home' : 'away';
    const idx = side === 'home' ? 0 : 1;
    const minute = r.int(2, 93);
    const p = attacker(rnd, sheets[side]).name;
    const roll = r.next();
    if (roll < 0.34) { push(minute, 'chance', fill(pick(CHANCE, r.int(0, 99)), side, p), side); shots[idx]++; }
    else if (roll < 0.44) { push(minute, 'trave', fill(pick(TRAVE, r.int(0, 99)), side, p), side); shots[idx]++; }
    else if (roll < 0.66) { push(minute, 'defesa', fill(pick(DEFESA, r.int(0, 99)), side, p), side); shots[idx]++; onTarget[idx]++; }
    else if (roll < 0.82) { push(minute, 'escanteio', fill(pick(ESCANTEIO, r.int(0, 99)), side, p), side); corners[idx]++; }
    else if (roll < 0.93) { push(minute, 'falta', fill(pick(FALTA, r.int(0, 99)), side, p), side); }
    else push(minute, 'impedimento', fill(pick(IMPEDIMENTO, r.int(0, 99)), side, p), side);
    items[items.length - 1].player = p;
  }
  for (const e of outcome.events) if (e.type === 'gol' || e.type === 'penalti') { const idx = e.side === 'home' ? 0 : 1; shots[idx]++; onTarget[idx]++; }
  shots[0] += r.int(2, 6); shots[1] += r.int(1, 5);
  corners[0] += r.int(1, 4); corners[1] += r.int(0, 3);

  // Lances extras: mais variedade e frases por momento do jogo. Usam uma semente própria
  // para não mexer no sorteio do resultado.
  {
    const xr = createRng(hashSeed('narr-x', f.id));
    const n = xr.int(4, 7);
    for (let i = 0; i < n; i++) {
      const side: 'home' | 'away' = xr.chance(pHome) ? 'home' : 'away';
      const idx = side === 'home' ? 0 : 1;
      const minute = xr.int(3, 92);
      const p = attacker(() => xr.next(), sheets[side]).name;
      if (xr.chance(0.78)) { push(minute, 'chance', fill(pick(CHANCE_EXTRA, xr.int(0, 99)), side, p), side); shots[idx]++; }
      else push(minute, 'falta', fill(pick(FALTA_EXTRA, xr.int(0, 99)), side, p), side);
      items[items.length - 1].player = p;
    }
    let ch = 0, ca = 0;
    const goalsAt = (m: number) => { ch = 0; ca = 0; for (const e of outcome.events) if ((e.type === 'gol' || e.type === 'penalti') && e.minute <= m) { if (e.side === 'home') ch++; else ca++; } };
    const sit = (minute: number, list: readonly string[], side: 'home' | 'away') => {
      push(minute, 'falta', fill(pick(list, xr.int(0, 99)), side, ''), undefined);
    };
    sit(xr.int(2, 5), SITUACIONAL.inicio, xr.chance(0.5) ? 'home' : 'away');
    goalsAt(80);
    if (ch === ca) sit(xr.int(82, 88), SITUACIONAL.fim_empate, 'home');
    else { const loser: 'home' | 'away' = ch < ca ? 'home' : 'away'; sit(xr.int(80, 86), SITUACIONAL.fim_perdendo, loser); sit(xr.int(86, 91), SITUACIONAL.fim_ganhando, loser === 'home' ? 'away' : 'home'); }
    goalsAt(60);
    if (ch + ca === 0) sit(xr.int(55, 70), SITUACIONAL.morno, 'home');
  }

  // Substituições: quem faz gol ou leva cartão sem ser titular entra antes (lesão de um companheiro)
  // e as trocas normais só tiram quem não tem lance depois.
  for (const side of ['home', 'away'] as const) {
    const sheet = sheets[side];
    const sq = squad(side);
    const withEvents = new Set<string>();
    for (const it of items) if (it.side === side && it.player) withEvents.add(it.player);
    const onPitch = new Set(sheet.starters.map((p) => p.name));
    const subbedOut = new Set<string>();
    const subbedIn = new Set<string>();
    const sub = (outP: SquadPlayer, inP: SquadPlayer, minute: number, injury: boolean, at?: number) => {
      subbedOut.add(outP.id);
      subbedIn.add(inP.id);
      onPitch.add(inP.name);
      push(minute, 'substituicao', `${injury ? 'Lesão no ' : 'Substituição no '}${clubOf(side).name}: sai ${outP.name}, entra ${inP.name}.`, side, at);
      Object.assign(items[items.length - 1], { out: outP.name, inn: inP.name });
    };
    // 1) bancos com lance
    const forced = items.filter((it) => it.side === side && it.player && !onPitch.has(it.player)).sort((a, b) => a.at - b.at);
    for (const it of forced) {
      if (onPitch.has(it.player!)) continue;
      const inP = sq.find((p) => p.name === it.player);
      if (!inP) continue;
      const group = inP.pos === 'GOL' ? ['GOL'] : inP.pos === 'ATA' ? ['ATA', 'MEI'] : inP.pos === 'MEI' || inP.pos === 'VOL' ? ['MEI', 'VOL', 'ATA'] : ['ZAG', 'LAT', 'VOL'];
      const cand = sheet.starters.find((p) => group.includes(p.pos) && !subbedOut.has(p.id) && !withEvents.has(p.name)) ?? sheet.starters.find((p) => p.pos !== 'GOL' && !subbedOut.has(p.id) && !withEvents.has(p.name));
      if (!cand) continue;
      sub(cand, inP, Math.max(1, it.minute - 2), true, Math.max(0.2, Math.min(offsetOf(Math.max(1, it.minute - 2)), it.at - 0.6)));
    }
    // 2) trocas normais
    const n = r.int(2, 4);
    for (let i = 0; i < n; i++) {
      const outP = sheet.starters.filter((p) => p.pos !== 'GOL' && !subbedOut.has(p.id) && !withEvents.has(p.name))[r.int(0, 5)];
      const inP = sheet.bench.find((p) => p.pos !== 'GOL' && !subbedIn.has(p.id) && !withEvents.has(p.name));
      if (!outP || !inP) continue;
      sub(outP, inP, r.int(56, 86), false);
    }
  }

  items.sort((a, b) => a.at - b.at || a.minute - b.minute);
  // placar corrente, intervalo e apito final
  let hg = 0, ag = 0;
  let halfDone = false;
  const out: LiveItem[] = [];
  for (const it of items) {
    if (!halfDone && it.at > FIRST_HALF_END) {
      out.push({ minute: 45, at: FIRST_HALF_END, kind: 'intervalo', text: `Fim do primeiro tempo: ${home.short} ${hg} x ${ag} ${away.short}.`, score: [hg, ag] });
      out.push({ minute: 46, at: SECOND_HALF_START, kind: 'apito', text: 'Bola rolando para o segundo tempo!' });
      halfDone = true;
    }
    if (it.kind === 'gol' || it.kind === 'penalti') {
      if (it.side === 'home') hg++; else ag++;
      it.score = [hg, ag];
    }
    out.push(it);
  }
  if (!halfDone) {
    out.push({ minute: 45, at: FIRST_HALF_END, kind: 'intervalo', text: `Fim do primeiro tempo: ${home.short} ${hg} x ${ag} ${away.short}.`, score: [hg, ag] });
    out.push({ minute: 46, at: SECOND_HALF_START, kind: 'apito', text: 'Bola rolando para o segundo tempo!' });
  }
  let endText = `Fim de jogo! ${home.name} ${hg} x ${ag} ${away.name}.`;
  if (outcome.pens) endText += ` Nos pênaltis: ${outcome.pens[0]} x ${outcome.pens[1]} para o ${outcome.pens[0] > outcome.pens[1] ? home.name : away.name}.`;
  out.push({ minute: 94, at: MATCH_END, kind: 'fim', text: endText, score: [hg, ag] });

  const possHome = Math.round(clamp(50 + (hs - as) * 0.7 + 3 + (r.next() - 0.5) * 10, 32, 68));
  return { outcome, feed: out, stats: { possHome, shots, onTarget, corners } };
}

/** Partida do seu time em andamento agora (entre o apito e o resultado final). */
export function liveFixture(s: GameState): Fixture | null {
  const now = s.now;
  let hit: Fixture | null = null;
  scanWindow(s.league.fixtures, now - FULL_TIME * MIN, now, (f) => { if (!hit && !!f.live && now >= f.kickoff && now < f.kickoff + FULL_TIME * MIN) hit = f; });
  return hit;
}

/** Próximo apito inicial de uma partida do seu time a partir de agora. */
export function nextMyKickoff(s: GameState): number | null {
  const my = s.character.clubId;
  let best: number | null = null;
  const now = s.now;
  scanList(s.league.fixtures, (f) => !f.played && f.kickoff > now && (best === null || f.kickoff < best), (f) => {
    if (f.played || (f.home !== my && f.away !== my && !s.tvPicks?.includes(f.id) && !s.tickets.some((x) => x.fixtureId === f.id && x.status === 'valido')) || f.kickoff <= now) return;
    if (best === null || f.kickoff < best) best = f.kickoff;
  });
  return best;
}

export interface LiveView {
  clock: ReturnType<typeof matchClock>;
  feed: LiveItem[]; // revelados (mais recente primeiro)
  score: [number, number];
  stats: LiveMatch['stats'];
  cards: { home: number; away: number; reds: [number, number] };
  lastGoal: LiveItem | null;
}

/** O que já aconteceu na partida até `now` (estatísticas proporcionais ao tempo). */
export function liveView(f: Fixture, now: number): LiveView | null {
  if (!f.live) return null;
  const clock = matchClock(f.kickoff, now);
  const shown = f.live.feed.filter((i) => i.at <= clock.elapsed);
  let score: [number, number] = [0, 0];
  let lastGoal: LiveItem | null = null;
  const reds: [number, number] = [0, 0];
  let ch = 0, ca = 0;
  for (const i of shown) {
    if (i.score) score = i.score;
    if (i.kind === 'gol' || i.kind === 'penalti') lastGoal = i;
    if (i.kind === 'amarelo') i.side === 'home' ? ch++ : ca++;
    if (i.kind === 'vermelho') { i.side === 'home' ? reds[0]++ : reds[1]++; }
  }
  const k = clock.progress;
  const st = f.live.stats;
  const scale = (v: [number, number]): [number, number] => [Math.round(v[0] * k), Math.round(v[1] * k)];
  // a posse oscila um pouco ao longo do jogo
  const wobble = Math.round(Math.sin(clock.elapsed / 7) * 4);
  const stats = { possHome: clamp(st.possHome + (k > 0 && k < 1 ? wobble : 0), 25, 75), shots: scale(st.shots), onTarget: scale(st.onTarget), corners: scale(st.corners) };
  return { clock, feed: shown.reverse(), score, stats, cards: { home: ch, away: ca, reds }, lastGoal };
}

const AMBIENT: Record<MatchLogEntry['how'], { base: string[]; win: string[]; lose: string[] }> = {
  estadio: {
    base: ['A torcida canta sem parar, a arquibancada pulsa.', 'Bandeirões tremulam atrás do gol.', 'O vendedor passa gritando: "Olha a água, olha o refri!"', 'Você grita junto com a torcida a cada dividida.', 'O telão mostra o replay e o estádio reage em coro.', 'O cheiro de churrasquinho vem da saída do setor.'],
    win: ['A torcida grita "olé" a cada toque de bola!', 'O estádio inteiro canta o hino do clube.', 'Você abraça desconhecidos na arquibancada.'],
    lose: ['Um silêncio tenso toma conta do estádio.', 'Alguns torcedores já xingam o técnico.', 'Você roe as unhas e pede raça ao time.'],
  },
  tv: {
    base: ['Na sala, você ajeita a almofada e aumenta o volume.', 'O narrador não para de falar um segundo.', 'O replay mostra o lance de vários ângulos.', 'O comentarista critica a marcação do meio-campo.', 'Você manda mensagem no grupo dos amigos a cada lance.'],
    win: ['Você pula do sofá e o vizinho bate na parede.', 'O grupo do WhatsApp explode de figurinhas.'],
    lose: ['Você pensa seriamente em desligar a TV.', 'O controle remoto quase voa na parede.'],
  },
  bar: {
    base: ['O garçom traz mais uma rodada.', 'A mesa do lado torce para o rival e provoca.', 'O bar inteiro grita junto a cada lance.', 'Alguém pede uma porção de fritas para dividir.', 'A TV do bar está com 3 segundos de atraso em relação ao celular do amigo.'],
    win: ['O bar vira festa, até o dono comemora.', 'Os amigos já planejam a resenha de amanhã.'],
    lose: ['A mesa fica em silêncio, só o garçom fala.', 'Seu amigo já culpa o juiz por tudo.'],
  },
  radio: {
    base: ['Você confere o placar escondido no celular.', 'Pelo rádio, o narrador grita a cada ataque.', 'As notificações do app de placar não param.', 'Você tenta prestar atenção no que está fazendo, mas a cabeça está no jogo.'],
    win: ['Você comemora baixinho para ninguém ver.', 'A notificação de gol faz seu dia.'],
    lose: ['Cada notificação dá um frio na barriga.', 'Você evita olhar o celular por alguns minutos.'],
  },
  perdeu: {
    base: ['Você só acompanha pelas notificações.'],
    win: ['As notificações trazem boas notícias.'],
    lose: ['As notificações não estão ajudando.'],
  },
};

/** Frase de ambiente: muda a cada poucos minutos e reage ao placar. */
export function ambientLine(f: Fixture, how: MatchLogEntry['how'], myClub: string, now: number, score: [number, number], torcida?: string) {
  const e = Math.floor((now - f.kickoff) / MIN / 4);
  const mySide = f.home === myClub ? 0 : 1;
  const diff = score[mySide] - score[1 - mySide];
  const pool = AMBIENT[how] ?? AMBIENT.tv;
  const rng = createRng(hashSeed('amb', f.id, e));
  if (how === 'estadio' && torcida && rng.chance(0.3)) {
    const own = [`A bateria da ${torcida} não para e a arquibancada responde.`, `Bandeirões da ${torcida} sobem e descem no ritmo do canto.`, `Você puxa o canto ao lado do pessoal da ${torcida}.`, `Faixas da ${torcida} cobrem a grade do setor.`];
    return own[Math.floor(rng.next() * own.length)];
  }
  const list = diff > 0 && rng.chance(0.5) ? pool.win : diff < 0 && rng.chance(0.5) ? pool.lose : pool.base;
  return list[Math.floor(rng.next() * list.length)];
}
