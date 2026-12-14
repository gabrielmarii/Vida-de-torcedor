// Clima e estações (simulado, sem API). Determinístico por cidade, dia e hora.
// Estação real do hemisfério, perfil climático por região, previsão que erra
// mais quanto mais longe, roupa e capa. Efeitos ficam em climateLife.ts.
import { cityById } from '../data/cities';
import { createRng, hashSeed } from './rng';
import { DAY, dateParts, hourOf, startOfDay } from './time';

export type Cond = 'sol' | 'nublado' | 'chuva' | 'tempestade' | 'neve' | 'noite';

export interface Weather {
  temp: number;
  feels: number;
  cond: Cond;
  icon: string;
  text: string;
  raining: boolean;
  /** frio forte (sensação ≤ 13°) */
  cold: boolean;
  /** calorão (≥ 32°) */
  hot: boolean;
}

export interface DaySummary {
  min: number;
  max: number;
  rainy: boolean;
  storm: boolean;
  snow: boolean;
  rainStart: number;
  rainEnd: number;
  mean: number;
}

export type Profile = 'equatorial' | 'litoral-ne' | 'tropical' | 'sul' | 'mediterraneo' | 'temperado' | 'arido' | 'andino' | 'subtropical';

const DESERT = new Set(['doha', 'dubai']);
const EQUATORIAL = new Set(['manaus', 'belem', 'boa-vista', 'porto-velho', 'rio-branco', 'macapa', 'guayaquil', 'medellin']);
const ANDES = new Set(['la-paz', 'quito', 'cusco', 'bogota']);
const MED = new Set(['Portugal', 'Espanha', 'Itália']);

export function profileOf(cityId: string): Profile {
  const c = cityById(cityId);
  if (DESERT.has(cityId)) return 'arido';
  if (cityId === 'lima') return 'arido';
  if (ANDES.has(cityId)) return 'andino';
  if (EQUATORIAL.has(cityId)) return 'equatorial';
  if (c.country === 'Brasil') {
    if (c.lat > -14 && c.lon > -42) return 'litoral-ne';
    if (c.lat < -25) return 'sul';
    return 'tropical';
  }
  if (MED.has(c.country)) return 'mediterraneo';
  if (c.lat < -30) return 'subtropical';
  if (Math.abs(c.lat) > 30) return 'temperado';
  return 'tropical';
}

const south = (cityId: string) => cityById(cityId).lat < 0;
/** Mês efetivo: no hemisfério norte, inverte para reaproveitar as curvas. */
const monthOf = (t: number) => dateParts(t).m;

function annualMean(cityId: string, p: Profile): number {
  const c = cityById(cityId);
  const lat = Math.abs(c.lat);
  let T = 27 - Math.max(0, lat - 10) * 0.38 - (c.altitude ?? 0) * 0.0065;
  if (p === 'arido') T += 8;
  if (p === 'andino') T = Math.min(T, 15);
  if (p === 'sul') T -= 1.5;
  return T;
}

function amplitude(cityId: string, p: Profile): number {
  if (p === 'equatorial') return 1.2;
  if (p === 'andino') return 2;
  return Math.min(10, 1 + Math.abs(cityById(cityId).lat) * 0.17) + (p === 'arido' ? 3 : 0);
}

/** Posição da estação: 1 = pleno verão, -1 = pleno inverno. */
function seasonPos(cityId: string, t: number): number {
  const { m, d } = dateParts(t);
  const doy = (m - 1) * 30.4 + d;
  const peakDay = south(cityId) ? 20 : 200; // 20/jan e 20/jul
  return Math.cos(((doy - peakDay) / 365) * Math.PI * 2);
}

