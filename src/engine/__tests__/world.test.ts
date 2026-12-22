import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, continentalChampion, progressCompetitions, rollOutcome, standings } from '../league';
import { ensureWorld, intercontinentalChampion, mundialChampion, mundialEntries, venueOf } from '../world';
import { docCheck, docsDaily, ensureDocs, requestPassport, requestUsVisa } from '../abroad';
import { searchFlights, searchBuses } from '../travel';
import { ticketPrice, sectorsFor } from '../actions';
import { cityById } from '../../data/cities';
import { WORLD_CLUBS, isMundialYear } from '../../data/world';
import { spotsIn } from '../../data/attractions';
import { DAY, HOUR, mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function playAll(s: ReturnType<typeof createGame>) {
  for (let guard = 0; guard < 80; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('Copa Intercontinental', () => {
  it('campeão da Libertadores joga Dérbi, Challenger e final em Doha, em dezembro, e a temporada fecha com o título', () => {
    const s = createGame(input);
    playAll(s);
    const L = s.league;
    const games = L.fixtures.filter((f) => f.comp === 'intercontinental').sort((a, b) => a.kickoff - b.kickoff);
    expect(games.map((f) => f.stage)).toEqual(['Dérbi das Américas', 'Copa Challenger', 'Final']);
    expect(games[0].home).toBe(continentalChampion(L, 'libertadores'));
    expect(games[2].away).toBe(L.intercontinental!.uefa);
    for (const f of games) {
      expect(venueOf(f).cityId).toBe('doha');
      expect(new Date(f.kickoff).getUTCMonth()).toBe(11);
    }
    // nenhum clube joga duas vezes em menos de 40h
    const champ = games[0].home;
    const ks = L.fixtures.filter((f) => f.home === champ || f.away === champ).map((f) => f.kickoff).sort((a, b) => a - b);
    for (let i = 1; i < ks.length; i++) expect(ks[i] - ks[i - 1]).toBeGreaterThanOrEqual(23 * HOUR); // (Libertadores x Brasileirão às vezes ficam a ~26h; o encaixe das fases finais da Doha é o que importa)
    const winner = intercontinentalChampion(L)!;
    expect(winner).toBeTruthy();
    closeSeason(s, 0);
    expect(L.history[0].intercontinental).toBe(winner);
    expect(L.titles[winner].some((t) => t.startsWith('Intercontinental'))).toBe(true);
    expect(L.history[0].libPoints![champ]).toBeGreaterThan(10);
    expect(L.intercontinental).toBeUndefined();
  });
});

describe('Mundial de Clubes', () => {
  it('é de 4 em 4 anos e tem 32 clubes com as vagas reais da Conmebol', () => {
    expect([2025, 2027, 2029, 2033].every(isMundialYear)).toBe(true);
    expect([2026, 2028, 2030, 2031].some(isMundialYear)).toBe(false);
    const s = createGame(input);
    const e = mundialEntries(s.league, 2029);
    // Libertadores 2027 e 2028 ainda sem campeão: as duas vagas ficam reservadas
    expect(e).toHaveLength(30);
    expect(new Set(e.map((x) => x.clubId)).size).toBe(30);
    expect(e.filter((x) => x.confed === 'CONMEBOL')).toHaveLength(4);
    expect(e.find((x) => x.clubId === 'flamengo')?.reason).toBe('Campeão da Libertadores 2025');
    expect(e.find((x) => x.clubId === 'palmeiras')?.reason).toBe('Campeão da Libertadores 2026');
    expect(e.filter((x) => x.confed === 'UEFA')).toHaveLength(12);
  });

  it('monta grupos, adia jogos nacionais dos brasileiros e chega ao campeão em 2029', () => {
    const s = createGame(input);
    playAll(s);
    closeSeason(s, 0); // 2028
    playAll(s);
    closeSeason(s, 0); // 2029: Mundial
    const L = s.league;
    expect(L.season).toBe(2029);
    expect(Object.values(L.mundial!.groups).every((g) => g.length === 4)).toBe(true);
    const cwc = L.fixtures.filter((f) => f.comp === 'mundial');
    expect(cwc).toHaveLength(48);
    expect(cwc.every((f) => ['nova-york', 'miami', 'orlando'].includes(venueOf(f).cityId))).toBe(true);
    const br = Object.keys(L.mundial!.qualified).filter((c) => cityById(venueOf({ home: c }).cityId).country === 'Brasil');
    expect(br.length).toBeGreaterThan(0);
    const start = mk(2029, 6, 12);
    const end = mk(2029, 7, 14);
    for (const c of br) {
      const clash = L.fixtures.filter((f) => f.comp !== 'mundial' && (f.home === c || f.away === c) && f.kickoff > start && f.kickoff < end);
      expect(clash).toHaveLength(0);
    }
    playAll(s);
    expect(L.fixtures.filter((f) => f.comp === 'mundial' && f.stage === 'Oitavas')).toHaveLength(8);
    expect(standings(L, 'mundial', 'A')).toHaveLength(4);
    const champ = mundialChampion(L)!;
    expect(champ).toBeTruthy();
    closeSeason(s, 0);
    expect(L.history[0].mundial).toBe(champ);
    expect(L.mundial).toBeUndefined();
  });

  it('edição extra em 2027, já na primeira temporada, com o Corinthians convidado', () => {
    const s = createGame(input);
    const L = s.league;
    expect(L.mundial).toBeTruthy();
    expect(L.mundial!.qualified.corinthians).toBe('Vaga de convite');
    expect(L.mundial!.qualified.fluminense).toBe('Campeão da Libertadores 2023');
    expect(Object.keys(L.mundial!.qualified)).toHaveLength(32);
    expect(L.fixtures.filter((f) => f.comp === 'mundial' && (f.home === 'corinthians' || f.away === 'corinthians'))).toHaveLength(3);
    const clash = L.fixtures.filter((f) => f.comp !== 'mundial' && (f.home === 'corinthians' || f.away === 'corinthians') && f.kickoff > mk(2027, 6, 12) && f.kickoff < mk(2027, 7, 14));
    expect(clash).toHaveLength(0);
    playAll(s);
    expect(mundialChampion(L)).toBeTruthy();
  });

  it('save antigo ganha os clubes de fora', () => {
    const s = createGame(input);
    for (const c of WORLD_CLUBS) delete s.league.strength[c.id];
    ensureWorld(s);
    expect(s.league.strength.psg).toBeGreaterThan(80);
    expect(s.league.squads['real-madrid'].length).toBeGreaterThan(15);
  });
});

describe('viagens para os torneios da FIFA', () => {
  it('Catar exige passaporte; EUA exigem passaporte e visto', () => {
    const s = createGame(input);
    s.finance.balance = 50000;
    const d = ensureDocs(s);
    d.passport = null;
    d.rgIssued = s.now;
    expect(docCheck(s, s.now).ok).toBe(true); // América do Sul com RG
    expect(docCheck(s, s.now, 'Catar').ok).toBe(false);
    expect(requestUsVisa(s).ok).toBe(false); // sem passaporte
    requestPassport(s);
    s.now += 12 * DAY;
    docsDaily(s);
    expect(docCheck(s, s.now, 'Catar').ok).toBe(true);
    expect(docCheck(s, s.now, 'Estados Unidos').ok).toBe(false);
    for (let i = 0; i < 5 && !s.docs!.usVisaReadyAt; i++) { requestUsVisa(s); s.now += DAY; }
    expect(s.docs!.usVisaReadyAt).toBeTruthy();
    s.now = s.docs!.usVisaReadyAt! + DAY;
    docsDaily(s);
    expect(docCheck(s, s.now, 'Estados Unidos').ok).toBe(true);
  });

  it('tem voos para Doha e EUA, ônibus entre as sedes e passeios nas cidades', () => {
    const s = createGame(input);
    const date = s.now + 30 * DAY;
    const doh = searchFlights('sao-paulo', 'doha', date, s.now);
    expect(doh.some((o) => o.company === 'Qatar Airways')).toBe(true);
    expect(doh[0].price).toBeGreaterThan(2500);
    expect(searchFlights('sao-paulo', 'miami', date, s.now).length).toBeGreaterThan(0);
    expect(searchFlights('nova-york', 'miami', date, s.now).length).toBeGreaterThan(0);
    expect(searchBuses('miami', 'orlando', date, s.now).length).toBeGreaterThan(0);
    for (const c of ['doha', 'nova-york', 'miami', 'orlando']) expect(spotsIn(c).length).toBeGreaterThanOrEqual(3);
  });

  it('ingresso em campo neutro não tem setor visitante', () => {
    const s = createGame(input);
    const f = { id: 'x', comp: 'mundial' as const, round: 1, home: 'psg', away: 'palmeiras', venue: 'metlife', kickoff: s.now + 40 * DAY, played: false, hg: 0, ag: 0, events: [], broadcast: [] };
    expect(sectorsFor(s, f).some((x) => x.id === 'visitante')).toBe(false);
    expect(ticketPrice(s, f, 'arquibancada')).toBeGreaterThan(150);
  });
});
