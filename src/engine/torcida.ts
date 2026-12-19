// Torcida organizada: filiação a uma organizada REAL do seu clube (nomes reais,
// regras, preços e agenda simulados). Foco em festa: bateria, bandeirões,
// mosaicos, caravanas, ações sociais, rivalidade saudável nos clássicos,
// carteirinha e mensalidade. Integra ingressos, viagens, sócio, memórias e finanças.
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { torcidaById, torcidasOf, type TorcidaDef } from '../data/torcidas';
import { checkAchievements } from './achievements';
import { charge, type PayMethod } from './finance';
import { clubHue, recordMemory } from './memories';
import { isClassic, isFinal } from './league';
import { doTimedAction } from './sim';
import { DAY, HOUR, MIN, fmtDate, fmtDateTime, startOfDay } from './time';
import { venueOf } from './world';
import type { Fixture, GameState, TorcidaAla, TorcidaMembership, TravelBooking } from './types';
import { R, brl, clamp, notify } from './util';
import { workWindowAt } from './work';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export const SUSPEND_AFTER = 15;

export const ALAS: { id: TorcidaAla; name: string; emoji: string; desc: string }[] = [
  { id: 'arquibancada', name: 'Arquibancada', emoji: '🙌', desc: 'Canta o jogo inteiro e puxa a galera. Sem custo extra.' },
  { id: 'bateria', name: 'Bateria', emoji: '🥁', desc: 'Ensaios rendem 50% mais presença; você toca no jogo.' },
  { id: 'bandeirao', name: 'Bandeirões', emoji: '🚩', desc: 'Oficina de faixas e bandeiras rende 50% mais presença.' },
  { id: 'mosaico', name: 'Mosaico', emoji: '🎨', desc: 'Montar o mosaico custa 40% menos e rende 50% mais presença.' },
];

export const RANKS = [
  { name: 'Calouro', min: 0, emoji: '🌱' },
  { name: 'Componente', min: 100, emoji: '🧣' },
  { name: 'Veterano', min: 400, emoji: '🎖️' },
  { name: 'Liderança', min: 1000, emoji: '📣' },
  { name: 'Lenda da Torcida', min: 2500, emoji: '👑' },
];

export const rankIndex = (presence: number) => RANKS.reduce((acc, r, i) => (presence >= r.min ? i : acc), 0);

export type TorcidaEvent = 'ensaio' | 'oficina' | 'social';

export const EVENTS: Record<TorcidaEvent, { name: string; emoji: string; cost: number; minutes: number; presence: number; cooldownDays: number; desc: string; ala?: TorcidaAla }> = {
  ensaio: { name: 'Ensaio da bateria', emoji: '🥁', cost: 0, minutes: 120, presence: 15, cooldownDays: 5, desc: 'Ritmo, canto e repertório novo na quadra da torcida.', ala: 'bateria' },
  oficina: { name: 'Oficina de faixas e bandeirões', emoji: '🚩', cost: 20, minutes: 150, presence: 12, cooldownDays: 7, desc: 'Pinte e costure as faixas que vão para a arquibancada.', ala: 'bandeirao' },
  social: { name: 'Ação social da torcida', emoji: '🤝', cost: 30, minutes: 180, presence: 30, cooldownDays: 25, desc: 'Arrecadação de alimentos e brinquedos para quem precisa.' },
};

export function ensureTorcida(s: GameState): TorcidaMembership | null {
  if (s.torcida === undefined) s.torcida = null;
  // save antigo: quem já era membro vira filiado da primeira organizada do clube
  if (!s.torcida && s.fan.torcidaMember) {
    const org = torcidasOf(s.character.clubId)[0];
    s.torcida = newMembership(s, org);
  }
  if (s.torcida && !s.fan.torcidaMember) s.fan.torcidaMember = true;
  return s.torcida;
}

