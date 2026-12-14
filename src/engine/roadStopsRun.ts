// Paradas de estrada em andamento: o ônibus para em postos (você escolhe o que
// fazer: banheiro, lanche, refeição ou ficar no ônibus) e o carro para onde você
// planejou. Gasto, fome, energia e relógio ficam ligados à alimentação do jogo.

import { pushEvent } from './events';
import { carAtStop } from './carUse';
import { caravanStop } from './caravan';
import { cityFoodFactor, payFood, recordMeal, slotNow } from './food';
import { carStopKind, longestStretchMin, stopTime, TIRING_STRETCH_MIN } from './roadStops';
import { MIN, fmtTime } from './time';
import type { GameState, RoadStop, TravelBooking } from './types';
import { brl, clamp, notify } from './util';

/** Cardápio do posto de estrada (por pessoa, antes do custo de vida da cidade). */
export const BUS_STOP_MENU = {
  wc: { label: 'Só banheiro', emoji: '🚻', cost: 3, satiety: 0, energy: 0, stress: -1, happiness: 0, hint: 'Rápido e barato' },
  lanche: { label: 'Lanche e café', emoji: '🥪', cost: 16, satiety: 22, energy: 3, stress: -1, happiness: 1, hint: 'Salgado e café' },
  refeicao: { label: 'Prato feito', emoji: '🍛', cost: 38, satiety: 55, energy: 5, stress: -2, happiness: 2, hint: 'Refeição completa' },
  ficar: { label: 'Ficar no ônibus', emoji: '😴', cost: 0, satiety: 0, energy: 3, stress: 0, happiness: 0, hint: 'Descansar, sem gastar' },
} as const;
export type BusStopChoice = keyof typeof BUS_STOP_MENU;

const cityOfStop = (o: TravelBooking['option'], st: RoadStop) => (st.cityId ?? (st.km / Math.max(1, o.distanceKm) < 0.5 ? o.fromCity : o.toCity));

export const busStopPrice = (b: TravelBooking, st: RoadStop, choice: BusStopChoice) =>
  Math.round(BUS_STOP_MENU[choice].cost * cityFoodFactor(cityOfStop(b.option, st)) * b.passengers);

/** Chamado a cada passo do relógio: cumpre as paradas que chegaram. */
export function roadStopsTick(s: GameState, b: TravelBooking, t1: number) {
  const list = b.option.roadStops;
  if (!list?.length || b.status !== 'em-andamento') return;
  while ((b.stopsDone ?? 0) < list.length && stopTime(b, list[b.stopsDone ?? 0]) <= t1) {
    const st = list[b.stopsDone ?? 0];
    b.stopsDone = (b.stopsDone ?? 0) + 1;
    if (b.option.mode === 'carro') carStop(s, b, st);
    else if (b.option.caravanId) caravanStop(s, b, st);
    else busStop(s, b, st);
  }
}

// ---------- Ônibus: você escolhe na hora ----------

function busStop(s: GameState, b: TravelBooking, st: RoadStop) {
  const back = stopTime(b, st) + st.minutes * MIN;
  const opt = (c: BusStopChoice) => {
    const m = BUS_STOP_MENU[c];
    const price = busStopPrice(b, st, c);
    return { label: `${m.emoji} ${m.label}${price ? ` (${brl(price)})` : ''}`, action: `parada:${c}`, hint: m.hint };
  };
  pushEvent(s, {
    title: `Parada: ${st.name} 🛑`,
    emoji: '🚌',
    body: `O ônibus parou no km ${st.km} por ${st.minutes} min. O motorista segue às ${fmtTime(back)}. Fome: ${Math.round(s.needs.satiety)}% • Energia: ${Math.round(s.needs.energy)}%. O que você faz?`,
    options: [opt('wc'), opt('lanche'), opt('refeicao'), opt('ficar')],
    data: { bookingId: b.id, stopId: st.id },
  });
}

