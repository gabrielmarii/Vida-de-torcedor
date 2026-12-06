// Programas sociais (rolês): sair agora com alguém ou combinar pelo celular.
// Cada programa mexe com dinheiro, necessidades, afinidade e, às vezes, romance.

import { clubById } from '../data/clubs';
import { charge } from './finance';
import { meetPerson } from './social';
import { DAY, HOUR, MIN, WEEKDAYS, fmtTime, startOfDay, weekday } from './time';
import type { GameState, HangoutKind, MomentKind, Needs, Person } from './types';
import { R, clamp } from './util';
import { workWindowAt } from './work';
import { shortName, isFamilyRole } from './people';
import { acceptBonus, recordShared } from './friends';
import { roleEvent } from './friendsEvents';

export interface HangoutDef {
  id: HangoutKind;
  name: string;
  emoji: string;
  /** quanto VOCÊ gasta (sua parte) */
  cost: number;
  minutes: number;
  fx: Partial<Needs>;
  affinity: number;
  romance?: number;
  meet?: number; // chance de conhecer alguém novo
  desc: string;
  /** quem combina com o programa */
  who: 'amigos' | 'familia' | 'casal' | 'todos' | 'colegas';
  moment?: MomentKind;
  art: string;
  hue: number;
}

export const HANGOUTS: HangoutDef[] = [
  { id: 'bar', name: 'Bar com a galera', emoji: '🍻', cost: 80, minutes: 180, fx: { happiness: 7, stress: -9, health: -1 }, affinity: 8, meet: 0.25, desc: 'Cerveja, petisco e resenha de futebol.', who: 'todos', moment: 'social', art: '🍻', hue: 30 },
  { id: 'pelada', name: 'Pelada no society', emoji: '⚽', cost: 25, minutes: 120, fx: { health: 5, stress: -10, energy: -15, happiness: 6 }, affinity: 7, meet: 0.2, desc: 'Racha de quadra. Faz bem pra saúde (e pro ego, se fizer gol).', who: 'amigos', moment: 'social', art: '⚽', hue: 130 },
  { id: 'churrasco', name: 'Churrasco', emoji: '🍖', cost: 60, minutes: 300, fx: { happiness: 12, stress: -12, satiety: 50 }, affinity: 8, meet: 0.3, desc: 'Rateio da carne e da bebida, som e conversa até tarde.', who: 'todos', moment: 'social', art: '🍖', hue: 15 },
  { id: 'jogo-casa', name: 'Ver futebol em casa', emoji: '📺', cost: 40, minutes: 150, fx: { happiness: 6, stress: -6, satiety: 20 }, affinity: 6, desc: 'Pizza, sofá e os amigos secando o rival.', who: 'amigos', art: '📺', hue: 220 },
  { id: 'cinema', name: 'Cinema', emoji: '🎬', cost: 50, minutes: 180, fx: { happiness: 8, stress: -8 }, affinity: 5, romance: 6, desc: 'Filme e pipoca.', who: 'todos', art: '🎬', hue: 270 },
  { id: 'jantar', name: 'Jantar fora', emoji: '🍽️', cost: 110, minutes: 150, fx: { happiness: 8, satiety: 55, stress: -5 }, affinity: 6, romance: 10, desc: 'Restaurante caprichado. Ótimo para encontros.', who: 'casal', moment: 'selfie', art: '🍷', hue: 345 },
  { id: 'jogos', name: 'Noite de jogos', emoji: '🃏', cost: 30, minutes: 240, fx: { happiness: 7, stress: -8, sleep: -5 }, affinity: 6, desc: 'Baralho, videogame e muita zoeira.', who: 'amigos', art: '🃏', hue: 190 },
  { id: 'show', name: 'Show / balada', emoji: '🎤', cost: 140, minutes: 300, fx: { happiness: 12, stress: -10, energy: -20, sleep: -10 }, affinity: 7, romance: 6, meet: 0.4, desc: 'Noite longa. Dá pra conhecer muita gente.', who: 'todos', moment: 'selfie', art: '🎤', hue: 290 },
  { id: 'karaoke', name: 'Karaokê', emoji: '🎙️', cost: 60, minutes: 180, fx: { happiness: 9, stress: -9 }, affinity: 7, meet: 0.15, desc: 'Desafinar hino do clube vale ponto extra.', who: 'amigos', art: '🎙️', hue: 310 },
  { id: 'happy-hour', name: 'Happy hour da firma', emoji: '🍺', cost: 60, minutes: 150, fx: { happiness: 5, stress: -8 }, affinity: 6, desc: 'Depois do expediente com os colegas. Ajuda no clima do trabalho.', who: 'colegas', art: '🍺', hue: 40 },
  { id: 'almoco-familia', name: 'Almoço em família', emoji: '🍝', cost: 0, minutes: 180, fx: { happiness: 6, satiety: 45 }, affinity: 8, desc: 'Comida de mãe e discussão sobre futebol.', who: 'familia', moment: 'selfie', art: '🍝', hue: 20 },
  { id: 'parque', name: 'Passeio no parque', emoji: '🌳', cost: 0, minutes: 120, fx: { happiness: 5, stress: -7, health: 2 }, affinity: 5, romance: 5, desc: 'De graça e tranquilo.', who: 'todos', art: '🌳', hue: 110 },
  { id: 'aniversario', name: 'Festa de aniversário', emoji: '🎂', cost: 70, minutes: 240, fx: { happiness: 9, stress: -6, satiety: 30 }, affinity: 12, meet: 0.3, desc: 'Leve um presente!', who: 'todos', moment: 'social', art: '🎂', hue: 330 },
  { id: 'sitio', name: 'Dia no sítio', emoji: '🎣', cost: 120, minutes: 480, fx: { happiness: 14, stress: -16, satiety: 40, energy: -10 }, affinity: 12, meet: 0.12, desc: 'Pescaria, churrasco e violão o dia todo. O rolê que mais aproxima a galera.', who: 'amigos', moment: 'social', art: '🎣', hue: 140 },
  { id: 'videogame', name: 'Torneio de videogame', emoji: '🎮', cost: 30, minutes: 180, fx: { happiness: 7, stress: -8, sleep: -4 }, affinity: 6, desc: 'Campeonato valendo a taça de papelão. Rivalidade garantida.', who: 'amigos', art: '🎮', hue: 250 },
  { id: 'boliche', name: 'Boliche', emoji: '🎳', cost: 70, minutes: 150, fx: { happiness: 7, stress: -8 }, affinity: 6, romance: 4, desc: 'Strike, zoeira e pizza no intervalo.', who: 'todos', moment: 'social', art: '🎳', hue: 20 },
  { id: 'viagem-jogo', name: 'Viagem para o jogo', emoji: '🚌', cost: 0, minutes: 0, fx: {}, affinity: 10, desc: 'Combinar de seguir o time fora de casa.', who: 'amigos', art: '🏟️', hue: 0 },
];

