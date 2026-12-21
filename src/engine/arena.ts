// Vida no estádio: cadeira cativa (com placa e herança), câmera no gol, ambulante,
// intervalo (banheiro/chope), atraso e torcida de fora, autorização de bandeira,
// tour/museu, papo com o segurança, clima na arquibancada e volta à noite.
// Só vivência: o resultado da partida nunca muda. Estado em s.arena (ensureArena).
import { cityById } from '../data/cities';
import { clubById } from '../data/clubs';
import { forecastDay } from './climate';
import { gearWorn } from './climateLife';
import { charge } from './finance';
import { FIRST_HALF_END, SECOND_HALF_START } from './live';
import { recordMemory, clubHue } from './memories';
import { addMoment, ensurePhone } from './phone';
import { startActivity } from './sim';
import { clubTitles } from './titles';
import { DAY, HOUR, fmtDate, hourOf } from './time';
import type { Fixture, GameState, SeatSector } from './types';
import { R, brl, clamp, notify } from './util';
import { venueOf } from './world';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const no = (msg: string): Res => ({ ok: false, msg });

export interface Seat { sector: SeatSector; label: string; since: number; paidUntil: number; plaque: string; games: number; owners: string[]; heirId?: string; neighbor: string }
export interface Guard { name: string; rapport: number; talks: number; last: number; tunnel?: boolean }
export interface Plaque { id: string; t: number; text: string; emoji: string }
export interface ArenaState {
  seat?: Seat;
  plaques: Plaque[];
  photos: Record<string, number>;
  vend: Record<string, { n: number; spent: number }>;
  half: Record<string, { choice: 'banheiro' | 'chope' | 'ficar'; wait: number; missed: number }>;
  late: Record<string, { min: number; heard: number; conceded: number }>;
  permits: Record<string, 'aprovada' | 'negada'>;
  guards: Record<string, Guard>;
  tours: Record<string, number>;
  night: Record<string, string>;
}

export function ensureArena(s: GameState): ArenaState {
  if (!s.arena) s.arena = { plaques: [], photos: {}, vend: {}, half: {}, late: {}, permits: {}, guards: {}, tours: {}, night: {} };
  return s.arena;
}

// ---------- Cadeira cativa ----------
export const SEAT_PRICE: Partial<Record<SeatSector, number>> = { arquibancada: 1200, cadeira: 3200, 'cadeira-especial': 5800, camarote: 14000 };
export const SEAT_NAME: Partial<Record<SeatSector, string>> = { arquibancada: 'Arquibancada', cadeira: 'Cadeira', 'cadeira-especial': 'Cadeira especial', camarote: 'Camarote' };
const NEIGHBORS = ['Seu Ademir', 'Dona Neide', 'Tio Carlão', 'Seu Zé da Bandeira', 'Dona Lourdes', 'Seu Osvaldo'];
const MILESTONES = [10, 25, 50, 100];

export const seatActive = (s: GameState) => !!s.arena?.seat && s.arena.seat.paidUntil > s.now;
const ownHome = (s: GameState, f: Fixture) => f.home === s.character.clubId && !venueOf(f).neutral;

export function buySeat(s: GameState, sector: SeatSector, plaque: string): Res {
  const a = ensureArena(s);
  const price = SEAT_PRICE[sector];
  if (!price) return no('Esse setor não tem cadeira cativa.');
  if (a.seat) return no('Você já tem uma cadeira cativa.');
  const text = plaque.trim().slice(0, 40) || `Cadeira de ${s.character.firstName}`;
  const res = charge(s, price, 'futebol', `Cadeira cativa — ${SEAT_NAME[sector]}`);
  if (!res.ok) return no(res.error ?? 'Saldo insuficiente.');
  const r = R(s);
  a.seat = { sector, label: `${SEAT_NAME[sector]} ${r.int(1, 9)}${String.fromCharCode(65 + r.int(0, 7))}-${r.int(1, 40)}`, since: s.now, paidUntil: s.now + 365 * DAY, plaque: text, games: 0, owners: [s.character.firstName], neighbor: r.pick(NEIGHBORS) };
  addPlaque(s, `Cadeira cativa de ${s.character.firstName}: “${text}”`, '🪑');
  recordMemory(s, { key: 'cadeira-cativa', category: 'clube', title: 'Cadeira cativa', desc: `Meu lugar no estádio, com placa: “${text}”.`, place: clubById(s.character.clubId).stadium, art: '🪑', hue: clubHue(s), details: [{ label: 'Lugar', value: a.seat.label }, { label: 'Vizinho', value: a.seat.neighbor }] });
  return ok(`🪑 Cadeira ${a.seat.label} sua por 1 ano (${brl(price)}). Vizinho: ${a.seat.neighbor}.`);
}

