// Dados dos eventos da vida: faculdade e cursos, casamento, filhos e marcos.
// Instituições genéricas (pública/particular); preços e horários simulados,
// inspirados na realidade brasileira de 2026.
import type { EducationLevel } from '../engine/types';

export type Modality = 'ead' | 'noturno' | 'integral' | 'sabado';
export type DegreeKind = 'tecnico' | 'tecnologo' | 'bacharelado' | 'licenciatura' | 'pos' | 'mba';
export type Entrance = 'livre' | 'vestibular';

export interface DegreeDef {
  id: string;
  name: string;
  kind: DegreeKind;
  inst: string;
  publica: boolean;
  modality: Modality;
  semesters: number;
  /** mensalidade cheia (0 = gratuita) */
  monthly: number;
  entrance: Entrance;
  /** nota mínima no vestibular (0–1000) */
  cutoff: number;
  requires: EducationLevel;
  grants: EducationLevel;
  /** setores de emprego que valorizam o diploma */
  sectors: string[];
  /** profissões ligadas (viram vaga ao se formar) */
  jobIds: string[];
  /** dias de aula (0 = dom) e horário (horas decimais) */
  days: number[];
  start: number;
  end: number;
  /** horas de estudo por semestre para ir bem nas provas */
  studyPerSem: number;
  emoji: string;
}

const WD = [1, 2, 3, 4, 5];

