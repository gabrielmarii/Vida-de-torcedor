import { applyPerks } from './legado';
import { ensureFood } from './food';
import { applyPlus } from './lenda';
import { ensureBoteco } from './boteco';
import { BANKS, type BankDef } from '../data/banks';
import { ensureHome } from './housing';
import { ensureFriends } from './friends';
import { ensureGifts } from './gifts';
import { ensureMoney } from './finance';
import { ensureLottery } from './lottery';
import { ensureIncome } from './income';
import { ensureLife } from './life';
import { ensureWorld } from './world';
import { ensureDocs } from './abroad';
import { ensureVoyage } from './voyage';
import { ensureDream } from './dream';
import { jobDef } from '../data/jobs';
import { addNews, newLeague, progressCompetitions } from './league';
import { hashSeed } from './rng';
import { initFamily } from './social';
import { ensurePhone } from './phone';
import type { PhoneState } from './types';
import { dateParts, dayKey, mk } from './time';
import { focusName, startFocus } from './focus';
import type { Avatar, EducationLevel, FinancialStart, GameState, Personality } from './types';
import { hire, refreshJobOffers } from './work';
import { COMPANIES } from '../data/jobs';
import { clubById } from '../data/clubs';
import { estadualOf } from '../data/competitions';
import { notify } from './util';
import { DIFFICULTIES, type DifficultyId } from './difficulty';
import { generateMonthBills } from './finance';

export const SAVE_VERSION = 1;
export const START_DATE = mk(2027, 1, 11, 8, 0);

export interface NewGameInput {
  firstName: string;
  lastName: string;
  birth: number;
  homeCityId: string;
  country: string;
  avatar: Avatar;
  gender: 'm' | 'f' | 'x';
  clubId: string;
  financial: FinancialStart;
  jobId: string | null;
  /** Saldo e poupança escolhidos livremente (substituem os do perfil financeiro). */
  balance?: number;
  savings?: number;
  /** Banco principal (padrão: Caixa). */
  bankId?: string;
  personality: Personality;
  education: EducationLevel;
  /** Modo de dificuldade (padrão: realista, o jogo de sempre). */
  difficulty?: DifficultyId;
  /** Jogo Novo+: herda o legado de uma lenda do Salão da Fama. */
  legacy?: import('./lenda').HallEntry;
  /** Save de um campeonato só: chave do catálogo (engine/focusCatalog.ts) e edição. */
  focus?: { key: string; season: number };
  /** Heranças escolhidas do Jogo Novo+ (engine/legado.ts PERKS). */
  perks?: string[];
}

export const MAX_START_MONEY = 100000;
export const clampMoney = (v: number) => Math.max(0, Math.min(MAX_START_MONEY, Math.round((Number.isFinite(v) ? v : 0) / 10) * 10));

/** Saldo sugerido para a profissão: cerca de 1,5 salário (sem emprego, uma reserva mínima). */
export const suggestedBalance = (salary: number | null) => (salary ? clampMoney(salary * 1.5) : 800);

/** Bancos que aceitam abrir conta no começo (score do perfil e renda da profissão). */
export function startBanks(financial: FinancialStart, salary: number | null): BankDef[] {
  const score = FINANCIAL_STARTS[financial].score;
  return BANKS.filter((b) => !b.minWealth && b.minScore <= score && b.minIncome <= (salary ?? 0));
}

export const FINANCIAL_STARTS: Record<FinancialStart, { label: string; balance: number; savings: number; card: number; score: number; housing: string; desc: string }> = {
  apertado: { label: 'Apertado', balance: 600, savings: 0, card: 800, score: 480, housing: 'pais', desc: 'Pouco dinheiro, mora com os pais.' },
  medio: { label: 'Equilibrado', balance: 3500, savings: 2000, card: 2500, score: 620, housing: 'kitnet', desc: 'Uma reserva pequena e uma kitnet alugada.' },
  confortavel: { label: 'Confortável', balance: 12000, savings: 15000, card: 8000, score: 780, housing: 'apto', desc: 'Boa reserva, apartamento e crédito bom.' },
};

export const PERSONALITIES: Record<Personality, { label: string; desc: string }> = {
  fanatico: { label: 'Fanático', desc: '+Paixão pelo time; resultados mexem mais com o humor.' },
  equilibrado: { label: 'Equilibrado', desc: 'Sem bônus ou penalidades.' },
  festeiro: { label: 'Festeiro', desc: 'Faz amigos com mais facilidade.' },
  racional: { label: 'Racional', desc: 'Mais estável emocionalmente, menos sociável.' },
  workaholic: { label: 'Workaholic', desc: 'Menos estresse no trabalho e mais chance em entrevistas.' },
};

