// Modo Carreira: o personagem treina para virar jogador profissional.
// Etapas: amador (treino por conta, escolinha, várzea) → peneiras → base → profissional
// (contrato, salário, jogos, propostas, empréstimo, transferência) → aposentadoria.
//
// Tudo fica em s.career (ensureCareer cria; saves antigos migram sem trocar SAVE_VERSION).
// Integra com: agenda (compromissos de treino e jogo), saúde (condicionamento, lesões, sono),
// trabalho (pedir demissão ao assinar), dinheiro (salário líquido, escolinha, empresário),
// amizades e Resenha (reações), Viagens (peneiras em outras cidades), Memórias e conquistas.
// Os jogos como jogador saem de engine/careerPlay.ts.

import {
  AGENTS, DRILLS, NATIONAL, POSITIONS, VENUES, agentById, drillById, posDef, proSalary, venueById, youthStipend,
  SCOUT_STARS, ROLE_NAME, TIER_NAME,
  type AgentDef, type AttrId, type Pos, type Role, type Tier, type VenueId,
} from '../data/career';
import { CLUBS, LOWER_CLUBS, SERIE_B_CLUBS, clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { charge, earn } from './finance';
import { unlock } from './achievements';
import { recordMemory, clubHue } from './memories';
import { ensureHealth, active as activeConds, getSick } from './health';
import { chatForPerson } from './phone';
import { sendFrom } from './chatSpont';
import { divisionsOf } from './league';
import { quitJob } from './work';
import { doTimedAction, startActivity } from './sim';
import { pushEvent } from './events';
import { DAY, HOUR, MIN, ageAt, dateParts, dayKey, fmtDate, hourOf, mk, startOfDay, weekday } from './time';
import type { Commitment, GameState, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { careerPlayCommitment, maybeShadyAgent, resolveCareerEvent } from './careerPlay';
import { autoDaily, autoOn } from './careerAuto';
import { condDef } from '../data/health';

export type { Pos, AttrId, Tier, Role };
export interface Res { ok: boolean; msg: string }
export const ok = (msg: string): Res => ({ ok: true, msg });
export const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Tipos ----------

export type Stage = 'nenhum' | 'amador' | 'base' | 'pro' | 'livre' | 'aposentado';
export type ContractKind = 'base' | 'profissional' | 'emprestimo';

export interface CareerContract {
  clubId: string;
  kind: ContractKind;
  from: number;
  to: number;
  /** salário (ou ajuda de custo) mensal bruto */
  salary: number;
  winBonus: number;
  goalBonus: number;
  /** multa rescisória */
  fine: number;
  /** empréstimo: contrato original com o clube dono do passe */
  parent?: CareerContract;
}

export interface CareerOffer {
  id: string;
  clubId: string;
  kind: ContractKind;
  source: 'peneira' | 'proposta' | 'renovacao' | 'promocao' | 'emprestimo' | 'indicacao';
  years: number;
  salary: number;
  winBonus: number;
  goalBonus: number;
  fine: number;
  /** luvas (bônus de assinatura) */
  luvas: number;
  /** valor da transferência entre clubes, em milhões (informativo) */
  fee: number;
  expires: number;
  note: string;
  countered?: boolean;
}

export interface Peneira {
  id: string;
  clubId: string;
  date: number;
  cost: number;
  kind: 'base' | 'profissional';
  /** indicação de alguém conhecido */
  ref?: string;
  signed?: boolean;
  /** resultado da peneira (guardado para a lista) */
  result?: string;
}

export interface MatchRow {
  t: number;
  clubId: string;
  opp: string;
  home: boolean;
  hg: number;
  ag: number;
  comp: string;
  kind: 'oficial' | 'base' | 'varzea';
  role: 'titular' | 'banco' | 'nao-jogou' | 'dm' | 'suspenso' | 'fora';
  min: number;
  rating: number;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  note?: string;
  fixtureId?: string;
}

export interface SeasonLine {
  season: number;
  clubId: string;
  apps: number;
  starts: number;
  min: number;
  goals: number;
  assists: number;
  ratingSum: number;
  rated: number;
  yellows: number;
  reds: number;
  cleanSheets: number;
}

export interface Trophy { t: number; season: number; name: string; clubId: string }

export interface CareerState {
  stage: Stage;
  since: number;
  pos: Pos;
  foot: 'd' | 'e';
  attrs: Record<AttrId, number>;
  /** teto de desenvolvimento (oculto; o olheiro dá uma ideia) */
  pot: number;
  fame: number;
  /** confiança do treinador (0-100) */
  trust: number;
  /** ritmo de jogo (0-100) */
  forma: number;
  /** visibilidade para olheiros (0-100) */
  visibility: number;
  contract: CareerContract | null;
  history: { clubId: string; kind: ContractKind; from: number; to: number; reason: string }[];
  offers: CareerOffer[];
  peneiras: Peneira[];
  /** clube → quando pode tentar peneira de novo */
  cooldown: Record<string, number>;
  enrolled: VenueId | null;
  enrolledSince?: number;
  agent: { id: string; since: number } | null;
  matches: MatchRow[];
  stats: SeasonLine[];
  trophies: Trophy[];
  /** quantos títulos de cada clube já foram vistos em league.titles */
  seenTitles: Record<string, number>;
  suspended: number;
  yellowAcc: number;
  /** treinos por dia (dayKey → quantidade) e sessões dos últimos 30 dias */
  sessions: { t: number; id: string }[];
  /** faltas sem justificativa no mês */
  missed: number;
  leaveUntil?: number;
  lastLeaveAsk?: number;
  listed?: boolean;
  /** salário atrasado */
  owed: number;
  owedSince?: number;
  pendingPay?: { t: number; amount: number; why: string } | null;
  /** noite fora antes do jogo */
  hangoverUntil?: number;
  /** cirurgia/lesão grave pendente de decisão */
  marks: Record<string, number>;
  /** jogos já processados (evita contar duas vezes) */
  done: string[];
  /** convocações */
  caps: { sub20: number; principal: number };
  earned: number;
  log: { t: number; emoji: string; text: string }[];
  retired?: { t: number; reason: string };
  /** sequência sem jogar */
  benchRun: number;
  /** temporada vista na última virada */
  season: number;
  lastEvolve?: string;
  lastOffers?: string;
  injuries: number;
}

declare module './types' {
  interface GameState {
    /** Modo Carreira de jogador (engine/career.ts; ensureCareer cria). */
    career?: CareerState;
  }
}

const emptyAttrs = (): Record<AttrId, number> => ({ ritmo: 30, chute: 30, passe: 30, drible: 30, defesa: 30, fisico: 30, mental: 30, goleiro: 10 });

const emptyCareer = (s: GameState): CareerState => ({
  stage: 'nenhum', since: s.now, pos: 'MEI', foot: 'd', attrs: emptyAttrs(), pot: 70, fame: 0, trust: 55, forma: 40, visibility: 0,
  contract: null, history: [], offers: [], peneiras: [], cooldown: {}, enrolled: null, agent: null, matches: [], stats: [], trophies: [],
  seenTitles: {}, suspended: 0, yellowAcc: 0, sessions: [], missed: 0, owed: 0, marks: {}, done: [], caps: { sub20: 0, principal: 0 },
  earned: 0, log: [], benchRun: 0, season: s.league.season, injuries: 0,
});

export function ensureCareer(s: GameState): CareerState {
  if (!s.career) s.career = emptyCareer(s);
  const c = s.career;
  c.offers ??= [];
  c.peneiras ??= [];
  c.matches ??= [];
  c.stats ??= [];
  c.trophies ??= [];
  c.marks ??= {};
  c.done ??= [];
  c.log ??= [];
  c.sessions ??= [];
  c.cooldown ??= {};
  c.seenTitles ??= {};
  c.history ??= [];
  c.caps ??= { sub20: 0, principal: 0 };
  return c;
}

/** Leitura sem alterar o estado. */
export const careerView = (s: GameState): CareerState => s.career ?? emptyCareer(s);
export const careerOn = (s: GameState) => !!s.career && s.career.stage !== 'nenhum';
export const careerActive = (s: GameState) => !!s.career && ['amador', 'base', 'pro', 'livre'].includes(s.career.stage);

export const clog = (s: GameState, emoji: string, text: string) => {
  const c = ensureCareer(s);
  c.log.unshift({ t: s.now, emoji, text });
  if (c.log.length > 80) c.log.length = 80;
};

// ---------- Números do jogador ----------

export const ageOf = (s: GameState) => ageAt(s.character.birth, s.now);

export function overallOf(attrs: Record<AttrId, number>, pos: Pos): number {
  const w = posDef(pos).w;
  let v = 0;
  for (const a of Object.keys(w) as AttrId[]) v += attrs[a] * w[a];
  return Math.round(v);
}
export const overall = (s: GameState) => overallOf(ensureCareer(s).attrs, ensureCareer(s).pos);
export const overallView = (s: GameState) => { const c = careerView(s); return overallOf(c.attrs, c.pos); };

export const stars = (c: CareerState) => SCOUT_STARS(c.pot);

/** Teto de cada atributo: o potencial, mais no que importa para a posição e menos no resto. */
export function attrCap(c: CareerState, a: AttrId): number {
  const wt = posDef(c.pos).w[a];
  if (a === 'goleiro' && c.pos !== 'GOL') return 25;
  return clamp(c.pot + (wt >= 0.15 ? 8 : wt >= 0.06 ? 0 : -10), 30, 99);
}

/** Quanto o corpo e a cabeça ainda respondem ao treino nessa idade. */
export function ageGrowth(age: number, a: AttrId): number {
  const g = age <= 16 ? 1.25 : age <= 20 ? 1.2 : age <= 24 ? 1 : age <= 27 ? 0.7 : age <= 30 ? 0.4 : age <= 33 ? 0.2 : 0.1;
  return ['mental', 'goleiro', 'defesa', 'passe'].includes(a) ? Math.max(g, age >= 25 ? 0.5 : g) : g;
}

export function tierOf(s: GameState, clubId: string): Tier {
  const d = divisionsOf(s.league);
  return d.a.includes(clubId) ? 1 : d.b.includes(clubId) ? 2 : 3;
}
export const clubLevel = (s: GameState, clubId: string) => s.league.strength[clubId] ?? clubById(clubId).strength;
const youthLevel = (level: number) => level * 0.66 - 2;

/** Clubes que o jogo permite: Séries A, B e clubes de estadual/Série C. */
export const careerClubs = () => [...CLUBS, ...SERIE_B_CLUBS, ...LOWER_CLUBS];

export const agentOf = (c: CareerState): AgentDef | undefined => (c.agent ? agentById(c.agent.id) : undefined);

// ---------- Papel no elenco ----------

export function roleOf(s: GameState): Role {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k) return 'fora';
  const ovr = overallOf(c.attrs, c.pos);
  let role: Role;
  if (k.kind === 'base') {
    const delta = ovr - youthLevel(clubLevel(s, k.clubId)) + (ageOf(s) <= 16 ? 3 : 0);
    role = delta >= 2 ? 'titular' : delta >= -3 ? 'rotacao' : delta >= -8 ? 'reserva' : 'fora';
  } else {
    const squad = s.league.squads[k.clubId] ?? [];
    const pd = posDef(c.pos);
    const ahead = squad.filter((p) => p.pos === c.pos && p.overall > ovr).length;
    role = c.pos === 'GOL' ? (ahead === 0 ? 'titular' : ahead === 1 ? 'reserva' : 'fora')
      : ahead < pd.slots ? 'titular' : ahead === pd.slots ? 'rotacao' : ahead === pd.slots + 1 ? 'reserva' : 'fora';
  }
  const order: Role[] = ['fora', 'reserva', 'rotacao', 'titular'];
  let i = order.indexOf(role);
  if (c.trust < 25) i = Math.max(0, i - 1);
  else if (c.trust > 82 && i === 2) i = 3;
  return order[i];
}

/** Concorrente direto do mesmo setor (para a tela). */
export function rivalInPosition(s: GameState) {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k || k.kind === 'base') return null;
  const squad = (s.league.squads[k.clubId] ?? []).filter((p) => p.pos === c.pos).sort((a, b) => b.overall - a.overall);
  return squad[Math.min(posDef(c.pos).slots - 1, squad.length - 1)] ?? null;
}

