// Mapa da viagem ao vivo (parte pura): rota da viagem, posição do veículo a
// cada instante (ligada ao relógio do jogo e às paradas), km e tempo que faltam.
// Sem desenho aqui: a tela (ui/components/TripMap.tsx) só projeta estes pontos.

import { CITIES, cityById, haversineKm, type City } from '../data/cities';
import { citiesOnTheWay, stopTime } from './roadStops';
import { MIN, fmtTime } from './time';
import type { RoadStop, TravelBooking } from './types';

export interface RoutePoint { lat: number; lon: number; name: string; at: number }
export interface TripRoute { pts: RoutePoint[]; air: boolean }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Rota da reserva: estrada passa por cidades do caminho; avião é um arco entre as duas cidades. */
export function routeOf(b: TravelBooking): TripRoute {
  const o = b.option;
  const a = cityById(o.fromCity);
  const z = cityById(o.toCity);
  const air = o.mode === 'aviao';
  const mid: City[] = [];
  if (!air && o.viaCities?.length) {
    for (const id of o.viaCities) if (id !== o.fromCity && id !== o.toCity) mid.push(cityById(id));
  } else if (!air) {
    const way = citiesOnTheWay(o.fromCity, o.toCity).filter((w) => w.ratio > 0.1 && w.ratio < 0.9).sort((x, y) => x.ratio - y.ratio);
    let last = 0;
    for (const w of way) {
      if (mid.length >= 6) break;
      if (w.ratio - last >= 0.12 || !mid.length) { mid.push(w.city); last = w.ratio; }
    }
  }
  const chain: City[] = [a, ...mid, z];
  const cum: number[] = [0];
  for (let i = 1; i < chain.length; i++) cum.push(cum[i - 1] + haversineKm(chain[i - 1], chain[i]));
  const total = cum[cum.length - 1] || 1;
  return { air, pts: chain.map((c, i) => ({ lat: c.lat, lon: c.lon, name: c.name, at: cum[i] / total })) };
}

/** Coordenada na rota para uma fração 0..1 do trajeto. */
export function pointAt(r: TripRoute, frac: number): { lat: number; lon: number } {
  const f = Math.max(0, Math.min(1, frac));
  const p = r.pts;
  for (let i = 1; i < p.length; i++) {
    if (f <= p[i].at || i === p.length - 1) {
      const span = p[i].at - p[i - 1].at || 1;
      const t = Math.max(0, Math.min(1, (f - p[i - 1].at) / span));
      return { lat: lerp(p[i - 1].lat, p[i].lat, t), lon: lerp(p[i - 1].lon, p[i].lon, t) };
    }
  }
  return { lat: p[0].lat, lon: p[0].lon };
}

export type TripPhase = 'aguardando' | 'andando' | 'parado' | 'chegou';

export interface TripProgress {
  phase: TripPhase;
  /** 0..1 ao longo da rota */
  frac: number;
  km: number;
  kmLeft: number;
  minutesLeft: number;
  arrive: number;
  /** parada em que o veículo está agora */
  stopped?: { stop: RoadStop; leaveAt: number; minutesLeft: number };
  /** próxima parada */
  next?: { stop: RoadStop; at: number; inMin: number; kmTo: number };
  /** paradas já cumpridas */
  done: number;
  /** conexão de voo em andamento */
  layover?: { airport: string; leaveAt: number };
  /** texto de onde estamos */
  where: string;
  /** cidade mais próxima (se perto) */
  nearCity?: string;
  speedKmh: number;
}

interface Checkpoint { from: number; to: number; frac: number; label?: string; stop?: RoadStop; airport?: string }

/** Pontos de parada no tempo: o veículo fica parado de `from` até `to`. */
function checkpoints(b: TravelBooking, dep: number, arr: number): Checkpoint[] {
  const o = b.option;
  const out: Checkpoint[] = [];
  if (o.mode === 'aviao' && o.legs.length > 1) {
    const shift = dep - o.depart;
    out.push({ from: o.legs[0].arrive + shift, to: o.legs[1].depart + shift, frac: 0.5, airport: o.legs[0].to });
  } else {
    for (const st of o.roadStops ?? []) {
      const from = Math.min(arr, stopTime(b, st));
      out.push({ from, to: Math.min(arr, from + st.minutes * MIN), frac: Math.min(1, st.km / Math.max(1, o.distanceKm)), stop: st });
    }
  }
  return out.sort((x, y) => x.from - y.from);
}

