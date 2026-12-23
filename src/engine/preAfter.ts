// Antes e depois do jogo: o que o torcedor faz nos dias em volta da partida.
// Churrasco pré-jogo, escolha do bar, rádio a caminho, palpite de escalação com
// ranking, mesa de bar que dura semanas, vídeo da reação ao gol, ressaca moral,
// rituais que viram lenda, pedido de música no ônibus, carona solidária e o
// humor da semana (que depende dos resultados e mexe no trabalho e nas relações).
//
// Módulo "observador": sim.ts chama preAfterStep (a cada passo), preAfterDaily
// e preAfterOnFullTime; matchDay.ts chama os ganchos de caminho/bar/ritual.
// Estado opcional em s.preAfter (ensurePreAfter migra saves antigos).

import { scanWindow } from './scan';
import { clubById } from '../data/clubs';
import { squadFor } from './brasil';
import { unlock } from './achievements';
import { earn } from './finance';
import { cityFoodFactor, recordMeal } from './food';
import { isClassic, isFinal, matchWinner } from './league';
import { buildSheet, pickFormation, FORMATIONS, type FormationId } from './lineup';
import { clubHue, recordMemory } from './memories';
import { addMoment, chatForPerson, ensurePhone, publishPost, pushMsg } from './phone';
import { shortName } from './people';
import { createRng, hashSeed } from './rng';
import { chargeAny, startActivity, statusAt } from './sim';
import { addPresence, torcidaActive } from './torcida';
import { DAY, HOUR, MIN, fmtDate, startOfDay } from './time';
import { venueOf } from './world';
import type { Fixture, GameState, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Catálogos ----------

export type BbqMenu = 'basico' | 'completo' | 'premium';
export const BBQ_MENUS: { id: BbqMenu; name: string; emoji: string; per: number; desc: string; fun: number }[] = [
  { id: 'basico', name: 'Básico', emoji: '🌭', per: 28, desc: 'Linguiça, pão de alho e refri.', fun: 3 },
  { id: 'completo', name: 'Completo', emoji: '🥩', per: 46, desc: 'Picanha, linguiça, cerveja e vinagrete.', fun: 5 },
  { id: 'premium', name: 'Premium', emoji: '🍖', per: 78, desc: 'Cortes nobres, caipirinha e sobremesa.', fun: 7 },
];

export type BarCrowd = 'torcida' | 'mista' | 'familia' | 'rival' | 'premium';
export interface BarInfo { id: string; name: string; emoji: string; crowd: BarCrowd; tv: number; price: number; vibe: string; risk?: string }
export const BARS: BarInfo[] = [
  { id: 'padrao', name: 'Bar da esquina', emoji: '🍺', crowd: 'mista', tv: 2, price: 1, vibe: 'O de sempre: mesa, telão e a galera.' },
  { id: 'gol-de-placa', name: 'Bar Gol de Placa', emoji: '🥁', crowd: 'torcida', tv: 3, price: 1.15, vibe: 'Só torcedor do seu time. Barulhento e lotado.', risk: 'Perder aqui dói em dobro, mas junto.' },
  { id: 'telao', name: 'Pizzaria do Telão', emoji: '🍕', crowd: 'familia', tv: 3, price: 0.95, vibe: 'Tranquilo, com família e criança. Sem exagero.' },
  { id: 'rivais', name: 'Choperia dos Rivais', emoji: '😈', crowd: 'rival', tv: 2, price: 0.9, vibe: 'Mesa cercada de rival. Vitória ali vale ouro.', risk: 'Derrota rende zoeira pesada, e gol seu ali se comemora por dentro.' },
  { id: 'arena', name: 'Sport Bar Arena 4K', emoji: '📺', crowd: 'premium', tv: 4, price: 1.6, vibe: 'Telões gigantes, ar-condicionado e couvert.' },
];
export const barById = (id?: string) => BARS.find((b) => b.id === id) ?? BARS[0];

export type StationId = 'torcida' | 'esportiva' | 'clube';
export const STATIONS: { id: StationId; name: string; emoji: string; dial: string; vibe: string; tipChance: number }[] = [
  { id: 'torcida', name: 'Rádio Torcida AM', emoji: '📻', dial: 'AM 820', vibe: 'Apaixonada: grita, canta e esquenta o clima.', tipChance: 0.55 },
  { id: 'esportiva', name: 'Esportiva FM', emoji: '🎙️', dial: 'FM 94,5', vibe: 'Analítica: boletim, números e escalação provável.', tipChance: 0.85 },
  { id: 'clube', name: 'Voz do Clube', emoji: '🔊', dial: 'AM 1180', vibe: 'Clubista: só fala bem do seu time e enrola.', tipChance: 0.4 },
];

export const SONGS: { id: string; name: string; emoji: string; verse: string; hit: number }[] = [
  { id: 'hino', name: 'Hino do clube', emoji: '🎼', verse: 'Todos cantam juntos, de pé, no corredor do ônibus.', hit: 0.7 },
  { id: 'vamos', name: '“Vamos, vamos, meu time!”', emoji: '🥁', verse: 'Palmas no ritmo e o motorista buzinando junto.', hit: 0.6 },
  { id: 'sambinha', name: 'Sambinha da vitória', emoji: '🎶', verse: 'Pandeiro de caixa de fósforo e coro afinado.', hit: 0.5 },
  { id: 'provoca', name: 'Provocação ao rival', emoji: '😈', verse: 'Todo mundo canta olhando para o ônibus do lado.', hit: 0.4 },
  { id: 'pagode', name: 'Pagodão de resenha', emoji: '🪘', verse: 'O cobrador vira pandeirista oficial da viagem.', hit: 0.45 },
  { id: 'sertanejo', name: 'Sertanejo universitário', emoji: '🎸', verse: 'Metade canta, metade finge que não conhece.', hit: 0.35 },
];

// ---------- Estado ----------

export interface Bbq {
  id: string; fixtureId: string; at: number; menu: BbqMenu; guests: string[]; declined: string[]; split: boolean;
  status: 'marcado' | 'feito' | 'cancelado'; cost?: number; note?: string;
}
export interface BarStat { visits: number; wins: number; losses: number }
export interface Prediction { fixtureId: string; xi: string[]; formation: FormationId; madeAt: number; done?: boolean; hits?: number; formHit?: boolean; score?: number; friends?: { id: string; name: string; hits: number; score: number }[] }
export interface RankSeason { season: number; games: number; pts: number; perfect: number; best: number; friends: Record<string, { name: string; games: number; pts: number }> }
export interface MesaTopic {
  id: string; fixtureId: string; t: number; emoji: string; title: string; options: string[]; need: number;
  mine: number | null; heat: number; stances: Record<string, number>; status: 'aberta' | 'encerrada';
  outcome?: number; verdict?: string; lastDebate?: number; right?: boolean;
}
export interface Clip { id: string; fixtureId: string; t: number; minute: number; player: string; quality: number; label: string; posted: boolean; expires: number }
export interface Moral { level: 1 | 2 | 3; since: number; until: number; fixtureId: string; cause: string; relief: number; done: string[]; lastDay: number }
export interface Legend { key: string; name: string; shirtId: string | null; rituals: string[]; v: number; e: number; d: number; streak: number; best: number; legend: boolean; broken: number; retired?: boolean; last?: 'V' | 'E' | 'D' }
export interface Carpool { fixtureId: string; mode: 'dar' | 'pegar'; ids: string[]; per: number; done?: boolean }
export interface WeekEntry { t: number; res: 'V' | 'E' | 'D'; w: number; label: string }

export interface PreAfterState {
  bbq: Bbq[];
  barPick: Record<string, string>;
  bars: Record<string, BarStat>;
  radio: { station: StationId; hours: number; tips: Record<string, { id: string; name: string; sure: boolean }[]>; lines: string[] };
  preds: Record<string, Prediction>;
  rank: RankSeason;
  rankHistory: { season: number; pts: number; games: number; leader: string }[];
  mesa: MesaTopic[];
  mesaScore: { right: number; wrong: number };
  rec: Record<string, boolean>;
  clips: Clip[];
  moral: Moral | null;
  moralCount: number;
  legends: Record<string, Legend>;
  carpool: Record<string, Carpool>;
  songs: { asked: number; played: number; byTrip: Record<string, number>; log: string[]; lastAt: number };
  week: WeekEntry[];
  tier: string;
  rideTotal: number;
}

const blankRank = (season: number): RankSeason => ({ season, games: 0, pts: 0, perfect: 0, best: 0, friends: {} });

/** Leitura sem criar estado (para a tela renderizar sem mexer no save). */
export function peekPreAfter(s: GameState): PreAfterState {
  return s.preAfter ?? ensurePreAfter({ preAfter: undefined, league: { season: s.league.season } } as unknown as GameState);
}

export function ensurePreAfter(s: GameState): PreAfterState {
  const a = (s.preAfter ??= {} as PreAfterState);
  a.bbq ??= [];
  a.barPick ??= {};
  a.bars ??= {};
  a.radio ??= { station: 'esportiva', hours: 0, tips: {}, lines: [] };
  a.preds ??= {};
  a.rank ??= blankRank(s.league.season);
  a.rankHistory ??= [];
  a.mesa ??= [];
  a.mesaScore ??= { right: 0, wrong: 0 };
  a.rec ??= {};
  a.clips ??= [];
  a.moral ??= null;
  a.moralCount ??= 0;
  a.legends ??= {};
  a.carpool ??= {};
  a.songs ??= { asked: 0, played: 0, byTrip: {}, log: [], lastAt: 0 };
  a.week ??= [];
  a.tier ??= '';
  a.rideTotal ??= 0;
  return a;
}

const my = (s: GameState) => s.character.clubId;
const isMine = (s: GameState, f: Fixture) => f.home === my(s) || f.away === my(s);
const fixtureOf = (s: GameState, id: string) => s.league.fixtures.find((f) => f.id === id);
const sideOf = (s: GameState, f: Fixture): 'home' | 'away' => (f.home === my(s) ? 'home' : 'away');
const resOf = (s: GameState, f: Fixture): 'V' | 'E' | 'D' => { const w = matchWinner(f); return w === my(s) ? 'V' : w === null ? 'E' : 'D'; };
const oppOf = (s: GameState, f: Fixture) => clubById(f.home === my(s) ? f.away : f.home);

/** Amigos e família que torcem pelo mesmo time (a mesa, o palpite e o churrasco giram em torno deles). */
export function crew(s: GameState): Person[] {
  return s.people.filter((p) => p.clubId === my(s) && p.role !== 'conhecido' && p.role !== 'rival' && p.role !== 'parceiro' && p.role !== 'filho' && p.affinity >= 20)
    .sort((a, b) => b.affinity - a.affinity);
}
const nameOf = (s: GameState, id: string) => shortName(s.people.find((p) => p.id === id)) || 'Alguém';

/** Próximos jogos do seu time que ainda dá para planejar. */
export function upcoming(s: GameState, max = 4, minAhead = 0): Fixture[] {
  return s.league.fixtures.filter((f) => isMine(s, f) && !f.played && f.kickoff - s.now > minAhead).sort((a, b) => a.kickoff - b.kickoff).slice(0, max);
}

// ---------- 11. Churrasco pré-jogo com a galera ----------

export const bbqAt = (f: Fixture) => Math.max(startOfDay(f.kickoff) + 9 * HOUR, f.kickoff - 6 * HOUR);
export const bbqOf = (s: GameState, fixtureId: string) => ensurePreAfter(s).bbq.find((b) => b.fixtureId === fixtureId && b.status === 'marcado');
export const bbqCost = (menu: BbqMenu, n: number) => Math.round((BBQ_MENUS.find((m) => m.id === menu)?.per ?? 28) * (n + 1));

export function planBbq(s: GameState, fixtureId: string, ids: string[], menu: BbqMenu, split: boolean): Res {
  const a = ensurePreAfter(s);
  const f = fixtureOf(s, fixtureId);
  if (!f || !isMine(s, f) || f.played) return fail('Jogo não encontrado.');
  if (bbqOf(s, fixtureId)) return fail('Já tem churrasco marcado para esse jogo.');
  if (bbqAt(f) - s.now < 3 * HOUR) return fail('Tarde demais: o churrasco seria em menos de 3 horas.');
  if (venueOf(f).cityId !== s.character.homeCityId && f.home !== my(s)) return fail('Churrasco é na sua casa: escolha um jogo na sua cidade.');
  if (!ids.length) return fail('Chame pelo menos um amigo.');
  const r = R(s);
  const guests: string[] = [];
  const declined: string[] = [];
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const away = p.cityId && p.cityId !== s.character.homeCityId;
    const chance = clamp(0.35 + p.affinity / 130 + (p.clubId === my(s) ? 0.15 : -0.1) - (away ? 0.5 : 0), 0.05, 0.97);
    (r.chance(chance) ? guests : declined).push(id);
  }
  if (!guests.length) { for (const id of declined) { const p = s.people.find((x) => x.id === id); if (p) pushMsg(s, chatForPerson(s, id), id, 'Hoje não rola, foi mal! Me chama na próxima 🙏'); } return fail('Ninguém pôde ir. Tente chamar mais gente ou outro dia.'); }
  a.bbq.unshift({ id: uid(s, 'bq'), fixtureId, at: bbqAt(f), menu, guests, declined, split, status: 'marcado' });
  a.bbq = a.bbq.slice(0, 25);
  for (const id of guests) pushMsg(s, chatForPerson(s, id), id, r.pick(['Fechou! Levo o gelo 🧊', 'Tô dentro, já separo a camisa 👕', 'Bora! Quem faz o fogo?', 'Confirmado, pode contar comigo 🔥']));
  for (const id of declined) pushMsg(s, chatForPerson(s, id), id, 'Não vou conseguir, mas mandem foto! 🥩');
  return ok(`Churrasco marcado para ${fmtDate(bbqAt(f))} às ${new Date(bbqAt(f) + 3 * HOUR).getUTCHours()}h: ${guests.length} confirmaram.`);
}