export function renewSeat(s: GameState): Res {
  const seat = ensureArena(s).seat;
  if (!seat) return no('Você não tem cadeira cativa.');
  const price = Math.round((SEAT_PRICE[seat.sector] ?? 0) * 0.9);
  const res = charge(s, price, 'futebol', 'Renovação da cadeira cativa');
  if (!res.ok) return no(res.error ?? 'Saldo insuficiente.');
  seat.paidUntil = Math.max(seat.paidUntil, s.now) + 365 * DAY;
  return ok(`Cadeira renovada por mais 1 ano (${brl(price)}, 10% de fidelidade).`);
}

export function setPlaque(s: GameState, text: string): Res {
  const seat = ensureArena(s).seat;
  if (!seat) return no('Sem cadeira cativa.');
  seat.plaque = text.trim().slice(0, 40) || seat.plaque;
  return ok('Placa atualizada.');
}

export function setHeir(s: GameState, personId: string | undefined): Res {
  const seat = ensureArena(s).seat;
  if (!seat) return no('Sem cadeira cativa.');
  const p = personId ? s.people.find((x) => x.id === personId) : undefined;
  seat.heirId = p?.id;
  return ok(p ? `${p.name} vai herdar sua cadeira.` : 'Herdeiro removido.');
}

/** Passa a cadeira ao herdeiro: a placa ganha um novo nome e a família continua no lugar. */
export function passSeat(s: GameState): Res {
  const a = ensureArena(s);
  const seat = a.seat;
  const heir = seat?.heirId ? s.people.find((x) => x.id === seat.heirId) : undefined;
  if (!seat || !heir) return no('Escolha um herdeiro primeiro.');
  if (seat.owners.includes(heir.name)) return no(`${heir.name} já é dono da cadeira.`);
  seat.owners.push(heir.name);
  heir.affinity = clamp(heir.affinity + 18);
  s.needs.happiness = clamp(s.needs.happiness + 6);
  addPlaque(s, `Cadeira ${seat.label}: ${seat.owners.join(' → ')}. Herança de família.`, '👨‍👧');
  recordMemory(s, { key: `heranca:${heir.id}`, category: 'clube', title: 'Cadeira herdada', desc: `${heir.name} agora também é dono da cadeira ${seat.label}.`, place: clubById(s.character.clubId).stadium, art: '🪑', hue: clubHue(s), details: [{ label: 'Herdeiro', value: heir.name }, { label: 'Gerações', value: String(seat.owners.length) }] });
  return ok(`🪑 ${heir.name} entrou na placa da cadeira. Vocês vão ao estádio juntos quando der.`);
}

export function seatTicketDiscount(s: GameState, f: Fixture, unit: number): number {
  return seatActive(s) && ownHome(s, f) ? Math.round(unit * 0.35) : 0;
}

export function addPlaque(s: GameState, text: string, emoji: string) {
  const a = ensureArena(s);
  if (a.plaques.some((p) => p.text === text)) return;
  a.plaques.unshift({ id: `pl${a.plaques.length}-${s.now}`, t: s.now, text, emoji });
  if (a.plaques.length > 40) a.plaques.length = 40;
}

