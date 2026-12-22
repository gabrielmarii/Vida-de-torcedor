// Loja de ingressos: cálculos puros usados pela tela de compra (cotação, perfil dos setores,
// procura do jogo, fila virtual). Nada aqui altera o estado: a compra continua em actions.buyTicket.
import { cityById } from '../data/cities';
import { DAY, HOUR } from './time';
import { blockAllowed, blockPrice, salesOpenAt } from './actions';
import { IOF_CARD } from '../data/international';
import { socioTicketDiscount, presaleDays } from './socio';
import { seatTicketDiscount } from './arena';
import { torcidaTicketOff } from './torcida';
import { blockAvailability, demandFor, hashStr, stadiumLayout, type StadiumBlock, type StadiumLayout } from './stadium';
import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { compName } from './league';
import { activePlan } from './socio';
import { sectorLabel } from './stadium';
import type { Fixture, GameState, SeatSector, Ticket } from './types';

export interface TicketQuote {
  unit: number;
  qty: number;
  gross: number;
  socioOff: number;
  net: number;
  abroad: boolean;
  iof: number;
  total: number;
  /** desconto da organizada já embutido no preço da arquibancada (0 a 1) */
  torcidaOff: number;
}

/** Valor exato da compra (a mesma conta de buyTicket). */
export function ticketQuote(s: GameState, f: Fixture, block: StadiumBlock, qty: number): TicketQuote {
  const unit = blockPrice(s, f, block);
  const socioOff = socioTicketDiscount(s, f, unit) + seatTicketDiscount(s, f, unit);
  const stadiumCity = venueOf(f).cityId;
  const abroad = cityById(stadiumCity).country !== cityById(s.character.homeCityId).country;
  const gross = unit * qty;
  const net = gross - socioOff;
  const total = abroad ? Math.round(net * (1 + IOF_CARD)) : net;
  return { unit, qty, gross, socioOff, net, abroad, iof: total - net, total, torcidaOff: block.type === 'arquibancada' ? torcidaTicketOff(s) : 0 };
}

export type DemandLabel = 'tranquilo' | 'movimentado' | 'quase-lotado' | 'esgotando' | 'esgotado';

export interface GameDemand {
  free: number;
  total: number;
  /** 0 a 1 de ocupação nos setores que o jogador pode comprar */
  occupancy: number;
  label: DemandLabel;
  text: string;
  tone: 'good' | 'warn' | 'bad';
  from: number;
  to: number;
}

const DEMAND_TEXT: Record<DemandLabel, string> = {
  tranquilo: 'Tranquilo', movimentado: 'Movimentado', 'quase-lotado': 'Quase lotado', esgotando: 'Esgotando', esgotado: 'Esgotado',
};

/** Resumo da procura da partida somando os setores liberados para o jogador. */
export function gameDemand(s: GameState, f: Fixture, layout: StadiumLayout = stadiumLayout(f.venue ?? f.home)): GameDemand {
  let free = 0, total = 0, from = Infinity, to = 0;
  for (const b of layout.blocks) {
    if (!blockAllowed(s, f, b)) continue;
    const a = blockAvailability(s, f, b);
    free += a.free; total += a.total;
    if (!a.soldOut) { const p = blockPrice(s, f, b); from = Math.min(from, p); to = Math.max(to, p); }
  }
  const occupancy = total ? 1 - free / total : 1;
  const label: DemandLabel = free === 0 ? 'esgotado' : occupancy > 0.92 ? 'esgotando' : occupancy > 0.78 ? 'quase-lotado' : occupancy > 0.5 ? 'movimentado' : 'tranquilo';
  const tone = label === 'tranquilo' || label === 'movimentado' ? 'good' : label === 'esgotado' ? 'bad' : 'warn';
  return { free, total, occupancy, label, text: DEMAND_TEXT[label], tone, from: Number.isFinite(from) ? from : 0, to };
}

export interface SectorProfile {
  /** 1 a 5 */
  view: number;
  tags: string[];
  /** frase curta sobre a visão do setor */
  vibe: string;
}

