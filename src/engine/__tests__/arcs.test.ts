import { describe, expect, it } from 'vitest';
import { ARC_SCRIPTS } from '../../data/arcs';
import { arcsDaily, ensureArcs, marksOf, rememberChoice, resolveArcEvent } from '../arcs';
import { resolveEvent } from '../events';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, mk } from '../time';
import type { GameState } from '../types';
import { postYearbook, setBookNote, yearbookClose, yearbookDaily, yearbookDraft, yearbooksView } from '../yearbook';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'superior',
};
const noop = () => {};
function game() {
  const s = createGame(input);
  s.pendingEvents = []; s.activity = null; s.finance.balance = 50000;
  arcsDaily(s);
  return s;
}
/** Vive os dias só pelos arcos, escolhendo a opção de índice `pick` em cada capítulo. */
function live(s: GameState, days: number, pick: number) {
  const seen: string[] = [];
  for (let i = 0; i < days; i++) {
    s.now += DAY;
    arcsDaily(s);
    expect(s.pendingEvents.length).toBeLessThanOrEqual(1);
    const ev = s.pendingEvents[0];
    if (!ev) continue;
    const o = ev.options[Math.min(pick, ev.options.length - 1)];
    seen.push(o.action);
    expect(resolveEvent(s, ev.id, o.action, noop)).toBeTruthy();
  }
  return seen;
}

describe('roteiros', () => {
  it('têm ids únicos, três opções e textos completos', () => {
    expect(new Set(ARC_SCRIPTS.map((x) => x.id)).size).toBe(ARC_SCRIPTS.length);
    for (const sc of ARC_SCRIPTS) {
      const ids = sc.beats.flatMap((b) => b.opts.map((o) => o.id));
      expect(sc.beats.length).toBeGreaterThanOrEqual(4);
      for (const had of [true, false]) for (const f of [true, false]) {
        const c = { p: 'Bia', o: f ? 'a' : 'o', ele: f ? 'ela' : 'ele', me: 'Léo', club: 'A', their: 'B', had: (id: string) => { expect(ids).toContain(id); return had; } };
        for (const b of sc.beats) {
          expect(b.opts.length).toBe(3);
          expect(new Set(b.opts.map((o) => o.id)).size).toBe(3);
          expect(b.opts.some((o) => o.tone === 'bom') && b.opts.some((o) => o.tone === 'ruim')).toBe(true);
          for (const t of [b.text(c), ...b.opts.flatMap((o) => [o.out(c), o.echo?.text(c) ?? 'ok'])]) expect(t).not.toMatch(/undefined|\bnull\b/);
        }
        expect(sc.good.text(c) && sc.bad.text(c)).toBeTruthy();
      }
    }
  });
});