// ---------- Segurança e autorizações ----------
const GUARD_NAMES = ['Seu Joaquim', 'Cabo Dantas', 'Dona Marlene', 'Seu Valtinho', 'Sargento Lopes', 'Seu Nelson'];
export function guardOf(s: GameState, clubId = s.character.clubId): Guard {
  const a = ensureArena(s);
  if (!a.guards[clubId]) {
    let h = 0;
    for (const ch of clubId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    a.guards[clubId] = { name: GUARD_NAMES[h % GUARD_NAMES.length], rapport: 0, talks: 0, last: 0 };
  }
  return a.guards[clubId];
}

export function talkToGuard(s: GameState, f: Fixture, mode: 'resenha' | 'gorjeta'): Res {
  const v = venueOf(f);
  if (s.location.cityId !== v.cityId) return no('Você precisa estar na cidade do estádio.');
  const g = guardOf(s, f.home);
  if (s.now - g.last < 6 * HOUR) return no(`${g.name} está ocupado agora. Volte mais tarde.`);
  if (mode === 'gorjeta') {
    const res = charge(s, 20, 'futebol', `Gorjeta para ${g.name}`);
    if (!res.ok) return no(res.error ?? 'Saldo insuficiente.');
  }
  const gain = (mode === 'gorjeta' ? 8 : 5) + R(s).int(0, 3);
  g.rapport = clamp(g.rapport + gain);
  g.talks++;
  g.last = s.now;
  s.needs.happiness = clamp(s.needs.happiness + 1);
  const lines = [`${g.name} contou que a torcida de 1998 fazia o chão tremer.`, `${g.name} te passou a dica: o portão 3 enche menos.`, `${g.name} jura que viu o ídolo chorar no túnel.`, `${g.name} reclamou do preço do chope, mas riu com você.`];
  let extra = '';
  if (g.rapport >= 60 && !g.tunnel) {
    g.tunnel = true;
    extra = ' Ele te levou ver a boca do túnel!';
    recordMemory(s, { key: `tunel:${f.home}`, category: 'estadio', title: 'Na boca do túnel', desc: `${g.name} abriu o portão do túnel só para você.`, place: v.stadium, art: '🚪', hue: clubHue(s), details: [{ label: 'Amigo', value: g.name }] });
  }
  return ok(`🧑‍✈️ ${R(s).pick(lines)} Amizade ${g.rapport}/100.${extra}`);
}

const PERMIT_LABEL = { bandeirao: 'bandeirão', papel: 'papel picado', custom: 'bandeirão grande' } as const;
export type PermitKind = keyof typeof PERMIT_LABEL;
export const needsPermit = (kind: PermitKind) => kind === 'bandeirao' || kind === 'papel' || kind === 'custom';
export const permitOf = (s: GameState, fixtureId: string, kind: PermitKind) => s.arena?.permits[`${fixtureId}:${kind}`];
export const permitOk = (s: GameState, fixtureId: string, kind: PermitKind) => !needsPermit(kind) || permitOf(s, fixtureId, kind) === 'aprovada';

export function requestPermit(s: GameState, fixtureId: string, kind: PermitKind): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f) return no('Jogo não encontrado.');
  const a = ensureArena(s);
  const key = `${fixtureId}:${kind}`;
  if (a.permits[key]) return no(a.permits[key] === 'aprovada' ? 'Já autorizado.' : 'A organização já negou esse pedido.');
  const g = guardOf(s, f.home);
  let p = 0.45 + g.rapport / 200 + s.fan.reputation / 400 + (s.torcida?.ala ? 0.12 : 0) + (seatActive(s) ? 0.1 : 0) + (kind === 'papel' ? -0.1 : 0);
  p = Math.min(0.95, p);
  const approved = R(s).chance(p);
  a.permits[key] = approved ? 'aprovada' : 'negada';
  return approved ? ok(`✅ Autorizado: ${PERMIT_LABEL[kind]} liberado pela organização do estádio.`) : no(`⛔ Negado: ${PERMIT_LABEL[kind]} não passa pela vistoria. Escolha outro item ou cultive o segurança.`);
}

// ---------- Tour e museu ----------
export const TOUR_PRICE = 45;
export const TOUR_MIN = 120;
export function canTour(s: GameState, clubId: string): string | null {
  const c = clubById(clubId);
  if (s.location.cityId !== c.cityId) return `Só em ${cityById(c.cityId).name}.`;
  if (s.location.transit) return 'Você está em trânsito.';
  if (s.activity && s.activity.until > s.now) return 'Termine o que está fazendo.';
  if (s.league.fixtures.some((f) => !f.played && (f.home === clubId) && f.kickoff > s.now - HOUR && f.kickoff < s.now + 5 * HOUR)) return 'Dia de jogo: o estádio está fechado para tour.';
  return null;
}

