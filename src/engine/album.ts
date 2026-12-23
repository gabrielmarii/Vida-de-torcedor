// Álbum do estádio: todas as fotos que você tira (jogos, viagens, selfies com ídolos),
// guardadas sem o limite da galeria do celular, com legenda, favoritas e filtros.
// Cada foto nasce em addMoment (phone.ts) e pode ir para a Fotorcida.
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { publishPost, ensurePhone } from './phone';
import { clamp, notify, R, uid } from './util';
import { venueOf } from './world';
import type { Fixture, GameState, Moment, MomentKind } from './types';

export type AlbumKind = MomentKind | 'idolo';
export interface AlbumPhoto {
  id: string;
  t: number;
  kind: AlbumKind;
  title: string;
  place: string;
  art: string;
  hue: number;
  quality: number;
  /** clube ligado à foto (jogo no estádio, ídolo) */
  clubId?: string;
  cityId?: string;
  fixtureId?: string;
  /** nome do ídolo da selfie */
  idol?: string;
  caption?: string;
  fav?: boolean;
  /** foto equivalente na galeria do celular */
  momentId?: string;
  posted?: boolean;
}
export interface AlbumCtx { clubId?: string; fixtureId?: string; idol?: string; kind?: AlbumKind }

const MAX_ALBUM = 2000;
interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export function ensureAlbum(s: GameState): AlbumPhoto[] {
  if (!Array.isArray(s.album)) {
    s.album = [];
    // save antigo: traz as fotos que ainda estão na galeria do celular
    for (const m of s.phone?.gallery ?? []) {
      s.album.push({ id: `al-${m.id}`, t: m.t, kind: m.kind, title: m.title, place: m.place, art: m.art, hue: m.hue, quality: m.quality, momentId: m.id, posted: m.posted });
    }
    s.album.sort((a, b) => b.t - a.t);
  }
  return s.album;
}

/** Guarda a foto no álbum (chamado por addMoment). */
export function albumAdd(s: GameState, m: Moment, ctx: AlbumCtx = {}) {
  const al = ensureAlbum(s);
  // ao criar o álbum agora, a galeria já trouxe esta foto
  const dup = al.findIndex((p) => p.momentId === m.id);
  if (dup >= 0) al.splice(dup, 1);
  al.unshift({
    id: `al-${m.id}`, t: m.t, kind: ctx.kind ?? m.kind, title: m.title, place: m.place, art: m.art, hue: m.hue, quality: m.quality,
    clubId: ctx.clubId, fixtureId: ctx.fixtureId, idol: ctx.idol, cityId: s.location?.cityId, momentId: m.id,
  });
  if (al.length > MAX_ALBUM) al.length = MAX_ALBUM;
}

/** Selfie com um ídolo na saída do estádio (só jogadores reais dos elencos do jogo). */
export function idolSelfie(s: GameState, f: Fixture, result: 'V' | 'E' | 'D'): AlbumPhoto | null {
  const my = s.character.clubId;
  const r = R(s);
  const final = !!f.stage;
  const p = 0.1 + s.fan.reputation / 500 + (result === 'V' ? 0.08 : 0) + (final ? 0.1 : 0);
  if (!r.chance(Math.min(0.5, p))) return null;
  const home = f.home === my || r.chance(0.8);
  const club = home ? my : f.home === my ? f.away : f.home;
  const squad = (s.league.squads[club] ?? []).slice().sort((a, b) => b.overall - a.overall).slice(0, 5);
  if (!squad.length) return null;
  const idol = r.pick(squad);
  const stadium = venueOf(f).stadium;
  const c = clubById(club);
  const title = `Selfie com ${idol.name}`;
  ensurePhone(s);
  s.phone.gallery.unshift({ id: uid(s, 'ph'), t: s.now, kind: 'selfie', title, place: stadium, art: '🤳', hue: 40, quality: 1.7, posted: false });
  if (s.phone.gallery.length > 40) s.phone.gallery.length = 40;
  albumAdd(s, s.phone.gallery[0], { clubId: club, fixtureId: f.id, idol: idol.name, kind: 'idolo' });
  s.needs.happiness = clamp(s.needs.happiness + 3);
  notify(s, 'Selfie com ídolo! 🤳', `${idol.name} (${c.short}) topou uma foto na saída do ${stadium}. Veja no Álbum do estádio.`, 'sucesso');
  return s.album![0];
}

