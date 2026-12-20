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
  /** fora da América do Sul: o RG não vale, só passaporte */
  passportOnly?: boolean;
  /** exige visto (hoje só os EUA) */
  visa?: 'EUA';
  /** como o texto se refere a estar no país ("na França", "em Portugal") */
  prep?: string;
}

export const COUNTRIES: Record<string, CountryInfo> = {
  Brasil: { name: 'Brasil', flag: '🇧🇷', currency: 'BRL', currencyName: 'real', symbol: 'R$', perBrl: 1, costLevel: 1, tip: '' },
  Argentina: { name: 'Argentina', flag: '🇦🇷', currency: 'ARS', currencyName: 'peso argentino', symbol: '$', perBrl: 270, costLevel: 0.95, tip: 'Leve o RG novo ou o passaporte. Cartão com IOF ou dinheiro trocado em casa de câmbio.' },
  Uruguai: { name: 'Uruguai', flag: '🇺🇾', currency: 'UYU', currencyName: 'peso uruguaio', symbol: '$U', perBrl: 7.4, costLevel: 1.3, tip: 'País caro: o chivito e o ingresso pesam no bolso.' },
  Chile: { name: 'Chile', flag: '🇨🇱', currency: 'CLP', currencyName: 'peso chileno', symbol: '$', perBrl: 175, costLevel: 1.15, tip: 'Santiago fica ao pé da Cordilheira: leve casaco à noite.' },
  Paraguai: { name: 'Paraguai', flag: '🇵🇾', currency: 'PYG', currencyName: 'guarani', symbol: '₲', perBrl: 1300, costLevel: 0.75, tip: 'Dá para ir de ônibus pelo Paraná. A Conmebol fica em Luque, ao lado de Assunção.' },
  Colômbia: { name: 'Colômbia', flag: '🇨🇴', currency: 'COP', currencyName: 'peso colombiano', symbol: '$', perBrl: 700, costLevel: 0.8, tip: 'Bogotá fica a 2.640 m: chegue um dia antes e beba água.' },
  Peru: { name: 'Peru', flag: '🇵🇪', currency: 'PEN', currencyName: 'sol', symbol: 'S/', perBrl: 0.63, costLevel: 0.9, tip: 'Lima é ao nível do mar; o ceviche é obrigatório. Cusco fica a 3.400 m: vá devagar no primeiro dia antes de subir a Machu Picchu.' },
  Equador: { name: 'Equador', flag: '🇪🇨', currency: 'USD', currencyName: 'dólar americano', symbol: 'US$', perBrl: 0.19, costLevel: 0.95, tip: 'Usa o dólar. Quito fica a 2.850 m de altitude.' },
  Bolívia: { name: 'Bolívia', flag: '🇧🇴', currency: 'BOB', currencyName: 'boliviano', symbol: 'Bs', perBrl: 1.3, costLevel: 0.6, tip: 'La Paz fica a 3.640 m: o soroche (mal da altitude) cansa até quem só assiste.' },
  // sedes dos torneios da FIFA: só com passaporte (e visto, nos EUA)
  Catar: { name: 'Catar', flag: '🇶🇦', currency: 'QAR', currencyName: 'rial catariano', symbol: 'QR', perBrl: 0.67, costLevel: 1.6, tip: 'Só com passaporte (brasileiro não precisa de visto). Fuso de +6h; álcool só em hotéis e áreas liberadas.', passportOnly: true },
  'Estados Unidos': { name: 'Estados Unidos', flag: '🇺🇸', currency: 'USD', currencyName: 'dólar americano', symbol: 'US$', perBrl: 0.185, costLevel: 2.1, tip: 'Exige passaporte e visto americano (B1/B2). Gorjeta de 18% a 20% é praxe em restaurantes.', passportOnly: true, visa: 'EUA' },
  // Imperdíveis do mundo: Europa e Dubai (passaporte; brasileiro não precisa de visto para turismo curto)
  Portugal: { name: 'Portugal', flag: '🇵🇹', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.5, tip: 'Só com passaporte (Espaço Schengen, até 90 dias). Seguro-viagem é obrigatório na Europa. O pastel de Belém é lei.', passportOnly: true, prep: 'em Portugal' },
  França: { name: 'França', flag: '🇫🇷', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 2, tip: 'Passaporte e seguro-viagem (Schengen). Compre o ingresso da Torre Eiffel e do Louvre com antecedência.', passportOnly: true, prep: 'na França' },
  Inglaterra: { name: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', currency: 'GBP', currencyName: 'libra esterlina', symbol: '£', perBrl: 0.135, costLevel: 2.3, tip: 'Passaporte e a autorização eletrônica (ETA) do Reino Unido, pedida pelo app antes de embarcar. Metrô (Tube) com cartão por aproximação.', passportOnly: true, prep: 'na Inglaterra' },
  Itália: { name: 'Itália', flag: '🇮🇹', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.8, tip: 'Passaporte e seguro-viagem (Schengen). No Coliseu e no Vaticano, ingresso com hora marcada evita horas de fila.', passportOnly: true, prep: 'na Itália' },
  Espanha: { name: 'Espanha', flag: '🇪🇸', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.7, tip: 'Passaporte e seguro-viagem (Schengen). Jantar antes das 21h é coisa de turista.', passportOnly: true, prep: 'na Espanha' },
  Holanda: { name: 'Holanda', flag: '🇳🇱', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.9, tip: 'Passaporte e seguro-viagem (Schengen). Aluguel de bicicleta é o meio de transporte; cuidado com as ciclovias.', passportOnly: true, prep: 'na Holanda' },
  Alemanha: { name: 'Alemanha', flag: '🇩🇪', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.7, tip: 'Passaporte e seguro-viagem (Schengen). Trens pontuais, cerveja no estádio e domingo com lojas fechadas.', passportOnly: true, prep: 'na Alemanha' },
  Áustria: { name: 'Áustria', flag: '🇦🇹', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.8, tip: 'Passaporte e seguro-viagem (Schengen). Café vienense, palácios e ópera.', passportOnly: true, prep: 'na Áustria' },
  Tchéquia: { name: 'Tchéquia', flag: '🇨🇿', currency: 'CZK', currencyName: 'coroa tcheca', symbol: 'Kč', perBrl: 4.1, costLevel: 1.1, tip: 'Passaporte e seguro-viagem (Schengen). A cerveja é mais barata que a água.', passportOnly: true, prep: 'na Tchéquia' },
  Bélgica: { name: 'Bélgica', flag: '🇧🇪', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.8, tip: 'Passaporte e seguro-viagem (Schengen). Waffles, chocolate, batata frita e cerveja trapista.', passportOnly: true, prep: 'na Bélgica' },
  'Emirados Árabes': { name: 'Emirados Árabes', flag: '🇦🇪', currency: 'AED', currencyName: 'dirham', symbol: 'AED', perBrl: 0.68, costLevel: 2, tip: 'Passaporte; brasileiro recebe o visto de turista na chegada. Fuso de +7h e calor de 45 °C no verão.', passportOnly: true, prep: 'nos Emirados Árabes' },
  // sedes de jogos de Champions e de seleções
  Escócia: { name: 'Escócia', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', currency: 'GBP', currencyName: 'libra esterlina', symbol: '£', perBrl: 0.135, costLevel: 2.1, tip: 'Passaporte e a autorização eletrônica (ETA) do Reino Unido. Chove em qualquer estação: leve capa.', passportOnly: true, prep: 'na Escócia' },
  Mônaco: { name: 'Mônaco', flag: '🇲🇨', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 2.6, tip: 'Passaporte e seguro-viagem. Tudo é caro: muita gente dorme em Nice e vai de trem.', passportOnly: true, prep: 'em Mônaco' },
  Turquia: { name: 'Turquia', flag: '🇹🇷', currency: 'TRY', currencyName: 'lira turca', symbol: '₺', perBrl: 6.5, costLevel: 1.0, tip: 'Só com passaporte (brasileiro não precisa de visto para turismo curto). Estádio de Istambul é um dos mais barulhentos do mundo.', passportOnly: true, prep: 'na Turquia' },
  Marrocos: { name: 'Marrocos', flag: '🇲🇦', currency: 'MAD', currencyName: 'dirham marroquino', symbol: 'DH', perBrl: 1.9, costLevel: 0.9, tip: 'Só com passaporte (sem visto para brasileiro, até 90 dias). Negocie o preço do táxi antes de entrar.', passportOnly: true, prep: 'no Marrocos' },
  'Arábia Saudita': { name: 'Arábia Saudita', flag: '🇸🇦', currency: 'SAR', currencyName: 'riyal saudita', symbol: 'SR', perBrl: 0.72, costLevel: 1.4, tip: 'Passaporte e visto eletrônico de turista (pedido online). Calor forte: jogos à noite.', passportOnly: true, prep: 'na Arábia Saudita' },
  Grécia: { name: 'Grécia', flag: '🇬🇷', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.4, tip: 'Passaporte e seguro-viagem (Schengen). Atenas lota em dia de clássico: compre ingresso com antecedência.' },
  Noruega: { name: 'Noruega', flag: '🇳🇴', currency: 'NOK', currencyName: 'coroa norueguesa', symbol: 'kr', perBrl: 1.9, costLevel: 2.6, tip: 'Passaporte e seguro-viagem (Schengen). País caro: planeje o orçamento do jogo.' },
  Eslováquia: { name: 'Eslováquia', flag: '🇸🇰', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.2, tip: 'Passaporte e seguro-viagem (Schengen). Bratislava fica a uma hora de Viena.' },
  Ucrânia: { name: 'Ucrânia', flag: '🇺🇦', currency: 'UAH', currencyName: 'hryvnia', symbol: '₴', perBrl: 7.6, costLevel: 0.9, tip: 'Atenção: confira as recomendações de segurança antes de qualquer viagem.' },
  Azerbaijão: { name: 'Azerbaijão', flag: '🇦🇿', currency: 'AZN', currencyName: 'manat', symbol: '₼', perBrl: 0.3, costLevel: 1.1, tip: 'Passaporte e e-visa. Baku tem a cidade velha e jogos de Champions.' },
  Chipre: { name: 'Chipre', flag: '🇨🇾', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.4, tip: 'Passaporte; clima quente o ano todo. Larnaca e Pafos têm aeroporto.' },
  Armênia: { name: 'Armênia', flag: '🇦🇲', currency: 'AMD', currencyName: 'dram', symbol: '֏', perBrl: 72, costLevel: 0.9, tip: 'Passaporte. Erevan é uma capital tranquila e barata.' },
  Eslovênia: { name: 'Eslovênia', flag: '🇸🇮', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.3, tip: 'Passaporte e seguro-viagem (Schengen). Celje fica a uma hora de Liubliana.' },
  Polônia: { name: 'Polônia', flag: '🇵🇱', currency: 'PLN', currencyName: 'zloty', symbol: 'zł', perBrl: 0.7, costLevel: 1.0, tip: 'Passaporte e seguro-viagem (Schengen). Torcida polonesa é das mais barulhentas.' },
  Israel: { name: 'Israel', flag: '🇮🇱', currency: 'ILS', currencyName: 'shekel', symbol: '₪', perBrl: 0.65, costLevel: 2.0, tip: 'Passaporte; confira as orientações de segurança antes de viajar.' },
  Croácia: { name: 'Croácia', flag: '🇭🇷', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.4, tip: 'Passaporte e seguro-viagem (Schengen). Zagreb e Split têm torcidas históricas.' },
  Bulgária: { name: 'Bulgária', flag: '🇧🇬', currency: 'BGN', currencyName: 'lev', symbol: 'лв', perBrl: 0.31, costLevel: 1.0, tip: 'Passaporte. Sófia é barata e tem clássicos pegados.' },
  Hungria: { name: 'Hungria', flag: '🇭🇺', currency: 'HUF', currencyName: 'florim', symbol: 'Ft', perBrl: 62, costLevel: 1.2, tip: 'Passaporte e seguro-viagem (Schengen). Budapeste tem banhos termais ótimos pós-jogo.' },
  Dinamarca: { name: 'Dinamarca', flag: '🇩🇰', currency: 'DKK', currencyName: 'coroa dinamarquesa', symbol: 'kr', perBrl: 1.2, costLevel: 2.3, tip: 'Passaporte e seguro-viagem (Schengen). Copenhague: vá de bicicleta.' },
  Bósnia: { name: 'Bósnia', flag: '🇧🇦', currency: 'BAM', currencyName: 'marco conversível', symbol: 'KM', perBrl: 0.31, costLevel: 0.8, tip: 'Passaporte. País barato; confira a rota terrestre.' },
  Suíça: { name: 'Suíça', flag: '🇨🇭', currency: 'CHF', currencyName: 'franco suíço', symbol: 'CHF', perBrl: 0.15, costLevel: 2.8, tip: 'Passaporte e seguro-viagem (Schengen). Tudo é caro, mas é tudo pontual.' },
  Sérvia: { name: 'Sérvia', flag: '🇷🇸', currency: 'RSD', currencyName: 'dinar', symbol: 'din', perBrl: 17.5, costLevel: 0.9, tip: 'Passaporte. Belgrado tem o clássico mais quente da região.' },
  Finlândia: { name: 'Finlândia', flag: '🇫🇮', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 2.0, tip: 'Passaporte e seguro-viagem (Schengen). Frio forte no inverno.' },
  Romênia: { name: 'Romênia', flag: '🇷🇴', currency: 'RON', currencyName: 'leu', symbol: 'lei', perBrl: 0.8, costLevel: 0.9, tip: 'Passaporte. Craiova e Bucareste têm torcidas fervorosas.' },
  Letônia: { name: 'Letônia', flag: '🇱🇻', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.2, tip: 'Passaporte e seguro-viagem (Schengen). Riga tem cidade velha linda.' },
  Cazaquistão: { name: 'Cazaquistão', flag: '🇰🇿', currency: 'KZT', currencyName: 'tenge', symbol: '₸', perBrl: 90, costLevel: 1.0, tip: 'Passaporte; brasileiro tem entrada facilitada. Voo longo, leve casaco.' },
  Suécia: { name: 'Suécia', flag: '🇸🇪', currency: 'SEK', currencyName: 'coroa sueca', symbol: 'kr', perBrl: 1.9, costLevel: 2.0, tip: 'Passaporte e seguro-viagem (Schengen). Poucos voos para o sul do país.' },
  Andorra: { name: 'Andorra', flag: '🇦🇩', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.7, tip: 'Passaporte. Sem aeroporto grande: o voo é para Barcelona ou Toulouse.' },
  Albânia: { name: 'Albânia', flag: '🇦🇱', currency: 'ALL', currencyName: 'lek', symbol: 'L', perBrl: 17, costLevel: 0.8, tip: 'Passaporte. Tirana é barata e a costa albanesa vale o passeio.' },
  Lituânia: { name: 'Lituânia', flag: '🇱🇹', currency: 'EUR', currencyName: 'euro', symbol: '€', perBrl: 0.16, costLevel: 1.2, tip: 'Passaporte e seguro-viagem (Schengen). Kaunas fica a uma hora de Vilnius.' },
  Geórgia: { name: 'Geórgia', flag: '🇬🇪', currency: 'GEL', currencyName: 'lari', symbol: '₾', perBrl: 0.5, costLevel: 0.9, tip: 'Passaporte. Tbilisi tem vinho, banhos e pouca fila.' },
  Gibraltar: { name: 'Gibraltar', flag: '🇬🇮', currency: 'GIP', currencyName: 'libra de Gibraltar', symbol: '£', perBrl: 0.135, costLevel: 1.8, tip: 'Passaporte. O aeroporto fica colado à fronteira com a Espanha.' },
  Austrália: { name: 'Austrália', flag: '🇦🇺', currency: 'AUD', currencyName: 'dólar australiano', symbol: 'A$', perBrl: 0.29, costLevel: 2.2, tip: 'Passaporte e autorização eletrônica (ETA). Voo longo e fuso de +13h.', passportOnly: true, prep: 'na Austrália' },
};

/** Países do Espaço Schengen que o jogo usa (sem fila de fronteira entre eles). */
export const SCHENGEN = ['Grécia', 'Noruega', 'Eslováquia', 'Eslovênia', 'Polônia', 'Croácia', 'Hungria', 'Dinamarca', 'Suíça', 'Finlândia', 'Letônia', 'Suécia', 'Lituânia', 'Portugal', 'Espanha', 'França', 'Itália', 'Holanda', 'Alemanha', 'Áustria', 'Tchéquia', 'Bélgica'];
export const schengenPair = (a: string, b: string) => SCHENGEN.includes(a) && SCHENGEN.includes(b);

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

/** Visto americano (B1/B2): taxa MRV real (US$ 185); espera de entrevista e validade são do jogo. */
export const US_VISA_FEE_USD = 185;
export const US_VISA_DAYS = 45;
export const US_VISA_YEARS = 10;