export function tourStadium(s: GameState, clubId: string): Res {
  const err = canTour(s, clubId);
  if (err) return no(err);
  const a = ensureArena(s);
  const mine = clubId === s.character.clubId;
  const price = s.socio && mine ? Math.round(TOUR_PRICE / 2) : TOUR_PRICE;
  const res = charge(s, price, 'lazer', `Tour — ${clubById(clubId).stadium}`);
  if (!res.ok) return no(res.error ?? 'Saldo insuficiente.');
  startActivity(s, 'tour-estadio', `Tour no ${clubById(clubId).stadium}`, TOUR_MIN, true);
  a.tours[clubId] = (a.tours[clubId] ?? 0) + 1;
  s.needs.happiness = clamp(s.needs.happiness + (mine ? 7 : 4));
  s.fan.passion = clamp(s.fan.passion + (mine ? 0.4 : 0.2));
  guardOf(s, clubId).rapport = clamp(guardOf(s, clubId).rapport + 4);
  const c = clubById(clubId);
  if (a.tours[clubId] === 1) {
    recordMemory(s, { key: `tour:${clubId}`, category: 'estadio', title: `Tour: ${c.stadium}`, desc: 'Vestiário, túnel, gramado e museu do clube por dentro.', place: c.stadium, art: '🏟️', hue: clubHue(s, clubId), details: [{ label: 'Clube', value: c.name }] });
    addPlaque(s, `Visitou o ${c.stadium} (tour)`, '🧭');
  }
  return ok(`🏟️ Tour no ${c.stadium} (${brl(price)}, 2h): vestiário, túnel, gramado e museu.`);
}

export function museumPieces(s: GameState, clubId: string): { label: string; n: number }[] {
  const out: { label: string; n: number }[] = [];
  try {
    for (const g of clubTitles(s, clubId)) out.push({ label: g.label, n: g.total });
  } catch { /* clube sem títulos */ }
  return out.filter((x) => x.n > 0);
}

// ---------- Clima na arquibancada ----------
export function arenaWeather(s: GameState, f: Fixture): { bonus: number; label: string; icon: string } {
  const v = venueOf(f);
  const fc = forecastDay(v.cityId, s.now, f.kickoff);
  const worn = gearWorn(s);
  const covered = s.tickets.some((t) => t.fixtureId === f.id && (t.sector === 'camarote' || t.sector === 'cadeira-especial'));
  let bonus = 0;
  let label = `${fc.min}°–${fc.max}°`;
  if (fc.rainPct >= 60 && !covered) { bonus = worn.capa ? -1 : -4; label = worn.capa ? 'Chuva, mas você está de capa' : 'Chuva: arquibancada molhada'; }
  else if (fc.max >= 33 && !covered) { bonus = -2; label = 'Calorão: sombra é artigo de luxo'; }
  else if (fc.min <= 10) { bonus = worn.casaco ? 0 : -2; label = worn.casaco ? 'Frio, mas agasalhado' : 'Frio de congelar'; }
  else bonus = 1;
  return { bonus, label, icon: fc.icon };
}

/** Bônus de clima da arquibancada (cadeira cativa + tempo). */
export function arenaBonus(s: GameState, f: Fixture): number {
  return (seatActive(s) && ownHome(s, f) ? 3 : 0) + arenaWeather(s, f).bonus;
}

