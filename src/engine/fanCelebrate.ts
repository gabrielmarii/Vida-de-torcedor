// Celebrar: aniversário de título (churrasco, rever a final, postar o vídeo) e a rua pintada
// para a seleção na Copa. O placar NÃO muda: é só a vivência da festa.
import { cupTeams } from './seletivas';
import { clubById } from '../data/clubs';
import { CUPS, EDITIONS, isBrazilTeam, type CupId, type Edition } from '../data/nations';
import { ensureClubMood } from './clubMood';
import { chargeAny } from './sim';
import { isFinal, matchWinner } from './league';
import { clubHue, recordMemory } from './memories';
import { nostalgiaOf, postTbt, relive } from './nostalgia';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { shortName } from './people';
import { torcidaActive } from './torcida';
import { DAY, dateParts, fmtDate, mk, startOfDay } from './time';
import type { Fixture, GameState } from './types';
import { R, brl, clamp, notify } from './util';
import { ensureFanLife, flog } from './fanLife';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type StreetItem = 'pintura' | 'bandeirinhas' | 'telao';
export interface StreetPlan {
  cup: CupId; year: number; items: StreetItem[]; neighbors: number; adhesion: number;
  total: number; paid: number; at: number; readyAt: number; games: number; score: number;
  status: 'montando' | 'pronta' | 'desmontada'; champion?: boolean; end?: string;
}
export interface CelebrateState { done: string[]; street: StreetPlan[]; warned: string[] }

export function cel(s: GameState): CelebrateState {
  const fl = ensureFanLife(s);
  fl.celebrate ??= { done: [], street: [], warned: [] };
  return fl.celebrate;
}
const my = (s: GameState) => s.character.clubId;

// ======================= 49. ANIVERSÁRIO DE TÍTULO =======================

export interface Anniversary { key: string; name: string; trophy: string; years: number; fixtureId?: string; t: number }

function finalOf(s: GameState, t: number): Fixture | undefined {
  const m = my(s);
  return s.league.fixtures.find((f) => f.played && isFinal(f) && (f.home === m || f.away === m) && matchWinner(f) === m && Math.abs(f.kickoff - t) < 3 * DAY);
}

/** Títulos do clube (festas guardadas), com os anos que já passaram. */
export function titleAnniversaries(s: GameState): Anniversary[] {
  const y = dateParts(s.now).y;
  return ensureClubMood(s).fests.map((f) => ({ key: f.key, name: f.name, trophy: f.trophy, years: y - dateParts(f.t).y, fixtureId: finalOf(s, f.t)?.id, t: f.t })).filter((a) => a.years >= 1).sort((a, b) => b.t - a.t);
}

export function anniversaryEvents(s: GameState) {
  const c = cel(s);
  const { y, m, d } = dateParts(s.now);
  for (const a of titleAnniversaries(s)) {
    const p = dateParts(a.t);
    if (p.m !== m || p.d !== d) continue;
    const mark = `anv:${a.key}:${y}`;
    if (c.done.includes(mark)) continue;
    c.done.push(mark);
    if (c.done.length > 80) c.done.splice(0, c.done.length - 80);
    const big = a.years % 5 === 0;
    s.pendingEvents.push({
      id: `ev-fl-anv-${a.key}-${y}`, t: s.now, emoji: '🏆', title: `${a.years} ano${a.years > 1 ? 's' : ''} do título: ${a.name}${big ? ' 🎉' : ''}`,
      body: `Faz ${a.years} ano${a.years > 1 ? 's' : ''} que o ${clubById(my(s)).name} levantou a taça. ${big ? 'Data redonda: a torcida inteira lembra! ' : ''}Como comemorar?`,
      options: [
        { label: 'Churrasco da taça (com a galera)', action: 'fl:anv:churrasco' },
        ...(a.fixtureId ? [{ label: 'Rever a final (narração e fotos)', action: 'fl:anv:video' }, { label: 'Postar o vídeo da época (#tbt)', action: 'fl:anv:post' }] : []),
        { label: 'Só lembrar em silêncio', action: 'fl:anv:lembrar' },
      ],
      data: { key: a.key, years: a.years, fixtureId: a.fixtureId ?? '', name: a.name },
    });
    ensureFanLife(s);
    flog(s, '🏆', `${a.years} ano(s) do título ${a.name}.`);
  }
}