describe('arcos dos personagens', () => {
  it('a história de um amigo avança, fecha, vira memória e volta tempos depois', () => {
    const s = game();
    live(s, 900, 0);
    const g = ensureArcs(s);
    const a = [...g.list].reverse().find((x) => x.kind === 'amigo')!;
    const ids = s.album!.map((p) => p.momentId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(a.steps.length).toBe(4);
    expect(a.end?.tone).toBe('bom');
    expect(s.memories!.some((m) => m.key === `arco-${a.id}`)).toBe(true);
    expect(g.echoed).toBeGreaterThan(0);
    expect(marksOf(s, a.personId).some((m) => m.echo)).toBe(true);
  });

  it('escolhas ruins levam ao desfecho ruim e a uma conta em aberto', () => {
    const s = game();
    live(s, 900, 2);
    const g = ensureArcs(s);
    expect(g.list.some((a) => a.end?.tone === 'ruim' && !a.end.cut)).toBe(true);
    expect(Object.values(g.marks).flat().some((m) => m.echo)).toBe(true);
  });

  it('sem saldo a escolha não vale e o assunto volta', () => {
    const s = game();
    live(s, 60, 1);
    const a = ensureArcs(s).list.find((x) => x.script === 'sonho')!;
    a.steps = a.steps.slice(0, 1); a.end = undefined;
    s.finance.balance = 0;
    const n = a.steps.length;
    const msg = resolveArcEvent(s, 'arco:investir', { arcId: a.id, beat: 'socio' });
    expect(msg).toContain('de novo');
    expect(a.steps.length).toBe(n);
    expect(a.nextAt).toBeGreaterThan(s.now);
  });

  it('se a pessoa sai da sua vida, a história é interrompida', () => {
    const s = game();
    live(s, 10, 0);
    const a = ensureArcs(s).list[0];
    s.people = s.people.filter((p) => p.id !== a.personId);
    s.now += DAY; arcsDaily(s);
    expect(a.end?.cut).toBe(true);
  });

  it('decisões reais entram na história da pessoa', () => {
    const s = game();
    const p = s.people.find((x) => x.role === 'amigo')!;
    rememberChoice(s, p.id, '💸', 'emprestou R$ 300', 'bom');
    expect(marksOf(s, p.id)[0].text).toBe('Emprestou R$ 300');
  });
});

describe('álbum da vida', () => {
  function season(s: GameState) {
    const me = s.character.clubId;
    const fs = s.league.fixtures.filter((f) => f.home === me || f.away === me).sort((a, b) => a.kickoff - b.kickoff).slice(0, 3);
    const friend = s.people.find((p) => p.role === 'amigo')!;
    fs.forEach((f, i) => {
      f.played = true; f.pens = undefined;
      const [mine, other] = [[4, 0], [1, 1], [0, 2]][i];
      f.hg = f.home === me ? mine : other; f.ag = f.home === me ? other : mine;
      s.matchLog.unshift({ fixtureId: f.id, how: i === 0 ? 'estadio' : 'tv', t: f.kickoff });
    });
    s.tickets.push({ id: 'tk-x', fixtureId: fs[0].id, sector: 'arquibancada', qty: 2, companions: [friend.id], price: 0, boughtAt: s.now, urbanMode: 'onibus-urbano', status: 'usado' });
    return friend;
  }

  it('resume jogos, pessoas e fecha com títulos', () => {
    const s = game();
    const friend = season(s);
    const y = s.league.season;
    const d = yearbookDraft(s);
    expect(d.games).toMatchObject({ seen: 3, stadium: 1, v: 1, e: 1, d: 1, goals: 5 });
    expect(d.best?.stadium).toBe(true);
    expect(d.worst?.result).toBe('D');
    expect(d.people[0]).toMatchObject({ id: friend.id, games: 1 });
    expect(postYearbook(s, y).ok).toBe(false);
    s.league.titles.corinthians = [`Copa ${y}`, `Copa ${y - 1}`];
    const rec = { season: y, champion: 'x', cupChampion: null, myClubPos: 3, myClubPts: 66, attended: 1, myDivision: 'A' as const };
    yearbookClose(s, d, rec);
    yearbookClose(s, d, rec);
    expect(s.yearbooks!.books.length).toBe(1);
    const b = s.yearbooks!.books[0];
    expect(b.titles).toEqual([`Copa ${y}`]);
    expect(b.headline).toContain('taça');
    expect(setBookNote(s, y, ' Inesquecível ').ok).toBe(true);
    expect(b.note).toBe('Inesquecível');
    expect(postYearbook(s, y).ok).toBe(true);
    expect(postYearbook(s, y).ok).toBe(false);
    s.now = mk(y + 1, 1, 1, 0);
    yearbookDaily(s);
    expect(b.note).toBe('Inesquecível');
  });

  it('a tela só lê: não muda o save', () => {
    const s = game();
    season(s);
    const before = JSON.stringify(s);
    expect(yearbooksView(s).length).toBe(1);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('a simulação diária roda com os novos ganchos', () => {
    const s = game();
    for (let i = 0; i < 12; i++) { s.pendingEvents = []; advance(s, 24 * 60); }
    expect(s.arcs!.list.length).toBeGreaterThan(0);
  });
});
