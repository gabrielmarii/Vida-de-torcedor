// Modelo de dados central do jogo. Tudo aqui é serializável (JSON)
// para permitir o salvamento automático no navegador.

import type { EuroComp, EuroUefaId } from '../data/euro';
import type { CupId } from '../data/nations';
import type { MaisComp } from './mais';

export type Personality = 'fanatico' | 'equilibrado' | 'festeiro' | 'racional' | 'workaholic';
export type FinancialStart = 'apertado' | 'medio' | 'confortavel';
export type EducationLevel = 'fundamental' | 'medio' | 'tecnico' | 'superior' | 'pos';

export interface Avatar {
  skin: number; // índice de paleta
  hair: number;
  emoji: string;
}

export interface Character {
  firstName: string;
  lastName: string;
  birth: number;
  homeCityId: string;
  country: string;
  avatar: Avatar;
  clubId: string;
  personality: Personality;
  gender: 'm' | 'f' | 'x';
}

export interface Needs {
  energy: number; // 0-100
  sleep: number; // descanso (0 = exausto)
  satiety: number; // alimentação
  health: number;
  happiness: number;
  stress: number; // 0 = tranquilo, 100 = no limite
}

export interface FanStats {
  passion: number; // 0-100
  reputation: number; // 0-100
  xp: number;
  gamesAttended: number;
  gamesTV: number;
  awayGames: number;
  trips: number;
  stadiums: string[];
  classicsAttended: number;
  finalsAttended: number;
  torcidaMember: boolean;
  caravans: number;
  seasonsFollowed: number;
  /** países visitados fora do país de origem (saves antigos começam vazio) */
  countries?: string[];
}

export type TxCategory =
  | 'salario' | 'moradia' | 'contas' | 'alimentacao' | 'transporte' | 'futebol' | 'viagens'
  | 'hospedagem' | 'compras' | 'saude' | 'educacao' | 'lazer' | 'cartao' | 'emprestimo'
  | 'investimento' | 'negocio' | 'outros' | 'familia' | 'renda_extra' | 'rendimentos' | 'impostos' | 'loteria' | 'presentes';

export interface Transaction {
  id: string;
  t: number;
  amount: number; // + entrada, - saída
  category: TxCategory;
  desc: string;
  method: 'saldo' | 'credito' | 'poupanca';
}

export interface Bill {
  id: string;
  kind: 'aluguel' | 'agua' | 'energia' | 'internet' | 'alimentacao' | 'transporte' | 'celular' | 'curso' | 'filhos' | 'torcida' | 'socio' | 'carro' | 'imposto' | 'condominio' | 'iptu' | 'financiamento' | 'seguro' | 'outros';
  name: string;
  amount: number;
  due: number;
  paid: boolean;
  overdueDays: number;
  fine: number;
}

export interface Installment {
  id: string;
  desc: string;
  total: number;
  monthly: number;
  remaining: number; // parcelas restantes
  category: TxCategory;
}

export interface CardInvoice {
  id: string;
  closedAt: number;
  due: number;
  amount: number;
  paid: number;
  status: 'aberta' | 'fechada' | 'paga' | 'atrasada';
}

/** Cartão de um banco: a conta principal (Finance) e cada BankAccount têm os mesmos campos. */
export interface CardHolder {
  cardLimit: number;
  cardOpen: number;
  invoices: CardInvoice[];
  installments: Installment[];
  lastLimitAsk?: number;
}

/** Conta em outro banco (o saldo dela faz parte de finance.balance; engine/banks.ts). */
export interface BankAccount extends CardHolder {
  id: string;
  bankId: string;
  /** quanto do finance.balance está nesta conta */
  balance: number;
  openedAt: number;
  /** meses em dia (para ofertas de aumento de limite) */
  goodMonths: number;
}

export interface Loan {
  id: string;
  principal: number;
  monthly: number;
  remaining: number;
  rate: number;
  nextDue: number;
}

export interface Finance {
  balance: number;
  savings: number;
  investments: { cdb: number; acoes: number; cripto: number; tesouro: number; fii: number };
  /** quanto foi aplicado em cada investimento (para o IR sobre o lucro; ensureMoney migra) */
  basis?: Partial<Record<InvestKind, number>>;
  /** orçamento mensal por categoria */
  budget?: Partial<Record<TxCategory, number>>;
  /** alertas de orçamento já enviados no mês ("2027-03:lazer:80") */
  budgetAlerts?: string[];
  /** caixinhas / metas de economia */
  goals?: SavingsGoal[];
  /** totais por ano-calendário para o Imposto de Renda */
  yearTotals?: Record<string, YearTotals>;
  /** declarações do IR por ano-base */
  tax?: Record<string, TaxReturn>;
  lastLimitAsk?: number;
  /** banco da conta principal (salário); ensureMoney migra */
  mainBank?: string;
  /** contas em outros bancos; finance.balance é o total de todas as contas */
  banks?: BankAccount[];
  /** cartão preferido nas compras no crédito: 'main' ou id da conta */
  defaultCard?: string;
  creditScore: number; // 0-1000
  cardLimit: number;
  cardOpen: number; // fatura aberta (compras do ciclo)
  invoices: CardInvoice[];
  installments: Installment[];
  loans: Loan[];
  bills: Bill[];
  transactions: Transaction[];
  autopay: boolean;
  pendingSalary: number;
  monthlyIncomeHistory: { month: string; income: number; expense: number }[];
}

export type InvestKind = 'cdb' | 'acoes' | 'cripto' | 'tesouro' | 'fii';

export interface SavingsGoal {
  id: string;
  name: string;
  emoji: string;
  target: number;
  saved: number;
  createdAt: number;
  deadline?: number;
  done?: boolean;
  /** aporte automático todo dia 6 (se houver saldo folgado) */
  auto?: number;
}

export interface YearTotals {
  salario: number;
  extra: number;
  saude: number;
  educacao: number;
  impostoInvest: number;
}

export interface TaxReturn {
  filedAt?: number;
  /** + a pagar, - restituição */
  result: number;
  paid?: boolean;
  refundAt?: number;
  refunded?: boolean;
  fined?: boolean;
}

// ---------- Renda extra ----------

export interface GigOffer {
  id: string;
  gigId: string;
  title: string;
  start: number;
  end: number;
  pay: number;
  /** gorjetas/variável estimado */
  tips: number;
  cityId: string;
  expires: number;
  status: 'aberta' | 'aceita' | 'feita' | 'perdida' | 'recusada';
  fixtureId?: string;
  /** custo antecipado (estoque do ambulante) */
  cost?: number;
}

export interface Listing {
  id: string;
  ownedId: string;
  name: string;
  emoji: string;
  ask: number;
  market: number;
  listedAt: number;
  offer?: { value: number; who: string; expires: number };
  views: number;
}

export interface SponsorDeal {
  id: string;
  brand: string;
  pay: number;
  acceptedAt?: number;
  expires: number;
  status: 'oferta' | 'aceita' | 'paga' | 'perdida';
}