function newMembership(s: GameState, org: TorcidaDef): TorcidaMembership {
  return { orgId: org.id, clubId: org.clubId, number: `${org.short.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()}-${R(s).int(10000, 99999)}`, since: s.now, presence: 0, ala: 'arquibancada', caravans: 0, games: 0, attended: [], mosaics: [], rank: 0 };
}

export const myOrg = (s: GameState) => (s.torcida ? torcidaById(s.torcida.orgId) : undefined);

export function torcidaStatus(s: GameState): 'ativo' | 'suspenso' | null {
  const m = ensureTorcida(s);
  if (!m || m.clubId !== s.character.clubId) return null;
  const late = s.finance.bills.some((b) => b.kind === 'torcida' && !b.paid && b.overdueDays >= SUSPEND_AFTER);
  return late ? 'suspenso' : 'ativo';
}
export const torcidaActive = (s: GameState) => torcidaStatus(s) === 'ativo';

export function rankOf(s: GameState) {
  const m = s.torcida;
  return RANKS[rankIndex(m?.presence ?? 0)];
}

/** Desconto da organizada na arquibancada (sobe com a patente). */
export function torcidaTicketOff(s: GameState) {
  if (!torcidaActive(s)) return 0;
  return 0.1 + 0.04 * rankIndex(s.torcida!.presence);
}

/** Desconto nas caravanas oficiais (a organizada fretando o ônibus). */
export function torcidaCaravanOff(s: GameState) {
  return 0.2 + (s.torcida && rankIndex(s.torcida.presence) >= 3 ? 0.05 : 0);
}

export function addPresence(s: GameState, base: number, ala?: TorcidaAla, why?: string) {
  const m = s.torcida;
  if (!m) return 0;
  const gain = Math.round(base * (ala && m.ala === ala ? 1.5 : 1));
  const before = rankIndex(m.presence);
  m.presence += gain;
  const after = rankIndex(m.presence);
  if (after > before) {
    m.rank = after;
    const r = RANKS[after];
    const org = myOrg(s)!;
    notify(s, `Nova patente na ${org.short}! ${r.emoji}`, `Você agora é ${r.name}. Mais desconto na arquibancada e nas caravanas${why ? ` (${why})` : ''}.`, 'sucesso');
    if (after >= 2) {
      recordMemory(s, {
        key: `torcida-patente-${after}`, category: 'clube', art: r.emoji, hue: clubHue(s), place: clubById(m.clubId).stadium,
        title: `${r.name} na ${org.name}`, desc: `Anos de arquibancada, ensaio e estrada renderam uma nova patente na torcida.`,
        details: [{ label: 'Torcida', value: org.name }, { label: 'Patente', value: r.name }, { label: 'Presença', value: String(m.presence) }],
      });
    }
  }
  return gain;
}

// ---------- Filiação ----------

export function joinTorcida(s: GameState, orgId: string, pay: PayMethod = { type: 'saldo' }): Res {
  if (ensureTorcida(s)) return fail('Você já é filiado a uma torcida. Saia dela antes de trocar.');
  const org = torcidaById(orgId);
  if (!org || org.clubId !== s.character.clubId) return fail('Essa torcida não é do seu clube.');
  const res = charge(s, org.adesao, 'futebol', `Adesão à ${org.name}`, pay);
  if (!res.ok) return fail(res.error!);
  s.torcida = newMembership(s, org);
  s.fan.torcidaMember = true;
  s.fan.reputation = clamp(s.fan.reputation + 5);
  s.fan.passion = clamp(s.fan.passion + 2);
  const club = clubById(org.clubId);
  recordMemory(s, {
    key: `torcida:${org.id}`, category: 'clube', art: org.emoji, hue: clubHue(s), place: club.stadium,
    title: `Entrei na ${org.name}`, desc: `Carteirinha nº ${s.torcida.number}. Agora a arquibancada tem lugar marcado, bandeira e uma família de torcedores.`,
    details: [{ label: 'Torcida', value: org.name }, { label: 'Mensalidade', value: brl(org.monthly) }, { label: 'Clube', value: club.name }],
  });
  checkAchievements(s);
  return ok(`Bem-vindo à ${org.name}! Carteirinha ${s.torcida.number}. Mensalidade de ${brl(org.monthly)} na conta do dia 10.`);
}

