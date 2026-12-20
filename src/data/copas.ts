// Copas nacionais da Europa (FA Cup, Copa do Rei, Coppa Italia, DFB-Pokal, Copa da França, Taça de Portugal) e a
// Supercopa da Espanha 2027. Formato, fases, datas e sedes das finais seguem o regulamento oficial 2026/27
// (FA, RFEF, Lega Serie A, DFB, FFF e FPF). O jogo começa cada copa na fase em que os clubes grandes entram;
// os cruzamentos já sorteados na vida real são os reais (data/copasSeason.ts, gerado por script), os demais são
// sorteados pelo jogo. Clubes das divisões inferiores aparecem como convidados (data/copasClubs.ts).

import type { EuroCupId, EuroLeagueId } from './euro';

export interface CupStage {
  /** clubes que disputam a fase (2 = final) */
  size: number;
  name: string;
  /** dias oficiais [ano, mês, dia]; fase de ida e volta: [ida, volta] */
  days: [number, number, number][];
  /** horários locais [h, min] */
  slots: [number, number][];
  legs?: 2;
  /** campo neutro (id em VENUES); 'neutro-pt' sorteia entre as sedes neutras da Taça */
  venue?: string;
}

export interface CupSpec {
  id: EuroCupId;
  league: EuroLeagueId;
  /** fuso dos horários: Reino Unido/Portugal ou Europa Central */
  tz: 'uk' | 'cet';
  /** chaveamento fixo (Coppa Italia): o vencedor do confronto n enfrenta o do n+1 */
  fixed?: boolean;
  stages: CupStage[];
  /** vagas por regulamento */
  rule: string;
}

const A: [number, number][] = [[12, 30], [15, 0], [17, 30]];
const N: [number, number][] = [[21, 0]];

