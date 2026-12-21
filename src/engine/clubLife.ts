// Clube e torcida (vida de torcedor ativo): eleição do clube (sócio vota), vaquinhas do clube
// (reforço, estádio, CT), treino aberto no CT com autógrafos e fotos, olheiro da base (a joia),
// camarote de empresa com networking, apostas de amizade com prenda e bolão da firma.
// Estado em s.clubLife (ensureClubLife migra saves antigos). Ganchos: sim.ts chama clubLifeDaily,
// clubLifeOnFullTime e clubLifeOnStadium. Tudo simulado, só funções de torcedor.
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { charge, earn } from './finance';
import { shortName } from './people';
import { bondGain, isFriendly } from './friends';
import { clubHue, recordMemory } from './memories';
import { activePlan } from './socio';
import { addMoment, chatForPerson, ensurePhone, pushMsg } from './phone';
import { doTimedAction } from './sim';
import { DAY, HOUR, dayKey, fmtDate, fmtDateTime, startOfDay, weekday } from './time';
import type { Fixture, GameState, SquadPlayer } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { shiftOn } from './work';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

const my = (s: GameState) => s.character.clubId;
const club = (s: GameState) => clubById(my(s));

// ---------- Tipos ----------

export type PlatformId = 'reforcos' | 'estadio' | 'socio' | 'base' | 'transparencia';
export interface Platform { id: PlatformId; name: string; emoji: string; promise: string; effect: string }

export const PLATFORMS: Platform[] = [
  { id: 'reforcos', name: 'Time forte', emoji: '💪', promise: 'Investir pesado em reforços já na primeira janela.', effect: 'Elenco +1,5 de força ao assumir' },
  { id: 'estadio', name: 'Casa cheia', emoji: '🏟️', promise: 'Obras e conforto no estádio, vaquinhas mais fáceis.', effect: 'Metas de vaquinha de estádio -25%' },
  { id: 'socio', name: 'Sócio em primeiro lugar', emoji: '💳', promise: 'Mensalidade menor e mais benefícios.', effect: 'Mensalidade do sócio -10% no mandato' },
  { id: 'base', name: 'Aposta na base', emoji: '🌱', promise: 'Mais olheiros e investimento nas categorias de base.', effect: 'Joias da base aparecem 2x mais' },
  { id: 'transparencia', name: 'Clube transparente', emoji: '🔍', promise: 'Contas abertas e diretoria prestando contas.', effect: 'Torcida mais otimista e vaquinhas 10% mais baratas' },
];
export const platformOf = (id: PlatformId) => PLATFORMS.find((p) => p.id === id)!;

export interface Candidate { id: string; name: string; nick: string; platform: PlatformId; pop: number; bio: string }

export interface Election {
  /** quando abre a votação (3 dias); a campanha começa 14 dias antes */
  opensAt: number;
  phase: 'espera' | 'campanha' | 'votacao';
  candidates: Candidate[];
  voted?: string;
  campaigned: number;
  debate?: boolean;
}
export interface ElectionResult { t: number; winner: Candidate; pct: number[]; myVote?: string; hit?: boolean; term: number }

export type FundKind = 'reforco' | 'estadio' | 'ct';
export interface Fund { id: string; kind: FundKind; title: string; goal: number; raised: number; mine: number; endsAt: number; done?: boolean; failed?: boolean }

export interface Autograph { playerId: string; name: string; t: number; photo?: boolean; count: number }
export interface Joia { id: string; name: string; pos: SquadPlayer['pos']; age: number; overall: number; potential: number; since: number; status: 'base' | 'subiu' | 'vendido'; note?: string; sold?: number }

export interface BoxInvite { id: string; company: string; host: string; fixtureId: string; expires: number; status: 'aberto' | 'aceito' | 'recusado' | 'usado' | 'perdido'; ticketId?: string }
export interface Contact { name: string; role: string; company: string; t: number; lvl: number }

export type PrizeId = 'cerveja' | 'churrasco' | 'pizza' | 'camisa' | 'pix';
export const PRIZES: { id: PrizeId; name: string; emoji: string; cost: number }[] = [
  { id: 'cerveja', name: 'Uma rodada de cerveja', emoji: '🍻', cost: 70 },
  { id: 'pizza', name: 'Pizza para a galera', emoji: '🍕', cost: 110 },
  { id: 'churrasco', name: 'Churrasco de domingo', emoji: '🥩', cost: 220 },
  { id: 'camisa', name: 'Vestir a camisa do rival o dia todo', emoji: '👕', cost: 0 },
  { id: 'pix', name: 'Pix de R$ 50', emoji: '💸', cost: 50 },
];
export interface FriendBet { id: string; personId: string; fixtureId: string; prize: PrizeId; t: number }

export interface Pool { fixtureId: string; hg: number; ag: number; stake: number; mates: number; carry: number }

export interface ClubLifeState {
  election: Election;
  history: ElectionResult[];
  /** vencedor do mandato atual */
  term?: { winner: Candidate; from: number; until: number };
  funds: Fund[];
  lastFundAt: number;
  ct: { lastVisit: number; present: { id: string; asked: boolean }[]; until: number; visits: number };
  autos: Autograph[];
  youth: { lastWatch: number; seen: number; joias: Joia[] };
  box: { invites: BoxInvite[]; contacts: Contact[]; points: number; lastInvite: number };
  bets: FriendBet[];
  pool: Pool | null;
  poolCarry: number;
  log: { t: number; text: string }[];
}

