// Festa da torcida: bandeirão personalizado (desenho, tamanho, frase) e mosaico com
// pirotecnia legal nos jogos grandes. Custa dinheiro, conta com a organizada, mexe no
// CLIMA da arquibancada e vira Memória. O placar NÃO muda: é só a vivência da festa.
import { permitOk } from './arena';
import { clubById } from '../data/clubs';
import { charge, type PayMethod } from './finance';
import { isClassic, isFinal } from './league';
import { clubHue, recordMemory } from './memories';
import { doTimedAction } from './sim';
import { addPresence, myOrg, rankIndex, torcidaActive } from './torcida';
import { DAY, MIN, fmtDate, fmtDateTime } from './time';
import type { Fixture, GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { venueOf } from './world';
import { workWindowAt } from './work';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type FlagSize = 'p' | 'm' | 'g';
export type FlagPattern = 'listras' | 'xadrez' | 'faixa' | 'escudo';
export type MosaicTheme = 'escudo' | 'frase' | 'bandeira' | 'tributo';
export type PyroId = 'nenhuma' | 'papel' | 'fumaca' | 'fogos';

export const SIZES: Record<FlagSize, { name: string; meters: string; cost: number; days: number; clima: number; uses: number; people: number }> = {
  p: { name: 'Pequeno', meters: '3 m', cost: 60, days: 1, clima: 4, uses: 8, people: 1 },
  m: { name: 'Médio', meters: '12 m', cost: 180, days: 3, clima: 7, uses: 6, people: 2 },
  g: { name: 'Gigante', meters: '40 m', cost: 450, days: 7, clima: 11, uses: 4, people: 3 },
};
export const PATTERNS: { id: FlagPattern; name: string }[] = [
  { id: 'listras', name: 'Listras' }, { id: 'xadrez', name: 'Xadrez' }, { id: 'faixa', name: 'Faixa' }, { id: 'escudo', name: 'Escudo' },
];
export const PHRASES = ['Aqui é nosso lugar', 'Até o fim, juntos', 'Fé que o jogo vira', 'Nossa casa, nossa festa', 'Obrigado pela vida toda', 'Todo jogo é uma final'];
export const MAX_MSG = 24;

export const THEMES: Record<MosaicTheme, { name: string; emoji: string; cost: number; clima: number; desc: string; big?: boolean }> = {
  escudo: { name: 'Escudo do clube', emoji: '🛡️', cost: 140, clima: 8, desc: 'O setor vira o escudo, folha por folha.' },
  frase: { name: 'Frase gigante', emoji: '🔤', cost: 100, clima: 7, desc: 'Letras de ponta a ponta da arquibancada.' },
  bandeira: { name: 'Bandeira das cores', emoji: '🏳️', cost: 110, clima: 6, desc: 'As cores do clube em ondas.' },
  tributo: { name: 'Tributo ao ídolo', emoji: '🌟', cost: 240, clima: 11, desc: 'Só para clássico ou final: homenagem que arrepia.', big: true },
};
export const PYROS: Record<PyroId, { name: string; emoji: string; cost: number; clima: number; risk: number; fine: number; desc: string }> = {
  nenhuma: { name: 'Sem pirotecnia', emoji: '🚫', cost: 0, clima: 0, risk: 0, fine: 0, desc: 'Só as folhas.' },
  papel: { name: 'Papel picado + luzes', emoji: '🎊', cost: 30, clima: 3, risk: 0, fine: 0, desc: 'Papel picado e luzes de celular. Permitido.' },
  fogos: { name: 'Fogos fora do estádio', emoji: '🎆', cost: 150, clima: 5, risk: 0.05, fine: 80, desc: 'Show na chegada da torcida, na rua. Pequena chance de multa.' },
  fumaca: { name: 'Fumaça colorida', emoji: '💨', cost: 80, clima: 6, risk: 0.2, fine: 150, desc: 'Visual lindo, mas o clube pode ser multado.' },
};

export interface FestaFlag { id: string; name: string; pattern: FlagPattern; size: FlagSize; msg: string; colors: [string, string]; uses: number; readyAt: number }
export interface MosaicPlan { theme: MosaicTheme; pyro: PyroId; helpers: number; paid: number; member: boolean; at: number }
export interface FestaState { flags: FestaFlag[]; carry: Record<string, string>; mosaics: Record<string, MosaicPlan>; fines: number; flagsMade: number }

export function ensureFesta(s: GameState): FestaState {
  if (!s.festa) s.festa = { flags: [], carry: {}, mosaics: {}, fines: 0, flagsMade: 0 };
  return s.festa;
}

const cleanMsg = (t: string) => t.replace(/\s+/g, ' ').replace(/[<>]/g, '').trim().slice(0, MAX_MSG);

/** Desconto da organizada nas encomendas e nas cotas. */
export function festaOff(s: GameState, ala: 'bandeirao' | 'mosaico'): number {
  if (!torcidaActive(s)) return 0;
  return s.torcida?.ala === ala ? 0.4 : 0.25;
}

export function flagCost(s: GameState, size: FlagSize) {
  return Math.round(SIZES[size].cost * (1 - festaOff(s, 'bandeirao')));
}

export function orderFlag(s: GameState, d: { pattern: FlagPattern; size: FlagSize; msg: string; invert?: boolean }, pay: PayMethod = { type: 'saldo' }): Res {
  const sz = SIZES[d.size];
  if (!sz) return fail('Tamanho inválido.');
  const msg = cleanMsg(d.msg);
  if (msg.length < 3) return fail('Escreva uma frase de pelo menos 3 letras.');
  const fe = ensureFesta(s);
  if (fe.flags.length >= 6) return fail('Seu depósito só guarda 6 bandeirões. Use ou descarte um.');
  const club = clubById(s.character.clubId);
  const cost = flagCost(s, d.size);
  const res = charge(s, cost, 'futebol', `Bandeirão ${sz.name.toLowerCase()} — ${msg}`, pay);
  if (!res.ok) return fail(res.error ?? 'Pagamento recusado.');
  const colors: [string, string] = d.invert ? [club.colors[1], club.colors[0]] : [club.colors[0], club.colors[1]];
  const flag: FestaFlag = { id: uid(s, 'flag'), name: `${PATTERNS.find((p) => p.id === d.pattern)?.name ?? 'Bandeirão'} ${sz.name.toLowerCase()}`, pattern: d.pattern, size: d.size, msg, colors, uses: sz.uses, readyAt: s.now + sz.days * DAY };
  fe.flags.push(flag);
  fe.flagsMade += 1;
  s.needs.happiness = clamp(s.needs.happiness + 3);
  return ok(`🚩 Bandeirão ${sz.name.toLowerCase()} (${sz.meters}) encomendado por ${brl(cost)}. Pronto em ${sz.days} dia(s).`);
}

export function discardFlag(s: GameState, id: string): Res {
  const fe = ensureFesta(s);
  const i = fe.flags.findIndex((f) => f.id === id);
  if (i < 0) return fail('Bandeirão não encontrado.');
  fe.flags.splice(i, 1);
  for (const k of Object.keys(fe.carry)) if (fe.carry[k] === id) delete fe.carry[k];
  return ok('Bandeirão doado para a torcida.');
}

const hasTicket = (s: GameState, f: Fixture) => s.tickets.some((t) => t.fixtureId === f.id && (t.status === 'valido' || t.status === 'usado'));
export const canCarry = (s: GameState, f: Fixture) => !f.played && s.now < f.kickoff + 5 * MIN && hasTicket(s, f);

export function carriedFlag(s: GameState, fixtureId: string): FestaFlag | undefined {
  const fe = s.festa;
  const id = fe?.carry[fixtureId];
  return id ? fe!.flags.find((x) => x.id === id) : undefined;
}

export function carryFlag(s: GameState, fixtureId: string, flagId: string): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const fe = ensureFesta(s);
  const flag = fe.flags.find((x) => x.id === flagId);
  if (!f || !flag) return fail('Jogo ou bandeirão não encontrado.');
  if (!canCarry(s, f)) return fail('Só dá para levar bandeirão com ingresso, antes do apito.');
  if (flag.readyAt > s.now) return fail(`Ainda em confecção (pronto ${fmtDate(flag.readyAt)}).`);
  if (flag.uses <= 0) return fail('Esse bandeirão já está gasto.');
  if (fe.carry[f.id]) return fail('Você já escolheu o bandeirão desse jogo.');
  const t = s.tickets.find((x) => x.fixtureId === f.id && (x.status === 'valido' || x.status === 'usado'));
  const crowd = 1 + (t?.companions?.length ?? 0) + (torcidaActive(s) ? 2 : 0);
  if (flag.size !== 'p' && !permitOk(s, f.id, 'custom')) return fail('Bandeirão médio/gigante precisa de autorização da organização do estádio (peça antes).');
  if (crowd < SIZES[flag.size].people) return fail(`Esse tamanho pede ${SIZES[flag.size].people} pessoas para abrir (leve acompanhantes ou vá com a organizada).`);
  fe.carry[f.id] = flag.id;
  s.needs.happiness = clamp(s.needs.happiness + 2);
  return ok(`🚩 "${flag.msg}" vai para a arquibancada. Clima +${SIZES[flag.size].clima}.`);
}

