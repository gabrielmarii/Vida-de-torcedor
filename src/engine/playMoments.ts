// Lances de torcedor: um jogo de toque para cada jeito de acompanhar a partida.
//  - infiltrado: no setor da torcida rival (ou no bar dos rivais), segurar a comemoração ou fingir alegria
//  - chefe: no trabalho, espiar o jogo no celular sem o chefe ver
//  - antena: em casa, o sinal da TV cai e você procura a imagem
//  - bola: no estádio, a bola sobra na sua arquibancada
// O placar já está sorteado e NÃO muda. As consequências são da sua vida: humor, reputação, emprego,
// dinheiro e onde você termina de ver o jogo. A física é pura (passo a passo, sem relógio do aparelho).
// Estado opcional em s.moments: saves antigos começam vazios.
import { clubById, isRival } from '../data/clubs';
import { addXp, unlock } from './achievements';
import { ensureBoss } from './conversa';
import { charge } from './finance';
import { clubHue, recordMemory } from './memories';
import { barPicked } from './preAfter';
import { createRng, hashSeed } from './rng';
import { statusAt } from './sim';
import type { Fixture, GameState, LiveItem } from './types';
import { brl, clamp, notify, uid } from './util';
import { isRemote } from './work';
import { venueOf } from './world';

export interface Res { ok: boolean; msg: string }
export type MomentKind = 'infiltrado' | 'chefe' | 'antena' | 'bola';
export interface MomentStat { n: number; win: number }
export interface MomentsState {
  /** lances já jogados: chave do lance → 1 (venceu) ou 0 */
  done: Record<string, number>;
  stats: Record<MomentKind, MomentStat>;
  /** suspeita da torcida rival (0 a 100) por jogo */
  cover: Record<string, number>;
  /** o disfarce acabou neste jogo */
  blown: Record<string, true>;
  /** o chefe está vendo o jogo com você */
  bossIn: Record<string, true>;
  /** flagra esperando a sua decisão (sobrevive a fechar o app) */
  pending?: { kind: 'infiltrado' | 'chefe'; fixtureId: string };
  /** jogos inteiros infiltrado sem ser descoberto */
  cleanGames: number;
}

export const MOMENT_INFO: Record<MomentKind, { emoji: string; name: string; where: string; how: string }> = {
  infiltrado: { emoji: '🕶️', name: 'Infiltrado', where: 'Jogo fora com ingresso de cadeira, ou no bar dos rivais', how: 'Segure o botão quando olharem para você e solte para respirar.' },
  chefe: { emoji: '🤫', name: 'Escondido do chefe', where: 'Jogo no seu horário de trabalho', how: 'Segure para ver o jogo no celular e solte quando o chefe aparecer.' },
  antena: { emoji: '📡', name: 'Caiu o sinal', where: 'Jogo na TV de casa', how: 'Arraste a antena e fique onde a imagem aparece.' },
  bola: { emoji: '🏐', name: 'Bola na arquibancada', where: 'Jogo no estádio', how: 'Arraste as mãos para onde a bola vai cair.' },
};
export const MOMENT_KINDS = Object.keys(MOMENT_INFO) as MomentKind[];

const blankStats = (): MomentsState['stats'] => ({ infiltrado: { n: 0, win: 0 }, chefe: { n: 0, win: 0 }, antena: { n: 0, win: 0 }, bola: { n: 0, win: 0 } });
export function ensureMoments(s: GameState): MomentsState {
  const m = (s.moments ??= {} as MomentsState);
  m.done ??= {}; m.cover ??= {}; m.blown ??= {}; m.bossIn ??= {}; m.cleanGames ??= 0;
  m.stats = { ...blankStats(), ...m.stats };
  return m;
}
export const momentStat = (s: GameState, k: MomentKind): MomentStat => s.moments?.stats?.[k] ?? { n: 0, win: 0 };

const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Onde você está vendo o jogo ----------

const howOf = (s: GameState, f: Fixture) => s.matchLog.find((e) => e.fixtureId === f.id)?.how;
const mineIn = (s: GameState, f: Fixture) => f.home === s.character.clubId || f.away === s.character.clubId;

