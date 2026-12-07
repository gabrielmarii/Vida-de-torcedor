import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk, HOUR } from '../time';
import { spotById } from '../../data/attractions';
import { cityById } from '../../data/cities';
import { DREAM_SETS, DREAM_STADIUMS, dreamById } from '../../data/dreamStadiums';
import { VENUES } from '../../data/world';
import { ALL_CLUBS } from '../../data/clubs';
import { ACHIEVEMENTS } from '../../data/progression';
import { dreamCounts, dreamEstimate, dreamPoints, dreamStatus, ensureDream, nextDream, prioritizeWish, toggleWish, dreamSync } from '../dream';
import { visitNow } from '../tourism';
import { voyageOnStadium } from '../voyage';
import { airplaneMode, batteryPct, phoneAlerts, phoneBadges } from '../phoneHome';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
function fresh(): GameState {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 50_000;
  s.rng = 4321;
  return s;
}

describe('Estádio dos sonhos: dados', () => {
  it('ids únicos, cidades e passeios existem, e cada estádio é de uma cidade do passeio', () => {
    expect(new Set(DREAM_STADIUMS.map((d) => d.id)).size).toBe(DREAM_STADIUMS.length);
    for (const d of DREAM_STADIUMS) {
      expect(cityById(d.cityId), d.id).toBeTruthy();
      const sp = spotById(d.spotId);
      expect(sp, `${d.id} → ${d.spotId}`).toBeTruthy();
      expect(sp!.cityId, d.id).toBe(d.cityId);
      expect(d.venues.length).toBeGreaterThan(0);
    }
  });
  it('coleções e conquistas existem', () => {
    for (const set of DREAM_SETS) {
      expect(DREAM_STADIUMS.some((d) => d.sets.includes(set.id)), set.id).toBe(true);
      expect(ACHIEVEMENTS.some((a) => a.id === `sonho-set-${set.id}`), set.id).toBe(true);
    }
    for (const d of DREAM_STADIUMS) for (const x of d.sets) expect(DREAM_SETS.some((s) => s.id === x)).toBe(true);
  });
  it('nomes de jogo batem com estádios de clubes ou sedes do jogo (quando existem)', () => {
    const names = new Set([...ALL_CLUBS.map((c) => c.stadium), ...Object.values(VENUES).map((v) => v.stadium)]);
    for (const id of ['maracana', 'neo-quimica', 'morumbis', 'allianz', 'mineirao', 'beira-rio', 'vila-belmiro', 'castelao', 'mane-garrincha', 'metlife', 'hard-rock']) {
      expect(dreamById(id)!.venues.some((v) => names.has(v)), id).toBe(true);
    }
  });
});