export const DEGREES: DegreeDef[] = [
  { id: 'etec-informatica', name: 'Técnico em Informática', kind: 'tecnico', inst: 'Escola técnica estadual', publica: true, modality: 'noturno', semesters: 3, monthly: 0, entrance: 'vestibular', cutoff: 430, requires: 'medio', grants: 'tecnico', sectors: ['Tecnologia'], jobIds: ['tecnico-ti'], days: WD, start: 19, end: 22.5, studyPerSem: 30, emoji: '🖥️' },
  { id: 'tec-enfermagem', name: 'Técnico em Enfermagem', kind: 'tecnico', inst: 'Escola técnica particular', publica: false, modality: 'noturno', semesters: 4, monthly: 420, entrance: 'livre', cutoff: 0, requires: 'medio', grants: 'tecnico', sectors: ['Saúde'], jobIds: [], days: WD, start: 19, end: 22.5, studyPerSem: 35, emoji: '🩺' },
  { id: 'tec-eletrotecnica', name: 'Técnico em Eletrotécnica', kind: 'tecnico', inst: 'Escola técnica particular', publica: false, modality: 'noturno', semesters: 4, monthly: 390, entrance: 'livre', cutoff: 0, requires: 'medio', grants: 'tecnico', sectors: ['Construção'], jobIds: ['eletricista'], days: WD, start: 19, end: 22.5, studyPerSem: 35, emoji: '⚡' },
  { id: 'fatec-ads', name: 'Análise e Desenvolvimento de Sistemas', kind: 'tecnologo', inst: 'Faculdade de tecnologia estadual', publica: true, modality: 'noturno', semesters: 6, monthly: 0, entrance: 'vestibular', cutoff: 560, requires: 'medio', grants: 'superior', sectors: ['Tecnologia'], jobIds: ['dev', 'tecnico-ti'], days: WD, start: 19, end: 22.5, studyPerSem: 45, emoji: '💻' },
  { id: 'fatec-gestao', name: 'Gestão Empresarial', kind: 'tecnologo', inst: 'Faculdade de tecnologia estadual', publica: true, modality: 'noturno', semesters: 6, monthly: 0, entrance: 'vestibular', cutoff: 520, requires: 'medio', grants: 'superior', sectors: ['Escritório', 'Varejo', 'Serviços'], jobIds: ['analista'], days: WD, start: 19, end: 22.5, studyPerSem: 40, emoji: '📊' },
  { id: 'adm-ead', name: 'Administração (EAD)', kind: 'bacharelado', inst: 'Universidade particular — polo EAD', publica: false, modality: 'ead', semesters: 8, monthly: 289, entrance: 'livre', cutoff: 0, requires: 'medio', grants: 'superior', sectors: ['Escritório', 'Varejo', 'Serviços'], jobIds: ['analista'], days: [], start: 0, end: 0, studyPerSem: 60, emoji: '🗂️' },
  { id: 'gestao-esportiva', name: 'Gestão Esportiva (EAD)', kind: 'tecnologo', inst: 'Universidade particular — polo EAD', publica: false, modality: 'ead', semesters: 4, monthly: 259, entrance: 'livre', cutoff: 0, requires: 'medio', grants: 'superior', sectors: ['Comunicação', 'Educação', 'Varejo'], jobIds: ['jornalista'], days: [], start: 0, end: 0, studyPerSem: 50, emoji: '🏟️' },
  { id: 'ed-fisica', name: 'Educação Física', kind: 'bacharelado', inst: 'Centro universitário particular', publica: false, modality: 'noturno', semesters: 8, monthly: 890, entrance: 'livre', cutoff: 0, requires: 'medio', grants: 'superior', sectors: ['Educação'], jobIds: ['professor'], days: WD, start: 19, end: 22.5, studyPerSem: 45, emoji: '🏃' },
  { id: 'jornalismo', name: 'Jornalismo', kind: 'bacharelado', inst: 'Centro universitário particular', publica: false, modality: 'noturno', semesters: 8, monthly: 1150, entrance: 'livre', cutoff: 0, requires: 'medio', grants: 'superior', sectors: ['Comunicação'], jobIds: ['jornalista'], days: WD, start: 19, end: 22.5, studyPerSem: 50, emoji: '🎙️' },
  { id: 'enfermagem', name: 'Enfermagem', kind: 'bacharelado', inst: 'Centro universitário particular', publica: false, modality: 'noturno', semesters: 10, monthly: 1290, entrance: 'livre', cutoff: 0, requires: 'medio', grants: 'superior', sectors: ['Saúde'], jobIds: ['enfermeiro'], days: WD, start: 19, end: 22.5, studyPerSem: 60, emoji: '💉' },
  { id: 'direito', name: 'Direito', kind: 'bacharelado', inst: 'Universidade particular', publica: false, modality: 'noturno', semesters: 10, monthly: 1390, entrance: 'livre', cutoff: 0, requires: 'medio', grants: 'superior', sectors: ['Escritório'], jobIds: ['analista'], days: WD, start: 19, end: 22.5, studyPerSem: 70, emoji: '⚖️' },
  { id: 'eng-computacao', name: 'Engenharia de Computação', kind: 'bacharelado', inst: 'Universidade pública estadual', publica: true, modality: 'integral', semesters: 10, monthly: 0, entrance: 'vestibular', cutoff: 720, requires: 'medio', grants: 'superior', sectors: ['Tecnologia'], jobIds: ['dev'], days: WD, start: 8, end: 18, studyPerSem: 80, emoji: '🧮' },
  { id: 'pos-projetos', name: 'Pós em Gestão de Projetos (EAD)', kind: 'pos', inst: 'Universidade particular — polo EAD', publica: false, modality: 'ead', semesters: 3, monthly: 450, entrance: 'livre', cutoff: 0, requires: 'superior', grants: 'pos', sectors: ['Escritório', 'Tecnologia'], jobIds: ['coordenador'], days: [], start: 0, end: 0, studyPerSem: 50, emoji: '📈' },
  { id: 'mba-futebol', name: 'MBA em Gestão do Futebol', kind: 'mba', inst: 'Escola de negócios particular', publica: false, modality: 'sabado', semesters: 3, monthly: 690, entrance: 'livre', cutoff: 0, requires: 'superior', grants: 'pos', sectors: ['Comunicação', 'Escritório'], jobIds: ['coordenador'], days: [6], start: 8, end: 17, studyPerSem: 40, emoji: '⚽' },
];