/** Perfil do setor: visão do jogo e clima da torcida (simulado a partir do desenho do estádio). */
export function sectorProfile(layout: StadiumLayout, b: StadiumBlock): SectorProfile {
  const tags: string[] = [];
  const mid = (b.points.reduce((a, p) => a + p[0], 0) / b.points.length);
  const midY = (b.points.reduce((a, p) => a + p[1], 0) / b.points.length);
  const { pitch: p } = layout;
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  const dx = Math.abs(mid - cx) / (p.w / 2 || 1);
  const dy = Math.abs(midY - cy) / (p.h / 2 || 1);
  const behindGoal = dy > dx && dy > 0.9;
  const lateral = !behindGoal;
  const central = lateral ? dx < 0.45 : dx < 0.45;
  let view = 3;
  if (lateral && central) view += 1.5;
  else if (lateral) view += 0.5;
  if (behindGoal) view -= 0.5;
  if (b.ring === 2) view -= 0.3;
  if (b.type === 'camarote') view += 0.8;
  if (b.type === 'cadeira-especial') view += 0.4;
  view = Math.max(1, Math.min(5, Math.round(view)));
  if (lateral && central) tags.push('Visão central');
  if (behindGoal) tags.push('Atrás do gol');
  if (lateral && !central) tags.push('Perto da bandeirinha');
  if (b.ring === 2) tags.push('Anel superior');
  if (b.ring === 1 && b.level !== 'camarotes') tags.push('Perto do gramado');
  if (b.type === 'arquibancada') tags.push('Clima de torcida');
  if (b.type === 'cadeira' || b.type === 'cadeira-especial' || b.type === 'camarote') tags.push('Assento numerado');
  if (b.type === 'camarote') tags.push('Conforto premium');
  if (b.type === 'visitante') tags.push('Torcida visitante');
  const vibe = b.type === 'arquibancada' ? 'Canto, bandeira e festa o jogo todo.' : b.type === 'visitante' ? 'Setor da torcida adversária.' : b.type === 'camarote' ? 'Conforto, buffet e vista privilegiada.' : view >= 4 ? 'Vista panorâmica do campo inteiro.' : 'Boa visão e mais sossego.';
  return { view, tags: tags.slice(0, 4), vibe };
}

/** Melhores setores livres por critério. */
export function rankBlocks(s: GameState, f: Fixture, layout: StadiumLayout, sort: 'preco' | 'visao' | 'livres'): StadiumBlock[] {
  const rows = layout.blocks.filter((b) => blockAllowed(s, f, b)).map((b) => ({ b, a: blockAvailability(s, f, b), price: blockPrice(s, f, b), prof: sectorProfile(layout, b) })).filter((x) => !x.a.soldOut);
  rows.sort((x, y) => sort === 'preco' ? x.price - y.price : sort === 'visao' ? y.prof.view - x.prof.view || x.price - y.price : y.a.free - x.a.free);
  return rows.map((x) => x.b);
}

export interface VirtualQueue {
  active: boolean;
  /** posição simulada na fila */
  position: number;
  /** segundos de espera simulada (a animação dura bem menos) */
  waitSec: number;
  reason: string;
}

/** Fila virtual: só nas primeiras 36h da venda de um jogo muito disputado; sócio com pré-venda fura a fila. */
export function virtualQueue(s: GameState, f: Fixture): VirtualQueue {
  const none = { active: false, position: 0, waitSec: 0, reason: '' };
  const since = s.now - salesOpenAt(s, f);
  if (since < 0 || since > 36 * HOUR) return none;
  if (presaleDays(s, f) > 0 && s.now < f.kickoff - 20 * DAY) return { ...none, reason: 'Sócio: você passou direto na pré-venda.' };
  const d = demandFor(s, f);
  if (d < 0.72) return none;
  const r = hashStr(`fila|${f.id}`);
  const position = Math.round(180 + (d - 0.72) * 4000 + (r % 400)) * Math.max(0.15, 1 - since / (36 * HOUR));
  return { active: true, position: Math.max(12, Math.round(position)), waitSec: Math.round(position / 6), reason: 'Jogo muito disputado: fila virtual de abertura.' };
}

/** Letra do portão (a mesma no e-Ticket e no passe). */
export const gateLetter = (side: string | undefined, fixtureId: string) => String.fromCharCode(65 + (hashStr(`${side}|${fixtureId}`) % 15));

/** Portão de acesso a partir do lado do setor. */
export function gateFor(b: { side?: string } | undefined, fixtureId: string): string {
  return `Portão ${gateLetter(b?.side, fixtureId)}`;
}

/** Matriz do QR simulado (25x25) estável pelo número de série; 3 marcadores de canto como num QR. */
export function qrMatrix(serial: string, n = 25): boolean[][] {
  let seed = hashStr(serial) || 1;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const m = Array.from({ length: n }, () => Array.from({ length: n }, () => rnd() > 0.52));
  const finder = (ox: number, oy: number) => {
    for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) {
      const px = ox + x, py = oy + y;
      if (px < 0 || py < 0 || px >= n || py >= n) continue;
      const edge = x === 0 || x === 6 || y === 0 || y === 6;
      const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      m[py][px] = x >= 0 && x <= 6 && y >= 0 && y <= 6 && (edge || core);
    }
  };
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
  return m;
}

// ---------- e-Ticket oficial (catraca / acesso facial) ----------

export interface ETicket {
  title: string;
  event: string;
  local: string;
  when: number;
  setor: string;
  subsetor: string;
  gate: string;
  seat: string;
  price: number;
  priceTag: string;
  reservedAt: number;
  client: string;
  reservation: string;
  ticketNo: string;
  holder: string;
  document: string;
  home: string;
  away: string;
  stadium: string;
  policy: string;
  index: number;
  total: number;
}

