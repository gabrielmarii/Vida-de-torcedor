import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { netWorth } from '../finance';
import { LUX_EXPS, LUX_ITEMS, LUX_PROJECTS } from '../../data/luxury';
import { buyItem, doExperience, ensureLuxury, luxuryMonthly, sellItem, startProject, stopProject, tierOf } from '../luxury';
import { DAY } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const rich = (n: number) => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = n; return s; };

describe('alto padrão', () => {
  it('catálogo consistente', () => {
    expect(new Set(LUX_ITEMS.map((i) => i.id)).size).toBe(LUX_ITEMS.length);
    expect(new Set(LUX_EXPS.map((i) => i.id)).size).toBe(LUX_EXPS.length);
    expect(LUX_PROJECTS.length).toBeGreaterThan(2);
  });
  it('faixas por patrimônio travam a vitrine', () => {
    const s = rich(2_000_000);
    expect(tierOf(s)).toBe(1);
    expect(buyItem(s, 'jatinho').ok).toBe(false);
    expect(buyItem(s, 'rel-classico').ok).toBe(true);
    const poor = rich(50_000);
    expect(buyItem(poor, 'rel-classico').ok).toBe(false);
  });
  it('compra entra no patrimônio, vende com deságio, único não repete', () => {
    const s = rich(10_000_000);
    const nw = netWorth(s);
    expect(buyItem(s, 'camarote').ok).toBe(true);
    expect(buyItem(s, 'camarote').ok).toBe(false);
    expect(s.achievements['luxo-camarote']).toBeTruthy();
    expect(netWorth(s)).toBeGreaterThan(nw - 5_500_000 - 1);
    const id = ensureLuxury(s).items[0].id;
    const bal = s.finance.balance;
    expect(sellItem(s, id).ok).toBe(true);
    expect(s.finance.balance).toBeGreaterThan(bal);
  });
  it('manutenção mensal, valorização e retomada por falta de pagamento', () => {
    const s = rich(10_000_000);
    buyItem(s, 'lancha');
    const l = ensureLuxury(s);
    const v0 = l.items[0].value;
    const b0 = s.finance.balance;
    luxuryMonthly(s);
    expect(s.finance.balance).toBeLessThan(b0);
    expect(l.items[0].value).toBeLessThan(v0);
    s.finance.balance = 0; s.finance.cardLimit = 0;
    luxuryMonthly(s); luxuryMonthly(s); luxuryMonthly(s);
    expect(l.items.length).toBe(0);
  });
  it('experiências têm recarga e geram memória', () => {
    const s = rich(5_000_000);
    expect(doExperience(s, 'jantar-chef').ok).toBe(true);
    expect(doExperience(s, 'jantar-chef').ok).toBe(false);
    expect(s.memories.some((m) => m.key.startsWith('luxo-exp:jantar-chef'))).toBe(true);
    s.now += 11 * DAY;
    expect(doExperience(s, 'jantar-chef').ok).toBe(true);
    expect(doExperience(s, 'show-estadio').ok).toBe(false);
  });
  it('projetos cobram todo mês e fecham sem verba', () => {
    const s = rich(40_000_000);
    expect(startProject(s, 'fundacao').ok).toBe(true);
    const l = ensureLuxury(s);
    luxuryMonthly(s);
    expect(l.projects[0].months).toBe(1);
    s.finance.balance = 0; s.finance.cardLimit = 0;
    luxuryMonthly(s); luxuryMonthly(s);
    expect(l.projects.length).toBe(0);
    expect(stopProject(s, 'fundacao').ok).toBe(false);
  });
  it('um ano de simulação com bens não gera NaN', () => {
    const s = rich(300_000_000);
    buyItem(s, 'jatinho'); buyItem(s, 'iate'); startProject(s, 'escolinha');
    advance(s, 400 * DAY / 60_000);
    expect(Number.isFinite(netWorth(s))).toBe(true);
    expect(ensureLuxury(s).items.length).toBe(2);
  });
});
