// Carreira automática: treinos, propostas, peneiras e resumo semanal sem telas longas.
import { DAY, fmtShortDate, startOfDay, weekday } from './time';
import { careerActive, ensureCareer, acceptOffer, offerVisible, overallOf, specificDrill, applyDrill, tierOf, transferWindowOpen, venueById, drillById, clog, nearBy, signUpPeneira, peneiraOdds } from './career';
import type { CareerOffer, CareerState } from './career';
import { active as activeConds } from './health';
import { condDef } from '../data/health';
import type { GameState } from './types';
import { notify } from './util';

export type AutoFocus = 'equilibrado' | 'posicao' | 'fisico' | 'tecnico';
export type AutoMoves = 'melhor' | 'ficar';

export interface AutoCfg {
  on: boolean;
  focus: AutoFocus;
  /** melhor = aceita proposta claramente melhor; ficar = só renova e só sai se estiver sem clube */
  moves: AutoMoves;
  /** inscreve-se sozinho nas peneiras com boas chances */
  peneiras: boolean;
  weekT?: number;
  snap?: { ovr: number };
  /** último resumo mostrado na tela */
  last?: { t: number; text: string };
  sessions?: number;
}

export const AUTO_DEFAULT: AutoCfg = { on: true, focus: 'equilibrado', moves: 'melhor', peneiras: true };

declare module './career' {
  interface CareerState {
    auto?: AutoCfg;
  }
}

export function autoCfg(c: CareerState): AutoCfg {
  c.auto ??= { ...AUTO_DEFAULT };
  return c.auto;
}
export const autoOn = (s: GameState) => !!s.career && s.career.auto?.on !== false;

export function setAuto(s: GameState, patch: Partial<AutoCfg>) {
  const a = autoCfg(ensureCareer(s));
  Object.assign(a, patch);
  return { ok: true, msg: a.on ? '🤖 Automático ligado.' : 'Automático desligado: você decide tudo.' };
}

function pickDrill(c: CareerState, a: AutoCfg, wd: number): string {
  const spec = specificDrill(c.pos);
  const gk = c.pos === 'GOL';
  const rot = gk ? ['goleiro', 'fisico', 'goleiro', 'tatico', 'tecnica', 'coletivo'] : [spec, 'tecnica', 'fisico', 'tatico', spec, 'coletivo'];
  let id: string;
  if (a.focus === 'posicao') id = wd % 3 === 0 ? 'tatico' : spec;
  else if (a.focus === 'fisico') id = wd % 3 === 0 ? 'velocidade' : 'fisico';
  else if (a.focus === 'tecnico') id = wd % 2 ? 'tecnica' : 'bola-parada';
  else id = rot[wd % 6];
  const d = drillById(id);
  return !d || (d.gk && !gk) ? spec : id;
}

/** Treino por conta própria feito sozinho (sem clube ou nos dias sem treino do clube). */
function autoTrain(s: GameState, c: CareerState, a: AutoCfg) {
  const wd = weekday(s.now);
  if (wd === 0) return;
  if (!careerActive(s)) return;
  const day = startOfDay(s.now);
  if (s.commitments.some((x) => !x.done && x.payload?.career === 'treino' && x.start >= day && x.start < day + DAY)) return;
  if (c.leaveUntil && s.now < c.leaveUntil) return;
  if (s.location.transit || s.location.cityId !== s.character.homeCityId) return;
  if (activeConds(s).some((x) => condDef(x.defId).noExercise)) return;
  const n = s.needs;
  if (n.energy < 35 || n.satiety < 20 || n.sleep < 25) return;
  const venue = venueById(!c.contract && c.enrolled ? c.enrolled : 'rua');
  applyDrill(s, pickDrill(c, a, wd), venue.quality, 1);
  a.sessions = (a.sessions ?? 0) + 1;
}

const rank = (s: GameState, o: CareerOffer) => (o.kind === 'profissional' ? 0 : o.kind === 'emprestimo' ? 1 : 2) * 1000 + tierOf(s, o.clubId) * 100 - o.salary / 1000;

