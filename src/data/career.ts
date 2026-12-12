// Modo Carreira: dados fixos (posições, atributos, treinos, escolinhas, patamares de clubes e salários).
// Tudo é SIMULADO pelo jogo. Clubes e cidades são reais, mas peneiras, contratos e salários são inventados.

export type Pos = 'GOL' | 'ZAG' | 'LAT' | 'VOL' | 'MEI' | 'ATA';
export type AttrId = 'ritmo' | 'chute' | 'passe' | 'drible' | 'defesa' | 'fisico' | 'mental' | 'goleiro';

export const ATTRS: { id: AttrId; name: string; emoji: string }[] = [
  { id: 'ritmo', name: 'Velocidade', emoji: '⚡' },
  { id: 'chute', name: 'Finalização', emoji: '🎯' },
  { id: 'passe', name: 'Passe', emoji: '🎼' },
  { id: 'drible', name: 'Drible', emoji: '🌀' },
  { id: 'defesa', name: 'Marcação', emoji: '🛡️' },
  { id: 'fisico', name: 'Físico', emoji: '💪' },
  { id: 'mental', name: 'Visão e mente', emoji: '🧠' },
  { id: 'goleiro', name: 'Goleiro', emoji: '🧤' },
];
export const attrName = (id: AttrId) => ATTRS.find((a) => a.id === id)!.name;

export interface PosDef {
  id: Pos;
  name: string;
  emoji: string;
  desc: string;
  /** peso de cada atributo na nota geral (soma 1) */
  w: Record<AttrId, number>;
  /** vagas de titular no time */
  slots: number;
  /** chance de cada gol do time ser seu / de cada gol ter assistência sua (jogo inteiro) */
  goalShare: number;
  assistShare: number;
  /** tendência a cartões */
  cards: number;
}

const w = (o: Partial<Record<AttrId, number>>): Record<AttrId, number> => ({ ritmo: 0, chute: 0, passe: 0, drible: 0, defesa: 0, fisico: 0, mental: 0, goleiro: 0, ...o });

export const POSITIONS: PosDef[] = [
  { id: 'GOL', name: 'Goleiro', emoji: '🧤', desc: 'Última linha: reflexo, posicionamento e liderança. Carreira longa.', w: w({ goleiro: 0.55, mental: 0.15, fisico: 0.1, passe: 0.1, defesa: 0.05, ritmo: 0.05 }), slots: 1, goalShare: 0, assistShare: 0, cards: 0.3 },
  { id: 'ZAG', name: 'Zagueiro', emoji: '🧱', desc: 'Marcação, jogo aéreo e força. Amadurece mais tarde.', w: w({ defesa: 0.35, fisico: 0.25, mental: 0.15, passe: 0.1, ritmo: 0.1, chute: 0.03, drible: 0.02 }), slots: 2, goalShare: 0.05, assistShare: 0.02, cards: 1.2 },
  { id: 'LAT', name: 'Lateral', emoji: '🏃', desc: 'Velocidade e fôlego pelos lados, apoio e cruzamentos.', w: w({ ritmo: 0.22, defesa: 0.2, passe: 0.15, fisico: 0.15, drible: 0.12, mental: 0.1, chute: 0.06 }), slots: 2, goalShare: 0.04, assistShare: 0.14, cards: 1 },
  { id: 'VOL', name: 'Volante', emoji: '⚙️', desc: 'Motor do meio: proteção, desarme e passe.', w: w({ defesa: 0.25, passe: 0.22, mental: 0.18, fisico: 0.2, ritmo: 0.08, drible: 0.04, chute: 0.03 }), slots: 2, goalShare: 0.05, assistShare: 0.08, cards: 1.5 },
  { id: 'MEI', name: 'Meia', emoji: '🎩', desc: 'Criação, passe e visão de jogo.', w: w({ passe: 0.27, drible: 0.2, mental: 0.18, chute: 0.15, ritmo: 0.1, fisico: 0.06, defesa: 0.04 }), slots: 2, goalShare: 0.15, assistShare: 0.3, cards: 0.7 },
  { id: 'ATA', name: 'Atacante', emoji: '🎯', desc: 'Faro de gol, drible e velocidade.', w: w({ chute: 0.3, ritmo: 0.2, drible: 0.18, fisico: 0.1, mental: 0.1, passe: 0.08, defesa: 0.04 }), slots: 2, goalShare: 0.3, assistShare: 0.12, cards: 0.6 },
];
export const posDef = (p: Pos) => POSITIONS.find((x) => x.id === p)!;