// ---------- Mosaico ----------

export function isBigGame(s: GameState, f: Fixture): boolean {
  if (f.home !== s.character.clubId) return false;
  if (isClassic(f) || isFinal(f)) return true;
  if (['libertadores', 'sulamericana', 'champions', 'intercontinental', 'mundial', 'supercopa', 'recopa'].includes(f.comp)) return true;
  return !!f.stage && /oitav|quart|semi|final|playoff/i.test(f.stage);
}

export const bigGames = (s: GameState, days = 30) =>
  s.league.fixtures.filter((f) => !f.played && f.kickoff > s.now && f.kickoff < s.now + days * DAY && isBigGame(s, f)).sort((a, b) => a.kickoff - b.kickoff);

export const PREP_MINUTES = 120;

export function mosaicPrice(s: GameState, theme: MosaicTheme, pyro: PyroId) {
  const base = THEMES[theme].cost + PYROS[pyro].cost;
  const off = festaOff(s, 'mosaico');
  const mult = off > 0 ? 1 - off : 1.3; // sem organizada, a cota avulsa sai mais cara
  return Math.round(base * mult);
}

/** Adesão do setor (0-100): patente, amigos que ajudam e organizada. */
export function adhesion(s: GameState, helpers: number, member: boolean) {
  return clamp(30 + (member ? 15 + rankIndex(s.torcida?.presence ?? 0) * 8 : 0) + helpers * 8, 0, 100);
}
export const quality = (adh: number): { id: 'simples' | 'bom' | 'perfeito'; label: string; mult: number } =>
  adh >= 80 ? { id: 'perfeito', label: 'Perfeito', mult: 1.35 } : adh >= 50 ? { id: 'bom', label: 'Bom', mult: 1 } : { id: 'simples', label: 'Simples', mult: 0.6 };

