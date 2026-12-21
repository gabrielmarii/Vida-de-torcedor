// Jogo ao vivo: leituras puras do que já foi revelado (estatísticas avançadas, pressão
// por período, humor da torcida, caminho da bola no replay). Nada daqui entra no save
// nem muda o resultado: tudo sai do feed já sorteado.

import { createRng, hashSeed } from './rng';
import { PITCH_H, PITCH_W } from './pitch';
import { MATCH_END, type LiveView } from './live';
import type { Fixture, LiveItem } from './types';
import { clamp } from './util';

const XG: Partial<Record<LiveItem['kind'], number>> = { chance: 0.06, trave: 0.22, defesa: 0.14, escanteio: 0.03, gol: 0.35, penalti: 0.76 };
const DANGER: Partial<Record<LiveItem['kind'], number>> = { chance: 2, trave: 4, defesa: 3, escanteio: 1.5, gol: 5, penalti: 5, falta: 0.5, impedimento: 0.8 };

export interface StatsPlus {
  xg: [number, number];
  passes: [number, number];
  passAcc: [number, number];
  bigChances: [number, number];
  fouls: [number, number];
}

export function statsPlus(f: Fixture, v: LiveView): StatsPlus {
  const xg: [number, number] = [0, 0];
  const big: [number, number] = [0, 0];
  const fouls: [number, number] = [0, 0];
  for (const i of v.feed) {
    if (!i.side) continue;
    const k = i.side === 'home' ? 0 : 1;
    xg[k] += XG[i.kind] ?? 0;
    if (i.kind === 'trave' || i.kind === 'gol' || i.kind === 'penalti' || i.kind === 'defesa') big[k]++;
    if (i.kind === 'falta') fouls[k]++;
  }
  const prog = v.clock.progress;
  const total = Math.round(760 * prog);
  const ph = total * (v.stats.possHome / 100);
  const r = createRng(hashSeed('lb-pass', f.id));
  const ah = Math.round(clamp(68 + v.stats.possHome * 0.22 + (r.next() - 0.5) * 6, 60, 92));
  const aa = Math.round(clamp(68 + (100 - v.stats.possHome) * 0.22 + (r.next() - 0.5) * 6, 60, 92));
  return {
    xg: [Math.round(xg[0] * 100) / 100, Math.round(xg[1] * 100) / 100],
    passes: [Math.round(ph), Math.round(total - ph)],
    passAcc: [ah, aa],
    bigChances: big,
    fouls,
  };
}

/** Pressão por período de 5 minutos: positivo = mandante em cima, negativo = visitante. */
export function momentum(v: LiveView, upTo = MATCH_END): { t: number; val: number }[] {
  const n = Math.ceil(Math.min(upTo, MATCH_END) / 5);
  const bins = Array.from({ length: n }, (_, i) => ({ t: i * 5, val: 0 }));
  for (const i of v.feed) {
    if (!i.side) continue;
    const b = bins[Math.min(n - 1, Math.floor(i.at / 5))];
    if (b) b.val += (DANGER[i.kind] ?? 0) * (i.side === 'home' ? 1 : -1);
  }
  return bins;
}

// ---------- Torcida cantando conforme o momento ----------

export type CrowdId = 'entrada' | 'gol' | 'gol-contra' | 'pressao' | 'susto' | 'ganhando' | 'perdendo' | 'empate' | 'intervalo' | 'final-apertado' | 'vaia' | 'cala';
export interface Crowd { id: CrowdId; emoji: string; line: string; level: number }

const SONGS: Record<CrowdId, string[]> = {
  entrada: ['Sobe a torcida cantando na entrada do time: "Eu sou do clube, é pra vida inteira!"', 'Bandeiras balançam e o coro abre o jogo, ainda de garganta fresca.'],
  gol: ['"Explode, coração!" A arquibancada vira uma coisa só.', 'Pulo, abraço, bandeira no alto: o canto do gol toma conta de tudo!', '"Olê, olê, olê!" A torcida canta o nome de quem fez o gol.'],
  'gol-contra': ['Silêncio de morte. Só o setor visitante canta.', 'A torcida se cala por um segundo e depois recomeça: "Vamos, vamos, não pode parar!"'],
  pressao: ['O coro cresce a cada escanteio: "Empurra, empurra, é agora!"', 'A torcida sente o gol no ar e canta mais alto a cada ataque.'],
  susto: ['"Uuuuh!" O estádio inteiro prende a respiração no contra-ataque deles.', 'A torcida pede calma: "Segura, segura!"'],
  ganhando: ['"Olé!" A torcida comemora cada toque de bola.', 'Cantoria solta, até o hino sai de novo: o jogo está no bolso.'],
  perdendo: ['A torcida não deixa o time cair: "Time de luta, vai buscar!"', 'Coro mais forte exatamente quando o jogo aperta.'],
  empate: ['Canto constante, sem euforia: a torcida espera o lance que decide.', 'A bateria dá o ritmo e a arquibancada responde, pé no chão.'],
  intervalo: ['A torcida troca ideia no intervalo e a bateria mantém o ritmo baixinho.', 'No intervalo, o coro continua em ondas e a fila do banheiro cresce.'],
  'final-apertado': ['Últimos minutos! O coro vira grito contínuo e ninguém mais senta.', 'A torcida inteira de pé, mão na cabeça, empurrando cada bola.'],
  vaia: ['Algumas vaias tímidas descem das arquibancadas.', 'O estádio começa a murmurar contra o time.'],
  cala: ['Dá para ouvir os jogadores gritando em campo de tão quieto que ficou.', 'A arquibancada fica muda, só o árbitro apita.'],
};
const EMOJI: Record<CrowdId, string> = { entrada: '🎺', gol: '🎉', 'gol-contra': '😶', pressao: '🔥', susto: '😬', ganhando: '🥁', perdendo: '💪', empate: '🎶', intervalo: '🍻', 'final-apertado': '📣', vaia: '😒', cala: '🤫' };
const LEVEL: Record<CrowdId, number> = { entrada: 0.55, gol: 1, 'gol-contra': 0.1, pressao: 0.85, susto: 0.5, ganhando: 0.7, perdendo: 0.6, empate: 0.5, intervalo: 0.25, 'final-apertado': 0.95, vaia: 0.3, cala: 0.08 };