export interface IncomeState {
  /** horas, nota e ganhos por tipo de bico */
  stats: Record<string, { hours: number; rating: number; earned: number; jobs: number }>;
  offers: GigOffer[];
  listings: Listing[];
  monetized: boolean;
  /** quarto/imóvel alugado para inquilino */
  room?: { since: number; rent: number; tenant: string; late: number };
  deals: SponsorDeal[];
  lastAdPay?: number;
  log: { t: number; source: string; desc: string; value: number }[];
}

export interface JobDef {
  id: string;
  title: string;
  sector: string;
  salary: number;
  days: number[]; // dias da semana (0=dom)
  start: number; // hora
  end: number;
  education: EducationLevel;
  stress: number; // estresse por hora
  overtime: boolean;
  remote: boolean;
  promotesTo?: string;
  /** Vale-refeição/alimentação mensal (R$), pago com o salário. */
  vr?: number;
  perks?: string[];
  /** Modelos de trabalho permitidos (padrão: só presencial). */
  modes?: WorkMode[];
  defaultMode?: WorkMode;
}

export type WorkMode = 'presencial' | 'hibrido' | 'remoto';

/** Meta mensal de horas do trabalho flexível (home office / híbrido). */
export interface WorkQuota {
  key: string; // 'AAAA-MM'
  done: number;
  /** Horas abonadas (atestado, feriados do mês). */
  credit: number;
  lastPct?: number;
}

export interface RaiseRecord {
  t: number;
  kind: 'nivel' | 'merito' | 'anual' | 'promocao';
  from: number;
  to: number;
  note: string;
}

export interface Job {
  defId: string;
  company: string;
  title: string;
  salary: number;
  days: number[];
  start: number;
  end: number;
  hiredAt: number;
  performance: number; // 0-100
  absences: number[]; // timestamps das faltas
  lastRaiseAsk: number;
  dayOffs: string[]; // dayKeys de folgas aprovadas
  vacation?: { from: string; to: string };
  overtime: { day: string; hours: number; bank?: boolean }[];
  workedToday: number;
  absentToday: number;
  /** Horas acumuladas no banco de horas (saves antigos: ausente = 0). */
  hourBank?: number;
  /** Folgas compensadas pelo banco de horas (pagas). */
  paidOffs?: string[];
  lastPromoAsk?: number;
  /** Modelo de trabalho (saves antigos: derivado do cargo). */
  mode?: WorkMode;
  /** Nível interno do cargo: 0 Júnior, 1 Pleno, 2 Sênior, 3 Especialista. */
  level?: number;
  /** Desde quando está no cargo atual (promoção reinicia). */
  roleSince?: number;
  lastReview?: number;
  lastAdjust?: number;
  quota?: WorkQuota;
  /** Cumprir a meta sozinho: começa home office todo dia útil no horário. */
  auto?: { hours: number; start: number } | null;
  raises?: RaiseRecord[];
  /** 2 = jornada reduzida já aplicada. */
  sched?: number;
}

export interface JobOffer {
  id: string;
  defId: string;
  company: string;
  salary: number;
  expires: number;
  status: 'aberta' | 'entrevista' | 'reprovado' | 'contratado';
}

export interface Business {
  kind: string;
  name: string;
  invested: number;
  level: number;
  management: number; // 0-100
  openedAt: number;
  lastProfit: number;
}

export interface CourseEnrollment {
  courseId: string;
  startedAt: number;
  hoursDone: number;
}

export interface Education {
  level: EducationLevel;
  courses: CourseEnrollment[];
  completed: string[];
}

export type PersonRole = 'pai' | 'mae' | 'irmao' | 'avo' | 'tio' | 'primo' | 'amigo' | 'conhecido' | 'rival' | 'colega' | 'parceiro' | 'filho';

export interface Person {
  id: string;
  name: string;
  gender: 'm' | 'f';
  birth: number;
  clubId: string;
  role: PersonRole;
  affinity: number; // 0-100
  romance: number; // 0-100 (apenas para interesses amorosos)
  emoji: string;
  trait: string;
  lastContact: number;
  inTorcida: boolean;
  /** Apelido escolhido pelo jogador (aparece no celular e nas conversas). */
  nickname?: string;
  /** Cidade onde a pessoa mora (padrão: a cidade de casa do personagem). */
  cityId?: string;
  /** Observação livre do jogador sobre a pessoa. */
  note?: string;
  /** Criada ou editada pelo jogador. */
  custom?: boolean;
}

export interface Relationship {
  status: 'solteiro' | 'namorando' | 'noivo' | 'casado';
  partnerId: string | null;
  since: number;
}

export interface Group {
  id: string;
  name: string;
  members: string[];
  createdAt: number;
}

export type Competition = 'brasileirao' | 'serie-b' | 'copa' | 'supercopa' | 'recopa' | 'estadual' | 'libertadores' | 'sulamericana' | 'intercontinental' | 'mundial' | 'champions' | 'selecoes' | 'serie-c' | 'serie-d' | 'nordeste' | 'verde' | 'copinha' | 'amistoso' | MaisComp | EuroComp;
export type ContinentalComp = 'libertadores' | 'sulamericana';

export interface MatchEvent {
  minute: number;
  type: 'gol' | 'amarelo' | 'vermelho' | 'penalti';
  side: 'home' | 'away';
  player: string;
}

export interface Fixture {
  id: string;
  comp: Competition;
  round: number;
  stage?: string;
  /** Estadual: UF do campeonato. Libertadores/Sul-Americana/Mundial: letra do grupo. */
  group?: string;
  /** Campo neutro (torneios da FIFA): id em VENUES de data/world.ts. */
  venue?: string;
  /** Copas de seleções (comp 'selecoes'): qual torneio. */
  cup?: CupId;
  /** Mata-mata em ida e volta (playoff da Série B). */
  leg?: 1 | 2;
  home: string;
  away: string;
  kickoff: number;
  played: boolean;
  hg: number;
  ag: number;
  pens?: [number, number];
  events: MatchEvent[];
  broadcast: string[];
  attendance?: number;
  /** Placar mudado no tribunal (tapetão): quem ganhou os pontos */
  tapetao?: 'meu' | 'rival';
  /** Partida do seu time em andamento: resultado já sorteado, revelado minuto a minuto. */
  live?: LiveMatch;
}

export interface FixtureOutcome {
  hg: number;
  ag: number;
  events: MatchEvent[];
  pens?: [number, number];
  attendance: number;
  scorers: string[];
}

export type LiveKind =
  | 'apito' | 'gol' | 'penalti' | 'amarelo' | 'vermelho' | 'chance' | 'trave' | 'defesa'
  | 'escanteio' | 'falta' | 'impedimento' | 'substituicao' | 'var' | 'replay' | 'intervalo' | 'fim';