/** Onde está o veículo no instante `now`. */
export function tripProgress(b: TravelBooking, now: number): TripProgress {
  const o = b.option;
  const started = b.status === 'em-andamento' || b.status === 'concluida';
  const dep = started ? b.actualDepart : o.depart;
  const arr = started ? b.actualArrive : o.arrive;
  const total = o.distanceKm;
  const cps = checkpoints(b, dep, arr);
  const route = routeOf(b);
  const home = cityById(o.fromCity).country;
  const finish = (p: Pick<TripProgress, 'phase' | 'frac' | 'km' | 'kmLeft' | 'minutesLeft'> & Partial<TripProgress>): TripProgress => {
    const pos = pointAt(route, p.frac) as City;
    const near = CITIES.filter((c) => c.id !== o.fromCity && c.id !== o.toCity && c.country === home).map((c) => ({ c, d: haversineKm(pos, c) })).sort((x, y) => x.d - y.d)[0];
    const nearCity = near && near.d < (route.air ? 120 : 45) ? near.c.name : undefined;
    const from = cityById(o.fromCity).name;
    const to = cityById(o.toCity).name;
    let where: string;
    if (p.phase === 'aguardando') where = `Saída de ${from} às ${fmtTime(dep)}`;
    else if (p.phase === 'chegou') where = `Chegou em ${to}`;
    else if (p.stopped) where = `Parado: ${p.stopped.stop.name}`;
    else if (p.layover) where = `Conexão em ${p.layover.airport}`;
    else if (p.frac < 0.03) where = `Saindo de ${from}`;
    else if (p.frac > 0.97) where = `Chegando em ${to}`;
    else if (nearCity) where = route.air ? `Sobrevoando perto de ${nearCity}` : `Passando por ${nearCity}`;
    else where = route.air ? `No ar, rumo a ${to}` : `Na estrada, rumo a ${to}`;
    return { arrive: arr, done: 0, speedKmh: 0, ...p, where, nearCity };
  };
  const kmOf = (f: number) => Math.round(total * f);
  const nextOf = (t: number) => {
    const c = cps.find((x) => x.stop && x.from > t);
    return c?.stop ? { stop: c.stop, at: c.from, inMin: Math.max(0, Math.round((c.from - t) / MIN)), kmTo: Math.max(0, kmOf(c.frac) - kmOf(frac(t))) } : undefined;
  };
  // fração percorrida em t: anda linearmente entre paradas
  const frac = (t: number): number => {
    if (t <= dep) return 0;
    if (t >= arr) return 1;
    let t0 = dep;
    let f0 = 0;
    for (const c of cps) {
      if (t < c.from) return f0 + ((t - t0) / Math.max(1, c.from - t0)) * (c.frac - f0);
      if (t < c.to) return c.frac;
      t0 = c.to;
      f0 = c.frac;
    }
    return f0 + ((t - t0) / Math.max(1, arr - t0)) * (1 - f0);
  };

  if (b.status === 'concluida' || now >= arr) return finish({ phase: 'chegou', frac: 1, km: total, kmLeft: 0, minutesLeft: 0, done: cps.length });
  if (b.status !== 'em-andamento' || now <= dep) {
    return finish({ phase: 'aguardando', frac: 0, km: 0, kmLeft: total, minutesLeft: Math.max(0, Math.round((arr - now) / MIN)), next: nextOf(now) });
  }
  const f = frac(now);
  const cur = cps.find((c) => now >= c.from && now < c.to);
  const minutesLeft = Math.max(0, Math.round((arr - now) / MIN));
  const done = cps.filter((c) => c.to <= now).length;
  const moving = Math.max(1, (arr - dep) / MIN - cps.reduce((a, c) => a + (c.to - c.from) / MIN, 0));
  const speedKmh = cur ? 0 : Math.round((total / moving) * 60);
  if (cur) {
    return finish({
      phase: 'parado', frac: f, km: kmOf(f), kmLeft: total - kmOf(f), minutesLeft, done,
      stopped: cur.stop ? { stop: cur.stop, leaveAt: cur.to, minutesLeft: Math.max(0, Math.round((cur.to - now) / MIN)) } : undefined,
      layover: cur.airport ? { airport: cur.airport, leaveAt: cur.to } : undefined,
      next: nextOf(now), speedKmh,
    });
  }
  return finish({ phase: 'andando', frac: f, km: kmOf(f), kmLeft: total - kmOf(f), minutesLeft, done, next: nextOf(now), speedKmh });
}

// ---------- Projeção para a tela ----------

export interface Projected { x: number; y: number }

/** Projeção plana (cos da latitude média) que enquadra a rota e cabe em w x h. */
export function projectionFor(r: TripRoute, w: number, h: number, pad = 34) {
  const lats = r.pts.map((p) => p.lat);
  const lons = r.pts.map((p) => p.lon);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const spanX = Math.max(0.8, (Math.max(...lons) - Math.min(...lons)) * kx);
  const spanY = Math.max(0.8, Math.max(...lats) - Math.min(...lats));
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const cx = ((Math.max(...lons) + Math.min(...lons)) / 2) * kx;
  const cy = (Math.max(...lats) + Math.min(...lats)) / 2;
  const project = (lat: number, lon: number): Projected => ({ x: w / 2 + (lon * kx - cx) * scale, y: h / 2 - (lat - cy) * scale });
  /** limites da área visível, para escolher cidades de contexto */
  const bounds = {
    minLat: cy - (h / 2 / scale), maxLat: cy + (h / 2 / scale),
    minLon: (cx - w / 2 / scale) / kx, maxLon: (cx + w / 2 / scale) / kx,
  };
  return { project, bounds };
}