export function planMosaic(s: GameState, fixtureId: string, theme: MosaicTheme, pyro: PyroId, pay: PayMethod = { type: 'saldo' }): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const th = THEMES[theme];
  if (!f || !th || !PYROS[pyro]) return fail('Jogo não encontrado.');
  if (!isBigGame(s, f) || f.played) return fail('Mosaico é para jogos grandes do seu time em casa.');
  if (th.big && !isClassic(f) && !isFinal(f)) return fail('O tributo ao ídolo fica para clássico ou final.');
  const fe = ensureFesta(s);
  if (fe.mosaics[f.id]) return fail('O mosaico desse jogo já está planejado.');
  if (f.kickoff - s.now > 14 * DAY) return fail('Os preparativos abrem 14 dias antes do jogo.');
  if (f.kickoff - s.now < (PREP_MINUTES + 60) * MIN) return fail('Tarde demais: faltam menos de 3h para o jogo.');
  const club = clubById(f.home);
  if (s.location.transit || s.location.cityId !== club.cityId) return fail(`Os preparativos são em ${club.name}.`);
  if (s.activity && s.activity.until > s.now) return fail('Você está ocupado agora.');
  const member = torcidaActive(s);
  const price = mosaicPrice(s, theme, pyro);
  const res = charge(s, price, 'futebol', `Mosaico ${th.name} — ${club.short} x ${clubById(f.away).short}`, pay);
  if (!res.ok) return fail(res.error ?? 'Pagamento recusado.');
  fe.mosaics[f.id] = { theme, pyro, helpers: 0, paid: price, member, at: s.now };
  if (member && s.torcida && !s.torcida.mosaics.includes(f.id)) s.torcida.mosaics.push(f.id);
  s.needs.happiness = clamp(s.needs.happiness + 3);
  const work = workWindowAt(s, s.now) || workWindowAt(s, s.now + PREP_MINUTES * MIN);
  doTimedAction(s, 'torcida', 'Montando o mosaico', PREP_MINUTES);
  return ok(`${th.emoji} Mosaico "${th.name}" planejado (${brl(price)}). Chame amigos para ajudar e esteja no estádio!${work ? ' ⚠️ Cai no seu horário de trabalho.' : ''}`);
}