export function leaveTorcida(s: GameState): Res {
  if (!ensureTorcida(s)) return fail('Você não é filiado.');
  s.torcida = null;
  s.fan.torcidaMember = false;
  return ok('Você saiu da torcida organizada. A presença acumulada foi perdida.');
}

export function setAla(s: GameState, ala: TorcidaAla): Res {
  if (!s.torcida) return fail('Você não é filiado.');
  s.torcida.ala = ala;
  return ok(`Ala: ${ALAS.find((a) => a.id === ala)!.name}.`);
}

// ---------- Agenda da torcida ----------

function busyCheck(s: GameState, cityId: string): string | null {
  if (!torcidaActive(s)) return 'Benefícios suspensos: pague a mensalidade atrasada em Finanças.';
  if (s.location.transit || s.location.cityId !== cityId) return `Esse evento é em ${cityById(cityId).name}.`;
  if (s.activity && s.activity.until > s.now) return 'Você está ocupado agora.';
  return null;
}

export function eventReady(s: GameState, ev: TorcidaEvent): number {
  const last = s.counters[`torcida:${ev}`] ?? 0;
  return last + EVENTS[ev].cooldownDays * DAY;
}

export function doEvent(s: GameState, ev: TorcidaEvent, pay: PayMethod = { type: 'saldo' }): Res {
  const m = ensureTorcida(s);
  const org = myOrg(s);
  if (!m || !org) return fail('Você não é filiado.');
  const e = EVENTS[ev];
  const club = clubById(m.clubId);
  const err = busyCheck(s, club.cityId);
  if (err) return fail(err);
  if (s.now < eventReady(s, ev)) return fail(`Próxima vez a partir de ${fmtDate(eventReady(s, ev))}.`);
  const res = charge(s, e.cost, 'futebol', `${e.name} — ${org.short}`, pay);
  if (!res.ok) return fail(res.error!);
  s.counters[`torcida:${ev}`] = s.now;
  const gain = addPresence(s, e.presence, e.ala, e.name);
  s.needs.happiness = clamp(s.needs.happiness + (ev === 'social' ? 8 : 5));
  s.needs.stress = clamp(s.needs.stress - 4);
  s.fan.reputation = clamp(s.fan.reputation + (ev === 'social' ? 3 : 1));
  s.fan.passion = clamp(s.fan.passion + 0.5);
  meetMembers(s, org);
  if (ev === 'social') {
    recordMemory(s, { key: 'torcida-social', category: 'clube', art: '🤝', hue: clubHue(s), place: cityById(club.cityId).name, title: 'Primeira ação social da torcida', desc: `A ${org.name} foi além do jogo: cestas, brinquedos e muito abraço.`, details: [{ label: 'Torcida', value: org.name }] });
  }
  if (ev === 'ensaio') s.counters['torcida:cantos'] = (s.counters['torcida:cantos'] ?? 0) + 1;
  const work = workWindowAt(s, s.now) || workWindowAt(s, s.now + e.minutes * MIN);
  doTimedAction(s, 'torcida', e.name, e.minutes);
  return ok(`${e.emoji} ${e.name}! +${gain} de presença.${work ? ' ⚠️ Cai no seu horário de trabalho.' : ''}`);
}

/** Conhece integrantes da organizada ao participar das atividades. */
function meetMembers(s: GameState, org: TorcidaDef) {
  const r = R(s);
  for (const p of s.people) {
    if (p.clubId === org.clubId && p.inTorcida && r.chance(0.5)) {
      p.affinity = clamp(p.affinity + 2);
      p.lastContact = s.now;
    }
  }
}

