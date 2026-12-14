// Cambista: ingresso fora do canal oficial quando o jogo esgota ou o jogo está na porta.
// Tudo simulado e com aviso claro de risco: ágio alto, possibilidade de ingresso falso (barrado na
// catraca), negociação, conferência (nem sempre acerta) e denúncia depois do golpe.
// Integra: Ingressos (Ticket.scalper), sim.onKickoff (barrado), carteira, Memórias, Eventos.

import { clubById } from '../data/clubs';
import { demandFor, hashStr, blockAvailability, stadiumLayout } from './stadium';
import { blockAllowed, sectorsFor, ticketPrice } from './actions';
import { earn, charge } from './finance';
import { pushEvent } from './events';
import { recordMemory, clubHue } from './memories';
import { createRng } from './rng';
import { HOUR, DAY, fmtDate } from './time';
import { venueOf } from './world';
import type { Fixture, GameState, Ticket, UrbanMode } from './types';
import { brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export interface ScalperDeal {
  fixtureId: string;
  reason: 'esgotado' | 'porta';
  /** preço pedido por ingresso */
  ask: number;
  /** preço oficial equivalente */
  base: number;
  fake: boolean;
  tries: number;
  inspected?: 'ok' | 'suspeito';
  gone?: boolean;
  closed?: boolean;
}

export interface ScalperState {
  deals: Record<string, ScalperDeal>;
  bought: number;
  scammed: number;
  reported: number;
  recovered: number;
  lost: number;
}

export function ensureScalper(s: GameState): ScalperState {
  if (!s.scalper) s.scalper = { deals: {}, bought: 0, scammed: 0, reported: 0, recovered: 0, lost: 0 };
  return s.scalper;
}

export const SCALPER_MAX_QTY = 4;

/** Todos os setores liberados para você estão sem lugar. */
export function officialSoldOut(s: GameState, f: Fixture) {
  const blocks = stadiumLayout(f.venue ?? f.home).blocks.filter((b) => blockAllowed(s, f, b));
  return blocks.length > 0 && blocks.every((b) => blockAvailability(s, f, b).soldOut);
}

/** Por que o cambista aparece (ou null se não aparece). */
export function scalperReason(s: GameState, f: Fixture): 'esgotado' | 'porta' | null {
  if (f.played || f.kickoff <= s.now || f.kickoff - s.now > 7 * DAY) return null;
  if (s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')) return null;
  const stadiumCity = venueOf(f).cityId;
  if (f.kickoff - s.now <= 4 * HOUR && s.location.cityId === stadiumCity && !s.location.transit) return 'porta';
  if (officialSoldOut(s, f)) return 'esgotado';
  return null;
}

/** Oferta do dia: a guardada (se já negociou) ou uma nova, sem alterar o estado. */
export function scalperDeal(s: GameState, f: Fixture): ScalperDeal | null {
  const reason = scalperReason(s, f);
  if (!reason) return null;
  const saved = s.scalper?.deals[f.id];
  if (saved) return saved;
  const r = createRng(hashStr(`cambista|${f.id}|${s.character.firstName}`));
  const base = sectorsFor(s, f).map((x) => x.price).sort((a, b) => a - b)[0] ?? ticketPrice(s, f, 'arquibancada');
  const demand = demandFor(s, f);
  const markup = 1.35 + demand * 1.1 + r.next() * 0.5 + (reason === 'porta' ? 0.15 : 0);
  // preço "bom demais" e jogo na porta pesam a favor do golpe
  let pFake = 0.14 + (markup < 1.9 ? 0.22 : 0) + (reason === 'porta' ? 0.14 : 0);
  pFake = clamp(pFake, 0.1, 0.55);
  return { fixtureId: f.id, reason, ask: Math.round(base * markup), base, fake: r.next() < pFake, tries: 0 };
}

const store = (s: GameState, d: ScalperDeal) => { ensureScalper(s).deals[d.fixtureId] = d; return d; };
const dealName = () => 'o cambista';

/** Pistas visíveis, sem entregar o golpe. */
export function scalperHints(d: ScalperDeal): string[] {
  const h: string[] = [];
  if (d.ask < d.base * 1.9) h.push('Preço baixo demais para jogo disputado.');
  if (d.reason === 'porta') h.push('Só aceita Pix na hora, sem tempo para conferir.');
  else h.push('Manda foto do QR Code, mas pede o Pix antes.');
  return h;
}

export function negotiate(s: GameState, f: Fixture): Res {
  const d0 = scalperDeal(s, f);
  if (!d0) return fail('Nenhum cambista por aqui agora.');
  const d = store(s, d0);
  if (d.gone) return fail('O cambista já foi embora.');
  if (d.closed) return fail('Negócio fechado.');
  if (d.tries >= 3) return fail('Ele cansou de negociar: é pegar ou largar.');
  const r = createRng(hashStr(`barganha|${f.id}|${d.tries}`));
  d.tries += 1;
  if (d.ask <= d.base * 1.15) return ok('Ele não desce mais: "já tô no osso, irmão".');
  if (r.next() < 0.22) { d.gone = true; return fail('"Então procura outro." Ele foi embora e levou o ingresso.'); }
  if (r.next() < 0.6) {
    const cut = 0.08 + r.next() * 0.1;
    d.ask = Math.max(Math.round(d.base * 1.15), Math.round(d.ask * (1 - cut)));
    return ok(`Ele cedeu: agora ${brl(d.ask)} cada.`);
  }
  return ok('"Esse é o último preço." Ele não cedeu desta vez.');
}

export function inspect(s: GameState, f: Fixture): Res {
  const d0 = scalperDeal(s, f);
  if (!d0) return fail('Nenhum cambista por aqui agora.');
  const d = store(s, d0);
  if (d.gone) return fail('O cambista já foi embora.');
  if (d.inspected) return ok('Você já olhou esse ingresso.');
  const r = createRng(hashStr(`confere|${f.id}`));
  const seesFake = d.fake ? r.next() < 0.62 : r.next() < 0.18; // falso alarme também existe
  d.inspected = seesFake ? 'suspeito' : 'ok';
  return ok(seesFake ? 'Hologramas estranhos e papel fino: o ingresso parece suspeito.' : 'Papel, hologramas e QR Code parecem normais. (Isso não garante nada.)');
}

export function buyFromScalper(s: GameState, f: Fixture, qty: number, companions: string[], urbanMode: UrbanMode, pay: { type: 'saldo' } = { type: 'saldo' }): Res {
  const d0 = scalperDeal(s, f);
  if (!d0) return fail('Nenhum cambista por aqui agora.');
  const d = store(s, d0);
  if (d.gone) return fail('O cambista já foi embora.');
  if (d.closed) return fail('Você já fechou com ele.');
  if (qty < 1 || qty > SCALPER_MAX_QTY) return fail(`Ele só vende de 1 a ${SCALPER_MAX_QTY} ingressos.`);
  const total = d.ask * qty;
  const res = charge(s, total, 'futebol', `Ingresso com cambista ${clubById(f.home).short} x ${clubById(f.away).short} (${qty}x)`, pay);
  if (!res.ok) return fail(res.error!);
  const st = ensureScalper(s);
  d.closed = true;
  st.bought += 1;
  const t: Ticket = {
    id: uid(s, 'tk'), fixtureId: f.id, sector: sectorsFor(s, f)[0]?.id ?? 'arquibancada', qty, companions: companions.slice(0, qty - 1), price: total, boughtAt: s.now, urbanMode, status: 'valido',
    scalper: { fake: d.fake, ask: d.ask, base: d.base },
  };
  s.tickets.push(t);
  return ok(`Pix feito: ${brl(total)} por ${qty} ingresso(s) com ${dealName()}. Cambista é irregular: não há garantia nenhuma até a catraca.`);
}

/** Chamado no apito inicial: ingresso falso é barrado na catraca. Devolve true se barrou. */
export function checkFakeAtGate(s: GameState, t: Ticket, f: Fixture): boolean {
  if (!t.scalper?.fake) return false;
  const st = ensureScalper(s);
  t.status = 'perdido';
  t.lostReason = 'Ingresso falso comprado de cambista: barrado na catraca.';
  t.scalper.scammedAt = s.now;
  st.scammed += 1; st.lost += t.price;
  s.needs.happiness = clamp(s.needs.happiness - 14);
  s.needs.stress = clamp(s.needs.stress + 12);
  const where = `${clubById(f.home).short} x ${clubById(f.away).short}`;
  notify(s, 'Barrado na catraca! 🚫', `O ingresso do cambista era falso (${where}). Você perdeu ${brl(t.price)}.`, 'perigo');
  recordMemory(s, { key: `cambista-golpe-${t.id}`, category: 'vida', title: 'O golpe do cambista', desc: `O ingresso de ${where} era falso. Barrado na catraca, ${brl(t.price)} no lixo e uma lição que ninguém precisa repetir.`, place: venueOf(f).stadium, art: '🎟️', hue: clubHue(s), details: [{ label: 'Prejuízo', value: brl(t.price) }, { label: 'Dia', value: fmtDate(s.now) }] });
  pushEvent(s, {
    title: 'Ingresso falso 😡', emoji: '🚫',
    body: `O segurança passou o QR Code três vezes e nada. Você foi enganado: o ingresso era falso. O que faz?`,
    options: [
      { label: 'Denunciar à polícia', action: 'cambista:denunciar', hint: 'Boletim de ocorrência; chance pequena de recuperar parte do valor' },
      { label: 'Cobrar o cambista', action: 'cambista:cobrar', hint: 'Ele sumiu; arrisca estresse à toa' },
      { label: 'Engolir o prejuízo', action: 'cambista:engolir', hint: 'Sem confusão, só a lição' },
    ],
    data: { ticketId: t.id, fixtureId: f.id },
  });
  return true;
}

export function resolveScalperEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('cambista:')) return null;
  const st = ensureScalper(s);
  const t = s.tickets.find((x) => x.id === data?.ticketId);
  const key = action.slice(9);
  if (key === 'engolir') { s.needs.stress = clamp(s.needs.stress - 3); return 'Você respirou fundo e engoliu o prejuízo. Da próxima, só canal oficial.'; }
  if (key === 'cobrar') { s.needs.stress = clamp(s.needs.stress + 5); return 'O número do cambista já nem existia. Só sobrou raiva.'; }
  if (key === 'denunciar' && t?.scalper && !t.scalper.reported) {
    t.scalper.reported = true; st.reported += 1;
    const r = createRng(hashStr(`bo|${t.id}`));
    if (r.next() < 0.25) {
      const back = Math.round(t.price * 0.4);
      earn(s, back, 'futebol', 'Ressarcimento após denúncia de ingresso falso');
      st.recovered += back; st.lost -= back;
      return `Boletim feito. A polícia achou o golpista e você recuperou ${brl(back)} (simulado).`;
    }
    return 'Boletim registrado. Sem previsão de resposta, mas pelo menos ficou o registro.';
  }
  return key === 'denunciar' ? 'Esse caso já foi denunciado.' : null;
}