// ---------- Câmera no gol ----------
export function filmMoment(s: GameState, fixtureId: string, elapsed: number): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f?.live) return no('Jogo não encontrado.');
  if (s.matchLog.find((e) => e.fixtureId === f.id)?.how !== 'estadio') return no('Só dá para filmar de dentro do estádio.');
  const a = ensureArena(s);
  const n = a.photos[f.id] ?? 0;
  if (n >= 5) return no('A memória do celular encheu por hoje.');
  a.photos[f.id] = n + 1;
  ensurePhone(s);
  const v = venueOf(f);
  const mySide = f.home === s.character.clubId ? 'home' : 'away';
  const goal = [...f.live.feed].reverse().find((i) => (i.kind === 'gol' || i.kind === 'penalti') && i.at <= elapsed && elapsed - i.at <= 2.5);
  if (goal) {
    const mine = goal.side === mySide;
    const chance = 0.7 + (seatActive(s) ? 0.1 : 0);
    if (R(s).chance(chance)) {
      addMoment(s, 'estadio', mine ? `GOL! ${goal.player ?? ''} ${goal.minute}'` : `Gol rival ${goal.minute}'`, v.stadium, mine ? '🎥' : '😤', clubHue(s), 3);
      if (mine) recordMemory(s, { key: `gol-filmado:${f.id}:${goal.at}`, category: 'estadio', title: `Filmei o gol${goal.player ? ` de ${goal.player}` : ''}`, desc: `Gol aos ${goal.minute}' gravado da arquibancada.`, place: v.stadium, art: '🎥', hue: clubHue(s), details: [{ label: 'Jogo', value: `${clubById(f.home).short} x ${clubById(f.away).short}` }], silent: true });
      s.needs.happiness = clamp(s.needs.happiness + (mine ? 3 : 0));
      return ok(`🎥 Pegou o gol${goal.player ? ` de ${goal.player}` : ''}! Foi para a galeria.`);
    }
    addMoment(s, 'estadio', 'Vídeo tremido do gol', v.stadium, '📷', clubHue(s), 1);
    return ok('📷 Pulou tanto na comemoração que o vídeo ficou só tremendo.');
  }
  addMoment(s, 'estadio', 'A torcida cantando', v.stadium, '📸', clubHue(s), 2);
  return ok('📸 Foto da torcida: a arquibancada vibrando.');
}

// ---------- Ambulante ----------
export const VENDOR_ITEMS: { id: string; name: string; emoji: string; price: number; satiety: number; mood: number; kind: 'comida' | 'bebida' | 'gelado' }[] = [
  { id: 'agua', name: 'Água gelada', emoji: '💧', price: 6, satiety: 0, mood: 1, kind: 'bebida' },
  { id: 'refri', name: 'Refrigerante', emoji: '🥤', price: 9, satiety: 2, mood: 1, kind: 'bebida' },
  { id: 'chope', name: 'Chope', emoji: '🍺', price: 16, satiety: 1, mood: 2, kind: 'bebida' },
  { id: 'amendoim', name: 'Amendoim', emoji: '🥜', price: 7, satiety: 6, mood: 1, kind: 'comida' },
  { id: 'pastel', name: 'Pastel', emoji: '🥟', price: 14, satiety: 18, mood: 2, kind: 'comida' },
  { id: 'cachorro', name: 'Cachorro-quente', emoji: '🌭', price: 15, satiety: 22, mood: 2, kind: 'comida' },
  { id: 'sorvete', name: 'Picolé', emoji: '🍦', price: 8, satiety: 3, mood: 2, kind: 'gelado' },
];
const MAX_VEND = 8;

export function orderVendor(s: GameState, fixtureId: string, itemId: string): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const it = VENDOR_ITEMS.find((x) => x.id === itemId);
  if (!f || !it) return no('Item não encontrado.');
  if (s.matchLog.find((e) => e.fixtureId === f.id)?.how !== 'estadio') return no('Só dá para pedir ao ambulante dentro do estádio.');
  const a = ensureArena(s);
  const st = a.vend[f.id] ?? { n: 0, spent: 0 };
  if (st.n >= MAX_VEND) return no('O ambulante já foi embora com a caixa vazia.');
  const w = arenaWeather(s, f);
  const hot = w.label.startsWith('Calor');
  const price = it.price + (seatActive(s) && ownHome(s, f) ? 0 : 1);
  const res = charge(s, price, 'alimentacao', `${it.name} (ambulante) — ${venueOf(f).stadium}`);
  if (!res.ok) return no(res.error ?? 'Saldo insuficiente.');
  a.vend[f.id] = { n: st.n + 1, spent: st.spent + price };
  s.needs.satiety = clamp(s.needs.satiety + it.satiety);
  s.needs.happiness = clamp(s.needs.happiness + it.mood + (hot && it.kind !== 'comida' ? 2 : 0));
  if (it.id === 'chope' && s.matchDay) {
    const plan = s.matchDay.plans.find((p) => p.fixtureId === f.id);
    if (plan) plan.drinks += 1;
  }
  const lines = ['Passou de mão em mão pela fileira até chegar em você.', 'O troco veio pelo caminho inverso, contado por cinco pessoas.', 'O ambulante gritou o preço e já sumiu na escada.', `${seatActive(s) ? ensureArena(s).seat?.neighbor : 'O vizinho'} passou o ${it.name.toLowerCase()} sem derrubar nada.`];
  return ok(`${it.emoji} ${it.name} por ${brl(price)}. ${R(s).pick(lines)}`);
}