export interface LiveItem {
  minute: number; // minuto de jogo (pode passar de 90 nos acréscimos)
  at: number; // minutos reais desde o apito inicial
  kind: LiveKind;
  side?: 'home' | 'away';
  text: string;
  score?: [number, number]; // placar depois do lance (gols)
  /** Jogador do lance (gol, cartão, chance). Saves antigos não têm. */
  player?: string;
  /** Substituição: quem saiu e quem entrou. */
  out?: string;
  inn?: string;
}

export interface LiveMatch {
  outcome: FixtureOutcome;
  feed: LiveItem[];
  stats: { possHome: number; shots: [number, number]; onTarget: [number, number]; corners: [number, number] };
}

export interface SquadPlayer {
  id: string;
  name: string;
  pos: 'GOL' | 'ZAG' | 'LAT' | 'VOL' | 'MEI' | 'ATA';
  age: number;
  overall: number;
  value: number; // em milhões
  goals: number;
  number: number;
}

export interface NewsItem {
  id: string;
  t: number;
  clubId: string | null;
  title: string;
  body: string;
  kind: 'resultado' | 'contratacao' | 'saida' | 'treinador' | 'geral' | 'titulo';
  /** notícia sobre o próprio jogador (aparece também no filtro do seu clube) */
  personal?: boolean;
}

export interface SeasonRecord {
  season: number;
  champion: string;
  cupChampion: string | null;
  myClubPos: number;
  myClubPts: number;
  attended: number;
  /** Divisão do seu time na temporada. */
  myDivision?: 'A' | 'B' | 'C' | 'D';
  serieBChampion?: string;
  relegated?: string[];
  promoted?: string[];
  /** Campeões estaduais por UF. */
  estaduais?: Record<string, string>;
  libertadores?: string | null;
  sulamericana?: string | null;
  /** até onde o seu time foi no torneio continental (ex.: "Libertadores • Semifinal") */
  myContinental?: string;
  intercontinental?: string | null;
  mundial?: string | null;
  /** campeão da Champions League da temporada */
  champions?: string | null;
  /** campeão da Recopa Sul-Americana da temporada */
  recopa?: string | null;
  /** campeão da Supercopa do Brasil da temporada */
  supercopa?: string | null;
  /** pontos de cada clube na Libertadores (ranking da Conmebol para o Mundial) */
  libPoints?: Record<string, number>;
}

export interface NationCupState { year: number; teams: string[]; groups: Record<string, string[]> }
export interface NationHist { cup: CupId; year: number; champion: string; vice: string; third?: string; bra: string | null }

export interface EuroState {
  /** Ano de início da temporada europeia (2026 = 2026/27). */
  season: number;
  /** Clubes de cada liga / fase de liga da UEFA. */
  clubs: Record<string, string[]>;
  /** Dias (início do dia, relógio do jogo) das fases do mata-mata da UEFA: [ida, volta] ou só a final. */
  ko: Partial<Record<EuroUefaId, Record<string, number[]>>>;
  /** Campeões por ano de término da temporada (ex.: 2027 = 2026/27). */
  winners: Record<string, Record<number, string>>;
  /** Classificação final das ligas por ano de término (clubes em ordem). */
  finals: Record<string, Record<number, string[]>>;
  /** Clubes que sobem das divisões de acesso (reserva por liga). */
  pool: Record<string, string[]>;
  /** Temporada (início) para a qual as copas nacionais já foram montadas. */
  cups?: number;
  /** Campeões das copas já anunciados (ids das finais). */
  cupNews?: string[];
}

export interface LeagueState {
  season: number;
  fixtures: Fixture[];
  squads: Record<string, SquadPlayer[]>;
  /** Elencos reais já aplicados (saves antigos migram uma vez). */
  realRosters?: boolean;
  coaches: Record<string, string>;
  presidents: Record<string, string>;
  strength: Record<string, number>;
  boardApproval: Record<string, number>;
  news: NewsItem[];
  history: SeasonRecord[];
  titles: Record<string, string[]>;
  cupClubs: string[];
  seasonClosed: boolean;
  /** Séries A e B da temporada (saves antigos ganham na migração). */
  divisions?: { a: string[]; b: string[]; c?: string[]; d?: string[] };
  /** Grupos da Libertadores e da Sul-Americana da temporada (saves antigos ganham em ensureContinental). */
  continental?: Record<ContinentalComp, { groups: Record<string, string[]> }>;
  /** Copa do Mundo de Clubes da temporada (só nos anos de Mundial). */
  mundial?: { groups: Record<string, string[]>; qualified: Record<string, string> };
  /** Copa Intercontinental: adversários já definidos nas outras confederações. */
  intercontinental?: { concacaf: string; challenger: string; uefa: string };
  /** Supercopa do Brasil da temporada: campeão do Brasileirão x campeão da Copa do Brasil do ano anterior (vice se for o mesmo). */
  supercopa?: [string, string];
  /** Recopa Sul-Americana da temporada: [campeão da Libertadores, campeão da Sul-Americana] do ano anterior. */
  recopa?: [string, string];
  /** Champions League da temporada: os 36 participantes (saves antigos ganham em ensureChampions). */
  champions?: { clubs: string[] };
  /** Brasileirão Feminino, Libertadores Feminina, Brasileiro Sub-20 e ligas da Argentina e do Uruguai (engine/mais.ts). */
  mais?: { history: import('./mais').MaisHist[]; femQual?: string[]; femA1?: string[]; femA2?: string[]; subQual?: string[] };
  /** Europa (ligas nacionais, Champions, Europa League, Conference e supercopas): ver engine/euro.ts. */
  euro?: EuroState;
  /** Copas de seleções da temporada (Copa do Mundo, Copa América, Olimpíadas): grupos sorteados. */
  nations?: Partial<Record<CupId, NationCupState>>;
  /** Eliminatórias e Nations League em curso (engine/seletivas.ts). */
  seletivas?: Partial<Record<import('../data/nations').SelId, import('./seletivas').SelState>>;
  /** Divisões A e B da próxima Nations League (códigos). */
  nlLeagues?: { a: string[]; b: string[] };
  /** Classificados para cada Copa do Mundo pelas Eliminatórias (códigos, por ano). */
  worldQual?: Record<number, Partial<Record<'CONMEBOL' | 'UEFA', string[]>>>;
  /** Edições já encerradas (campeão, vice e campanha do Brasil). */
  nationsHistory?: NationHist[];
  /** Temporada em que os torneios de verão, supercopas e Datas FIFA já foram montados. */
  friendliesYear?: number;
  /** Seleções já com força e elenco criados. */
  nationsInit?: boolean;
}

export type SeatSector = 'arquibancada' | 'cadeira' | 'cadeira-especial' | 'camarote' | 'visitante';