// ---------- Início ----------

export const careerMinAge = 13;
export const careerMaxAge = 34;

export function startCareer(s: GameState, pos: Pos, foot: 'd' | 'e'): Res {
  const c = ensureCareer(s);
  if (c.stage !== 'nenhum') return fail('Você já começou a carreira.');
  const age = ageOf(s);
  if (age < careerMinAge) return fail('Muito novo para começar uma carreira.');
  if (age > careerMaxAge) return fail('Aos 35 o sonho profissional passou, mas a pelada de fim de semana segue firme!');
  if (s.location.transit) return fail('Você está em trânsito.');
  const r = R(s);
  const h = ensureHealth(s);
  const pd = posDef(pos);
  const attrs = emptyAttrs();
  const maturity = Math.min(age - 14, 8) * 0.9;
  for (const a of Object.keys(attrs) as AttrId[]) {
    if (a === 'goleiro') { attrs[a] = pos === 'GOL' ? 28 + r.int(0, 8) : 8 + r.int(0, 6); continue; }
    attrs[a] = clamp(Math.round(26 + pd.w[a] * 62 + maturity + r.normal(0, 3.5) + (h.fitness - 40) / 10 * (a === 'fisico' || a === 'ritmo' ? 1 : 0.3)), 18, 62);
  }
  const base = 52 + r.int(0, 36) + (r.chance(0.08) ? r.int(4, 10) : 0);
  c.pot = clamp(Math.round(base - Math.max(0, age - 18) * 1.9), 38, 96);
  c.pos = pos;
  c.foot = foot;
  c.attrs = attrs;
  c.stage = 'amador';
  c.since = s.now;
  c.season = s.league.season;
  c.forma = 35;
  c.fame = 1;
  c.visibility = 2;
  c.trust = 55;
  clog(s, '🌱', `Decidiu virar jogador profissional (${pd.name.toLowerCase()}).`);
  unlock(s, 'carreira-inicio');
  recordMemory(s, { key: 'carreira-inicio', category: 'vida', title: 'O sonho de ser jogador começou', desc: `Aos ${age} anos, decidiu apostar tudo na bola como ${pd.name.toLowerCase()}.`, place: cityById(s.location.cityId).name, art: '🌱', hue: clubHue(s), details: [{ label: 'Posição', value: pd.name }, { label: 'Idade', value: `${age} anos` }], silent: true });
  reactPeople(s, 'comeco');
  scheduleWeek(s);
  return ok(`⚽ Carreira iniciada como ${pd.name.toLowerCase()}! Nota geral ${overallOf(attrs, pos)}. Treine, jogue na várzea e vá às peneiras. Primeiro palpite do olheiro: ${'⭐'.repeat(SCOUT_STARS(c.pot))} de potencial.`);
}

// ---------- Reações de pessoas ----------

const FAN_REACT: Record<string, { pai: string[]; amigo: string[]; parceiro: string[] }> = {
  comeco: {
    pai: ['filho, vai com tudo! confio em você 💪', 'a mãe já tá contando pra vizinhança kkk, mas vai com cuidado, tá?'],
    amigo: ['vai virar jogador?? 😳 conta comigo pra torcer!', 'olha o craque!! me dá um ingresso quando chegar lá kkkk'],
    parceiro: ['vou te apoiar em tudo, mas não esquece de mim 🥰', 'que orgulho de você correr atrás do sonho ❤️'],
  },
  assinou: {
    pai: ['SEU PAI TÁ CHORANDO AQUI 😭 parabéns, meu filho!', 'a família inteira tá comemorando! 🎉'],
    amigo: ['FECHOU CONTRATO?? absurdo! 🔥', 'do bairro pro profissional, fera! 👏'],
    parceiro: ['estou muito orgulhosa(o) de você! 😍', 'vamos dar um jeito na distância, tá? te amo'],
  },
  gol: {
    pai: ['VI SEU GOL NA TV!! 😭⚽', 'que golaço, filho! a mãe gravou o jogo inteiro'],
    amigo: ['MANO VOCÊ FEZ GOL!!! 🤯', 'golaço, craque! já tô com a camisa com seu nome'],
    parceiro: ['que gol lindo!! te amo 😘', 'gritei sozinha(o) na sala 🤭'],
  },
  lesao: {
    pai: ['filho, se cuida. a recuperação vem com paciência, tá? ❤️', 'não se cobra, vai passar'],
    amigo: ['mano, força aí. qualquer coisa tô aqui, fala comigo', 'vai voltar mais forte, tenho certeza 🙏'],
    parceiro: ['vou cuidar de você nessa recuperação, tá? 🥺', 'estou aqui com você, sempre'],
  },
  rival: {
    pai: ['filho... justo esse clube? seu avô ficaria revoltado 😅', 'bom, o que importa é a sua carreira...'],
    amigo: ['TRAIDOR!!! 😂😂 (brincadeira... mais ou menos)', 'você assinou com quem?? 😳 vou ter que parar de te seguir kkk'],
    parceiro: ['você tem certeza? seu time do coração... mas apoio sua decisão', 'a gente se acostuma, né'],
  },
  coracao: {
    pai: ['DEFENDER O CORINTHIANS!! seu pai tá sem palavras 😭🖤🤍', 'o sonho de qualquer um da família, meu filho!'],
    amigo: ['VAI DEFENDER O NOSSO TIME??? 😭🖤🤍 NÃO ACREDITO', 'meu amigo no Timão!! preciso de camisa autografada já'],
    parceiro: ['seu sonho de criança virando realidade ❤️', 'você merece cada segundo disso'],
  },
  aposentou: {
    pai: ['que carreira, filho. a gente tem muito orgulho 🥹', 'agora é descansar um pouco, você merece'],
    amigo: ['lenda! 👏👏 o bar vai ficar pequeno pras suas histórias', 'agora é só churrasco e história pra contar kkk'],
    parceiro: ['agora a gente aproveita mais, juntos 🥰', 'te admiro demais'],
  },
};

/** Algumas pessoas reagem pelo celular (Resenha). */
export function reactPeople(s: GameState, kind: keyof typeof FAN_REACT, extra?: string) {
  const lines = FAN_REACT[kind];
  if (!lines) return;
  const r = R(s);
  const kin = s.people.filter((p) => p.role === 'pai' || p.role === 'mae');
  const friends = s.people.filter((p) => p.role === 'amigo');
  const partner = s.people.find((p) => p.id === s.relationship.partnerId);
  const send = (p: Person | undefined, pool: string[]) => {
    if (!p) return;
    try {
      sendFrom(s, chatForPerson(s, p.id), p, [extra ?? r.pick(pool)]);
    } catch { /* sem celular ainda */ }
  };
  if (kin.length) send(r.pick(kin), lines.pai);
  if (friends.length) send(r.pick(friends), lines.amigo);
  if (partner && (kind !== 'gol' || r.chance(0.5))) send(partner, lines.parceiro);
}

// ---------- Treino ----------

