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
  { id: 'recepcionista', title: 'Recepcionista', sector: 'Serviços', salary: 2000, days: WD, start: 8, end: 17, education: 'medio', stress: 0.5, overtime: true, remote: false, promotesTo: 'aux-adm' },
  { id: 'barista', title: 'Barista', sector: 'Alimentação', salary: 2100, days: SHIFT, start: 7, end: 15, education: 'fundamental', stress: 0.6, overtime: true, remote: false, promotesTo: 'gerente-loja' },
  { id: 'seguranca', title: 'Vigilante de estádio e eventos', sector: 'Segurança', salary: 2700, days: [0, 3, 4, 5, 6], start: 14, end: 2, education: 'medio', stress: 0.8, overtime: true, remote: false, promotesTo: 'supervisor' },
  { id: 'mecanico', title: 'Mecânico de automóveis', sector: 'Automotivo', salary: 3300, days: SHIFT, start: 8, end: 17, education: 'tecnico', stress: 0.6, overtime: true, remote: false },
  { id: 'cozinheiro', title: 'Cozinheiro', sector: 'Alimentação', salary: 2900, days: SHIFT, start: 10, end: 19, education: 'medio', stress: 0.8, overtime: true, remote: false, promotesTo: 'chef' },
  { id: 'chef', title: 'Chef de cozinha', sector: 'Alimentação', salary: 5400, days: SHIFT, start: 11, end: 21, education: 'tecnico', stress: 1.1, overtime: true, remote: false },
  { id: 'personal', title: 'Personal trainer', sector: 'Saúde', salary: 3500, days: SHIFT, start: 6, end: 14, education: 'tecnico', stress: 0.5, overtime: false, remote: false },
  { id: 'policial', title: 'Policial militar (plantão)', sector: 'Segurança pública', salary: 5100, days: [1, 3, 5], start: 7, end: 19, education: 'medio', stress: 1.3, overtime: true, remote: false },
  { id: 'bancario', title: 'Bancário', sector: 'Financeiro', salary: 4400, days: WD, start: 10, end: 16, education: 'medio', stress: 0.8, overtime: true, remote: false, promotesTo: 'gerente-banco' },
  { id: 'gerente-banco', title: 'Gerente de agência bancária', sector: 'Financeiro', salary: 9200, days: WD, start: 9, end: 18, education: 'superior', stress: 1.1, overtime: true, remote: false },
  { id: 'designer', title: 'Designer gráfico', sector: 'Comunicação', salary: 4600, days: WD, start: 9, end: 18, education: 'tecnico', stress: 0.6, overtime: true, remote: true, promotesTo: 'coordenador' },
  { id: 'fotografo', title: 'Fotógrafo esportivo', sector: 'Comunicação', salary: 4100, days: [0, 3, 4, 5, 6], start: 12, end: 22, education: 'medio', stress: 0.7, overtime: true, remote: false },
  { id: 'contador', title: 'Contador', sector: 'Escritório', salary: 6000, days: WD, start: 9, end: 18, education: 'superior', stress: 0.8, overtime: true, remote: true, promotesTo: 'coordenador' },
  { id: 'fisio', title: 'Fisioterapeuta', sector: 'Saúde', salary: 5300, days: WD, start: 8, end: 17, education: 'superior', stress: 0.7, overtime: true, remote: false },
  { id: 'engenheiro', title: 'Engenheiro civil', sector: 'Construção', salary: 9000, days: WD, start: 8, end: 17, education: 'superior', stress: 0.9, overtime: true, remote: false, promotesTo: 'coordenador' },
  { id: 'advogado', title: 'Advogado', sector: 'Jurídico', salary: 8500, days: WD, start: 9, end: 18, education: 'superior', stress: 1.0, overtime: true, remote: true },
  { id: 'medico', title: 'Médico (plantão)', sector: 'Saúde', salary: 16000, days: [1, 3, 5], start: 7, end: 19, education: 'pos', stress: 1.4, overtime: true, remote: false },
  { id: 'coordenador', title: 'Coordenador de projetos', sector: 'Escritório', salary: 11500, days: WD, start: 9, end: 18, education: 'pos', stress: 1.1, overtime: true, remote: true },
];

const len = (d: JobDef) => (d.end > d.start ? d.end - d.start : d.end + 24 - d.start);