export function cancelBbq(s: GameState, id: string): Res {
  const b = ensurePreAfter(s).bbq.find((x) => x.id === id && x.status === 'marcado');
  if (!b) return fail('Churrasco não encontrado.');
  b.status = 'cancelado';
  for (const g of b.guests) { const p = s.people.find((x) => x.id === g); if (p) p.affinity = clamp(p.affinity - 1); }
  return ok('Churrasco cancelado. A galera entendeu (mais ou menos).');
}

function runBbq(s: GameState, b: Bbq, t: number) {
  const f = fixtureOf(s, b.fixtureId);
  const r = R(s);
  const n = b.guests.length;
  const menu = BBQ_MENUS.find((m) => m.id === b.menu)!;
  const ff = cityFoodFactor(s.character.homeCityId);
  let total = Math.round(menu.per * (n + 1) * ff);
  const notes: string[] = [];
  const ev = r.next();
  if (ev < 0.14) { total += 25; notes.push('O carvão acabou no meio: correu no mercado (+R$ 25)'); }
  else if (ev < 0.28) { s.needs.stress = clamp(s.needs.stress + 2); notes.push('O vizinho reclamou do som, baixaram o pagode'); }
  else if (ev < 0.45) { s.needs.happiness = clamp(s.needs.happiness + 3); notes.push('A picanha saiu no ponto e virou assunto'); }
  else if (ev < 0.55) notes.push('Alguém esqueceu o gelo: cerveja morna até chegar o resto');
  if (!chargeAny(s, total, 'alimentacao', 'Churrasco pré-jogo em casa')) {
    b.status = 'cancelado'; b.note = 'Sem dinheiro para a carne.';
    notify(s, 'Churrasco cancelado 🥩', 'Faltou dinheiro para comprar a carne. A galera foi comer por conta própria.', 'alerta');
    return;
  }
  let back = 0;
  if (b.split) { back = Math.round(total * 0.55); earn(s, back, 'alimentacao', 'Rateio do churrasco (Pix da galera)'); notes.push(`Rateio no Pix: +${brl(back)}`); }
  b.cost = total - back;
  b.status = 'feito';
  b.note = notes.join(' • ');
  const opp = f ? oppOf(s, f) : undefined;
  s.needs.happiness = clamp(s.needs.happiness + 3 + menu.fun / 2);
  s.needs.stress = clamp(s.needs.stress - 4);
  s.needs.energy = clamp(s.needs.energy - 4);
  recordMeal(s, 'almoco', 'Churrasco pré-jogo em casa', '🍖', 0, 50, -0.5, 2, t);
  for (const g of b.guests) { const p = s.people.find((x) => x.id === g); if (p) { p.affinity = clamp(p.affinity + 4 + menu.fun / 2); p.lastContact = t; } }
  const prev = ensurePreAfter(s).bbq.filter((x) => x.status === 'feito').length;
  ensurePhone(s);
  addMoment(s, 'social', `Churrasco antes de ${f ? clubById(f.home).short + ' x ' + clubById(f.away).short : 'jogo'}`, 'Sua casa', '🍖', clubHue(s), 1.1);
  const first = b.guests.slice(0, 2).map((id) => nameOf(s, id)).join(' e ');
  if (prev >= 1) recordMemory(s, { key: `churrasco-${b.id}`, category: 'vida', title: 'Churrasco antes do jogo', desc: `Você fez o fogo, ${first} trouxe o gelo e todo mundo foi junto para ver ${opp?.name ?? 'o jogo'}.`, place: 'Sua casa', art: '🍖', hue: clubHue(s), details: [{ label: 'Convidados', value: String(n) }, { label: 'Cardápio', value: menu.name }], silent: true });
  if (prev >= 3) unlock(s, 'churrasqueiro');
  notify(s, 'Churrasco pré-jogo 🍖', `${n} convidados • ${menu.name}${notes.length ? ' • ' + notes[0] : ''}.`, 'sucesso');
  startActivity(s, 'churrasco', 'Churrasco pré-jogo em casa', 120, true);
  s.activity!.start = t;
  s.activity!.until = t + 120 * MIN;
}

