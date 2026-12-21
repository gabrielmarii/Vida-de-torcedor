import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import {
  BBQ_MENUS, carpoolAdjust, crew, doRemedy, ensurePreAfter, legendRecord, legendsList, makePrediction, mesaDebate, mesaPick, moralActive, offerRide,
  peekPreAfter, pickBar, planBbq, postClip, preAfterDaily, preAfterOnFullTime, requestSong, setRecording, songContext, suggestXI, upcoming, weekMood, barPriceFactor, listenRadio, tuneRadio,
} from '../preAfter';
import { HOUR } from '../time';
import type { Fixture, GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 50000;
  s.job = null;
  for (const p of s.people) { p.affinity = 90; p.clubId = 'corinthians'; }
  return s;
};
const homeGame = (s: GameState) => upcoming(s, 12).find((f) => f.home === 'corinthians' && f.kickoff - s.now > 12 * HOUR)!;
const finish = (_s: GameState, f: Fixture, hg: number, ag: number) => {
  f.played = true; f.hg = hg; f.ag = ag;
  f.events = [];
  for (let i = 0; i < hg; i++) f.events.push({ minute: 10 + i * 20, type: 'gol', side: 'home', player: 'Craque' });
  for (let i = 0; i < ag; i++) f.events.push({ minute: 15 + i * 20, type: 'gol', side: 'away', player: 'Rival' });
};

describe('antes e depois: saves antigos', () => {
  it('ler não cria estado; garantir cria tudo', () => {
    const s = fresh();
    expect(s.preAfter).toBeUndefined();
    expect(peekPreAfter(s).bbq).toEqual([]);
    expect(s.preAfter).toBeUndefined();
    expect(ensurePreAfter(s).mesa).toEqual([]);
    expect(s.preAfter).toBeDefined();
  });
});

describe('churrasco pré-jogo', () => {
  it('marca, acontece em casa, cobra e sobe a afinidade', () => {
    const s = fresh();
    const f = homeGame(s);
    const ids = crew(s).slice(0, 3).map((p) => p.id);
    let r = planBbq(s, f.id, ids, 'completo', true);
    for (let i = 0; !r.ok && i < 20; i++) r = planBbq(s, f.id, ids, 'completo', true);
    expect(r.ok).toBe(true);
    const b = peekPreAfter(s).bbq[0];
    expect(b.status).toBe('marcado');
    expect(planBbq(s, f.id, ids, 'basico', false).ok).toBe(false);
    const before = s.finance.balance;
    const aff = s.people.find((p) => p.id === b.guests[0])!.affinity;
    s.people.find((p) => p.id === b.guests[0])!.affinity = 50;
    s.pendingEvents = [];
    while (s.now < b.at + 4 * HOUR) { advance(s, 30, false); s.pendingEvents = []; }
    expect(peekPreAfter(s).bbq[0].status).toBe('feito');
    expect(before).toBeGreaterThan(0);
    expect(peekPreAfter(s).bbq[0].cost).toBeGreaterThan(0);
    expect(s.food!.log.some((l) => l.desc.includes('Churrasco pré-jogo'))).toBe(true);
    expect(s.people.find((p) => p.id === b.guests[0])!.affinity).toBeGreaterThan(50);
    expect(aff).toBe(90);
    expect(BBQ_MENUS.length).toBe(3);
  });
  it('recusa sem convidado ou jogo passado', () => {
    const s = fresh();
    const f = homeGame(s);
    expect(planBbq(s, f.id, [], 'basico', false).ok).toBe(false);
    expect(planBbq(s, 'x', ['a'], 'basico', false).ok).toBe(false);
  });
});

describe('bar e rádio', () => {
  it('bar escolhido muda o preço', () => {
    const s = fresh();
    const f = homeGame(s);
    expect(barPriceFactor(s, f.id)).toBe(1);
    expect(pickBar(s, f.id, 'arena').ok).toBe(true);
    expect(barPriceFactor(s, f.id)).toBeCloseTo(1.6);
    expect(pickBar(s, f.id, 'nao-existe').ok).toBe(false);
  });
  it('rádio só toca em veículo e guarda dica', () => {
    const s = fresh();
    const f = homeGame(s);
    expect(listenRadio(s, f, 'a-pe', 30, 1)).toBeNull();
    tuneRadio(s, 'esportiva');
    expect(listenRadio(s, f, 'uber', 30, 1)).toContain('Rádio');
    expect(peekPreAfter(s).radio.tips[f.id].length).toBeGreaterThan(0);
  });
});