export const hangoutById = (id: string) => HANGOUTS.find((h) => h.id === id)!;

/** Programas que podem ser feitos na hora (a viagem é combinada pela aba Viagens). */
export const NOW_HANGOUTS = HANGOUTS.filter((h) => h.id !== 'viagem-jogo' && h.id !== 'aniversario');

export function overlapsWork(s: GameState, start: number, minutes: number) {
  for (let m = 0; m < minutes; m += 15) if (workWindowAt(s, start + m * MIN)) return true;
  return false;
}

/** Horários sugeridos para combinar um programa. */
export function whenOptions(s: GameState): { label: string; t: number }[] {
  const today = startOfDay(s.now);
  const out: { label: string; t: number }[] = [];
  const add = (label: string, t: number) => { if (t > s.now + 30 * MIN && !out.some((o) => o.t === t)) out.push({ label, t }); };
  add(`Hoje ${fmtTime(today + 20 * HOUR)}`, today + 20 * HOUR);
  add(`Amanhã ${fmtTime(today + DAY + 20 * HOUR)}`, today + DAY + 20 * HOUR);
  for (let d = 1; d <= 7; d++) {
    const day = today + d * DAY;
    const wd = weekday(day);
    if (wd === 6) add(`${WEEKDAYS[wd]} ${fmtTime(day + 15 * HOUR)}`, day + 15 * HOUR);
    if (wd === 0) add(`${WEEKDAYS[wd]} ${fmtTime(day + 12 * HOUR)}`, day + 12 * HOUR);
    if (wd === 5) add(`${WEEKDAYS[wd]} ${fmtTime(day + 21 * HOUR)}`, day + 21 * HOUR);
  }
  return out.slice(0, 5);
}