// ---------- 12. Bar para ver o jogo fora de casa ----------

export function pickBar(s: GameState, fixtureId: string, barId: string): Res {
  const f = fixtureOf(s, fixtureId);
  if (!f || f.played) return fail('Jogo não encontrado.');
  if (!BARS.some((b) => b.id === barId)) return fail('Bar não encontrado.');
  ensurePreAfter(s).barPick[fixtureId] = barId;
  return ok(`${barById(barId).name} escolhido para o jogo.`);
}
export const barPicked = (s: GameState, fixtureId: string) => barById(s.preAfter?.barPick?.[fixtureId]);
/** Fiel de um bar (3 visitas) ganha 8% de desconto. */
export const barDiscount = (s: GameState, barId: string) => ((s.preAfter?.bars?.[barId]?.visits ?? 0) >= 3 ? 0.92 : 1);
export const barPriceFactor = (s: GameState, fixtureId: string) => { const b = barPicked(s, fixtureId); return b.price * barDiscount(s, b.id); };

function barOnResult(s: GameState, f: Fixture, res: 'V' | 'E' | 'D') {
  const a = ensurePreAfter(s);
  const b = barPicked(s, f.id);
  const st = (a.bars[b.id] ??= { visits: 0, wins: 0, losses: 0 });
  st.visits += 1;
  if (res === 'V') st.wins += 1;
  if (res === 'D') st.losses += 1;
  const n = s.needs;
  const notes: string[] = [];
  if (b.crowd === 'torcida') { if (res === 'V') { n.happiness = clamp(n.happiness + 4); addPresence(s, 1); notes.push('O bar inteiro cantou junto'); } else if (res === 'D') { n.stress = clamp(n.stress - 2); notes.push('Perder entre iguais dói menos'); } }
  if (b.crowd === 'rival') { if (res === 'V') { n.happiness = clamp(n.happiness + 6); s.fan.reputation = clamp(s.fan.reputation + 1); notes.push('Calou a mesa rival: lenda do bar'); } else if (res === 'D') { n.stress = clamp(n.stress + 5); n.happiness = clamp(n.happiness - 2); notes.push('Aguentou a zoeira da mesa rival calado'); } }
  if (b.crowd === 'familia') { n.stress = clamp(n.stress - 2); notes.push('Ambiente leve, sem confusão'); }
  if (b.crowd === 'premium') { n.happiness = clamp(n.happiness + 2); notes.push('Telão gigante e ar-condicionado'); }
  if (st.visits === 5) unlock(s, 'bar-fiel');
  if (notes.length) notify(s, `${b.emoji} ${b.name}`, `${notes.join(' • ')}.`, res === 'D' ? 'info' : 'sucesso');
}

// ---------- 13. Rádio no carro ----------

export function tuneRadio(s: GameState, station: StationId): Res {
  ensurePreAfter(s).radio.station = station;
  return ok(`Sintonizado: ${STATIONS.find((x) => x.id === station)!.name}.`);
}

const VEHICLE_ROUTES = new Set(['carro', 'uber', 'taxi', 'onibus-urbano']);
/** Ouve o pré-jogo no caminho: dica de escalação, humor e paixão. Chamado por matchDay.depart. */
export function listenRadio(s: GameState, f: Fixture, route: string, minutes: number, traffic: number): string | null {
  if (!VEHICLE_ROUTES.has(route)) return null;
  const a = ensurePreAfter(s);
  const st = STATIONS.find((x) => x.id === a.radio.station)!;
  const r = createRng(hashSeed('pa-radio', f.id, st.id));
  const sheet = buildSheet(my(s), squadFor(s.league, my(s)), f.id);
  const real = sheet.starters.filter((p) => p.pos !== 'GOL');
  const pick = real[Math.floor(r.next() * real.length)];
  const other = sheet.bench[Math.floor(r.next() * sheet.bench.length)];
  const tips: { id: string; name: string; sure: boolean }[] = [];
  if (pick) tips.push({ id: pick.id, name: pick.name, sure: r.next() < st.tipChance });
  if (other && r.next() < 0.6) tips.push({ id: other.id, name: other.name, sure: false });
  a.radio.tips[f.id] = tips.map((tp) => ({ ...tp, sure: tp.sure && real.some((x) => x.id === tp.id) }));
  a.radio.hours += minutes / 60;
  const opp = oppOf(s, f).name;
  const lines = [`${st.name}: “${pick?.name ?? 'o camisa 9'} deve começar contra o ${opp}, fontes do CT confirmam.”`, `${st.name}: “Chuva fraca, gramado pesado e ${opp} marcando alto. Cuidado na saída de bola.”`, `${st.name}: “A torcida lota as ruas ao redor, é festa de ${clubById(my(s)).short}!”`];
  const line = lines[Math.floor(r.next() * lines.length)];
  a.radio.lines = [line, ...a.radio.lines].slice(0, 6);
  const n = s.needs;
  if (st.id === 'torcida') { s.fan.passion = clamp(s.fan.passion + 0.5); n.happiness = clamp(n.happiness + 1); }
  else if (st.id === 'clube') { n.happiness = clamp(n.happiness + 2); n.stress = clamp(n.stress - 1); }
  else s.fan.passion = clamp(s.fan.passion + 0.2);
  if (traffic > 1.4) n.stress = clamp(n.stress - 2);
  if (a.radio.hours >= 10) unlock(s, 'radialista');
  return `Rádio ligado (${st.name}): ${tips[0] ? `dica de escalação: ${tips[0].name}` : 'resenha e boletim'}`;
}

// ---------- 14. Previsão da escalação com ranking ----------

export const PRED_CLOSE = 60 * MIN;
export const predOf = (s: GameState, fixtureId: string) => s.preAfter?.preds?.[fixtureId];
export const predOpen = (s: GameState, f: Fixture) => !f.played && f.kickoff - s.now > PRED_CLOSE && !predOf(s, f.id)?.done;
export const formationsList = Object.keys(FORMATIONS) as FormationId[];