const sessionsSince = (c: CareerState, t: number) => c.sessions.filter((x) => x.t >= t).length;
export const sessionsToday = (s: GameState) => ensureCareer(s).sessions.filter((x) => startOfDay(x.t) === startOfDay(s.now)).length;

/** Aplica um treino aos atributos. Devolve a variação da nota geral e uma lesão, se houver. */
export function applyDrill(s: GameState, drillId: string, quality: number, mult = 1, opts: { club?: boolean } = {}): { delta: number; injured: string | null; tired: boolean } {
  const c = ensureCareer(s);
  const d = drillById(drillId)!;
  const r = R(s);
  const age = ageOf(s);
  const n = s.needs;
  const h = ensureHealth(s);
  const before = overallOf(c.attrs, c.pos);
  const tired = n.energy < 22;
  const fatigue = (tired ? 0.55 : 1) * (n.stress > 75 ? 0.85 : 1) * (n.sleep < 30 ? 0.8 : 1) * (1 + (h.fitness - 40) / 400);
  const extra = opts.club ? 1 : 1;
  for (const [a, wt] of Object.entries(d.w) as [AttrId, number][]) {
    const cap = attrCap(c, a);
    const room = clamp((cap - c.attrs[a]) / 30, 0, 1);
    const inc = 0.22 * wt * quality * ageGrowth(age, a) * room * fatigue * mult * extra * r.int(70, 130) / 100;
    c.attrs[a] = Math.min(cap, Math.round((c.attrs[a] + inc) * 100) / 100);
  }
  // corpo
  h.fitness = clamp(h.fitness + (0.4 + d.risk * 12) * (1 - h.fitness / 112) * mult);
  h.workouts.push({ t: s.now, id: 'treino-futebol' });
  if (h.workouts.length > 80) h.workouts = h.workouts.filter((x) => s.now - x.t < 45 * DAY);
  n.energy = clamp(n.energy - d.energy * (1.15 - h.fitness / 250));
  n.stress = clamp(n.stress + (d.risk > 0.02 ? 1 : -0.5));
  n.satiety = clamp(n.satiety - d.energy * 0.3);
  c.sessions.push({ t: s.now, id: d.id });
  c.sessions = c.sessions.filter((x) => s.now - x.t < 35 * DAY);
  c.forma = clamp(c.forma + 0.5);
  // lesão de treino
  let injured: string | null = null;
  if (d.risk > 0) {
    const risk = d.risk * (opts.club ? 0.7 : 1) * (1.7 - h.fitness / 100) * (tired ? 1.8 : 1) * (age > 30 ? 1.3 : 1) * (mult > 1.5 ? 1.5 : 1);
    if (r.chance(risk)) injured = injure(s, 0.1, 'no treino');
  }
  return { delta: overallOf(c.attrs, c.pos) - before, injured, tired };
}

/** Sorteia e aplica uma lesão. `severe` = chance de lesão grave. Devolve o id da condição. */
export function injure(s: GameState, severe: number, where: string): string | null {
  const c = ensureCareer(s);
  const r = R(s);
  const x = r.next();
  const id = x < severe * 0.45 ? 'ligamento' : x < severe ? 'fratura' : r.pick(['estiramento', 'estiramento', 'torcao', 'torcao', 'tendinite', 'lombalgia']);
  const cond = getSick(s, id, { diagnosed: true, cause: where });
  if (!cond) return null;
  c.injuries += 1;
  if (c.contract && c.contract.kind !== 'emprestimo' || c.contract) {
    // departamento médico do clube acelera a volta
    cond.until = s.now + Math.round((cond.until - s.now) * (c.contract!.kind === 'base' ? 0.85 : 0.75));
  } else if (c.enrolled && venueById(c.enrolled).physio) {
    cond.until = s.now + Math.round((cond.until - s.now) * 0.85);
  }
  clog(s, '🩼', `Lesão ${where}: ${id}.`);
  reactPeople(s, 'lesao');
  if (id === 'ligamento') {
    pushEvent(s, {
      title: 'Lesão grave no joelho 🩼', emoji: '🩼',
      body: 'Os exames mostram rompimento do ligamento cruzado. A recuperação leva muitos meses. Como fazer a cirurgia?',
      options: [
        { label: 'Cirurgia pelo clube/SUS', action: 'car-cirurgia:clube', hint: 'Grátis, recuperação padrão, mais risco de sequela' },
        { label: 'Cirurgião especialista (R$ 38.000)', action: 'car-cirurgia:particular', hint: 'Volta mais rápido e com menos risco de sequela' },
      ],
      data: { condId: cond.id },
    });
  }
  return id;
}

export function trainSolo(s: GameState, drillId: string, venueId: VenueId): Res {
  const c = ensureCareer(s);
  if (!careerActive(s)) return fail('Comece a carreira primeiro.');
  const d = drillById(drillId);
  if (!d) return fail('Treino desconhecido.');
  if (d.gk && c.pos !== 'GOL') return fail('Esse treino é só para goleiros.');
  const v = venueById(venueId);
  if (s.location.transit) return fail('Você está em trânsito.');
  const block = activeConds(s).find((x) => { const cd = cond(x.defId); return cd?.noExercise; });
  if (block) return fail('Lesionado ou doente: repouse e cuide da recuperação em Saúde antes de treinar.');
  if (s.needs.energy < 15) return fail('Sem energia para treinar. Descanse antes.');
  if (s.needs.satiety < 12) return fail('Treinar em jejum total? Coma algo antes.');
  const hr = hourOf(s.now);
  if (hr >= 22 || hr < 5) return fail('Muito tarde (ou cedo) para treinar.');
  if (s.location.cityId !== s.character.homeCityId && v.id !== 'rua') return fail('Escolinha, academia e CT ficam na sua cidade. Fora de casa só dá para treinar por conta própria.');
  if (v.monthly > 0 && c.enrolled !== v.id) return fail(`Matricule-se primeiro: ${v.name} (${brl(v.monthly)}/mês).`);
  if (v.metro && !cityById(s.character.homeCityId).metro) return fail('Esse centro só existe em cidades grandes (com metrô/trem).');
  if (c.contract && v.id !== 'rua' && v.id !== 'personal') return fail('Com contrato, o clube cuida da estrutura. Use treino por conta própria ou treinador particular.');
  const n = sessionsToday(s);
  if (n >= 3) return fail('Hoje já deu: três treinos por dia só machucam. Descanse.');
  if (v.session > 0) {
    const pay = charge(s, v.session, 'lazer', `Treino particular (${d.name})`);
    if (!pay.ok) return fail(pay.error ?? 'Sem saldo.');
  }
  const mult = n >= 2 ? 0.45 : 1;
  const res = applyDrill(s, d.id, v.quality, mult);
  c.visibility = clamp(c.visibility + v.scouts * 0.15);
  doTimedAction(s, 'treino', `${d.name} (${v.name.toLowerCase()})`, d.minutes + (v.id === 'rua' ? 10 : 25));
  if (res.injured) return ok(`${d.emoji} ${d.name}... e algo doeu! Veja em Perfil › Saúde.`);
  return ok(`${d.emoji} ${d.name} feito${res.tired ? ' (cansado, rendeu menos)' : ''}! Nota geral ${res.delta > 0 ? `+${res.delta}` : 'mantida'}.${n >= 2 ? ' Excesso de treino rende menos e arrisca lesão.' : ''}`);
}

const cond = (id: string) => condDef(id);

export function enroll(s: GameState, id: VenueId): Res {
  const c = ensureCareer(s);
  const v = venueById(id);
  if (v.monthly <= 0) return fail('Esse local não tem matrícula.');
  if (c.contract) return fail('Com contrato, o clube cuida do seu treino.');
  if (v.metro && !cityById(s.character.homeCityId).metro) return fail('Esse centro só existe em cidades grandes.');
  if (c.enrolled === id) return fail('Você já está matriculado aí.');
  const pay = charge(s, v.monthly, 'educacao', `Matrícula: ${v.name}`);
  if (!pay.ok) return fail(pay.error ?? 'Sem saldo.');
  c.enrolled = id;
  c.enrolledSince = s.now;
  clog(s, v.emoji, `Matriculou-se: ${v.name}.`);
  return ok(`${v.emoji} Matrícula feita em ${v.name}. Mensalidade de ${brl(v.monthly)} entra nas contas todo dia 1º.`);
}

export function cancelEnroll(s: GameState): Res {
  const c = ensureCareer(s);
  if (!c.enrolled) return fail('Sem matrícula ativa.');
  c.enrolled = null;
  return ok('Matrícula cancelada. Você continua podendo treinar por conta própria.');
}

// ---------- Várzea ----------

export function varzeaCount(s: GameState) {
  return ensureCareer(s).matches.filter((m) => m.kind === 'varzea' && s.now - m.t < 7 * DAY).length;
}

// ---------- Peneiras ----------

export function peneiraRequirement(s: GameState, clubId: string, kind: 'base' | 'profissional'): number {
  const lvl = clubLevel(s, clubId);
  return kind === 'base' ? youthLevel(lvl) - 4 : lvl * 0.88 - 3;
}

/** Pontuação do jogador na peneira (sem sorteio). */
export function peneiraScore(s: GameState, p: Peneira): number {
  const c = ensureCareer(s);
  const h = ensureHealth(s);
  const ovr = overallOf(c.attrs, c.pos);
  const age = ageOf(s);
  const pot = age < 21 ? (c.pot - ovr) * 0.25 : 0;
  const venue = c.enrolled ? venueById(c.enrolled).scouts : 0;
  const ag = agentOf(c);
  return ovr + pot + (h.fitness - 50) / 9 + (c.forma - 40) / 14 + c.fame / 12 + c.visibility / 20 + venue * 0.4 + (p.ref ? 4 : 0) + (ag ? 1.5 * ag.offers : 0);
}