export function resolveCelebrateEvent(s: GameState, action: string, data: Record<string, string | number> | undefined, start: (kind: string, label: string, minutes: number) => void): string | null {
  if (!action.startsWith('fl:anv')) return null;
  const years = Number(data?.years ?? 1);
  const name = String(data?.name ?? 'o título');
  const fixtureId = String(data?.fixtureId ?? '');
  const big = years % 5 === 0;
  switch (action) {
    case 'fl:anv:churrasco': {
      const fr = s.people.filter((p) => ['amigo', 'irmao', 'pai', 'mae', 'parceiro', 'primo', 'tio'].includes(p.role) && p.affinity >= 25).sort((a, b) => b.affinity - a.affinity).slice(0, 8);
      const cost = 120 + fr.length * 35;
      if (!chargeAny(s, cost, 'lazer', `Churrasco da taça (${name})`)) return 'Sem saldo para o churrasco.';
      ensurePhone(s);
      for (const p of fr) { p.affinity = clamp(p.affinity + 4); p.lastContact = s.now; pushMsg(s, chatForPerson(s, p.id), p.id, `Que churrasco! ${years} ano(s) de ${name}, ninguém esquece 🏆🔥`); }
      s.needs.happiness = clamp(s.needs.happiness + (big ? 12 : 8)); s.needs.energy = clamp(s.needs.energy - 6);
      s.fan.passion = clamp(s.fan.passion + (big ? 3 : 1.5));
      recordMemory(s, { key: `anv-churrasco:${data?.key}:${dateParts(s.now).y}`, category: 'titulo', art: '🍖', title: `${years} anos de ${name}`, desc: `Churrasco da taça com ${fr.length} convidado(s), taça na mesa e muita história.`, place: '', hue: clubHue(s), details: [{ label: 'Convidados', value: fr.map(shortName).join(', ') || 'só você' }, { label: 'Custo', value: brl(cost) }] });
      start('social', 'Churrasco da taça', 180);
      flog(s, '🍖', `Churrasco dos ${years} anos de ${name} (${brl(cost)}).`);
      return `Churrasco feito! ${fr.length} pessoa(s) vieram. ${brl(cost)}.`;
    }
    case 'fl:anv:video': {
      if (!fixtureId) return 'Não achei a final no seu arquivo.';
      const r = relive(s, fixtureId);
      start('lazer', 'Rever a final', 40);
      s.needs.happiness = clamp(s.needs.happiness + (big ? 3 : 1));
      return `${r.msg} Abra Nostalgia nas Memórias para ver lance a lance.`;
    }
    case 'fl:anv:post': {
      if (!fixtureId) return 'Sem final para postar.';
      const r = postTbt(s, fixtureId);
      if (r.ok) { s.needs.happiness = clamp(s.needs.happiness + 3); flog(s, '📹', `Postou o vídeo dos ${years} anos de ${name}.`); }
      return r.ok ? `Postado! ${r.msg}` : r.msg;
    }
    default:
      s.needs.happiness = clamp(s.needs.happiness + 3);
      return 'Um sorriso e uma saudade boa.';
  }
}

export const anniversaryPreview = (s: GameState, fixtureId?: string) => (fixtureId ? nostalgiaOf(s, s.league.fixtures.find((f) => f.id === fixtureId)!) : null);

// ======================= 50. RUA PINTADA PARA A COPA =======================

export const STREET: Record<StreetItem, { name: string; emoji: string; cost: number; desc: string; days: number }> = {
  pintura: { name: 'Pintura no asfalto', emoji: '🎨', cost: 220, desc: 'Verde, amarelo e a bandeira no chão, de ponta a ponta.', days: 1 },
  bandeirinhas: { name: 'Varal de bandeirinhas', emoji: '🚩', cost: 90, desc: 'Fileira de poste a poste, sacudindo ao vento.', days: 0.5 },
  telao: { name: 'Telão na calçada', emoji: '📽️', cost: 420, desc: 'Projetor, caixa de som e cadeiras: jogo do Brasil com a rua toda.', days: 1 },
};
export const STREET_ITEMS = Object.keys(STREET) as StreetItem[];

export interface BraEdition { key: string; cup: CupId; year: number; title: string; start: number; end: number; running: boolean }
const braKey = (cup: CupId, year: number) => `${cup}:${year}`;