describe('Estádio dos sonhos: motor', () => {
  it('desejar, priorizar e remover', () => {
    const s = fresh();
    expect(toggleWish(s, 'maracana').ok).toBe(true);
    expect(toggleWish(s, 'bernabeu').ok).toBe(true);
    expect(ensureDream(s).wishes).toEqual(['maracana', 'bernabeu']);
    expect(prioritizeWish(s, 'bernabeu').ok).toBe(true);
    expect(nextDream(s)!.id).toBe('bernabeu');
    expect(toggleWish(s, 'bernabeu').ok).toBe(true);
    expect(ensureDream(s).wishes).toEqual(['maracana']);
    expect(toggleWish(s, 'nao-existe').ok).toBe(false);
  });

  it('assistir a um jogo carimba o selo, tira dos desejos e dá XP', () => {
    const s = fresh();
    dreamSync(s); // semeia
    toggleWish(s, 'neo-quimica');
    const xp = s.fan.xp;
    voyageOnStadium(s, { home: 'corinthians', hg: 2, ag: 0 }, 'V');
    expect(dreamSync(s)).toBe(1);
    const st = ensureDream(s);
    expect(st.stamps['neo-quimica'].how).toBe('jogo');
    expect(st.wishes).toEqual([]);
    expect(s.fan.xp).toBeGreaterThan(xp);
    expect(s.achievements['sonho-1']).toBeTruthy();
    expect(s.phone.gallery.some((m) => m.title.includes('Neo Química'))).toBe(true);
    expect(dreamSync(s)).toBe(0); // não repete
    expect(toggleWish(s, 'neo-quimica').ok).toBe(false);
  });

  it('fazer o tour carimba (visitNow) e mostra no Passaporte/contagem', () => {
    const s = fresh();
    dreamSync(s);
    s.now = Math.floor(s.now / (24 * HOUR)) * 24 * HOUR + 10 * HOUR + 24 * HOUR;
    const res = visitNow(s, 'sao-paulo:allianz');
    expect(res.ok, res.msg).toBe(true);
    expect(ensureDream(s).stamps.allianz?.how).toBe('passeio');
    const c = dreamCounts(s);
    expect(c.done).toBe(1);
    expect(dreamPoints(s)).toBe(dreamById('allianz')!.tier * 10);
  });

  it('save antigo: primeira sincronização carimba o histórico sem recompensa', () => {
    const s = fresh();
    delete s.dream;
    voyageOnStadium(s, { home: 'corinthians', hg: 1, ag: 1 }, 'E');
    const xp = s.fan.xp;
    const galery = s.phone.gallery.length;
    expect(dreamSync(s)).toBe(1);
    expect(s.fan.xp - xp).toBe(60); // só a conquista retroativa, sem XP do selo nem foto
    expect(s.phone.gallery.length).toBe(galery);
    expect(ensureDream(s).stamps['neo-quimica']).toBeTruthy();
  });

  it('coleção completa dá conquista e quadro na estante', () => {
    const s = fresh();
    dreamSync(s);
    const d = ensureDream(s);
    for (const x of DREAM_STADIUMS.filter((y) => y.sets.includes('capitais') && y.id !== 'neo-quimica')) d.stamps[x.id] = { t: s.now, how: 'jogo' };
    expect(s.achievements['sonho-set-capitais']).toBeUndefined();
    voyageOnStadium(s, { home: 'corinthians', hg: 0, ag: 0 }, 'E');
    dreamSync(s);
    expect(s.achievements['sonho-set-capitais']).toBeTruthy();
    expect(s.inventory.some((i) => i.name.includes('Casas dos gigantes'))).toBe(true);
  });

  it('situação e estimativa: perto, bate e volta, documento e custo', () => {
    const s = fresh();
    const sp = dreamStatus(s, dreamById('morumbis')!);
    expect(sp.km).toBeLessThan(60);
    expect(sp.stamp).toBeNull();
    const ex = dreamStatus(s, dreamById('bernabeu')!);
    expect(ex.doc).toBeTruthy();
    expect(dreamStatus(s, dreamById('vila-belmiro')!).dayTrip).toBe(true);
    const est = dreamEstimate(s, dreamById('mineirao')!);
    expect(est.total).toBeGreaterThan(300);
    expect(['aviao', 'onibus', 'carro']).toContain(est.go);
  });

  it('estádio de outra cidade exige estar lá para visitar', () => {
    const s = fresh();
    expect(visitNow(s, dreamById('mineirao')!.spotId).ok).toBe(false);
  });
});

describe('Meu telefone: avisos, selos e bateria', () => {
  it('save novo gera avisos coerentes e selos numéricos', () => {
    const s = fresh();
    const a = phoneAlerts(s, 8);
    expect(a.length).toBeLessThanOrEqual(8);
    for (const x of a) expect(['resenha', 'fotorcida', 'galeria', 'banco', 'carteira', 'socio', 'agenda', 'viagens', 'estadios', 'rango', 'saude', 'noticias', 'notas']).toContain(x.app);
    expect(typeof phoneBadges(s)).toBe('object');
  });

  it('fatura próxima, fome e saldo baixo viram aviso (urgentes primeiro)', () => {
    const s = fresh();
    s.finance.invoices.push({ id: 'i1', closedAt: s.now - 5 * HOUR, due: s.now + 24 * HOUR, amount: 900, paid: 0, status: 'fechada' });
    s.needs.satiety = 10;
    s.finance.balance = 40;
    const a = phoneAlerts(s, 10);
    expect(a.some((x) => x.id === 'fatura' && x.app === 'banco')).toBe(true);
    expect(a.some((x) => x.id === 'fome' && x.app === 'rango')).toBe(true);
    expect(a.some((x) => x.id === 'saldo')).toBe(true);
    expect(a[0].tone).toBe('bad');
    expect(phoneBadges(s).banco).toBe(1);
  });

  it('desejo com jogo do seu time vira aviso', () => {
    const s = fresh();
    toggleWish(s, 'neo-quimica');
    const f = s.league.fixtures.find((x) => !x.played && x.home === 'corinthians' && x.kickoff > s.now);
    expect(f).toBeTruthy();
    expect(phoneAlerts(s, 10).some((x) => x.app === 'estadios')).toBe(true);
  });

  it('bateria de madrugada carrega e à tarde fica entre 8 e 100; avião só em voo', () => {
    const s = fresh();
    s.now = Math.floor(s.now / (24 * HOUR)) * 24 * HOUR + 2 * HOUR;
    expect(batteryPct(s).charging).toBe(true);
    s.now += 14 * HOUR;
    const b = batteryPct(s);
    expect(b.charging).toBe(false);
    expect(b.pct).toBeGreaterThanOrEqual(8);
    expect(b.pct).toBeLessThanOrEqual(100);
    expect(airplaneMode(s)).toBe(false);
  });
});
