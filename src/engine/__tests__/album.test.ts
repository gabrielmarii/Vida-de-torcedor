import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { addMoment } from '../phone';
import { albumFacets, filterAlbum, idolSelfie, postPhoto, setCaption, toggleFav, ensureAlbum } from '../album';
import { nostalgiaOf, relive } from '../nostalgia';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};
const myFx = (g: ReturnType<typeof createGame>) => g.league.fixtures.find((x) => x.home === 'corinthians' || x.away === 'corinthians')!;

describe('álbum do estádio', () => {
  it('toda foto da galeria vai para o álbum, sem o limite de 40', () => {
    const g = createGame(input);
    const base = ensureAlbum(g).length;
    for (let i = 0; i < 60; i++) addMoment(g, 'estadio', `Foto ${i}`, 'Neo Química', '📸', 10, 1, { clubId: 'corinthians' });
    expect(g.phone.gallery.length).toBe(40);
    expect(ensureAlbum(g).length).toBe(base + 60);
    expect(filterAlbum(g, { cat: 'estadio', clubId: 'corinthians' })).toHaveLength(60);
    expect(filterAlbum(g, { cat: 'viagem' })).toHaveLength(0);
    expect(albumFacets(g).clubs[0].id).toBe('corinthians');
  });

  it('guarda 2000 fotos antes de descartar as mais antigas', () => {
    const g = createGame(input);
    for (let i = 0; i < 2050; i++) addMoment(g, 'estadio', `Foto ${i}`, 'Neo Química', '📸', 10, 1);
    const al = ensureAlbum(g);
    expect(al).toHaveLength(2000);
    expect(al[0].title).toBe('Foto 2049');
  });

  it('legenda, favorita e postar na Fotorcida', () => {
    const g = createGame(input);
    addMoment(g, 'estadio', 'Jogão', 'Neo Química', '📸', 10, 1);
    const id = g.album![0].id;
    expect(setCaption(g, id, '  Que noite!  ').ok).toBe(true);
    expect(g.album![0].caption).toBe('Que noite!');
    expect(toggleFav(g, id).ok).toBe(true);
    expect(filterAlbum(g, { cat: 'fav' })).toHaveLength(1);
    const posts = g.phone.posts.length;
    expect(postPhoto(g, id).ok).toBe(true);
    expect(g.phone.posts.length).toBe(posts + 1);
    expect(g.phone.posts[0].caption).toBe('Que noite!');
    expect(postPhoto(g, id).ok).toBe(false);
  });

  it('posta mesmo se a foto já saiu da galeria do celular', () => {
    const g = createGame(input);
    addMoment(g, 'viagem', 'Estrada', 'Santos', '🚌', 10, 1);
    const id = g.album![0].id;
    g.phone.gallery = [];
    expect(postPhoto(g, id).ok).toBe(true);
  });

  it('selfie com ídolo usa jogador real do elenco', () => {
    let got = null;
    for (let i = 0; i < 80 && !got; i++) {
      const g = createGame({ ...input, firstName: `T${i}` });
      g.fan.reputation = 90;
      g.now += i * 1000;
      got = idolSelfie(g, myFx(g), 'V');
      if (got) {
        const names = [...g.league.squads[got.clubId!]].map((p) => p.name);
        expect(names).toContain(got.idol);
        expect(got.kind).toBe('idolo');
      }
    }
    expect(got).not.toBeNull();
  });

  it('nostalgia narra os gols na ordem e relembrar dá humor uma vez por semana', () => {
    const g = createGame(input);
    const f = myFx(g);
    f.played = true; f.stage = 'Final'; f.hg = 2; f.ag = 1;
    f.events = [{ minute: 70, type: 'gol', side: 'away', player: 'Rival' }, { minute: 10, type: 'gol', side: 'home', player: 'Fulano' }, { minute: 88, type: 'gol', side: 'home', player: 'Ciclano' }];
    const n = nostalgiaOf(g, f);
    expect(n.beats.map((b) => b.kind)).toEqual(['inicio', 'gol', 'gol', 'gol', 'fim']);
    expect(n.beats[1].text).toContain('Fulano');
    expect(n.beats[3].hg + n.beats[3].ag).toBe(3);
    g.needs.happiness = 40;
    relive(g, f.id);
    expect(g.needs.happiness).toBeGreaterThan(40);
    const h = g.needs.happiness;
    relive(g, f.id);
    expect(g.needs.happiness).toBe(h);
    expect(g.nostalgia![f.id].n).toBe(2);
  });
});