const SIDE_NAME: Record<string, string> = { N: 'NORTE', S: 'SUL', L: 'LESTE', O: 'OESTE' };
const strip = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const digits = (key: string, n: number) => { let out = ''; let h = hashStr(key); while (out.length < n) { out += String(h); h = hashStr(`${key}${h}`); } return out.slice(0, n); };
const COMP_CODE: Record<string, string> = { brasileirao: 'BR', 'serie-b': 'SB', copa: 'CB', libertadores: 'CL', sulamericana: 'CS', supercopa: 'SC', recopa: 'RC', estadual: 'ES', 'serie-c': 'C3', 'serie-d': 'D4', nordeste: 'NE', verde: 'CV', copinha: 'CP', 'fem-a1': 'FA1', 'fem-lib': 'FLB', sub20: 'S20', 'fem-a2': 'FA2', 'copa-arg': 'CAR', 'copa-uru': 'CUR', 'copa-sub20': 'CS2', sub17: 'S17', 'lib-sub20': 'LS2', 'copa-fem': 'CBF', colombia: 'COL', chile: 'CHI', paraguai: 'PAR', mexico: 'MEX', mls: 'MLS', arabia: 'SPL', holanda: 'ERE', turquia: 'TUR', japao: 'JPN', argentina: 'ARG', uruguai: 'URU', mundial: 'MC', intercontinental: 'IC', champions: 'UCL', selecoes: 'SEL', amistoso: 'AM', europa: 'UEL', conference: 'UECL', premier: 'EPL', laliga: 'LAL', calcio: 'SAI', bundesliga: 'BUN', ligue1: 'LI1', 'liga-pt': 'LPT', 'super-uefa': 'USC', 'fa-cup': 'FAC', 'copa-rey': 'CDR', coppa: 'CIT', 'dfb-pokal': 'DFB', coupe: 'CDF', taca: 'TDP', 'super-eng': 'CSH', 'super-esp': 'SCE', 'super-ita': 'SCI', 'super-ger': 'SCG', 'super-fra': 'TDC', 'super-por': 'SPT' };

/** Dados do e-Ticket de um lugar (todos fictícios: números, documento e apólice são simulados). */
export function eTicketOf(s: GameState, f: Fixture, t: Ticket, index = 0): ETicket {
  const layout = stadiumLayout(f.venue ?? f.home);
  const block = layout.blocks.find((b) => b.id === t.block);
  const v = venueOf(f);
  const year = new Date(f.kickoff).getUTCFullYear();
  const code = `${COMP_CODE[f.comp] ?? 'JG'}${String(year).slice(2)}`;
  const seatId = t.seats?.[index];
  const lab = seatId?.split('-').pop() ?? '';
  const seat = lab ? `${lab[0]} - ${lab.slice(1)}` : '—';
  const unit = Math.round((t.price / t.qty) * 100) / 100;
  const plan = socioPlanName(s, f);
  const tag = t.gift ? 'Presente' : block?.type === 'arquibancada' && torcidaTicketOff(s) > 0 ? 'Torcida Organizada' : plan ?? 'Inteira';
  const personId = index === 0 ? 'eu' : t.companions[index - 1];
  const person = s.people.find((p) => p.id === personId);
  const holder = index === 0 ? `${s.character.firstName} ${s.character.lastName}`.trim() : person?.name ?? 'Convidado';
  const d = digits(`doc|${personId ?? index}|${s.character.firstName}`, 11);
  const compTitle = (f.comp === 'estadual' ? 'Campeonato Estadual' : f.comp === 'brasileirao' ? 'Campeonato Brasileiro' : compNameOf(f));
  return {
    title: `${compTitle} ${year}`,
    event: `${strip(clubName(f.home))} X ${strip(clubName(f.away))} (${code})`,
    local: strip(v.stadium),
    when: f.kickoff,
    setor: block ? (SIDE_NAME[block.side] ?? 'NORTE') : strip(sectorLabelOf(t.sector)),
    subsetor: block ? String(block.num) : '—',
    gate: gateLetter(block?.side, f.id),
    seat, price: unit, priceTag: tag, reservedAt: t.boughtAt,
    client: digits(`cli|${s.character.firstName}${s.character.lastName}`, 7),
    reservation: digits(`res|${t.id}`, 8),
    ticketNo: digits(`ing|${t.id}|${index}`, 8),
    holder: strip(holder),
    document: `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`,
    home: f.home, away: f.away, stadium: v.stadium,
    policy: digits(`apo|${f.id}`, 13),
    index, total: t.qty,
  };
}

const clubName = (id: string) => clubById(id).name;
const compNameOf = (f: Fixture) => compName(f);
const sectorLabelOf = (t: SeatSector) => sectorLabel(t);
const socioPlanName = (s: GameState, f: Fixture) => (f.home === s.character.clubId ? activePlan(s)?.name ?? null : null);
