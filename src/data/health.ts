// Dados de saúde e rotina: academias, treinos, doenças/lesões, remédios,
// planos de saúde e consultas. Preços e prazos são simulados (referência
// de mercado brasileiro em 2026), sem marcas reais de academias ou planos.

// ---------- Academias ----------

export type GymId = 'nenhuma' | 'bairro' | 'rede' | 'premium' | 'box';

export interface GymPlan {
  id: GymId;
  name: string;
  emoji: string;
  monthly: number;
  desc: string;
  open: number;
  close: number;
  /** atividades liberadas pelo plano */
  perks: ('musculacao' | 'aerobico' | 'aula' | 'natacao' | 'cross')[];
  /** fidelidade em meses (multa de 1 mensalidade se cancelar antes) */
  loyalty: number;
}

export const GYMS: GymPlan[] = [
  { id: 'bairro', name: 'Academia do bairro', emoji: '🏋️', monthly: 89.9, desc: 'Perto de casa, aparelhos antigos, professor conhece todo mundo.', open: 6, close: 22, perks: ['musculacao', 'aerobico', 'aula'], loyalty: 0 },
  { id: 'rede', name: 'Rede de academias low cost', emoji: '💪', monthly: 119.9, desc: 'Aberta até tarde, aparelhos novos, lota entre 18h e 20h.', open: 5, close: 23, perks: ['musculacao', 'aerobico'], loyalty: 12 },
  { id: 'premium', name: 'Academia premium', emoji: '🏊', monthly: 329.9, desc: 'Piscina, aulas coletivas, sauna e avaliação física mensal.', open: 6, close: 23, perks: ['musculacao', 'aerobico', 'aula', 'natacao'], loyalty: 12 },
  { id: 'box', name: 'Box de cross training', emoji: '🔥', monthly: 349.9, desc: 'Treino em grupo de alta intensidade. Vicia, mas exige técnica.', open: 6, close: 21, perks: ['cross', 'aerobico'], loyalty: 0 },
];
export const DAY_PASS = 35;
export const gymById = (id: string) => GYMS.find((g) => g.id === id);

// ---------- Treinos ----------

export interface Workout {
  id: string;
  name: string;
  emoji: string;
  minutes: number;
  /** 1 leve, 2 moderado, 3 intenso */
  intensity: 1 | 2 | 3;
  needs: GymPlan['perks'][number] | null;
  energy: number;
  stress: number;
  happiness: number;
  /** risco-base de lesão por treino (multiplicado por condicionamento e cansaço) */
  injury: number;
  desc: string;
  /** só pode na rua (chuva/noite pesam) */
  outdoor?: boolean;
}

export const WORKOUTS: Workout[] = [
  { id: 'caminhada', name: 'Caminhada', emoji: '🚶', minutes: 40, intensity: 1, needs: null, energy: -5, stress: -7, happiness: 2, injury: 0.002, desc: 'Leve, de graça e ótima para começar.', outdoor: true },
  { id: 'corrida', name: 'Corrida na rua', emoji: '🏃', minutes: 45, intensity: 2, needs: null, energy: -11, stress: -10, happiness: 3, injury: 0.012, desc: 'Queima bem. Sem preparo, o tornozelo reclama.', outdoor: true },
  { id: 'funcional', name: 'Funcional em casa', emoji: '🤸', minutes: 30, intensity: 2, needs: null, energy: -8, stress: -6, happiness: 2, injury: 0.006, desc: 'Peso do corpo, sem equipamento.' },
  { id: 'alongamento', name: 'Alongamento e yoga', emoji: '🧘', minutes: 25, intensity: 1, needs: null, energy: -1, stress: -9, happiness: 2, injury: 0, desc: 'Solta as costas e reduz o risco de lesão por 2 dias.' },
  { id: 'musculacao', name: 'Musculação', emoji: '🏋️', minutes: 70, intensity: 2, needs: 'musculacao', energy: -12, stress: -10, happiness: 3, injury: 0.01, desc: 'Ganha força e condicionamento. Carga demais machuca.' },
  { id: 'aerobico', name: 'Esteira e bike', emoji: '🚴', minutes: 45, intensity: 2, needs: 'aerobico', energy: -10, stress: -8, happiness: 2, injury: 0.004, desc: 'Cardio de academia, impacto baixo.' },
  { id: 'aula', name: 'Aula coletiva', emoji: '💃', minutes: 55, intensity: 2, needs: 'aula', energy: -11, stress: -12, happiness: 5, injury: 0.005, desc: 'Spinning, zumba ou jump. Faz amizade.' },
  { id: 'natacao', name: 'Natação', emoji: '🏊', minutes: 50, intensity: 2, needs: 'natacao', energy: -12, stress: -12, happiness: 3, injury: 0.002, desc: 'Corpo inteiro e zero impacto. Ótimo para recuperar lesão.' },
  { id: 'cross', name: 'Cross training', emoji: '🔥', minutes: 60, intensity: 3, needs: 'cross', energy: -18, stress: -13, happiness: 4, injury: 0.022, desc: 'Muito intenso: condicionamento sobe rápido, lesão também.' },
];
export const workoutById = (id: string) => WORKOUTS.find((w) => w.id === id)!;

