import type { EducationLevel } from '../engine/types';

export interface GigDef {
  id: string;
  name: string;
  emoji: string;
  /** agora = faz na hora (relógio acelera); agenda = ofertas com dia e hora marcados */
  mode: 'agora' | 'agenda';
  desc: string;
  /** ganho bruto por hora (R$), simulado */
  hourly: [number, number];
  hours: number[];
  car?: boolean;
  edu?: EducationLevel;
  /** desconto da plataforma sobre o bruto */
  fee: number;
  /** por hora: energia, estresse e saúde */
  energy: number;
  stress: number;
  health?: number;
  risk: string;
}

export const GIGS: GigDef[] = [
  { id: 'corrida', name: 'Motorista de aplicativo', emoji: '🚗', mode: 'agora', desc: 'Corridas com o seu carro. A plataforma fica com 25% e a gasolina é por sua conta.', hourly: [30, 52], hours: [2, 4, 6], car: true, fee: 0.25, energy: 7, stress: 3, risk: 'multa, pneu furado e passageiro difícil' },
  { id: 'entrega', name: 'Entregador de comida', emoji: '🛵', mode: 'agora', desc: 'Entregas de moto/bike pelo app. Cansa, mas dá para começar na hora.', hourly: [20, 34], hours: [2, 4, 6], fee: 0.15, energy: 9, stress: 2, health: -0.4, risk: 'queda, roubo da mochila e chuva' },
  { id: 'freela', name: 'Freelancer (design, redação, código)', emoji: '💻', mode: 'agenda', desc: 'Projetos pontuais feitos de qualquer lugar. Aparecem na agenda.', hourly: [45, 130], hours: [3, 4, 5], edu: 'medio', fee: 0.05, energy: 4, stress: 5, risk: 'cliente que atrasa ou muda o briefing' },
  { id: 'aulas', name: 'Aulas particulares', emoji: '📚', mode: 'agenda', desc: 'Reforço para estudantes no fim da tarde. Exige formação técnica ou superior.', hourly: [55, 95], hours: [2], edu: 'tecnico', fee: 0, energy: 3, stress: 2, risk: 'aluno que desmarca em cima da hora' },
  { id: 'evento', name: 'Extra em evento (garçom/segurança)', emoji: '🍽️', mode: 'agenda', desc: 'Noites de sexta e sábado em festas e casas de show, com gorjeta.', hourly: [28, 42], hours: [6], fee: 0, energy: 6, stress: 4, risk: 'noite longa e cansaço no dia seguinte' },
  { id: 'estadio', name: 'Vendedor no estádio', emoji: '🌭', mode: 'agenda', desc: 'Compra o estoque e vende antes de jogos do seu time. O lucro depende do público e do seu faro.', hourly: [0, 0], hours: [3], fee: 0, energy: 7, stress: 2, risk: 'estoque encalhado dá prejuízo' },
];

export const gigById = (id: string) => GIGS.find((g) => g.id === id)!;

export const BUYERS = ['Rafael M.', 'Camila T.', 'Bruno S.', 'Juliana P.', 'Thiago A.', 'Larissa C.', 'Diego F.', 'Patrícia N.', 'Marcos V.', 'Fernanda R.'];
export const TENANTS = ['Lucas (estudante)', 'Marina (enfermeira)', 'Felipe (analista)', 'Aline (professora)', 'Gustavo (representante)'];
export const BRANDS = ['Chuteiras Garra', 'Energético Raio', 'Banco Verde', 'Casa do Torcedor', 'Pizzaria Bola Cheia', 'Cerveja Arquibancada', 'Suplementos Força+', 'Loja Camisa 10'];