export const TERM_DAYS = 730;

export function ensureClubLife(s: GameState): ClubLifeState {
  if (!s.clubLife || !s.clubLife.election) {
    s.clubLife = {
      election: { opensAt: startOfDay(s.now) + 21 * DAY, phase: 'espera', candidates: [], campaigned: 0 },
      history: [], funds: [], lastFundAt: s.now,
      ct: { lastVisit: 0, present: [], until: 0, visits: 0 },
      autos: [], youth: { lastWatch: 0, seen: 0, joias: [] },
      box: { invites: [], contacts: [], points: 0, lastInvite: 0 },
      bets: [], pool: null, poolCarry: 0, log: [],
    };
  }
  return s.clubLife;
}

/** Leitura segura para a tela (o estado vem congelado). */
export const peekClubLife = (s: GameState): ClubLifeState | null => s.clubLife && s.clubLife.election ? s.clubLife : null;

function log(s: GameState, text: string) {
  const c = ensureClubLife(s);
  c.log.unshift({ t: s.now, text });
  if (c.log.length > 40) c.log.length = 40;
}

const squad = (s: GameState) => s.league.squads[my(s)] ?? [];
const inClubCity = (s: GameState) => !s.location.transit && s.location.cityId === club(s).cityId;
const busy = (s: GameState) => !!s.activity && s.activity.until > s.now;
const policy = (s: GameState, id: PlatformId) => { const t = peekClubLife(s)?.term; return !!t && t.until > s.now && t.winner.platform === id; };

/** Mensalidade do sócio com o desconto do mandato (usado por socio.planPrice). */
export function termSocioFactor(s: GameState) { return policy(s, 'socio') ? 0.9 : 1; }

// ---------- 21. Eleição do clube ----------

const FIRST = ['Antônio', 'Wagner', 'Marcelo', 'Roberto', 'Cláudio', 'Fernando', 'Sérgio', 'Paulo', 'Luciana', 'Helena', 'Rogério', 'Ivan', 'Márcia', 'Eduardo'];
const LAST = ['Barbosa', 'Moraes', 'Vasconcelos', 'Tavares', 'Quintela', 'Pacheco', 'Furtado', 'Nogueira', 'Sampaio', 'Albuquerque', 'Camargo', 'Bittencourt'];
const NICK = ['Chapa Azulão', 'Movimento Raiz', 'Frente Nova Era', 'Chapa Paixão', 'União pelo Clube', 'Renova', 'Clube de Todos', 'Chapa Orgulho'];
const BIO = ['ex-conselheiro e torcedor de arquibancada', 'empresário do ramo de materiais de construção', 'ex-dirigente da base há 12 anos', 'advogada e sócia há 25 anos', 'ex-atleta amador e comentarista de rádio', 'contador, cuida das contas do clube há anos'];

function makeCandidates(s: GameState): Candidate[] {
  const r = R(s);
  const plats = [...PLATFORMS].sort(() => r.chance(0.5) ? 1 : -1).slice(0, 3);
  return plats.map((p, i) => ({
    id: uid(s, 'cd'), name: `${r.pick(FIRST)} ${r.pick(LAST)}`, nick: r.pick(NICK) + (i ? ` ${i + 1}` : ''), platform: p.id,
    pop: r.int(25, 45), bio: r.pick(BIO),
  }));
}

export const isSocio = (s: GameState) => !!activePlan(s);

/** Fases da eleição. Chamada diária. */
function electionDaily(s: GameState) {
  const c = ensureClubLife(s);
  const e = c.election;
  if (e.phase === 'espera' && s.now >= e.opensAt - 14 * DAY) {
    e.phase = 'campanha';
    e.candidates = makeCandidates(s);
    notify(s, 'Eleição no clube 🗳️', `Candidatos apresentaram chapas no ${club(s).short}. A votação abre ${fmtDate(e.opensAt)}. ${isSocio(s) ? 'Você pode votar como sócio.' : 'Só sócio vota: veja o plano em Meu Time › Sócio.'}`, 'jogo');
  }
  if (e.phase === 'campanha' && s.now >= e.opensAt) {
    e.phase = 'votacao';
    notify(s, 'Votação aberta 🗳️', `Urnas abertas por 3 dias no ${club(s).stadium}. Vote em Meu Time › Clube e torcida.`, 'jogo');
  }
  if (e.phase === 'votacao' && s.now >= e.opensAt + 3 * DAY) closeElection(s);
}

