// Paradas de estrada (parte pura, sem estado do jogo): quantas paradas tem uma
// viagem de ônibus, onde ficam, e as opções de parada de quem vai de carro.
// O que acontece em cada parada (comer, banheiro, descanso) está em roadStopsRun.ts.

import { CITIES, cityById, haversineKm } from '../data/cities';
import { createRng, hashSeed } from './rng';
import { MIN } from './time';
import type { RoadStop, RoadStopKind, TravelBooking } from './types';

const r5 = (v: number) => Math.round(v / 5) * 5;

/** Velocidades médias de estrada (km/h), sem contar paradas. */
export const BUS_KMH = 68;
export const CAR_KMH = 82;

// ---------- Ônibus ----------

/** Viagem curta não tem parada; as longas têm 1, 2 ou 3 conforme a distância. */
export function busStopCount(km: number) {
  if (km < 150) return 0;
  if (km < 400) return 1;
  if (km < 800) return 2;
  return 3;
}

const BUS_PLACES = [
  'Posto Boa Viagem', 'Parada do Viajante', 'Posto Rota Real', 'Restaurante Ponto de Apoio', 'Posto Girassol',
  'Parada Estrela da Estrada', 'Posto Três Irmãos', 'Rancho do Caminhoneiro', 'Posto Sol Nascente', 'Parada Ipê Amarelo',
  'Posto Cruzeiro do Sul', 'Churrascaria Beira-Rio', 'Posto Encontro das Estradas', 'Parada Pão de Queijo da Serra',
];

/**
 * Paradas de uma linha de ônibus (as da empresa, o passageiro só decide o que fazer nelas).
 * O tempo parado entra na duração da viagem.
 */
export function busRoadStops(seedKey: string, km: number, driveMin: number): RoadStop[] {
  const n = busStopCount(km);
  if (!n) return [];
  const rng = createRng(hashSeed('parada', seedKey));
  const names = [...BUS_PLACES];
  const out: RoadStop[] = [];
  let parked = 0;
  for (let i = 0; i < n; i++) {
    const ratio = (i + 1) / (n + 1);
    const name = names.splice(rng.int(0, names.length - 1), 1)[0];
    const minutes = r5(rng.pick([15, 20, 20, 25, 30]));
    out.push({ id: `p${i + 1}`, kind: /Restaurante|Churrascaria|Rancho/.test(name) ? 'restaurante' : 'posto', name, km: Math.round(km * ratio), atMin: r5(driveMin * ratio) + parked, minutes });
    parked += minutes;
  }
  return out;
}

export const stopsMinutes = (stops: RoadStop[]) => stops.reduce((a, x) => a + x.minutes, 0);

export const roadStopLabel = (x: RoadStop) => `${x.name} (km ${x.km}) • ${x.minutes} min`;

// ---------- Carro ----------

export interface CarStopKindInfo {
  kind: RoadStopKind;
  label: string;
  emoji: string;
  minutes: number;
  /** gasto por pessoa (R$, antes do câmbio) */
  cost: number;
  satiety: number;
  energy: number;
  stress: number;
  happiness: number;
  hint: string;
}

export const CAR_STOP_KINDS: CarStopKindInfo[] = [
  { kind: 'posto', label: 'Posto de gasolina', emoji: '⛽', minutes: 15, cost: 14, satiety: 18, energy: 3, stress: -2, happiness: 0, hint: 'Abastece, banheiro e um lanche rápido' },
  { kind: 'restaurante', label: 'Restaurante de estrada', emoji: '🍽️', minutes: 45, cost: 40, satiety: 55, energy: 8, stress: -4, happiness: 2, hint: 'Refeição de verdade, com calma' },
  { kind: 'cidade', label: 'Cidade no caminho', emoji: '🏘️', minutes: 75, cost: 52, satiety: 50, energy: 12, stress: -8, happiness: 5, hint: 'Almoço, café e esticar as pernas' },
  { kind: 'descanso', label: 'Área de descanso', emoji: '😴', minutes: 30, cost: 0, satiety: 0, energy: 14, stress: -4, happiness: 1, hint: 'Cochilo no carro, sem gastar' },
];
export const carStopKind = (k: RoadStopKind) => CAR_STOP_KINDS.find((x) => x.kind === k)!;

/** Uma escolha por ponto da estrada: o tipo de parada ou null para seguir direto. */
export type CarStopPick = RoadStopKind | null;

/** Pontos da estrada onde vale a pena parar: nenhum em viagem curta (até ~3h). */
export function carStopSlotCount(km: number) {
  const driveMin = (km / CAR_KMH) * 60;
  return Math.min(8, Math.max(0, Math.floor(driveMin / 150)));
}

