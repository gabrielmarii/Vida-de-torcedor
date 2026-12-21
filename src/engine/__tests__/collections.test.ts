import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import {
  almanacChapter, authenticate, buyAlmanac, buyCol, claimMedals, colItems, colOffer, collectionsMonthly, ensureCollections, frameShirt, inspectOffer, openPack,
  readChapter, readMagazine, shirtOffers, tradeShirt, tradeStickers, tradeOptions, albumProgress,
} from '../collections';
import { buyShirt, nowYear, shirtsOf, wearShirt, shirtWorth } from '../shirts';
import { ALBUM_TOTAL } from '../../data/collections';
import { DAY } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const mk = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 1_000_000; return s; };
const pay = { type: 'saldo' } as const;

describe('coleções do torcedor', () => {
  it('compra bola, cachecol, revista, pôster e moeda; não repete; cobra', () => {
    const s = mk();
    const y = nowYear(s);
    const b = s.finance.balance;
    expect(buyCol(s, 'bola', 'brasileirao', y, pay).ok).toBe(true);
    expect(buyCol(s, 'bola', 'brasileirao', y, pay).ok).toBe(false);
    expect(buyCol(s, 'cachecol', 'corinthians', y, pay).ok).toBe(true);
    expect(buyCol(s, 'revista', 'palmeiras', 1999, pay).ok).toBe(true);
    expect(buyCol(s, 'poster', 'corinthians', 2012, pay).ok).toBe(true);
    expect(buyCol(s, 'moeda', 'copa-mundo', 2002, pay).ok).toBe(true);
    expect(buyCol(s, 'moeda', 'copa-mundo', 2003, pay).ok).toBe(false);
    expect(buyCol(s, 'medalha', 'x', y, pay).ok).toBe(false);
    expect(s.finance.balance).toBeLessThan(b);
    expect(colItems(s).length).toBeGreaterThanOrEqual(5);
    expect(colOffer(s, 'bola', 'copa-mundo', 2015).err).toBe('Essa edição não existe.');
  });
  it('revista só se lê uma vez; valorização mensal sobe peça rara', () => {
    const s = mk();
    buyCol(s, 'revista', 'corinthians', 1990, pay);
    const it = colItems(s).find((i) => i.col.kind === 'revista')!;
    expect(readMagazine(s, it.id).ok).toBe(true);
    expect(readMagazine(s, it.id).ok).toBe(false);
    const v = it.value;
    it.col.rarity = 'lendaria';
    collectionsMonthly(s);
    expect(s.inventory.find((i) => i.id === it.id)!.value).toBeGreaterThan(v);
  });
  it('figurinhas: pacote, repetidas, troca com amigo e álbum completo', () => {
    const s = mk();
    for (let i = 0; i < 6; i++) expect(openPack(s, pay).ok).toBe(true);
    const p = albumProgress(s);
    expect(p.have).toBeGreaterThan(0);
    // força situação de troca
    const c = ensureCollections(s);
    const person = s.people[0];
    const dup = p.list.find((d) => tradeOptions(s, person).give.some((x) => x.slot === d.slot)) ?? p.list.find((d) => d.n === 1)!;
    c.stickers[dup.slot] = 2;
    const opts = tradeOptions(s, person);
    if (opts.give.length && opts.want.length) {
      expect(tradeStickers(s, person.id, opts.give[0].slot, opts.want[0].slot).ok).toBe(true);
      expect(tradeStickers(s, person.id, opts.give[0].slot, opts.want[0].slot).ok).toBe(false); // 1 por dia
    }
    expect(tradeStickers(s, person.id, p.list[0].slot, p.list[1].slot).ok).toBe(false);
    for (const d of p.list) c.stickers[d.slot] = Math.max(1, c.stickers[d.slot] ?? 0);
    const bal = s.finance.balance;
    openPack(s, pay);
    expect(c.albums).toContain(p.year);
    expect(s.finance.balance).toBeGreaterThan(bal);
    expect(ALBUM_TOTAL).toBe(120);
    expect(c.medals).toContain('album');
    expect(colItems(s).some((i) => i.col.kind === 'medalha')).toBe(true);
  });
  it('medalhas são idempotentes', () => {
    const s = mk();
    s.inventory.push({ id: 'x', itemId: 'x', name: 'Ing', category: 'ingresso', acquiredAt: 0, note: '', displayed: false, value: 0, stub: {} as never });
    expect(claimMedals(s)).toContain('Estreia na arquibancada');
    expect(claimMedals(s)).toHaveLength(0);
  });
  it('quadro: emoldura autografada, bloqueia vestir, valoriza; comum não emoldura', () => {
    const s = mk();
    const y = nowYear(s);
    buyShirt(s, 'corinthians', y, 'autografada', 'M', pay);
    buyShirt(s, 'corinthians', y, 'titular', 'M', pay);
    const [aut, tit] = [shirtsOf(s).find((i) => i.shirt.kind === 'autografada')!, shirtsOf(s).find((i) => i.shirt.kind === 'titular')!];
    expect(frameShirt(s, tit.id, pay).ok).toBe(false);
    const w = shirtWorth(aut);
    expect(frameShirt(s, aut.id, pay).ok).toBe(true);
    expect(shirtWorth(aut)).toBeGreaterThan(w);
    expect(wearShirt(s, aut.id).ok).toBe(false);
  });
  it('troca de camisa: 3 ofertas, falsa vale quase nada até conferir', () => {
    const s = mk();
    const y = nowYear(s);
    buyShirt(s, 'corinthians', y, 'titular', 'M', pay);
    expect(shirtOffers(s)).toHaveLength(3);
    let fakeFound = false;
    for (let d = 0; d < 80 && !fakeFound; d++) {
      s.now += DAY;
      s.counters = { ...s.counters };
      const offers = shirtOffers(s);
      const f = offers.find((o) => o.fake);
      if (f) {
        fakeFound = true;
        if (!shirtsOf(s).length) buyShirt(s, 'corinthians', y, 'titular', 'M', pay);
        const give = shirtsOf(s)[0];
        expect(tradeShirt(s, f.key, give.id).ok).toBe(true);
        expect(tradeShirt(s, f.key, give.id).ok).toBe(false);
        const got = shirtsOf(s).find((i) => i.shirt.fake)!;
        expect(shirtWorth(got)).toBeLessThan(got.value * 0.2);
        expect(authenticate(s, got.id, pay).ok).toBe(true);
        expect(got.note.startsWith('FALSA')).toBe(true);
        expect(frameShirt(s, got.id, pay).ok).toBe(false);
      }
    }
    expect(fakeFound).toBe(true);
    const o = shirtOffers(s)[0];
    expect(inspectOffer(s, o.key).ok).toBe(true);
    expect(inspectOffer(s, o.key).ok).toBe(false);
  });
  it('almanaque: compra, capítulo por dia, memória ao completar', () => {
    const s = mk();
    expect(readChapter(s, 'corinthians', 0).ok).toBe(false);
    expect(buyAlmanac(s, 'corinthians', pay).ok).toBe(true);
    expect(buyAlmanac(s, 'corinthians', pay).ok).toBe(false);
    for (let i = 0; i < 5; i++) { expect(readChapter(s, 'corinthians', i).ok).toBe(true); s.now += DAY; }
    expect(s.memories?.some((m) => m.key === 'almanaque:corinthians')).toBe(true);
    expect(almanacChapter('corinthians', 0).lines[0]).toContain('1910');
  });
  it('save antigo sem coleções migra', () => {
    const s = mk();
    delete (s as { collections?: unknown }).collections;
    expect(ensureCollections(s).stickers).toEqual({});
  });
});