function closeElection(s: GameState) {
  const c = ensureClubLife(s);
  const e = c.election;
  const r = R(s);
  const pops = e.candidates.map((cd) => cd.pop + (cd.id === e.voted ? 1.5 : 0) + (e.campaigned && cd.id === e.voted ? Math.min(6, e.campaigned * 1.5) : 0) + r.int(-6, 6));
  const tot = pops.reduce((a, b) => a + Math.max(1, b), 0);
  const pct = pops.map((p) => Math.round((Math.max(1, p) / tot) * 100));
  const wi = pops.indexOf(Math.max(...pops));
  const winner = e.candidates[wi];
  const hit = !!e.voted && e.voted === winner.id;
  c.history.unshift({ t: s.now, winner, pct, myVote: e.voted, hit: e.voted ? hit : undefined, term: c.history.length + 1 });
  c.term = { winner, from: s.now, until: s.now + TERM_DAYS * DAY };
  const pl = platformOf(winner.platform);
  let extra = '';
  if (winner.platform === 'reforcos') {
    s.league.strength[my(s)] = clamp((s.league.strength[my(s)] ?? club(s).strength) + 1.5, 50, 95);
    extra = ' O elenco ganhou reforços.';
  }
  if (winner.platform === 'transparencia') s.fan.passion = clamp(s.fan.passion + 3);
  if (e.voted) {
    s.fan.passion = clamp(s.fan.passion + (hit ? 4 : 1));
    s.needs.happiness = clamp(s.needs.happiness + (hit ? 6 : -2));
  }
  notify(s, `${winner.name} é o novo presidente 🗳️`, `${winner.nick} (${pl.name}) venceu com ${pct[wi]}%.${e.voted ? (hit ? ' Seu voto foi no vencedor!' : ' Seu candidato perdeu.') : ''}${extra}`, 'jogo');
  log(s, `Eleição: ${winner.name} (${pl.name}) presidente por 2 anos.`);
  if (e.voted) {
    recordMemory(s, {
      key: `eleicao:${s.now}`, category: 'clube', art: '🗳️', hue: clubHue(s), place: club(s).stadium,
      title: `Votei na eleição do ${club(s).short}`, desc: `${winner.name} (${winner.nick}) foi eleito com ${pct[wi]}%. ${hit ? 'Meu voto estava com o vencedor.' : 'Meu candidato não levou, mas a urna é assim.'}`,
      details: [{ label: 'Eleito', value: `${winner.name} — ${pl.name}` }, { label: 'Votos', value: pct.map((p, i) => `${e.candidates[i].nick} ${p}%`).join(' • ') }],
    });
  }
  c.election = { opensAt: s.now + TERM_DAYS * DAY, phase: 'espera', candidates: [], campaigned: 0 };
}

export function vote(s: GameState, candidateId: string): Res {
  const e = ensureClubLife(s).election;
  if (e.phase !== 'votacao') return fail('A votação não está aberta.');
  if (!isSocio(s)) return fail('Só sócio com mensalidade em dia pode votar.');
  if (e.voted) return fail('Você já votou.');
  if (s.location.transit || s.location.cityId !== club(s).cityId) return fail(`Vote presencialmente em ${cityById(club(s).cityId).name}.`);
  if (busy(s)) return fail('Você está ocupado agora.');
  const cd = e.candidates.find((x) => x.id === candidateId);
  if (!cd) return fail('Candidato inválido.');
  e.voted = cd.id;
  doTimedAction(s, 'clube', 'Votando na eleição do clube', 60);
  return ok(`Voto registrado em ${cd.nick}. Resultado ${fmtDate(e.opensAt + 3 * DAY)}.`);
}

/** Participar do debate dos candidatos (informa o voto) ou fazer campanha entre amigos. */
export function campaign(s: GameState, kind: 'debate' | 'rua', candidateId?: string): Res {
  const e = ensureClubLife(s).election;
  if (e.phase === 'espera') return fail('Ainda não há candidatos.');
  if (!inClubCity(s)) return fail(`Isso acontece em ${cityById(club(s).cityId).name}.`);
  if (busy(s)) return fail('Você está ocupado agora.');
  if (kind === 'debate') {
    if (e.debate) return fail('Você já assistiu ao debate.');
    e.debate = true;
    doTimedAction(s, 'clube', 'Debate dos candidatos', 120);
    s.fan.reputation = clamp(s.fan.reputation + 1);
    return ok('Debate assistido. Dá para conferir quem fala sério: veja as promessas de cada chapa.');
  }
  if (!candidateId) return fail('Escolha o candidato.');
  if (e.campaigned >= 3) return fail('Você já fez campanha o bastante por hoje.');
  e.campaigned += 1;
  doTimedAction(s, 'clube', 'Panfletando na porta do estádio', 90);
  return ok('Você panfletou na porta do estádio. Ajuda a chapa que você apoiar (se votar).');
}

// ---------- 22. Vaquinhas do clube ----------

const FUND_DEFS: Record<FundKind, { title: string; goal: number; days: number; emoji: string; effect: string }> = {
  reforco: { title: 'Vaquinha pelo reforço', goal: 900_000, days: 45, emoji: '⚽', effect: 'Elenco +1,2 de força' },
  estadio: { title: 'Vaquinha da reforma do estádio', goal: 1_400_000, days: 70, emoji: '🏗️', effect: 'Placa dos doadores no estádio e torcida mais animada' },
  ct: { title: 'Vaquinha do novo CT', goal: 700_000, days: 60, emoji: '🥅', effect: 'Elenco +0,6 de força e mais treinos abertos' },
};
export const FUND_META = FUND_DEFS;