export function helperCandidates(s: GameState) {
  const my = s.character.clubId;
  return s.people.filter((p) => p.clubId === my && p.affinity >= 25);
}

export function callHelpers(s: GameState, fixtureId: string): Res {
  const fe = ensureFesta(s);
  const plan = fe.mosaics[fixtureId];
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!plan || !f || f.played) return fail('Planeje o mosaico antes de chamar a galera.');
  if (plan.helpers > 0) return fail('Você já chamou a galera para ajudar.');
  const list = helperCandidates(s).slice(0, 6);
  if (!list.length) return fail('Nenhum amigo seu torce pelo mesmo clube (ou a amizade está fraca).');
  const r = R(s);
  let n = 0;
  for (const p of list) {
    if (!r.chance(0.35 + p.affinity / 200)) continue;
    n++;
    p.affinity = clamp(p.affinity + 3);
    p.lastContact = s.now;
  }
  plan.helpers = n;
  if (n === 0) return ok('Ninguém conseguiu ajudar dessa vez. Tente outro mosaico.');
  s.needs.happiness = clamp(s.needs.happiness + 2);
  return ok(`🤝 ${n} amigo(s) toparam ajudar a pintar e dobrar as folhas. Adesão do setor subiu.`);
}

export function mosaicInfo(s: GameState, fixtureId: string) {
  const plan = s.festa?.mosaics[fixtureId];
  if (!plan) return null;
  const adh = adhesion(s, plan.helpers, plan.member);
  const q = quality(adh);
  return { plan, adh, q, clima: Math.round(THEMES[plan.theme].clima * q.mult) + PYROS[plan.pyro].clima };
}

// ---------- Efeito na arquibancada ----------

const MAX_FESTA = 20;
const FADE_MIN = 35;

/** Bônus de clima da festa: bandeirão fica; mosaico e pirotecnia valem na entrada e esmaecem. */
export function festaBonus(s: GameState, fixtureId: string, elapsed: number): number {
  const fl = carriedFlag(s, fixtureId);
  const base = fl ? SIZES[fl.size].clima : 0;
  const mi = mosaicInfo(s, fixtureId);
  const fade = Math.max(0, 1 - Math.max(0, elapsed) / FADE_MIN);
  return Math.min(MAX_FESTA, Math.round(base + (mi ? mi.clima * fade : 0)));
}