/** O que a torcida canta agora, conforme placar, lance recente e minuto. `mySide` 0 = mandante. */
export function crowdMood(f: Fixture, v: LiveView, mySide: 0 | 1): Crowd {
  const e = v.clock.elapsed;
  const diff = v.score[mySide] - v.score[1 - mySide];
  const recent = v.feed.filter((i) => e - i.at < 3.5 && e - i.at >= 0);
  const mine = (i: LiveItem) => i.side && (i.side === 'home' ? 0 : 1) === mySide;
  let id: CrowdId;
  const goal = recent.find((i) => i.kind === 'gol' || i.kind === 'penalti');
  if (v.clock.phase === 'INT') id = 'intervalo';
  else if (goal) id = mine(goal) ? 'gol' : 'gol-contra';
  else if (e < 3) id = 'entrada';
  else if (recent.some((i) => mine(i) && (i.kind === 'trave' || i.kind === 'escanteio' || i.kind === 'chance'))) id = 'pressao';
  else if (recent.some((i) => !mine(i) && i.side && (i.kind === 'trave' || i.kind === 'chance'))) id = 'susto';
  else if (e > 100 && Math.abs(diff) <= 1) id = 'final-apertado';
  else if (diff > 0) id = 'ganhando';
  else if (diff < 0) id = e > 75 ? 'vaia' : 'perdendo';
  else id = e > 40 && v.stats.shots[mySide] + v.stats.shots[1 - mySide] < 4 ? 'cala' : 'empate';
  const list = SONGS[id];
  const k = Math.floor(e / 3);
  return { id, emoji: EMOJI[id], line: list[createRng(hashSeed('lb-crowd', f.id, k)).int(0, list.length - 1)], level: LEVEL[id] };
}

// ---------- Replay do gol ----------

export interface ReplayStep { x: number; y: number; who: string; verb: string }

/** Caminho (determinístico) da bola até o gol. `players` = nomes de companheiros, `scorer` = quem fez. */
export function replayPath(fid: string, at: number, side: 'home' | 'away', scorer: string, players: string[], penalty: boolean): ReplayStep[] {
  const r = createRng(hashSeed('lb-replay', fid, at.toFixed(1)));
  const dir = side === 'home' ? 1 : -1;
  const gx = side === 'home' ? PITCH_W : 0;
  const px = (d: number) => (side === 'home' ? PITCH_W * d : PITCH_W * (1 - d));
  const mates = players.filter((p) => p !== scorer);
  const name = (i: number) => mates[i % Math.max(1, mates.length)] ?? 'Companheiro';
  const gy = PITCH_H / 2 + (r.next() - 0.5) * 6;
  if (penalty) {
    return [
      { x: px(0.84), y: PITCH_H / 2, who: scorer, verb: 'coloca a bola na marca' },
      { x: gx - dir * 0.6, y: gy + (r.next() - 0.5) * 3, who: scorer, verb: 'bate o pênalti' },
    ];
  }
  const start = r.int(0, 3);
  const wing = r.next() < 0.5 ? 14 : 54;
  const steps: ReplayStep[] = [
    { x: px(0.25), y: 20 + r.next() * 28, who: name(start), verb: 'sai jogando' },
    { x: px(0.5), y: 26 + r.next() * 16, who: name(start + 1), verb: 'toca para o meio' },
  ];
  const kind = r.int(0, 2);
  if (kind === 0) {
    steps.push({ x: px(0.78), y: wing, who: name(start + 2), verb: 'abre na ponta' });
    steps.push({ x: px(0.9), y: PITCH_H / 2 + (r.next() - 0.5) * 8, who: scorer, verb: 'recebe o cruzamento' });
  } else if (kind === 1) {
    steps.push({ x: px(0.74), y: PITCH_H / 2 - 8 + r.next() * 16, who: name(start + 2), verb: 'enfia a bola' });
    steps.push({ x: px(0.89), y: PITCH_H / 2 + (r.next() - 0.5) * 12, who: scorer, verb: 'domina na área' });
  } else {
    steps.push({ x: px(0.68), y: 20 + r.next() * 28, who: scorer, verb: 'dribla o marcador' });
    steps.push({ x: px(0.86), y: PITCH_H / 2 + (r.next() - 0.5) * 10, who: scorer, verb: 'invade a área' });
  }
  steps.push({ x: gx - dir * 0.6, y: gy, who: scorer, verb: 'finaliza e marca' });
  return steps;
}

/** Gols já revelados, com minuto e autor. */
export function goalsOf(v: LiveView) {
  return [...v.feed].reverse().filter((i) => i.kind === 'gol' || i.kind === 'penalti');
}