export function createGame(input: NewGameInput): GameState {
  const seed = hashSeed(input.firstName, input.lastName, input.clubId, Date.now());
  const fin = FINANCIAL_STARTS[input.financial];
  const s: GameState = {
    version: SAVE_VERSION,
    ...(input.difficulty && input.difficulty !== 'realista' ? { difficulty: input.difficulty } : {}),
    rng: seed,
    now: START_DATE,
    createdAt: seed,
    character: {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      birth: input.birth,
      homeCityId: input.homeCityId,
      country: input.country,
      avatar: input.avatar,
      clubId: input.clubId,
      personality: input.personality,
      gender: input.gender,
    },
    needs: { energy: 85, sleep: 85, satiety: 70, health: 90, happiness: 65, stress: 25 },
    fan: {
      passion: input.personality === 'fanatico' ? 80 : 60,
      reputation: 5,
      xp: 0,
      gamesAttended: 0,
      gamesTV: 0,
      awayGames: 0,
      trips: 0,
      stadiums: [],
      classicsAttended: 0,
      finalsAttended: 0,
      torcidaMember: false,
      caravans: 0,
      seasonsFollowed: 0,
    },
    finance: {
      balance: clampMoney((input.balance ?? fin.balance) * DIFFICULTIES[input.difficulty ?? 'realista'].start),
      savings: clampMoney((input.savings ?? fin.savings) * DIFFICULTIES[input.difficulty ?? 'realista'].start),
      mainBank: input.bankId && BANKS.some((b) => b.id === input.bankId) ? input.bankId : 'caixa',
      investments: { cdb: 0, acoes: 0, cripto: 0, tesouro: 0, fii: 0 },
      creditScore: fin.score,
      cardLimit: fin.card,
      cardOpen: 0,
      invoices: [],
      installments: [],
      loans: [],
      bills: [],
      transactions: [],
      autopay: true,
      pendingSalary: 0,
      monthlyIncomeHistory: [],
    },
    job: null,
    jobHistory: [],
    jobOffers: [],
    business: null,
    education: { level: input.education, courses: [], completed: [] },
    housingId: fin.housing,
    car: null,
    people: [],
    relationship: { status: 'solteiro', partnerId: null, since: START_DATE },
    groups: [],
    league: newLeague(seed, 2027, input.clubId, !!input.focus),
    tickets: [],
    bookings: [],
    stays: [],
    commitments: [],
    location: { cityId: input.homeCityId, transit: null },
    inventory: [],
    achievements: {},
    notifications: [],
    pendingEvents: [],
    counters: {},
    activity: null,
    matchLog: [],
    lastProcessedDay: dayKey(START_DATE),
    idSeq: 0,
    phone: undefined as unknown as PhoneState,
    tourism: { visits: [] },
    rentals: [],
    socio: null,
    torcida: null,
    memories: [],
  };
  if (input.focus) {
    // o relógio começa uma semana antes do primeiro jogo do campeonato escolhido
    s.now = startFocus(s, input.focus.key, input.focus.season);
    s.relationship.since = s.now;
    s.lastProcessedDay = dayKey(s.now);
    for (const n of s.league.news) n.t = s.now;
    s.notifications = [];
  }
  initFamily(s);
  ensurePhone(s);
  ensureDocs(s);
  ensureVoyage(s);
  ensureDream(s);
  if (input.jobId) {
    const def = jobDef(input.jobId);
    hire(s, def, COMPANIES[seed % COMPANIES.length], def.salary);
    s.notifications = [];
  }
  refreshJobOffers(s);
  generateMonthBills(s); // contas de janeiro (vencem dia 10/01 -> já vencidas não: ajusta para dia 20)
  const day0 = dateParts(s.now);
  // vencem no dia 20; quem começa depois disso paga no mês seguinte
  const due = mk(day0.y, day0.m + (day0.d >= 18 ? 1 : 0), 20, 12);
  for (const b of s.finance.bills) b.due = due;
  if (!s.focus) progressCompetitions(s);
  const club = clubById(input.clubId);
  if (s.focus) addNews(s, input.clubId, `${focusName(s)}: tabela definida`, `A bola rola em uma semana. ${club.name} já treina com ${s.league.coaches[input.clubId]}.`, 'geral');
  else addNews(s, input.clubId, `Pré-temporada: ${club.name} se prepara para 2027`, `O técnico ${s.league.coaches[input.clubId]} comanda os treinos no CT. ${estadualOf(input.clubId) ? `O ${estadualOf(input.clubId)!.name} começa no meio de janeiro e o` : 'O'} ${s.league.divisions!.a.includes(input.clubId) ? 'Brasileirão' : 'Série B'} estreia no fim de janeiro.`, 'geral');
  notify(s, `Bem-vindo, ${s.character.firstName}! ⚽`, `Sua vida de torcedor do ${club.name} começa agora. Use o relógio no topo para avançar o tempo.`, 'sucesso');
  if (!s.focus) ensureWorld(s); // ano de Mundial: sorteio dos grupos já no início
  ensureHome(s);
  ensureFriends(s);
  ensureGifts(s);
  ensureFood(s); // geladeira com o básico da semana
  ensureBoteco(s);
  ensureMoney(s);
  ensureLottery(s);
  ensureIncome(s);
  ensureLife(s);
  if (input.legacy) { applyPlus(s, input.legacy); applyPerks(s, input.legacy, input.perks ?? []); }
  return s;
}