export function makePrediction(s: GameState, fixtureId: string, xi: string[], formation: FormationId): Res {
  const f = fixtureOf(s, fixtureId);
  if (!f || !isMine(s, f)) return fail('Jogo não encontrado.');
  if (!predOpen(s, f)) return fail('O palpite fecha 1 hora antes do apito.');
  const squad = squadFor(s.league, my(s));
  const ids = [...new Set(xi)].filter((id) => squad.some((p) => p.id === id));
  if (ids.length !== 11) return fail('Escolha 11 jogadores diferentes.');
  if (ids.filter((id) => squad.find((p) => p.id === id)?.pos === 'GOL').length !== 1) return fail('Escolha exatamente 1 goleiro.');
  ensurePreAfter(s).preds[fixtureId] = { fixtureId, xi: ids, formation, madeAt: s.now };
  return ok('Palpite salvo! Vale até 1h antes do jogo.');
}

/** Monta um palpite sugerido (os 11 de melhor nota na formação escolhida). */
export function suggestXI(s: GameState, formation: FormationId): string[] {
  const squad = squadFor(s.league, my(s));
  const sheet = buildSheet(my(s), squad, `sugestao-${formation}`);
  const used = new Set<string>();
  const out: string[] = [];
  for (const slot of FORMATIONS[formation]) {
    const p = squad.filter((x) => x.pos === slot.pos && !used.has(x.id)).sort((x, y) => y.overall - x.overall)[0] ?? sheet.starters.find((x) => !used.has(x.id));
    if (p) { used.add(p.id); out.push(p.id); }
  }
  return out;
}

const predScore = (hits: number, formHit: boolean) => hits * 10 + (formHit ? 15 : 0) + (hits === 11 ? 50 : 0);

function resolvePrediction(s: GameState, f: Fixture) {
  const a = ensurePreAfter(s);
  const p = a.preds[f.id];
  if (!p || p.done) return;
  const sheet = buildSheet(my(s), squadFor(s.league, my(s)), f.id);
  const real = new Set(sheet.starters.map((x) => x.id));
  p.hits = p.xi.filter((id) => real.has(id)).length;
  p.formHit = p.formation === pickFormation(my(s), f.id);
  p.score = predScore(p.hits, p.formHit);
  p.done = true;
  if (a.rank.season !== s.league.season) {
    const top = Object.values(a.rank.friends).sort((x, y) => y.pts - x.pts)[0];
    if (a.rank.games) a.rankHistory.unshift({ season: a.rank.season, pts: a.rank.pts, games: a.rank.games, leader: top && top.pts > a.rank.pts ? top.name : 'Você' });
    a.rankHistory = a.rankHistory.slice(0, 5);
    a.rank = blankRank(s.league.season);
  }
  const rk = a.rank;
  rk.games += 1; rk.pts += p.score; rk.best = Math.max(rk.best, p.hits);
  if (p.hits === 11) rk.perfect += 1;
  p.friends = [];
  for (const c of crew(s).slice(0, 5)) {
    const skill = 0.4 + createRng(hashSeed('pa-skill', c.id)).next() * 0.4;
    const noise = createRng(hashSeed('pa-pred', c.id, f.id)).next() * 0.2 - 0.1;
    const hits = clamp(Math.round(11 * (0.42 + skill * 0.42 + noise)), 3, 11);
    const fh = createRng(hashSeed('pa-form', c.id, f.id)).next() < 0.3 + skill * 0.3;
    const score = predScore(hits, fh);
    p.friends.push({ id: c.id, name: shortName(c), hits, score });
    const fr = (rk.friends[c.id] ??= { name: shortName(c), games: 0, pts: 0 });
    fr.games += 1; fr.pts += score;
  }
  const beat = p.friends.filter((x) => x.score > p.score!);
  const n = s.needs;
  if (p.hits >= 8) { n.happiness = clamp(n.happiness + 3); s.fan.reputation = clamp(s.fan.reputation + 1); }
  if (p.hits >= 9) unlock(s, 'professor-escalacao');
  if (p.hits === 11) unlock(s, 'olho-clinico');
  if (rk.games >= 5 && Object.values(rk.friends).every((x) => rk.pts > x.pts)) unlock(s, 'rei-do-palpite');
  const top = p.friends.sort((x, y) => y.score - x.score)[0];
  if (top) {
    const who = top.id;
    const win = p.score >= top.score;
    pushMsg(s, chatForPerson(s, who), who, win ? `${p.hits} acertos?! Tá bom, hoje você ganhou. Mas semana que vem eu vingo 😤` : `Fiz ${top.hits} acertos, você ${p.hits}. Paga o chopp 😎`);
    if (!win) { const pp = s.people.find((x) => x.id === who); if (pp) pp.affinity = clamp(pp.affinity + 1); }
  }
  notify(s, `Palpite de escalação: ${p.hits}/11 ${p.formHit ? '+ formação' : ''}`.trim(), beat.length ? `${beat.length} amigo(s) acertaram mais. Veja o ranking.` : 'Ninguém te passou nesta rodada! 🏅', p.hits >= 8 ? 'sucesso' : 'info');
}

// ---------- 15. Mesa de bar que discute o jogo por semanas ----------

interface Tpl { key: string; emoji: string; title: string; options: [string, string]; need: number; verdict: [string, string]; test: (pts: number, w: number, n: number) => 0 | 1 }
const TPL: Tpl[] = [
  { key: 'reage', emoji: '🔧', title: 'O time reage depois dessa?', options: ['Vai reagir', 'Vai piorar'], need: 3, verdict: ['O time reagiu mesmo!', 'O time piorou…'], test: (pts) => (pts >= 5 ? 0 : 1) },
  { key: 'candidato', emoji: '🏆', title: 'Esse time é candidato ao título?', options: ['É candidato', 'Ainda não'], need: 4, verdict: ['Candidato, sim!', 'Ainda faltou para ser candidato.'], test: (_p, w) => (w >= 3 ? 0 : 1) },
  { key: 'fundo', emoji: '🕳️', title: 'Chegamos ao fundo do poço?', options: ['Fundo do poço', 'Pode piorar'], need: 3, verdict: ['Era o fundo do poço.', 'Ainda dava para piorar.'], test: (pts) => (pts >= 3 ? 0 : 1) },
  { key: 'classico', emoji: '🔥', title: 'Quem manda no clássico daqui para a frente?', options: ['A gente', 'Eles'], need: 4, verdict: ['O clássico é nosso!', 'O rival mandou nas semanas seguintes.'], test: (pts) => (pts >= 6 ? 0 : 1) },
];

export const mesaOpen = (s: GameState) => ensurePreAfter(s).mesa.filter((m) => m.status === 'aberta');

function openTopic(s: GameState, f: Fixture, res: 'V' | 'E' | 'D') {
  const a = ensurePreAfter(s);
  if (mesaOpen(s).length >= 3) return;
  const myG = sideOf(s, f) === 'home' ? f.hg : f.ag;
  const opG = sideOf(s, f) === 'home' ? f.ag : f.hg;
  const margin = myG - opG;
  const key = isClassic(f) && res !== 'E' ? 'classico' : res === 'D' && margin <= -3 ? 'fundo' : res === 'V' && (f.stage || margin >= 2 || isFinal(f)) ? 'candidato' : res !== 'V' ? 'reage' : null;
  if (!key || a.mesa.some((m) => m.status === 'aberta' && m.title === TPL.find((x) => x.key === key)!.title)) return;
  const tpl = TPL.find((x) => x.key === key)!;
  const stances: Record<string, number> = {};
  for (const c of crew(s).slice(0, 4)) stances[c.id] = createRng(hashSeed('pa-mesa', c.id, f.id)).next() < 0.55 ? 0 : 1;
  a.mesa.unshift({ id: uid(s, 'ms'), fixtureId: f.id, t: s.now, emoji: tpl.emoji, title: tpl.title, options: [...tpl.options], need: tpl.need, mine: null, heat: 30 + Math.abs(margin) * 5, stances, status: 'aberta' });
  a.mesa = a.mesa.slice(0, 20);
  notify(s, `Mesa do bar: ${tpl.title} ${tpl.emoji}`, 'A galera já está discutindo. Escolha seu lado em Perfil › Vida › Antes e depois.', 'info');
}

