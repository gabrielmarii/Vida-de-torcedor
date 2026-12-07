import type { EducationLevel, JobDef, WorkMode } from '../engine/types';

export const EDU_ORDER: EducationLevel[] = ['fundamental', 'medio', 'tecnico', 'superior', 'pos'];
export const EDU_NAMES: Record<EducationLevel, string> = {
  fundamental: 'Ensino fundamental',
  medio: 'Ensino médio',
  tecnico: 'Curso técnico',
  superior: 'Ensino superior',
  pos: 'Pós-graduação',
};

const WD = [1, 2, 3, 4, 5];
const SHIFT = [1, 2, 3, 4, 5, 6];
const WEEKEND = [0, 3, 4, 5, 6];

const BASE_JOBS: JobDef[] = [
  { id: 'repositor', title: 'Repositor de supermercado', sector: 'Varejo', salary: 1800, days: SHIFT, start: 7, end: 15, education: 'fundamental', stress: 0.5, overtime: true, remote: false, promotesTo: 'vendedor' },
  { id: 'entregador', title: 'Entregador de aplicativo', sector: 'Logística', salary: 2100, days: WEEKEND, start: 11, end: 20, education: 'fundamental', stress: 0.7, overtime: true, remote: false },
  { id: 'atendente', title: 'Atendente de telemarketing', sector: 'Serviços', salary: 1900, days: SHIFT, start: 14, end: 20, education: 'medio', stress: 0.9, overtime: true, remote: false, promotesTo: 'supervisor' },
  { id: 'vendedor', title: 'Vendedor de loja esportiva', sector: 'Varejo', salary: 2400, days: [0, 2, 3, 4, 5, 6], start: 10, end: 18, education: 'medio', stress: 0.6, overtime: true, remote: false, promotesTo: 'gerente-loja' },
  { id: 'garcom', title: 'Garçom de bar esportivo', sector: 'Alimentação', salary: 2200, days: [0, 3, 4, 5, 6], start: 17, end: 1, education: 'fundamental', stress: 0.7, overtime: true, remote: false },
  { id: 'aux-adm', title: 'Auxiliar administrativo', sector: 'Escritório', salary: 2600, days: WD, start: 8, end: 17, education: 'medio', stress: 0.5, overtime: true, remote: false, promotesTo: 'analista' },
  { id: 'supervisor', title: 'Supervisor de atendimento', sector: 'Serviços', salary: 3600, days: SHIFT, start: 12, end: 20, education: 'medio', stress: 1.0, overtime: true, remote: false },
  { id: 'tecnico-ti', title: 'Técnico de informática', sector: 'Tecnologia', salary: 3400, days: WD, start: 9, end: 18, education: 'tecnico', stress: 0.6, overtime: true, remote: false, promotesTo: 'dev' },
  { id: 'eletricista', title: 'Eletricista', sector: 'Construção', salary: 3800, days: SHIFT, start: 7, end: 16, education: 'tecnico', stress: 0.7, overtime: true, remote: false },
  { id: 'gerente-loja', title: 'Gerente de loja', sector: 'Varejo', salary: 5200, days: [0, 2, 3, 4, 5, 6], start: 9, end: 18, education: 'medio', stress: 1.0, overtime: true, remote: false },
  { id: 'analista', title: 'Analista financeiro', sector: 'Escritório', salary: 6200, days: WD, start: 9, end: 18, education: 'superior', stress: 0.8, overtime: true, remote: true, promotesTo: 'coordenador' },
  { id: 'dev', title: 'Desenvolvedor de software', sector: 'Tecnologia', salary: 7800, days: WD, start: 9, end: 18, education: 'superior', stress: 0.7, overtime: true, remote: true, promotesTo: 'coordenador' },
  { id: 'enfermeiro', title: 'Enfermeiro (plantão 12x36)', sector: 'Saúde', salary: 5600, days: [1, 3, 5], start: 7, end: 19, education: 'superior', stress: 1.2, overtime: true, remote: false },
  { id: 'professor', title: 'Professor de educação física', sector: 'Educação', salary: 4300, days: WD, start: 7, end: 13, education: 'superior', stress: 0.6, overtime: false, remote: false },
  { id: 'jornalista', title: 'Jornalista esportivo', sector: 'Comunicação', salary: 5400, days: [0, 3, 4, 5, 6], start: 13, end: 22, education: 'superior', stress: 0.9, overtime: true, remote: false },
  { id: 'coordenador', title: 'Coordenador de projetos', sector: 'Escritório', salary: 11500, days: WD, start: 9, end: 18, education: 'pos', stress: 1.1, overtime: true, remote: true },
];

