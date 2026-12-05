// Países da América do Sul que aparecem no jogo (Libertadores e Sul-Americana).
// Moedas reais; as COTAÇÕES são aproximadas e variam de forma SIMULADA no jogo.
// Documentos: brasileiros entram nos países do Mercosul e associados com o RG
// (em bom estado e emitido há menos de 10 anos) ou com o passaporte válido.

export interface CountryInfo {
  name: string;
  flag: string;
  currency: string; // código ISO
  currencyName: string;
  symbol: string;
  /** quantas unidades da moeda local valem R$ 1 (referência; o jogo varia todo dia) */
  perBrl: number;
  /** custo de vida comparado ao Brasil (refeições e gastos do dia a dia) */
  costLevel: number;
  /** dica curta para o torcedor */
  tip: string;
}

export const COUNTRIES: Record<string, CountryInfo> = {
  Brasil: { name: 'Brasil', flag: '🇧🇷', currency: 'BRL', currencyName: 'real', symbol: 'R$', perBrl: 1, costLevel: 1, tip: '' },
  Argentina: { name: 'Argentina', flag: '🇦🇷', currency: 'ARS', currencyName: 'peso argentino', symbol: '$', perBrl: 270, costLevel: 0.95, tip: 'Leve o RG novo ou o passaporte. Cartão com IOF ou dinheiro trocado em casa de câmbio.' },
  Uruguai: { name: 'Uruguai', flag: '🇺🇾', currency: 'UYU', currencyName: 'peso uruguaio', symbol: '$U', perBrl: 7.4, costLevel: 1.3, tip: 'País caro: o chivito e o ingresso pesam no bolso.' },
  Chile: { name: 'Chile', flag: '🇨🇱', currency: 'CLP', currencyName: 'peso chileno', symbol: '$', perBrl: 175, costLevel: 1.15, tip: 'Santiago fica ao pé da Cordilheira: leve casaco à noite.' },
  Paraguai: { name: 'Paraguai', flag: '🇵🇾', currency: 'PYG', currencyName: 'guarani', symbol: '₲', perBrl: 1300, costLevel: 0.75, tip: 'Dá para ir de ônibus pelo Paraná. A Conmebol fica em Luque, ao lado de Assunção.' },
  Colômbia: { name: 'Colômbia', flag: '🇨🇴', currency: 'COP', currencyName: 'peso colombiano', symbol: '$', perBrl: 700, costLevel: 0.8, tip: 'Bogotá fica a 2.640 m: chegue um dia antes e beba água.' },
  Peru: { name: 'Peru', flag: '🇵🇪', currency: 'PEN', currencyName: 'sol', symbol: 'S/', perBrl: 0.63, costLevel: 0.9, tip: 'Lima é ao nível do mar; o ceviche é obrigatório.' },
  Equador: { name: 'Equador', flag: '🇪🇨', currency: 'USD', currencyName: 'dólar americano', symbol: 'US$', perBrl: 0.19, costLevel: 0.95, tip: 'Usa o dólar. Quito fica a 2.850 m de altitude.' },
  Bolívia: { name: 'Bolívia', flag: '🇧🇴', currency: 'BOB', currencyName: 'boliviano', symbol: 'Bs', perBrl: 1.3, costLevel: 0.6, tip: 'La Paz fica a 3.640 m: o soroche (mal da altitude) cansa até quem só assiste.' },
};

export const countryOf = (name: string): CountryInfo => COUNTRIES[name] ?? COUNTRIES.Brasil;

/** IOF em compras no cartão no exterior (alíquota de 2025). */
export const IOF_CARD = 0.035;

/** Documentos: taxa e prazos (valores reais aproximados; prazo simulado). */
export const PASSPORT_FEE = 257.25;
export const PASSPORT_DAYS = 10;
export const PASSPORT_YEARS = 10;
export const RG_FEE = 0; // 1ª via da Carteira de Identidade Nacional (CIN) é gratuita
export const RG_DAYS = 7;
export const RG_TRAVEL_YEARS = 10;
