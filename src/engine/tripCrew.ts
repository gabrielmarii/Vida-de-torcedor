// Viagem com amigos: convite pelo Resenha (cada um decide pela agenda, grana, amizade e aviso),
// clima durante a viagem (conversas, perrengues, fotos) e memória da turma no fim.

import { cityById } from '../data/cities';
import { isRival } from '../data/clubs';
import { isFriendly, friendLevel, acceptBonus, ensureFriends, peekBond, recordShared, bondGain, addLog } from './friends';
import { busy } from './tourCrew';
import { isFamily, shortName } from './people';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { recordMemory, clubHue } from './memories';
import { tripEvent } from './friendsEvents';
import { DAY, dayKey } from './time';
import type { GameState, Person } from './types';
import { R, clamp, brl } from './util';

export interface TripCtx {
  /** ida (ts) e volta (ts, opcional) */
  start: number;
  end?: number | null;
  cityId: string;
  /** custo estimado por pessoa */
  perHead: number;
  /** a galera racha (true) ou você paga (false) */
  split: boolean;
  fixtureId?: string | null;
}

export type Appetite = 'topa' | 'talvez' | 'dificil';
export interface TripCandidate { p: Person; chance: number; appetite: Appetite; reason: string; level: number; already: boolean }

const fN = (p: Person) => shortName(p) ?? p.name;

/** Quem pode ser chamado: família, parceiro(a) e amigos (não crianças nem rivais declarados). */
function eligible(p: Person): boolean {
  if (p.role === 'filho' || (p.role as string) === 'rival') return false;
  return isFriendly(p) || isFamily(p) || p.role === 'parceiro';
}

export function tripOdds(s: GameState, p: Person, c: TripCtx): { chance: number; reason: string; already: boolean } {
  const already = !!(c.fixtureId && ensureFriends(s).crews[c.fixtureId]?.includes(p.id));
  if (already) return { chance: 0.95, reason: 'já topou', already };
  let ch = 0.3 + p.affinity / 230;
  const why: [number, string][] = [];
  if (isFriendly(p)) ch += (friendLevel(s, p) - 1) * 0.07 + acceptBonus(s, p);
  if (p.role === 'parceiro') ch += 0.3;
  const b = peekBond(s, p);
  ch -= b.grudge / 160;
  const lead = (c.start - s.now) / DAY;
  if (lead < 2) { ch -= 0.2; why.push([0.2, 'em cima da hora, não consigo me organizar']); }
  else if (lead >= 7) ch += 0.08;
  const end = c.end ?? c.start;
  const days = Math.max(1, Math.round((end - c.start) / DAY) + 1);
  let work = 0;
  for (let d = 0; d < Math.min(days, 7); d++) if (busy(p, c.start + d * DAY + 12 * 3600_000)) work++;
  if (work) { const pen = Math.min(0.3, work * 0.09 * (isFamily(p) ? 0.6 : 1)); ch -= pen; why.push([pen, 'não consigo folgar do trabalho nesses dias']); }
  if (days >= 5) { ch -= 0.08; why.push([0.08, 'é muito tempo fora']); }
  if (c.split) {
    const pen = c.perHead >= 2000 ? 0.22 : c.perHead >= 1000 ? 0.14 : c.perHead >= 500 ? 0.06 : 0;
    if (pen) { ch -= pen; why.push([pen, `${brl(c.perHead)} pesa no bolso`]); }
  } else ch += 0.12;
  if (c.fixtureId) {
    if (p.clubId === s.character.clubId) ch += 0.1;
    else if (p.clubId && isRival(p.clubId, s.character.clubId)) { ch -= 0.28; why.push([0.28, 'viajar pra ver o time do outro lado? Tô fora 😂']); }
  }
  if (p.role === 'mae' || p.role === 'pai' || p.role === 'avo') { if (days >= 3) ch -= 0.05; }
  why.sort((a, x) => x[0] - a[0]);
  return { chance: clamp(ch, 0.04, 0.95), reason: why[0]?.[1] ?? 'não vai dar dessa vez', already };
}

export function tripCandidates(s: GameState, c: TripCtx): TripCandidate[] {
  const out: TripCandidate[] = [];
  for (const p of s.people) {
    if (!eligible(p)) continue;
    const o = tripOdds(s, p, c);
    out.push({ p, chance: o.chance, reason: o.reason, already: o.already, level: isFriendly(p) ? friendLevel(s, p) : 0, appetite: o.chance >= 0.65 ? 'topa' : o.chance >= 0.38 ? 'talvez' : 'dificil' });
  }
  return out.sort((a, b) => (b.p.role === 'parceiro' ? 1000 : 0) + b.chance * 100 - ((a.p.role === 'parceiro' ? 1000 : 0) + a.chance * 100));
}