export const CUP_SPECS: Record<EuroCupId, CupSpec> = {
  'fa-cup': {
    id: 'fa-cup', league: 'premier', tz: 'uk', rule: 'O campeão joga a Europa League. Sem jogo de volta e sem replay no jogo.',
    stages: [
      { size: 64, name: '3ª fase', days: [[2027, 1, 9], [2027, 1, 10]], slots: A },
      { size: 32, name: '4ª fase', days: [[2027, 2, 13], [2027, 2, 14]], slots: A },
      { size: 16, name: '5ª fase', days: [[2027, 3, 6], [2027, 3, 7]], slots: A },
      { size: 8, name: 'Quartas', days: [[2027, 4, 3], [2027, 4, 4]], slots: A },
      { size: 4, name: 'Semifinal', days: [[2027, 4, 24], [2027, 4, 25]], slots: [[17, 15], [16, 30]], venue: 'wembley' },
      { size: 2, name: 'Final', days: [[2027, 5, 22]], slots: [[17, 15]], venue: 'wembley' },
    ],
  },
  'copa-rey': {
    id: 'copa-rey', league: 'laliga', tz: 'cet', rule: 'O campeão joga a Europa League. Semifinal em ida e volta; final única em La Cartuja (Sevilha).',
    stages: [
      { size: 16, name: 'Oitavas', days: [[2027, 1, 6]], slots: N },
      { size: 8, name: 'Quartas', days: [[2027, 1, 13], [2027, 1, 14]], slots: N },
      { size: 4, name: 'Semifinal', days: [[2027, 2, 10], [2027, 3, 3]], slots: N, legs: 2 },
      { size: 2, name: 'Final', days: [[2027, 4, 24]], slots: N, venue: 'cartuja' },
    ],
  },
  coppa: {
    id: 'coppa', league: 'calcio', tz: 'cet', fixed: true, rule: 'O campeão joga a Europa League. Chave fixa; semifinal em ida e volta; final no Olímpico de Roma.',
    stages: [
      { size: 16, name: 'Oitavas', days: [[2027, 1, 12], [2027, 1, 13], [2027, 1, 26]], slots: N },
      { size: 8, name: 'Quartas', days: [[2027, 2, 3], [2027, 2, 10]], slots: N },
      { size: 4, name: 'Semifinal', days: [[2027, 3, 3], [2027, 3, 21]], slots: N, legs: 2 },
      { size: 2, name: 'Final', days: [[2027, 5, 19]], slots: N, venue: 'olimpico' },
    ],
  },
  'dfb-pokal': {
    id: 'dfb-pokal', league: 'bundesliga', tz: 'cet', rule: 'O campeão joga a Europa League. Jogo único em todas as fases; final no Olympiastadion de Berlim.',
    stages: [
      { size: 16, name: 'Oitavas', days: [[2026, 12, 1], [2026, 12, 2]], slots: [[18, 0], [20, 45]] },
      { size: 8, name: 'Quartas', days: [[2027, 2, 2], [2027, 2, 3], [2027, 2, 9], [2027, 2, 10]], slots: [[18, 0], [20, 45]] },
      { size: 4, name: 'Semifinal', days: [[2027, 4, 20], [2027, 4, 21]], slots: [[20, 45]] },
      { size: 2, name: 'Final', days: [[2027, 5, 29]], slots: [[20, 0]], venue: 'olympiastadion-berlim' },
    ],
  },
  coupe: {
    id: 'coupe', league: 'ligue1', tz: 'cet', rule: 'O campeão joga a Europa League. Os clubes da Ligue 1 entram na fase de 64 clubes; final no Stade de France.',
    stages: [
      { size: 64, name: '32 avos', days: [[2026, 12, 19], [2026, 12, 20]], slots: [[15, 0], [18, 0], [20, 45]] },
      { size: 32, name: '16 avos', days: [[2027, 1, 9], [2027, 1, 10]], slots: [[15, 0], [18, 0], [20, 45]] },
      { size: 16, name: 'Oitavas', days: [[2027, 2, 3], [2027, 2, 4]], slots: [[18, 0], [21, 0]] },
      { size: 8, name: 'Quartas', days: [[2027, 3, 3], [2027, 3, 4]], slots: N },
      { size: 4, name: 'Semifinal', days: [[2027, 4, 21], [2027, 4, 22]], slots: N },
      { size: 2, name: 'Final', days: [[2027, 5, 15]], slots: N, venue: 'stade-de-france' },
    ],
  },
  taca: {
    id: 'taca', league: 'liga-pt', tz: 'uk', rule: 'O campeão joga a Europa League. Semifinal em jogo único e campo neutro (22 e 23/mai); final no Jamor (30/mai).',
    stages: [
      { size: 8, name: 'Quartas', days: [[2026, 10, 27], [2026, 10, 28], [2026, 10, 29]], slots: [[19, 45], [20, 15]] },
      { size: 4, name: 'Semifinal', days: [[2027, 5, 22], [2027, 5, 23]], slots: [[19, 45]], venue: 'neutro-pt' },
      { size: 2, name: 'Final', days: [[2027, 5, 30]], slots: [[17, 15]], venue: 'jamor' },
    ],
  },
};

/** Sedes neutras da semifinal da Taça (sorteio do jogo: a FPF ainda não definiu). */
export const TACA_NEUTRAL = ['coimbra', 'dragao', 'estadio-da-luz'];

/** Supercopa da Espanha 2027 (Istambul, 2 a 6/fev): semifinais e final nos estádios divulgados pela RFEF. */
export const SUPERCOPA_ESP_2027 = {
  semis: [
    { home: 'barcelona', away: 'atletico-madrid', day: [2027, 2, 2] as [number, number, number], venue: 'saracoglu' },
    { home: 'real-sociedad', away: 'real-madrid', day: [2027, 2, 3] as [number, number, number], venue: 'besiktas-park' },
  ],
  final: { day: [2027, 2, 6] as [number, number, number], venue: 'rams-park' },
  hm: [20, 0] as [number, number],
};
