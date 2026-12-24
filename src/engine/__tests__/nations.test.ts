import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, compLabel, ofComp, progressCompetitions, rollOutcome } from '../league';
import { braOf, cupChampion, cupRun, groupTable, nationsPackageDraft, nationsPackageOk, nationsUpcoming } from '../nations';
import { BRA_F, BRA_M, CUP_ORDER, EDITIONS, LAST_CUP_YEAR, NATION_CLUBS, cupTheme, editionOf, isNationId } from '../../data/nations';
import { selHosts } from '../seletivas';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { tvScoreKind } from '../tvScore';
import { hasAnthem } from '../../audio/soundtrack';
import { backdropIdFor } from '../../data/compBackdrop';
import { finalThemeId } from '../finalDay';
import { clubTitles } from '../titles';
import { estimateEuro } from '../eurotrip';
import { venueOf } from '../world';
import { DAY, mk } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function playAll(s: GameState) {
  for (let guard = 0; guard < 80; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('Copas de seleções', () => {
  it('seleções são clubes achados por id, fora das listas de times do jogador', () => {
    expect(clubById(BRA_M).name).toBe('Brasil');
    expect(clubById(BRA_F).name).toContain('Brasil');
    expect(NATION_CLUBS.every((c) => isNationId(c.id))).toBe(true);
    expect(NATION_CLUBS.every((c) => !!cityById(c.cityId))).toBe(true);
    expect(new Set(NATION_CLUBS.map((c) => c.id)).size).toBe(NATION_CLUBS.length);
  });

  it('toda edição tem os times certos (grupos de 4) e os estádios existem', () => {
    for (const ed of EDITIONS) {
      expect(ed.teams.length, `${ed.title}: times`).toBe(ed.groups * 4);
      expect(new Set(ed.teams).size, `${ed.title}: repetidos`).toBe(ed.teams.length);
      const gender = ed.cup === 'copa-feminina' || ed.cup === 'olimp-f' ? 'f' : 'm';
      for (const c of ed.teams) expect(NATION_CLUBS.some((n) => n.id === `sel-${c.toLowerCase()}${gender === 'f' ? '-f' : ''}`), `${ed.title}: ${c}`).toBe(true);
      for (const v of [...ed.venues, ed.finalVenue]) expect(cityById(venueOf({ home: '', venue: v }).cityId), v).toBeTruthy();
      expect(ed.ko[ed.ko.length - 1].stage).toBe('Final');
    }
  });

  it('100 temporadas: toda copa segue no seu intervalo até 2126, com sede e título do ano certo', () => {
    const every: Partial<Record<string, number>> = { 'copa-ouro': 2, 'mundial-sub20': 2, 'mundial-sub17': 1 };
    for (const cup of CUP_ORDER) {
      const years = EDITIONS.filter((e) => e.cup === cup && e.year >= 2034).map((e) => e.year).sort((a, b) => a - b);
      expect(new Set(years).size, cup).toBe(years.length);
      for (let i = 1; i < years.length; i++) expect(years[i] - years[i - 1], `${cup} ${years[i]}`).toBe(every[cup] ?? 4);
      expect(LAST_CUP_YEAR - years[years.length - 1], cup).toBeLessThan(every[cup] ?? 4);
    }
    for (const e of EDITIONS.filter((x) => x.year > 2034)) {
      expect(e.title).toContain(String(e.year));
      expect([e.real, e.finalReal, e.draw]).toEqual([false, false, undefined]);
    }
    expect(editionOf('olimp-m', 2036)!.title).toBe('Olimpíadas 2036 • futebol masculino');
    expect(editionOf('copa-feminina', 2035)!.host).toBe('Brasil (sede simulada)');
    expect(selHosts('elim-europa', 2038)).toEqual(['ESP', 'POR']); // quem sedia a Copa já entra classificado
  });

  it('2027: Copa do Mundo Feminina no Brasil, 24/06 a 25/07, sorteio e jogos do Brasil na TV', () => {
    const s = createGame(input);
    const L = s.league;
    const games = L.fixtures.filter((f) => f.comp === 'selecoes' && f.cup === 'copa-feminina');
    expect(games).toHaveLength(48);
    const first = Math.min(...games.map((f) => f.kickoff));
    expect(new Date(first).toISOString().slice(0, 10)).toBe('2027-06-24');
    expect(Object.keys(L.nations!['copa-feminina']!.groups)).toHaveLength(8);
    for (const g of Object.values(L.nations!['copa-feminina']!.groups)) expect(g).toHaveLength(4);
    const bra = games.filter((f) => f.home === BRA_F || f.away === BRA_F);
    expect(bra).toHaveLength(3);
    expect(bra.every((f) => s.tvPicks?.includes(f.id))).toBe(true);
    expect(bra.every((f) => f.broadcast.includes('Globo'))).toBe(true);
    // ninguém joga duas vezes no mesmo dia
    for (const t of L.nations!['copa-feminina']!.teams) {
      const days = games.filter((f) => f.home === t || f.away === t).map((f) => Math.floor(f.kickoff / DAY));
      expect(new Set(days).size).toBe(3);
    }
    // sedes brasileiras
    expect(games.every((f) => cityById(venueOf(f).cityId).country === 'Brasil')).toBe(true);
    // não mexe no calendário do seu clube
    expect(games.some((f) => f.home === 'corinthians' || f.away === 'corinthians')).toBe(false);
    expect(compLabel(games[0])).toContain('Copa do Mundo Feminina');
    expect(ofComp(games[0])).toBe('da Copa do Mundo Feminina');
    expect(tvScoreKind(games[0])).toBe('selecao');
    expect(hasAnthem(games[0])).toBe(true);
    expect(backdropIdFor(games[0])).toBe('copa-feminina');
  });

  it('mata-mata completo da Feminina: 8 oitavas, 4 quartas, 2 semis, 3º lugar e final em 25/07 no Maracanã', () => {
    const s = createGame(input);
    playAll(s);
    const L = s.league;
    const count = (st: string) => L.fixtures.filter((f) => f.cup === 'copa-feminina' && f.stage === st).length;
    expect(['Oitavas', 'Quartas', 'Semifinal', 'Disputa do 3º lugar', 'Final'].map(count)).toEqual([8, 4, 2, 1, 1]);
    const fin = L.fixtures.find((f) => f.cup === 'copa-feminina' && f.stage === 'Final')!;
    expect(new Date(fin.kickoff).toISOString().slice(0, 10)).toBe('2027-07-25');
    expect(fin.venue).toBe('maracana');
    const champ = cupChampion(L, 'copa-feminina')!;
    expect(champ).toBeTruthy();
    expect(L.nations!['copa-feminina']!.teams).toContain(champ);
    expect(cupRun(L, 'copa-feminina', champ)).toMatch(/Campe/);
    // nenhuma oitava repete o confronto do grupo
    for (const f of L.fixtures.filter((x) => x.cup === 'copa-feminina' && x.stage === 'Oitavas')) {
      const g = (t: string) => Object.entries(L.nations!['copa-feminina']!.groups).find(([, v]) => v.includes(t))![0];
      expect(g(f.home)).not.toBe(g(f.away));
    }
    expect(groupTable(L, 'copa-feminina', 'A')).toHaveLength(4);
    expect(finalThemeId(s, fin)).toBe('copa-feminina');
  });

  it('Copa Africana, Copa Ouro e Mundiais de base 2027, e a Eurocopa 2028, rodam do sorteio ao campeão', () => {
    const s = createGame(input);
    playAll(s);
    const L = s.league;
    const total = (c: string) => L.fixtures.filter((f) => f.cup === c).length;
    expect(total('copa-africana')).toBe(36 + 8 + 4 + 2 + 1 + 1);
    expect(total('copa-ouro')).toBe(24 + 4 + 2 + 1 + 1);
    expect(total('mundial-sub20')).toBe(36 + 8 + 4 + 2 + 1 + 1);
    expect(total('mundial-sub17')).toBe(72 + 16 + 8 + 4 + 2 + 1 + 1);
    for (const c of ['copa-africana', 'copa-ouro', 'mundial-sub20', 'mundial-sub17'] as const) expect(cupChampion(L, c), c).toBeTruthy();
    expect(L.fixtures.filter((f) => f.cup === 'copa-africana').every((f) => ['Quênia', 'Tanzânia', 'Uganda'].includes(cityById(venueOf(f).cityId).country))).toBe(true);
    closeSeason(s, 0);
    expect(L.nationsHistory?.some((h) => h.cup === 'mundial-sub17' && h.year === 2027)).toBe(true);
    playAll(s);
    const euro = L.fixtures.filter((f) => f.cup === 'eurocopa');
    expect(euro).toHaveLength(36 + 8 + 4 + 2 + 1 + 1);
    expect(L.nations!['eurocopa']!.teams).toHaveLength(24);
    expect(L.nations!['eurocopa']!.teams).toEqual(expect.arrayContaining(['sel-eng', 'sel-sco', 'sel-wal', 'sel-irl']));
    const fin = euro.find((f) => f.stage === 'Final')!;
    expect(new Date(fin.kickoff).toISOString().slice(0, 10)).toBe('2028-07-09');
    expect(fin.venue).toBe('wembley');
    expect(cupChampion(L, 'eurocopa')).toBeTruthy();
  });

  it('virada de ano: título do Brasil vai para a Estante e a edição entra no histórico; 2028 traz Copa América e Olimpíadas', () => {
    const s = createGame(input);
    // força o Brasil campeão no 2027
    playAll(s);
    const L = s.league;
    const champ = cupChampion(L, 'copa-feminina')!;
    closeSeason(s, 0);
    expect(L.season).toBe(2028);
    const hist = L.nationsHistory!.find((h) => h.cup === 'copa-feminina' && h.year === 2027)!;
    expect(hist.champion).toBe(champ);
    expect(L.nations?.['copa-feminina']).toBeUndefined();
    if (champ === BRA_F) expect(clubTitles(s, BRA_F)[0].key).toBe('copa-feminina');
    const cups = ['copa-america', 'olimp-m', 'olimp-f'] as const;
    for (const c of cups) expect(L.nations![c]?.year).toBe(2028);
    // Olimpíadas: 12 times no masculino, 16 no feminino; finais no Rose Bowl em 28 e 29/07
    expect(L.fixtures.filter((f) => f.cup === 'olimp-m' && !f.stage)).toHaveLength(18);
    expect(L.fixtures.filter((f) => f.cup === 'olimp-f' && !f.stage)).toHaveLength(24);
    playAll(s);
    const finM = L.fixtures.find((f) => f.cup === 'olimp-m' && f.stage === 'Final')!;
    const finF = L.fixtures.find((f) => f.cup === 'olimp-f' && f.stage === 'Final')!;
    expect(new Date(finM.kickoff).toISOString().slice(0, 10)).toBe('2028-07-28');
    expect(new Date(finF.kickoff).toISOString().slice(0, 10)).toBe('2028-07-29');
    expect(finM.venue).toBe('rose-bowl');
    expect(L.fixtures.filter((f) => f.cup === 'olimp-m' && f.stage === 'Quartas')).toHaveLength(4);
    expect(L.fixtures.filter((f) => f.cup === 'copa-america' && f.stage === 'Quartas')).toHaveLength(4);
    expect(cupTheme('olimp-f')).toBe('olimpiadas');
    expect(ofComp(finM)).toBe('das Olimpíadas');
  });

  it('2030: Copa do Mundo de 48 seleções, 104 jogos, 12 grupos, dezesseis-avos; final em 21/07', () => {
    const s = createGame(input);
    for (let y = 2027; y < 2030; y++) { playAll(s); closeSeason(s, 0); }
    expect(s.league.season).toBe(2030);
    const L = s.league;
    expect(editionOf('copa-mundo', 2030)).toBeTruthy();
    expect(L.fixtures.filter((f) => f.cup === 'copa-mundo' && !f.stage)).toHaveLength(72);
    playAll(s);
    const count = (st: string) => L.fixtures.filter((f) => f.cup === 'copa-mundo' && f.stage === st).length;
    expect(['Dezesseis-avos', 'Oitavas', 'Quartas', 'Semifinal', 'Disputa do 3º lugar', 'Final'].map(count)).toEqual([16, 8, 4, 2, 1, 1]);
    const fin = L.fixtures.find((f) => f.cup === 'copa-mundo' && f.stage === 'Final')!;
    expect(new Date(fin.kickoff).toISOString().slice(0, 10)).toBe('2030-07-21');
    expect(braOf('copa-mundo')).toBe(BRA_M);
    expect(cupChampion(L, 'copa-mundo')).toBeTruthy();
  });

  it('pacote de viagem só para jogo fora do Brasil; a Eurotrip lista o jogo e fecha a conta', () => {
    const s = createGame(input);
    playAll(s);
    closeSeason(s, 0); // 2028
    const L = s.league;
    s.now = mk(2028, 7, 1);
    const f = nationsUpcoming(L, 'olimp-m', s.now).find((x) => venueOf(x).cityId === 'los-angeles' || venueOf(x).cityId === 'nova-york')!;
    expect(f).toBeTruthy();
    expect(nationsPackageOk(s, f)).toBe(true);
    const est = estimateEuro(s, nationsPackageDraft(s, f));
    expect(est.matches.some((m) => m.key === `sel-${f.id}`)).toBe(true);
    expect(est.total).toBeGreaterThan(0);
  });
});
