// Cidade viva: traduz o estado do jogo em lugares tocáveis no mapa (só leitura, não muda o save).
import { cityById } from '../data/cities';
import { clubById } from '../data/clubs';
import { BOTECO } from '../data/boteco';
import { botecoOpenAt, matchPromo } from './boteco';
import { cookableMeals, hungerLabel } from './food';
import { liveFixture } from './live';
import { matchDayFixture, planOf } from './matchDay';
import { describeNow } from './narration';
import { HOUR, fmtTime, minuteOfDay, startOfDay } from './time';
import { brl } from './util';
import { isOffDay, shiftOn, workWindowAt } from './work';
import { venueOf } from './world';
import type { Fixture, GameState } from './types';

export type PlaceId = 'casa' | 'trabalho' | 'boteco' | 'mercado' | 'estadio' | 'praca';
export type CityLight = 'dia' | 'tarde' | 'noite' | 'jogo';

export interface CityPlace {
  id: PlaceId;
  name: string;
  emoji: string;
  /** o que está acontecendo ali agora, em poucas palavras */
  status: string;
  tone: '' | 'good' | 'warn' | 'bad';
  /** chama atenção no mapa (pulsa) */
  hot: boolean;
}

/** Jogo de hoje do seu time em casa: acende o estádio do mapa. */
export function homeMatchToday(s: GameState): Fixture | null {
  const f = matchDayFixture(s);
  return f && f.home === s.character.clubId && startOfDay(f.kickoff) === startOfDay(s.now) ? f : null;
}

export function cityLight(s: GameState): CityLight {
  const h = minuteOfDay(s.now) / 60;
  if (h >= 6 && h < 16.5) return 'dia';
  if (h >= 16.5 && h < 18.5) return 'tarde';
  const f = homeMatchToday(s);
  return f && Math.abs(s.now - f.kickoff) < 5 * HOUR ? 'jogo' : 'noite';
}

/** Onde o personagem está no mapa; null quando está fora da cidade ou viajando. */
export function whereInCity(s: GameState): PlaceId | null {
  if (s.location.transit) return null;
  const live = liveFixture(s);
  const how = live ? s.matchLog.find((e) => e.fixtureId === live.id)?.how : undefined;
  if (how === 'estadio') return 'estadio';
  if (s.location.cityId !== s.character.homeCityId) return null;
  if (how === 'bar') return 'boteco';
  const f = matchDayFixture(s);
  const p = f && planOf(s, f.id);
  if (p && p.watch === 'estadio' && (p.stage === 'fila' || p.stage === 'arquibancada' || p.stage === 'jogo')) return 'estadio';
  const k = describeNow(s).kind;
  if (k === 'trabalho') return 'trabalho';
  const label = s.activity && s.activity.until > s.now ? s.activity.label.toLowerCase() : '';
  if (label.includes('boteco') || k === 'bar-jogo') return 'boteco';
  if (label.includes('mercado')) return 'mercado';
  if (k === 'social' || k === 'lazer') return 'praca';
  return 'casa';
}

export function cityPlaces(s: GameState): CityPlace[] {
  const day = startOfDay(s.now);
  const out: CityPlace[] = [];

  const hunger = hungerLabel(s.needs.satiety);
  const tired = s.needs.energy < 30;
  const starving = s.needs.satiety < 30;
  out.push({ id: 'casa', name: 'Sua casa', emoji: '🏠', status: tired ? 'Você precisa dormir' : starving ? hunger.label : `Energia ${Math.round(s.needs.energy)}%`, tone: tired || starving ? 'warn' : '', hot: tired || starving });

  const j = s.job;
  const shift = j ? shiftOn(j, day) : null;
  const working = !!workWindowAt(s, s.now);
  out.push({
    id: 'trabalho', name: j ? j.company : 'Trabalho', emoji: '💼', hot: !j,
    status: !j ? 'Procure uma vaga' : working ? 'Em expediente' : !shift || isOffDay(j, day) ? 'Folga hoje' : s.now < shift[0] ? `Entra às ${fmtTime(shift[0])}` : 'Expediente encerrado',
    tone: !j ? 'warn' : working ? 'good' : '',
  });

  const open = botecoOpenAt(s.now);
  const promo = open ? matchPromo(s) : null;
  out.push({ id: 'boteco', name: 'Boteco do Valdir', emoji: '🍻', status: promo ? 'Promoção de jogo!' : open ? 'Aberto' : `Abre às ${BOTECO.open}h`, tone: open ? 'good' : '', hot: !!promo });

  const meals = cookableMeals(s);
  out.push({ id: 'mercado', name: 'Mercado', emoji: '🛒', status: meals < 1 ? 'Sua geladeira está vazia' : meals === 1 ? 'Só mais 1 refeição em casa' : `${meals} refeições em casa`, tone: meals < 2 ? 'warn' : '', hot: meals < 1 });

  const f = matchDayFixture(s);
  const club = clubById(s.character.clubId);
  const home = homeMatchToday(s);
  const live = liveFixture(s);
  out.push({
    id: 'estadio', name: club.stadium, emoji: '🏟️', hot: !!live || !!home,
    status: live ? 'Bola rolando!' : home ? `Hoje, ${fmtTime(home.kickoff)}` : f ? `${clubById(f.home).short} x ${clubById(f.away).short} em breve` : club.cityId === s.character.homeCityId ? 'Sem jogo por perto' : `Fica em ${cityById(club.cityId).name}`,
    tone: live || home ? 'good' : '',
  });

  const invites = (s.phone?.invites ?? []).filter((i) => i.status === 'pendente' && i.start > s.now).length;
  out.push({ id: 'praca', name: 'Praça', emoji: '🌳', status: invites ? `${invites} convite(s) da galera` : 'Encontre a galera', tone: invites ? 'good' : '', hot: invites > 0 });
  return out;
}

export type CineId = 'chegada' | 'hino' | 'gol' | 'festa';
export interface CineText { kicker: string; title: string; line: string }

/** Texto de cada cena, sempre com os dados reais da partida. */
export function cineText(s: GameState, f: Fixture, id: CineId, goal?: { text: string; score: [number, number] }): CineText {
  const h = clubById(f.home), a = clubById(f.away);
  const v = venueOf(f);
  const friends = (planOf(s, f.id)?.withIds ?? []).map((x) => s.people.find((p) => p.id === x)?.name.split(' ')[0]).filter(Boolean) as string[];
  const withWho = friends.length ? `Você, ${friends.slice(0, 2).join(' e ')}${friends.length > 2 ? ` e mais ${friends.length - 2}` : ''}` : 'Você';
  const vs = `${h.name} x ${a.name}`;
  if (id === 'chegada') return { kicker: `${fmtTime(s.now)} • ${cityById(v.cityId).name}`, title: v.stadium, line: `${withWho} no meio da multidão. Hoje tem ${vs}.` };
  if (id === 'hino') return { kicker: vs, title: 'Silêncio. É o hino.', line: friends.length ? `Mão no peito, ${friends[0]} do seu lado. Falta pouco.` : 'Mão no peito, cachecol no alto. Falta pouco.' };
  if (id === 'gol') return { kicker: goal ? `${h.short} ${goal.score[0]} x ${goal.score[1]} ${a.short}` : vs, title: 'GOOOOOL!', line: goal?.text ?? '' };
  const spent = s.tickets.find((t) => t.fixtureId === f.id)?.price;
  return { kicker: `${h.short} ${f.hg} x ${f.ag} ${a.short}`, title: 'A rua é nossa', line: spent ? `Valeu cada centavo dos ${brl(spent)} do ingresso.` : 'Ninguém quer ir embora hoje.' };
}