export interface Ticket {
  id: string;
  fixtureId: string;
  sector: SeatSector;
  qty: number;
  companions: string[]; // ids de pessoas
  price: number; // total
  boughtAt: number;
  urbanMode: UrbanMode;
  status: 'valido' | 'usado' | 'perdido' | 'revendido';
  /** por que o ingresso virou 'perdido' (aparece em Ingressos históricos) */
  lostReason?: string;
  gift?: boolean;
  /** setor do mapa do estádio (ex.: "O104") e lugares escolhidos (ex.: "O104-C5") */
  block?: string;
  blockName?: string;
  seats?: string[];
  /** comprado de cambista (engine/scalper.ts); fake = falso, só se revela na catraca */
  scalper?: { fake: boolean; ask: number; base: number; scammedAt?: number; reported?: boolean };
}

export type UrbanMode = 'uber' | 'taxi' | 'onibus-urbano' | 'metro' | 'carro' | 'a-pe';
export type TravelMode = 'aviao' | 'onibus' | 'carro' | 'caravana';

export interface Leg {
  from: string; // código aeroporto / terminal
  to: string;
  depart: number;
  arrive: number;
  flight?: string;
}

export interface TransportOption {
  id: string;
  mode: TravelMode;
  company: string;
  code: string;
  fromCity: string;
  toCity: string;
  fromTerminal: string;
  toTerminal: string;
  depart: number;
  arrive: number;
  legs: Leg[];
  price: number; // por passageiro, classe base
  category: string; // econômica/executiva, convencional/leito...
  stops: string[];
  seatsTotal: number;
  seatsTaken: number[];
  transferMin: number; // terminal -> centro
  /** casa/centro -> terminal de embarque (aeroporto fora da cidade demora mais) */
  fromTransferMin?: number;
  distanceKm: number;
  /** viagem de carro feita com um carro alugado */
  rentalId?: string;
  /** caravana oficial de uma torcida organizada (só filiados embarcam) */
  orgId?: string;
  /** paradas de estrada (ônibus: postos fixos da empresa; carro: as que você escolheu) */
  roadStops?: RoadStop[];
  /** caravana organizada por você (engine/caravan.ts) */
  caravanId?: string;
  /** cidades por onde a rota passa (embarque e caminho), em ordem; o mapa usa estas */
  viaCities?: string[];
  /** pedágios (+ Carta Verde) de uma viagem de carro — com o carro próprio, só isso é cobrado na reserva */
  tolls?: number;
}

export type RoadStopKind = 'posto' | 'restaurante' | 'cidade' | 'descanso';

/** Parada de estrada no meio de uma viagem de ônibus ou carro. */
export interface RoadStop {
  id: string;
  kind: RoadStopKind;
  name: string;
  /** km percorridos até a parada */
  km: number;
  /** minutos depois da saída (descontando o tempo parado antes, sem atraso) */
  atMin: number;
  /** tempo parado */
  minutes: number;
  /** cidade real no caminho (parada tipo "cidade") */
  cityId?: string;
  /** carro: parada sugerida automaticamente (você não escolheu) */
  auto?: boolean;
  /** caravana: ponto de embarque (ida) ou desembarque (volta) de passageiros */
  board?: boolean;
}

export interface TravelBooking {
  id: string;
  option: TransportOption;
  passengers: number;
  companions: string[];
  seats: number[];
  category: string;
  baggage: string;
  price: number;
  boughtAt: number;
  status: 'confirmada' | 'em-andamento' | 'concluida' | 'cancelada' | 'perdida' | 'remarcar';
  checkedIn: boolean;
  gate?: string;
  delayMin: number;
  incidents: string[];
  actualDepart: number;
  actualArrive: number;
  tripTag?: string; // fixtureId associado
  /** passagem emitida com milhas/pontos (quantidade debitada do programa) */
  paidMiles?: number;
  /** milhas/pontos creditados no programa da companhia (no desembarque) */
  milesEarned?: number;
  /** como chegar ao terminal de embarque / sair do terminal de desembarque */
  accessFrom?: AccessMode;
  accessTo?: AccessMode;
  /** voucher de fidelidade de ônibus usado nesta passagem */
  voucher?: boolean;
  /** paradas de estrada já cumpridas e o que aconteceu nelas */
  stopsDone?: number;
  stopLog?: string[];
  /** carro próprio: combustível gasto e pago ao longo da viagem (engine/carUse.ts) */
  fuelLive?: boolean;
  /** km da viagem já contabilizados no tanque */
  fuelKm?: number;
}

export interface Stay {
  id: string;
  cityId: string;
  name: string;
  kind: 'hotel' | 'pousada' | 'hostel' | 'apartamento' | 'casa';
  neighborhood: string;
  distanceKm: number;
  checkIn: number;
  checkOut: number;
  guests: number;
  nightly: number;
  total: number;
  rating: number;
  status: 'reservada' | 'ativa' | 'concluida' | 'cancelada';
  /** casa de temporada: hóspedes que cabem e quartos */
  capacity?: number;
  bedrooms?: number;
  /** desconto de sócio aplicado (fração) */
  socioOff?: number;
}

export interface Car {
  modelId: string;
  name: string;
  kmPerL: number;
  condition: number; // 0-100
  km: number;
  fuel: number; // litros (kWh no elétrico)
  tank: number;
  boughtAt: number;
  // ---- garagem (engine/car.ts; ensureGarage completa saves antigos) ----
  year?: number;
  plate?: string;
  color?: string;
  /** primeiro emplacamento (base da desvalorização) */
  regAt?: number;
  /** quanto você pagou */
  paid?: number;
  /** comprou 0 km? */
  zeroKm?: boolean;
  /** pneus 0-100 */
  tires?: number;
  /** km e data da última revisão / troca de óleo */
  serviceKm?: number;
  serviceAt?: number;
  oilKm?: number;
  /** garantia de fábrica (0 km) ou da loja (usado) até */
  warrantyUntil?: number;
  /** defeito escondido de carro comprado de particular (aparece com o uso) */
  defect?: { label: string; cost: number; found?: boolean };
  /** lataria 0-100 (amassados de batidas) */
  body?: number;
  /** apreendido no pátio do Detran desde */
  impoundedAt?: number;
}

export type CommitmentKind = 'consulta' | 'folga' | 'hora-extra' | 'social' | 'pessoal' | 'curso' | 'torcida' | 'familia' | 'ferias' | 'passeio' | 'bico';

export interface Commitment {
  id: string;
  kind: CommitmentKind;
  title: string;
  start: number;
  end: number;
  cityId: string;
  payload?: Record<string, string | number>;
  done: boolean;
  blocking: boolean; // ocupa o personagem
}