const phi = (z: number) => {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
};

/** Chances de a peneira dar certo (aprovação direta ou lista de espera), para a tela. */
export function peneiraOdds(s: GameState, p: Peneira): { score: number; req: number; pct: number; label: string } {
  const score = peneiraScore(s, p);
  const req = peneiraRequirement(s, p.clubId, p.kind);
  const sd = 3.2;
  const approve = 1 - phi((req + 5 - score) / sd);
  const waitlist = (1 - phi((req - score) / sd)) - approve;
  const pct = clamp(Math.round((approve + Math.max(0, waitlist) * 0.55) * 100), 1, 97);
  return { score, req, pct, label: pct >= 65 ? 'Boas' : pct >= 35 ? 'Médias' : pct >= 10 ? 'Baixas' : 'Muito baixas' };
}

/** Salário líquido estimado: imposto de renda retido e comissão do empresário. */
export function salaryNet(gross: number, agentFee = 0) {
  const rate = gross <= 3000 ? 0 : gross <= 6000 ? 0.12 : gross <= 12000 ? 0.2 : 0.275;
  const tax = Math.round(gross * rate);
  const fee = Math.round(gross * agentFee);
  return { tax, fee, net: gross - tax - fee };
}

export function nearBy(s: GameState, clubId: string) {
  const a = cityById(clubById(clubId).cityId);
  const b = cityById(s.character.homeCityId);
  const dx = (a.lat - b.lat) * 111;
  const dy = (a.lon - b.lon) * 100;
  return Math.sqrt(dx * dx + dy * dy);
}

export function refreshPeneiras(s: GameState) {
  const c = ensureCareer(s);
  if (!['amador', 'livre'].includes(c.stage)) { c.peneiras = c.peneiras.filter((p) => p.signed && p.date > s.now); return; }
  c.peneiras = c.peneiras.filter((p) => p.date + 6 * HOUR > s.now);
  const age = ageOf(s);
  const r = R(s);
  const kind: 'base' | 'profissional' = age <= 19 ? 'base' : 'profissional';
  let guard = 0;
  while (c.peneiras.length < 5 && guard++ < 30) {
    const pool = careerClubs().filter((cl) => !c.peneiras.some((p) => p.clubId === cl.id) && (c.cooldown[cl.id] ?? 0) < s.now);
    if (!pool.length) break;
    // clubes mais perto aparecem mais; Série A é raro
    const weighted = pool.map((cl) => ({ cl, w: (1 / (1 + nearBy(s, cl.id) / 250)) * (tierOf(s, cl.id) === 1 ? 0.5 : 1) }));
    const total = weighted.reduce((a, x) => a + x.w, 0);
    let x = r.next() * total;
    let pick = weighted[0].cl;
    for (const w of weighted) { x -= w.w; if (x <= 0) { pick = w.cl; break; } }
    const date = startOfDay(s.now) + r.int(5, 40) * DAY + 8 * HOUR;
    c.peneiras.push({ id: uid(s, 'pn'), clubId: pick.id, date, cost: tierOf(s, pick.id) === 3 ? 0 : r.pick([0, 30, 50, 80]), kind });
  }
  c.peneiras.sort((a, b) => a.date - b.date);
}

export function signUpPeneira(s: GameState, id: string): Res {
  const c = ensureCareer(s);
  const p = c.peneiras.find((x) => x.id === id);
  if (!p) return fail('Peneira não encontrada.');
  if (p.signed) return fail('Você já está inscrito.');
  if (p.date - 12 * HOUR < s.now) return fail('Inscrições encerradas: falta pouco para a peneira.');
  if (!['amador', 'livre'].includes(c.stage)) return fail('Só quem está sem clube faz peneira.');
  const club = clubById(p.clubId);
  const clash = s.commitments.find((x) => !x.done && x.cityId === club.cityId && x.start < p.date + 5 * HOUR && x.end > p.date);
  if (clash) return fail(`Choque na agenda com "${clash.title}".`);
  if (p.cost > 0) {
    const pay = charge(s, p.cost, 'futebol', `Inscrição na peneira: ${club.name}`);
    if (!pay.ok) return fail(pay.error ?? 'Sem saldo.');
  }
  p.signed = true;
  s.commitments.push({ id: uid(s, 'c'), kind: 'pessoal', title: `Peneira: ${club.name}`, start: p.date, end: p.date + 5 * HOUR, cityId: club.cityId, payload: { career: 'peneira', peneiraId: p.id }, done: false, blocking: true });
  return ok(`📝 Inscrito na peneira do ${club.name} (${fmtDate(p.date)}, em ${cityById(club.cityId).name}). Compre a viagem em Viagens e chegue um dia antes!`);
}

export function cancelPeneira(s: GameState, id: string): Res {
  const c = ensureCareer(s);
  const p = c.peneiras.find((x) => x.id === id);
  if (!p?.signed) return fail('Você não está inscrito.');
  p.signed = false;
  s.commitments = s.commitments.filter((x) => x.payload?.peneiraId !== id);
  return ok('Inscrição cancelada (a taxa não volta).');
}

function runPeneira(s: GameState, cm: Commitment) {
  const home = s.location.cityId;
  const back: { v?: string } = {};
  runPeneiraCore(s, cm, home, back);
  if (back.v) s.location.cityId = back.v;
}

function runPeneiraCore(s: GameState, cm: Commitment, home: string, back: { v?: string }) {
  const c = ensureCareer(s);
  const p = c.peneiras.find((x) => x.id === cm.payload?.peneiraId);
  if (!p) return;
  const club = clubById(p.clubId);
  c.peneiras = c.peneiras.filter((x) => x.id !== p.id);
  if (autoOn(s) && !s.location.transit && s.location.cityId !== club.cityId && c.auto?.peneiras !== false) {
    // viagem automática: ida e volta de ônibus até a peneira
    const fare = Math.round(60 + nearBy(s, p.clubId) * 0.28);
    if (charge(s, fare, 'transporte', `Viagem à peneira: ${club.name}`).ok) {
      s.location.cityId = club.cityId;
      back.v = home;
      notify(s, 'Viagem automática 🚌', `Você foi ao ${club.name} para a peneira (passagens ${brl(fare)}).`, 'info');
    }
  }
  if (s.location.transit || s.location.cityId !== club.cityId) {
    notify(s, 'Peneira perdida 😞', `Você não estava em ${cityById(club.cityId).name} para a peneira do ${club.name}.`, 'alerta');
    clog(s, '⏰', `Perdeu a peneira do ${club.name} (não chegou).`);
    s.needs.happiness = clamp(s.needs.happiness - 8);
    return;
  }
  const r = R(s);
  const sick = activeConds(s).some((x) => cond(x.defId)?.noExercise);
  let score = peneiraScore(s, p) + r.normal(0, 3.2);
  if (s.needs.sleep < 40) score -= 3;
  if (s.needs.energy < 40) score -= 2;
  if (sick) score -= 7;
  if (c.hangoverUntil && c.hangoverUntil > s.now) score -= 4;
  const req = peneiraRequirement(s, p.clubId, p.kind);
  c.cooldown[p.clubId] = s.now + 150 * DAY;
  startActivity(s, 'treino', `Peneira: ${club.name}`, 270);
  s.needs.energy = clamp(s.needs.energy - 30);
  s.needs.stress = clamp(s.needs.stress + 6);
  c.visibility = clamp(c.visibility + 4);
  const ovr = overallOf(c.attrs, c.pos);
  const weakest = (Object.keys(posDef(c.pos).w) as AttrId[]).filter((a) => posDef(c.pos).w[a] >= 0.1).sort((a, b) => c.attrs[a] - c.attrs[b])[0];
  const wn = ({ ritmo: 'velocidade', chute: 'finalização', passe: 'passe', drible: 'drible', defesa: 'marcação', fisico: 'preparo físico', mental: 'leitura de jogo', goleiro: 'reflexo' } as Record<AttrId, string>)[weakest];
  if (score >= req + 5) {
    const strong = score >= req + 13 && ageOf(s) >= 17 && p.kind === 'base';
    const kind: ContractKind = p.kind === 'base' && !strong ? 'base' : 'profissional';
    const offer = buildOffer(s, p.clubId, kind, 'peneira', { years: kind === 'base' ? Math.max(1, Math.min(3, 20 - ageOf(s))) : r.int(1, 2) });
    c.offers.push(offer);
    notify(s, `Aprovado na peneira! 🎉`, `O ${club.name} gostou do seu jogo e fez uma proposta. Veja em Perfil › Carreira.`, 'sucesso');
    clog(s, '✅', `Aprovado na peneira do ${club.name}.`);
    s.needs.happiness = clamp(s.needs.happiness + 14);
    unlock(s, 'carreira-peneira');
  } else if (score >= req && r.chance(0.55)) {
    c.offers.push(buildOffer(s, p.clubId, p.kind === 'base' ? 'base' : 'profissional', 'peneira', { years: 1, delayDays: r.int(5, 12), salaryMult: 0.85 }));
    notify(s, 'Lista de espera 🤞', `O ${club.name} vai avaliar seu desempenho e responde em alguns dias. Fique de olho no celular.`, 'info');
    clog(s, '🤞', `Ficou na lista de espera do ${club.name}.`);
    s.needs.happiness = clamp(s.needs.happiness + 3);
  } else {
    notify(s, 'Reprovado na peneira 😞', `O ${club.name} não ficou com você. Faltou ${wn} (nota ${ovr} contra o nível de ${Math.round(req)} exigido). Treine e tente outro clube.`, 'alerta');
    clog(s, '❌', `Reprovado na peneira do ${club.name}: faltou ${wn}.`);
    s.needs.happiness = clamp(s.needs.happiness - 9);
    c.trust = clamp(c.trust - 0);
  }
}

