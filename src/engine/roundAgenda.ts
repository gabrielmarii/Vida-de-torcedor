// Agenda de rodada: alarmes e notificações dos jogos (seu time, jogos marcados na TV, mata-matas),
// lembretes de ingresso, viagem e compromissos. Tudo integrado ao calendário e ao celular.
// Os avisos viram notificações do jogo (sino do topo) no horário certo, inclusive durante o salto de tempo.
import { scanList } from './scan';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { compLabel } from './league';
import { venueOf } from './world';
import { bookingLabel } from './travel';
import { DAY, HOUR, MIN, fmtTime, fmtWeekdayDate } from './time';
import type { Fixture, GameState, Notification } from './types';
import { notify } from './util';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });

export type AlarmCat = 'meu-jogo' | 'mata-mata' | 'tv' | 'ingresso' | 'viagem' | 'compromisso';

export const CATS: { id: AlarmCat; label: string; emoji: string; desc: string }[] = [
  { id: 'meu-jogo', label: 'Jogos do meu time', emoji: '⚽', desc: 'Todo jogo do seu clube, em qualquer campeonato.' },
  { id: 'mata-mata', label: 'Mata-matas e finais', emoji: '🏆', desc: 'Jogos decisivos do seu time (têm prioridade).' },
  { id: 'tv', label: 'Jogos marcados', emoji: '📺', desc: 'Jogos de outros times que você marcou com o sino.' },
  { id: 'ingresso', label: 'Ingresso', emoji: '🎟️', desc: 'Hora de sair para o estádio quando você tem ingresso.' },
  { id: 'viagem', label: 'Viagem', emoji: '🧳', desc: 'Embarque e check-in das suas viagens.' },
  { id: 'compromisso', label: 'Compromissos', emoji: '📅', desc: 'Consultas, rolês, passeios e o que está na agenda.' },
];

/** antecedências disponíveis, em minutos */
export const LEADS: { min: number; label: string }[] = [
  { min: 1440, label: '1 dia' }, { min: 180, label: '3 h' }, { min: 60, label: '1 h' }, { min: 30, label: '30 min' }, { min: 10, label: '10 min' },
];

export interface AlarmsState {
  on: boolean;
  cats: Record<AlarmCat, boolean>;
  leads: Record<AlarmCat, number[]>;
  /** jogos de outros times marcados com o sino */
  pins: string[];
  /** alarmes silenciados por jogo/compromisso (chave do alvo) */
  muted: string[];
  /** alarmes já disparados: chave → quando */
  fired: Record<string, number>;
  /** cache de desempenho: próximo horário em que algum alarme pode tocar, hora da última varredura e assinatura dos dados */
  wake?: number;
  scanHour?: number;
  sig?: number;
}

export const DEFAULT_LEADS: Record<AlarmCat, number[]> = {
  'meu-jogo': [1440, 60], 'mata-mata': [1440, 180, 30], tv: [30], ingresso: [180], viagem: [180], compromisso: [60],
};

const fresh = (): AlarmsState => ({
  on: true, cats: { 'meu-jogo': true, 'mata-mata': true, tv: true, ingresso: true, viagem: true, compromisso: true },
  leads: JSON.parse(JSON.stringify(DEFAULT_LEADS)), pins: [], muted: [], fired: {},
});
/** Leitura sem mexer no estado (seguro para a tela, que recebe o estado congelado). */
export const peekAlarms = (s: GameState): AlarmsState => s.alarms ?? fresh();
export function ensureAlarms(s: GameState): AlarmsState {
  if (!s.alarms) s.alarms = fresh();
  return s.alarms;
}

export interface Target { key: string; cat: AlarmCat; at: number; title: string; body: string; kind: Notification['kind']; fixtureId?: string }

const leadLabel = (m: number) => (m >= 1440 ? `${Math.round(m / 1440)} dia` : m >= 60 ? `${Math.round(m / 60)} h` : `${m} min`);
const whenLabel = (at: number) => `${fmtWeekdayDate(at)} às ${fmtTime(at)}`;

export const isKnockout = (f: Fixture) => !!f.stage;

function gameBody(s: GameState, f: Fixture, extra = '') {
  const tv = f.broadcast?.length ? ` • TV: ${f.broadcast.slice(0, 3).join(', ')}` : '';
  const far = s.location.transit ? ' • você está em viagem' : '';
  return `${compLabel(f, true)} • ${venueOf(f).stadium}${tv}${extra}${far}`;
}