/** Jornada reduzida: no máximo 6h por dia (8h em plantão) e 5 dias por semana. */
const reduced = (d: JobDef): JobDef => {
  const max = ['enfermeiro', 'policial', 'medico'].includes(d.id) ? 8 : 6;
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
  recepcionista: { modes: ['presencial'], def: 'presencial' },
  bancario: { modes: ['presencial', 'hibrido'], def: 'presencial' },
  'gerente-banco': { modes: ['presencial', 'hibrido'], def: 'presencial' },
  designer: { modes: ALL, def: 'remoto' },
  contador: { modes: ALL, def: 'hibrido' },
  advogado: { modes: ALL, def: 'hibrido' },
  engenheiro: { modes: ['presencial', 'hibrido'], def: 'presencial' },
};

/** Benefícios por cargo: vale-refeição/alimentação mensal (R$) e extras de texto. Pago junto do salário. */
const PERKS: Record<string, { vr?: number; perks: string[] }> = {
  repositor: { vr: 450, perks: ['Vale-alimentação'] },
  atendente: { vr: 500, perks: ['Vale-refeição', 'Bônus por meta'] },
  vendedor: { vr: 500, perks: ['Vale-refeição', 'Comissão', 'Desconto em material esportivo'] },
  garcom: { perks: ['Gorjetas', 'Refeição no local'] },
  'aux-adm': { vr: 600, perks: ['Vale-refeição', 'Plano de saúde'] },
  supervisor: { vr: 700, perks: ['Vale-refeição', 'Plano de saúde', 'PLR'] },
  'tecnico-ti': { vr: 700, perks: ['Vale-refeição', 'Plano de saúde'] },
  eletricista: { vr: 650, perks: ['Vale-refeição', 'Adicional de periculosidade'] },
  'gerente-loja': { vr: 800, perks: ['Vale-refeição', 'Plano de saúde', 'PLR'] },
  analista: { vr: 900, perks: ['Vale-refeição', 'Plano de saúde', 'PLR'] },
  dev: { vr: 1000, perks: ['Vale-refeição', 'Plano de saúde', 'PLR', 'Auxílio home office'] },
  enfermeiro: { vr: 700, perks: ['Vale-refeição', 'Adicional noturno', 'Insalubridade'] },
  professor: { vr: 600, perks: ['Plano de saúde', 'Recesso escolar'] },
  jornalista: { vr: 700, perks: ['Vale-refeição', 'Credencial de imprensa'] },
  coordenador: { vr: 1200, perks: ['Vale-refeição', 'Plano de saúde', 'PLR', 'Previdência privada'] },
  recepcionista: { vr: 550, perks: ['Vale-refeição', 'Vale-transporte'] },
  barista: { vr: 450, perks: ['Vale-alimentação', 'Café à vontade'] },
  seguranca: { vr: 600, perks: ['Vale-refeição', 'Adicional noturno', 'Entrada nos eventos'] },
  mecanico: { vr: 600, perks: ['Vale-refeição', 'Comissão por serviço'] },
  cozinheiro: { perks: ['Refeição no local', 'Adicional noturno'] },
  chef: { vr: 800, perks: ['Refeição no local', 'Plano de saúde', 'Bônus de eventos'] },
  personal: { perks: ['Academia grátis', 'Alunos particulares'] },
  policial: { vr: 800, perks: ['Plano de saúde', 'Aposentadoria especial', 'Adicional de risco'] },
  bancario: { vr: 1100, perks: ['Vale-refeição', 'Plano de saúde', 'PLR', 'Jornada de 6h'] },
  'gerente-banco': { vr: 1300, perks: ['Vale-refeição', 'Plano de saúde', 'PLR', 'Previdência privada'] },
  designer: { vr: 800, perks: ['Vale-refeição', 'Auxílio home office'] },
  fotografo: { vr: 600, perks: ['Credencial de imprensa', 'Equipamento pago'] },
  contador: { vr: 900, perks: ['Vale-refeição', 'Plano de saúde'] },
  fisio: { vr: 700, perks: ['Vale-refeição', 'Plano de saúde'] },
  engenheiro: { vr: 1000, perks: ['Vale-refeição', 'Plano de saúde', 'PLR', 'Veículo da obra'] },
  advogado: { vr: 900, perks: ['Vale-refeição', 'Plano de saúde', 'Honorários de êxito'] },
  medico: { vr: 1200, perks: ['Plano de saúde', 'Adicional de plantão', 'Previdência privada'] },
};
export const mealAid = (id: string) => PERKS[id]?.vr ?? 0;

export const JOBS: JobDef[] = BASE_JOBS.map((d) => {
  const m = MODES[d.id];
  return { ...reduced(d), vr: PERKS[d.id]?.vr, perks: PERKS[d.id]?.perks ?? [], remote: !!m?.modes.includes('remoto'), modes: m?.modes ?? ['presencial'], defaultMode: m?.def ?? 'presencial' };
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