// ---------- Propostas e contratos ----------

export function marketScore(s: GameState): number {
  const c = ensureCareer(s);
  const ovr = overallOf(c.attrs, c.pos);
  const age = ageOf(s);
  const rows = c.matches.filter((m) => m.kind === 'oficial' && m.min > 0).slice(0, 12);
  const avg = rows.length ? rows.reduce((a, m) => a + m.rating, 0) / rows.length : 6.2;
  const ag = agentOf(c);
  return ovr + (c.fame - 30) / 8 + (avg - 6.2) * 4 + (age < 24 ? (c.pot - ovr) * 0.2 : 0) - (age > 32 ? (age - 32) * 2 : 0) + (ag ? ag.offers : 0);
}

export function buildOffer(s: GameState, clubId: string, kind: ContractKind, source: CareerOffer['source'], o: { years?: number; delayDays?: number; salaryMult?: number; fixedSalary?: number; until?: number } = {}): CareerOffer {
  const c = ensureCareer(s);
  const ovr = overallOf(c.attrs, c.pos);
  const tier = tierOf(s, clubId);
  const ag = agentOf(c);
  const mult = (o.salaryMult ?? (source === 'peneira' ? 0.8 : source === 'renovacao' ? 1.12 : 1)) * (ag ? ag.salary : 1);
  const salary = o.fixedSalary ?? Math.round((kind === 'base' ? youthStipend(tier, ovr) : proSalary(tier, ovr) * mult) / 50) * 50;
  const years = o.years ?? 2;
  const fine = kind === 'base' ? Math.round(salary * 12 / 1000) * 1000 : Math.round(salary * (tier === 1 ? 36 : tier === 2 ? 24 : 12) / 1000) * 1000;
  const luvas = kind === 'profissional' && (source === 'proposta' || source === 'emprestimo') ? Math.round(salary * 1.5 / 100) * 100 : 0;
  const fee = Math.round(Math.pow(Math.max(0, ovr - 45) / 10, 2.4) * (age2(s) < 24 ? 1.4 : 1) * 10) / 10;
  return {
    id: uid(s, 'of'), clubId, kind, source, years, salary,
    winBonus: kind === 'base' ? 0 : Math.round(salary * 0.05 / 50) * 50,
    goalBonus: kind === 'base' ? 0 : Math.round(salary * 0.03 / 50) * 50,
    fine, luvas, fee, expires: o.until ?? s.now + (o.delayDays ?? 0) * DAY + 20 * DAY,
    note: o.delayDays ? `Resposta em ${o.delayDays} dias` : '',
    ...(o.delayDays ? { countered: false } : {}),
  };
}
const age2 = ageOf;

/** Ofertas "em espera" ainda não visíveis (lista de espera da peneira). */
export const offerVisible = (s: GameState, o: CareerOffer) => !o.note.startsWith('Resposta em') || s.now >= o.expires - 20 * DAY - 0;

export function transferWindowOpen(s: GameState) {
  const { m } = dateParts(s.now);
  return m === 1 || m === 7;
}

function relocateTo(s: GameState, cityId: string): Res {
  const old = s.character.homeCityId;
  if (old === cityId) return ok('');
  if (s.location.transit) return fail('Termine a viagem antes de assinar.');
  if (s.bookings.some((b) => b.status === 'confirmada' || b.status === 'em-andamento')) return fail('Cancele ou conclua suas viagens compradas antes de assinar (você vai se mudar de cidade).');
  s.character.homeCityId = cityId;
  s.location.cityId = cityId;
  for (const c of s.commitments) if (!c.done && c.cityId === old && !c.payload?.peneiraId) c.cityId = cityId;
  s.needs.stress = clamp(s.needs.stress + 8);
  const partner = s.people.find((p) => p.id === s.relationship.partnerId);
  if (partner && (partner.cityId ?? old) === old) {
    partner.affinity = clamp(partner.affinity - 6);
    partner.romance = clamp(partner.romance - 5);
  }
  for (const p of s.people.filter((x) => x.role === 'amigo' && (x.cityId ?? old) === old)) p.affinity = clamp(p.affinity - 2);
  return ok(`Mudou-se para ${cityById(cityId).name}.`);
}

function cancelFuture(s: GameState) {
  s.commitments = s.commitments.filter((c) => c.done || !c.payload?.career || c.payload.career === 'peneira');
}

export function acceptOffer(s: GameState, id: string): Res {
  const c = ensureCareer(s);
  const o = c.offers.find((x) => x.id === id);
  if (!o) return fail('Proposta não encontrada.');
  if (s.now > o.expires) return fail('A proposta expirou.');
  if (o.note.startsWith('Resposta em') && s.now < o.expires - 20 * DAY) return fail('O clube ainda não respondeu.');
  const club = clubById(o.clubId);
  const free = !c.contract;
  if (!free && (o.source === 'proposta' || o.source === 'emprestimo') && !transferWindowOpen(s)) return fail('A janela de transferências só abre em janeiro e julho. A proposta fica de pé até lá.');
  if (o.kind === 'base' && ageOf(s) > 20) return fail('A base vai até os 20 anos.');
  // o clube atual libera?
  if (!free && (o.source === 'proposta' || o.source === 'emprestimo') && c.contract!.kind !== 'emprestimo') {
    const role = roleOf(s);
    const pRelease = role === 'titular' && c.trust > 70 ? 0.55 : 0.88;
    if (!R(s).chance(pRelease)) {
      c.offers = c.offers.filter((x) => x.id !== o.id);
      c.trust = clamp(c.trust - 4);
      return fail(`${clubById(c.contract!.clubId).name} não aceitou liberar você. A negociação caiu e a diretoria ficou chateada.`);
    }
  }
  const moved = relocateTo(s, club.cityId);
  if (!moved.ok) return moved;
  const hadJob = !!s.job;
  if (s.job) quitJob(s);
  const prev = c.contract && o.source === 'emprestimo' ? structuredClone(c.contract) : undefined;
  const sameClub = !!c.contract && c.contract.clubId === o.clubId && (o.source === 'renovacao' || o.source === 'promocao');
  if (c.contract && !sameClub) leaveClub(s, o.source === 'emprestimo' ? 'Emprestado' : 'Transferido');
  signContract(s, o, prev);
  c.offers = c.offers.filter((x) => x.id !== o.id);
  return ok(`✍️ Contrato assinado com o ${club.name}! ${o.kind === 'base' ? 'Categoria de base' : 'Profissional'} • ${brl(o.salary)}/mês até ${fmtDate(s.now + o.years * 365 * DAY)}.${hadJob ? ' Você pediu demissão do emprego.' : ''}`);
}

export function declineOffer(s: GameState, id: string): Res {
  const c = ensureCareer(s);
  const o = c.offers.find((x) => x.id === id);
  if (!o) return fail('Proposta não encontrada.');
  c.offers = c.offers.filter((x) => x.id !== id);
  if (o.source === 'renovacao') c.trust = clamp(c.trust - 6);
  return ok('Proposta recusada.');
}

/** Pede mais dinheiro: chance de subir ~10% ou de o clube desistir. */
export function counterOffer(s: GameState, id: string): Res {
  const c = ensureCareer(s);
  const o = c.offers.find((x) => x.id === id);
  if (!o) return fail('Proposta não encontrada.');
  if (o.countered) return fail('Você já negociou essa proposta.');
  o.countered = true;
  const ag = agentOf(c);
  const p = clamp(0.42 + (c.fame - 30) / 200 + (ag ? 0.08 * ag.offers : 0) + (c.trust - 50) / 300, 0.15, 0.85);
  if (R(s).chance(p)) {
    o.salary = Math.round(o.salary * 1.12 / 50) * 50;
    o.winBonus = Math.round(o.salary * 0.05 / 50) * 50;
    return ok(`💬 Negociação boa! O clube subiu o salário para ${brl(o.salary)}/mês.`);
  }
  if (R(s).chance(0.35)) {
    c.offers = c.offers.filter((x) => x.id !== id);
    return fail('O clube se irritou com a pedida e retirou a proposta.');
  }
  return fail('O clube manteve a oferta original.');
}