const INVITE = [
  'Vou viajar pra {c} dia {d}. Bora comigo?? 🧳',
  'Tô montando uma viagem pra {c} ({d}). Vem?',
  'Bora pra {c}? Sai dia {d}. Vai ser inesquecível 😎',
];
const YES = ['Bora!! Já tô arrumando a mala 🧳', 'Fechado! Me manda os horários 🙌', 'Tô dentro, vai ser lenda 🔥', 'Já pedi folga, conta comigo!'];

export interface TripInviteResult { yes: string[]; no: string[]; lines: string[] }

/** Chama a galera pelo Resenha: cada um responde na hora. */
export function inviteTripCrew(s: GameState, ids: string[], c: TripCtx): TripInviteResult {
  ensurePhone(s);
  const r = R(s);
  const res: TripInviteResult = { yes: [], no: [], lines: [] };
  const city = cityById(c.cityId).name;
  const date = new Date(c.start).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const chat = chatForPerson(s, id);
    p.lastContact = s.now;
    const o = tripOdds(s, p, c);
    pushMsg(s, chat, 'me', r.pick(INVITE).replace('{c}', city).replace('{d}', date) + (c.split ? ' A gente racha os custos.' : ' Eu banco!'));
    if (r.chance(o.chance)) {
      res.yes.push(id);
      pushMsg(s, chat, id, r.pick(YES));
      if (c.fixtureId) { const cr = (ensureFriends(s).crews[c.fixtureId] ??= []); if (!cr.includes(id)) cr.push(id); }
    } else {
      res.no.push(id);
      pushMsg(s, chat, id, `Queria muito, mas ${o.reason} 😕 Me chama da próxima!`);
      res.lines.push(`${fN(p)}: ${o.reason}`);
    }
  }
  return res;
}

// ---------- Clima durante a viagem ----------

const BANTER = [
  'Esse lugar é muito bom, valeu por me chamar! 🙌',
  'Mano, a gente precisa repetir essa viagem todo ano 😂',
  'Já postei a foto de hoje, ficou linda 📸',
  'Alguém lembra onde a gente vai jantar hoje? 🍽️',
  'Cansei de tanto andar, mas tá valendo cada passo 😅',
  'Vou lembrar dessa viagem pra sempre! ❤️',
];

/** Rodada diária: conversa da galera e, às vezes, um acontecimento; fecha a memória no fim. */
export function tripCrewDaily(s: GameState) {
  for (const b of s.bookings) {
    if (!b.companions.length || b.status !== 'concluida') continue;
    if (b.option.toCity === s.character.homeCityId) continue;
    const since = (s.now - b.option.arrive) / DAY;
    if (since < 0.5 || since > 4.5) continue;
    const key = 'tc-d-' + b.id + '-' + dayKey(s.now);
    if (s.counters[key]) continue;
    s.counters[key] = 1;
    const r = R(s);
    const ids = b.companions.filter((id) => s.people.some((p) => p.id === id));
    if (!ids.length) continue;
    const city = cityById(b.option.toCity).name;
    ensurePhone(s);
    const who = r.pick(ids);
    pushMsg(s, chatForPerson(s, who), who, r.pick(BANTER));
    const nEv = s.counters['tc-ev-' + b.id] ?? 0;
    if (nEv < 2 && r.chance(0.35)) { s.counters['tc-ev-' + b.id] = nEv + 1; tripEvent(s, ids, city); }
    if (since >= 2.5 && !s.counters['tc-mem-' + b.id]) {
      s.counters['tc-mem-' + b.id] = 1;
      recordShared(s, ids, 'viagem', 4);
      const names = ids.map((id) => fN(s.people.find((p) => p.id === id)!)).slice(0, 3).join(', ');
      recordMemory(s, { key: `turma:${b.id}`, category: 'viagem', art: '🧳', title: `Viagem com a turma: ${city}`, desc: `${city} com ${names}${ids.length > 3 ? ' e mais gente' : ''}.`, place: city, hue: clubHue(s), details: [{ label: 'Quem foi', value: names }, { label: 'Destino', value: city }] });
      for (const id of ids) { const p = s.people.find((x) => x.id === id); if (p) bondGain(s, p, 1.5); }
      addLog(s, '🧳', `Viagem com a turma em ${city}.`, ids[0]);
    }
  }
}
