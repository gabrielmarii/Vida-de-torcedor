// Eurotrip: roteiros prontos, fuso, moeda e clubes europeus com jogos.
// Cidades, clubes e estádios são reais; datas, preços e adversários dos
// jogos são SIMULADOS pelo jogo.

export interface EuroCity {
  id: string;
  /** diferença de horário para Brasília (horas à frente) */
  tz: number;
  blurb: string;
}

export const EURO_CITIES: EuroCity[] = [
  { id: 'lisboa', tz: 3, blurb: 'Pastel de nata, elétrico 28 e o fado.' },
  { id: 'porto', tz: 3, blurb: 'Vinho do Porto, Ribeira e a francesinha.' },
  { id: 'madri', tz: 4, blurb: 'Bernabéu, Prado e tapas de madrugada.' },
  { id: 'barcelona-esp', tz: 4, blurb: 'Gaudí, Camp Nou e praia.' },
  { id: 'paris', tz: 4, blurb: 'Torre Eiffel, Louvre e o Parc des Princes.' },
  { id: 'londres', tz: 3, blurb: 'Wembley, pubs e Premier League.' },
  { id: 'manchester', tz: 3, blurb: 'Old Trafford, Etihad e o museu do futebol.' },
  { id: 'amsterda', tz: 4, blurb: 'Canais, bicicletas e o Ajax.' },
  { id: 'bruxelas', tz: 4, blurb: 'Grand-Place, waffles e chocolate.' },
  { id: 'berlim', tz: 4, blurb: 'Muro, Portão de Brandemburgo e história.' },
  { id: 'munique', tz: 4, blurb: 'Allianz Arena, Marienplatz e cerveja.' },
  { id: 'praga', tz: 4, blurb: 'Ponte Carlos, castelo e cerveja barata.' },
  { id: 'viena', tz: 4, blurb: 'Palácios, ópera e café com Sachertorte.' },
  { id: 'milao', tz: 4, blurb: 'Duomo, moda e San Siro.' },
  { id: 'florenca', tz: 4, blurb: 'Renascimento, Uffizi e bistecca.' },
  { id: 'veneza', tz: 4, blurb: 'Gôndolas, canais e ilhas de vidro.' },
  { id: 'roma', tz: 4, blurb: 'Coliseu, Vaticano e carbonara.' },
];

export const euroCity = (id: string) => EURO_CITIES.find((c) => c.id === id);

export interface EuroPreset {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  stops: { cityId: string; nights: number }[];
}

export const EURO_PRESETS: EuroPreset[] = [
  { id: 'classica', name: 'Clássica de 14 dias', emoji: '🗼', desc: 'Lisboa, Madri, Barcelona, Paris e Londres: o roteiro dos sonhos.', stops: [{ cityId: 'lisboa', nights: 3 }, { cityId: 'madri', nights: 3 }, { cityId: 'barcelona-esp', nights: 3 }, { cityId: 'paris', nights: 3 }, { cityId: 'londres', nights: 2 }] },
  { id: 'futebol', name: 'Rota do futebol', emoji: '🏟️', desc: 'Bernabéu, Camp Nou, Allianz Arena, San Siro e Old Trafford.', stops: [{ cityId: 'madri', nights: 2 }, { cityId: 'barcelona-esp', nights: 2 }, { cityId: 'munique', nights: 2 }, { cityId: 'milao', nights: 2 }, { cityId: 'manchester', nights: 2 }] },
  { id: 'mediterraneo', name: 'Mediterrâneo', emoji: '🍝', desc: 'Barcelona, Florença, Veneza e Roma, com muito gelato.', stops: [{ cityId: 'barcelona-esp', nights: 3 }, { cityId: 'florenca', nights: 2 }, { cityId: 'veneza', nights: 2 }, { cityId: 'roma', nights: 3 }] },
  { id: 'centro', name: 'Centro-Europa', emoji: '🏰', desc: 'Berlim, Praga, Viena e Munique, de trem.', stops: [{ cityId: 'berlim', nights: 3 }, { cityId: 'praga', nights: 3 }, { cityId: 'viena', nights: 2 }, { cityId: 'munique', nights: 2 }] },
  { id: 'capitais', name: 'Capitais do Norte', emoji: '🚆', desc: 'Londres, Paris, Bruxelas e Amsterdã por Eurostar e trem.', stops: [{ cityId: 'londres', nights: 3 }, { cityId: 'paris', nights: 3 }, { cityId: 'bruxelas', nights: 1 }, { cityId: 'amsterda', nights: 2 }] },
  { id: 'iberica', name: 'Península Ibérica', emoji: '🥘', desc: 'Porto, Lisboa, Madri e Barcelona.', stops: [{ cityId: 'porto', nights: 2 }, { cityId: 'lisboa', nights: 3 }, { cityId: 'madri', nights: 3 }, { cityId: 'barcelona-esp', nights: 3 }] },
];

/** Clubes europeus (já cadastrados no jogo) que jogam em casa nas cidades da Eurotrip. */
export interface EuroClubInfo { clubId: string; cityId: string; stadium: string; /** ingresso médio em euros (ou libras) */ ticket: number; currency: 'EUR' | 'GBP' }
export const EURO_CLUBS: EuroClubInfo[] = [
  { clubId: 'real-madrid', cityId: 'madri', stadium: 'Santiago Bernabéu', ticket: 110, currency: 'EUR' },
  { clubId: 'atletico-madrid', cityId: 'madri', stadium: 'Metropolitano', ticket: 60, currency: 'EUR' },
  { clubId: 'barcelona', cityId: 'barcelona-esp', stadium: 'Spotify Camp Nou', ticket: 100, currency: 'EUR' },
  { clubId: 'bayern', cityId: 'munique', stadium: 'Allianz Arena', ticket: 90, currency: 'EUR' },
  { clubId: 'psg', cityId: 'paris', stadium: 'Parc des Princes', ticket: 85, currency: 'EUR' },
  { clubId: 'man-city', cityId: 'manchester', stadium: 'Etihad Stadium', ticket: 75, currency: 'GBP' },
  { clubId: 'arsenal', cityId: 'londres', stadium: 'Emirates Stadium', ticket: 80, currency: 'GBP' },
  { clubId: 'chelsea', cityId: 'londres', stadium: 'Stamford Bridge', ticket: 85, currency: 'GBP' },
  { clubId: 'inter', cityId: 'milao', stadium: 'San Siro', ticket: 75, currency: 'EUR' },
];
export const EURO_OPPONENTS = ['Juventus', 'Borussia Dortmund', 'Liverpool', 'Napoli', 'Sevilla', 'Valencia', 'Benfica', 'Ajax', 'Lyon', 'Roma', 'Tottenham', 'Leverkusen', 'Atalanta', 'Marseille', 'Villarreal'];

export const MAX_STOPS = 12;
export const MAX_NIGHTS = 14;