function rainProb(cityId: string, p: Profile, t: number): number {
  const m = monthOf(t);
  const southern = south(cityId);
  const summerHalf = southern ? m >= 10 || m <= 3 : m >= 4 && m <= 9;
  switch (p) {
    case 'equatorial': return m >= 12 || m <= 5 ? 0.58 : 0.2;
    case 'litoral-ne': return m >= 4 && m <= 7 ? 0.5 : m >= 8 && m <= 9 ? 0.25 : 0.12;
    case 'tropical': return m >= 11 || m <= 3 ? 0.42 : m === 4 || m === 10 ? 0.22 : m >= 6 && m <= 8 ? 0.06 : 0.14;
    case 'sul': return m >= 6 && m <= 10 ? 0.34 : 0.27;
    case 'mediterraneo': return summerHalf ? 0.05 : 0.32;
    case 'temperado': return cityId === 'londres' || cityId === 'manchester' ? 0.4 : 0.28;
    case 'subtropical': return 0.22;
    case 'andino': return summerHalf ? 0.45 : 0.08;
    case 'arido': return cityId === 'lima' ? 0.03 : 0.02;
  }
}

/** Resumo do dia (mín, máx, chuva e janela da chuva). */
export function daySummary(cityId: string, t: number): DaySummary {
  const day = startOfDay(t);
  const p = profileOf(cityId);
  const r = createRng(hashSeed('clima2', cityId, day));
  const anomaly = (r.next() - 0.5) * 7;
  const mean = annualMean(cityId, p) + amplitude(cityId, p) * seasonPos(cityId, day) + anomaly;
  const rainy = r.chance(rainProb(cityId, p, day));
  const stormP = p === 'tropical' || p === 'equatorial' ? 0.3 : 0.14;
  const storm = rainy && r.chance(stormP);
  const tropicalAfternoon = p === 'tropical' || p === 'equatorial' || p === 'litoral-ne';
  const rainStart = tropicalAfternoon ? r.int(13, 18) : r.int(7, 20);
  const len = storm ? r.int(2, 4) : r.int(2, 7);
  const diurnal = p === 'arido' ? 6 : p === 'equatorial' ? 3.5 : 5;
  const wet = rainy ? -2.5 : 0;
  const m2 = mean + wet;
  const snow = rainy && m2 - diurnal < 1;
  return { min: Math.round(m2 - diurnal), max: Math.round(m2 + diurnal), rainy, storm, snow, rainStart, rainEnd: Math.min(23, rainStart + len), mean: m2 };
}

const ICON: Record<Cond, string> = { sol: '☀️', nublado: '⛅', chuva: '🌧️', tempestade: '⛈️', neve: '❄️', noite: '🌙' };

export function weatherOf(cityId: string, t: number): Weather {
  const sum = daySummary(cityId, t);
  const day = startOfDay(t);
  const r = createRng(hashSeed('clima-h', cityId, day));
  const cloudy = r.chance(0.35);
  const h = hourOf(t);
  const diurnal = (sum.max - sum.min) / 2;
  const temp = Math.round(sum.mean + Math.sin(((h - 9) / 24) * Math.PI * 2) * diurnal);
  const night = h >= 19 || h < 6;
  const inRain = sum.rainy && h >= sum.rainStart && h < sum.rainEnd;
  let cond: Cond = inRain ? (sum.snow ? 'neve' : sum.storm ? 'tempestade' : 'chuva') : night ? 'noite' : cloudy || sum.rainy ? 'nublado' : 'sol';
  const wind = cond === 'tempestade' ? 3 : cond === 'chuva' ? 1.5 : 0;
  const wetFeel = inRain ? -1.5 : 0;
  const feels = Math.round(temp - wind + wetFeel + (temp >= 28 && (cityById(cityId).lat > -22 || sum.rainy) ? 2 : 0));
  const hot = temp >= 32;
  const cold = feels <= 13;
  const text = cond === 'tempestade' ? 'temporal' : cond === 'chuva' ? 'chuva' : cond === 'neve' ? 'neve' : cond === 'noite' ? 'noite' : cond === 'nublado' ? 'nublado' : hot ? 'calorão' : cold ? 'frio' : 'tempo bom';
  const icon = cond === 'sol' && hot ? '🥵' : cond === 'sol' && cold ? '🥶' : ICON[cond];
  return { temp, feels, cond, icon, text, raining: inRain, cold, hot };
}

export interface Season { id: 'verao' | 'outono' | 'inverno' | 'primavera' | 'chuvas' | 'seca'; label: string; emoji: string }