// ---------- Intervalo ----------
export const isInterval = (elapsed: number) => elapsed >= FIRST_HALF_END && elapsed < SECOND_HALF_START;

export function useInterval(s: GameState, fixtureId: string, choice: 'banheiro' | 'chope' | 'ficar', elapsed: number): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f?.live) return no('Jogo não encontrado.');
  if (s.matchLog.find((e) => e.fixtureId === f.id)?.how !== 'estadio') return no('Só no estádio.');
  if (!isInterval(elapsed)) return no('Só no intervalo.');
  const a = ensureArena(s);
  if (a.half[f.id]) return no('Você já decidiu o que fazer no intervalo.');
  const r = R(s);
  const gap = SECOND_HALF_START - elapsed;
  let wait = 0;
  if (choice === 'banheiro') wait = r.int(3, 14);
  if (choice === 'chope') {
    wait = r.int(6, 22);
    const res = charge(s, 16, 'alimentacao', 'Chope no intervalo');
    if (!res.ok) return no(res.error ?? 'Saldo insuficiente.');
  }
  if (choice === 'banheiro' && s.needs.satiety > 80) wait += 3;
  const missed = Math.max(0, wait - gap);
  const goals = f.live.feed.filter((i) => (i.kind === 'gol' || i.kind === 'penalti') && i.at >= SECOND_HALF_START && i.at < SECOND_HALF_START + missed);
  a.half[f.id] = { choice, wait, missed };
  if (choice === 'chope') { s.needs.satiety = clamp(s.needs.satiety + 3); s.needs.happiness = clamp(s.needs.happiness + 2); const pl = s.matchDay?.plans.find((p) => p.fixtureId === f.id); if (pl) pl.drinks += 1; }
  if (choice === 'banheiro') s.needs.stress = clamp(s.needs.stress - 3);
  if (choice === 'ficar') { s.needs.happiness = clamp(s.needs.happiness + 1); return ok('Ficou no lugar: sem fila, sem perder nada.'); }
  if (goals.length) {
    s.needs.happiness = clamp(s.needs.happiness - 4 * goals.length);
    recordMemory(s, { key: `perdi-gol:${f.id}`, category: 'estadio', title: 'Perdi o gol na fila', desc: `Fila de ${wait} min no ${choice === 'chope' ? 'chope' : 'banheiro'}: o gol saiu enquanto eu esperava.`, place: venueOf(f).stadium, art: '🚻', hue: clubHue(s), details: [{ label: 'Fila', value: `${wait} min` }], silent: true });
    return ok(`😭 Fila de ${wait} min: você perdeu ${goals.length === 1 ? 'um gol' : goals.length + ' gols'} do 2º tempo e só ouviu o grito!`);
  }
  if (missed > 0) return ok(`⏳ Fila de ${wait} min: voltou ${missed} min depois do apito, mas não perdeu lance importante.`);
  return ok(`${choice === 'chope' ? '🍺' : '🚻'} Fila de ${wait} min e voltou a tempo da bola rolar.`);
}

