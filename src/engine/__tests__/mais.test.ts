import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, progressCompetitions, rollOutcome, standings } from '../league';
import { ARG_IDS, URU_IDS, FEM_A1, FEM_LIB_FOREIGN } from '../../data/mais';
import { ALL_CLUBS, CLUBS, clubById } from '../../data/clubs';
import { VENUES } from '../../data/world';
import { cityById } from '../../data/cities';
import { searchFlights } from '../travel';
import { ticketPrice, buyTicket } from '../actions';
import { serializeGame } from '../../store/saves';
import { DEFAULT_FILTER, listOtherGames } from '../otherGames';
import { MAIS_DEFS, MAIS_IDS, argZones, ensureMais, femId, femLibClubs, femSquad, isMais, maisChampion, sub20Id } from '../mais';
import { compLabel } from '../league';
import { DAY, mk, startOfDay } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function playAll(s: ReturnType<typeof createGame>) {
  for (let guard = 0; guard < 60; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('Mais campeonatos: dados', () => {
  it('ids únicos, clubes com cidade, aeroporto e estádio', () => {
    const ids = ALL_CLUBS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ARG_IDS).toHaveLength(28);
    expect(URU_IDS).toHaveLength(16);
    for (const id of [...ARG_IDS, ...URU_IDS]) {
      const c = clubById(id);
      expect(c, id).toBeTruthy();
      expect(cityById(c.cityId), `${id} -> ${c.cityId}`).toBeTruthy();
      expect(cityById(c.cityId).airports.length, `${id} sem aeroporto`).toBeGreaterThan(0);
    }
    expect(clubById('boca').stadium).toBe('La Bombonera');
    expect(VENUES.centenario.stadium).toBe('Estadio Centenario');
    expect(VENUES['madre-de-ciudades'].cityId).toBe('santiago-del-estero');
  });
  it('equipes femininas e sub-20 existem para todos os participantes', () => {
    for (const id of [...FEM_A1, ...FEM_LIB_FOREIGN]) expect(clubById(femId(id)), id).toBeTruthy();
    for (const c of CLUBS) expect(clubById(sub20Id(c.id)), c.id).toBeTruthy();
    expect(clubById('corinthians-fem').name).toBe('Corinthians Feminino');
    expect(clubById('corinthians-fem').rivals).toContain('palmeiras-fem');
  });
  it('cidades argentinas novas têm voo do Brasil (conexão em Buenos Aires)', () => {
    const s = createGame(input);
    for (const id of ['rosario', 'cordoba-ar', 'mendoza', 'tucuman', 'santa-fe-ar', 'santiago-del-estero', 'buenos-aires', 'montevideu']) {
      expect(searchFlights('sao-paulo', id, s.now + 30 * DAY, s.now).length, id).toBeGreaterThan(0);
    }
  });
  it('Libertadores Feminina: 16 clubes, 4 do Brasil', () => {
    const l = femLibClubs();
    expect(l).toHaveLength(16);
    expect(new Set(l).size).toBe(16);
    expect(l.filter((c) => ['corinthians-fem', 'palmeiras-fem', 'sao-paulo-fem', 'cruzeiro-fem'].includes(c))).toHaveLength(4);
  });
  it('elenco feminino gerado na hora, estável e com 24 jogadoras', () => {
    const a = femSquad('corinthians-fem', 2027, 80);
    expect(a).toHaveLength(24);
    expect(femSquad('corinthians-fem', 2027, 80)).toBe(a);
    expect(new Set(a.map((p) => p.id)).size).toBe(24);
  });
});

describe('Mais campeonatos: calendário e temporada', () => {
  it('calendário inicial: jogos de cada competição e clássicos juntos', () => {
    const s = createGame(input);
    const L = s.league;
    const n = (c: string) => L.fixtures.filter((f) => f.comp === c).length;
    expect(n('fem-a1')).toBe(120);
    expect(n('sub20')).toBe(190);
    expect(n('fem-lib')).toBe(24);
    expect(n('argentina')).toBe(364);
    expect(n('uruguai')).toBe(240);
    expect(n('sub17')).toBe(190);
    expect(n('lib-sub20')).toBe(24);
    expect(n('copa-fem')).toBe(16);
    const half = (k: number) => (k * (k - 1)) / 2;
    const liga = { colombia: 16, chile: 16, paraguai: 12, mexico: 18, mls: 20, arabia: 18, holanda: 18, turquia: 18, japao: 20 } as const;
    for (const [c, k] of Object.entries(liga)) expect(n(c), c).toBe(half(k));
    const ids = L.fixtures.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(L.fixtures.every((f) => Number.isFinite(f.kickoff))).toBe(true);
    // clássicos argentinos na mesma zona
    const z = argZones(ARG_IDS, s.createdAt, L.season, 'Apertura', L.strength);
    expect(z[0].length).toBe(14);
    expect(z[0].includes('boca')).toBe(z[0].includes('river'));
    expect(z[0].includes('estudiantes')).toBe(z[0].includes('gimnasia-lp'));
    // Peñarol x Nacional é no Centenário
    const cl = L.fixtures.filter((f) => f.comp === 'uruguai' && ((f.home === 'penarol' && f.away === 'nacional-uru') || (f.home === 'nacional-uru' && f.away === 'penarol')));
    expect(cl).toHaveLength(2);
    expect(cl.every((f) => f.venue === 'centenario')).toBe(true);
    // Libertadores Feminina em sede única
    expect(new Set(L.fixtures.filter((f) => f.comp === 'fem-lib').map((f) => f.venue)).size).toBe(1);
    // Sub-20 só tem clubes da Série A
    const sub = new Set(L.fixtures.filter((f) => f.comp === 'sub20').flatMap((f) => [f.home, f.away]));
    expect(sub.size).toBe(20);
    expect(MAIS_IDS.every((c) => MAIS_DEFS[c].rules.length > 20)).toBe(true);
  });

  it('a temporada inteira roda: mata-matas, campeões, finais e virada de ano', () => {
    const s = createGame(input);
    playAll(s);
    const L = s.league;
    const n = (c: string) => L.fixtures.filter((f) => f.comp === c).length;
    expect(n('fem-a1')).toBe(120 + 14);
    expect(n('sub20')).toBe(190 + 14);
    expect(n('fem-lib')).toBe(24 + 7);
    expect(n('argentina')).toBe(364 + 2 * 15);
    expect(n('fem-a2')).toBe(120);
    expect(n('copa-arg')).toBe(12 + 8 + 4 + 2 + 1);
    expect(n('copa-uru')).toBe(8 + 4 + 2 + 1);
    expect(n('copa-sub20')).toBe(16 + 8 + 4 + 2 + 1);
    expect(n('copa-fem')).toBe(16 + 8 + 4 + 2 + 1);
    expect(n('sub17')).toBe(190 + 8 + 4 + 1);
    expect(n('lib-sub20')).toBe(24 + 7);
    expect(maisChampion(L, 'sub17')).toBeTruthy();
    expect(maisChampion(L, 'lib-sub20')).toBeTruthy();
    for (const c of ['colombia', 'chile', 'paraguai', 'mexico', 'mls', 'arabia', 'holanda', 'turquia', 'japao'] as const) expect(maisChampion(L, c), c).toBeTruthy();
    expect(L.fixtures.every((f) => !['colombia', 'mls', 'japao'].includes(f.comp) || (clubById(f.home) && clubById(f.away)))).toBe(true);
    expect(L.fixtures.filter((f) => f.comp === 'lib-sub20').every((f) => !!f.venue)).toBe(true);
    for (const c of ['copa-arg', 'copa-uru', 'copa-sub20', 'copa-fem'] as const) expect(maisChampion(L, c), c).toBeTruthy();
    expect(L.fixtures.filter((f) => f.comp === 'copa-uru' && f.stage === 'Final').every((f) => f.venue === 'centenario')).toBe(true);
    // acesso e rebaixamento do feminino fecham 16 e 16 clubes sem repetição
    const a2 = standings(L, 'fem-a2');
    expect(a2).toHaveLength(16);
    expect(L.fixtures.filter((f) => f.comp === 'uruguai' && f.stage === 'Final').length).toBeLessThanOrEqual(1);
    expect(maisChampion(L, 'fem-a1')).toBeTruthy();
    expect(maisChampion(L, 'fem-lib')).toBeTruthy();
    expect(maisChampion(L, 'sub20')).toBeTruthy();
    expect(maisChampion(L, 'argentina', 'Apertura')).toBeTruthy();
    expect(maisChampion(L, 'argentina', 'Clausura')).toBeTruthy();
    expect(maisChampion(L, 'uruguai')).toBeTruthy();
    // finais: neutras na Argentina (Madre de Ciudades) e no Uruguai (Centenário)
    expect(L.fixtures.filter((f) => f.comp === 'argentina' && f.stage === 'Final').every((f) => f.venue === 'madre-de-ciudades')).toBe(true);
    // nenhum jogo ficou sem resultado e não há NaN
    expect(L.fixtures.filter((f) => isMais(f.comp)).every((f) => f.played && Number.isFinite(f.hg) && Number.isFinite(f.ag))).toBe(true);
    // jogos enxutos: só gols
    expect(L.fixtures.filter((f) => isMais(f.comp)).every((f) => f.events.every((e) => e.type === 'gol' || e.type === 'penalti'))).toBe(true);
    const down = standings(L, 'fem-a1').slice(-2).map((r) => r.clubId.replace('-fem', ''));
    const up = standings(L, 'fem-a2').slice(0, 2).map((r) => r.clubId.replace('-fem', ''));
    const top4 = standings(L, 'fem-a1').slice(0, 4).map((r) => r.clubId.replace('-fem', ''));
    closeSeason(s, 0);
    expect(L.mais?.femQual).toEqual(top4);
    expect(L.mais?.subQual).toHaveLength(4);
    expect(L.fixtures.filter((f) => f.comp === 'lib-sub20' && f.round === 1).flatMap((f) => [f.home, f.away]).some((c) => L.mais!.subQual!.includes(c.replace('-sub20', '')))).toBe(true);
    expect(L.mais!.history.length).toBeGreaterThanOrEqual(6);
    const n2 = (c: string) => L.fixtures.filter((f) => f.comp === c).length;
    expect(n2('fem-a1')).toBe(120);
    expect(n2('argentina')).toBe(364);
    const libBr = L.fixtures.filter((f) => f.comp === 'fem-lib').flatMap((f) => [f.home, f.away]).filter((c) => top4.map((x) => x + '-fem').includes(c));
    expect(new Set(libBr).size).toBe(4);
    expect(L.season).toBe(2028);
    // acesso e rebaixamento do feminino
    expect(L.mais!.femA1).toHaveLength(16);
    expect(L.mais!.femA2).toHaveLength(16);
    for (const c of up) expect(L.mais!.femA1).toContain(c);
    for (const c of down) expect(L.mais!.femA2).toContain(c);
    const a1next = new Set(L.fixtures.filter((f) => f.comp === 'fem-a1').flatMap((f) => [f.home, f.away]));
    for (const c of up) expect(a1next.has(c + '-fem')).toBe(true);
    for (const c of down) expect(a1next.has(c + '-fem')).toBe(false);
    expect(L.fixtures.filter((f) => f.comp === 'copa-arg' && f.stage === 'Primeira fase')).toHaveLength(12);
  });

  it('save da etapa anterior ganha as copas e o A2 sem perder o resto', () => {
    const s = createGame(input);
    const keep = s.league.fixtures.filter((f) => !['fem-a2', 'copa-arg', 'copa-uru', 'copa-sub20'].includes(f.comp));
    s.league.fixtures = keep;
    ensureMais(s);
    expect(s.league.fixtures.filter((f) => f.comp === 'fem-a2')).toHaveLength(120);
    expect(s.league.fixtures.filter((f) => f.comp === 'copa-sub20' && f.stage === 'Fase de 32')).toHaveLength(16);
    expect(s.league.fixtures.filter((f) => f.comp === 'fem-a1')).toHaveLength(120 + 0);
  });

  it('rótulos das competições', () => {
    const s = createGame(input);
    const f = s.league.fixtures.find((x) => x.comp === 'argentina')!;
    expect(compLabel(f)).toMatch(/Liga Argentina • Apertura [AB], rodada 1/);
    expect(compLabel(s.league.fixtures.find((x) => x.comp === 'fem-lib')!, true)).toMatch(/Lib\. Fem\. • Gr\. [A-D], R1/);
  });
});

describe('Mais campeonatos: ingresso, saves e Outros jogos', () => {
  it('preço de ingresso válido (sem NaN) e mais barato no feminino e no sub-20', () => {
    const s = createGame(input);
    const fem = s.league.fixtures.find((f) => f.comp === 'fem-a1')!;
    const sub = s.league.fixtures.find((f) => f.comp === 'sub20')!;
    const arg = s.league.fixtures.find((f) => f.comp === 'argentina' && f.home === 'boca')!;
    const br = s.league.fixtures.find((f) => f.comp === 'brasileirao')!;
    for (const f of [fem, sub, arg, br]) expect(Number.isFinite(ticketPrice(s, f, 'arquibancada')), f.id).toBe(true);
    expect(ticketPrice(s, fem, 'arquibancada')).toBeLessThan(ticketPrice(s, br, 'arquibancada'));
    expect(ticketPrice(s, sub, 'arquibancada')).toBeLessThan(ticketPrice(s, fem, 'arquibancada') + 1);
  });
  it('dá para comprar ingresso do time feminino do seu clube', () => {
    const s = createGame(input);
    s.finance.balance = 5000;
    const f = s.league.fixtures.filter((x) => x.comp === 'fem-a1' && x.home === 'corinthians-fem' && x.kickoff > s.now + 3 * DAY).sort((a, b) => a.kickoff - b.kickoff)[0];
    expect(f).toBeTruthy();
    s.now = startOfDay(f.kickoff) - 12 * DAY;
    const r = buyTicket(s, f, 'arquibancada', 1, [], 'uber', { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
  });
  it('Outros jogos tem os grupos Feminino e Argentina/Uruguai', () => {
    const s = createGame(input);
    s.now = mk(2027, 3, 1);
    const fem = listOtherGames(s, { ...DEFAULT_FILTER, group: 'feminino', days: 90 }, 500);
    expect(fem.length).toBeGreaterThan(5);
    expect(fem.every((r) => ['fem-a1', 'fem-a2', 'fem-lib', 'sub20', 'copa-sub20', 'sub17', 'lib-sub20', 'copa-fem'].includes(r.f.comp))).toBe(true);
    const ar = listOtherGames(s, { ...DEFAULT_FILTER, group: 'americas', days: 90 }, 500);
    expect(ar.length).toBeGreaterThan(5);
    expect(ar.some((r) => r.cityName === 'Buenos Aires')).toBe(true);
    expect(ar.every((r) => Number.isFinite(r.price))).toBe(true);
  });
  it('save não grava elencos dos clubes novos e saves antigos ganham o calendário', () => {
    const s = createGame(input);
    const js = serializeGame(s);
    expect(js.includes('"rosario-central":[')).toBe(false);
    // save antigo: tira todos os jogos novos e recarrega
    const old = createGame(input);
    old.league.fixtures = old.league.fixtures.filter((f) => !isMais(f.comp));
    delete old.league.mais;
    old.now = mk(2027, 6, 1);
    ensureMais(old);
    const L = old.league;
    expect(L.fixtures.filter((f) => f.comp === 'fem-a1').length).toBeGreaterThanOrEqual(120);
    expect(L.fixtures.filter((f) => f.comp === 'fem-a1' && f.played).length).toBeGreaterThan(50);
    expect(L.fixtures.filter((f) => f.comp === 'argentina' && f.played).length).toBeGreaterThan(100);
    expect(L.strength['corinthians-fem']).toBeGreaterThan(60);
    ensureMais(old);
    expect(L.fixtures.filter((f) => f.comp === 'uruguai').length).toBeGreaterThanOrEqual(240);
  });
});