export function setCaption(s: GameState, id: string, text: string): Res {
  const p = ensureAlbum(s).find((x) => x.id === id);
  if (!p) return fail('Foto não encontrada.');
  p.caption = text.trim().slice(0, 80) || undefined;
  return ok('Legenda salva.');
}

export function toggleFav(s: GameState, id: string): Res {
  const p = ensureAlbum(s).find((x) => x.id === id);
  if (!p) return fail('Foto não encontrada.');
  p.fav = !p.fav;
  return ok(p.fav ? 'Favoritada ⭐' : 'Tirada dos favoritos.');
}

export function deletePhoto(s: GameState, id: string): Res {
  const al = ensureAlbum(s);
  const i = al.findIndex((x) => x.id === id);
  if (i < 0) return fail('Foto não encontrada.');
  al.splice(i, 1);
  return ok('Foto apagada do álbum.');
}

/** Posta a foto do álbum na Fotorcida, usando a legenda escrita. */
export function postPhoto(s: GameState, id: string): Res {
  const p = ensureAlbum(s).find((x) => x.id === id);
  if (!p) return fail('Foto não encontrada.');
  if (p.posted) return fail('Você já postou essa foto.');
  ensurePhone(s);
  let m = p.momentId ? s.phone.gallery.find((x) => x.id === p.momentId) : undefined;
  if (m?.posted) { p.posted = true; return fail('Você já postou essa foto.'); }
  if (!m) {
    // a foto já saiu da galeria do celular: volta para poder postar
    m = { id: uid(s, 'ph'), t: p.t, kind: p.kind === 'idolo' ? 'selfie' : p.kind, title: p.title, place: p.place, art: p.art, hue: p.hue, quality: p.quality, posted: false };
    s.phone.gallery.unshift(m);
    p.momentId = m.id;
  }
  const res = publishPost(s, m.id, p.caption || p.title);
  if (res.ok) p.posted = true;
  return res;
}

export interface AlbumFilter { cat: 'todas' | 'fav' | 'estadio' | 'viagem' | 'idolo' | 'galera'; clubId?: string; cityId?: string }

export function filterAlbum(s: GameState, f: AlbumFilter): AlbumPhoto[] {
  return ensureAlbum(s).filter((p) => {
    if (f.cat === 'fav' && !p.fav) return false;
    if (f.cat === 'estadio' && p.kind !== 'estadio') return false;
    if (f.cat === 'viagem' && p.kind !== 'viagem' && p.kind !== 'turismo') return false;
    if (f.cat === 'idolo' && p.kind !== 'idolo') return false;
    if (f.cat === 'galera' && p.kind !== 'social' && p.kind !== 'resenha' && p.kind !== 'zoeira') return false;
    if (f.clubId && p.clubId !== f.clubId) return false;
    if (f.cityId && p.cityId !== f.cityId) return false;
    return true;
  }).sort((a, b) => b.t - a.t);
}

/** Clubes e cidades que aparecem nas fotos (para os filtros). */
export function albumFacets(s: GameState) {
  const al = ensureAlbum(s);
  const clubs = Array.from(new Set(al.map((p) => p.clubId).filter((x): x is string => !!x)));
  const cities = Array.from(new Set(al.map((p) => p.cityId).filter((x): x is string => !!x)));
  return { clubs: clubs.map((id) => ({ id, name: clubById(id).short })), cities: cities.map((id) => ({ id, name: cityById(id)?.name ?? id })) };
}