export function signContract(s: GameState, o: CareerOffer, parent?: CareerContract) {
  const c = ensureCareer(s);
  const club = clubById(o.clubId);
  const prevKind = c.stage;
  c.contract = {
    clubId: o.clubId, kind: o.kind, from: s.now, to: s.now + o.years * 365 * DAY, salary: o.salary, winBonus: o.winBonus, goalBonus: o.goalBonus, fine: o.fine,
    ...(parent ? { parent } : {}),
  };
  c.stage = o.kind === 'base' ? 'base' : 'pro';
  c.offers = c.offers.filter((x) => x.id !== o.id && x.source !== 'renovacao' && x.source !== 'promocao');
  c.trust = o.source === 'renovacao' ? c.trust : 58;
  c.benchRun = 0;
  c.enrolled = null;
  c.listed = false;
  c.missed = 0;
  c.seenTitles[o.clubId] = (s.league.titles[o.clubId] ?? []).length;
  if (o.luvas > 0) { earn(s, o.luvas, 'salario', `Luvas: ${club.name}`); c.earned += o.luvas; }
  if (o.source === 'renovacao') { clog(s, '🖊️', `Renovou com o ${club.name} até ${fmtDate(c.contract.to)}.`); return; }
  clog(s, '✍️', `Assinou ${o.kind === 'base' ? 'com a base do' : o.kind === 'emprestimo' ? 'por empréstimo com o' : 'contrato profissional com o'} ${club.name}.`);
  c.peneiras = [];
  const heart = s.character.clubId;
  const rival = club.rivals.includes(heart) || clubById(heart).rivals.includes(o.clubId);
  if (o.clubId === heart) {
    s.needs.happiness = clamp(s.needs.happiness + 30);
    s.fan.passion = clamp(s.fan.passion + 10);
    unlock(s, 'carreira-coracao');
    reactPeople(s, 'coracao');
  } else if (rival) {
    s.fan.reputation = clamp(s.fan.reputation - 12);
    s.fan.passion = clamp(s.fan.passion - 6);
    for (const p of s.people.filter((x) => x.clubId === heart && x.role === 'amigo')) p.affinity = clamp(p.affinity - 6);
    reactPeople(s, 'rival');
    notify(s, 'Torcida revoltada 😡', `Você assinou com o ${club.name}, rival do seu time do coração. Parte da torcida não perdoou.`, 'alerta');
  } else reactPeople(s, 'assinou');
  s.needs.happiness = clamp(s.needs.happiness + 18);
  if (o.kind !== 'base' && prevKind !== 'pro') unlock(s, 'carreira-profissional');
  if (tierOf(s, o.clubId) === 1 && o.kind !== 'base') unlock(s, 'carreira-serie-a');
  recordMemory(s, { key: `carreira-clube-${o.clubId}-${dateParts(s.now).y}-${o.kind}`, category: 'vida', title: `Assinou com o ${club.name}`, desc: `Contrato ${o.kind === 'base' ? 'da base' : 'profissional'} até ${fmtDate(c.contract.to)}, ${brl(o.salary)} por mês.`, place: cityById(club.cityId).name, art: '✍️', hue: clubHue(s, o.clubId), details: [{ label: 'Clube', value: club.name }, { label: 'Salário', value: brl(o.salary) }], silent: false });
  scheduleWeek(s);
}

export function leaveClub(s: GameState, reason: string, keepOffers = false) {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k) return;
  c.history.unshift({ clubId: k.clubId, kind: k.kind, from: k.from, to: s.now, reason });
  c.contract = null;
  c.stage = 'livre';
  cancelFuture(s);
  c.listed = false;
  c.missed = 0;
  if (!keepOffers) c.offers = c.offers.filter((x) => x.source !== 'renovacao' && x.source !== 'promocao');
  if (k.kind === 'base') c.stage = 'amador';
}

/** Rescisão pedida pelo jogador: paga multa proporcional ao tempo que falta. */
export function terminateContract(s: GameState): Res {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k) return fail('Você não tem contrato.');
  const left = Math.max(0, (k.to - s.now) / Math.max(1, k.to - k.from));
  const monthsLeft = Math.max(0, (k.to - s.now) / (30 * DAY));
  const fine = Math.round(Math.min(k.fine * left * 0.25, monthsLeft * k.salary * 0.4) / 100) * 100;
  if (fine > 0) {
    const pay = charge(s, fine, 'futebol', `Multa rescisória: ${clubById(k.clubId).name}`);
    if (!pay.ok) return fail(`Multa de ${brl(fine)}: ${pay.error ?? 'saldo insuficiente'}.`);
  }
  leaveClub(s, 'Rescisão pedida pelo jogador');
  c.fame = clamp(c.fame - 4);
  clog(s, '📄', `Rescindiu o contrato${fine ? ` (multa ${brl(fine)})` : ''}.`);
  return ok(`Contrato rescindido${fine ? `: multa de ${brl(fine)}` : ''}. Você está livre no mercado.`);
}

export function requestTransfer(s: GameState): Res {
  const c = ensureCareer(s);
  if (!c.contract || c.contract.kind === 'base') return fail('Só profissionais entram na lista de transferências.');
  if (c.listed) return fail('Você já está na lista de transferência.');
  c.listed = true;
  c.trust = clamp(c.trust - 15);
  clog(s, '📣', 'Pediu para sair do clube.');
  return ok('📣 Você pediu para sair. Os empresários já foram avisados, mas o treinador não gostou (confiança −15).');
}

export function hireAgent(s: GameState, id: string): Res {
  const c = ensureCareer(s);
  const a = agentById(id);
  if (!a) return fail('Empresário desconhecido.');
  if (c.agent) return fail('Você já tem empresário.');
  if (c.fame < (id === 'elite' ? 40 : id === 'regional' ? 12 : 0)) return fail('Seu nome ainda não interessa a esse empresário. Jogue mais e apareça.');
  c.agent = { id, since: s.now };
  clog(s, '🤝', `Contratou ${a.name}.`);
  return ok(`🤝 ${a.name} agora cuida da sua carreira: comissão de ${Math.round(a.fee * 100)}% e mais propostas.`);
}

export function fireAgent(s: GameState): Res {
  const c = ensureCareer(s);
  if (!c.agent) return fail('Sem empresário.');
  c.agent = null;
  return ok('Você dispensou o empresário.');
}

/** Pede dispensa do treino por alguns dias (viagem, família, casamento). */
export function askLeave(s: GameState, days: number): Res {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k) return fail('Sem contrato, não precisa pedir dispensa.');
  if (c.lastLeaveAsk && s.now - c.lastLeaveAsk < 30 * DAY) return fail('Você já pediu dispensa neste mês.');
  c.lastLeaveAsk = s.now;
  const p = clamp(0.35 + (c.trust - 40) / 100 - days * 0.06, 0.1, 0.95);
  if (!R(s).chance(p)) { c.trust = clamp(c.trust - 3); return fail('O treinador negou a dispensa. Faltar vai custar caro.'); }
  c.leaveUntil = startOfDay(s.now) + (days + 1) * DAY;
  return ok(`✅ Dispensa de ${days} dia(s) aprovada. Aproveite e volte inteiro.`);
}

// ---------- Aposentadoria ----------

export function totals(c: CareerState) {
  const t = { apps: 0, starts: 0, goals: 0, assists: 0, min: 0, rated: 0, ratingSum: 0 };
  for (const l of c.stats) { t.apps += l.apps; t.starts += l.starts; t.goals += l.goals; t.assists += l.assists; t.min += l.min; t.rated += l.rated; t.ratingSum += l.ratingSum; }
  return t;
}

export function retire(s: GameState, reason = 'Decisão própria'): Res {
  const c = ensureCareer(s);
  if (c.stage === 'aposentado' || c.stage === 'nenhum') return fail('Você não está em atividade.');
  if (c.contract) leaveClub(s, 'Aposentadoria');
  c.stage = 'aposentado';
  c.retired = { t: s.now, reason };
  cancelFuture(s);
  c.offers = [];
  c.peneiras = [];
  const t = totals(c);
  const age = ageOf(s);
  clog(s, '🧤', `Aposentou-se aos ${age} anos.`);
  unlock(s, 'carreira-aposentado');
  recordMemory(s, {
    key: 'carreira-fim', category: 'vida', title: 'Pendurou as chuteiras', desc: `${t.apps} jogos, ${t.goals} gols e ${c.trophies.length} título(s) numa carreira de verdade.`, place: cityById(s.location.cityId).name, art: '🧤', hue: clubHue(s),
    details: [{ label: 'Jogos', value: String(t.apps) }, { label: 'Gols', value: String(t.goals) }, { label: 'Títulos', value: String(c.trophies.length) }, { label: 'Motivo', value: reason }],
  });
  reactPeople(s, 'aposentou');
  // pensão / marca
  const bonus = Math.round(Math.min(150000, t.apps * 120 + c.fame * 400));
  if (bonus > 0) earn(s, bonus, 'renda_extra', 'Despedida: jogo-festival e patrocínio de aposentadoria');
  return ok(`🧤 Carreira encerrada. ${t.apps} jogos, ${t.goals} gols, ${c.trophies.length} título(s). A despedida rendeu ${brl(bonus)}.`);
}

// ---------- Agenda ----------

function pushCommit(s: GameState, title: string, start: number, end: number, payload: Record<string, string | number>) {
  const c = ensureCareer(s);
  const key = String(payload.ck);
  if (s.commitments.some((x) => x.payload?.ck === key)) return;
  const k = c.contract;
  s.commitments.push({ id: uid(s, 'c'), kind: 'pessoal', title, start, end, cityId: k ? clubById(k.clubId).cityId : s.character.homeCityId, payload, done: false, blocking: true });
}

/** Treino preferido da posição nos horários "específicos". */
export const specificDrill = (pos: Pos) => (pos === 'GOL' ? 'goleiro' : pos === 'ATA' ? 'finalizacao' : pos === 'ZAG' || pos === 'VOL' ? 'defesa' : pos === 'MEI' ? 'bola-parada' : 'velocidade');

