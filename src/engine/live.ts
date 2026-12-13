// Jogo ao vivo: no apito inicial o resultado é sorteado (como antes), mas
// fica guardado em `fixture.live` e é revelado lance a lance conforme o
// relógio do jogo avança. Ao fim (115 min após o início) o resultado é
// aplicado normalmente pelo motor.

import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { hashSeed, createRng } from './rng';
import { rollOutcome } from './league';
import { MIN } from './time';
import type { Fixture, GameState, LiveItem, LiveMatch, MatchLogEntry, SquadPlayer } from './types';
import { R, clamp } from './util';
import { buildSheet, type TeamSheet } from './lineup';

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

const GOAL_HOW = [
  'bate cruzado, no canto do goleiro',
  'sobe mais que todo mundo e testa para o fundo da rede',
  'aproveita o rebote e empurra para dentro',
  'tabela pelo meio e toca na saída do goleiro',
  'solta uma bomba de fora da área',
  'dribla o zagueiro e finaliza com categoria',
  'completa de primeira o cruzamento rasteiro',
  'acerta uma cobrança de falta no ângulo',
];
const CHANCE = [
  '{p} arrisca de fora da área e manda por cima do gol.',
  '{p} recebe na cara do gol e chuta para fora! Que chance perdida!',
  'Cruzamento perigoso do {c}, e a zaga afasta no susto.',
  '{p} cabeceia com perigo, a bola passa raspando a trave.',
  'Contra-ataque rápido do {c}! {p} demora a finalizar e é desarmado.',
  '{p} invade a área, corta o marcador e chuta travado.',
];
const TRAVE = ['NA TRAVE! {p} acerta o poste e o estádio inteiro leva a mão à cabeça!', 'Uhhh! {p} carimba o travessão!', 'No pé da trave! {p} quase marca um golaço.'];
const DEFESA = ['Que defesa! O goleiro do {o} voa e espalma o chute de {p}.', '{p} finaliza firme, mas o goleiro do {o} segura sem dar rebote.', 'Milagre! Defesa à queima-roupa no chute de {p}.'];
const ESCANTEIO = ['Escanteio para o {c}. {p} vai para a cobrança…', 'A bola desvia na zaga: escanteio para o {c}.'];
const FALTA = ['Falta perigosa para o {c} na entrada da área. {p} cobra na barreira.', 'Falta dura em {p}. O jogo fica quente!'];
const IMPEDIMENTO = ['{p} manda para a rede, mas a bandeira sobe: impedimento!', 'Lançamento longo para {p}… impedido.'];
const AMARELO = ['Cartão amarelo para {p} ({c}) depois de uma entrada atrasada.', 'O árbitro mostra o amarelo para {p}, que reclamou demais.', '{p} para o contra-ataque com falta: amarelo.'];
const VERMELHO = ['EXPULSO! {p} recebe o vermelho e o {c} fica com um a menos!', 'Vermelho direto para {p}! Entrada violenta e o {c} perde um jogador.'];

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
  const squad = (side: 'home' | 'away') => L.squads[side === 'home' ? f.home : f.away];
  const sheets = { home: buildSheet(f.home, squad('home'), f.id), away: buildSheet(f.away, squad('away'), f.id) };
  const fill = (tpl: string, side: 'home' | 'away', p: string) => tpl.replaceAll('{p}', p).replaceAll('{c}', clubOf(side).name).replaceAll('{o}', other(side).name);
  const rnd = () => r.next();
  const items: LiveItem[] = [];
  const push = (minute: number, kind: LiveItem['kind'], text: string, side?: 'home' | 'away', at = offsetOf(minute)) => items.push({ minute, at, kind, side, text });

  push(0, 'apito', `Rola a bola no ${venueOf(f).stadium}! Começa ${home.name} x ${away.name}.`, undefined, 0);

  // Gols e cartões do resultado sorteado
  for (const e of outcome.events) {
    if (e.type === 'gol') push(e.minute, 'gol', `GOOOOOL DO ${clubOf(e.side).name.toUpperCase()}! ${e.player} ${pick(GOAL_HOW, r.int(0, 99))}!`, e.side);
    else if (e.type === 'penalti') push(e.minute, 'penalti', `PÊNALTI para o ${clubOf(e.side).name}! ${e.player} bate firme… GOOOL!`, e.side);
    else if (e.type === 'amarelo') push(e.minute, 'amarelo', fill(pick(AMARELO, r.int(0, 99)), e.side, e.player), e.side);
    else push(e.minute, 'vermelho', fill(pick(VERMELHO, r.int(0, 99)), e.side, e.player), e.side);
    items[items.length - 1].player = e.player;
    if ((e.type === 'gol' || e.type === 'penalti') && r.chance(0.12)) {
      const it = items[items.length - 1];
      push(e.minute, 'var', 'O VAR revisa o lance… gol confirmado!', e.side, it.at + 1);
    }
  }

  // Lances de perigo (proporcionais à força dos times)
  const hs = L.strength[f.home];
  const as = L.strength[f.away];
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
  return s.league.fixtures.find((f) => !!f.live && s.now >= f.kickoff && s.now < f.kickoff + FULL_TIME * MIN) ?? null;
}

/** Próximo apito inicial de uma partida do seu time a partir de agora. */
export function nextMyKickoff(s: GameState): number | null {
  const my = s.character.clubId;
  let best: number | null = null;
  for (const f of s.league.fixtures) {
    if (f.played || (f.home !== my && f.away !== my && !s.tvPicks?.includes(f.id) && !s.tickets.some((x) => x.fixtureId === f.id && x.status === 'valido')) || f.kickoff <= s.now) continue;
    if (best === null || f.kickoff < best) best = f.kickoff;
  }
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