/** Resolve a escolha numa parada de ônibus. Retorna null se a ação não for de parada. */
export function resolveRoadStopEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('parada:')) return null;
  const choice = action.slice(7) as BusStopChoice;
  const m = BUS_STOP_MENU[choice];
  const b = s.bookings.find((x) => x.id === data?.bookingId);
  const st = b?.option.roadStops?.find((x) => x.id === data?.stopId);
  if (!m || !b || !st) return '';
  const price = busStopPrice(b, st, choice);
  let msg = `${m.label} em ${st.name}.`;
  if (price > 0) {
    const paid = payFood(s, cityOfStop(b.option, st), price, `${m.label} — ${st.name}`);
    if (paid === null) {
      log(b, `${st.name}: sem dinheiro para ${m.label.toLowerCase()}, ficou no ônibus`);
      return 'Sem saldo nem limite no cartão: você ficou no ônibus.';
    }
    msg += ` ${brl(paid)}.`;
  }
  if (m.satiety > 0) recordMeal(s, slotNow(s.now), `${m.label} na parada (${st.name})`, m.emoji, price, m.satiety, choice === 'refeicao' ? 0 : -0.5, m.happiness);
  s.needs.energy = clamp(s.needs.energy + m.energy);
  s.needs.stress = clamp(s.needs.stress + m.stress);
  if (m.satiety === 0) s.needs.happiness = clamp(s.needs.happiness + m.happiness);
  log(b, `${st.name} (km ${st.km}): ${m.label.toLowerCase()}${price ? ` — ${brl(price)}` : ''}`);
  return msg;
}

// ---------- Carro: o que você planejou acontece sozinho ----------

function carStop(s: GameState, b: TravelBooking, st: RoadStop) {
  carAtStop(s, b, st);
  const info = carStopKind(st.kind);
  const city = cityOfStop(b.option, st);
  const cost = Math.round(info.cost * cityFoodFactor(city) * b.passengers);
  let spent = 0;
  if (cost > 0) {
    const paid = payFood(s, city, cost, `${info.label}: ${st.name}`);
    if (paid === null) notify(s, `Sem dinheiro na parada 😬`, `Você parou em ${st.name}, mas não conseguiu pagar ${brl(cost)}. Só descansou.`, 'alerta');
    else spent = paid;
  }
  if (spent > 0 && info.satiety > 0) recordMeal(s, slotNow(s.now), `${info.label}: ${st.name}`, info.emoji, spent, info.satiety, info.kind === 'restaurante' || info.kind === 'cidade' ? 0 : -0.5, info.happiness);
  else s.needs.happiness = clamp(s.needs.happiness + info.happiness);
  s.needs.energy = clamp(s.needs.energy + info.energy);
  s.needs.stress = clamp(s.needs.stress + info.stress);
  log(b, `${st.name} (km ${st.km}): ${info.label.toLowerCase()}, ${st.minutes} min${spent ? ` — ${brl(spent)}` : ''}`);
  notify(s, `${info.emoji} Parada: ${st.name}`, `${info.label} no km ${st.km} (${st.minutes} min${spent ? `, ${brl(spent)}` : ''}). ${info.hint}.`, 'viagem');
}

/** Ao chegar de carro, quem dirigiu muito sem parar chega cansado. */
export function roadStopsOnArrive(s: GameState, b: TravelBooking) {
  const o = b.option;
  if (o.mode !== 'carro') return;
  const stretch = longestStretchMin(o.distanceKm, o.roadStops ?? []);
  if (stretch <= TIRING_STRETCH_MIN) return;
  const extra = stretch - TIRING_STRETCH_MIN;
  s.needs.energy = clamp(s.needs.energy - Math.min(25, 6 + extra / 8));
  s.needs.stress = clamp(s.needs.stress + Math.min(12, 3 + extra / 20));
  notify(s, 'Chegou moído 😮‍💨', `Você dirigiu ${Math.floor(stretch / 60)}h${String(stretch % 60).padStart(2, '0')} sem parar. Na próxima, faça uma parada para descansar (e comer).`, 'alerta');
}

function log(b: TravelBooking, text: string) {
  (b.stopLog ??= []).push(text);
}