// ---------- Esquenta e mosaico dos jogos em casa ----------

export function myHomeFixtures(s: GameState, limitDays = 30) {
  const my = s.character.clubId;
  return s.league.fixtures
    .filter((f) => !f.played && f.home === my && f.kickoff > s.now && f.kickoff < s.now + limitDays * DAY)
    .sort((a, b) => a.kickoff - b.kickoff);
}

export function mosaicCost(s: GameState, f: Fixture) {
  const base = 25 * (isClassic(f) ? 2 : 1) * (isFinal(f) ? 2 : 1);
  return Math.round(s.torcida?.ala === 'mosaico' ? base * 0.6 : base);
}

export const MOSAIC_MINUTES = 90;

export function prepareMosaic(s: GameState, fixtureId: string, pay: PayMethod = { type: 'saldo' }): Res {
  const m = ensureTorcida(s);
  const org = myOrg(s);
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!m || !org || !f) return fail('Jogo ou filiação não encontrados.');
  if (f.home !== m.clubId || f.played) return fail('O mosaico é montado nos jogos em casa que ainda vão acontecer.');
  if (m.mosaics.includes(f.id)) return fail('Você já ajudou a preparar o mosaico desse jogo.');
  if (f.kickoff - s.now > 14 * DAY) return fail('Os preparativos abrem 14 dias antes do jogo.');
  if (f.kickoff - s.now < (MOSAIC_MINUTES + 60) * MIN) return fail('Tarde demais: faltam menos de 2h30 para o jogo.');
  const err = busyCheck(s, clubById(m.clubId).cityId);
  if (err) return fail(err);
  const cost = mosaicCost(s, f);
  const res = charge(s, cost, 'futebol', `Mosaico ${clubById(f.home).short} x ${clubById(f.away).short} — ${org.short}`, pay);
  if (!res.ok) return fail(res.error!);
  m.mosaics.push(f.id);
  s.needs.happiness = clamp(s.needs.happiness + 3);
  const work = workWindowAt(s, s.now) || workWindowAt(s, s.now + MOSAIC_MINUTES * MIN);
  doTimedAction(s, 'torcida', 'Preparando o mosaico', MOSAIC_MINUTES);
  return ok(`Mosaico de ${clubById(f.home).short} x ${clubById(f.away).short} (${fmtDate(f.kickoff)}) pronto. Esteja no estádio para erguer as folhas!${work ? ' ⚠️ Cai no seu horário de trabalho.' : ''}`);
}

export function esquentaWindow(s: GameState, f: Fixture) {
  return f.home === s.character.clubId && !f.played && f.kickoff - s.now >= 4 * HOUR && f.kickoff - s.now <= 12 * HOUR;
}

export function doEsquenta(s: GameState, fixtureId: string, pay: PayMethod = { type: 'saldo' }): Res {
  const m = ensureTorcida(s);
  const org = myOrg(s);
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!m || !org || !f) return fail('Jogo ou filiação não encontrados.');
  if (!esquentaWindow(s, f)) return fail('O esquenta acontece de 4h a 12h antes de um jogo em casa.');
  if (s.counters[`torcida:esquenta:${f.id}`]) return fail('Você já fez o esquenta desse jogo.');
  const err = busyCheck(s, clubById(m.clubId).cityId);
  if (err) return fail(err);
  const res = charge(s, 30, 'futebol', `Esquenta ${org.short}`, pay);
  if (!res.ok) return fail(res.error!);
  s.counters[`torcida:esquenta:${f.id}`] = 1;
  const gain = addPresence(s, 10);
  s.needs.happiness = clamp(s.needs.happiness + 6);
  s.needs.satiety = clamp(s.needs.satiety + 20);
  meetMembers(s, org);
  doTimedAction(s, 'torcida', 'Esquenta com a torcida', 120);
  return ok(`🍢 Esquenta com a ${org.short}: bandeiras, bateria e lanche. +${gain} de presença.`);
}

