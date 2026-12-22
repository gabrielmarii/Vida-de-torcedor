import { describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { mk } from '../time';
import { peek } from '../peek';
import { ensureBoteco } from '../boteco';
import { ensureFanLife } from '../fanLife';
import { ensureFood } from '../food';
import { ensureGarage, usedListings } from '../car';
import { ensureHealth } from '../health';
import { ensureHome } from '../housing';
import { adEstimate, ensureIncome, incomeBySource, sellableItems, ticketResaleOffer } from '../income';
import { monthlyBills, taxPreview } from '../finance';
import type { GameState } from '../types';

const game = () => createGame({
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
});

/** Tudo o que as telas leem de uma cópia do jogo. */
const reads: Record<string, (s: GameState) => unknown> = {
  boteco: ensureBoteco, torcedor: ensureFanLife, comida: ensureFood, garagem: ensureGarage, usados: usedListings, saude: ensureHealth,
  casa: ensureHome, renda: ensureIncome, rendaMes: incomeBySource, vendaveis: sellableItems, anuncios: adEstimate, contas: monthlyBills,
  ingressos: (s) => s.tickets.map((t) => ticketResaleOffer(s, t.id)),
  imposto: (s) => taxPreview(s, new Date(s.now).getUTCFullYear()),
};

describe('peek (cópia leve para as telas)', () => {
  it.each(Object.keys(reads))('%s: mesmo resultado da cópia inteira, sem mexer no jogo', (k) => {
    const g = game();
    const before = JSON.stringify(g);
    const light = reads[k](peek(g));
    expect(JSON.stringify(light)).toBe(JSON.stringify(reads[k](structuredClone(g))));
    expect(JSON.stringify(g)).toBe(before);
  });
});