export interface OwnedItem {
  id: string;
  itemId: string;
  name: string;
  category: 'camisa' | 'cachecol' | 'bola' | 'autografo' | 'foto' | 'ingresso' | 'oficial' | 'historico' | 'casa' | 'eletronico' | 'lembranca';
  acquiredAt: number;
  note: string;
  displayed: boolean;
  value: number;
  /** Ingresso de lembrança: retrato do ingresso e do jogo (ver engine/ticketStub.ts). */
  stub?: import('./ticketStub').TicketStub;
  /** Camisa da Camisaria: time, temporada, tamanho, estado, raridade (ver engine/shirts.ts). */
  shirt?: import('../data/shirts').ShirtInfo;
  /** Peça das coleções: bola, cachecol, revista, pôster, moeda, medalha (ver engine/collections.ts). */
  col?: import('../data/collections').ColInfo;
}

export interface Notification {
  id: string;
  t: number;
  title: string;
  body: string;
  kind: 'info' | 'sucesso' | 'alerta' | 'perigo' | 'jogo' | 'viagem' | 'dinheiro' | 'social' | 'trabalho';
  read: boolean;
}

export interface EventOption {
  label: string;
  action: string; // chave resolvida pelo motor de eventos
  hint?: string;
}

export interface PendingEvent {
  id: string;
  t: number;
  title: string;
  body: string;
  emoji: string;
  options: EventOption[];
  data?: Record<string, string | number>;
}

export interface GameState {
  version: number;
  rng: number;
  now: number;
  createdAt: number;
  character: Character;
  needs: Needs;
  fan: FanStats;
  finance: Finance;
  job: Job | null;
  jobHistory: { title: string; company: string; from: number; to: number; reason: string }[];
  jobOffers: JobOffer[];
  business: Business | null;
  education: Education;
  housingId: string;
  car: Car | null;
  /** CNH, multas, seguro, financiamento, IPVA e preferências do carro (engine/car.ts; ensureGarage migra). */
  garage?: import('./car').GarageState;
  people: Person[];
  relationship: Relationship;
  groups: Group[];
  league: LeagueState;
  tickets: Ticket[];
  /** jogos de outros times (Champions) que você marcou para assistir pela TV */
  tvPicks?: string[];
  bookings: TravelBooking[];
  stays: Stay[];
  /** Roteiros e pacotes de viagem (engine/tripPlanner.ts; saves antigos ganham em ensureTrips). */
  tripPlans?: import('./tripPlanner').TripPlan[];
  /** alertas de preço, seguro, checklist, roteiro compartilhado e mapas offline (engine/tripExtras.ts) */
  travelExtras?: import('./tripExtras').TravelExtras;
  /** Eurotrips: roteiros por várias cidades da Europa (engine/eurotrip.ts) */
  euroTrips?: import('./eurotrip').EuroPlan[];
  /** bate e volta (ida e volta no mesmo dia) */
  dayTrips?: import('./dayTrip').DayTrip[];
  /** caravanas que você organiza e a reputação de organizador (engine/caravan.ts) */
  caravans?: import('./caravan').Caravan[];
  caravanOrg?: import('./caravan').CaravanOrg;
  /** caravana jogável: lugar no ônibus, cenas da estrada, cantoria, bolão e favores (engine/caravanRoad.ts) */
  caravanRoad?: import('./caravanRoad').RoadState;
  /** viagem de torcedor: passageiro de caravana, perrengues de hospedagem e tours de estádio (engine/fanTrip.ts) */
  fanTrip?: import('./fanTrip').FanTripState;
  /** Boteco do Seu Valdir: freguesia, fiado e mesas reservadas (engine/boteco.ts) */
  boteco?: import('./boteco').BotecoState;
  /** Várzea do bairro: time da rua, Copa da Várzea, vaquinha e clássico (engine/varzea.ts) */
  varzea?: import('./varzea').VarzeaState;
  /** Bastidores: sorteio dos grupos, VAR polêmico, tapetão e prêmios (engine/bastidores.ts) */
  bastidores?: import('./bastidores').BastidoresState;
  /** Cambista: ofertas, golpes e denúncias (engine/scalper.ts) */
  scalper?: import('./scalper').ScalperState;
  /** passes de temporada (engine/seasonPass.ts) */
  seasonPasses?: import('./seasonPass').SeasonPass[];
  /** pacotes do Mundial de Clubes (mundialTrip.ts) */
  mundialPasses?: import('./mundialTrip').MundialPass[];
  /** galera chamada para o pacote do Mundial (engine/mundialCrew.ts) */
  mundialCrew?: import('./mundialCrew').MundialCrew;
  /** Mega-Sena: apostas, sorteios, prêmios e pedidos de dinheiro (engine/lottery.ts; ensureLottery cria). */
  lottery?: import('./lottery').LotteryState;
  /** Dia de jogo completo: planos, diários e camisas da sorte (engine/matchDay.ts; ensureMatchDay migra). */
  matchDay?: import('./matchDay').MatchDayState;
  /** Antes e depois do jogo: churrasco, bar, rádio, palpite, mesa, clipes, ressaca moral, rituais, carona (engine/preAfter.ts). */
  preAfter?: import('./preAfter').PreAfterState;
  /** Jogo ao vivo mais rico: palpite do jogo, ranking e minigames de bola parada (engine/liveBoost.ts). */
  liveBoost?: import('./liveBoost').LiveBoostState;
  /** Lances de torcedor: infiltrado, escondido do chefe, antena e bola na arquibancada (engine/playMoments.ts). */
  moments?: import('./playMoments').MomentsState;
  /** Semana da final: eventos e histórico das decisões do seu time (engine/finalDay.ts; ensureFinalDay migra). */
  finalDay?: import('./finalDay').FinalDayState;
  commitments: Commitment[];
  location: { cityId: string; transit: string | null };
  inventory: OwnedItem[];
  achievements: Record<string, number>;
  notifications: Notification[];
  pendingEvents: PendingEvent[];
  counters: Record<string, number>;
  activity: Activity | null;
  matchLog: MatchLogEntry[];
  lastProcessedDay: string;
  idSeq: number;
  /** Celular do personagem: conversas, convites, rede social e apps. */
  phone: PhoneState;
  /** Passeios feitos nas viagens (pontos turísticos, comidas e bares). */
  tourism: TourismState;
  /** Carros alugados (locadoras). Saves antigos ganham a lista em ensureRentals. */
  rentals: CarRental[];
  /** Programa de sócio-torcedor do clube (null = não é sócio). */
  socio: SocioMembership | null;
  /** Memórias de Arquibancada: marcos da trajetória do torcedor. */
  memories: StandMemory[];
  /** RG e passaporte (saves antigos ganham em ensureDocs). */
  docs?: TravelDocs;
  /** Milhas, programas de fidelidade e viagens em grupo (ensureVoyage migra). */
  voyage?: VoyageState;
  /** Estádio dos sonhos: desejos e selos de estádios (engine/dream.ts; ensureDream migra). */
  dream?: DreamState;
  /** Dono de clube: fatia comprada, caixa e decisões de diretoria (engine/ownership.ts; ensureOwnership). */
  ownership?: import('./ownership').OwnershipState;
  /** Alto padrão: bens de luxo, experiências e projetos (engine/luxury.ts; ensureLuxury migra). */
  luxury?: import('./luxury').LuxuryState;
  /** Clima: roupa, capa, sequência de chuva e alertas (engine/climateLife.ts; ensureClimate migra). */
  climate?: import('./climateLife').ClimateState;
  /** Geladeira, rotina de refeições e dieta (ensureFood migra saves antigos). */
  food?: FoodState;
  /** Bicos, desapego e monetização (engine/income.ts; ensureIncome migra). */
  income?: IncomeState;
  /** Moradia: imóvel alugado/próprio, financiamento, mobília e manutenção (engine/housing.ts; ensureHome migra). */
  home?: import('./housing').HomeState;
  /** Rivalidade viva: retrospecto por clássico e posturas da semana (engine/derby.ts; ensureDerby migra). */
  derby?: import('./derby').DerbyState;
  /** Janela de transferências, boatos, pré-temporada e palpite de meta (engine/market.ts; ensureMarket migra). */
  market?: import('./market').MarketState;
  /** Humor do clube: festa de título e crise (engine/clubMood.ts; ensureClubMood migra). */
  clubMood?: import('./clubMood').ClubMoodState;
  /** Clube e torcida: eleição, vaquinhas, CT, base, camarote, apostas, bolão (engine/clubLife.ts). */
  clubLife?: import('./clubLife').ClubLifeState;
  /** Vida de torcedor: orçamento, mala, superstições, família e celebrações (engine/fanLife.ts; ensureFanLife cria). */
  fanLife?: import('./fanLife').FanLifeState;
  /** Vida e finanças: histórico por categoria, dívidas, eventos no trabalho, recompensas e resumo do ano (engine/lifeUp.ts). */
  lifeUp?: import('./lifeUp').LifeUpState;
  /** Modo de dificuldade (engine/difficulty.ts). Ausente = realista. */
  difficulty?: import('./difficulty').DifficultyId;
  /** Metas de longo prazo (engine/goals.ts). */
  goals?: import('./goals').GoalsState;
  /** Final do jogo: Lenda do Torcedor (engine/lenda.ts). */
  lenda?: import('./lenda').LendaState;
  /** Rotina automática com regras do jogador (engine/routine.ts). */
  routine?: import('./routine').RoutineState;
  /** Resumos semanal/mensal e modo silencioso (engine/digest.ts). */
  digest?: import('./digest').DigestState;
  /** Enredo: eventos variados, consequências, raros e temporadas em capítulos (engine/saga.ts). */
  saga?: import('./saga').SagaState;
  arcs?: import('./arcs').ArcsState;
  yearbooks?: import('./yearbook').YearbooksState;
  /** Filiação a uma torcida organizada real (engine/torcida.ts; ensureTorcida migra). */
  torcida?: TorcidaMembership | null;
  /** Álbum do estádio: fotos sem limite, legendas e favoritas (engine/album.ts; ensureAlbum migra). */
  album?: import('./album').AlbumPhoto[];
  /** Nostalgia: quantas vezes relembrou cada final (engine/nostalgia.ts). */
  nostalgia?: Record<string, { n: number; last: number }>;
  /** Bandeirão e cantos no estádio (engine/stand.ts; ensureStand cria). */
  stand?: import('./stand').StandState;
  /** Coreografias da torcida (engine/coreo.ts). */
  coreo?: import('./coreo').CoreoState;
  /** Metas de longo prazo depois da final (engine/legado.ts). */
  legado?: import('./legado').LegadoState;
  /** Vida no estádio: cadeira cativa, tour, segurança, autorizações (engine/arena.ts; ensureArena cria). */
  arena?: import('./arena').ArenaState;
  /** Festa da torcida: bandeirões e mosaicos (engine/festa.ts; ensureFesta cria). */
  festa?: import('./festa').FestaState;
  /** Eventos da vida: faculdade, casamento, filhos e marcos (engine/life.ts; ensureLife migra). */
  life?: import('./life').LifeState;
  /** Amizades profundas: laços, dívidas, crises e zoeira (engine/friends.ts; ensureFriends migra). */
  friends?: import('./friends').FriendsState;
  /** Podcasts e Clube de Leitura do torcedor (engine/podcasts.ts; ensurePodcasts cria). */
  podcasts?: import('./podcasts').PodState;
  /** Resenha e mídia: rádio, podcast, TV, jornal, memes, rival do escritório, família (engine/media.ts). */
  media?: import('./media').MediaState;
  /** Agenda de rodada: alarmes dos jogos, viagens e compromissos (engine/roundAgenda.ts; ensureAlarms cria). */
  alarms?: import('./roundAgenda').AlarmsState;
  /** Presentes, Pix personalizado, limites e gostos descobertos (engine/gifts.ts; ensureGifts cria). */
  gifts?: import('./gifts').GiftsState;
}

