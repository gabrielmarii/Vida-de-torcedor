// Mapa dos lugares visitados (parte pura): junta cidades, estádios, passeios,
// hospedagens, viagens, memórias e fotos numa lista de pins + rotas + estatísticas.
// Sem desenho aqui: a tela (ui/screens/PlacesMap.tsx) só projeta estes dados.

import { CITIES, cityById, haversineKm, type City } from '../data/cities';
import { spotById } from '../data/attractions';
import { clubById } from '../data/clubs';
import { ensureVoyage } from './voyage';
import { ensureTourism } from './tourism';
import { ensureMemories } from './memories';
import { shortName } from './people';
import type { GameState, StandMemory, TravelMode } from './types';

export type PlaceKind = 'estadio' | 'passeio' | 'viagem' | 'memoria';
export type PlaceFilter = 'tudo' | PlaceKind;
export const FILTERS: { id: PlaceFilter; label: string; emoji: string }[] = [
  { id: 'tudo', label: 'Tudo', emoji: '🗺️' },
  { id: 'estadio', label: 'Estádios', emoji: '🏟️' },
  { id: 'passeio', label: 'Passeios', emoji: '📸' },
  { id: 'viagem', label: 'Viagens', emoji: '🧳' },
  { id: 'memoria', label: 'Memórias', emoji: '📖' },
];

/** País em português (dados do jogo) → nome no mapa-múndi (Natural Earth). */
export const COUNTRY_GEO: Record<string, string> = {
  Brasil: 'Brazil', Argentina: 'Argentina', 'Bolívia': 'Bolivia', Catar: 'Qatar', Chile: 'Chile', 'Colômbia': 'Colombia',
  'Emirados Árabes': 'United Arab Emirates', Equador: 'Ecuador', Espanha: 'Spain', 'Estados Unidos': 'United States of America',
  'França': 'France', Inglaterra: 'United Kingdom', 'Itália': 'Italy', Paraguai: 'Paraguay', Peru: 'Peru', Portugal: 'Portugal', Uruguai: 'Uruguay',
  Alemanha: 'Germany', 'México': 'Mexico', Egito: 'Egypt', 'África do Sul': 'South Africa', 'Tunísia': 'Tunisia', 'Arábia Saudita': 'Saudi Arabia',
  'Japão': 'Japan', Holanda: 'Netherlands', 'Áustria': 'Austria', 'Tchéquia': 'Czechia', 'Bélgica': 'Belgium', 'Coreia do Sul': 'South Korea', 'Nova Zelândia': 'New Zealand',
};

export interface PlaceStadium { stadium: string; clubId: string; crest: string; visits: number; w: number; d: number; l: number; first: number; last: number; rating?: number }
export interface PlaceSpot { spotId: string; name: string; emoji: string; times: number; last: number; with: string[]; spent: number }
export interface PlaceTrip { id: string; mode: TravelMode; from: string; to: string; at: number; price: number; km: number }
export interface PlaceMemory { id: string; title: string; art: string; t: number; category: string; photo: boolean }

export interface MapPlace {
  cityId: string;
  name: string;
  state: string;
  country: string;
  lat: number;
  lon: number;
  home: boolean;
  first: number;
  last: number;
  visits: number;
  nights: number;
  stadiums: PlaceStadium[];
  spots: PlaceSpot[];
  trips: PlaceTrip[];
  memories: PlaceMemory[];
  /** gasto aproximado nesta cidade: passagens de ida, hospedagem e ingressos de passeio */
  spent: number;
  kinds: PlaceKind[];
}

export interface MapRoute { from: string; to: string; mode: TravelMode; n: number; km: number }

export interface MapStats {
  places: number;
  countries: string[];
  brStates: string[];
  stadiums: number;
  spots: number;
  km: number;
  memories: number;
  /** cidade mais distante de casa */
  farthest?: { name: string; km: number };
  brStatesPct: number;
}

const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Memórias/fotos citam o lugar só em texto: casa pelo nome da cidade ou do estádio. */
function memoryCity(m: { place: string; title: string }, byName: Map<string, string>, byStadium: Map<string, string>): string | undefined {
  const txt = norm(`${m.place} ${m.title}`);
  for (const [st, id] of byStadium) if (txt.includes(norm(st))) return id;
  for (const [n, id] of byName) if (txt.includes(n)) return id;
  return undefined;
}