/** No meio da torcida deles: 'estadio' (cadeira em jogo fora) ou 'bar' (Choperia dos Rivais). */
export function undercover(s: GameState, f: Fixture): 'estadio' | 'bar' | null {
  if (!mineIn(s, f) || s.moments?.blown?.[f.id]) return null;
  const how = howOf(s, f);
  if (how === 'bar') return barPicked(s, f.id).crowd === 'rival' ? 'bar' : null;
  if (how !== 'estadio' || f.venue || f.away !== s.character.clubId) return null;
  const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
  return t && t.sector !== 'visitante' ? 'estadio' : null;
}

/** No posto de trabalho, com o chefe por perto (home office não conta). */
export function peekingAtWork(s: GameState, f: Fixture): boolean {
  return !!s.job && !isRemote(s.job) && howOf(s, f) === 'radio' && !s.moments?.bossIn?.[f.id] && statusAt(s).status === 'trabalho';
}
export const coverOf = (s: GameState, f: Fixture) => Math.round(s.moments?.cover?.[f.id] ?? 0);

// ---------- Quando cada lance acontece ----------

export interface Moment { key: string; kind: MomentKind; at: number; mode?: 'segurar' | 'fingir'; level: 1 | 2 | 3; seed: string }

const WINDOW = 2; // minutos de jogo em que o lance ainda pode abrir
const isGoal = (i: LiveItem) => i.kind === 'gol' || i.kind === 'penalti';

/** Lances possíveis neste jogo para o jeito como você está assistindo. Determinístico. */
export function momentsFor(s: GameState, f: Fixture): Moment[] {
  const feed = f.live?.feed ?? [];
  if (!feed.length || !mineIn(s, f)) return [];
  const rng = createRng(hashSeed('moments', f.id));
  const mk = (kind: MomentKind, at: number, level: Moment['level'], mode?: Moment['mode']): Moment => ({ key: `${f.id}:${kind}:${at.toFixed(1)}`, kind, at, level, mode, seed: `${f.id}:${at.toFixed(1)}` });
  if (undercover(s, f)) {
    const base = isRival(f.home, f.away) ? 2 : 1;
    return feed.filter((i) => isGoal(i) && i.side).slice(0, 4).map((i, n) => {
      const mine = (i.side === 'home' ? f.home : f.away) === s.character.clubId;
      return mk('infiltrado', i.at, Math.min(3, base + (n > 1 ? 1 : 0)) as Moment['level'], mine ? 'segurar' : 'fingir');
    });
  }
  const how = howOf(s, f);
  if (how === 'radio' && s.job && !isRemote(s.job)) return [mk('chefe', rng.int(9, 16), 1), mk('chefe', rng.int(34, 42), 2), mk('chefe', rng.int(76, 90), 3)];
  if (how === 'tv') {
    const stream = s.inventory.some((i) => i.itemId === 'streaming');
    if (!rng.chance(stream ? 0.4 : 0.6)) return [];
    // o sinal costuma cair na pior hora: pouco antes de um gol, quando há um
    const goals = feed.filter((i) => isGoal(i) && i.at > 6);
    const at = goals.length && rng.chance(0.7) ? rng.pick(goals).at - 2 : rng.int(65, 90);
    return [mk('antena', at, rng.chance(0.4) ? 2 : 1)];
  }
  if (how === 'estadio') {
    const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
    const out = feed.filter((i) => i.kind === 'chance' && i.at > 5);
    if (t?.sector === 'camarote' || !out.length || !rng.chance(0.4)) return [];
    return [mk('bola', rng.pick(out).at, rng.int(1, 3) as Moment['level'])];
  }
  return [];
}

/** Lance para abrir agora, se houver. */
export function momentDue(s: GameState, f: Fixture, elapsed: number): Moment | null {
  const done = s.moments?.done ?? {};
  const m = momentsFor(s, f).find((x) => done[x.key] === undefined && elapsed >= x.at && elapsed < x.at + WINDOW);
  if (!m || (m.kind === 'chefe' && !peekingAtWork(s, f))) return null;
  return m;
}

// ---------- Física: olhares (infiltrado e chefe) ----------

export type StealthMode = 'segurar' | 'fingir' | 'chefe';
export interface Look { from: number; to: number }
export interface StealthCfg { mode: StealthMode; secs: number; looks: Look[] }
export interface StealthSt { t: number; strain: number; heat: number; prog: number; end: null | 'ok' | 'pouco' | 'grito' | 'pego' }