// ---------- Torcida organizada ----------

export type TorcidaAla = 'arquibancada' | 'bateria' | 'bandeirao' | 'mosaico';

export interface TorcidaMembership {
  orgId: string;
  clubId: string;
  number: string;
  since: number;
  /** pontos de presença: jogos, caravanas, ensaios, mosaicos e ações sociais */
  presence: number;
  ala: TorcidaAla;
  caravans: number;
  games: number;
  /** eventos da agenda já cumpridos (ids) */
  attended: string[];
  /** jogos em que você ajudou a montar o mosaico (ids de partida) */
  mosaics: string[];
  /** maior patente já alcançada (para avisar ao subir) */
  rank: number;
}

// ---------- Alimentação ----------

export interface PantryLot {
  id: string;
  productId: string;
  portions: number;
  expires: number;
  /** compra pelo app: só chega a esta hora */
  arrives?: number;
}

export type WorkLunch = 'marmita' | 'pf' | 'quilo' | 'executivo';
export type HomeMeal = 'cozinhar' | 'fora' | 'delivery';
export type TravelFood = 'economico' | 'medio' | 'turistao';

export interface MealLogEntry { t: number; slot: string; desc: string; cost: number; emoji: string }

export interface FoodState {
  pantry: PantryLot[];
  /** almoço em dia de trabalho */
  workLunch: WorkLunch;
  /** refeições em casa nos horários livres */
  homeMeal: HomeMeal;
  /** sem ingredientes em casa: comer fora (true) ou pular a refeição */
  fallbackOut: boolean;
  travelStyle: TravelFood;
  /** repõe a despensa pelo app quando acaba */
  autoShop: boolean;
  /** qualidade média da alimentação (0-100) */
  diet: number;
  lastMeal: number;
  log: MealLogEntry[];
}

// ---------- Viagens: fidelidade, passaporte, grupo ----------

export type AccessMode = 'app' | 'taxi' | 'onibus' | 'metro' | 'trem' | 'carona';

export interface LoyaltyAccount {
  programId: string;
  number: string;
  /** saldo de milhas/pontos */
  miles: number;
  /** trechos voados no ano (qualificam para a categoria) */
  segments: number;
  year: number;
  /** categoria garantida pelo ano anterior (índice em tiers) */
  keptTier: number;
  joinedAt: number;
  totalEarned: number;
}