export function fundGoal(s: GameState, kind: FundKind) {
  let g = FUND_DEFS[kind].goal * (0.7 + club(s).strength / 150);
  if (kind === 'estadio' && policy(s, 'estadio')) g *= 0.75;
  if (policy(s, 'transparencia')) g *= 0.9;
  return Math.round(g / 1000) * 1000;
}

function fundsDaily(s: GameState) {
  const c = ensureClubLife(s);
  // abre campanha nova de vez em quando
  const open = c.funds.filter((f) => !f.done && !f.failed).length;
  if (!open && s.now - c.lastFundAt > 40 * DAY) {
    const kind = R(s).pick(['reforco', 'estadio', 'ct'] as FundKind[]);
    const d = FUND_DEFS[kind];
    c.funds.unshift({ id: uid(s, 'fd'), kind, title: d.title, goal: fundGoal(s, kind), raised: 0, mine: 0, endsAt: s.now + d.days * DAY });
    c.lastFundAt = s.now;
    notify(s, `${d.emoji} ${d.title}`, `O ${club(s).short} abriu uma vaquinha de ${brl(fundGoal(s, kind))}. Contribua em Meu Time › Clube e torcida.`, 'jogo');
  }
  for (const f of c.funds) {
    if (f.done || f.failed) continue;
    // torcida contribui todo dia
    const days = FUND_DEFS[f.kind].days;
    const pace = (f.goal / days) * (0.7 + (s.fan.passion / 100) * 0.4) * R(s).int(7, 13) / 10;
    f.raised = Math.min(f.goal, f.raised + Math.round(pace * (club(s).capacity / 45000 > 1 ? 1 : 0.85)));
    if (f.raised >= f.goal) finishFund(s, f);
    else if (s.now >= f.endsAt) { f.failed = true; notify(s, 'Vaquinha encerrada', `${f.title} não bateu a meta (${brl(f.raised)} de ${brl(f.goal)}). O dinheiro vai para o fundo do clube.`, 'jogo'); }
  }
}

function finishFund(s: GameState, f: Fund) {
  f.done = true;
  const L = s.league;
  const cid = my(s);
  const gain = f.kind === 'reforco' ? 1.2 : f.kind === 'ct' ? 0.6 : 0;
  if (gain) L.strength[cid] = clamp((L.strength[cid] ?? club(s).strength) + gain, 50, 95);
  s.fan.passion = clamp(s.fan.passion + 2);
  notify(s, `Meta batida! 🎉 ${f.title}`, `A torcida juntou ${brl(f.goal)}. ${FUND_DEFS[f.kind].effect}.${f.mine ? ` Você colaborou com ${brl(f.mine)}.` : ''}`, 'sucesso');
  log(s, `${f.title}: meta batida.`);
  if (f.mine >= 50) {
    const label = f.kind === 'estadio' ? `Tijolinho do ${club(s).stadium}` : f.kind === 'ct' ? 'Placa de apoiador do CT' : 'Carta de agradecimento do clube';
    s.inventory.push({ id: uid(s, 'i'), itemId: 'historico', name: label, category: 'historico', acquiredAt: s.now, note: `Doação de ${brl(f.mine)} • ${f.title}`, displayed: true, value: 0 });
    recordMemory(s, {
      key: `vaquinha:${f.id}`, category: 'clube', art: FUND_DEFS[f.kind].emoji, hue: clubHue(s), place: club(s).stadium,
      title: `Ajudei a bater a meta: ${f.title}`, desc: `Contribuí com ${brl(f.mine)} e a torcida fechou os ${brl(f.goal)}. Meu nome está na lista dos apoiadores.`,
      details: [{ label: 'Minha doação', value: brl(f.mine) }, { label: 'Meta', value: brl(f.goal) }],
    });
  }
}

export function donate(s: GameState, fundId: string, amount: number): Res {
  const c = ensureClubLife(s);
  const f = c.funds.find((x) => x.id === fundId);
  if (!f || f.done || f.failed) return fail('Essa vaquinha já encerrou.');
  if (amount < 5) return fail('Doação mínima de R$ 5.');
  const res = charge(s, amount, 'futebol', `Vaquinha: ${f.title}`);
  if (!res.ok) return fail(res.error ?? 'Saldo insuficiente.');
  f.mine += amount;
  f.raised = Math.min(f.goal, f.raised + amount);
  s.fan.passion = clamp(s.fan.passion + Math.min(2, amount / 200));
  s.needs.happiness = clamp(s.needs.happiness + 2);
  if (f.raised >= f.goal) finishFund(s, f);
  return ok(`Você doou ${brl(amount)}. ${f.done ? 'Meta batida!' : `Já são ${brl(f.raised)} de ${brl(f.goal)}.`}`);
}

// ---------- 23 e 24. CT: treino aberto, autógrafo e foto ----------

/** Treino aberto: quintas, das 9h às 12h (horário do jogo). Sócio entra a qualquer hora (visita agendada). */
export function openTrainingNow(s: GameState) {
  const hr = (s.now % DAY) / HOUR;
  return weekday(s.now) === 4 && hr >= 9 && hr < 12;
}