export function scheduleWeek(s: GameState) {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k || !['base', 'pro'].includes(c.stage)) return;
  const today = startOfDay(s.now);
  for (let i = 0; i < 8; i++) {
    const day = today + i * DAY;
    const wd = weekday(day);
    const { m: mm, d: dd } = dateParts(day);
    const vacation = (mm === 12 && dd >= 22) || (mm === 1 && dd <= 5);
    if (vacation) continue;
    const key = dayKey(day);
    if (c.leaveUntil && day < c.leaveUntil) continue;
    const spec = specificDrill(c.pos);
    if (k.kind === 'base') {
      if (wd >= 1 && wd <= 5) {
        const plan = ['', 'tecnica', 'fisico', 'tatico', spec, 'coletivo'][wd];
        pushCommit(s, `Treino da base: ${drillById(plan === 'goleiro' && c.pos !== 'GOL' ? 'tecnica' : plan)!.name}`, day + 15 * HOUR, day + 17 * HOUR + 30 * MIN, { career: 'treino', drill: plan, ck: `t${key}` });
      }
    } else if (wd >= 2 && wd <= 5) {
      const morn = [0, 0, c.pos === 'GOL' ? 'goleiro' : 'fisico', c.pos === 'GOL' ? 'goleiro' : 'tecnica', c.pos === 'GOL' ? 'goleiro' : 'tatico', 'coletivo'][wd] as string;
      pushCommit(s, `Treino: ${drillById(morn)!.name}`, day + 9 * HOUR + 30 * MIN, day + 12 * HOUR, { career: 'treino', drill: morn, ck: `m${key}` });
      if (wd === 2 || wd === 4) pushCommit(s, `Treino: ${drillById(spec)!.name}`, day + 15 * HOUR, day + 16 * HOUR + 45 * MIN, { career: 'treino', drill: spec, ck: `a${key}` });
    }
    if (k.kind === 'base' && wd === 6) pushCommit(s, 'Jogo da base', day + 9 * HOUR, day + 12 * HOUR, { career: 'jogo-base', ck: `b${key}` });
  }
  // jogos do clube (profissional)
  if (k.kind !== 'base') {
    for (const f of s.league.fixtures) {
      if (f.played || (f.home !== k.clubId && f.away !== k.clubId)) continue;
      if (f.kickoff < s.now || f.kickoff > s.now + 8 * DAY) continue;
      const away = f.away === k.clubId;
      const opp = clubById(f.home === k.clubId ? f.away : f.home);
      pushCommit(s, `Jogo: ${away ? 'fora' : 'em casa'} vs ${opp.name}`, f.kickoff - (away ? 6 : 3) * HOUR, f.kickoff + (away ? 4 : 2) * HOUR, { career: 'jogo', fixtureId: f.id, ck: `j${f.id}` });
    }
  }
}

export function runCareerCommitment(s: GameState, cm: Commitment) {
  const kind = String(cm.payload?.career);
  if (kind === 'peneira') return runPeneira(s, cm);
  careerPlayCommitment(s, cm, kind);
}

// ---------- Virada do dia ----------

function naturalEvolution(s: GameState) {
  const c = ensureCareer(s);
  const age = ageOf(s);
  const h = ensureHealth(s);
  const keep = clamp(sessionsSince(c, s.now - 30 * DAY) / 18, 0, 1);
  const r = R(s);
  for (const a of Object.keys(c.attrs) as AttrId[]) {
    let loss = 0;
    if (a === 'ritmo' || a === 'fisico') loss = Math.max(0, age - 28) * 0.045;
    else if (a === 'mental') loss = Math.max(0, age - 37) * 0.03;
    else if (a === 'goleiro') loss = Math.max(0, age - 36) * 0.03;
    else loss = Math.max(0, age - 31) * 0.025;
    if (loss) c.attrs[a] = Math.max(15, c.attrs[a] - loss * (1 - keep * 0.6) * (1 - h.fitness / 250));
    // quem não treina por muito tempo perde ritmo
    if (keep < 0.1 && c.stage !== 'aposentado') c.attrs[a] = Math.max(15, c.attrs[a] - 0.12 * r.int(50, 100) / 100);
  }
}

function payMonth(s: GameState) {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k) return;
  const club = clubById(k.clubId);
  const tier = tierOf(s, k.clubId);
  const r = R(s);
  if (tier === 3 && k.kind !== 'base' && (s.league.boardApproval[k.clubId] ?? 60) < 48 && r.chance(0.3)) {
    c.owed += k.salary;
    c.owedSince ??= s.now;
    notify(s, 'Salário atrasado 😬', `${club.name} não depositou seu salário deste mês. Atraso acumulado: ${brl(c.owed)}.`, 'alerta');
    if (c.owed >= k.salary * 2 && !c.marks['atraso-evento']) {
      c.marks['atraso-evento'] = s.now;
      pushEvent(s, {
        title: 'Salários atrasados ⏳', emoji: '⏳',
        body: `O ${club.name} deve ${brl(c.owed)} a você. A diretoria diz que "vai regularizar". O que fazer?`,
        options: [
          { label: 'Esperar mais um pouco', action: 'car-salario:esperar', hint: 'Mantém a confiança, mas o dinheiro aperta' },
          { label: 'Ir à Justiça (rescisão indireta)', action: 'car-salario:justica', hint: 'Sai livre e recebe 70% em ~25 dias' },
          { label: 'Cobrar o presidente', action: 'car-salario:cobrar', hint: 'Pode receber já, mas o clima azeda' },
        ],
      });
    }
    return;
  }
  const gross = k.salary + c.owed;
  const { tax, fee, net } = salaryNet(gross, agentOf(c)?.fee ?? 0);
  earn(s, net, 'salario', `Salário: ${club.name}${c.owed ? ' (com atrasados)' : ''} — IR ${brl(tax)}${fee ? `, empresário ${brl(fee)}` : ''}`);
  c.earned += net;
  c.owed = 0;
  c.owedSince = undefined;
  delete c.marks['atraso-evento'];
}

function checkTitles(s: GameState) {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k) return;
  const list = s.league.titles[k.clubId] ?? [];
  const seen = c.seenTitles[k.clubId] ?? list.length;
  if (list.length > seen) {
    const cur = c.stats.find((l) => l.clubId === k.clubId && l.season >= s.league.season - 1);
    for (const name of list.slice(seen)) {
      if (cur && cur.apps >= 1 || k.kind === 'base') {
        c.trophies.push({ t: s.now, season: s.league.season, name, clubId: k.clubId });
        clog(s, '🏆', `Campeão: ${name} pelo ${clubById(k.clubId).name}.`);
        notify(s, 'Você é campeão! 🏆', `${name}: título conquistado como jogador do ${clubById(k.clubId).name}.`, 'sucesso');
        unlock(s, 'carreira-titulo');
        s.needs.happiness = clamp(s.needs.happiness + 20);
        c.fame = clamp(c.fame + 6);
        if (k.kind !== 'base') {
          earn(s, Math.round(k.salary * 1.5 / 100) * 100, 'salario', `Premiação de título: ${name}`);
          recordMemory(s, { key: `carreira-titulo-${k.clubId}-${name}`, category: 'titulo', title: `Campeão: ${name}`, desc: `Levantou a taça como jogador do ${clubById(k.clubId).name}.`, place: cityById(clubById(k.clubId).cityId).name, art: '🏆', hue: clubHue(s, k.clubId), details: [{ label: 'Clube', value: clubById(k.clubId).name }] });
        }
      }
    }
  }
  c.seenTitles[k.clubId] = list.length;
}

/** Gera propostas de outros clubes (janelas de transferência e para quem está livre). */
function genOffers(s: GameState) {
  const c = ensureCareer(s);
  const r = R(s);
  const age = ageOf(s);
  if (!['pro', 'livre'].includes(c.stage)) return;
  if (c.contract?.kind === 'base') return;
  const score = marketScore(s);
  const pool = careerClubs().filter((cl) => cl.id !== c.contract?.clubId && !c.offers.some((o) => o.clubId === cl.id));
  const base = c.stage === 'livre' ? 3 : 2;
  let made = 0;
  for (const cl of pool.sort(() => r.next() - 0.5)) {
    if (made >= base + (agentOf(c) ? 1 : 0)) break;
    const lvl = clubLevel(s, cl.id);
    const need = lvl * 0.9 - 2 - (c.listed ? 4 : 0);
    if (score < need - 1) continue;
    if (score > lvl + 14 && tierOf(s, cl.id) > 1 && r.chance(0.7)) continue;
    if (!r.chance(0.55 + (agentOf(c) ? 0.2 : 0))) continue;
    const kind: ContractKind = c.stage === 'pro' && c.contract && roleOf(s) !== 'titular' && r.chance(0.3) && tierOf(s, cl.id) >= tierOf(s, c.contract.clubId) ? 'emprestimo' : 'profissional';
    const src: CareerOffer['source'] = kind === 'emprestimo' ? 'emprestimo' : c.stage === 'livre' ? 'proposta' : 'proposta';
    c.offers.push(buildOffer(s, cl.id, kind, src, { years: kind === 'emprestimo' ? 1 : age > 30 ? 1 : r.int(2, 3) }));
    made++;
  }
  if (made) {
    notify(s, 'Propostas na mesa 📬', `${made} clube(s) fizeram proposta. Veja em Perfil › Carreira › Propostas.`, 'sucesso');
    clog(s, '📬', `Recebeu ${made} proposta(s).`);
  }
}