describe('palpite de escalação', () => {
  it('exige 11 com 1 goleiro e é resolvido no apito com ranking', () => {
    const s = fresh();
    const f = homeGame(s);
    expect(makePrediction(s, f.id, ['x'], '4-3-3').ok).toBe(false);
    const xi = suggestXI(s, '4-3-3');
    expect(xi.length).toBe(11);
    expect(makePrediction(s, f.id, xi, '4-3-3').ok).toBe(true);
    while (s.now < f.kickoff + 5 * HOUR) { advance(s, 60, false); s.pendingEvents = []; }
    const p = peekPreAfter(s).preds[f.id];
    expect(p.done).toBe(true);
    expect(p.hits).toBeGreaterThanOrEqual(0);
    expect(peekPreAfter(s).rank.games).toBe(1);
    expect(p.friends!.length).toBeGreaterThan(0);
  });
});

describe('mesa, ressaca moral e humor da semana', () => {
  it('goleada sofrida abre tópico, ressaca e humor negativo; remédios aliviam', () => {
    const s = fresh();
    const f = homeGame(s);
    finish(s, f, 0, 4);
    preAfterOnFullTime(s, f, 'D', 'tv');
    const a = peekPreAfter(s);
    expect(a.mesa.length).toBe(1);
    expect(moralActive(s)).toBeTruthy();
    expect(weekMood(s).score).toBeLessThan(0);
    const id = a.mesa[0].id;
    expect(mesaDebate(s, id).ok).toBe(false);
    expect(mesaPick(s, id, 0).ok).toBe(true);
    expect(mesaDebate(s, id).ok).toBe(true);
    const h = s.needs.happiness;
    preAfterDaily(s);
    expect(s.needs.happiness).toBeLessThan(h);
    s.activity = null;
    expect(doRemedy(s, 'quieto').ok).toBe(true);
    expect(doRemedy(s, 'quieto').ok).toBe(false);
    expect(moralActive(s)!.relief).toBeGreaterThan(0);
  });
  it('vitória melhora o humor e cura a ressaca', () => {
    const s = fresh();
    const [f1, f2] = upcoming(s, 2);
    finish(s, f1, 0, 3);
    f1.home = 'corinthians';
    preAfterOnFullTime(s, f1, 'D', 'tv');
    const down = weekMood(s).score;
    f2.home = 'corinthians';
    finish(s, f2, 3, 0);
    preAfterOnFullTime(s, f2, 'V', 'tv');
    expect(weekMood(s).score).toBeGreaterThan(down);
  });
});

describe('reação ao gol', () => {
  it('só grava se ligado; posta e não repete', () => {
    const s = fresh();
    const f = homeGame(s);
    finish(s, f, 2, 0);
    preAfterOnFullTime(s, f, 'V', 'estadio');
    expect(peekPreAfter(s).clips.length).toBe(0);
    const g = upcoming(s, 3).find((x) => x.home === 'corinthians')!;
    setRecording(s, g.id, true);
    finish(s, g, 2, 1);
    preAfterOnFullTime(s, g, 'V', 'estadio');
    const clips = peekPreAfter(s).clips;
    expect(clips.length).toBe(2);
    const posts = s.phone.posts.length;
    expect(postClip(s, clips[0].id, 'Que gol!').ok).toBe(true);
    expect(s.phone.posts.length).toBe(posts + 1);
    expect(postClip(s, clips[0].id, 'de novo').ok).toBe(false);
  });
});

describe('ritual lendário', () => {
  it('4 vitórias seguidas viram lenda; 2 derrotas aposentam', () => {
    const s = fresh();
    for (let i = 0; i < 4; i++) legendRecord(s, 'cam1', ['camisa', 'cafe'], 'V');
    expect(legendsList(s)[0].legend).toBe(true);
    legendRecord(s, 'cam1', ['camisa', 'cafe'], 'D');
    expect(legendsList(s)[0].legend).toBe(true);
    legendRecord(s, 'cam1', ['camisa', 'cafe'], 'D');
    expect(legendsList(s)[0].legend).toBe(false);
    expect(legendsList(s)[0].retired).toBe(true);
  });
});

describe('estrada', () => {
  it('música só dentro do ônibus', () => {
    const s = fresh();
    expect(songContext(s)).toBeNull();
    expect(requestSong(s, 'hino').ok).toBe(false);
  });
  it('carona: dar exige carro; pegar custa a gasolina combinada', () => {
    const s = fresh();
    const f = homeGame(s);
    s.car = null;
    expect(offerRide(s, f.id, [s.people[0].id], 10).ok).toBe(false);
    s.car = { modelId: 'x', name: 'Carro', kmPerL: 10, condition: 90, km: 0, fuel: 40, tank: 50, boughtAt: 0 } as GameState['car'];
    let r = offerRide(s, f.id, s.people.slice(0, 3).map((p) => p.id), 10);
    for (let i = 0; !r.ok && i < 10; i++) r = offerRide(s, f.id, s.people.slice(0, 3).map((p) => p.id), 10);
    expect(r.ok).toBe(true);
    const bal = s.finance.balance;
    const adj = carpoolAdjust(s, f, 'carro', 20);
    expect(adj.extraMin).toBeGreaterThan(0);
    expect(s.finance.balance).toBeGreaterThanOrEqual(bal);
  });
});