export function mesaPick(s: GameState, id: string, opt: 0 | 1): Res {
  const m = ensurePreAfter(s).mesa.find((x) => x.id === id && x.status === 'aberta');
  if (!m) return fail('Tópico encerrado.');
  m.mine = opt;
  return ok(`Você bancou: “${m.options[opt]}”.`);
}

export function mesaDebate(s: GameState, id: string): Res {
  const m = ensurePreAfter(s).mesa.find((x) => x.id === id && x.status === 'aberta');
  if (!m) return fail('Tópico encerrado.');
  if (m.mine === null) return fail('Escolha seu lado antes de discutir.');
  if (m.lastDebate && s.now - m.lastDebate < 12 * HOUR) return fail('A mesa já discutiu hoje. Volte mais tarde.');
  m.lastDebate = s.now;
  m.heat = clamp(m.heat + 14);
  let up = 0, down = 0;
  for (const [pid, st] of Object.entries(m.stances)) {
    const p = s.people.find((x) => x.id === pid);
    if (!p) continue;
    if (st === m.mine) { p.affinity = clamp(p.affinity + 2); up++; } else if (m.heat >= 70) { p.affinity = clamp(p.affinity - 2); down++; } else { p.affinity = clamp(p.affinity + 0.5); }
    p.lastContact = s.now;
  }
  s.needs.stress = clamp(s.needs.stress + (m.heat >= 70 ? 2 : -1));
  startActivity(s, 'social', 'Discutindo na mesa do bar', 60, true);
  return ok(m.heat >= 70 ? `A mesa esquentou! ${down ? `${down} amigo(s) ficaram bravos.` : ''}`.trim() : `Boa discussão: ${up} amigo(s) concordaram contigo.`);
}

export function mesaPacify(s: GameState, id: string): Res {
  const m = ensurePreAfter(s).mesa.find((x) => x.id === id && x.status === 'aberta');
  if (!m) return fail('Tópico encerrado.');
  if (!chargeAny(s, 40, 'lazer', 'Rodada para pacificar a mesa')) return fail('Sem dinheiro para a rodada.');
  m.heat = clamp(m.heat - 25);
  for (const pid of Object.keys(m.stances)) { const p = s.people.find((x) => x.id === pid); if (p) p.affinity = clamp(p.affinity + 1); }
  return ok('Rodada paga e paz na mesa. 🍻');
}

function mesaDaily(s: GameState) {
  const a = ensurePreAfter(s);
  for (const m of a.mesa) {
    if (m.status !== 'aberta') continue;
    m.heat = clamp(m.heat - 2);
    const tpl = TPL.find((x) => x.title === m.title);
    if (!tpl) continue;
    const games = s.league.fixtures.filter((f) => isMine(s, f) && f.played && f.kickoff > m.t).sort((x, y) => x.kickoff - y.kickoff).slice(0, tpl.need);
    if (games.length < tpl.need) { if (s.now - m.t > 45 * DAY) m.status = 'encerrada'; continue; }
    let pts = 0, w = 0;
    for (const f of games) { const r = resOf(s, f); if (r === 'V') { pts += 3; w += 1; } else if (r === 'E') pts += 1; }
    const out = tpl.test(pts, w, games.length);
    m.status = 'encerrada'; m.outcome = out; m.verdict = tpl.verdict[out];
    if (m.mine !== null) {
      m.right = m.mine === out;
      a.mesaScore[m.right ? 'right' : 'wrong'] += 1;
      s.needs.happiness = clamp(s.needs.happiness + (m.right ? 3 : -1));
      if (m.right) s.fan.reputation = clamp(s.fan.reputation + 0.5);
      if (a.mesaScore.right >= 3) unlock(s, 'profeta-da-mesa');
    }
    for (const [pid, st] of Object.entries(m.stances)) {
      if (m.mine === null) break;
      const p = s.people.find((x) => x.id === pid);
      if (p && st !== out && m.mine === out) pushMsg(s, chatForPerson(s, pid), pid, 'Tá, você tinha razão na mesa. Pago a próxima 🍺');
      else if (p && st === out && m.mine !== out) pushMsg(s, chatForPerson(s, pid), pid, 'Eu avisei na mesa 😏 Quem paga o chopp?');
    }
    notify(s, `Veredito da mesa ${m.emoji}`, `${m.verdict}${m.mine === null ? '' : m.right ? ' Você acertou!' : ' Você errou dessa vez.'}`, m.right ? 'sucesso' : 'info');
  }
}

// ---------- 16. Gravar reação ao gol e postar ----------

export function setRecording(s: GameState, fixtureId: string, on: boolean): Res {
  const f = fixtureOf(s, fixtureId);
  if (!f || f.played) return fail('Jogo não encontrado.');
  ensurePreAfter(s).rec[fixtureId] = on;
  return ok(on ? 'Celular pronto: você vai gravar a reação aos gols.' : 'Sem gravação: você vai viver o gol de verdade.');
}

function makeClips(s: GameState, f: Fixture, how: string, drinks: number) {
  const a = ensurePreAfter(s);
  if (!a.rec[f.id]) return;
  const side = sideOf(s, f);
  const goals = f.events.filter((e) => (e.type === 'gol' || e.type === 'penalti') && e.side === side).slice(0, 4);
  for (const g of goals) {
    const late = g.minute >= 85 ? 0.5 : 0;
    const q = clamp(0.7 + (how === 'estadio' ? 0.5 : how === 'bar' ? 0.25 : 0) + late + (isClassic(f) ? 0.3 : 0) + (isFinal(f) ? 0.5 : 0) - (drinks >= 5 ? 0.4 : 0) + createRng(hashSeed('pa-clip', f.id, g.minute)).next() * 0.3, 0.5, 2);
    a.clips.unshift({ id: uid(s, 'cl'), fixtureId: f.id, t: s.now, minute: g.minute, player: g.player, quality: Math.round(q * 100) / 100, label: `Gol de ${g.player} aos ${g.minute}'`, posted: false, expires: s.now + 3 * DAY });
  }
  if (goals.length) { s.needs.energy = clamp(s.needs.energy - 1); notify(s, `🎥 ${goals.length} reaç${goals.length > 1 ? 'ões gravadas' : 'ão gravada'}`, 'Veja os vídeos em Perfil › Vida › Antes e depois e poste na Fotorcida.', 'info'); }
  a.clips = a.clips.slice(0, 20);
  a.rec[f.id] = false;
}

export const CLIP_CAPTIONS = ['Que gol!!! 🔥', 'Eu estava lá 🏟️', 'Reação sem filtro 😭', 'Gritei até perder a voz 🗣️'];

export function postClip(s: GameState, clipId: string, caption: string): Res {
  const a = ensurePreAfter(s);
  const c = a.clips.find((x) => x.id === clipId);
  if (!c) return fail('Vídeo não encontrado.');
  if (c.posted) return fail('Esse vídeo já foi postado.');
  ensurePhone(s);
  addMoment(s, 'estadio', c.label, 'Reação ao gol', '🎥', clubHue(s), c.quality);
  const m = s.phone.gallery[0];
  const res = publishPost(s, m.id, caption || CLIP_CAPTIONS[0], 'estadio');
  c.posted = true;
  const r = R(s);
  const post = s.phone.posts[0];
  let extra = '';
  if (post && c.quality >= 1.3 && r.chance(0.2 + s.fan.reputation / 250 + (c.quality - 1.3) * 0.3)) {
    const views = r.int(300, 1800);
    post.likes += views; post.followersGained += Math.round(views / 25); s.phone.followers += Math.round(views / 25);
    s.fan.reputation = clamp(s.fan.reputation + 2);
    extra = ` O vídeo viralizou: +${views} curtidas!`;
    unlock(s, 'viralizou');
    const who = crew(s)[0];
    if (who) pushMsg(s, chatForPerson(s, who.id), who.id, 'Mano, seu vídeo tá em todo grupo 😂🔥');
  } else if (post && c.quality < 0.9) extra = ' Tremeu um pouco, mas a emoção é real.';
  return ok(`${res.msg}${extra}`);
}