/** Copas com o Brasil começando em até 75 dias ou em andamento. */
export function braEditions(s: GameState): BraEdition[] {
  const out: BraEdition[] = [];
  for (const ed of EDITIONS as Edition[]) {
    if (!cupTeams(s.league, ed).includes('BRA') || ed.cup.startsWith('mundial-sub')) continue;
    const start = mk(ed.year, ed.groupStart[0], ed.groupStart[1]);
    const last = ed.ko[ed.ko.length - 1];
    const end = mk(ed.year, last.day[0], last.day[1], 23);
    if (end < s.now || start - 75 * DAY > s.now) continue;
    out.push({ key: braKey(ed.cup, ed.year), cup: ed.cup, year: ed.year, title: ed.title, start, end, running: start <= s.now });
  }
  return out.sort((a, b) => a.start - b.start);
}

export const streetOf = (s: GameState, cup: CupId, year: number) => cel(s).street.find((x) => x.cup === cup && x.year === year);

export function streetQuote(s: GameState, items: StreetItem[], neighbors: number) {
  const total = items.reduce((a, i) => a + STREET[i].cost, 0);
  const share = Math.round(total / (1 + neighbors * 0.6));
  const adhesion = Math.round(clamp(20 + neighbors * 2 + items.length * 8 + (torcidaActive(s) ? 10 : 0), 0, 100));
  return { total, share: items.length ? Math.max(30, share) : 0, adhesion };
}

export function planStreet(s: GameState, cup: CupId, year: number, items: StreetItem[], neighbors: number): Res {
  const ed = braEditions(s).find((e) => e.cup === cup && e.year === year);
  if (!ed) return fail('Essa Copa não está perto.');
  if (!items.length) return fail('Escolha o que vai na rua.');
  if (streetOf(s, cup, year)) return fail('Sua rua dessa Copa já está montada.');
  if (s.location.cityId !== s.character.homeCityId) return fail('Volte para a sua cidade para organizar a rua.');
  const n = Math.max(0, Math.min(60, Math.round(neighbors)));
  const q = streetQuote(s, items, n);
  if (!chargeAny(s, q.share, 'lazer', `Rua pintada (${ed.title}) • sua cota`)) return fail('Saldo insuficiente para a sua cota.');
  const days = Math.max(...items.map((i) => STREET[i].days));
  const c = cel(s);
  c.street.push({ cup, year, items: [...items], neighbors: n, adhesion: q.adhesion, total: q.total, paid: q.share, at: s.now, readyAt: s.now + days * DAY, games: 0, score: 0, status: 'montando' });
  s.needs.energy = clamp(s.needs.energy - 8);
  s.needs.happiness = clamp(s.needs.happiness + 3);
  const nb = s.people.filter((p) => p.role === 'amigo' || p.role === 'conhecido' || p.role === 'tio').slice(0, 4);
  ensurePhone(s);
  for (const p of nb) { p.affinity = clamp(p.affinity + 3); p.lastContact = s.now; }
  flog(s, '🇧🇷', `Rua em montagem para ${ed.title}: ${n} vizinho(s), sua cota ${brl(q.share)}.`);
  return ok(`Mutirão marcado! Sua cota ${brl(q.share)} (total ${brl(q.total)}). Fica pronta ${fmtDate(s.now + days * DAY)}.`);
}

