import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { daySummary, forecastDay, forecastWeek, gearNeeded, seasonOf, weatherOf } from '../climate';
import { buyGear, climateDaily, ensureClimate, gearWorn, setOutfit, weatherAtStadium, weatherTravel } from '../climateLife';
import { DAY, mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

describe('clima e estações', () => {
  it('estação segue o hemisfério', () => {
    expect(seasonOf('sao-paulo', mk(2027, 1, 10)).id).toBe('verao');
    expect(seasonOf('sao-paulo', mk(2027, 7, 10)).id).toBe('inverno');
    expect(seasonOf('londres', mk(2027, 7, 10)).id).toBe('verao');
    expect(seasonOf('londres', mk(2027, 1, 10)).id).toBe('inverno');
    expect(seasonOf('manaus', mk(2027, 2, 10)).id).toBe('chuvas');
  });
  it('inverno é mais frio que verão e Curitiba mais fria que Fortaleza', () => {
    const avg = (c: string, m: number) => Array.from({ length: 28 }, (_, i) => daySummary(c, mk(2027, m, i + 1)).mean).reduce((a, b) => a + b, 0) / 28;
    expect(avg('sao-paulo', 7)).toBeLessThan(avg('sao-paulo', 1) - 3);
    expect(avg('curitiba', 7)).toBeLessThan(avg('fortaleza', 7) - 5);
    expect(avg('londres', 1)).toBeLessThan(avg('londres', 7) - 6);
  });
  it('chove mais no verão paulista que no inverno', () => {
    const rainy = (m: number) => Array.from({ length: 28 }, (_, i) => daySummary('sao-paulo', mk(2027, m, i + 1)).rainy).filter(Boolean).length;
    let a = 0, b = 0;
    for (let y = 0; y < 1; y++) { a += rainy(1) + rainy(2) + rainy(12); b += rainy(6) + rainy(7) + rainy(8); }
    expect(a).toBeGreaterThan(b);
  });
  it('é determinístico e a previsão erra mais quanto mais longe', () => {
    const now = mk(2027, 2, 1, 8);
    expect(weatherOf('rio', now)).toEqual(weatherOf('rio', now));
    expect(forecastWeek('rio', now)).toHaveLength(7);
    let near = 0, far = 0, n = 0;
    for (let i = 0; i < 80; i++) {
      const t = mk(2027, 1, 1) + i * DAY;
      const hit = (ahead: number) => { const f = forecastDay('sao-paulo', t, t + ahead * DAY); return (f.rainPct >= 50) === daySummary('sao-paulo', t + ahead * DAY).rainy ? 1 : 0; };
      near += hit(0); far += hit(7); n++;
    }
    expect(near / n).toBeGreaterThan(far / n);
  });
  it('pede capa na chuva e casaco no frio', () => {
    let rainDay = 0, coldDay = 0;
    for (let i = 0; i < 200 && !(rainDay && coldDay); i++) {
      const t = mk(2027, 1, 1) + i * DAY;
      if (!rainDay && daySummary('sao-paulo', t).rainy) rainDay = t;
      if (!coldDay && daySummary('londres', t).min <= 3) coldDay = t;
    }
    expect(gearNeeded('sao-paulo', rainDay + 12 * 3600_000)).toContain('capa');
    expect(gearNeeded('londres', coldDay)).toContain('casaco');
  });
  it('comprar, vestir e sentir o efeito', () => {
    const s = createGame(input);
    s.finance.balance = 1000;
    expect(buyGear(s, 'capa').ok).toBe(true);
    expect(buyGear(s, 'capa').ok).toBe(false);
    expect(gearWorn(s).capa).toBe(true);
    setOutfit(s, 'leve');
    expect(gearWorn(s).capa).toBe(false);
    expect(ensureClimate(s).outfit).toBe('leve');
  });
  it('temporal pode atrasar/cancelar voos e a rotina diária roda', () => {
    const s = createGame(input);
    let found = 0;
    for (let i = 0; i < 400 && !found; i++) {
      const t = mk(2027, 1, 1, 15) + i * DAY;
      if (weatherOf('sao-paulo', t).cond === 'tempestade') {
        found = 1;
        const outs = Array.from({ length: 40 }, () => weatherTravel(s, 'aviao', 'sao-paulo', 'sao-paulo', t));
        expect(outs.some((o) => o.delay > 0 || o.cancel)).toBe(true);
        s.now = t;
        weatherAtStadium(s, t, 'sao-paulo', false);
        climateDaily(s);
      }
    }
    expect(found).toBe(1);
  });
});