export interface Drill {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  minutes: number;
  /** quais atributos o treino desenvolve (soma 1) */
  w: Partial<Record<AttrId, number>>;
  /** gasto de energia */
  energy: number;
  /** risco de lesão (0 = nenhum) */
  risk: number;
  /** só goleiro */
  gk?: boolean;
}

export const DRILLS: Drill[] = [
  { id: 'tecnica', name: 'Fundamentos e técnica', emoji: '⚽', desc: 'Domínio, passe curto e condução.', minutes: 90, w: { passe: 0.4, drible: 0.4, chute: 0.2 }, energy: 14, risk: 0.012 },
  { id: 'finalizacao', name: 'Finalização', emoji: '🎯', desc: 'Chutes de todos os ângulos e cobrança de falta.', minutes: 90, w: { chute: 0.7, mental: 0.15, ritmo: 0.15 }, energy: 14, risk: 0.012 },
  { id: 'velocidade', name: 'Velocidade e explosão', emoji: '⚡', desc: 'Tiros, arrancadas e mudança de direção.', minutes: 75, w: { ritmo: 0.55, fisico: 0.45 }, energy: 20, risk: 0.03 },
  { id: 'fisico', name: 'Preparação física', emoji: '🏋️', desc: 'Academia, fôlego e força.', minutes: 75, w: { fisico: 0.7, ritmo: 0.3 }, energy: 20, risk: 0.02 },
  { id: 'defesa', name: 'Marcação e desarme', emoji: '🛡️', desc: 'Posicionamento, bote e jogo aéreo.', minutes: 90, w: { defesa: 0.65, mental: 0.2, fisico: 0.15 }, energy: 15, risk: 0.015 },
  { id: 'goleiro', name: 'Treino de goleiro', emoji: '🧤', desc: 'Reflexo, queda e saída de bola.', minutes: 90, w: { goleiro: 0.8, mental: 0.1, fisico: 0.1 }, energy: 14, risk: 0.01, gk: true },
  { id: 'tatico', name: 'Tática e posicionamento', emoji: '📋', desc: 'Movimentação, bola parada e leitura de jogo.', minutes: 90, w: { mental: 0.55, passe: 0.25, defesa: 0.1, drible: 0.1 }, energy: 9, risk: 0.004 },
  { id: 'bola-parada', name: 'Bola parada', emoji: '🚩', desc: 'Faltas, escanteios e pênaltis.', minutes: 60, w: { chute: 0.5, passe: 0.5 }, energy: 8, risk: 0.003 },
  { id: 'coletivo', name: 'Coletivo (jogo-treino)', emoji: '🔁', desc: 'Treino com bola em jogo reduzido.', minutes: 100, w: { ritmo: 0.15, passe: 0.2, mental: 0.2, chute: 0.15, defesa: 0.15, fisico: 0.15 }, energy: 18, risk: 0.025 },
  { id: 'video', name: 'Vídeo e estudo de jogo', emoji: '📺', desc: 'Assistir lances e jogos para entender o jogo.', minutes: 45, w: { mental: 0.9, passe: 0.1 }, energy: 3, risk: 0 },
];
export const drillById = (id: string) => DRILLS.find((d) => d.id === id);

export type VenueId = 'rua' | 'escolinha' | 'academia-futebol' | 'ct-premium' | 'personal';
export interface Venue {
  id: VenueId;
  name: string;
  emoji: string;
  desc: string;
  /** qualidade do treino (multiplica o ganho) */
  quality: number;
  /** mensalidade (0 = sem) */
  monthly: number;
  /** custo por sessão */
  session: number;
  /** só em cidades grandes */
  metro?: boolean;
  /** fisioterapia inclusa (acelera a volta de lesão) */
  physio?: boolean;
  /** visibilidade para olheiros */
  scouts: number;
}