export function festaLine(s: GameState, fixtureId: string, elapsed: number): string | null {
  if (elapsed >= 4) return null;
  const mi = mosaicInfo(s, fixtureId);
  if (mi) {
    const th = THEMES[mi.plan.theme];
    return `${th.emoji} Mosaico ${mi.q.label.toLowerCase()} de "${th.name}" erguido${mi.plan.pyro !== 'nenhuma' ? ` com ${PYROS[mi.plan.pyro].name.toLowerCase()}` : ''}!`;
  }
  const fl = carriedFlag(s, fixtureId);
  return fl ? `🚩 "${fl.msg}" — o bandeirão ${SIZES[fl.size].meters} passa por cima do setor.` : null;
}

/** Fim de jogo no estádio: desgaste do bandeirão, multa de pirotecnia, memória e reputação. */
export function festaOnFullTime(s: GameState, f: Fixture) {
  const fe = s.festa;
  if (!fe) return;
  const club = clubById(s.character.clubId);
  const fl = carriedFlag(s, f.id);
  if (fl) {
    fl.uses -= 1;
    s.fan.reputation = clamp(s.fan.reputation + 1);
    if (fl.uses <= 0) {
      notify(s, 'Bandeirão aposentado 🚩', `"${fl.msg}" rasgou de tanto voar. Hora de encomendar outro.`, 'info');
      fe.flags = fe.flags.filter((x) => x.id !== fl.id);
      delete fe.carry[f.id];
    }
  }
  const mi = mosaicInfo(s, f.id);
  if (!mi) return;
  const th = THEMES[mi.plan.theme];
  const py = PYROS[mi.plan.pyro];
  const gain = s.torcida && mi.plan.member ? addPresence(s, Math.round(25 * mi.q.mult), 'mosaico', 'mosaico') : 0;
  s.needs.happiness = clamp(s.needs.happiness + (mi.q.id === 'perfeito' ? 9 : mi.q.id === 'bom' ? 6 : 3));
  s.fan.reputation = clamp(s.fan.reputation + (mi.q.id === 'perfeito' ? 3 : 2));
  s.fan.passion = clamp(s.fan.passion + (mi.q.id === 'perfeito' ? 0.6 : 0.3));
  let fined = 0;
  if (py.risk > 0 && R(s).chance(py.risk)) {
    fined = py.fine;
    const res = charge(s, fined, 'futebol', `Multa do clube (${py.name})`, { type: 'saldo' });
    fe.fines += fined;
    s.fan.reputation = clamp(s.fan.reputation - 2);
    notify(s, 'Multa por pirotecnia ⚠️', `O clube foi multado por ${py.name.toLowerCase()}${res.ok ? ` e você dividiu a conta (${brl(fined)})` : ''}. Reputação -2.`, 'alerta');
  }
  const classic = isClassic(f);
  recordMemory(s, {
    key: `festa-mosaico:${f.id}`, category: 'estadio', art: th.emoji, hue: clubHue(s), place: venueOf(f).stadium,
    title: mi.q.id === 'perfeito' ? `Mosaico perfeito: ${th.name}` : `Mosaico: ${th.name}`,
    desc: `${classic ? 'Dia de clássico. ' : ''}A arquibancada virou "${th.name.toLowerCase()}" na entrada do ${club.short}${py.cost ? ` com ${py.name.toLowerCase()}` : ''}. Adesão do setor ${mi.adh}%.`,
    details: [{ label: 'Partida', value: `${clubById(f.home).name} x ${clubById(f.away).name}` }, { label: 'Data', value: fmtDateTime(f.kickoff) }, { label: 'Qualidade', value: mi.q.label }, { label: 'Amigos ajudando', value: String(mi.plan.helpers) }, ...(fined ? [{ label: 'Multa', value: brl(fined) }] : [])],
  });
  notify(s, `Festa na arquibancada ${th.emoji}`, `Mosaico ${mi.q.label.toLowerCase()} erguido${gain ? ` (+${gain} de presença)` : ''}.`, 'jogo');
  const org = myOrg(s);
  if (org && mi.plan.member && mi.q.id === 'perfeito') notify(s, `${org.short} comemora`, 'O mosaico saiu perfeito e a organizada agradece a ajuda.', 'sucesso');
}