/** Chance de alguém topar um convite seu. */
export function acceptChance(s: GameState, p: Person, kind: HangoutKind) {
  let c = 0.25 + p.affinity / 130;
  if (p.role === 'parceiro') c += 0.25;
  if (isFamilyRole(p.role)) c += kind === 'almoco-familia' ? 0.35 : 0.05;
  if (p.role === 'rival') c -= 0.2;
  if ((kind === 'jogo-casa' || kind === 'pelada') && p.clubId === s.character.clubId) c += 0.1;
  c += acceptBonus(s, p);
  return Math.max(0.05, Math.min(0.95, c));
}

/**
 * Aplica os efeitos de um programa (dinheiro, necessidades, afinidade, romance).
 * Não mexe no relógio: quem chama decide se é agora ou um compromisso agendado.
 */
export function applyHangout(s: GameState, kind: HangoutKind, personIds: string[]): { ok: boolean; msg: string; met?: Person | null } {
  const h = hangoutById(kind);
  if (h.cost) {
    const res = charge(s, h.cost, 'lazer', `${h.name}${personIds.length ? ` com ${nameList(s, personIds)}` : ''}`);
    if (!res.ok) {
      const res2 = charge(s, h.cost, 'lazer', h.name, { type: 'credito', installments: 1 });
      if (!res2.ok) return { ok: false, msg: res.error ?? 'Sem dinheiro.' };
    }
  }
  const r = R(s);
  for (const [k, v] of Object.entries(h.fx)) {
    const key = k as keyof Needs;
    s.needs[key] = clamp(s.needs[key] + (v as number));
  }
  // programas com muita gente rendem um pouco mais de alegria
  s.needs.happiness = clamp(s.needs.happiness + Math.min(4, personIds.length));
  const partnerId = s.relationship.partnerId;
  for (const id of personIds) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    p.affinity = clamp(p.affinity + h.affinity * (personIds.length > 3 ? 0.8 : 1));
    p.lastContact = s.now;
    if (h.romance && (p.id === partnerId || p.romance > 0)) p.romance = clamp(p.romance + h.romance + r.int(0, 4));
  }
  recordShared(s, personIds, 'role', h.affinity * 0.55 * (personIds.length > 3 ? 0.8 : 1));
  if (personIds.length) roleEvent(s, kind, personIds);
  let met: Person | null = null;
  if (h.meet && r.chance(h.meet)) met = meetPerson(s, h.id === 'show' ? 'app' : h.id === 'pelada' ? 'academia' : 'bar');
  return { ok: true, msg: `${h.emoji} ${h.name}${personIds.length ? ` com ${nameList(s, personIds)}` : ''}!${met ? ` Você conheceu ${met.name} (${clubById(met.clubId).short}).` : ''}`, met };
}

export function nameList(s: GameState, ids: string[]) {
  const names = ids.map((id) => shortName(s.people.find((p) => p.id === id))).filter(Boolean) as string[];
  if (names.length <= 2) return names.join(' e ');
  return `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`;
}