export const clipsLive = (s: GameState) => ensurePreAfter(s).clips.filter((c) => !c.posted && c.expires > s.now);

// ---------- 17. Ressaca moral ----------

export const REMEDIES: { id: string; emoji: string; name: string; desc: string; cost: number; relief: number; minutes: number }[] = [
  { id: 'quieto', emoji: '🛋️', name: 'Ficar quieto em casa', desc: 'Sofá, silêncio e nada de notícia.', cost: 0, relief: 18, minutes: 120 },
  { id: 'caminhada', emoji: '🚶', name: 'Caminhar na rua', desc: 'Respirar, andar e esquecer o placar.', cost: 0, relief: 14, minutes: 60 },
  { id: 'analise', emoji: '📼', name: 'Rever o jogo e analisar', desc: 'Entender o que deu errado ajuda a aceitar.', cost: 0, relief: 15, minutes: 90 },
  { id: 'pizza', emoji: '🍕', name: 'Pedir uma pizza', desc: 'Comfort food para o luto.', cost: 70, relief: 16, minutes: 45 },
  { id: 'detox', emoji: '📵', name: 'Desligar as redes por 3 dias', desc: 'Sem zoeira, sem notícia, sem Fotorcida.', cost: 0, relief: 25, minutes: 5 },
  { id: 'amigos', emoji: '🫂', name: 'Resenha de terapia com os amigos', desc: 'Chope, desabafo e abraço de quem sofre junto.', cost: 60, relief: 30, minutes: 120 },
];

function startMoral(s: GameState, f: Fixture, level: 1 | 2 | 3, cause: string) {
  const a = ensurePreAfter(s);
  if (a.moral && a.moral.until > s.now) { a.moral.level = Math.max(a.moral.level, level) as 1 | 2 | 3; a.moral.until = Math.max(a.moral.until, s.now + (level + 1) * DAY); return; }
  a.moral = { level, since: s.now, until: s.now + (level === 3 ? 5 : level === 2 ? 3 : 2) * DAY, fixtureId: f.id, cause, relief: 0, done: [], lastDay: -1 };
  a.moralCount += 1;
  notify(s, 'Ressaca moral 😶‍🌫️', `${cause}. Dá para se cuidar em Perfil › Vida › Antes e depois.`, 'alerta');
}
export const moralActive = (s: GameState) => { const m = s.preAfter?.moral; return m && m.until > s.now && m.relief < 100 ? m : null; };

export function doRemedy(s: GameState, id: string, friendIds: string[] = []): Res {
  const m = moralActive(s);
  const rem = REMEDIES.find((x) => x.id === id);
  if (!m || !rem) return fail('Nada para tratar agora.');
  if (m.done.includes(`${id}:${startOfDay(s.now)}`)) return fail('Você já fez isso hoje.');
  if (s.activity && s.activity.until > s.now) return fail('Termine o que está fazendo antes.');
  if (rem.cost && !chargeAny(s, rem.cost, 'lazer', rem.name)) return fail('Sem dinheiro para isso.');
  let relief = rem.relief;
  if (id === 'amigos') {
    const ppl = friendIds.map((x) => s.people.find((p) => p.id === x)).filter(Boolean) as Person[];
    if (!ppl.length) return fail('Chame pelo menos um amigo.');
    for (const p of ppl) { p.affinity = clamp(p.affinity + 3); p.lastContact = s.now; }
    relief += Math.min(10, ppl.length * 3);
  }
  m.relief = clamp(m.relief + relief, 0, 100);
  m.done.push(`${id}:${startOfDay(s.now)}`);
  const n = s.needs;
  n.stress = clamp(n.stress - 4); n.happiness = clamp(n.happiness + (id === 'pizza' ? 3 : 2));
  if (id === 'caminhada') n.health = clamp(n.health + 1);
  if (id === 'analise') s.fan.passion = clamp(s.fan.passion + 1);
  if (id === 'detox') m.until = Math.min(m.until, s.now + 3 * DAY);
  startActivity(s, 'social', rem.name, rem.minutes, true);
  if (m.relief >= 100) {
    notify(s, 'Superou! 💪', 'A ressaca moral passou. Hora de olhar para o próximo jogo.', 'sucesso');
    if (ensurePreAfter(s).moralCount >= 1) recordMemory(s, { key: `moral-${m.fixtureId}`, category: 'vida', title: 'Superou a pior derrota', desc: `${m.cause}. Você se cuidou, voltou para a arquibancada e seguiu torcendo.`, place: clubById(my(s)).name, art: '💪', hue: clubHue(s), details: [{ label: 'Alívio', value: rem.name }], silent: true });
    unlock(s, 'superou-derrota');
  }
  return ok(`${rem.emoji} ${rem.name}: alívio +${relief}.`);
}

// ---------- 18. Camisa da sorte e ritual que vira lenda ----------

export const ritualKey = (shirtId: string | null, rituals: string[]) => `${shirtId ?? 'sem-camisa'}|${[...rituals].filter((r) => r !== 'camisa').sort().join('+') || 'nenhum'}`;
const RITUAL_NAMES: Record<string, string> = { cafe: 'café reforçado', caminho: 'mesmo caminho', radio: 'rádio', reza: 'promessa', nenhum: 'sem ritual' };

export function legendRecord(s: GameState, shirtId: string | null, rituals: string[], res: 'V' | 'E' | 'D') {
  if (!shirtId && rituals.every((r) => r === 'camisa')) return;
  const a = ensurePreAfter(s);
  const key = ritualKey(shirtId, rituals);
  const shirt = s.inventory.find((i) => i.id === shirtId);
  const parts = key.split('|')[1].split('+').map((x) => RITUAL_NAMES[x] ?? x);
  const L = (a.legends[key] ??= { key, name: `${shirt ? shirt.name : 'Sem camisa'} + ${parts.join(' + ')}`, shirtId, rituals: rituals.filter((r) => r !== 'camisa'), v: 0, e: 0, d: 0, streak: 0, best: 0, legend: false, broken: 0 });
  const wasLegend = L.legend;
  if (res === 'V') { L.v += 1; L.streak += 1; L.best = Math.max(L.best, L.streak); } else if (res === 'E') { L.e += 1; } else { L.d += 1; L.streak = 0; }
  L.last = res;
  const n = L.v + L.e + L.d;
  if (!L.legend && !L.retired && L.v >= 4 && L.v / n >= 0.7) {
    L.legend = true;
    notify(s, 'Seu ritual virou lenda 🍀', `“${L.name}”: ${L.v} vitórias em ${n} jogos. Dá azar mudar agora!`, 'sucesso');
    recordMemory(s, { key: `lenda-${key}`, category: 'estadio', title: 'O ritual que virou lenda', desc: `${L.name} acumulou ${L.v} vitórias. A galera já cobra: “vai com o ritual de sempre?”.`, place: clubById(my(s)).name, art: '🍀', hue: clubHue(s), details: [{ label: 'Retrospecto', value: `${L.v}V ${L.e}E ${L.d}D` }], silent: true });
    unlock(s, 'ritual-lenda');
  } else if (wasLegend && res === 'D') {
    L.broken += 1;
    s.needs.stress = clamp(s.needs.stress + 2);
    if (L.broken >= 2) { L.legend = false; L.retired = true; notify(s, 'Ritual aposentado 💀', `“${L.name}” perdeu a magia depois de duas derrotas. Hora de inventar outro.`, 'info'); }
    else notify(s, 'Quebrou o ritual ⚠️', `Perdeu com o ritual lendário. A galera culpa a sua superstição.`, 'alerta');
  }
}