function streetOnBra(s: GameState, f: Fixture, watched: boolean) {
  if (f.comp !== 'selecoes' || !f.cup || !(isBrazilTeam(f.home) || isBrazilTeam(f.away))) return;
  const year = dateParts(f.kickoff).y;
  const plan = streetOf(s, f.cup, year);
  if (!plan || plan.status === 'desmontada') return;
  const bra = isBrazilTeam(f.home) ? f.home : f.away;
  const w = matchWinner(f);
  const sign = w === bra ? 1 : w === null ? 0 : -1;
  const knock = !!f.stage && f.stage !== 'Disputa do 3º lugar' && !/^Grupo|^Fase/.test(f.stage);
  const final = f.stage === 'Final';
  const home = s.location.cityId === s.character.homeCityId && !s.location.transit;
  const name = CUPS[f.cup].name;
  if (plan.readyAt > f.kickoff) {
    notify(s, 'A rua ainda não ficou pronta 🎨', 'A pintura não secou a tempo do jogo do Brasil. Fica para o próximo.', 'info');
  } else if (!home || !watched) {
    notify(s, 'Você perdeu a festa da rua 😔', 'A vizinhança fez o jogo sem você. Dá saudade.', 'info');
  } else {
    plan.status = 'pronta';
    plan.games += 1;
    const k = plan.adhesion / 100;
    const happy = sign > 0 ? 5 + k * 8 : sign === 0 ? 2 + k * 3 : 1 + k * 2;
    s.needs.happiness = clamp(s.needs.happiness + happy * (final ? 1.8 : 1));
    s.needs.stress = clamp(s.needs.stress - (sign > 0 ? 3 : 1));
    plan.score += sign > 0 ? 14 : sign === 0 ? 5 : 2;
    const nb = s.people.filter((p) => p.role === 'amigo' || p.role === 'conhecido' || p.role === 'tio' || p.role === 'primo').slice(0, 5);
    for (const p of nb) { p.affinity = clamp(p.affinity + (sign > 0 ? 2 : 1)); p.lastContact = s.now; }
    s.fan.reputation = clamp(s.fan.reputation + (sign > 0 ? 1 : 0));
    const line = sign > 0 ? `A rua explodiu: buzina, fogos e criança correndo de bandeira. 🇧🇷🎉` : sign === 0 ? 'Empate e panelas silenciosas, mas a rua ficou unida.' : 'Silêncio e abraço na calçada. A rua consolou você.';
    notify(s, `Rua pintada: ${name} 🇧🇷`, `${line} (${plan.games}º jogo com a rua montada)`, sign > 0 ? 'sucesso' : 'info');
    flog(s, '🇧🇷', `${plan.games}º jogo na rua: ${f.hg} x ${f.ag}.`);
    if (plan.games === 1) {
      recordMemory(s, { key: `rua-pintada:${plan.cup}:${plan.year}`, category: 'vida', art: '🇧🇷', title: `A rua pintada da ${name} ${plan.year}`, desc: `Mutirão com ${plan.neighbors} vizinho(s), ${plan.items.map((i) => STREET[i].name.toLowerCase()).join(' e ')}. Primeiro jogo: ${f.hg} x ${f.ag}.`, place: '', hue: 130, details: [{ label: 'Adesão', value: `${plan.adhesion}%` }, { label: 'Sua cota', value: brl(plan.paid) }] });
    }
    if (final && sign > 0) {
      plan.champion = true;
      s.needs.happiness = clamp(s.needs.happiness + 10);
      recordMemory(s, { key: `rua-campea:${plan.cup}:${plan.year}`, category: 'titulo', art: '🏆', title: `Campeões na rua: ${name} ${plan.year}`, desc: 'O Brasil levantou a taça e a rua virou carnaval até de madrugada.', place: '', hue: 140, details: [{ label: 'Jogos com a rua', value: String(plan.games) }] });
    }
  }
  if (knock && sign < 0 || final) {
    plan.status = 'desmontada';
    plan.end = sign < 0 ? 'Brasil eliminado' : 'Fim da Copa';
    if (sign < 0) notify(s, 'Desmontando a rua 🥲', `${plan.end}. O varal e a pintura saem com saudade.`, 'info');
  }
}

export function fanCelebrateOnBra(s: GameState, f: Fixture, watched: boolean) { streetOnBra(s, f, watched); }

export function fanCelebrateDaily(s: GameState) {
  const c = cel(s);
  anniversaryEvents(s);
  for (const e of braEditions(s)) {
    const plan = streetOf(s, e.cup, e.year);
    if (plan?.status === 'montando' && s.now >= plan.readyAt) { plan.status = 'pronta'; notify(s, 'Rua pronta! 🇧🇷', 'Pintura seca e bandeirinhas no alto. É só esperar o jogo.', 'sucesso'); }
    if (plan && s.now > e.end + 2 * DAY && plan.status !== 'desmontada') { plan.status = 'desmontada'; plan.end = 'Fim da Copa'; }
    if (!plan && e.start - s.now <= 30 * DAY && e.start > s.now && !c.warned.includes(e.key)) {
      c.warned.push(e.key);
      notify(s, `${CUPS[e.cup].short} chegando 🇧🇷`, `Começa ${fmtDate(e.start)}. Que tal pintar a rua? Perfil › Vida de torcedor › Celebrar.`, 'social');
    }
  }
  // chuva forte borra a pintura? não: festa não leva multa. Só mantemos o relógio.
  void R; void startOfDay; void clubById;
}