/** Tudo que pode tocar alarme entre from e to (inclusive o que ainda vai tocar). */
export function targets(s: GameState, from: number, to: number): Target[] {
  const out: Target[] = [];
  const my = s.character.clubId;
  const seen = new Set<string>();
  scanList(s.league.fixtures, (f) => !f.played && f.kickoff > from && f.kickoff <= to, (f) => {
    if (f.played || f.kickoff <= from || f.kickoff > to) return;
    const mine = f.home === my || f.away === my;
    const pinned = s.alarms?.pins.includes(f.id) || s.tvPicks?.includes(f.id);
    const label = `${clubById(f.home).short} x ${clubById(f.away).short}`;
    if (mine) {
      const ko = isKnockout(f);
      out.push({ key: `f:${f.id}`, cat: ko ? 'mata-mata' : 'meu-jogo', at: f.kickoff, title: `${ko ? '🏆' : '⚽'} ${label}`, body: gameBody(s, f), kind: 'jogo', fixtureId: f.id });
      seen.add(f.id);
    } else if (pinned && !seen.has(f.id)) {
      out.push({ key: `f:${f.id}`, cat: 'tv', at: f.kickoff, title: `📺 ${label}`, body: gameBody(s, f), kind: 'jogo', fixtureId: f.id });
    }
  });
  for (const t of s.tickets) {
    if (t.status !== 'valido') continue;
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f || f.played || f.kickoff <= from || f.kickoff > to) continue;
    out.push({ key: `t:${t.id}`, cat: 'ingresso', at: f.kickoff, title: `🎟️ Ingresso: ${clubById(f.home).short} x ${clubById(f.away).short}`, body: `Hora de ir para ${venueOf(f).stadium} (${cityById(venueOf(f).cityId).name}). Leve o ingresso e chegue cedo.`, kind: 'jogo', fixtureId: f.id });
  }
  for (const b of s.bookings) {
    if (b.status !== 'confirmada' || b.option.depart <= from || b.option.depart > to) continue;
    out.push({ key: `b:${b.id}`, cat: 'viagem', at: b.option.depart, title: `🧳 Viagem: ${bookingLabel(b)}`, body: b.checkedIn ? 'Check-in feito. Vá para o embarque.' : 'Falta o check-in! Faça agora na Carteira.', kind: 'viagem' });
  }
  for (const c of s.commitments) {
    if (c.done || c.start <= from || c.start > to) continue;
    out.push({ key: `c:${c.id}`, cat: 'compromisso', at: c.start, title: `📅 ${c.title}`, body: `${cityById(c.cityId).name} • ${whenLabel(c.start)}`, kind: 'info' });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Próximos alarmes (cada antecedência vira uma linha), em ordem de horário. */
export function upcomingAlarms(s: GameState, limit = 8, horizon = 14 * DAY): { key: string; fireAt: number; lead: number; target: Target }[] {
  const al = peekAlarms(s);
  if (!al.on) return [];
  const rows: { key: string; fireAt: number; lead: number; target: Target }[] = [];
  for (const t of targets(s, s.now, s.now + horizon)) {
    if (!al.cats[t.cat] || al.muted.includes(t.key)) continue;
    for (const lead of al.leads[t.cat]) {
      const fireAt = t.at - lead * MIN;
      if (fireAt <= s.now || al.fired[`${t.key}@${lead}`]) continue;
      rows.push({ key: `${t.key}@${lead}`, fireAt, lead, target: t });
    }
  }
  return rows.sort((a, b) => a.fireAt - b.fireAt).slice(0, limit);
}

/** Dispara os alarmes que caem entre t0 e t1 (chamado a cada passo da simulação). */
export function alarmsStep(s: GameState, t0: number, t1: number) {
  const al = ensureAlarms(s);
  if (!al.on) return;
  // varredura barata: só olha os jogos de novo a cada hora, quando algo novo entra ou perto do próximo alarme
  const hour = Math.floor(t1 / HOUR);
  const sig = s.commitments.length + s.tickets.length * 7 + s.bookings.length * 31 + al.pins.length * 101 + al.muted.length * 13;
  if (al.wake !== undefined && al.scanHour === hour && al.sig === sig && t1 < al.wake) return;
  let wake = t1 + 2 * HOUR;
  const maxLead = 1440;
  for (const t of targets(s, t0, t1 + maxLead * MIN)) {
    if (!al.cats[t.cat] || al.muted.includes(t.key)) continue;
    for (const lead of al.leads[t.cat]) {
      const fireAt = t.at - lead * MIN;
      const id = `${t.key}@${lead}`;
      if (al.fired[id]) continue;
      if (fireAt > t1) { if (fireAt < wake) wake = fireAt; continue; }
      if (fireAt <= t0) continue;
      al.fired[id] = s.now;
      notify(s, `⏰ Em ${leadLabel(lead)}: ${t.title}`, `${whenLabel(t.at)} • ${t.body}`, t.kind);
    }
  }
  al.wake = wake;
  al.scanHour = hour;
  al.sig = sig;
}

export function alarmsDaily(s: GameState) {
  const al = s.alarms;
  if (!al) return;
  for (const k of Object.keys(al.fired)) if (al.fired[k] < s.now - 14 * DAY) delete al.fired[k];
  al.pins = al.pins.filter((id) => s.league.fixtures.some((f) => f.id === id && !f.played));
  al.muted = al.muted.filter((key) => {
    if (key.startsWith('f:')) return s.league.fixtures.some((f) => f.id === key.slice(2) && !f.played);
    return true;
  });
  if (al.muted.length > 60) al.muted.splice(0, al.muted.length - 60);
}

// ---------- Ações ----------

export function setAlarmsOn(s: GameState, on: boolean): Res {
  ensureAlarms(s).on = on;
  return ok(on ? '🔔 Alarmes ligados.' : '🔕 Alarmes desligados.');
}

export function toggleCat(s: GameState, cat: AlarmCat): Res {
  const al = ensureAlarms(s);
  al.cats[cat] = !al.cats[cat];
  return ok(`${CATS.find((c) => c.id === cat)!.label}: ${al.cats[cat] ? 'ligado' : 'desligado'}.`);
}

export function toggleLead(s: GameState, cat: AlarmCat, min: number): Res {
  const al = ensureAlarms(s);
  const cur = al.leads[cat];
  al.leads[cat] = cur.includes(min) ? cur.filter((m) => m !== min) : [...cur, min].sort((a, b) => b - a);
  return ok(al.leads[cat].length ? `Avisa com ${al.leads[cat].map(leadLabel).join(', ')} de antecedência.` : 'Sem antecedência: nenhum aviso dessa categoria.');
}

export function resetLeads(s: GameState): Res {
  ensureAlarms(s).leads = JSON.parse(JSON.stringify(DEFAULT_LEADS));
  return ok('Antecedências voltaram ao padrão.');
}

/** Sino de um jogo: de outro time vira "marcado"; do seu time silencia/religa o alarme. */
export function toggleGameBell(s: GameState, fixtureId: string): Res {
  const al = ensureAlarms(s);
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f || f.played) return { ok: false, msg: 'Esse jogo já passou.' };
  const mine = f.home === s.character.clubId || f.away === s.character.clubId;
  const label = `${clubById(f.home).short} x ${clubById(f.away).short}`;
  if (mine) {
    const key = `f:${f.id}`;
    const muted = al.muted.includes(key);
    al.muted = muted ? al.muted.filter((k) => k !== key) : [...al.muted, key];
    return ok(muted ? `🔔 Alarme de ${label} ligado.` : `🔕 Alarme de ${label} silenciado.`);
  }
  const on = al.pins.includes(f.id);
  al.pins = on ? al.pins.filter((x) => x !== f.id) : [...al.pins, f.id];
  return ok(on ? `Sino de ${label} desligado.` : `🔔 ${label} marcado: aviso ${al.leads.tv.length ? al.leads.tv.map(leadLabel).join(', ') + ' antes' : 'sem antecedência'}.`);
}