// ---------- Doenças, lesões e saúde mental ----------

export type ConditionKind = 'doenca' | 'lesao' | 'mental' | 'cronica';
export type Specialist = 'clinico' | 'ortopedista' | 'psicologo' | 'psiquiatra' | 'nutricionista' | 'fisioterapia' | 'checkup';

export interface ConditionDef {
  id: string;
  name: string;
  emoji: string;
  kind: ConditionKind;
  /** como aparece antes do diagnóstico */
  symptoms: string;
  /** duração em dias (sem tratamento) */
  days: [number, number];
  /** efeitos por hora enquanto ativa */
  fx: { energy?: number; happiness?: number; stress?: number; health?: number };
  /** quanto piora o sono (0 a 1) */
  sleepHit: number;
  /** impede treinar */
  noExercise?: boolean;
  /** contagiosa (atrapalha trabalho presencial e estádio) */
  contagious?: boolean;
  /** viagem desaconselhada */
  noTravel?: boolean;
  /** precisa de remédio de receita para sarar (senão piora) */
  rx?: string;
  /** chance por dia de piorar sem tratamento → vira esta condição */
  worsens?: { chance: number; to: string };
  /** dias de atestado que o médico costuma dar */
  leave: number;
  specialist: Specialist;
  desc: string;
}

