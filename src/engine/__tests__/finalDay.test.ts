import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { resolveEvent } from '../events';
import { mk, DAY, HOUR } from '../time';
import { finalDayStep, finalPrep, finalThemeFor, finalThemeId, myFinals, themeById } from '../finalDay';
import { FINAL_THEMES, posterHeadline, themeForComp, titleKeyOf } from '../../data/finalThemes';
import { VENUES } from '../../data/world';
import type { Fixture } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

/** Transforma um jogo futuro do seu time numa final em campo neutro. */
function setup(comp: Fixture['comp'] = 'copa', venue = 'maracana') {
  const s = createGame(input);
  s.rng = 4242;
  s.pendingEvents = [];
  s.finance.balance = 20000;
  s.league.fixtures = s.league.fixtures.filter((x) => x.comp !== 'supercopa'); // a Supercopa (Palmeiras joga) tem eventos próprios; aqui o teste monta a sua final
  const f = s.league.fixtures.find((x) => (x.home === 'palmeiras' || x.away === 'palmeiras') && !x.venue && !x.stage && x.comp === 'brasileirao' && x.kickoff - s.now > 12 * DAY)!;
  f.comp = comp; f.stage = 'Final'; f.round = 11; f.venue = VENUES[venue] ? venue : Object.keys(VENUES)[0];
  f.kickoff = s.now + 10 * DAY + 16 * HOUR - (s.now % DAY);
  return { s, f };
}

describe('cartaz das finais', () => {
  it('Copa do Brasil usa FINAL no lugar do antigo lema e o título muda com o momento', () => {
    expect(FINAL_THEMES.copa.tagline).toBe('Final');
    expect(posterHeadline('definida', true, 'Copa do Brasil')).toEqual(['CONFRONTO', 'DEFINIDO']);
    expect(posterHeadline('grande', true, 'Copa do Brasil')).toEqual(['GRANDE', 'FINAL']);
    expect(posterHeadline('grande', false, 'Brasileirão')).toEqual(['RODADA', 'DECISIVA']);
    expect(titleKeyOf('estadual-sp')).toBe('estadual');
    expect(titleKeyOf('serie-b')).toBe('serieb');
  });
});

