import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { chooseReply, chatForPerson, ensurePhone } from '../phone';
import {
  createMeme, ensureMedia, famPeace, keepClipping, lastPlayed, mediaDaily, mediaOnMatch, narratable, narrate, narrationScenes, officeRival,
  paperEditions, podPick, postMeme, recordEpisode, setBordao, startPodcast, tvDebate, tvInviteActive, debateTopics, BORDOES,
} from '../media';
import { DAY, HOUR } from '../time';
import type { Fixture, GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'atendente',
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 50000; ensurePhone(s); return s; };
const mine = (s: GameState) => s.league.fixtures.filter((f) => f.home === 'corinthians' || f.away === 'corinthians').sort((a, b) => a.kickoff - b.kickoff);
function play(s: GameState, f: Fixture, hg: number, ag: number, events: Fixture['events'] = []) {
  f.played = true; f.hg = hg; f.ag = ag; f.events = events;
  s.now = Math.max(s.now, f.kickoff + 2 * HOUR);
  const my = s.character.clubId;
  const mineG = f.home === my ? hg : ag, theirs = f.home === my ? ag : hg;
  mediaOnMatch(s, f, mineG > theirs ? 'V' : mineG < theirs ? 'D' : 'E');
}

describe('mídia do torcedor', () => {
  it('jornal: manchete do dia seguinte chega às 6h e pode ser guardada', () => {
    const s = fresh();
    const f = mine(s)[0];
    play(s, f, 3, 0, [{ minute: 10, type: 'gol', side: f.home === 'corinthians' ? 'home' : 'away', player: 'Craque' }]);
    expect(paperEditions(s)).toHaveLength(0);
    advance(s, 24 * 60, false);
    const ed = paperEditions(s);
    expect(ed).toHaveLength(1);
    expect(ed[0].tone).toBe('bom');
    const before = s.inventory.length;
    expect(keepClipping(s, ed[0].id).ok).toBe(true);
    expect(s.inventory.length).toBe(before + 1);
    expect(keepClipping(s, ed[0].id).ok).toBe(false);
  });

  it('meme: goleada vira meme, postar rende curtidas e não posta duas vezes', () => {
    const s = fresh();
    const f = mine(s)[0];
    play(s, f, f.home === 'corinthians' ? 4 : 0, f.home === 'corinthians' ? 0 : 4);
    const m = ensureMedia(s);
    expect(m.memes.some((x) => x.kind === 'goleada')).toBe(true);
    const meme = m.memes.find((x) => x.by === 'me')!;
    const followers = s.phone.followers;
    expect(postMeme(s, meme.id).ok).toBe(true);
    expect(s.phone.posts[0].kind).toBe('zoeira');
    expect(s.phone.followers).toBeGreaterThanOrEqual(followers);
    expect(postMeme(s, meme.id).ok).toBe(false);
    expect(createMeme(s, 'vitoria', 0, 1).ok).toBe(true);
  });

  it('rádio: narrar gasta tempo, paga, dá fama e só uma vez por jogo', () => {
    const s = fresh();
    const f = mine(s)[0];
    play(s, f, 1, 0, [{ minute: 88, type: 'gol', side: f.home === 'corinthians' ? 'home' : 'away', player: 'Herói' }]);
    expect(setBordao(s, BORDOES[0]).ok).toBe(true);
    expect(narratable(s).map((x) => x.id)).toContain(f.id);
    const sc = narrationScenes(s, f);
    expect(sc.length).toBeGreaterThanOrEqual(3);
    const bal = s.finance.balance;
    expect(narrate(s, f.id, sc.map(() => 'emocao' as const)).ok).toBe(true);
    expect(s.activity?.kind).toBe('radio');
    expect(s.finance.balance).toBeGreaterThan(bal);
    expect(ensureMedia(s).radio.fame).toBeGreaterThan(0);
    expect(narrate(s, f.id, sc.map(() => 'emocao' as const)).ok).toBe(false);
  });

  it('podcast: criar, gravar, e ouvintes sobem com palpite certo', () => {
    const s = fresh();
    expect(startPodcast(s, 'ab', []).ok).toBe(false);
    const friend = s.people.find((p) => p.role === 'amigo' || p.role === 'irmao');
    expect(startPodcast(s, 'Resenha da Arquibancada', friend ? [friend.id] : []).ok).toBe(true);
    expect(startPodcast(s, 'Outro nome', []).ok).toBe(false);
    const p = ensureMedia(s).pod;
    const l0 = p.listeners;
    expect(recordEpisode(s).ok).toBe(true);
    expect(p.listeners).toBeGreaterThan(l0);
    expect(recordEpisode(s).ok).toBe(false);
    const f = mine(s).find((x) => !x.played && x.kickoff > s.now)!;
    expect(podPick(s, f.id, 2, 1).ok).toBe(true);
    const l1 = p.listeners;
    play(s, f, 2, 1);
    expect(p.hits).toBe(1);
    expect(p.listeners).toBeGreaterThan(l1);
    expect(podPick(s, f.id, 1, 1).ok).toBe(false);
  });

  it('TV: convite aparece com fama e o debate paga', () => {
    const s = fresh();
    const m = ensureMedia(s);
    m.viral = 2; s.phone.followers = 3000;
    for (let i = 0; i < 60 && !tvInviteActive(s); i++) { s.now += DAY; mediaDaily(s); }
    expect(tvInviteActive(s)).toBeTruthy();
    const bal = s.finance.balance;
    const r = tvDebate(s, debateTopics(s).map(() => 'dip' as const));
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeGreaterThan(bal);
    expect(tvInviteActive(s)).toBeNull();
    expect(tvDebate(s, ['dip', 'dip', 'dip']).ok).toBe(false);
  });

  it('colega rival: aparece no trabalho, zoa depois da derrota e a aposta é paga', () => {
    const s = fresh();
    expect(s.job).toBeTruthy();
    const [f1, f2] = mine(s);
    play(s, f1, f1.home === 'corinthians' ? 0 : 3, f1.home === 'corinthians' ? 3 : 0);
    const rival = officeRival(s)!;
    expect(rival).toBeTruthy();
    expect(rival.role).toBe('colega');
    const chat = chatForPerson(s, rival.id);
    expect(chat.messages.length).toBeGreaterThan(0);
    ensureMedia(s).office.bet = { fixtureId: f2.id, stake: 40 };
    const bal = s.finance.balance;
    play(s, f2, f2.home === 'corinthians' ? 2 : 0, f2.home === 'corinthians' ? 0 : 2);
    expect(s.finance.balance).toBeCloseTo(bal + 40, 0);
    expect(ensureMedia(s).office.me).toBeGreaterThan(0);
  });

  it('família: briga no grupo, apaziguar sobe a paz, churrasco refaz o clima', () => {
    const s = fresh();
    const m = ensureMedia(s);
    const fam = s.people.filter((p) => ['pai', 'mae', 'irmao', 'tio', 'avo', 'primo'].includes(p.role));
    expect(fam.length).toBeGreaterThanOrEqual(2);
    let got = false;
    const games = mine(s).slice(0, 12);
    for (const f of games) { play(s, f, f.home === 'corinthians' ? 0 : 2, f.home === 'corinthians' ? 2 : 0); if (m.fam.fights > 0) { got = true; break; } }
    expect(got).toBe(true);
    const chat = s.phone.chats.find((c) => c.id === 'familia')!;
    const msg = chat.messages.find((x) => x.replies?.some((r) => r.action.startsWith('media:fam')))!;
    const peace0 = m.fam.peace;
    expect(chooseReply(s, 'familia', msg.id, msg.replies!.find((r) => r.action.includes(':paz:'))!.action).ok).toBe(true);
    expect(m.fam.peace).toBeGreaterThan(peace0);
    m.fam.peace = 10;
    expect(famPeace(s).ok).toBe(true);
    expect(m.fam.peace).toBeGreaterThanOrEqual(45);
    expect(famPeace(s).ok).toBe(false);
    expect(lastPlayed(s)).toBeTruthy();
  });
});