export function bellState(s: GameState, f: Fixture): 'on' | 'off' {
  const al = s.alarms;
  const mine = f.home === s.character.clubId || f.away === s.character.clubId;
  if (mine) return al && (!al.on || al.muted.includes(`f:${f.id}`)) ? 'off' : 'on';
  return al?.pins.includes(f.id) || s.tvPicks?.includes(f.id) ? 'on' : 'off';
}

/** Jogos dos próximos dias agrupados por rodada (competição + rodada/fase), do seu time primeiro. */
export function roundGroups(s: GameState, days = 8): { label: string; games: Fixture[] }[] {
  const my = s.character.clubId;
  const list = s.league.fixtures.filter((f) => !f.played && f.kickoff > s.now && f.kickoff <= s.now + days * DAY);
  const groups = new Map<string, Fixture[]>();
  for (const f of list) {
    const key = compLabel(f).replace(/ \((ida|volta)\)$/, '');
    const g = groups.get(key) ?? [];
    g.push(f);
    groups.set(key, g);
  }
  const out = [...groups.entries()].map(([label, games]) => ({ label, games: games.sort((a, b) => a.kickoff - b.kickoff) }));
  const hasMine = (g: { games: Fixture[] }) => g.games.some((f) => f.home === my || f.away === my);
  return out.sort((a, b) => Number(hasMine(b)) - Number(hasMine(a)) || a.games[0].kickoff - b.games[0].kickoff);
}