/** Aviso antes de cada olhar e tolerância de reação (segundos). */
export const LOOK_WARN = 0.55;
export const LOOK_GRACE = 0.25;

export function stealthCfg(mode: StealthMode, level: number, seed: string): StealthCfg {
  const r = createRng(hashSeed('stealth', mode, seed));
  const secs = mode === 'chefe' ? 11 : 8;
  const looks: Look[] = [];
  let t = 1.1 + r.next() * 0.5;
  while (t < secs - 0.7) {
    const dur = 0.7 + r.next() * 0.55;
    looks.push({ from: t, to: Math.min(secs, t + dur) });
    // folga mínima: dá para recuperar o fôlego gasto neste olhar antes do próximo
    t += dur + Math.max(0.55 + (dur + 0.45) * 0.66, 1.5 - level * 0.2 + r.next() * 0.6);
  }
  return { mode, secs, looks };
}
export const stealthStart = (): StealthSt => ({ t: 0, strain: 25, heat: 0, prog: 0, end: null });
export const lookingAt = (c: StealthCfg, t: number) => c.looks.some((l) => t >= l.from && t < l.to);
export const warningAt = (c: StealthCfg, t: number) => c.looks.some((l) => t >= l.from - LOOK_WARN && t < l.from);

/** Avança a cena `dt` segundos com o botão seguro (`hold`) ou solto. */
export function stealthStep(c: StealthCfg, a: StealthSt, dt: number, hold: boolean): StealthSt {
  if (a.end) return a;
  const t = a.t + dt;
  const seen = c.looks.some((l) => t >= l.from + LOOK_GRACE && t < l.to);
  let { strain, heat, prog } = a;
  if (c.mode === 'chefe') {
    if (hold) { prog = Math.min(100, prog + 24 * dt); if (seen) heat += 240 * dt; }
  } else {
    strain = clamp(strain + (hold ? 34 : -52) * dt);
    if (seen && !hold) heat += 85 * dt;
  }
  heat = Math.min(100, heat);
  const end: StealthSt['end'] = heat >= 100 ? 'pego' : strain >= 100 ? 'grito' : prog >= 100 ? 'ok' : t >= c.secs ? (c.mode === 'chefe' ? 'pouco' : 'ok') : null;
  return { t, strain, heat, prog, end };
}

// ---------- Física: antena ----------

export const ANTENNA_SECS = 9;
export const ANTENNA_NEED = 1.6;
/** Posição boa da antena (0 a 100): anda devagar e pula uma vez no meio. */
export function antennaSpot(seed: string, level: number, t: number): number {
  const r = createRng(hashSeed('antena', seed));
  const a = r.int(12, 88);
  const b = (a + r.int(30, 60)) % 88 + 6;
  const jump = 3.2 + r.next() * 1.5;
  return clamp((level > 1 && t > jump ? b : a) + Math.sin(t * 1.1) * 4, 2, 98);
}
export const antennaSignal = (x: number, spot: number) => clamp(1 - Math.abs(x - spot) / 26, 0, 1);
export const ANTENNA_GOOD = 0.72;

// ---------- Física: bola ----------

export const BALL_SECS = 2.6;
export const BALL_REACH = 11;
/** Posição da bola (0 a 100) no instante t: curva com vento; no nível alto desvia numa mão no caminho. */
export function ballX(seed: string, level: number, t: number): number {
  const r = createRng(hashSeed('bola', seed));
  const from = r.int(30, 70);
  const to = r.int(8, 92);
  const curve = (r.next() - 0.5) * (14 + level * 10);
  const dodge = level > 1 ? (r.chance(0.5) ? 1 : -1) * r.int(8, 16) : 0;
  const k = clamp(t / BALL_SECS, 0, 1);
  const dev = k > 0.62 ? dodge * ((k - 0.62) / 0.38) : 0;
  return clamp(from + (to - from) * k + Math.sin(k * Math.PI) * curve + dev, 4, 96);
}
export const ballCaught = (hands: number, seed: string, level: number) => Math.abs(hands - ballX(seed, level, BALL_SECS)) <= BALL_REACH;

// ---------- Resultado e consequências ----------

export interface Choice { id: string; label: string; hint: string }
export interface Outcome extends Res { win: boolean; choices?: Choice[] }