export function visitCT(s: GameState): Res {
  const c = ensureClubLife(s);
  if (!inClubCity(s)) return fail(`O CT fica em ${cityById(club(s).cityId).name}.`);
  if (busy(s)) return fail('Você está ocupado agora.');
  const open = openTrainingNow(s);
  const socio = isSocio(s);
  if (!open && !socio) return fail('Treino aberto às quintas, das 9h às 12h. Sócio visita a qualquer hora.');
  if (s.job && !s.job.absentToday) {
    const w = shiftOn(s.job, s.now);
    const hr = (s.now % DAY) / HOUR;
    if (w && hr * 60 >= w[0] && hr * 60 < w[1]) return fail('Você está no horário de trabalho.');
  }
  if (s.now - c.ct.lastVisit < 2 * DAY) return fail('Você esteve no CT há pouco. Volte em 2 dias.');
  const pl = [...squad(s)].sort(() => R(s).chance(0.5) ? 1 : -1).slice(0, 3);
  c.ct = { lastVisit: s.now, present: pl.map((p) => ({ id: p.id, asked: false })), until: s.now + 3 * HOUR, visits: c.ct.visits + 1 };
  doTimedAction(s, 'clube', 'Treino aberto no CT', 150);
  s.fan.passion = clamp(s.fan.passion + 2);
  s.needs.happiness = clamp(s.needs.happiness + 6);
  return ok(`Você chegou ao CT do ${club(s).short}${open ? ' no treino aberto' : ' (visita de sócio)'}. Peça autógrafo ou foto aos jogadores que estão no gramado.`);
}

export function askPlayer(s: GameState, playerId: string, kind: 'autografo' | 'foto'): Res {
  const c = ensureClubLife(s);
  const slot = c.ct.present.find((x) => x.id === playerId);
  if (!slot || c.ct.until < s.now) return fail('Esse jogador já saiu do campo.');
  if (slot.asked) return fail('Você já falou com ele hoje.');
  const p = squad(s).find((x) => x.id === playerId);
  if (!p) return fail('Jogador não encontrado.');
  slot.asked = true;
  const fame = clamp((p.overall - 55) / 40, 0, 1);
  const chance = clamp(0.88 - fame * 0.3 + (isSocio(s) ? 0.07 : 0) + s.fan.passion / 800, 0.3, 0.97);
  if (!R(s).chance(chance)) return ok(`${p.name} estava concentrado e passou direto. Faz parte, tente outro jogador.`);
  const a = c.autos.find((x) => x.playerId === p.id) ?? (c.autos[c.autos.length] = { playerId: p.id, name: p.name, t: s.now, count: 0 });
  a.count += 1; a.t = s.now;
  if (kind === 'autografo') {
    s.inventory.push({ id: uid(s, 'i'), itemId: 'autografo', name: `Autógrafo de ${p.name}`, category: 'autografo', acquiredAt: s.now, note: `Treino no CT do ${club(s).short}`, displayed: true, value: 200 + Math.round(p.overall * 4) });
    s.needs.happiness = clamp(s.needs.happiness + 4);
  } else {
    a.photo = true;
    s.inventory.push({ id: uid(s, 'i'), itemId: 'foto', name: `Foto com ${p.name} no CT`, category: 'foto', acquiredAt: s.now, note: 'Treino aberto', displayed: true, value: 0 });
    addMoment(s, 'selfie', `Selfie com ${p.name}`, `CT do ${club(s).short}`, '🤳', clubHue(s), 1.3);
    s.needs.happiness = clamp(s.needs.happiness + 5);
  }
  s.fan.reputation = clamp(s.fan.reputation + 0.5);
  if (c.autos.length === 1 && a.count === 1) {
    recordMemory(s, { key: 'primeiro-autografo-ct', category: 'clube', art: '✍️', hue: clubHue(s), place: `CT do ${club(s).short}`, title: `Falei com ${p.name} no CT`, desc: `${kind === 'autografo' ? 'Autógrafo' : 'Foto'} de ${p.name} no treino aberto. Dia de criança de novo.`, details: [{ label: 'Jogador', value: `${p.name} (${p.pos}, camisa ${p.number})` }] });
  }
  return ok(`${kind === 'autografo' ? '✍️ Autógrafo' : '🤳 Foto'} com ${p.name} (${p.pos}, camisa ${p.number})!`);
}

// ---------- 28. Base: achar a joia ----------

const YOUTH_FIRST = ['Davi', 'Kauã', 'Enzo', 'Miguel', 'Gael', 'Theo', 'Lucca', 'Caio', 'Heitor', 'Ryan', 'Pietro', 'Yuri', 'Nicolas', 'Benício'];
const YOUTH_LAST = ['Silva', 'Souza', 'Oliveira', 'Santos', 'Lima', 'Pereira', 'Costa', 'Rocha', 'Almeida', 'Ribeiro', 'Gomes', 'Barros'];

