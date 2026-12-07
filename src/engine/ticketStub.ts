// Ingresso de lembrança: um "retrato" do ingresso (e do jogo) guardado na coleção,
// para continuar bonito mesmo depois que o calendário da temporada é trocado.

import { cityById } from '../data/cities';
import { FINAL_THEMES } from '../data/finalThemes';
import { HOUR } from './time';
import { matchWinner, isFinal } from './league';
import { ticketPlace } from './stadium';
import { venueOf } from './world';
import type { Fixture, GameState, Ticket } from './types';

export interface TicketStub {
  /** id do tema visual (libertadores, copa, estadual-sp, brasileirao...) */
  theme: string;
  comp: string;
  group?: string;
  /** "FINAL", "RODADA 12", "OITAVAS (IDA)" */
  stage: string;
  final: boolean;
  home: string;
  away: string;
  played: boolean;
  hg: number;
  ag: number;
  pens?: [number, number];
  season: number;
  stadium: string;
  city: string;
  kickoff: number;
  /** abertura dos portões (ms) */
  gates: number;
  /** "Arquibancada • O104 • C5" */
  place: string;
  holder: string;
  serial: string;
  qty: number;
  price: number;
  gift?: boolean;
  /** resultado do seu time (só depois do jogo) */
  result?: 'V' | 'E' | 'D';
  champion?: boolean;
}

/** Tema visual do ingresso: o do campeonato (a final usa o mesmo cartaz da decisão). */
export function ticketThemeId(f: Pick<Fixture, 'comp' | 'group'>): string {
  if (f.comp === 'estadual') return f.group === 'SP' ? 'estadual-sp' : 'estadual';
  return FINAL_THEMES[f.comp] ? f.comp : 'estadual';
}

export function stageLabel(f: Fixture): string {
  if (isFinal(f)) return 'FINAL';
  const leg = f.leg ? ` (${f.leg === 1 ? 'IDA' : 'VOLTA'})` : '';
  if (f.stage) return `${f.stage.toUpperCase()}${leg}`;
  if ((f.comp === 'libertadores' || f.comp === 'sulamericana' || f.comp === 'mundial') && f.group) return `GRUPO ${f.group} • RODADA ${f.round}`;
  return `RODADA ${f.round}${leg}`;
}

const hash = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Número de série (código de barras) estável para o ingresso. */
export const serialOf = (key: string) => String(hash(key)).padStart(10, '0').slice(0, 10);

export function stubOf(s: GameState, f: Fixture, t?: Pick<Ticket, 'id' | 'qty' | 'price' | 'gift' | 'sector' | 'blockName' | 'seats'> & Partial<Ticket>): TicketStub {
  const my = s.character.clubId;
  const v = venueOf(f);
  const w = f.played ? matchWinner(f) : null;
  const result = f.played && (f.home === my || f.away === my) ? (w === my ? 'V' : w === null ? 'E' : 'D') : undefined;
  return {
    theme: ticketThemeId(f), comp: f.comp, group: f.group, stage: stageLabel(f), final: isFinal(f),
    home: f.home, away: f.away, played: f.played, hg: f.hg, ag: f.ag, pens: f.pens,
    season: new Date(f.kickoff).getUTCFullYear(), stadium: v.stadium, city: cityById(v.cityId).name, kickoff: f.kickoff, gates: f.kickoff - 2 * HOUR,
    place: t ? ticketPlace(t as Ticket) : '', holder: `${s.character.firstName} ${s.character.lastName}`.trim(),
    serial: serialOf(`${t?.id ?? f.id}|${f.id}`), qty: t?.qty ?? 1, price: t?.price ?? 0, gift: t?.gift,
    result, champion: isFinal(f) && f.played && w === my,
  };
}

/** Saves antigos: dá um ingresso bonito aos ingressos da coleção cujo jogo ainda está no calendário. */
export function ensureTicketStubs(s: GameState) {
  for (const it of s.inventory) {
    if (it.category !== 'ingresso' || it.stub) continue;
    const e = s.matchLog.find((x) => x.how === 'estadio' && it.acquiredAt >= x.t && it.acquiredAt <= x.t + 86_400_000);
    const f = e && s.league.fixtures.find((x) => x.id === e.fixtureId);
    if (!f) continue;
    const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
    it.stub = stubOf(s, f, t);
  }
}