export function buildPlaces(s: GameState): { places: MapPlace[]; routes: MapRoute[] } {
  const v = ensureVoyage(s);
  const tour = ensureTourism(s);
  const map = new Map<string, MapPlace>();
  const get = (cityId: string): MapPlace | undefined => {
    const c: City | undefined = cityById(cityId);
    if (!c) return undefined;
    let p = map.get(cityId);
    if (!p) {
      p = { cityId, name: c.name, state: c.state, country: c.country, lat: c.lat, lon: c.lon, home: false, first: Infinity, last: 0, visits: 0, nights: 0, stadiums: [], spots: [], trips: [], memories: [], spent: 0, kinds: [] };
      map.set(cityId, p);
    }
    return p;
  };
  const touch = (p: MapPlace, t: number) => { p.first = Math.min(p.first, t); p.last = Math.max(p.last, t); };

  // casa
  const home = get(s.character.homeCityId);
  if (home) { home.home = true; touch(home, s.now); }

  // cidades do passaporte
  for (const [id, cv] of Object.entries(v.cities)) {
    const p = get(id); if (!p) continue;
    p.first = Math.min(p.first, cv.first); p.last = Math.max(p.last, cv.last); p.visits = Math.max(p.visits, cv.visits); p.nights = cv.nights;
    if (cv.visits > 0 || cv.nights > 0) addKind(p, 'viagem');
  }

  // estádios
  for (const e of Object.values(v.stadiums)) {
    const p = get(e.cityId); if (!p) continue;
    p.stadiums.push({ stadium: e.stadium, clubId: e.clubId, crest: e.clubId, visits: e.visits, w: e.w, d: e.d, l: e.l, first: e.first, last: e.last, rating: e.rating });
    touch(p, e.first); touch(p, e.last); addKind(p, 'estadio');
  }

  // passeios
  const perSpot = new Map<string, PlaceSpot>();
  for (const tv of tour.visits) {
    const sp = spotById(tv.spotId); if (!sp) continue;
    const p = get(sp.cityId); if (!p) continue;
    const key = tv.spotId;
    let e = perSpot.get(key);
    if (!e) { e = { spotId: sp.id, name: sp.name, emoji: sp.emoji, times: 0, last: 0, with: [], spent: 0 }; perSpot.set(key, e); p.spots.push(e); }
    e.times += 1; e.last = Math.max(e.last, tv.t); e.spent += sp.price * (1 + tv.with);
    for (const id of tv.ids ?? []) { const pe = s.people.find((x) => x.id === id); if (pe && !e.with.includes(shortName(pe))) e.with.push(shortName(pe)); }
    p.spent += sp.price * (1 + tv.with); touch(p, tv.t); addKind(p, 'passeio');
  }

  // hospedagens
  for (const st of s.stays ?? []) {
    if (st.status === 'cancelada') continue;
    const p = get(st.cityId); if (!p) continue;
    if (st.status === 'concluida' || st.status === 'ativa') { p.spent += st.total; touch(p, st.checkIn); addKind(p, 'viagem'); }
  }

  // viagens concluídas: chegada conta como visita e linhas no mapa
  const routes = new Map<string, MapRoute>();
  for (const b of s.bookings) {
    if (b.status !== 'concluida') continue;
    const o = b.option;
    const dest = get(o.toCity);
    if (dest) {
      dest.trips.push({ id: b.id, mode: o.mode, from: cityById(o.fromCity)?.name ?? o.fromCity, to: dest.name, at: b.actualArrive || b.boughtAt, price: b.price, km: o.distanceKm });
      dest.spent += b.price; touch(dest, b.actualArrive || b.boughtAt); addKind(dest, 'viagem');
    }
    get(o.fromCity);
    const key = `${[o.fromCity, o.toCity].sort().join('|')}|${o.mode}`;
    const r = routes.get(key);
    if (r) r.n += 1; else routes.set(key, { from: o.fromCity, to: o.toCity, mode: o.mode, n: 1, km: o.distanceKm });
  }

  // memórias e fotos (casadas pelo texto do lugar)
  const byName = new Map<string, string>();
  for (const c of CITIES) byName.set(norm(c.name), c.id);
  const byStadium = new Map<string, string>();
  for (const p of map.values()) for (const e of p.stadiums) byStadium.set(e.stadium, p.cityId);
  const photoIds = new Set((s.phone?.gallery ?? []).map((m) => m.id));
  const mems: StandMemory[] = ensureMemories(s);
  for (const m of mems) {
    const id = memoryCity(m, byName, byStadium); if (!id) continue;
    const p = get(id); if (!p) continue;
    p.memories.push({ id: m.id, title: m.title, art: m.art, t: m.t, category: m.category, photo: !!m.momentId && photoIds.has(m.momentId) });
    touch(p, m.t); addKind(p, 'memoria');
  }

  const list = [...map.values()].filter((p) => p.home || p.kinds.length > 0 || p.visits > 0);
  for (const p of list) { if (!isFinite(p.first)) p.first = p.last = s.now; if (p.visits === 0 && !p.home) p.visits = Math.max(1, p.trips.length); }
  return { places: list.sort((a, b) => b.last - a.last), routes: [...routes.values()] };
}

function addKind(p: MapPlace, k: PlaceKind) { if (!p.kinds.includes(k)) p.kinds.push(k); }

export function placeStats(s: GameState, places: MapPlace[]): MapStats {
  const countries = [...new Set(places.map((p) => p.country))];
  const brStates = [...new Set(places.filter((p) => p.country === 'Brasil' && p.state).map((p) => p.state))];
  const homeCity = cityById(s.character.homeCityId);
  let farthest: MapStats['farthest'];
  for (const p of places) { const km = Math.round(haversineKm(homeCity, cityById(p.cityId))); if (!farthest || km > farthest.km) farthest = { name: p.name, km }; }
  const km = s.bookings.filter((b) => b.status === 'concluida').reduce((a, b) => a + b.option.distanceKm, 0);
  return {
    places: places.length, countries, brStates,
    stadiums: places.reduce((a, p) => a + p.stadiums.length, 0),
    spots: places.reduce((a, p) => a + p.spots.length, 0),
    km, memories: places.reduce((a, p) => a + p.memories.length, 0), farthest,
    brStatesPct: Math.round((brStates.length / 27) * 100),
  };
}

/** Pins visíveis em cada filtro. */
export const matchesFilter = (p: MapPlace, f: PlaceFilter) => f === 'tudo' || p.kinds.includes(f) || (f === 'viagem' && p.home);

export const clubName = (id: string) => { try { return clubById(id)?.name ?? id; } catch { return id; } };