export const VENUES: Venue[] = [
  { id: 'rua', name: 'Treino por conta própria', emoji: '🥅', desc: 'Campinho, quadra, muro e muita vontade. Grátis, mas rende menos.', quality: 0.55, monthly: 0, session: 0, scouts: 0 },
  { id: 'escolinha', name: 'Escolinha de futebol', emoji: '🏫', desc: 'Treinador, turma e jogos amistosos com outras escolinhas.', quality: 0.8, monthly: 180, session: 0, scouts: 1 },
  { id: 'academia-futebol', name: 'Academia de futebol', emoji: '🏟️', desc: 'Campo society, preparador físico e análise de desempenho.', quality: 0.98, monthly: 650, session: 0, scouts: 2 },
  { id: 'ct-premium', name: 'Centro de treinamento premium', emoji: '🏆', desc: 'Estrutura de clube profissional, fisioterapia e vitrine para olheiros.', quality: 1.12, monthly: 1600, session: 0, metro: true, physio: true, scouts: 4 },
  { id: 'personal', name: 'Treinador particular (avulso)', emoji: '🧑‍🏫', desc: 'Sessão individual focada no que você precisa.', quality: 1.3, monthly: 0, session: 140, scouts: 0 },
];
export const venueById = (id: VenueId) => VENUES.find((v) => v.id === id)!;

// ---------- Clubes e patamares ----------

/** 1 = Série A, 2 = Série B, 3 = Série C e clubes de estadual. */
export type Tier = 1 | 2 | 3;
export const TIER_NAME: Record<Tier, string> = { 1: 'Série A', 2: 'Série B', 3: 'Série C / estaduais' };

/** Salário mensal de profissional (SIMULADO) para o patamar e a nota geral. */
export function proSalary(tier: Tier, ovr: number): number {
  const v = tier === 1 ? 9000 + Math.pow(Math.max(0, ovr - 55), 2) * 320
    : tier === 2 ? 4000 + Math.pow(Math.max(0, ovr - 48), 2) * 90
      : 1500 + Math.max(0, ovr - 40) * 180;
  return Math.round(v / 100) * 100;
}

/** Ajuda de custo mensal da base. */
export function youthStipend(tier: Tier, ovr: number): number {
  const base = tier === 1 ? 1800 : tier === 2 ? 1100 : 600;
  return Math.round((base + Math.max(0, ovr - 45) * 25) / 50) * 50;
}

export const MIN_WAGE_CAREER = 1518;

export type Role = 'titular' | 'rotacao' | 'reserva' | 'fora';
export const ROLE_NAME: Record<Role, string> = { titular: 'Titular', rotacao: 'Rodízio', reserva: 'Reserva', fora: 'Fora do elenco principal' };

/** Seleção brasileira (SIMULADA): categorias e requisitos. */
export const NATIONAL = [
  { id: 'sub20', name: 'Seleção sub-20', minOvr: 64, maxAge: 20, fame: 22 },
  { id: 'principal', name: 'Seleção principal', minOvr: 76, maxAge: 40, fame: 55 },
];

export const PRE_SEASON_MONTH = 1;

// ---------- Empresário ----------

export interface AgentDef { id: string; name: string; desc: string; fee: number; offers: number; salary: number }
export const AGENTS: AgentDef[] = [
  { id: 'indicado', name: 'Empresário do bairro', desc: 'Conhece gente de clube pequeno. Cobra pouco.', fee: 0.05, offers: 1.2, salary: 1.03 },
  { id: 'regional', name: 'Agência regional', desc: 'Boa rede em clubes da Série B e C. Negocia melhor.', fee: 0.08, offers: 1.6, salary: 1.07 },
  { id: 'elite', name: 'Super agente', desc: 'Leva você aos grandes e à Europa. Comissão pesada.', fee: 0.12, offers: 2.4, salary: 1.14 },
];
export const agentById = (id: string) => AGENTS.find((a) => a.id === id);

// ---------- Textos ----------

export const SCOUT_STARS = (pot: number) => (pot >= 88 ? 5 : pot >= 78 ? 4 : pot >= 68 ? 3 : pot >= 58 ? 2 : 1);

export const BASE_CATEGORY = (age: number) => (age <= 13 ? 'Sub-13' : age <= 15 ? 'Sub-15' : age <= 17 ? 'Sub-17' : age <= 20 ? 'Sub-20' : 'Profissional');

export const PEER_NAMES = ['Kauã', 'Davi', 'Enzo', 'Gui', 'Lucca', 'Rhuan', 'Murilo', 'Cauê', 'Thiago', 'Yuri', 'Nathan', 'Breno', 'Caíque', 'Wesley', 'Jonas'];