export const degreeById = (id: string) => DEGREES.find((d) => d.id === id);

export const MODALITY_LABEL: Record<Modality, string> = { ead: 'EAD (online)', noturno: 'Presencial noturno', integral: 'Presencial integral', sabado: 'Presencial aos sábados' };
export const KIND_LABEL: Record<DegreeKind, string> = { tecnico: 'Técnico', tecnologo: 'Tecnólogo', bacharelado: 'Bacharelado', licenciatura: 'Licenciatura', pos: 'Pós-graduação', mba: 'MBA' };

/** Salário mínimo de referência (2026) para as regras de bolsa. */
export const MIN_WAGE = 1621;

// ---------- Casamento ----------

export type WeddingStyle = 'cartorio' | 'mini' | 'classico' | 'festao';
export type Buffet = 'simples' | 'completo' | 'premium';

export const WEDDING_STYLES: { id: WeddingStyle; name: string; emoji: string; base: number; perGuest: number; maxGuests: number; desc: string }[] = [
  { id: 'cartorio', name: 'Só no cartório', emoji: '📝', base: 650, perGuest: 0, maxGuests: 8, desc: 'Cerimônia civil com testemunhas e um almoço simples.' },
  { id: 'mini', name: 'Mini wedding', emoji: '🌿', base: 6500, perGuest: 120, maxGuests: 40, desc: 'Cerimônia íntima em chácara, só os mais próximos.' },
  { id: 'classico', name: 'Casamento clássico', emoji: '💒', base: 16000, perGuest: 180, maxGuests: 150, desc: 'Igreja ou espaço de eventos, festa com DJ e buffet.' },
  { id: 'festao', name: 'Festão', emoji: '🎆', base: 38000, perGuest: 260, maxGuests: 300, desc: 'Salão grande, banda ao vivo, decoração completa e fotos o dia todo.' },
];

export const BUFFETS: { id: Buffet; name: string; mult: number }[] = [
  { id: 'simples', name: 'Simples (churrasco/massas)', mult: 0.8 },
  { id: 'completo', name: 'Completo (jantar + doces)', mult: 1 },
  { id: 'premium', name: 'Premium (open bar + ilha de frios)', mult: 1.5 },
];

export const HONEYMOONS: { id: string; name: string; emoji: string; perNight: number; travel: number; abroad?: boolean }[] = [
  { id: 'nenhuma', name: 'Sem lua de mel por enquanto', emoji: '🏠', perNight: 0, travel: 0 },
  { id: 'campos', name: 'Campos do Jordão – SP', emoji: '🏔️', perNight: 520, travel: 350 },
  { id: 'gramado', name: 'Gramado – RS', emoji: '🍫', perNight: 640, travel: 1600 },
  { id: 'porto-galinhas', name: 'Porto de Galinhas – PE', emoji: '🏖️', perNight: 780, travel: 2200 },
  { id: 'maragogi', name: 'Maragogi – AL', emoji: '🐠', perNight: 820, travel: 2300 },
  { id: 'noronha', name: 'Fernando de Noronha – PE', emoji: '🐢', perNight: 1900, travel: 3600 },
  { id: 'buenos-aires', name: 'Buenos Aires – Argentina', emoji: '💃', perNight: 700, travel: 2800, abroad: true },
];

// ---------- Filhos ----------

export const LAYETTE: { id: string; name: string; price: number; emoji: string; essential: boolean }[] = [
  { id: 'berco', name: 'Berço com colchão', price: 1100, emoji: '🛏️', essential: true },
  { id: 'carrinho', name: 'Carrinho de bebê', price: 1300, emoji: '🛒', essential: false },
  { id: 'conforto', name: 'Bebê conforto (cadeirinha)', price: 750, emoji: '🚗', essential: true },
  { id: 'roupas', name: 'Roupinhas e mantas', price: 650, emoji: '🧦', essential: true },
  { id: 'fraldas', name: 'Estoque de fraldas', price: 420, emoji: '🧷', essential: true },
  { id: 'banheira', name: 'Banheira e higiene', price: 220, emoji: '🛁', essential: false },
  { id: 'body-time', name: 'Body do time do coração', price: 129, emoji: '👕', essential: false },
];

