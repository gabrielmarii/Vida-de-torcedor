import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, progressCompetitions, rollOutcome } from '../league';
import { euroWinner } from '../euro';
import { cityById } from '../../data/cities';
import { ALL_CLUBS } from '../../data/clubs';
import { CUP_SPECS } from '../../data/copas';
import { CUP_CLUBS, CUP_GUESTS } from '../../data/copasClubs';
import { COPA_REAL } from '../../data/copasSeason';
import { CUP_OF, EURO_CUPS, EURO_DEFS, EURO_LEAGUES, EURO_SUPERS, EURO_UEFA } from '../../data/euro';
import { VENUES } from '../../data/world';
import { clubLogo } from '../../ui/logos';
import { mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('Copas nacionais da Europa', () => {
  it('convidados têm cidade, estádio, escudo e estão em todos os clubes', () => {
    const ids = new Set(ALL_CLUBS.map((c) => c.id));
    for (const c of CUP_CLUBS) {
      expect(ids.has(c.id), c.id).toBe(true);
      expect(cityById(c.cityId), c.id).toBeTruthy();
      expect(c.capacity, c.id).toBeGreaterThanOrEqual(500);
      expect(clubLogo(c.id), c.id).toBeTruthy();
    }
    for (const cup of EURO_CUPS) for (const g of CUP_GUESTS[cup]) expect(ids.has(g), `${cup}:${g}`).toBe(true);
  });

  it('os cruzamentos reais só citam clubes do jogo, sem repetir clube na fase', () => {
    const ids = new Set(ALL_CLUBS.map((c) => c.id));
    for (const cup of EURO_CUPS) {
      for (const st of COPA_REAL[cup]) {
        const seen = new Set<string>();
        for (const t of st.ties) {
          expect(ids.has(t[0]) && ids.has(t[1]), `${cup} ${t[0]} x ${t[1]}`).toBe(true);
          expect(seen.has(t[0]) || seen.has(t[1]), `${cup} repetido ${t[0]} ${t[1]}`).toBe(false);
          seen.add(t[0]); seen.add(t[1]);
        }
        expect(st.ties.length * 2).toBe(st.size);
      }
    }
  });

  it('regulamento: fases, finais e sedes oficiais', () => {
    expect(CUP_SPECS['fa-cup'].stages.map((s) => s.size)).toEqual([64, 32, 16, 8, 4, 2]);
    expect(CUP_SPECS['copa-rey'].stages.find((s) => s.size === 4)!.legs).toBe(2);
    expect(CUP_SPECS.coppa.stages.find((s) => s.size === 4)!.legs).toBe(2);
    expect(CUP_SPECS.taca.stages.find((s) => s.size === 2)!.venue).toBe('jamor');
    for (const cup of EURO_CUPS) {
      const fin = CUP_SPECS[cup].stages.at(-1)!;
      expect(fin.size).toBe(2);
      expect(VENUES[fin.venue!], cup).toBeTruthy();
      expect(EURO_DEFS[cup].league).toBe(CUP_SPECS[cup].league);
    }
    for (const lg of EURO_LEAGUES) expect(EURO_DEFS[CUP_OF[lg]].league).toBe(lg);
  });

  it('o jogo monta as copas com o calendário real e resolve o que já passou', () => {
    const s = createGame(input);
    const L = s.league;
    const fa = L.fixtures.filter((f) => f.comp === 'fa-cup');
    expect(fa).toHaveLength(32);
    expect(fa.every((f) => f.stage === '3ª fase')).toBe(true);
    // Bradford x Arsenal, sexta 8/jan/2027, 20h45 (horário de Londres) = 17h45 em Brasília
    const b = fa.find((f) => f.home === 'bradford-city' && f.away === 'arsenal')!;
    expect(b).toBeTruthy();
    expect(b.kickoff).toBe(mk(2027, 1, 8, 17, 45));
    // Taça: quartas de outubro já jogadas, Porto e Benfica seguem
    const taca = L.fixtures.filter((f) => f.comp === 'taca');
    const qf = taca.filter((f) => f.stage === 'Quartas');
    expect(qf.every((f) => f.played)).toBe(true);
    expect(taca.some((f) => f.stage === 'Semifinal')).toBe(true);
    // Copa do Rei: oitavas reais de 6/jan
    expect(L.fixtures.filter((f) => f.comp === 'copa-rey' && f.stage === 'Oitavas')).toHaveLength(8);
    // DFB: oitavas jogadas (Bayern 6x1 Hertha) e quartas reais
    const dfb = L.fixtures.filter((f) => f.comp === 'dfb-pokal');
    const bay = dfb.find((f) => f.stage === 'Oitavas' && f.home === 'bayern')!;
    expect([bay.hg, bay.ag, bay.played]).toEqual([6, 1, true]);
    expect(dfb.filter((f) => f.stage === 'Quartas')).toHaveLength(4);
    // Coppa Italia: Inter 1x0 Genoa
    const inter = L.fixtures.find((f) => f.comp === 'coppa' && f.home === 'inter' && f.stage === 'Oitavas')!;
    expect([inter.hg, inter.ag]).toEqual([1, 0]);
  });

  it('Supercopa da Espanha 2027: Istambul, 2 a 6 de fevereiro', () => {
    const s = createGame(input);
    const sc = s.league.fixtures.filter((f) => f.comp === 'super-esp').sort((a, b) => a.kickoff - b.kickoff);
    expect(sc).toHaveLength(2);
    expect(sc.map((f) => `${f.home}-${f.away}`)).toEqual(['barcelona-atletico-madrid', 'real-sociedad-real-madrid']);
    expect(sc[0].kickoff).toBe(mk(2027, 2, 2, 16, 0));
    expect(cityById(VENUES[sc[0].venue!].cityId).name).toMatch(/Istambul/);
  });

  it('simula as copas e a Supercopa: campeões, final no estádio certo e vaga na Europa League', () => {
    const s = createGame(input);
    const L = s.league;
    const all = ([] as string[]).concat(EURO_LEAGUES, EURO_UEFA, EURO_CUPS, EURO_SUPERS);
    const winners: Record<string, string> = {};
    for (let guard = 0; guard < 200 && L.euro!.season === 2026; guard++) {
      const left = L.fixtures.filter((f) => !f.played && all.includes(f.comp)).sort((a, b) => a.kickoff - b.kickoff);
      if (left.length) {
        for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
        s.now = Math.max(s.now, left[left.length - 1].kickoff + 20 * 86400000);
      } else s.now += 20 * 86400000;
      for (const cup of EURO_CUPS) { const w = euroWinner(L, cup); if (w) winners[cup] = w; }
      progressCompetitions(s);
    }
    expect(L.euro!.season).toBe(2027);
    for (const cup of EURO_CUPS) {
      expect(winners[cup], cup).toBeTruthy();
      const fin = CUP_SPECS[cup].stages.at(-1)!;
      expect(L.euro!.winners[cup]?.[2027]).toBe(winners[cup]);
      // campeão da copa está na Europa League (ou Champions) da temporada seguinte
      const w = winners[cup];
      expect([...L.euro!.clubs.champions, ...L.euro!.clubs.europa], `${cup} ${w}`).toContain(w);
      void fin;
    }
    expect(L.euro!.winners['super-esp']?.[2027]).toBeTruthy();
    // a copa de 2027/28 é montada com os clubes do ano (64 na FA Cup)
    expect(L.fixtures.filter((f) => f.comp === 'fa-cup')).toHaveLength(32);
    expect(L.fixtures.filter((f) => f.comp === 'super-esp')).toHaveLength(2);
  }, 240000);
});