export const CONDITIONS: ConditionDef[] = [
  { id: 'resfriado', name: 'Resfriado', emoji: '🤧', kind: 'doenca', symptoms: 'nariz escorrendo e espirros', days: [3, 5], fx: { energy: -0.4, happiness: -0.15 }, sleepHit: 0.15, leave: 0, specialist: 'clinico', desc: 'Chato, mas passa sozinho. Repouso e líquido.' },
  { id: 'gripe', name: 'Gripe (influenza)', emoji: '🤒', kind: 'doenca', symptoms: 'febre, dor no corpo e tosse', days: [5, 8], fx: { energy: -1.1, happiness: -0.35, health: -0.15 }, sleepHit: 0.35, noExercise: true, contagious: true, worsens: { chance: 0.06, to: 'sinusite' }, leave: 3, specialist: 'clinico', desc: 'Derruba de verdade. Ir trabalhar ou ao estádio assim espalha para todo mundo.' },
  { id: 'virose', name: 'Virose intestinal', emoji: '🤢', kind: 'doenca', symptoms: 'enjoo, diarreia e fraqueza', days: [2, 3], fx: { energy: -1.4, happiness: -0.4, health: -0.25 }, sleepHit: 0.3, noExercise: true, contagious: true, noTravel: true, leave: 2, specialist: 'clinico', desc: 'Hidratação é tudo. Ônibus de 8 horas assim é um pesadelo.' },
  { id: 'intoxicacao', name: 'Intoxicação alimentar', emoji: '🤮', kind: 'doenca', symptoms: 'vômito e cólica forte', days: [1, 2], fx: { energy: -1.8, happiness: -0.5, health: -0.35 }, sleepHit: 0.4, noExercise: true, noTravel: true, leave: 1, specialist: 'clinico', desc: 'Algo que você comeu não estava bom.' },
  { id: 'dengue', name: 'Dengue', emoji: '🦟', kind: 'doenca', symptoms: 'febre alta, dor atrás dos olhos e manchas', days: [7, 10], fx: { energy: -1.6, happiness: -0.45, health: -0.35 }, sleepHit: 0.4, noExercise: true, noTravel: true, leave: 7, specialist: 'clinico', desc: 'Mais comum no verão. Nada de anti-inflamatório: só dipirona ou paracetamol.' },
  { id: 'sinusite', name: 'Sinusite bacteriana', emoji: '😷', kind: 'doenca', symptoms: 'dor na face, catarro e febre baixa', days: [8, 12], fx: { energy: -0.7, happiness: -0.3, health: -0.1 }, sleepHit: 0.3, rx: 'antibiotico', worsens: { chance: 0.04, to: 'sinusite' }, leave: 2, specialist: 'clinico', desc: 'Sem antibiótico não melhora.' },
  { id: 'amigdalite', name: 'Amigdalite', emoji: '🗣️', kind: 'doenca', symptoms: 'garganta inflamada e febre', days: [6, 9], fx: { energy: -0.9, happiness: -0.35, health: -0.15 }, sleepHit: 0.3, noExercise: true, rx: 'antibiotico', leave: 3, specialist: 'clinico', desc: 'Grito de gol vai ter que esperar.' },
  { id: 'enxaqueca', name: 'Crise de enxaqueca', emoji: '🤕', kind: 'doenca', symptoms: 'dor de cabeça latejante e luz incomodando', days: [1, 1], fx: { energy: -1, happiness: -0.6, stress: 0.4 }, sleepHit: 0.25, noExercise: true, leave: 1, specialist: 'clinico', desc: 'Sono ruim, estresse e álcool disparam crises.' },
  { id: 'ressaca', name: 'Ressaca', emoji: '🥴', kind: 'doenca', symptoms: 'cabeça explodindo e boca seca', days: [1, 1], fx: { energy: -1.3, happiness: -0.5, stress: 0.3 }, sleepHit: 0.1, leave: 0, specialist: 'clinico', desc: 'A conta da resenha chegou.' },
  { id: 'dor-muscular', name: 'Dor muscular pós-treino', emoji: '😖', kind: 'lesao', symptoms: 'corpo todo dolorido', days: [1, 2], fx: { energy: -0.3, happiness: -0.1 }, sleepHit: 0.05, leave: 0, specialist: 'clinico', desc: 'Normal depois de voltar a treinar. Some em 1 ou 2 dias.' },
  { id: 'lombalgia', name: 'Dor nas costas (lombalgia)', emoji: '🦴', kind: 'lesao', symptoms: 'dor na lombar ao levantar e sentar', days: [4, 10], fx: { energy: -0.4, happiness: -0.3, stress: 0.2 }, sleepHit: 0.25, noExercise: true, leave: 2, specialist: 'ortopedista', desc: 'Postura no trabalho, colchão ruim e carga errada na academia.' },
  { id: 'torcao', name: 'Entorse no tornozelo', emoji: '🦶', kind: 'lesao', symptoms: 'tornozelo inchado e roxo', days: [10, 21], fx: { energy: -0.3, happiness: -0.35 }, sleepHit: 0.15, noExercise: true, noTravel: false, leave: 3, specialist: 'ortopedista', desc: 'Arquibancada em pé e escadaria de estádio doem muito. Fisioterapia acelera.' },
  { id: 'estiramento', name: 'Estiramento muscular', emoji: '🦵', kind: 'lesao', symptoms: 'pontada forte na coxa', days: [7, 14], fx: { energy: -0.3, happiness: -0.3 }, sleepHit: 0.1, noExercise: true, leave: 2, specialist: 'ortopedista', desc: 'Treino forte sem aquecimento ou sem preparo físico.' },
  { id: 'ligamento', name: 'Lesão no ligamento cruzado', emoji: '🩼', kind: 'lesao', symptoms: 'joelho instável, inchado e sem apoio', days: [150, 240], fx: { energy: -0.3, happiness: -0.5, stress: 0.3 }, sleepHit: 0.2, noExercise: true, leave: 15, specialist: 'ortopedista', desc: 'A pior lesão do futebol: cirurgia e meses de fisioterapia. Pode deixar sequelas.' },
  { id: 'fratura', name: 'Fratura no pé ou na perna', emoji: '🦴', kind: 'lesao', symptoms: 'dor intensa e perna sem apoio', days: [40, 70], fx: { energy: -0.3, happiness: -0.4, stress: 0.2 }, sleepHit: 0.2, noExercise: true, leave: 15, specialist: 'ortopedista', desc: 'Gesso, bota e paciência. Voltar com calma evita nova lesão.' },
  { id: 'tendinite', name: 'Tendinite', emoji: '💢', kind: 'lesao', symptoms: 'dor que piora com repetição', days: [14, 30], fx: { energy: -0.2, happiness: -0.25, stress: 0.1 }, sleepHit: 0.1, noExercise: true, leave: 0, specialist: 'ortopedista', desc: 'Excesso de treino sem descanso. Fisioterapia é o caminho.' },
  { id: 'insonia', name: 'Insônia', emoji: '🌙', kind: 'mental', symptoms: 'deita e não dorme', days: [5, 14], fx: { stress: 0.3, happiness: -0.2 }, sleepHit: 0.55, leave: 0, specialist: 'clinico', desc: 'Estresse, celular na cama e álcool à noite. Melatonina e rotina ajudam.' },
  { id: 'ansiedade', name: 'Crise de ansiedade', emoji: '😰', kind: 'mental', symptoms: 'aperto no peito e pensamento acelerado', days: [10, 30], fx: { stress: 0.7, happiness: -0.45, energy: -0.3 }, sleepHit: 0.35, leave: 3, specialist: 'psicologo', desc: 'Terapia, exercício e menos pressão. Psiquiatra se não melhorar.' },
  { id: 'esgotamento', name: 'Esgotamento (burnout)', emoji: '🔋', kind: 'mental', symptoms: 'exaustão, desânimo e irritação com o trabalho', days: [20, 40], fx: { energy: -1.2, happiness: -0.6, stress: 0.6 }, sleepHit: 0.35, leave: 14, specialist: 'psiquiatra', desc: 'Estresse alto por semanas. Precisa de afastamento, terapia e acompanhamento.' },
  { id: 'abstinencia', name: 'Abstinência de nicotina', emoji: '🚭', kind: 'mental', symptoms: 'irritação e vontade de fumar', days: [7, 14], fx: { stress: 0.6, happiness: -0.3 }, sleepHit: 0.2, leave: 0, specialist: 'clinico', desc: 'A pior fase de parar de fumar. Adesivo de nicotina ajuda muito.' },
  { id: 'hipertensao', name: 'Pressão alta', emoji: '🫀', kind: 'cronica', symptoms: 'dor de cabeça na nuca de vez em quando', days: [9999, 9999], fx: { health: -0.06, stress: 0.1 }, sleepHit: 0.05, rx: 'losartana', leave: 0, specialist: 'clinico', desc: 'Crônica. Controlada com remédio diário (de graça na farmácia popular), exercício, menos sal e menos álcool.' },
];
export const condDef = (id: string) => CONDITIONS.find((c) => c.id === id)!;

