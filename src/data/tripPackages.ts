// Pacotes de viagem prontos, vendidos por agências FICTÍCIAS do jogo.
// O pacote junta passagem + hospedagem + passeios (+ ingresso, nos de jogo)
// com desconto; comida e locomoção na cidade ficam por conta do torcedor.
import type { FoodStyle, LocalMode, StayChoice } from '../engine/tripPlanner';

export interface PackageTemplate {
  id: string;
  name: string;
  emoji: string;
  agency: string;
  desc: string;
  nights: number;
  go: 'auto' | 'aviao' | 'onibus';
  stay: StayChoice;
  food: FoodStyle;
  local: LocalMode | 'auto';
  rides: number;
  /** quantos passeios famosos entram */
  spots: number;
  /** ancorado num jogo do seu time fora de casa */
  game?: boolean;
  discount: number;
  /** só para destinos até essa distância de estrada */
  maxKm?: number;
}

export const AGENCIES = ['Arquibancada Turismo', 'Rota Boleira Viagens', 'Mochila & Chuteira', 'Bandeirão Tour'];

export const PACKAGE_TEMPLATES: PackageTemplate[] = [
  { id: 'jogo-fds', name: 'Fim de semana de jogo', emoji: '🏟️', agency: 'Arquibancada Turismo', desc: '2 noites de hotel, ida e volta e um passeio famoso. Chega na véspera do jogo.', nights: 2, go: 'auto', stay: 'hotel', food: 'medio', local: 'auto', rides: 3, spots: 1, game: true, discount: 0.1 },
  { id: 'bate-volta', name: 'Bate-volta do jogo', emoji: '🚌', agency: 'Bandeirão Tour', desc: 'Vai no dia do jogo e volta depois do apito. Sem hotel.', nights: 0, go: 'onibus', stay: 'hostel', food: 'economico', local: 'app', rides: 2, spots: 0, game: true, discount: 0.06, maxKm: 650 },
  { id: 'turismo-5', name: '5 dias de turismo', emoji: '🗺️', agency: 'Rota Boleira Viagens', desc: '4 noites de pousada e os 4 pontos mais famosos da cidade.', nights: 4, go: 'auto', stay: 'pousada', food: 'medio', local: 'auto', rides: 3, spots: 4, discount: 0.12 },
  { id: 'mochilao', name: 'Mochilão econômico', emoji: '🎒', agency: 'Mochila & Chuteira', desc: '5 noites de hostel, ônibus e muita caminhada.', nights: 5, go: 'onibus', stay: 'hostel', food: 'economico', local: 'onibus', rides: 3, spots: 3, discount: 0.08, maxKm: 1600 },
  { id: 'semana-ape', name: 'Semana de apartamento', emoji: '🏢', agency: 'Rota Boleira Viagens', desc: '7 noites de apartamento com cozinha: mercado e passeios no seu ritmo.', nights: 7, go: 'auto', stay: 'apartamento', food: 'cozinhar', local: 'auto', rides: 2, spots: 4, discount: 0.09 },
  { id: 'vip', name: 'Experiência VIP', emoji: '🥂', agency: 'Arquibancada Turismo', desc: '3 noites de hotel, avião, restaurantes e táxi/app.', nights: 3, go: 'aviao', stay: 'hotel', food: 'turistao', local: 'app', rides: 4, spots: 3, discount: 0.05 },
];