/** Se a combinação de hoje é uma lenda, ela acalma os nervos. Chamado por matchDay.doRitual. */
export function legendBoost(s: GameState, shirtId: string | null, rituals: string[]): string | null {
  const L = s.preAfter?.legends?.[ritualKey(shirtId, rituals)];
  if (!L?.legend) return null;
  s.needs.stress = clamp(s.needs.stress - 3);
  s.needs.happiness = clamp(s.needs.happiness + 2);
  return `Ritual lendário “${L.name}”: confiança lá em cima`;
}
export const legendsList = (s: GameState) => Object.values(ensurePreAfter(s).legends).sort((a, b) => Number(b.legend) - Number(a.legend) || b.v - a.v);

// ---------- 19. Pedido de música da torcida no ônibus ----------

export function songContext(s: GameState): { key: string; label: string } | null {
  const b = s.location.transit ? s.bookings.find((x) => x.id === s.location.transit) : undefined;
  if (b && (b.option.mode === 'caravana' || (b.option.mode === 'onibus' && b.tripTag))) return { key: b.id, label: b.option.mode === 'caravana' ? 'Caravana a caminho do jogo' : `Ônibus para ${b.option.toCity ? 'o jogo' : 'a viagem'}` };
  const md = (s.matchDay?.plans ?? []).find((p) => p.stage === 'caminho' && p.route === 'onibus-urbano');
  if (md && s.activity?.kind === 'md-caminho') return { key: `urb:${md.fixtureId}`, label: 'Ônibus lotado a caminho do estádio' };
  return null;
}

/** `acc` (0 a 1) vem da cantoria jogável da caravana (caravanRoad.ts): o ritmo decide no lugar da sorte. */
export function requestSong(s: GameState, songId: string, acc?: number): Res {
  const a = ensurePreAfter(s);
  const ctx = songContext(s);
  const song = SONGS.find((x) => x.id === songId);
  if (!ctx || !song) return fail('Só dá para pedir música dentro do ônibus da torcida.');
  const used = a.songs.byTrip[ctx.key] ?? 0;
  if (used >= 3) return fail('O motorista já cansou de pedido nesta viagem (máx. 3).');
  if (s.now - a.songs.lastAt < 20 * MIN) return fail('Espere um pouco antes de pedir outra.');
  a.songs.byTrip[ctx.key] = used + 1;
  a.songs.lastAt = s.now;
  a.songs.asked += 1;
  const r = R(s);
  const chance = acc !== undefined ? (acc >= 0.5 ? 1 : 0) : clamp(song.hit + (s.fan.torcidaMember ? 0.15 : 0) + s.fan.reputation / 400 + (torcidaActive(s) ? 0.1 : 0) - (used >= 2 ? 0.1 : 0), 0.15, 0.95);
  if (r.chance(chance)) {
    a.songs.played += 1;
    s.needs.happiness = clamp(s.needs.happiness + 3);
    s.needs.stress = clamp(s.needs.stress - 2);
    const pres = torcidaActive(s) ? addPresence(s, 2) : 0;
    for (const p of crew(s).slice(0, 3)) { p.affinity = clamp(p.affinity + 1); }
    const line = `${song.emoji} ${song.name}: ${song.verse}${pres ? ` (+${pres} presença na torcida)` : ''}`;
    a.songs.log = [line, ...a.songs.log].slice(0, 8);
    if (a.songs.played >= 5) unlock(s, 'dj-do-onibus');
    return ok(line);
  }
  const fail1 = r.pick(['O motorista fingiu que não ouviu.', 'Outro grupo pediu outra e ganhou na gritaria.', 'O som do ônibus pifou no meio do refrão.', 'Cantaram, mas só você sabia a letra.']);
  a.songs.log = [`${song.emoji} ${song.name}: ${fail1}`, ...a.songs.log].slice(0, 8);
  return fail(`${fail1} Tente outra!`);
}

// ---------- 20. Carona solidária para o jogo ----------

export const carpoolOf = (s: GameState, fixtureId: string) => s.preAfter?.carpool?.[fixtureId];
const hasCarFriend = (id: string) => createRng(hashSeed('pa-car', id)).next() < 0.6;
export const friendHasCar = hasCarFriend;

export function offerRide(s: GameState, fixtureId: string, ids: string[], per: number): Res {
  const f = fixtureOf(s, fixtureId);
  if (!f || f.played || !isMine(s, f)) return fail('Jogo não encontrado.');
  if (!s.car) return fail('Você precisa de um carro próprio para oferecer carona.');
  if (s.now > f.kickoff - 4 * HOUR) return fail('Tarde demais: combine a carona com mais de 4 horas de antecedência.');
  const list = ids.slice(0, 4);
  if (!list.length) return fail('Escolha quem vai de carona.');
  const r = R(s);
  const ok1 = list.filter((id) => { const p = s.people.find((x) => x.id === id); return !!p && r.chance(clamp(0.5 + p.affinity / 150, 0.2, 0.95)); });
  if (!ok1.length) return fail('Ninguém topou a carona desta vez.');
  const a = ensurePreAfter(s);
  a.carpool[fixtureId] = { fixtureId, mode: 'dar', ids: ok1, per: clamp(Math.round(per), 0, 60) };
  for (const id of ok1) pushMsg(s, chatForPerson(s, id), id, `Valeu pela carona! Combinamos ${per > 0 ? `R$ ${per} no Pix pra ajudar na gasolina` : 'de graça mesmo'} 🚗`);
  const plan = s.matchDay?.plans.find((p) => p.fixtureId === fixtureId);
  if (plan && plan.stage === 'plano') plan.route = 'carro';
  return ok(`Carona combinada com ${ok1.map((x) => nameOf(s, x)).join(', ')}.`);
}

export function requestRide(s: GameState, fixtureId: string, personId: string): Res {
  const f = fixtureOf(s, fixtureId);
  const p = s.people.find((x) => x.id === personId);
  if (!f || f.played || !p) return fail('Jogo ou amigo não encontrado.');
  if (!hasCarFriend(personId)) return fail(`${shortName(p)} não tem carro.`);
  if (s.now > f.kickoff - 4 * HOUR) return fail('Tarde demais para combinar.');
  if (p.affinity < 30) return fail(`${shortName(p)} não é próximo o bastante para dar carona.`);
  const per = 15 + Math.round((createRng(hashSeed('pa-per', personId)).next() * 10));
  ensurePreAfter(s).carpool[fixtureId] = { fixtureId, mode: 'pegar', ids: [personId], per };
  pushMsg(s, chatForPerson(s, personId), personId, `Passo aí te pegar! Divide a gasolina (R$ ${per}) e fechou 🚗`);
  return ok(`${shortName(p)} vai te buscar. Você paga ${brl(per)}.`);
}

export function cancelRide(s: GameState, fixtureId: string): Res {
  const a = ensurePreAfter(s);
  if (!a.carpool[fixtureId] || a.carpool[fixtureId].done) return fail('Sem carona combinada.');
  delete a.carpool[fixtureId];
  return ok('Carona cancelada.');
}

/** Ajusta preço e tempo da ida quando há carona. Chamado por matchDay.depart. */
export function carpoolAdjust(s: GameState, f: Fixture, route: string, price: number): { price: number; extraMin: number; note: string } {
  const c = carpoolOf(s, f.id);
  if (!c || c.done) return { price, extraMin: 0, note: '' };
  const r = R(s);
  c.done = true;
  const a = ensurePreAfter(s);
  if (c.mode === 'dar' && route === 'carro') {
    const names = c.ids.map((id) => nameOf(s, id)).join(', ');
    let got = 0; let forgot = 0;
    for (const id of c.ids) {
      const p = s.people.find((x) => x.id === id);
      if (p) { p.affinity = clamp(p.affinity + 3); p.lastContact = s.now; }
      if (c.per > 0) { if (r.chance(0.92)) got += c.per; else forgot += 1; }
    }
    if (got) earn(s, got, 'transporte', 'Pix da carona para o jogo');
    a.rideTotal += c.ids.length;
    s.needs.happiness = clamp(s.needs.happiness + 2);
    if (a.rideTotal >= 5) unlock(s, 'motorista-da-galera');
    return { price, extraMin: 5 * c.ids.length, note: ` Carona com ${names}${got ? `: ${brl(got)} no Pix` : ''}${forgot ? ` (${forgot} esqueceu o Pix)` : ''}.` };
  }
  if (c.mode === 'pegar') {
    const who = c.ids[0];
    const late = r.chance(0.15);
    const p = s.people.find((x) => x.id === who);
    if (p) { p.affinity = clamp(p.affinity + 3); p.lastContact = s.now; }
    s.needs.stress = clamp(s.needs.stress + (late ? 1 : -1));
    return { price: c.per, extraMin: 8 + (late ? 12 : 0), note: ` Foi de carona com ${nameOf(s, who)} (${brl(c.per)} de gasolina)${late ? ', que atrasou 12 min' : ''}.` };
  }
  return { price, extraMin: 0, note: '' };
}