export function watchYouth(s: GameState): Res {
  const c = ensureClubLife(s);
  if (!inClubCity(s)) return fail(`A base treina em ${cityById(club(s).cityId).name}.`);
  if (busy(s)) return fail('Você está ocupado agora.');
  if (s.now - c.youth.lastWatch < 3 * DAY) return fail('A base joga de novo em 3 dias.');
  c.youth.lastWatch = s.now;
  c.youth.seen += 1;
  const r = R(s);
  doTimedAction(s, 'clube', 'Vendo o jogo da base (Sub-20)', 120);
  s.needs.happiness = clamp(s.needs.happiness + 4);
  const chance = 0.14 * (policy(s, 'base') ? 2 : 1) + Math.min(0.1, c.youth.seen * 0.004);
  if (c.youth.joias.filter((j) => j.status === 'base').length < 4 && r.chance(chance)) {
    const pos = r.pick(['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'] as SquadPlayer['pos'][]);
    const j: Joia = { id: uid(s, 'jo'), name: `${r.pick(YOUTH_FIRST)} ${r.pick(YOUTH_LAST)}`, pos, age: r.int(16, 18), overall: r.int(52, 62), potential: r.int(80, 92), since: s.now, status: 'base' };
    c.youth.joias.unshift(j);
    notify(s, 'Achei uma joia! 💎', `Você notou ${j.name}, ${j.age} anos (${j.pos}), na base do ${club(s).short}. Acompanhe a evolução dele.`, 'sucesso');
    return ok(`💎 Você notou ${j.name} (${j.pos}, ${j.age} anos): drible curto e cabeça boa. Fique de olho!`);
  }
  return ok(r.pick(['Jogo truncado, mas deu para ver uns garotos com futuro.', 'A base ganhou de 3 a 1. Teve gol de falta de um menino de 17.', 'Chuva fina, arquibancada vazia e muita vontade em campo.']));
}

function youthMonthly(s: GameState) {
  const c = ensureClubLife(s);
  const r = R(s);
  for (const j of c.youth.joias) {
    if (j.status !== 'base') continue;
    j.overall = Math.min(j.potential, j.overall + r.int(1, 3));
    if ((s.now - j.since) / DAY > 330) j.age = Math.min(j.age + 1, 21);
    if (j.overall >= 72) {
      j.status = r.chance(0.3) ? 'vendido' : 'subiu';
      if (j.status === 'vendido') {
        j.sold = Math.round((j.potential - 55) * r.int(8, 14) * 100) / 100;
        j.note = `Vendido para a Europa por €${j.sold} mi`;
      } else j.note = `Subiu para o profissional, ${j.overall} de nível`;
      notify(s, j.status === 'vendido' ? 'Sua joia foi vendida! 💎💶' : 'Sua joia subiu para o time! 💎⚽', `${j.name}: ${j.note}. Você viu antes de todo mundo.`, 'sucesso');
      s.fan.passion = clamp(s.fan.passion + 2);
      recordMemory(s, { key: `joia:${j.id}`, category: 'clube', art: '💎', hue: clubHue(s), place: `CT do ${club(s).short}`, title: `Eu vi ${j.name} na base`, desc: `${j.note}. Eu avisei no Resenha que o garoto era craque.`, details: [{ label: 'Posição', value: j.pos }, { label: 'Nível', value: String(j.overall) }] });
    }
  }
}

// ---------- 29. Camarote de empresa e networking ----------

const HOSTS = [['Construtora Horizonte', 'diretor comercial'], ['Banco Meridional', 'gerente regional'], ['Usina Santa Clara', 'diretora financeira'], ['Rede Mais Supermercados', 'sócio-proprietário'], ['Transportes Vale Verde', 'diretor de logística'], ['Clínica Vida Plena', 'sócio-fundador']];

function boxDaily(s: GameState) {
  const c = ensureClubLife(s);
  const b = c.box;
  for (const i of b.invites) {
    const f = s.league.fixtures.find((x) => x.id === i.fixtureId);
    if (i.status === 'aberto' && s.now > i.expires) i.status = 'perdido';
    if (i.status === 'aceito' && f && f.played) i.status = 'perdido';
  }
  if (b.invites.length > 12) b.invites.length = 12;
  if (!s.job || s.now - b.lastInvite < 12 * DAY || !R(s).chance(0.18)) return;
  const my_ = my(s);
  const f = s.league.fixtures.filter((x) => !x.played && x.home === my_ && x.kickoff > s.now + 3 * DAY && x.kickoff < s.now + 20 * DAY && !b.invites.some((i) => i.fixtureId === x.id)).sort((a, z) => a.kickoff - z.kickoff)[0];
  if (!f) return;
  const [company, role] = R(s).pick(HOSTS);
  const host = `${R(s).pick(FIRST)} ${R(s).pick(LAST)}`;
  b.lastInvite = s.now;
  b.invites.unshift({ id: uid(s, 'cx'), company, host: `${host}, ${role}`, fixtureId: f.id, expires: f.kickoff - DAY, status: 'aberto' });
  notify(s, 'Convite de camarote 🥂', `${host} (${company}) te convidou para o camarote em ${clubById(f.home).short} x ${clubById(f.away).short}, ${fmtDateTime(f.kickoff)}. Responda em Meu Time › Clube e torcida.`, 'jogo');
}