function close(s: GameState, m: Moment, win: boolean): boolean {
  const st = ensureMoments(s);
  if (st.done[m.key] !== undefined) return false;
  st.done[m.key] = win ? 1 : 0;
  st.stats[m.kind].n += 1;
  if (win) st.stats[m.kind].win += 1;
  const keys = Object.keys(st.done);
  if (keys.length > 80) for (const k of keys.slice(0, keys.length - 80)) delete st.done[k];
  return true;
}
const feel = (s: GameState, happy: number, stress: number) => {
  s.needs.happiness = clamp(s.needs.happiness + happy);
  s.needs.stress = clamp(s.needs.stress + stress);
};
const perf = (s: GameState, d: number) => { if (s.job) s.job.performance = clamp(s.job.performance + d); };
const bossMood = (s: GameState, d: number) => { const b = ensureBoss(s); if (b) b.mood = clamp(b.mood + d, -50, 50); };
const already: Outcome = { ok: false, msg: 'Esse lance já passou.', win: false };

/** Só assistir: fecha o lance sem prêmio nem risco. */
export function skipMoment(s: GameState, m: Moment): Res {
  const st = ensureMoments(s);
  if (st.done[m.key] === undefined) st.done[m.key] = 0;
  return ok('');
}

export function finishStealth(s: GameState, f: Fixture, m: Moment, r: Pick<StealthSt, 'end' | 'heat'>): Outcome {
  const st = ensureMoments(s);
  if (m.kind === 'chefe') {
    if (!close(s, m, r.end === 'ok')) return already;
    const last = f.live?.feed.filter((i) => i.at <= m.at + 1 && i.kind !== 'apito' && i.kind !== 'intervalo').at(-1);
    if (r.end === 'ok') { feel(s, 3, -3); addXp(s, 8); return { ok: true, win: true, msg: `Você viu tudo e ninguém percebeu. ${last ? `“${last.text}”` : ''}`.trim() }; }
    if (r.end !== 'pego') return { ok: true, win: false, msg: 'Deu para ver só uns segundos. O jogo segue e o serviço também.' };
    st.pending = { kind: 'chefe', fixtureId: f.id };
    return { ok: true, win: false, msg: `${ensureBoss(s)?.name.split(' ')[0] ?? 'O chefe'} parou do seu lado e viu a tela.`, choices: pendingChoices(s) };
  }
  const clean = r.end === 'ok';
  const cover = clamp((st.cover[f.id] ?? 0) + (clean ? r.heat * 0.4 : 100));
  if (!close(s, m, clean && cover < 100)) return already;
  st.cover[f.id] = cover;
  if (clean && cover < 100) {
    feel(s, m.mode === 'segurar' ? 3 : 0, m.mode === 'segurar' ? 0 : 1);
    s.fan.reputation = clamp(s.fan.reputation + 0.5);
    addXp(s, 12);
    const calm = r.heat < 25;
    return { ok: true, win: true, msg: m.mode === 'segurar' ? (calm ? 'Por dentro, carnaval. Por fora, cara de velório. Ninguém notou.' : 'Escapou um sorrisinho, e o cara da frente olhou torto. Passou.') : (calm ? 'Você aplaudiu o gol deles com cara de quem ama. Doeu, mas colou.' : 'Seu “uhul” saiu meio morto. Alguém estranhou.') };
  }
  st.pending = { kind: 'infiltrado', fixtureId: f.id };
  return { ok: true, win: false, msg: r.end === 'grito' ? 'Não deu para segurar: escapou o grito. Todo mundo virou para você.' : 'Descobriram: “Ei, você não é daqui, não.”', choices: pendingChoices(s) };
}

export const ROUND_PRICE = 48;