// ---------- Farmácia ----------

export interface Med {
  id: string;
  name: string;
  emoji: string;
  price: number;
  doses: number;
  /** precisa de receita */
  rx?: boolean;
  /** de graça no SUS / farmácia popular com receita */
  sus?: boolean;
  /** alivia sintomas por N horas */
  relief?: number;
  /** condições que trata (alívio ou cura) */
  treats: string[];
  /** acelera a cura (fração de dias cortada por dose do tratamento) */
  heals?: number;
  /** contraindicado nessas condições */
  avoid?: string[];
  desc: string;
}

export const MEDS: Med[] = [
  { id: 'dipirona', name: 'Dipirona 1 g', emoji: '💊', price: 12.9, doses: 10, relief: 6, treats: ['resfriado', 'gripe', 'dengue', 'enxaqueca', 'ressaca', 'amigdalite', 'sinusite'], desc: 'Febre e dor. Seguro na dengue.' },
  { id: 'paracetamol', name: 'Paracetamol 750 mg', emoji: '💊', price: 14.5, doses: 20, relief: 5, treats: ['resfriado', 'gripe', 'dengue', 'enxaqueca', 'ressaca', 'dor-muscular'], desc: 'Febre e dor leve.' },
  { id: 'ibuprofeno', name: 'Ibuprofeno 600 mg', emoji: '💊', price: 19.9, doses: 10, relief: 8, treats: ['torcao', 'estiramento', 'lombalgia', 'tendinite', 'dor-muscular', 'amigdalite'], heals: 0.05, avoid: ['dengue'], desc: 'Anti-inflamatório. NUNCA na dengue (risco de sangramento).' },
  { id: 'soro', name: 'Soro de reidratação', emoji: '🧃', price: 8.9, doses: 4, relief: 4, treats: ['virose', 'intoxicacao', 'ressaca', 'dengue'], heals: 0.08, desc: 'Repõe líquido e sais. Indispensável na virose.' },
  { id: 'relaxante', name: 'Relaxante muscular', emoji: '💊', price: 23.9, doses: 10, relief: 8, treats: ['lombalgia', 'estiramento'], heals: 0.04, desc: 'Alivia contratura. Dá sono (−energia).' },
  { id: 'melatonina', name: 'Melatonina 0,21 mg', emoji: '🌙', price: 39.9, doses: 30, treats: ['insonia'], heals: 0.03, desc: 'Ajuda a pegar no sono (+qualidade). Tomar perto de dormir.' },
  { id: 'adesivo', name: 'Adesivo de nicotina', emoji: '🩹', price: 89.9, doses: 7, relief: 24, treats: ['abstinencia'], desc: 'Corta a fissura ao parar de fumar.' },
  { id: 'antibiotico', name: 'Amoxicilina (7 dias)', emoji: '💊', price: 34.9, doses: 7, rx: true, sus: true, treats: ['sinusite', 'amigdalite'], heals: 0.18, desc: 'Só com receita. Tome todos os dias até o fim.' },
  { id: 'ansiolitico', name: 'Antidepressivo (30 dias)', emoji: '💊', price: 64.9, doses: 30, rx: true, treats: ['ansiedade', 'esgotamento'], heals: 0.025, desc: 'Receita do psiquiatra. Efeito aparece em 2 semanas, reduz o estresse.' },
  { id: 'losartana', name: 'Losartana (30 dias)', emoji: '💊', price: 18.9, doses: 30, rx: true, sus: true, treats: ['hipertensao'], desc: 'Controla a pressão. Grátis na farmácia popular com receita.' },
];
export const medById = (id: string) => MEDS.find((m) => m.id === id)!;