export function answerBox(s: GameState, id: string, accept: boolean): Res {
  const i = ensureClubLife(s).box.invites.find((x) => x.id === id);
  if (!i || i.status !== 'aberto') return fail('Convite indisponível.');
  const f = s.league.fixtures.find((x) => x.id === i.fixtureId);
  if (!f || f.played) { i.status = 'perdido'; return fail('Esse jogo já passou.'); }
  if (!accept) { i.status = 'recusado'; return ok('Convite recusado com educação. Pode pegar mal com o anfitrião.'); }
  const t = { id: uid(s, 'tk'), fixtureId: f.id, sector: 'camarote' as const, qty: 1, companions: [], price: 0, boughtAt: s.now, urbanMode: 'uber' as const, status: 'valido' as const, gift: true };
  s.tickets.push(t);
  i.status = 'aceito'; i.ticketId = t.id;
  return ok(`Convite aceito: seu ingresso de camarote está em Ingressos (${clubById(f.home).short} x ${clubById(f.away).short}). Vá de camisa social e sorria.`);
}

/** Depois do jogo no estádio: se foi com convite, rola networking. */
export function clubLifeOnStadium(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const c = ensureClubLife(s);
  const inv = c.box.invites.find((i) => i.fixtureId === f.id && i.status === 'aceito');
  if (!inv) return;
  const r = R(s);
  inv.status = 'usado';
  const [role, company] = [inv.host.split(', ')[1] ?? 'executivo', inv.company];
  const name = inv.host.split(',')[0];
  const mood = result === 'V' ? 0.2 : result === 'D' ? -0.15 : 0;
  const pts = r.chance(0.55 + mood) ? 2 : 1;
  c.box.points += pts;
  const old = c.box.contacts.find((x) => x.name === name);
  if (old) { old.lvl += 1; old.t = s.now; } else c.box.contacts.unshift({ name, role, company, t: s.now, lvl: 1 });
  s.needs.stress = clamp(s.needs.stress - 4);
  let extra = '';
  if (s.job && c.box.points >= 3 && !s.counters['box:raise1']) {
    s.counters['box:raise1'] = 1;
    s.job.salary = Math.round(s.job.salary * 1.06);
    extra = ` Uma indicação resultou em reajuste de 6% no seu salário (${brl(s.job.salary)}).`;
  } else if (c.box.points >= 6 && !s.counters['box:bonus']) {
    s.counters['box:bonus'] = 1;
    earn(s, 1500, 'outros', `Bônus por indicação (networking no camarote)`);
    extra = ' Um contato do camarote te indicou para um freela e rendeu R$ 1.500.';
  }
  notify(s, 'Networking no camarote 🥂', `Você conversou com ${name} (${role}, ${company}) durante o jogo. Contatos: ${c.box.contacts.length} • pontos ${c.box.points}.${extra}`, 'sucesso');
  log(s, `Camarote ${company}: networking com ${name}.`);
}

// ---------- 30. Apostas de amizade com prenda ----------

export function nextHome(s: GameState): Fixture | undefined {
  return s.league.fixtures.filter((x) => !x.played && (x.home === my(s) || x.away === my(s)) && x.kickoff > s.now + HOUR).sort((a, b) => a.kickoff - b.kickoff)[0];
}

export function friendBet(s: GameState, personId: string, prize: PrizeId): Res {
  const c = ensureClubLife(s);
  const p = s.people.find((x) => x.id === personId);
  const f = nextHome(s);
  if (!p || !f) return fail('Sem jogo marcado ou pessoa inválida.');
  if (!isFriendly(p)) return fail('Só rola aposta com quem é de boa com você.');
  if (c.bets.some((b) => b.personId === personId && b.fixtureId === f.id)) return fail('Vocês já apostaram neste jogo.');
  if (p.clubId === my(s)) return fail('A aposta é com quem torce para outro time.');
  const pz = PRIZES.find((x) => x.id === prize)!;
  c.bets.push({ id: uid(s, 'bt'), personId, fixtureId: f.id, prize, t: s.now });
  ensurePhone(s);
  const chat = chatForPerson(s, personId);
  pushMsg(s, chat, 'me', `Aposta: se o ${club(s).short} ganhar, você paga ${pz.name.toLowerCase()} ${pz.emoji}. Se não ganhar, pago eu!`);
  pushMsg(s, chat, personId, R(s).pick(['Fechado! Vai chorar depois 😎', 'Topo! Anota aí 📝', 'Aposta feita, guarda a carteira 🤝']));
  bondGain(s, p, 0.6);
  return ok(`Aposta fechada com ${shortName(p)}: ${pz.emoji} ${pz.name} no jogo de ${fmtDate(f.kickoff)}.`);
}