/** Opções do flagra em aberto. */
export function pendingChoices(s: GameState): Choice[] {
  const p = s.moments?.pending;
  if (!p) return [];
  if (p.kind === 'infiltrado') {
    const f = s.league.fixtures.find((x) => x.id === p.fixtureId);
    const bar = f && howOf(s, f) === 'bar';
    return [
      { id: 'sair', label: bar ? 'Ir para a mesa dos fundos' : 'Ir para o setor visitante', hint: 'Seguro. O disfarce acaba, e você pode torcer à vontade.' },
      { id: 'rodada', label: `Pagar uma rodada (${brl(ROUND_PRICE)})`, hint: 'Todo mundo relaxa e você continua ali, ainda sob olhares.' },
      { id: 'humor', label: 'Levar na esportiva', hint: `${Math.round(humorChance(s) * 100)}% de virar piada boa. Se falhar, sai de lá vaiado.` },
    ];
  }
  const b = ensureBoss(s);
  return [
    { id: 'desculpa', label: 'Pedir desculpa', hint: 'Desempenho −3. A bronca é curta.' },
    { id: 'mentira', label: '“Era mensagem de cliente”', hint: `${Math.round(lieChance(s) * 100)}% de colar. Se não colar, desempenho −8.` },
    { id: 'convite', label: `Chamar ${b?.name.split(' ')[0] ?? 'o chefe'} para ver junto`, hint: `Torce para o ${b ? clubById(b.clubId).name : 'time dele'}. ${Math.round(inviteChance(s) * 100)}% de topar.` },
  ];
}
const humorChance = (s: GameState) => clamp(0.35 + s.fan.reputation / 250 + (s.character.personality === 'festeiro' ? 0.15 : 0), 0.1, 0.85);
const lieChance = (s: GameState) => clamp(0.25 + (s.job?.performance ?? 50) / 250 + (s.phone.boss?.mood ?? 0) / 250, 0.1, 0.75);
function inviteChance(s: GameState) {
  const b = s.phone.boss;
  const base = !b ? 0.4 : b.clubId === s.character.clubId ? 0.85 : isRival(b.clubId, s.character.clubId) ? 0.25 : 0.45;
  return clamp(base + (b?.mood ?? 0) / 200, 0.05, 0.95);
}

/** Resolve o flagra. `won` é para a tela saber o tom da resposta. */
export function resolvePending(s: GameState, id: string): Res & { won: boolean } {
  const st = ensureMoments(s);
  const p = st.pending;
  if (!p) return { ...fail('Isso já foi resolvido.'), won: false };
  if (!pendingChoices(s).some((c) => c.id === id)) return { ...fail('Escolha inválida.'), won: false };
  const luck = createRng(hashSeed('flagra', p.fixtureId, id, st.stats[p.kind].n)).next();
  const done = (msg: string, won: boolean) => { delete st.pending; return { ok: true, msg, won }; };
  if (p.kind === 'infiltrado') {
    if (id === 'sair') { st.blown[p.fixtureId] = true; feel(s, 0, 1); return done('Você saiu de fininho e agora está entre os seus. Pode gritar.', true); }
    if (id === 'rodada') {
      const pay = charge(s, ROUND_PRICE, 'lazer', 'Rodada para a torcida rival');
      if (!pay.ok) return { ...fail(pay.error ?? 'Pagamento recusado.'), won: false };
      st.cover[p.fixtureId] = 45;
      return done('Copos no alto e paz selada. Mas agora eles sabem o seu rosto.', true);
    }
    if (luck < humorChance(s)) { st.cover[p.fixtureId] = 30; s.fan.reputation = clamp(s.fan.reputation + 2); feel(s, 3, -2); return done('“Vim estudar o adversário!” A fileira inteira riu e te deixou ficar.', true); }
    st.blown[p.fixtureId] = true; feel(s, -4, 6);
    return done('A piada morreu no ar. Você foi embora dali debaixo de vaia.', false);
  }
  if (id === 'desculpa') { perf(s, -3); bossMood(s, -3); return done('“Guarda isso e volta ao trabalho.” Podia ser pior.', false); }
  if (id === 'mentira') {
    if (luck < lieChance(s)) return done('Um aceno de cabeça e silêncio. Colou, por enquanto.', true);
    perf(s, -8); bossMood(s, -10); feel(s, -2, 5);
    return done('“Cliente com placar no canto da tela?” Bronca na frente de todos.', false);
  }
  if (luck < inviteChance(s)) {
    st.bossIn[p.fixtureId] = true; bossMood(s, 10); feel(s, 5, -4); unlock(s, 'chefe-convertido');
    return done('“Só cinco minutos.” Já puxou uma cadeira. O resto do jogo é liberado.', true);
  }
  perf(s, -6); bossMood(s, -6); feel(s, -1, 4);
  return done('“Você está me chamando para ver jogo no expediente?” Não era o dia.', false);
}