// ---------- Planos de saúde ----------

export type PlanId = 'sus' | 'basico' | 'completo' | 'empresa';

export interface HealthPlanDef {
  id: PlanId;
  name: string;
  emoji: string;
  /** mensalidade-base aos 19-23 anos (multiplicada pela faixa etária) */
  base: number;
  /** coparticipação por consulta/sessão */
  copay: number;
  /** dias de espera para consulta eletiva */
  wait: [number, number];
  /** espera no pronto-socorro (min) */
  erWait: [number, number];
  /** sessões de psicólogo cobertas por ano */
  therapy: number;
  /** teleconsulta inclusa */
  tele: boolean;
  desc: string;
}

export const PLANS: HealthPlanDef[] = [
  { id: 'sus', name: 'SUS', emoji: '🇧🇷', base: 0, copay: 0, wait: [4, 14], erWait: [180, 360], therapy: 0, tele: false, desc: 'De graça e para todos. UBS com fila para consulta, UPA demorada, remédios básicos grátis. Psicólogo pelo CAPS tem fila longa.' },
  { id: 'basico', name: 'Plano básico (enfermaria)', emoji: '🩺', base: 230, copay: 45, wait: [2, 6], erWait: [60, 150], therapy: 0, tele: true, desc: 'Rede regional, coparticipação por consulta. Carência de 30 dias para consultas.' },
  { id: 'completo', name: 'Plano completo (apartamento)', emoji: '🏥', base: 520, copay: 0, wait: [1, 3], erWait: [30, 80], therapy: 24, tele: true, desc: 'Rede ampla e nacional, sem coparticipação, 24 sessões de terapia por ano. Carência de 30 dias para consultas.' },
  { id: 'empresa', name: 'Plano da empresa', emoji: '💼', base: 0, copay: 30, wait: [2, 5], erWait: [60, 120], therapy: 12, tele: true, desc: 'Benefício do emprego CLT (salário a partir de R$ 2.800). Acaba se você sair da empresa.' },
];
export const planDef = (id: PlanId) => PLANS.find((p) => p.id === id)!;
/** Salário mínimo do cargo para a empresa oferecer plano. */
export const COMPANY_PLAN_SALARY = 2800;