function settleBets(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  const c = ensureClubLife(s);
  const mine = c.bets.filter((b) => b.fixtureId === f.id);
  if (!mine.length) return;
  c.bets = c.bets.filter((b) => b.fixtureId !== f.id);
  const r = R(s);
  for (const b of mine) {
    const p = s.people.find((x) => x.id === b.personId);
    if (!p) continue;
    const pz = PRIZES.find((x) => x.id === b.prize)!;
    ensurePhone(s);
    const chat = chatForPerson(s, p.id);
    const nm = shortName(p);
    if (result === 'E') { pushMsg(s, chat, p.id, 'Empate, aposta anulada 🤝'); continue; }
    if (result === 'V') {
      const calote = r.chance(p.trait === 'Pavio curto' ? 0.25 : 0.1);
      if (calote) {
        pushMsg(s, chat, p.id, 'Aposta?? Que aposta?? 😅');
        notify(s, 'Aposta ganha, mas... 😤', `${nm} deu uma enrolada para pagar ${pz.name.toLowerCase()}. Cobre pelo Resenha.`, 'info');
        bondGain(s, p, -1.5, { grudge: 2 });
        continue;
      }
      if (pz.id === 'pix') earn(s, pz.cost, 'outros', `Aposta ganha de ${nm}`);
      s.needs.happiness = clamp(s.needs.happiness + 6);
      if (pz.id === 'churrasco' || pz.id === 'pizza') s.needs.satiety = clamp(s.needs.satiety + 25);
      pushMsg(s, chat, p.id, pz.id === 'camisa' ? 'Tá, vou ter que vestir sua camisa... 😭' : `Perdi, né? ${pz.name} é por minha conta 😤 ${pz.emoji}`);
      notify(s, `Aposta paga ${pz.emoji}`, `${nm} pagou: ${pz.name}.`, 'sucesso');
      bondGain(s, p, 1.4);
    } else {
      if (pz.cost) charge(s, pz.cost, 'outros', `Aposta perdida com ${nm}: ${pz.name}`);
      pushMsg(s, chat, p.id, pz.id === 'camisa' ? 'Hoje você veste a minha camisa! 😂' : `${pz.name} ${pz.emoji}! Pode pagando 😂🤑`);
      notify(s, `Aposta perdida ${pz.emoji}`, `Você deve ${pz.name.toLowerCase()} a ${nm}.${pz.cost ? ` (-${brl(pz.cost)})` : ''}`, 'info');
      s.needs.happiness = clamp(s.needs.happiness - 2);
      bondGain(s, p, 1);
    }
  }
}

// ---------- Extra: bolão da firma ----------

export const POOL_STAKE = 20;

export function joinPool(s: GameState, hg: number, ag: number): Res {
  const c = ensureClubLife(s);
  if (!s.job) return fail('O bolão da firma exige emprego.');
  if (c.pool) return fail('Você já está no bolão desta rodada.');
  const f = nextHome(s);
  if (!f) return fail('Sem jogo do seu time marcado.');
  if (f.kickoff - s.now < 2 * HOUR) return fail('Bolão fecha 2h antes do jogo.');
  const res = charge(s, POOL_STAKE, 'outros', `Bolão da firma: ${clubById(f.home).short} x ${clubById(f.away).short}`);
  if (!res.ok) return fail(res.error ?? 'Saldo insuficiente.');
  c.pool = { fixtureId: f.id, hg: clamp(hg, 0, 9), ag: clamp(ag, 0, 9), stake: POOL_STAKE, mates: R(s).int(7, 16), carry: c.poolCarry };
  c.poolCarry = 0;
  return ok(`Palpite ${hg} x ${ag} registrado no bolão (${c.pool.mates} colegas). Pote: ${brl(c.pool.mates * POOL_STAKE + c.pool.carry)}.`);
}

function settlePool(s: GameState, f: Fixture) {
  const c = ensureClubLife(s);
  const p = c.pool;
  if (!p || p.fixtureId !== f.id) return;
  c.pool = null;
  const pot = (p.mates + 1) * p.stake + p.carry;
  const exact = p.hg === f.hg && p.ag === f.ag;
  const others = R(s).chance(0.45) ? 1 : 0; // colegas que também cravaram
  if (exact) {
    const prize = Math.round(pot / (1 + others));
    earn(s, prize, 'outros', 'Bolão da firma: cravou o placar');
    notify(s, 'Cravou o bolão! 🎯', `Você acertou ${f.hg} x ${f.ag} e levou ${brl(prize)}${others ? ' (dividido com um colega)' : ''}. A firma toda comentando.`, 'sucesso');
    s.needs.happiness = clamp(s.needs.happiness + 6);
  } else {
    const roll = R(s).chance(0.5);
    if (roll) { c.poolCarry = pot - p.stake; notify(s, 'Bolão acumulou 💰', `Ninguém cravou ${f.hg} x ${f.ag}. O pote de ${brl(c.poolCarry)} acumula para o próximo jogo.`, 'info'); }
    else notify(s, 'Bolão da firma', `Você palpitou ${p.hg} x ${p.ag}, deu ${f.hg} x ${f.ag}. Um colega cravou e levou o pote.`, 'info');
  }
}

// ---------- Ganchos ----------

export function clubLifeOnFullTime(s: GameState, f: Fixture, result: 'V' | 'E' | 'D') {
  settleBets(s, f, result);
  settlePool(s, f);
}

export function clubLifeDaily(s: GameState) {
  ensureClubLife(s);
  electionDaily(s);
  fundsDaily(s);
  boxDaily(s);
  if (new Date(s.now).getUTCDate() === 1) youthMonthly(s);
  const c = ensureClubLife(s);
  if (c.ct.until < s.now && c.ct.present.length) c.ct.present = [];
  void dayKey;
}