export function finishAntenna(s: GameState, f: Fixture, m: Moment, win: boolean): Outcome {
  if (!close(s, m, win)) return already;
  if (win) { feel(s, 2, -2); addXp(s, 5); return { ok: true, win, msg: 'A imagem voltou! Ninguém respira perto dessa antena.' }; }
  feel(s, -1, 3);
  const goal = f.live?.feed.find((i) => isGoal(i) && i.at >= m.at && i.at <= m.at + 3);
  const mine = goal && (goal.side === 'home' ? f.home : f.away) === s.character.clubId;
  return { ok: true, win, msg: goal ? (mine ? 'Sem imagem, mas o prédio inteiro gritou. Alguma coisa boa aconteceu.' : 'Sem imagem, e um vizinho soltou um palavrão. Mau sinal.') : 'Quando a imagem voltou, o lance já tinha passado.' };
}

export const BALL_CHOICES: Choice[] = [
  { id: 'devolver', label: 'Devolver para o campo', hint: 'O setor aplaude: reputação +2.' },
  { id: 'guardar', label: 'Esconder na mochila', hint: '55% de levar a bola do jogo. Se o segurança vir, reputação −1.' },
];
export function finishBall(s: GameState, _f: Fixture, m: Moment, win: boolean): Outcome {
  if (!close(s, m, win)) return already;
  if (!win) return { ok: true, win, msg: 'Passou entre os dedos e sobrou para a fileira de trás.' };
  feel(s, 3, 0); addXp(s, 10); unlock(s, 'bola-na-mao');
  return { ok: true, win, msg: 'Agarrou firme! O setor inteiro olha para você.', choices: BALL_CHOICES };
}
/** Decide o destino da bola agarrada (uma vez por lance vencido). */
export function decideBall(s: GameState, f: Fixture, m: Moment, id: string): Res & { won: boolean } {
  const st = ensureMoments(s);
  const key = `${m.key}:destino`;
  if (st.done[m.key] !== 1 || st.done[key] !== undefined) return { ...fail('Isso já foi resolvido.'), won: false };
  st.done[key] = 1;
  if (id !== 'guardar') { s.fan.reputation = clamp(s.fan.reputation + 2); feel(s, 2, 0); return { ...ok('Você devolveu com um chutão e ganhou aplausos do setor.'), won: true }; }
  if (createRng(hashSeed('bola-fica', m.seed)).next() >= 0.55) { s.fan.reputation = clamp(s.fan.reputation - 1); feel(s, -1, 2); return { ...ok('O segurança estendeu a mão: “A bola, por favor.”'), won: false }; }
  const label = `${clubById(f.home).short} x ${clubById(f.away).short}`;
  s.inventory.push({ id: uid(s, 'i'), itemId: `bola-jogo:${f.id}`, name: `Bola do jogo: ${label}`, category: 'lembranca', acquiredAt: s.now, note: `Agarrada na arquibancada • ${venueOf(f).stadium}`, displayed: true, value: 320 });
  return { ...ok('Ninguém viu. A bola do jogo é sua e já está nas suas lembranças.'), won: true };
}

/** Apito final: prêmio por passar o jogo inteiro infiltrado e limpeza do que era só desta partida. */
export function momentsOnFullTime(s: GameState, f: Fixture) {
  const st = s.moments;
  if (!st) return;
  if (st.pending?.fixtureId === f.id) resolvePending(s, st.pending.kind === 'chefe' ? 'desculpa' : 'sair');
  const played = Object.entries(st.done).some(([k, v]) => v === 1 && k.startsWith(`${f.id}:infiltrado:`));
  if (played && undercover(s, f) && (st.cover[f.id] ?? 0) < 100) {
    st.cleanGames += 1;
    addXp(s, 30);
    s.fan.reputation = clamp(s.fan.reputation + 1);
    unlock(s, 'agente-duplo');
    const where = howOf(s, f) === 'bar' ? barPicked(s, f.id).name : venueOf(f).stadium;
    notify(s, 'Missão cumprida 🕶️', `Você viu o jogo inteiro no meio da torcida deles e saiu pela porta da frente (${where}).`, 'sucesso');
    recordMemory(s, { key: `infiltrado:${f.id}`, category: 'estadio', title: `Infiltrado: ${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`, place: where, art: '🕶️', hue: clubHue(s), desc: 'O jogo inteiro disfarçado no meio da torcida rival.', details: [{ label: 'Lugar', value: where }] });
  }
  delete st.cover[f.id]; delete st.blown[f.id]; delete st.bossIn[f.id];
}