const len = (d: JobDef) => (d.end > d.start ? d.end - d.start : d.end + 24 - d.start);

/** Jornada reduzida: no máximo 6h por dia (8h em plantão) e 5 dias por semana. */
const reduced = (d: JobDef): JobDef => {
  const max = d.id === 'enfermeiro' ? 8 : 6;
  const hours = Math.min(len(d), max);
  const days = d.days.length > 5 ? d.days.filter((x) => x !== 0).slice(0, 5) : d.days;
  return { ...d, days, end: (d.start + hours) % 24 };
};

const ALL: WorkMode[] = ['presencial', 'hibrido', 'remoto'];
const MODES: Record<string, { modes: WorkMode[]; def: WorkMode }> = {
  atendente: { modes: ALL, def: 'remoto' },
  'aux-adm': { modes: ['presencial', 'hibrido'], def: 'hibrido' },
  supervisor: { modes: ['presencial', 'hibrido'], def: 'hibrido' },
  'tecnico-ti': { modes: ALL, def: 'hibrido' },
  'gerente-loja': { modes: ['presencial', 'hibrido'], def: 'presencial' },
  analista: { modes: ALL, def: 'remoto' },
  dev: { modes: ALL, def: 'remoto' },
  coordenador: { modes: ALL, def: 'remoto' },
  professor: { modes: ['presencial', 'hibrido'], def: 'presencial' },
  jornalista: { modes: ALL, def: 'hibrido' },
};

export const JOBS: JobDef[] = BASE_JOBS.map((d) => {
  const m = MODES[d.id];
  return { ...reduced(d), remote: !!m?.modes.includes('remoto'), modes: m?.modes ?? ['presencial'], defaultMode: m?.def ?? 'presencial' };
});

export const MODE_NAME: Record<WorkMode, string> = { presencial: 'Presencial', hibrido: 'Híbrido', remoto: 'Home office' };
export const MODE_EMOJI: Record<WorkMode, string> = { presencial: '🏢', hibrido: '🔀', remoto: '🏠' };

export const jobDef = (id: string) => JOBS.find((j) => j.id === id)!;

export const COMPANIES = ['Grupo Horizonte', 'Mercadão Popular', 'TechNova', 'Banco Aurora', 'Rede Bom Preço', 'Construtora Pilar', 'Hospital Santa Clara', 'Colégio Alvorada', 'Rádio Arquibancada', 'Loja do Torcedor', 'Logix Entregas', 'Contact Center Brasil', 'Bar do Gol', 'Consultoria Prisma'];

export const COURSES = [
  { id: 'supletivo', name: 'Supletivo (ensino médio)', grants: 'medio' as EducationLevel, requires: 'fundamental' as EducationLevel, monthly: 180, hours: 120, perSession: 3 },
  { id: 'tecnico', name: 'Curso técnico em informática', grants: 'tecnico' as EducationLevel, requires: 'medio' as EducationLevel, monthly: 390, hours: 200, perSession: 3 },
  { id: 'faculdade', name: 'Faculdade EAD (Administração)', grants: 'superior' as EducationLevel, requires: 'medio' as EducationLevel, monthly: 520, hours: 360, perSession: 3 },
  { id: 'pos', name: 'Pós-graduação em Gestão', grants: 'pos' as EducationLevel, requires: 'superior' as EducationLevel, monthly: 790, hours: 240, perSession: 4 },
  { id: 'ingles', name: 'Inglês intermediário', grants: null, requires: 'fundamental' as EducationLevel, monthly: 260, hours: 80, perSession: 2 },
  { id: 'gestao-esportiva', name: 'Gestão esportiva (livre)', grants: null, requires: 'medio' as EducationLevel, monthly: 300, hours: 60, perSession: 2 },
];

export const BUSINESSES = [
  { kind: 'food-truck', name: 'Food truck de espetinho', cost: 25000, baseProfit: 2200, hours: 10 },
  { kind: 'loja-camisas', name: 'Loja de camisas de futebol', cost: 45000, baseProfit: 3800, hours: 14 },
  { kind: 'bar', name: 'Bar esportivo', cost: 90000, baseProfit: 7500, hours: 20 },
];