/** Estrada reta aproximada: cidades que ficam no caminho (pouco desvio). */
export function citiesOnTheWay(fromId: string, toId: string) {
  const a = cityById(fromId);
  const b = cityById(toId);
  const d = haversineKm(a, b);
  if (d < 1) return [];
  return CITIES.filter((c) => c.id !== fromId && c.id !== toId && c.country === a.country && a.country === b.country).flatMap((c) => {
    const da = haversineKm(a, c);
    const db = haversineKm(c, b);
    if (da + db > d * 1.07) return [];
    return [{ city: c, ratio: da / (da + db) }];
  });
}

export interface CarStopSlot {
  index: number;
  km: number;
  /** minutos de direção até este ponto (sem contar paradas) */
  driveMin: number;
  /** cidade real próxima deste ponto, se houver */
  city?: { id: string; name: string };
}

export function carStopSlots(fromId: string, toId: string, km: number): CarStopSlot[] {
  const n = carStopSlotCount(km);
  const way = n ? citiesOnTheWay(fromId, toId) : [];
  const used = new Set<string>();
  const out: CarStopSlot[] = [];
  for (let i = 0; i < n; i++) {
    const ratio = (i + 1) / (n + 1);
    const near = way.filter((w) => !used.has(w.city.id) && Math.abs(w.ratio - ratio) <= 0.15 / (n + 1)).sort((x, y) => Math.abs(x.ratio - ratio) - Math.abs(y.ratio - ratio))[0];
    if (near) used.add(near.city.id);
    out.push({ index: i, km: Math.round(km * (near ? near.ratio : ratio)), driveMin: ((km * (near ? near.ratio : ratio)) / CAR_KMH) * 60, city: near ? { id: near.city.id, name: near.city.name } : undefined });
  }
  return out;
}

const POSTOS = ['Posto Boa Viagem', 'Posto Rota Real', 'Posto Girassol', 'Posto Três Irmãos', 'Posto Cruzeiro do Sul', 'Posto Sol Nascente'];
const RESTAURANTES = ['Restaurante Ponto de Apoio', 'Churrascaria Beira-Rio', 'Rancho do Caminhoneiro', 'Restaurante Sabor da Roça', 'Restaurante Fogão de Lenha', 'Restaurante Tempero Caseiro'];
const DESCANSOS = ['Área de descanso do km', 'Mirante da rodovia, km', 'Parada de descanso, km'];

/**
 * Paradas de carro a partir das escolhas por ponto. Sem escolha (undefined) o jogo
 * sugere um posto em cada ponto, como quem para por cansaço; null = seguir direto.
 */
export function carRoadStops(fromId: string, toId: string, km: number, picks?: (CarStopPick | undefined)[]): RoadStop[] {
  const slots = carStopSlots(fromId, toId, km);
  const out: RoadStop[] = [];
  let parked = 0;
  for (const sl of slots) {
    const pick = picks ? picks[sl.index] : undefined;
    if (pick === null) continue;
    const kind: RoadStopKind = pick ?? 'posto';
    const info = carStopKind(kind);
    const i = sl.index;
    const name =
      kind === 'cidade' ? (sl.city ? sl.city.name : `Cidade no caminho (km ${sl.km})`)
      : kind === 'posto' ? POSTOS[(i + sl.km) % POSTOS.length]
      : kind === 'restaurante' ? RESTAURANTES[(i + sl.km) % RESTAURANTES.length]
      : `${DESCANSOS[(i + sl.km) % DESCANSOS.length]} ${sl.km}`;
    out.push({ id: `c${i + 1}`, kind, name, km: sl.km, atMin: r5(sl.driveMin) + parked, minutes: info.minutes, ...(kind === 'cidade' && sl.city ? { cityId: sl.city.id } : {}), ...(pick === undefined ? { auto: true } : {}) });
    parked += info.minutes;
  }
  return out;
}

/** Maior trecho dirigido sem parar (min) numa viagem de carro. */
export function longestStretchMin(km: number, stops: RoadStop[]) {
  const drive = (km / CAR_KMH) * 60;
  const marks = [0, ...stops.map((x) => (x.km / km) * drive), drive];
  let best = 0;
  for (let i = 1; i < marks.length; i++) best = Math.max(best, marks[i] - marks[i - 1]);
  return Math.round(best);
}

/** Acima disto sem parar, o motorista chega cansado. */
export const TIRING_STRETCH_MIN = 240;

/** Hora real em que o ônibus/carro chega à parada (já com atrasos de saída). */
export const stopTime = (b: TravelBooking, st: RoadStop) => b.actualDepart + st.atMin * MIN;

/** Próxima parada ainda por vir (para a janelinha "Agora" e o cartão). */
export function nextRoadStop(b: TravelBooking): { stop: RoadStop; at: number } | null {
  const st = (b.option.roadStops ?? [])[b.stopsDone ?? 0];
  return st ? { stop: st, at: stopTime(b, st) } : null;
}