// ---------- Gatilhos da simulação ----------

/** Fim de jogo assistido no estádio (chamado em onFullTime). */
export function torcidaOnGame(s: GameState, f: Fixture, result: 'V' | 'E' | 'D', classic: boolean, away: boolean) {
  const m = s.torcida;
  const org = myOrg(s);
  if (!m || !org || !torcidaActive(s)) return;
  m.games += 1;
  const pts = 20 + (classic ? 15 : 0) + (away ? 10 : 0) + (isFinal(f) ? 25 : 0);
  addPresence(s, pts, m.ala === 'arquibancada' ? 'arquibancada' : undefined);
  const venue = venueOf(f);
  if (m.mosaics.includes(f.id) && f.home === m.clubId) {
    const gain = addPresence(s, 30 + (classic ? 20 : 0), 'mosaico');
    s.fan.reputation = clamp(s.fan.reputation + 2);
    notify(s, 'Mosaico erguido! 🎨', `A arquibancada inteira virou desenho na entrada do time (${org.short}). +${gain} de presença.`, 'jogo');
    if (!s.festa?.mosaics[f.id]) recordMemory(s, {
      key: classic ? 'torcida-mosaico-classico' : 'torcida-mosaico', category: 'estadio', art: '🎨', hue: clubHue(s), place: venue.stadium,
      title: classic ? 'Mosaico em dia de clássico' : 'Meu primeiro mosaico',
      desc: `Folhas coloridas, bandeirões e o estádio inteiro cantando: o mosaico da ${org.name} em ${clubById(f.home).short} x ${clubById(f.away).short}.`,
      details: [{ label: 'Torcida', value: org.name }, { label: 'Partida', value: `${clubById(f.home).name} x ${clubById(f.away).name}` }, { label: 'Data', value: fmtDateTime(f.kickoff) }],
    });
  }
  if (classic) {
    const opp = clubById(f.home === m.clubId ? f.away : f.home);
    if (result === 'V') s.fan.reputation = clamp(s.fan.reputation + 2);
    notify(s, result === 'V' ? `Festa na saída: ${org.short} canta o clássico! 🎶` : result === 'E' ? 'Clássico empatado, a torcida segue cantando' : 'Derrota no clássico, mas a torcida não abandona',
      `${org.name} fez a festa contra o ${opp.name} do começo ao fim — sem briga, só canto e bandeira.`, 'jogo');
  }
  // sócio-torcedor + organizada: pontos extras de fidelidade
  if (s.socio && f.home === m.clubId) s.socio.points += 15;
}

/** Chegada de uma caravana oficial: presença e memória. */
export function torcidaOnArrive(s: GameState, b: TravelBooking) {
  const o = b.option;
  const m = s.torcida;
  const org = myOrg(s);
  if (!o.orgId || !m || !org || o.toCity === s.character.homeCityId) return;
  m.caravans += 1;
  const gain = addPresence(s, 25, 'bateria');
  s.fan.reputation = clamp(s.fan.reputation + 2);
  recordMemory(s, {
    key: 'torcida-caravana-oficial', category: 'viagem', art: org.emoji, hue: clubHue(s), place: cityById(o.toCity).name,
    title: `Caravana oficial da ${org.short}`, desc: `Ônibus fretado, bateria no corredor e bandeira na janela até ${cityById(o.toCity).name}.`,
    details: [{ label: 'Torcida', value: org.name }, { label: 'Destino', value: cityById(o.toCity).name }, { label: 'Presença', value: `+${gain}` }],
  });
}

/** Rotina diária: avisos de preparativos e do esquenta. */
export function torcidaDaily(s: GameState) {
  if (!torcidaActive(s)) return;
  const org = myOrg(s);
  if (!org) return;
  const today = startOfDay(s.now);
  for (const f of myHomeFixtures(s, 15)) {
    if (!isClassic(f) && !isFinal(f)) continue;
    const opens = f.kickoff - 14 * DAY;
    if (opens >= today && opens < today + DAY) {
      notify(s, `${org.short}: mosaico do clássico 🎨`, `Preparativos de ${clubById(f.home).short} x ${clubById(f.away).short} abertos (${fmtDate(f.kickoff)}). Veja Social › Torcida.`, 'jogo');
    }
  }
}