/** Faixas etárias da ANS (multiplicador sobre a mensalidade-base). */
export const AGE_BANDS: [number, number][] = [[18, 0.8], [23, 1], [28, 1.2], [33, 1.4], [38, 1.6], [43, 1.9], [48, 2.4], [53, 3], [58, 3.8], [200, 5.5]];

export interface Visit {
  id: Specialist;
  name: string;
  emoji: string;
  minutes: number;
  /** preço particular */
  price: number;
  desc: string;
}

export const VISITS: Visit[] = [
  { id: 'clinico', name: 'Clínico geral', emoji: '🩺', minutes: 40, price: 260, desc: 'Diagnostica, receita e dá atestado.' },
  { id: 'ortopedista', name: 'Ortopedista', emoji: '🦴', minutes: 45, price: 380, desc: 'Lesões e dores. Pode pedir fisioterapia.' },
  { id: 'fisioterapia', name: 'Sessão de fisioterapia', emoji: '🦵', minutes: 60, price: 140, desc: 'Cada sessão encurta a recuperação de lesões.' },
  { id: 'psicologo', name: 'Psicólogo (sessão)', emoji: '🧠', minutes: 50, price: 190, desc: 'Reduz estresse e trata ansiedade. Melhor toda semana.' },
  { id: 'psiquiatra', name: 'Psiquiatra', emoji: '🧑‍⚕️', minutes: 50, price: 520, desc: 'Esgotamento e ansiedade fortes: receita e afastamento.' },
  { id: 'nutricionista', name: 'Nutricionista', emoji: '🥗', minutes: 50, price: 220, desc: 'Plano alimentar: a dieta melhora mais rápido por 60 dias.' },
  { id: 'checkup', name: 'Check-up com exames', emoji: '🧪', minutes: 120, price: 650, desc: 'Exames de sangue e pressão. Descobre problemas cedo. 1x por ano.' },
];
export const visitById = (id: Specialist) => VISITS.find((v) => v.id === id)!;

/** Preço particular do pronto-socorro e da teleconsulta. */
export const ER_PRIVATE = 480;
export const TELE_PRIVATE = 95;

// ---------- Hábitos ----------

export type DrinkHabit = 'nao' | 'social' | 'frequente';
export const DRINK_LABEL: Record<DrinkHabit, string> = { nao: 'Não bebe', social: 'Bebe socialmente', frequente: 'Bebe com frequência' };
/** preço do maço de 20 cigarros (simulado) */
export const PACK_PRICE = 12.5;
export const CIG_OPTIONS = [0, 5, 10, 20] as const;
