// Bancos reais (nomes) com regras e valores simulados. Sem integração real.
export interface BankDef {
  id: string;
  name: string;
  short: string;
  /** cor do selo (sem logos oficiais) */
  color: string;
  kind: 'digital' | 'tradicional' | 'premium' | 'publico';
  /** tarifa mensal da conta (R$) */
  fee: number;
  /** exigências para abrir */
  minScore: number;
  minIncome: number;
  /** patrimônio mínimo (saldo + investimentos), para bancos premium */
  minWealth?: number;
  /** multiplicador do limite do cartão (1 = padrão) */
  limitMult: number;
  /** rendimento mensal do dinheiro parado na conta */
  yieldPct: number;
  /** quanto o banco libera de cartão logo na abertura (fração da renda) */
  firstLimit: number;
  perk: string;
}

export const BANKS: BankDef[] = [
  { id: 'caixa', name: 'Caixa Econômica Federal', short: 'Caixa', color: '#0b5ea8', kind: 'publico', fee: 0, minScore: 0, minIncome: 0, limitMult: 1, yieldPct: 0, firstLimit: 0.8, perk: 'Paga prêmios da Mega-Sena e tem conta salário sem tarifa.' },
  { id: 'bb', name: 'Banco do Brasil', short: 'BB', color: '#f2c200', kind: 'publico', fee: 28.5, minScore: 450, minIncome: 1800, limitMult: 1.3, yieldPct: 0, firstLimit: 1, perk: 'Limite alto para servidor e quem tem renda fixa.' },
  { id: 'nubank', name: 'Nubank', short: 'Nu', color: '#820ad1', kind: 'digital', fee: 0, minScore: 400, minIncome: 0, limitMult: 0.9, yieldPct: 0.0085, firstLimit: 0.5, perk: 'Sem tarifa e a conta rende.' },
  { id: 'inter', name: 'Banco Inter', short: 'Inter', color: '#ff7a00', kind: 'digital', fee: 0, minScore: 450, minIncome: 0, limitMult: 1, yieldPct: 0.008, firstLimit: 0.6, perk: 'Sem tarifa, conta rende e limite sobe rápido.' },
  { id: 'c6', name: 'C6 Bank', short: 'C6', color: '#2b2b2b', kind: 'digital', fee: 0, minScore: 500, minIncome: 1500, limitMult: 1.1, yieldPct: 0.0075, firstLimit: 0.7, perk: 'Conta global e limite generoso para quem tem renda.' },
  { id: 'itau', name: 'Itaú Unibanco', short: 'Itaú', color: '#ec7000', kind: 'tradicional', fee: 31.9, minScore: 550, minIncome: 2500, limitMult: 1.5, yieldPct: 0, firstLimit: 1.2, perk: 'Limite alto, mas com pacote de tarifas.' },
  { id: 'bradesco', name: 'Bradesco', short: 'Brad.', color: '#cc092f', kind: 'tradicional', fee: 29.9, minScore: 550, minIncome: 2200, limitMult: 1.4, yieldPct: 0, firstLimit: 1.1, perk: 'Agências em todo canto e limite sólido.' },
  { id: 'santander', name: 'Santander', short: 'Sant.', color: '#ec0000', kind: 'tradicional', fee: 26.9, minScore: 520, minIncome: 2000, limitMult: 1.35, yieldPct: 0, firstLimit: 1.1, perk: 'Aprova fácil com salário na conta.' },
  { id: 'xp', name: 'XP Investimentos', short: 'XP', color: '#111111', kind: 'premium', fee: 0, minScore: 700, minIncome: 8000, minWealth: 60000, limitMult: 2.5, yieldPct: 0.009, firstLimit: 2, perk: 'Para quem tem patrimônio: limite alto e conta que rende.' },
];

export const bankById = (id: string): BankDef => BANKS.find((b) => b.id === id) ?? BANKS[0];