// ---------- Rivalidade e clássicos ----------

export interface RivalRow {
  clubId: string;
  v: number;
  e: number;
  d: number;
  gf: number;
  ga: number;
  next: Fixture | null;
  /** 0-100: tamanho da rivalidade (história + jogos recentes) */
  heat: number;
}

export function rivalries(s: GameState): RivalRow[] {
  const my = s.character.clubId;
  return clubById(my).rivals.map((rid) => {
    const games = s.league.fixtures.filter((f) => f.played && ((f.home === my && f.away === rid) || (f.home === rid && f.away === my)));
    let v = 0, e = 0, d = 0, gf = 0, ga = 0;
    for (const f of games) {
      const mine = f.home === my ? f.hg : f.ag, theirs = f.home === my ? f.ag : f.hg;
      gf += mine; ga += theirs;
      const w = f.pens ? ((f.home === my ? f.pens[0] > f.pens[1] : f.pens[1] > f.pens[0]) ? 'v' : 'd') : mine > theirs ? 'v' : mine < theirs ? 'd' : 'e';
      if (w === 'v') v++; else if (w === 'd') d++; else e++;
    }
    const next = s.league.fixtures.filter((f) => !f.played && f.kickoff > s.now && ((f.home === my && f.away === rid) || (f.home === rid && f.away === my))).sort((a, b) => a.kickoff - b.kickoff)[0] ?? null;
    const sameCity = clubById(rid).cityId === clubById(my).cityId;
    const heat = clamp(35 + (sameCity ? 25 : 10) + Math.min(30, games.length * 4) + (d > v ? 5 : 0) + Math.min(10, s.people.filter((p) => p.clubId === rid).length * 3));
    return { clubId: rid, v, e, d, gf, ga, next, heat };
  });
}

/** Provocação saudável com um amigo do rival (afinidade de volta ou menos, mas muita resenha). */
export function provokeRival(s: GameState, rivalClubId: string): Res {
  if (!isRivalOf(s, rivalClubId)) return fail('Esse clube não é rival do seu.');
  const target = s.people.find((p) => p.clubId === rivalClubId);
  if (!target) return fail('Você não conhece nenhum torcedor desse rival. Vá a encontros de torcedores.');
  const r = R(s);
  const key = `torcida:resenha:${rivalClubId}`;
  if (s.now - (s.counters[key] ?? 0) < 3 * DAY) return fail('Já teve resenha recente com esse rival. Deixe passar uns dias.');
  s.counters[key] = s.now;
  const won = r.chance(0.5);
  target.affinity = clamp(target.affinity + (won ? 1 : 3));
  target.lastContact = s.now;
  s.needs.happiness = clamp(s.needs.happiness + (won ? 4 : 2));
  s.fan.passion = clamp(s.fan.passion + 0.4);
  return ok(won ? `Resenha com ${target.name}: você ganhou a rodada de provocação 😂 (sem ofensa, só zoeira).` : `${target.name} devolveu na mesma moeda e vocês riram juntos 🍻.`);
}

const isRivalOf = (s: GameState, id: string) => clubById(s.character.clubId).rivals.includes(id);

// ---------- Resumo para UI ----------

export function seasonUpcomingCaravans(s: GameState) {
  const my = s.character.clubId;
  return s.league.fixtures
    .filter((f) => !f.played && f.kickoff > s.now && f.kickoff < s.now + 30 * DAY && (f.home === my || f.away === my) && venueOf(f).cityId !== s.character.homeCityId)
    .sort((a, b) => a.kickoff - b.kickoff);
}