export interface LoyaltyEntry { id: string; t: number; programId: string; delta: number; desc: string }

export interface BagClaim {
  id: string;
  bookingId: string;
  company: string;
  cityId: string;
  kind: 'extraviada' | 'danificada';
  t: number;
  /** quando a mala chega (extravio) ou a indenização sai (dano) */
  readyAt: number;
  status: 'aberta' | 'entregue' | 'indenizada' | 'perdida';
  /** gasto com itens de emergência (a companhia reembolsa) */
  spent: number;
  compensation: number;
}

/** Estádio dos sonhos: lista de desejos (em ordem de prioridade) e selos já carimbados. */
export interface DreamState {
  wishes: string[];
  stamps: Record<string, { t: number; how: 'jogo' | 'passeio' }>;
  /** coleções temáticas já completas */
  sets: string[];
  /** a primeira sincronização carimba o histórico sem recompensa */
  seeded?: boolean;
}

export interface CityVisit { first: number; last: number; visits: number; nights: number }

export interface StadiumVisit {
  stadium: string;
  clubId: string;
  cityId: string;
  visits: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  first: number;
  last: number;
  /** nota do jogador (1-5) */
  rating?: number;
  best?: string;
}

/** Racha: parte de uma despesa que um amigo vai te pagar via Pix. */
export interface SplitDebt {
  id: string;
  personId: string;
  amount: number;
  desc: string;
  t: number;
  dueAt: number;
  status: 'pendente' | 'pago' | 'calote';
  tries: number;
  /** quando o amigo tenta pagar antes do prazo (racha de 48h) */
  payAt?: number;
}

export interface TripMember { personId: string; status: 'convidado' | 'topou' | 'recusou'; answerAt: number; reason?: string }

export interface TripPlan {
  id: string;
  title: string;
  cityId: string;
  fixtureId?: string;
  start: number;
  end: number;
  createdAt: number;
  members: TripMember[];
  /** cada um paga a sua parte (gera rachas automáticos nas reservas) */
  split: boolean;
  status: 'aberto' | 'concluido' | 'cancelado';
  stayId?: string;
  /** ids de reservas já divididas no Pix */
  splitDone?: string[];
}

export interface VoyageState {
  accounts: LoyaltyAccount[];
  log: LoyaltyEntry[];
  /** programa que recebe os pontos do cartão de crédito */
  cardProgram: string | null;
  /** fidelidade das viações: viagens concluídas e vouchers por empresa */
  bus: Record<string, { trips: number; vouchers: number }>;
  cities: Record<string, CityVisit>;
  stadiums: Record<string, StadiumVisit>;
  bags: BagClaim[];
  splits: SplitDebt[];
  plans: TripPlan[];
  /** reservas em grupo aguardando o Pix de cada um (engine/groupPay.ts; ensureHolds cria) */
  holds?: import('./groupPay').GroupHold[];
}

export interface TravelDocs {
  /** emissão do RG/CIN atual (vale para a América do Sul por 10 anos) */
  rgIssued: number;
  rgReadyAt?: number;
  passport: { number: string; issued: number; expires: number } | null;
  passportReadyAt?: number;
  /** visto americano B1/B2 (Mundial de Clubes nos EUA) */
  usVisa?: { issued: number; expires: number } | null;
  usVisaReadyAt?: number;
}

// ---------- Sócio-torcedor ----------

export type SocioPlanId = 'raiz' | 'paixao' | 'elite';

export interface SocioMembership {
  clubId: string;
  plan: SocioPlanId;
  number: string;
  since: number;
  points: number;
  checkins: number;
  /** recompensas já resgatadas (ids) com a data */
  redeemed: { id: string; t: number }[];
}

// ---------- Memórias de Arquibancada ----------

export type MemoryCategory = 'estadio' | 'viagem' | 'titulo' | 'colecao' | 'clube' | 'temporada' | 'conquista' | 'redes' | 'vida';

export interface StandMemory {
  id: string;
  /** chave única (ex.: 'primeiro-jogo', 'estadio:Maracanã') para não repetir */
  key: string;
  t: number;
  category: MemoryCategory;
  title: string;
  desc: string;
  place: string;
  art: string;
  hue: number;
  details: { label: string; value: string }[];
  /** foto correspondente na galeria do celular */
  momentId?: string;
}

// ---------- Aluguel de carro ----------

export type RentalPlaceKind = 'aeroporto' | 'rodoviaria' | 'loja';

export interface RentalPlace {
  cityId: string;
  kind: RentalPlaceKind;
  /** código do aeroporto, quando for aeroporto */
  code?: string;
  name: string;
  /** minutos entre o balcão e o centro da cidade */
  transferMin: number;
}

export interface CarRental {
  id: string;
  companyId: string;
  company: string;
  groupId: string;
  group: string;
  /** modelo genérico "ou similar" */
  carName: string;
  kmPerL: number;
  seats: number;
  pickup: RentalPlace;
  dropoff: RentalPlace;
  pickupAt: number;
  returnAt: number;
  days: number;
  daily: number;
  protection: 'basica' | 'completa';
  extraDriver: boolean;
  /** diárias + proteção + extras + taxas (pago na reserva) */
  total: number;
  oneWayFee: number;
  airportFee: number;
  /** caução bloqueada no cartão (ou paga no saldo e devolvida) */
  deposit: number;
  depositFrom: 'cartao' | 'saldo';
  boughtAt: number;
  status: 'reservada' | 'ativa' | 'devolvida' | 'cancelada' | 'nao-retirada';
  pickedAt?: number;
  returnedAt?: number;
  kmDriven: number;
  extraCharges: { desc: string; amount: number }[];
}

// ---------- Turismo ----------

export interface TourVisit {
  spotId: string;
  t: number;
  /** quantas pessoas foram com você */
  with: number;
  /** quem foi junto (ids de pessoas) */
  ids?: string[];
}

export interface TourTogether {
  /** passeios feitos juntos */
  n: number;
  last: number;
  /** ids de lugares diferentes visitados juntos */
  spots: string[];
}

export interface TourismState {
  visits: TourVisit[];
  /** lugares favoritos (ids de Spot) */
  favorites?: string[];
  /** cidades favoritas */
  favCities?: string[];
  /** passeios com cada pessoa (id da pessoa) */
  together?: Record<string, TourTogether>;
}

// ---------- Celular ----------

export interface ChatReply {
  label: string;
  action: string; // resolvido por chooseReply (engine/phone.ts); "nav:..." é tratado pela interface
}