// ---------- Atraso: torcida de fora ----------
/** Chamado quando você entra atrasado no estádio. */
export function arenaOnLate(s: GameState, f: Fixture, lateMin: number) {
  if (!f.live || lateMin <= 0) return;
  const a = ensureArena(s);
  const mySide = f.home === s.character.clubId ? 'home' : 'away';
  const goals = f.live.feed.filter((i) => (i.kind === 'gol' || i.kind === 'penalti') && i.at <= lateMin);
  const heard = goals.filter((g) => g.side === mySide).length;
  const conceded = goals.length - heard;
  a.late[f.id] = { min: lateMin, heard, conceded };
  if (goals.length) {
    s.needs.happiness = clamp(s.needs.happiness + heard * 2 - conceded * 3);
    notify(s, 'Ouviu a torcida de fora 📣', `Você estava na rua quando o estádio explodiu: ${heard ? `${heard} gol${heard > 1 ? 's' : ''} do seu time` : ''}${heard && conceded ? ' e ' : ''}${conceded ? `${conceded} do rival` : ''} antes de você entrar.`, 'info');
  } else {
    notify(s, 'Ouviu o hino da porta 📣', `Chegou ${lateMin} min depois do apito: ouviu a torcida cantar de fora e correu para o lugar.`, 'info');
  }
}

// ---------- Jogo à noite ----------
export const isNight = (f: Fixture) => hourOf(f.kickoff) >= 20 || hourOf(f.kickoff) < 3;

/** Risco na volta de jogo noturno (chamado pelo dia de jogo ao iniciar a volta). Devolve nota. */
export function nightReturnRisk(s: GameState, f: Fixture, route: string, withPeople: number): string | null {
  if (!isNight(f)) return null;
  const a = ensureArena(s);
  if (a.night[f.id]) return null;
  const risk = (route === 'a-pe' ? 0.12 : route === 'onibus-urbano' ? 0.07 : route === 'metro' ? 0.04 : 0.015) * (withPeople > 0 ? 0.5 : 1) * (s.torcida?.ala ? 0.7 : 1);
  if (!R(s).chance(risk)) { a.night[f.id] = 'ok'; return null; }
  const lost = Math.min(Math.round(R(s).int(40, 160)), Math.max(0, Math.round(s.finance.balance)));
  s.finance.balance -= lost;
  s.needs.stress = clamp(s.needs.stress + 12);
  s.needs.happiness = clamp(s.needs.happiness - 6);
  a.night[f.id] = 'assalto';
  notify(s, 'Susto na volta 🌙', `Na madrugada, depois do jogo, um sujeito levou ${brl(lost)} e o boné. Ninguém se machucou. Da próxima, volte em grupo ou de app.`, 'perigo');
  return `Susto na volta: perdeu ${brl(lost)}`;
}

// ---------- Rotina ----------
export function arenaOnFullTime(s: GameState, f: Fixture) {
  const a = s.arena;
  if (!a?.seat || !ownHome(s, f)) return;
  const seat = a.seat;
  if (seat.paidUntil <= s.now) return;
  seat.games++;
  s.needs.happiness = clamp(s.needs.happiness + 2);
  const heir = seat.heirId ? s.people.find((x) => x.id === seat.heirId) : undefined;
  if (heir) heir.affinity = clamp(heir.affinity + 1);
  if (MILESTONES.includes(seat.games)) {
    addPlaque(s, `${seat.games} jogos na cadeira ${seat.label}`, '🏅');
    notify(s, `Placa nova: ${seat.games} jogos 🪑`, `A cadeira ${seat.label} ganhou uma placa de ${seat.games} jogos.`, 'sucesso');
  }
}

export function arenaDaily(s: GameState) {
  const seat = s.arena?.seat;
  if (!seat) return;
  const left = Math.ceil((seat.paidUntil - s.now) / DAY);
  if (left === 30 || left === 7) notify(s, 'Cadeira cativa vencendo 🪑', `Sua cadeira ${seat.label} vence em ${left} dias (${fmtDate(seat.paidUntil)}). Renove em Time › Ingressos › Estádio.`, 'alerta');
  if (left === 0 && R(s).chance(0.5)) addPlaque(s, `Cadeira ${seat.label} vencida: renove para manter o lugar`, '⚠️');
}