export type SchoolKind = 'publica' | 'particular' | 'nenhuma';
export type SchoolStage = 'creche' | 'pre' | 'fundamental' | 'medio' | 'adulto';

export function schoolStage(age: number): SchoolStage {
  if (age < 4) return 'creche';
  if (age < 6) return 'pre';
  if (age < 15) return 'fundamental';
  if (age < 18) return 'medio';
  return 'adulto';
}

export const STAGE_LABEL: Record<SchoolStage, string> = { creche: 'Creche (0–3)', pre: 'Pré-escola (4–5)', fundamental: 'Ensino fundamental', medio: 'Ensino médio', adulto: 'Adulto' };

/** Mensalidade de escola particular por fase (cidade do interior/capital, média). */
export const PRIVATE_SCHOOL: Record<SchoolStage, number> = { creche: 1350, pre: 1150, fundamental: 1280, medio: 1650, adulto: 0 };

/** Gasto mensal básico por criança (fraldas/comida/roupas/pediatra) por idade. */
export function kidBasicCost(age: number) {
  if (age < 2) return 950;
  if (age < 6) return 720;
  if (age < 13) return 800;
  if (age < 18) return 1000;
  return 0;
}

export const KID_HEALTH_PLAN = 260;
export const PREGNANCY_PLAN = 520;

export const CARE_LABEL = { sus: 'SUS (gratuito)', particular: 'Particular', plano: 'Plano de saúde' } as const;

// ---------- Marcos ----------

export const BIRTHDAY_PARTIES: { id: string; name: string; emoji: string; cost: number; minutes: number; happy: number; aff: number; who: 'familia' | 'proximos' | 'todos' }[] = [
  { id: 'familia', name: 'Bolo em casa com a família', emoji: '🎂', cost: 120, minutes: 180, happy: 8, aff: 4, who: 'familia' },
  { id: 'churrasco', name: 'Churrasco com os amigos', emoji: '🍖', cost: 450, minutes: 300, happy: 14, aff: 6, who: 'proximos' },
  { id: 'bar', name: 'Comemorar no bar', emoji: '🍻', cost: 280, minutes: 240, happy: 11, aff: 5, who: 'proximos' },
  { id: 'festa', name: 'Festa em salão alugado', emoji: '🎉', cost: 2200, minutes: 360, happy: 20, aff: 8, who: 'todos' },
];

export const ANNIVERSARY_NAMES: Record<number, string> = { 1: 'papel', 2: 'algodão', 3: 'couro', 5: 'madeira', 10: 'estanho', 15: 'cristal', 20: 'porcelana', 25: 'prata', 30: 'pérola', 50: 'ouro' };

/** Mortalidade anual aproximada (Gompertz) para a idade. */
export const yearlyMortality = (age: number) => Math.min(0.5, 0.0002 * Math.exp(0.095 * (age - 20)));

/** Nomes de bebê mais registrados no Brasil nos últimos anos. */
export const BABY_NAMES = {
  m: ['Miguel', 'Arthur', 'Gael', 'Théo', 'Heitor', 'Ravi', 'Davi', 'Bernardo', 'Noah', 'Gabriel', 'Samuel', 'Pedro', 'Benício', 'Joaquim', 'Lorenzo'],
  f: ['Helena', 'Alice', 'Laura', 'Cecília', 'Maria Alice', 'Valentina', 'Heloísa', 'Maitê', 'Aurora', 'Liz', 'Antonella', 'Manuela', 'Sophia', 'Isis', 'Lívia'],
};