export interface ChatMsg {
  id: string;
  t: number;
  from: string; // 'me' | 'sys' | id de pessoa
  text: string;
  inviteId?: string;
  replies?: ChatReply[];
  answered?: boolean;
  /** Mensagens digitadas por você: enviada (✓), entregue (✓✓) ou lida (✓✓ azul). */
  status?: 'enviada' | 'entregue' | 'lida';
  /** Resposta aguardando o texto da IA (a interface mostra "digitando…"). */
  ai?: boolean;
  /** Áudio, figurinha ou foto simulados (o `text` guarda a transcrição/legenda). */
  media?: ChatMedia;
  /** Reação em emoji de alguém a esta mensagem. */
  reaction?: { by: string; emoji: string };
}

export type ChatMedia =
  | { kind: 'audio'; secs: number }
  | { kind: 'sticker'; emoji: string }
  | { kind: 'foto'; emoji: string }
  /** Comprovante de Pix que você mandou (o `text` guarda o recado). */
  | { kind: 'pix'; amount: number; bank: string; label: string }
  /** Presente que você mandou (o `text` guarda o recado do cartão). */
  | { kind: 'presente'; emoji: string; name: string };

/** Resposta que alguém ainda vai mandar no chat livre (engine/conversa.ts). */
export interface ChatPending {
  id: string;
  chatId: string;
  /** id da pessoa ou 'chefe' */
  who: string;
  /** ids das suas mensagens que essa resposta vai responder */
  msgIds: string[];
  /** relógio real (ms) em que você mandou a última mensagem */
  sentAt: number;
  delivered?: boolean;
  read?: boolean;
  /** relógio real (ms): quando lê, quando começa a digitar e quando a resposta chega */
  readAt: number;
  typingAt: number;
  due: number;
  /** pessoa ocupada/dormindo: a resposta chega no relógio do jogo */
  dueGame?: number;
  /** leu e decidiu não responder (brava com você) */
  ignore?: boolean;
  /** mensagem já pronta que só precisa chegar (sequência, áudio, correção de erro de digitação) */
  text?: string;
  media?: ChatMedia;
  /** vai responder atrasado: "foi mal, só vi agora" */
  late?: boolean;
}

/** O que cada pessoa "lembra" das conversas com você. */
export interface TalkState {
  /** humor com você agora (-50 a 50), volta ao normal com o tempo */
  mood: number;
  /** brigou com você: até quando fica de cara feia (relógio do jogo) */
  angryUntil?: number;
  /** convite em aberto que você fez sem dizer o dia/programa */
  askedPlan?: { kind?: HangoutKind; when?: number; t: number };
  /** perguntou "tá falando sério?" depois de você falar em terminar */
  askedBreakup?: number;
  /** última vez que respondeu (relógio do jogo) */
  lastSeen?: number;
  /** mensagens trocadas no total */
  count: number;
  /** assuntos que você contou e a pessoa lembra (puxa de novo depois) */
  topics?: { k: string; t: number; txt: string; done?: boolean }[];
  /** última mensagem espontânea dela (relógio do jogo) */
  lastSpont?: number;
  /** id da mensagem dela que ficou sem resposta e já foi cobrada */
  nudged?: string;
  nudged2?: boolean;
  /** última cobrança de resposta dela (relógio do jogo) */
  lastNudge?: number;
  /** textos espontâneos já enviados por ela (evita repetir o mesmo assunto) */
  sent?: { k: string; t: number }[];
}

/** Chefe do emprego atual (conversa "chefe" no Resenha). */
export interface Boss {
  name: string;
  gender: 'm' | 'f';
  emoji: string;
  clubId: string;
  company: string;
  /** paciência com você (-50 a 50) */
  mood: number;
}

export interface Chat {
  id: string; // 'p-<pessoa>' | 'g-<grupo>' | 'familia' | 'resenha'
  kind: 'pessoa' | 'grupo';
  personId?: string;
  groupId?: string;
  title: string;
  emoji: string;
  messages: ChatMsg[];
  unread: number;
  updatedAt: number;
}

export type HangoutKind =
  | 'bar' | 'pelada' | 'churrasco' | 'jogo-casa' | 'cinema' | 'jantar' | 'jogos' | 'show' | 'karaoke'
  | 'happy-hour' | 'almoco-familia' | 'aniversario' | 'viagem-jogo' | 'parque' | 'sitio' | 'videogame' | 'boliche';

export interface Invite {
  id: string;
  kind: HangoutKind;
  title: string;
  start: number;
  minutes: number;
  hostId: string | null; // null = o jogador convidou
  personIds: string[];
  status: 'pendente' | 'aceito' | 'recusado' | 'expirado' | 'feito' | 'furou';
  chatId: string;
  fixtureId?: string;
  commitmentId?: string;
}

export type MomentKind = 'estadio' | 'viagem' | 'resenha' | 'selfie' | 'colecao' | 'social' | 'zoeira' | 'turismo';

export interface Moment {
  id: string;
  t: number;
  kind: MomentKind;
  title: string;
  place: string;
  art: string; // emoji que ilustra a "foto"
  hue: number; // cor de fundo da foto
  quality: number; // 0.5 (comum) a 2 (histórico)
  posted: boolean;
}

export interface Post {
  id: string;
  t: number;
  kind: MomentKind;
  caption: string;
  place: string;
  art: string;
  hue: number;
  likes: number; // engajamento final (cresce na tela nas primeiras horas)
  followersGained: number;
  comments: { who: string; text: string; personId?: string }[];
}

/** quanto as pessoas puxam assunto sozinhas */
export type ChatFreq = 'off' | 'baixa' | 'normal' | 'alta';

export interface PhoneState {
  /** respostas a caminho no chat livre (saves antigos: ausente) */
  pending?: ChatPending[];
  /** memória das conversas por pessoa (id ou 'chefe') */
  talk?: Record<string, TalkState>;
  /** chefe do emprego atual */
  boss?: Boss;
  /** mensagens espontâneas do dia (limite para não virar spam) */
  spont?: { day: number; n: number; last?: number };
  /** frequência de mensagens espontâneas (padrão: baixa) */
  freq?: ChatFreq;
  chats: Chat[];
  invites: Invite[];
  posts: Post[];
  gallery: Moment[];
  followers: number;
  /** migração de seguidores irreais já aplicada */
  fixedFollowers?: boolean;
  liked: string[];
  notes: { id: string; t: number; text: string }[];
  /** legado (compra de seguidores removida): ensurePhone limpa */
  boost?: { fake?: Record<string, number> };
}

export interface Activity {
  kind: string;
  label: string;
  start: number;
  until: number;
  /** ação que consome tempo iniciada pelo jogador (o relógio acelera até o fim) */
  timed?: boolean;
  /** referência opcional (ex.: id do ponto turístico do passeio) */
  ref?: string;
  /** quem está com você na atividade (ex.: amigos no passeio) */
  with?: string[];
}

export interface MatchLogEntry {
  fixtureId: string;
  how: 'estadio' | 'tv' | 'bar' | 'radio' | 'perdeu';
  t: number;
  result?: 'V' | 'E' | 'D';
  late?: boolean;
  note?: string;
}