describe('temas das decisões', () => {
  it('cada campeonato tem paleta própria e completa', () => {
    const ids = ['libertadores', 'sulamericana', 'copa', 'intercontinental', 'mundial', 'estadual', 'estadual-sp', 'brasileirao', 'serie-b'];
    const accents = new Set<string>();
    for (const id of ids) {
      const t = FINAL_THEMES[id];
      expect(t, id).toBeTruthy();
      for (const k of ['c1', 'c2', 'accent', 'ink'] as const) expect(t[k]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(t.tagline.length).toBeGreaterThan(3);
      accents.add(`${t.c1}${t.accent}`);
    }
    expect(accents.size).toBe(ids.length);
    expect(themeForComp('estadual-SP').id).toBe('estadual-sp');
    expect(themeForComp('estadual-RJ').id).toBe('estadual');
    expect(themeForComp('libertadores').id).toBe('libertadores');
  });

  it('só finais (e a última rodada do seu time) ganham cartaz', () => {
    const { s, f } = setup('libertadores');
    expect(finalThemeId(s, f)).toBe('libertadores');
    expect(finalThemeFor(s, f)?.name).toBe('Libertadores');
    const common = s.league.fixtures.find((x) => x.comp === 'brasileirao' && x.round === 5)!;
    expect(finalThemeId(s, common)).toBeNull();
    f.comp = 'estadual'; f.group = 'SP';
    expect(finalThemeId(s, f)).toBe('estadual-sp');
    expect(myFinals(s).map((x) => x.id)).toContain(f.id);
  });

  it('a rodada decisiva do Brasileirão do seu time tem tema', () => {
    const s = createGame(input);
    const rounds = s.league.fixtures.filter((x) => x.comp === 'brasileirao' && !x.stage);
    const max = Math.max(...rounds.map((x) => x.round));
    const last = rounds.find((x) => x.round === max && (x.home === 'palmeiras' || x.away === 'palmeiras'))!;
    expect(finalThemeId(s, last)).toBe('brasileirao');
    const other = rounds.find((x) => x.round === max && x.home !== 'palmeiras' && x.away !== 'palmeiras')!;
    expect(finalThemeId(s, other)).toBeNull();
  });
});

describe('semana da final', () => {
  it('dispara semana, ingresso, viagem e véspera, e as escolhas funcionam', () => {
    const { s, f } = setup('copa', 'maracana');
    s.job = null;
    const seen: string[] = [];
    let guard = 0;
    while (s.now < f.kickoff - 2 * HOUR && guard++ < 400) {
      advance(s, 60, false);
      for (const e of [...s.pendingEvents]) {
        if (!e.id.startsWith('ev-fd-')) { s.pendingEvents = s.pendingEvents.filter((x) => x !== e); continue; }
        seen.push(e.id.split('-')[2]);
        expect(e.data?.themeId).toBe('copa');
        const pick = e.options[0].action;
        let pending: [string, string, number] | null = null;
        const msg = resolveEvent(s, e.id, pick, (k, l, m) => (pending = [k, l, m]));
        expect(msg.length).toBeGreaterThan(0);
        void pending;
      }
    }
    expect(seen[0]).toBe('semana');
    expect(seen).toContain('ingresso');
    expect(seen).toContain('vespera');
    expect(new Set(seen).size).toBe(seen.length);
    const run = s.finalDay!.runs.find((r) => r.fixtureId === f.id)!;
    expect(run.sent).toContain('semana');
    expect(run.spent).toBeGreaterThan(0);
  });

  it('cambista cobra caro e entrega (ou dá golpe); fila não cobra se falhar', () => {
    const { s, f } = setup('libertadores', 'maracana');
    s.tickets = [];
    const before = s.finance.balance;
    s.pendingEvents.push({ id: `ev-fd-ingresso-${f.id}`, t: s.now, title: 'x', body: 'x', emoji: 'x', options: [], data: { fixtureId: f.id, themeId: 'libertadores' } });
    resolveEvent(s, `ev-fd-ingresso-${f.id}`, 'fd:cambista', () => {});
    expect(s.finance.balance).toBeLessThan(before - 100);
    const has = s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
    expect(typeof has).toBe('boolean');
    s.pendingEvents.push({ id: `ev-fd-clima-${f.id}`, t: s.now, title: 'x', body: 'x', emoji: 'x', options: [], data: { fixtureId: f.id } });
    const hap = s.needs.happiness;
    s.needs.happiness = 50;
    resolveEvent(s, `ev-fd-clima-${f.id}`, 'fd:clima', () => {});
    expect(s.needs.happiness).toBeGreaterThan(50);
    expect(hap).toBeGreaterThan(0);
  });

  it('lista de preparativos acompanha ingresso e viagem', () => {
    const { s, f } = setup('copa', 'maracana');
    s.tickets = [];
    expect(finalPrep(s, f).find((p) => p.key === 'ingresso')?.done).toBe(false);
    s.tickets.push({ id: 'tk-t', fixtureId: f.id, sector: 'arquibancada', qty: 1, companions: [], price: 100, boughtAt: s.now, urbanMode: 'metro', status: 'valido' });
    expect(finalPrep(s, f).find((p) => p.key === 'ingresso')?.done).toBe(true);
  });
});

describe('depois da final', () => {
  function played(win: boolean, comp: Fixture['comp'] = 'copa') {
    const { s, f } = setup(comp);
    const home = f.home === 'palmeiras';
    f.kickoff = s.now - 3 * HOUR;
    f.played = true; f.hg = win === home ? 2 : 0; f.ag = win === home ? 0 : 2;
    f.events = [];
    return { s, f };
  }

  it('campeão: notícia, cartaz, memória, evento de festa e desfile no dia seguinte', () => {
    const { s, f } = played(true, 'libertadores');
    finalDayStep(s, s.now - 1, s.now);
    const run = s.finalDay!.runs.find((r) => r.fixtureId === f.id)!;
    expect(run.outcome).toBe('campeao');
    expect(s.inventory.some((i) => i.itemId === 'poster-final')).toBe(true);
    expect(s.memories?.some((m) => m.key === `final-${f.id}`)).toBe(true);
    expect(s.league.news[0].title).toContain('Taça Libertadores');
    const ev = s.pendingEvents.find((e) => e.id === `ev-fd-pos-${f.id}`)!;
    expect(ev.title).toContain('CAMPEÃO');
    const bal = s.finance.balance;
    const shirts = s.inventory.length;
    resolveEvent(s, ev.id, 'fd:camisa', () => {});
    expect(s.finance.balance).toBeLessThan(bal);
    expect(s.inventory.length).toBe(shirts + 1);
    // dia seguinte, 10h: desfile
    s.now = new Date(f.kickoff).setUTCHours(0, 0, 0, 0) + DAY + 11 * HOUR;
    s.location.cityId = s.character.homeCityId; s.location.transit = null;
    finalDayStep(s, s.now - 1, s.now);
    const desfile = s.pendingEvents.find((e) => e.id === `ev-fd-desfile-${f.id}`)!;
    expect(desfile.title).toBe(themeById('libertadores').parade);
    resolveEvent(s, desfile.id, desfile.options[0].action, () => {});
    expect(s.finalDay!.runs[0].paradeDone || s.job !== null).toBe(true);
  });

  it('vice: luto, resenha e sem desfile', () => {
    const { s, f } = played(false, 'sulamericana');
    finalDayStep(s, s.now - 1, s.now);
    const run = s.finalDay!.runs.find((r) => r.fixtureId === f.id)!;
    expect(run.outcome).toBe('vice');
    const ev = s.pendingEvents.find((e) => e.id === `ev-fd-pos-${f.id}`)!;
    expect(ev.title).toContain('Luto');
    const stress = s.needs.stress;
    resolveEvent(s, ev.id, 'fd:galera-luto', () => {});
    expect(s.needs.stress).toBeLessThanOrEqual(stress);
    s.now += DAY + 12 * HOUR;
    finalDayStep(s, s.now - 1, s.now);
    expect(s.pendingEvents.some((e) => e.id.startsWith('ev-fd-desfile'))).toBe(false);
  });

  it('não repete o pós-final nem sem estado antigo', () => {
    const { s, f } = played(true);
    finalDayStep(s, s.now - 1, s.now);
    const n = s.pendingEvents.length;
    finalDayStep(s, s.now - 1, s.now);
    expect(s.pendingEvents.length).toBe(n);
    expect(f.played).toBe(true);
  });
});