/** Aceita renovações e a melhor proposta (conforme o estilo). */
function autoOffers(s: GameState, c: CareerState, a: AutoCfg) {
  const open = c.offers.filter((o) => s.now <= o.expires && offerVisible(s, o));
  if (!open.length) return;
  const k = c.contract;
  const renew = open.find((o) => o.source === 'renovacao' || o.source === 'promocao');
  let pick: CareerOffer | undefined = renew;
  if (!pick) {
    const others = open.filter((o) => o.source !== 'renovacao' && o.source !== 'promocao').sort((x, y) => rank(s, x) - rank(s, y));
    if (!k) pick = others[0];
    else if (a.moves === 'melhor' && transferWindowOpen(s)) {
      pick = others.find((o) => o.kind === 'profissional' && tierOf(s, o.clubId) <= tierOf(s, k.clubId) && o.salary >= k.salary * 1.3 && (k.kind !== 'base'));
    }
  }
  if (!pick) return;
  const r = acceptOffer(s, pick.id);
  if (r.ok) notify(s, 'Carreira automática 🤖', r.msg, 'sucesso');
}

/** Inscreve em uma peneira com boas chances (só quem está sem clube). */
function autoPeneira(s: GameState, c: CareerState) {
  if (!['amador', 'livre'].includes(c.stage)) return;
  if (c.peneiras.some((p) => p.signed)) return;
  const cand = c.peneiras
    .filter((p) => !p.signed && p.date - 24 * 3600 * 1000 > s.now)
    .map((p) => ({ p, odds: peneiraOdds(s, p), km: nearBy(s, p.clubId) }))
    .filter((x) => x.odds.pct >= 35 && x.p.cost <= Math.max(0, s.finance.balance) * 0.1)
    .sort((x, y) => y.odds.pct - x.odds.pct || x.km - y.km)[0];
  if (!cand) return;
  const r = signUpPeneira(s, cand.p.id);
  if (r.ok) notify(s, 'Peneira marcada 🤖', `Inscrito automaticamente na peneira do ${fmtShortDate(cand.p.date)} (${cand.odds.pct}% de chance).`, 'info');
}

function weekly(s: GameState, c: CareerState, a: AutoCfg) {
  if (weekday(s.now) !== 1 || (a.weekT && s.now - a.weekT < 5 * DAY)) return;
  const ovr = overallOf(c.attrs, c.pos);
  if (a.weekT && a.snap) {
    const rows = c.matches.filter((m) => m.t > s.now - 7 * DAY && m.min > 0);
    const goals = rows.reduce((x, m) => x + m.goals, 0);
    const avg = rows.length ? rows.reduce((x, m) => x + m.rating, 0) / rows.length : 0;
    const d = ovr - a.snap.ovr;
    const pending = c.offers.filter((o) => s.now <= o.expires).length;
    const parts = [
      `${a.sessions ?? 0} treino(s) seus`,
      rows.length ? `${rows.length} jogo(s), nota média ${avg.toFixed(1)}${goals ? `, ${goals} gol(s)` : ''}` : 'sem jogos',
      `nota geral ${ovr}${d ? ` (${d > 0 ? '+' : ''}${d})` : ''}`,
      pending ? `${pending} proposta(s) à espera` : '',
    ].filter(Boolean);
    a.last = { t: s.now, text: parts.join(' • ') };
    notify(s, 'Resumo da semana ⚽🤖', a.last.text, 'info');
    clog(s, '📋', `Semana: ${a.last.text}.`);
  }
  a.weekT = s.now;
  a.snap = { ovr };
  a.sessions = 0;
}

export function autoDaily(s: GameState) {
  const c = s.career;
  if (!c || !careerActive(s)) return;
  const a = autoCfg(c);
  if (!a.on) return;
  autoOffers(s, c, a);
  if (a.peneiras) autoPeneira(s, c);
  autoTrain(s, c, a);
  weekly(s, c, a);
}