export function seasonOf(cityId: string, t: number): Season {
  const p = profileOf(cityId);
  const m = monthOf(t);
  if (p === 'equatorial') return m >= 12 || m <= 5 ? { id: 'chuvas', label: 'Estação chuvosa', emoji: '🌧️' } : { id: 'seca', label: 'Estação seca', emoji: '☀️' };
  if (p === 'litoral-ne') return m >= 4 && m <= 7 ? { id: 'chuvas', label: 'Quadra chuvosa', emoji: '🌧️' } : { id: 'seca', label: 'Estação seca', emoji: '☀️' };
  if (p === 'arido' && cityById(cityId).country !== 'Peru') return m >= 5 && m <= 9 ? { id: 'verao', label: 'Verão escaldante', emoji: '🔥' } : { id: 'inverno', label: 'Inverno ameno', emoji: '🌤️' };
  // datas reais: verão 21/12 a 20/03, outono até 20/06, inverno até 22/09, primavera até 20/12 (invertido ao norte)
  const { d } = dateParts(t);
  const x = m * 100 + d;
  const base = x >= 1221 || x < 321 ? 'verao' : x < 621 ? 'outono' : x < 923 ? 'inverno' : 'primavera';
  const flip = { verao: 'inverno', outono: 'primavera', inverno: 'verao', primavera: 'outono' } as const;
  const id = south(cityId) ? base : flip[base];
  const label = { verao: 'Verão', outono: 'Outono', inverno: 'Inverno', primavera: 'Primavera' }[id];
  const emoji = { verao: '☀️', outono: '🍂', inverno: '🧣', primavera: '🌸' }[id];
  return { id, label, emoji };
}

export interface ForecastDay { day: number; daysAhead: number; min: number; max: number; rainPct: number; storm: boolean; icon: string; text: string }

/** Previsão de um dia: erra mais quanto mais longe. */
export function forecastDay(cityId: string, now: number, day: number): ForecastDay {
  const ahead = Math.max(0, Math.round((startOfDay(day) - startOfDay(now)) / DAY));
  const truth = daySummary(cityId, day);
  const r = createRng(hashSeed('prev', cityId, startOfDay(day), startOfDay(now)));
  const noise = (r.next() - 0.5) * 2 * Math.min(6, 0.6 * ahead);
  const base = truth.rainy ? 88 - ahead * 9 : 12 + ahead * 7;
  const rainPct = Math.round(Math.max(3, Math.min(97, base + (r.next() - 0.5) * 20)));
  const storm = rainPct >= 60 && truth.storm;
  const icon = rainPct >= 60 ? (truth.snow ? '❄️' : storm ? '⛈️' : '🌧️') : rainPct >= 35 ? '⛅' : '☀️';
  const text = rainPct >= 60 ? (truth.snow ? 'neve' : storm ? 'temporal' : 'chuva') : rainPct >= 35 ? 'nublado' : 'sol';
  return { day: startOfDay(day), daysAhead: ahead, min: Math.round(truth.min + noise), max: Math.round(truth.max + noise), rainPct, storm, icon, text };
}

export function forecastWeek(cityId: string, now: number, days = 7): ForecastDay[] {
  return Array.from({ length: days }, (_, i) => forecastDay(cityId, now, startOfDay(now) + i * DAY));
}

export type Gear = 'casaco' | 'capa';

/** O que vestir/levar no horário `t` em `cityId`. */
export function gearNeeded(cityId: string, t: number): Gear[] {
  const w = weatherOf(cityId, t);
  const sum = daySummary(cityId, t);
  const out: Gear[] = [];
  if (w.cold || sum.min <= 10) out.push('casaco');
  if (sum.rainy) out.push('capa');
  return out;
}

export function gearTip(cityId: string, t: number): string {
  const g = gearNeeded(cityId, t);
  const w = weatherOf(cityId, t);
  if (g.includes('casaco') && g.includes('capa')) return 'Leve casaco e capa de chuva.';
  if (g.includes('capa')) return 'Chuva à vista: leve capa de chuva.';
  if (g.includes('casaco')) return 'Vai esfriar: leve um casaco.';
  if (w.hot) return 'Calorão: roupa leve, água e protetor solar.';
  return 'Roupa leve resolve.';
}