// ---------- Humor da semana ----------

export interface MoodInfo { score: number; tier: string; emoji: string; label: string; note: string; games: number }

export function weekMood(s: GameState): MoodInfo {
  const a = ensurePreAfter(s);
  let score = 0; let games = 0;
  for (const e of a.week) {
    const age = (s.now - e.t) / DAY;
    if (age > 7 || age < 0) continue;
    games += 1;
    const decay = 1 - age / 9;
    score += (e.res === 'V' ? 30 : e.res === 'E' ? -4 : -32) * e.w * decay;
  }
  const m = moralActive(s);
  if (m) score -= 12 * m.level * (1 - m.relief / 100);
  score = Math.round(clamp(score, -100, 100));
  const T = score >= 55 ? ['rei', '👑', 'Semana de rei', 'Tudo parece melhor: trabalho rende e a zoeira é sua.']
    : score >= 20 ? ['bom', '😄', 'Semana boa', 'Humor em alta: chefe e colegas sentem.']
    : score > -20 ? ['normal', '🙂', 'Semana normal', 'Sem efeito: o jogo não mexeu no seu humor.']
    : score > -55 ? ['ruim', '😕', 'Semana pesada', 'Cabeça no jogo: rendimento e paciência caem.']
    : ['luto', '🌧️', 'Semana de luto', 'Nada tem graça. Cuide-se antes que bata no trabalho.'];
  return { score, tier: T[0], emoji: T[1], label: T[2], note: T[3], games };
}

function moodDaily(s: GameState) {
  const a = ensurePreAfter(s);
  a.week = a.week.filter((e) => s.now - e.t < 9 * DAY);
  const mood = weekMood(s);
  if (Math.abs(mood.score) < 15) { a.tier = mood.tier; return; }
  const n = s.needs;
  n.happiness = clamp(n.happiness + clamp(mood.score / 40, -2.5, 2.5));
  if (s.job) s.job.performance = clamp(s.job.performance + clamp(mood.score / 60, -1.6, 1.6));
  const sign = mood.score > 0 ? 1 : -1;
  const detox = !!s.preAfter?.moral && s.preAfter.moral.done.some((d) => d.startsWith('detox')) && (s.preAfter.moral.until > s.now);
  for (const p of s.people) {
    if (p.role === 'colega') p.affinity = clamp(p.affinity + sign * 0.6);
    else if (p.role === 'rival' || (p.clubId !== my(s) && p.role === 'amigo')) { if (!detox && sign < 0) p.affinity = clamp(p.affinity - 0.3); else if (sign > 0) p.affinity = clamp(p.affinity - 0.2); }
    else if (p.clubId === my(s) && p.role === 'amigo') p.affinity = clamp(p.affinity + sign * 0.3);
  }
  if (a.tier && a.tier !== mood.tier) notify(s, `${mood.emoji} ${mood.label}`, mood.note, mood.score > 0 ? 'sucesso' : 'info');
  a.tier = mood.tier;
}

// ---------- Ganchos da simulação ----------

/** A cada passo da simulação. */
export function preAfterStep(s: GameState, t0: number, t1: number) {
  const a = s.preAfter;
  if (!a) {
    // sem estado ainda: só cria quando há o que acompanhar (palpite ou churrasco)
    return;
  }
  for (const b of a.bbq) {
    if (b.status !== 'marcado') continue;
    if (b.at > t1) continue;
    const st = statusAt(s, t1);
    const home = s.location.cityId === s.character.homeCityId && !s.location.transit;
    const free = !s.activity || s.activity.until <= t1;
    if (b.at > t0 && home && free && st.status !== 'trabalho') runBbq(s, b, b.at);
    else if (t1 > b.at + 45 * MIN) {
      if (home && free && st.status !== 'trabalho') runBbq(s, b, t1);
      else {
        b.status = 'cancelado'; b.note = 'Você não estava em casa.';
        for (const g of b.guests) { const p = s.people.find((x) => x.id === g); if (p) p.affinity = clamp(p.affinity - 3); }
        notify(s, 'Churrasco furado 🥩', 'Você não estava em casa na hora e a galera ficou esperando.', 'alerta');
      }
    }
  }
  if (!Object.keys(a.preds).length) return;
  scanWindow(s.league.fixtures, t0 - DAY, t1, (f) => {
    if (!isMine(s, f)) return;
    const p = a.preds[f.id];
    if (p && !p.done && f.kickoff <= t1) resolvePrediction(s, f);
  });
}

/** Uma vez por dia (junto do boteco). */
export function preAfterDaily(s: GameState) {
  const a = s.preAfter;
  if (!a) return;
  ensurePreAfter(s);
  a.clips = a.clips.filter((c) => c.expires > s.now || c.posted);
  const m = a.moral;
  if (m && m.until > s.now && m.relief < 100 && m.lastDay !== startOfDay(s.now)) {
    m.lastDay = startOfDay(s.now);
    const k = m.level * (1 - m.relief / 100);
    s.needs.happiness = clamp(s.needs.happiness - 1.5 * k);
    s.needs.stress = clamp(s.needs.stress + 1.2 * k);
    if (s.job) s.job.performance = clamp(s.job.performance - 0.5 * k);
  } else if (m && m.until <= s.now && m.relief < 100 && m.level) {
    a.moral = null;
  }
  mesaDaily(s);
  moodDaily(s);
}

/** No apito final de um jogo do seu time (depois do resultado aplicado). */
export function preAfterOnFullTime(s: GameState, f: Fixture, res: 'V' | 'E' | 'D', how: string) {
  const a = ensurePreAfter(s);
  const w = (isClassic(f) ? 1.4 : 1) * (isFinal(f) ? 1.6 : 1);
  a.week.unshift({ t: s.now, res, w, label: `${clubById(f.home).short} x ${clubById(f.away).short}` });
  a.week = a.week.slice(0, 12);
  if (how === 'bar') barOnResult(s, f, res);
  const plan = s.matchDay?.plans.find((p) => p.fixtureId === f.id);
  makeClips(s, f, how, plan?.drinks ?? 0);
  openTopic(s, f, res);
  if (res === 'D') {
    const my1 = sideOf(s, f) === 'home' ? f.hg : f.ag;
    const op = sideOf(s, f) === 'home' ? f.ag : f.hg;
    const margin = op - my1;
    const gap = (s.league.strength[my(s)] ?? 60) - (s.league.strength[oppOf(s, f).id] ?? 60);
    const pts = (margin >= 3 ? 1 : 0) + (isClassic(f) ? 1 : 0) + (isFinal(f) ? 2 : 0) + (gap >= 12 ? 1 : 0);
    if (pts > 0) {
      const cause = isFinal(f) ? 'A final escapou' : margin >= 3 ? `Goleada sofrida (${f.hg} x ${f.ag})` : isClassic(f) ? 'Derrota no clássico' : 'O favorito perdeu';
      startMoral(s, f, Math.min(3, pts) as 1 | 2 | 3, cause);
    }
  }
  if (a.moral && a.moral.until > s.now && res === 'V' && a.moral.relief < 100) { a.moral.relief = clamp(a.moral.relief + 40, 0, 100); if (a.moral.relief >= 100) notify(s, 'A vitória curou! 🙌', 'A ressaca moral acabou com esse resultado.', 'sucesso'); }
}
