// Efeitos do clima no jogo: roupa e capa, humor, saúde, viagem e estádio.
import { cityById } from '../data/cities';
import { clubById } from '../data/clubs';
import { daySummary, forecastDay, gearNeeded, gearTip, seasonOf, weatherOf, type Gear } from './climate';
import { charge } from './finance';
import { getSick, hasCond } from './health';
import { DAY, fmtTime, startOfDay } from './time';
import type { GameState, TravelMode } from './types';
import { R, brl, clamp, notify } from './util';
import { venueOf } from './world';

export type Outfit = 'auto' | 'leve' | 'casaco' | 'capa';

export interface ClimateState {
  owned: Record<Gear, boolean>;
  outfit: Outfit;
  rainStreak: number;
  sunStreak: number;
  alerted: Record<string, number>;
}

export const GEAR_PRICE: Record<Gear, number> = { casaco: 220, capa: 35 };
export const GEAR_NAME: Record<Gear, string> = { casaco: 'Casaco', capa: 'Capa de chuva' };

export function ensureClimate(s: GameState): ClimateState {
  if (!s.climate) {
    s.climate = { owned: { casaco: false, capa: false }, outfit: 'auto', rainStreak: 0, sunStreak: 0, alerted: {} };
    // quem mora em lugar frio já tem agasalho
    if (cityById(s.character.homeCityId).lat < -24) s.climate.owned.casaco = true;
  }
  return s.climate;
}

export function buyGear(s: GameState, g: Gear): { ok: boolean; msg: string } {
  const c = ensureClimate(s);
  if (c.owned[g]) return { ok: false, msg: `Você já tem ${GEAR_NAME[g].toLowerCase()}.` };
  const res = charge(s, GEAR_PRICE[g], 'compras', GEAR_NAME[g]);
  if (!res.ok) return { ok: false, msg: 'Saldo insuficiente.' };
  c.owned[g] = true;
  return { ok: true, msg: `${GEAR_NAME[g]} comprada por ${brl(GEAR_PRICE[g])}.` };
}

export function setOutfit(s: GameState, o: Outfit) {
  ensureClimate(s).outfit = o;
}

/** Proteção que você de fato está usando agora. */
export function gearWorn(s: GameState): Record<Gear, boolean> {
  const c = ensureClimate(s);
  if (c.outfit === 'leve') return { casaco: false, capa: false };
  if (c.outfit === 'casaco') return { casaco: c.owned.casaco, capa: false };
  if (c.outfit === 'capa') return { casaco: false, capa: c.owned.capa };
  return { casaco: c.owned.casaco, capa: c.owned.capa };
}

/** Atrasos e cancelamentos por chuva na saída (aeroporto, rodovia). */
export function weatherTravel(s: GameState, mode: TravelMode, fromCity: string, toCity: string, depart: number): { cancel: boolean; delay: number; notes: string[] } {
  const r = R(s);
  const notes: string[] = [];
  let delay = 0;
  let cancel = false;
  const ws = [weatherOf(fromCity, depart), weatherOf(toCity, depart + 2 * 3600_000)];
  const storm = ws.some((w) => w.cond === 'tempestade');
  const rain = ws.some((w) => w.cond === 'chuva');
  const snow = ws.some((w) => w.cond === 'neve');
  if (mode === 'aviao') {
    if (storm && r.chance(0.22)) { cancel = true; notes.push('Temporal fechou o aeroporto'); }
    else if (storm && r.chance(0.7)) { const d = r.int(45, 180); delay += d; notes.push(`Temporal: pista fechada, +${d} min`); }
    else if ((rain || snow) && r.chance(0.3)) { const d = r.int(15, 70); delay += d; notes.push(`${snow ? 'Neve' : 'Chuva'} no aeroporto: +${d} min`); }
  } else if (mode === 'onibus' || mode === 'caravana') {
    if (storm && r.chance(0.7)) { const d = r.int(30, 120); delay += d; notes.push(`Temporal na estrada: +${d} min`); }
    else if ((rain || snow) && r.chance(0.35)) { const d = r.int(15, 60); delay += d; notes.push(`Chuva na estrada: +${d} min`); }
  } else if (mode === 'carro') {
    if (storm && r.chance(0.7)) { const d = r.int(30, 90); delay += d; notes.push(`Temporal: pista alagada, +${d} min`); }
    else if ((rain || snow) && r.chance(0.45)) { const d = r.int(10, 45); delay += d; notes.push(`Chuva na pista: +${d} min`); }
  }
  return { cancel, delay, notes };
}