function handleContractEnd(s: GameState) {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k) return;
  const club = clubById(k.clubId);
  const left = (k.to - s.now) / DAY;
  const age = ageOf(s);
  const ovr = overallOf(c.attrs, c.pos);
  if (left <= 90 && !c.offers.some((o) => o.clubId === k.clubId && (o.source === 'renovacao' || o.source === 'promocao')) && !c.marks['renov-' + k.from]) {
    c.marks['renov-' + k.from] = s.now;
    const role = roleOf(s);
    if (k.kind === 'base') {
      const need = youthLevel(clubLevel(s, k.clubId)) - 1;
      if (age >= 18 && ovr >= need && c.trust >= 35) {
        c.offers.push(buildOffer(s, k.clubId, 'profissional', 'promocao', { years: 2, salaryMult: 0.8, until: k.to + 5 * DAY }));
        notify(s, 'Promovido ao profissional? 🆙', `O ${club.name} quer assinar seu primeiro contrato profissional. Veja em Perfil › Carreira › Propostas.`, 'sucesso');
      } else if (age < 20 && ovr >= need - 5) {
        c.offers.push(buildOffer(s, k.clubId, 'base', 'renovacao', { years: Math.max(1, 20 - age), salaryMult: 1, until: k.to + 5 * DAY }));
      } else notify(s, 'Fim de contrato na base', `O ${club.name} não deve renovar. Treine e vá às peneiras.`, 'alerta');
    } else if ((role === 'titular' || role === 'rotacao' || c.trust >= 55) && age <= 36) {
      c.offers.push(buildOffer(s, k.clubId, 'profissional', 'renovacao', { years: age > 31 ? 1 : 2, until: k.to + 5 * DAY }));
      notify(s, 'Renovação na mesa 🖊️', `${club.name} quer renovar seu contrato. Veja em Perfil › Carreira › Propostas.`, 'sucesso');
    } else notify(s, 'Contrato chegando ao fim', `${club.name} não sinalizou renovação. Fique de olho no mercado.`, 'alerta');
  }
  if (s.now >= k.to) {
    if (k.parent) {
      const p = k.parent;
      if (p.to > s.now + 10 * DAY) {
        if (!relocateTo(s, clubById(p.clubId).cityId).ok) return;
        c.history.unshift({ clubId: k.clubId, kind: k.kind, from: k.from, to: s.now, reason: 'Fim do empréstimo' });
        cancelFuture(s);
        c.contract = { ...p };
        c.stage = 'pro';
        c.trust = clamp(c.trust + 4);
        notify(s, 'De volta ao clube 🔙', `Seu empréstimo ao ${club.name} acabou: você voltou ao ${clubById(p.clubId).name}.`, 'info');
        scheduleWeek(s);
        return;
      }
    }
    const reason = k.kind === 'base' ? 'Fim do contrato da base' : 'Fim do contrato';
    leaveClub(s, reason, true);
    clog(s, '📄', `Contrato com o ${club.name} terminou.`);
    notify(s, 'Contrato encerrado', `Seu vínculo com o ${club.name} acabou. ${c.stage === 'livre' ? 'Você é agente livre: escolha entre as propostas ou treine por conta.' : 'Treine e tente peneiras.'}`, 'info');
  }
}

function eveEvents(s: GameState) {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k || k.kind === 'base') return;
  const tomorrow = startOfDay(s.now) + DAY;
  const f = s.league.fixtures.find((x) => !x.played && (x.home === k.clubId || x.away === k.clubId) && x.kickoff >= tomorrow + 12 * HOUR && x.kickoff < tomorrow + DAY + 8 * HOUR);
  if (!f || c.marks['eve-' + f.id]) return;
  c.marks['eve-' + f.id] = s.now;
  const friends = s.people.filter((p) => p.role === 'amigo' && p.affinity >= 45);
  if (!friends.length || !R(s).chance(0.28) || s.pendingEvents.length) return;
  const p = R(s).pick(friends);
  if (autoOn(s)) { resolveCareerEvent(s, 'car-balada:recusar', { personId: p.id, fixtureId: f.id, kickoff: f.kickoff }); return; }
  pushEvent(s, {
    title: 'Convite na véspera do jogo 🍻', emoji: '🍻',
    body: `${p.name} chama você para uma balada hoje à noite. Amanhã tem jogo do ${clubById(k.clubId).name}. E aí?`,
    options: [
      { label: 'Ir à balada', action: 'car-balada:ir', hint: 'Diversão e amizade, mas o rendimento cai e a imprensa pode flagrar' },
      { label: 'Ficar em casa e dormir cedo', action: 'car-balada:recusar', hint: 'O treinador (e o corpo) agradecem' },
    ],
    data: { personId: p.id, fixtureId: f.id, kickoff: f.kickoff },
  });
}

function seasonRollover(s: GameState) {
  const c = ensureCareer(s);
  if (c.season === s.league.season) return;
  const old = c.season;
  c.season = s.league.season;
  const line = c.stats.find((l) => l.season === old && c.contract && l.clubId === c.contract.clubId);
  if (line && line.rated >= 8) {
    const avg = line.ratingSum / line.rated;
    clog(s, '📊', `Temporada ${old}: ${line.apps} jogos, ${line.goals} gols, nota média ${avg.toFixed(2)}.`);
  }
}

function followUps(s: GameState) {
  const c = ensureCareer(s);
  // propostas de peneira em espera ou pagamentos pendentes
  if (c.pendingPay && s.now >= c.pendingPay.t) {
    earn(s, c.pendingPay.amount, 'salario', c.pendingPay.why);
    c.earned += c.pendingPay.amount;
    notify(s, 'Dinheiro na conta 💰', `${c.pendingPay.why}: ${brl(c.pendingPay.amount)}.`, 'dinheiro');
    c.pendingPay = null;
  }
  c.offers = c.offers.filter((o) => s.now <= o.expires);
  for (const o of c.offers) {
    if (o.note.startsWith('Resposta em') && s.now >= o.expires - 20 * DAY && !c.marks['resp-' + o.id]) {
      c.marks['resp-' + o.id] = s.now;
      notify(s, 'Resposta da peneira 📞', `O ${clubById(o.clubId).name} quer você! Veja a proposta em Perfil › Carreira.`, 'sucesso');
    }
  }
}

function maybeRetire(s: GameState) {
  const c = ensureCareer(s);
  const age = ageOf(s);
  if (!['amador', 'livre', 'pro'].includes(c.stage)) return;
  const limit = c.pos === 'GOL' ? 44 : 41;
  if (age >= limit) { retire(s, 'Idade: o corpo pediu descanso'); return; }
  if (c.stage === 'livre' && age >= 35 && !c.contract && s.now - (c.history[0]?.to ?? s.now) > 120 * DAY && !c.offers.length && !c.marks['aviso-aposent']) {
    c.marks['aviso-aposent'] = s.now;
    notify(s, 'Hora de pensar no futuro 🤔', 'Sem clube há meses e com a idade avançando, talvez seja hora de se aposentar (Perfil › Carreira).', 'info');
  }
  if (overallOf(c.attrs, c.pos) < 36 && age > 26 && c.stage !== 'amador') retire(s, 'Rendimento caiu demais');
}

export function careerDaily(s: GameState) {
  const c = s.career;
  if (!c || c.stage === 'nenhum') return;
  ensureCareer(s);
  if (c.stage === 'aposentado') return;
  const { d } = dateParts(s.now);
  const today = dayKey(s.now);
  // mensalidades do dia 1º
  if (d === 1 && c.lastEvolve !== today) {
    c.lastEvolve = today;
    const due = mk(dateParts(s.now).y, dateParts(s.now).m, 10, 12);
    if (c.enrolled) {
      const v = venueById(c.enrolled);
      s.finance.bills.push({ id: uid(s, 'b'), kind: 'outros', name: `Futebol — ${v.name}`, amount: v.monthly, due, paid: false, overdueDays: 0, fine: 0 });
    }
    naturalEvolution(s);
    c.missed = 0;
  }
  if (d === 5) payMonth(s);
  followUps(s);
  seasonRollover(s);
  checkTitles(s);
  handleContractEnd(s);
  // forma de jogo e fama esfriam sem jogar
  c.forma = Math.max(15, c.forma - 1.1);
  c.fame = Math.max(0, c.fame - 0.06);
  c.visibility = Math.max(0, c.visibility - 0.25);
  if (c.stage === 'amador' || c.stage === 'livre') {
    if (weekday(s.now) === 1 || c.peneiras.length < 3) refreshPeneiras(s);
    // indicação de conhecido
    if (c.stage === 'amador' && !c.marks['indic-' + dateParts(s.now).m] && R(s).chance(0.04)) {
      const pals = s.people.filter((p) => (p.role === 'amigo' || p.role === 'tio' || p.role === 'pai') && p.affinity >= 55);
      if (pals.length) {
        c.marks['indic-' + dateParts(s.now).m] = s.now;
        const p = R(s).pick(pals);
        const cl = R(s).pick(careerClubs().filter((x) => tierOf(s, x.id) >= 2 && !c.peneiras.some((q) => q.clubId === x.id)));
        const date = startOfDay(s.now) + R(s).int(9, 25) * DAY + 8 * HOUR;
        c.peneiras.push({ id: uid(s, 'pn'), clubId: cl.id, date, cost: 0, kind: ageOf(s) <= 19 ? 'base' : 'profissional', ref: p.name });
        c.peneiras.sort((a, b) => a.date - b.date);
        try { sendFrom(s, chatForPerson(s, p.id), p, [`Conversei com um conhecido no ${cl.name}. Te arrumei uma peneira lá (${fmtDate(date)}). Vai com tudo! 💪`]); } catch { /* sem celular */ }
        notify(s, 'Indicação! 🤝', `${p.name} arrumou uma peneira no ${cl.name} para você.`, 'sucesso');
      }
    }
  }
  const win = transferWindowOpen(s);
  const winKey = `${dateParts(s.now).y}-${dateParts(s.now).m}`;
  if (c.stage === 'pro' || c.stage === 'livre') {
    if ((win && c.lastOffers !== winKey && d >= 2) || (c.stage === 'livre' && weekday(s.now) === 3 && R(s).chance(0.35))) {
      if (win) c.lastOffers = winKey;
      genOffers(s);
    }
  }
  maybeShadyAgent(s);
  maybeRetire(s);
  if (c.stage === 'base' || c.stage === 'pro') {
    scheduleWeek(s);
    eveEvents(s);
  }
  autoDaily(s);
}

export const roleLabel = (r: Role) => ROLE_NAME[r];
export const tierLabel = (t: Tier) => TIER_NAME[t];
export { AGENTS, DRILLS, NATIONAL, POSITIONS, VENUES, drillById, posDef, venueById };