/** Ao entrar no estádio: chuva molha quem está sem capa, calor cansa. */
export function weatherAtStadium(s: GameState, kickoff: number, cityId: string, covered: boolean) {
  const w = weatherOf(cityId, kickoff + 3600_000);
  const worn = gearWorn(s);
  if (w.raining && !covered) {
    if (worn.capa) { notify(s, 'Chuva no estádio 🌧️', 'A capa de chuva salvou o dia: você assiste seco.', 'info'); return; }
    s.needs.health = clamp(s.needs.health - 2);
    s.needs.happiness = clamp(s.needs.happiness - 3);
    if (!hasCond(s, 'resfriado') && !hasCond(s, 'gripe') && R(s).chance(0.3)) getSick(s, 'resfriado', { cause: 'depois de tomar chuva no estádio sem capa' });
    notify(s, 'Tomou chuva no estádio 🥶', 'Sem capa de chuva você ficou ensopado. Compre uma na aba do clima (☁️ na barra).', 'alerta');
  } else if (w.cold && !worn.casaco) {
    s.needs.health = clamp(s.needs.health - 1);
    notify(s, 'Frio na arquibancada 🥶', 'Faltou casaco: o frio incomodou o jogo inteiro.', 'alerta');
  } else if (w.hot && !covered) {
    s.needs.energy = clamp(s.needs.energy - 5);
    notify(s, 'Calorão no estádio 🥵', 'Sol forte na arquibancada: energia lá embaixo. Hidrate!', 'info');
  }
}

/** Rotina diária: humor, saúde, alertas de temporal e previsão do jogo. */
export function climateDaily(s: GameState) {
  const c = ensureClimate(s);
  const city = s.location.cityId;
  const y = startOfDay(s.now) - DAY;
  const sum = daySummary(city, y);
  const worn = gearWorn(s);
  const need = gearNeeded(city, y);
  const r = R(s);
  c.rainStreak = sum.rainy ? c.rainStreak + 1 : 0;
  c.sunStreak = !sum.rainy && sum.max >= 22 && sum.max <= 31 ? c.sunStreak + 1 : 0;
  if (c.rainStreak >= 3) s.needs.happiness = clamp(s.needs.happiness - 2);
  if (c.sunStreak >= 2) s.needs.happiness = clamp(s.needs.happiness + 1);
  if (sum.max >= 34) s.needs.stress = clamp(s.needs.stress + 2);
  const exposedRain = need.includes('capa') && !worn.capa && sum.rainy && !s.activity?.kind?.startsWith('sono');
  const exposedCold = need.includes('casaco') && !worn.casaco;
  if (exposedCold) s.needs.health = clamp(s.needs.health - 0.8);
  const sick = hasCond(s, 'resfriado') || hasCond(s, 'gripe');
  if (!sick && (exposedRain || exposedCold) && r.chance(exposedRain && exposedCold ? 0.09 : 0.045)) {
    getSick(s, 'resfriado', { cause: exposedCold ? 'depois de passar frio sem casaco' : 'depois de tomar chuva sem capa' });
  }
  // alerta de temporal amanhã
  const tm = forecastDay(city, s.now, startOfDay(s.now) + DAY);
  const key = `temporal:${tm.day}:${city}`;
  if (tm.storm && !c.alerted[key]) {
    c.alerted[key] = s.now;
    notify(s, 'Alerta de temporal ⛈️', `Previsão de temporal em ${cityById(city).name} amanhã (${tm.rainPct}% de chuva). Voos e ônibus podem atrasar.`, 'alerta');
  }
  // previsão do jogo marcado para os próximos 2 dias
  for (const t of s.tickets) {
    if (t.status !== 'valido') continue;
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f || f.kickoff < s.now || f.kickoff > s.now + 2 * DAY) continue;
    const k = `jogo:${f.id}`;
    if (c.alerted[k]) continue;
    c.alerted[k] = s.now;
    const vc = venueOf(f).cityId;
    const fc = forecastDay(vc, s.now, f.kickoff);
    notify(s, `Previsão do jogo ${fc.icon}`, `${clubById(f.home).short} x ${clubById(f.away).short} às ${fmtTime(f.kickoff)} em ${cityById(vc).name}: ${fc.min}° a ${fc.max}°, ${fc.rainPct}% de chuva. ${gearTip(vc, f.kickoff)}`, 'info');
  }
  for (const k of Object.keys(c.alerted)) if (c.alerted[k] < s.now - 20 * DAY) delete c.alerted[k];
}

export { seasonOf };
