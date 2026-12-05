import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY, HOUR } from '../time';
import { CLUBS, ALL_CLUBS } from '../../data/clubs';
import {
  attributesOf, availableOutfits, characterView, defaultLook, ensureAvatar, kitOf, legacyEmoji, moodOf, randomLook, setLook, setOutfit,
  HAIR_STYLES, SKIN_TONES,
} from '../character';
import type { GameState, OwnedItem } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧔' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; return s; };
const own = (s: GameState, itemId: string) => s.inventory.push({ id: itemId, itemId, name: itemId, category: 'camisa', acquiredAt: s.now, note: '', displayed: false, value: 1 } as OwnedItem);

describe('aparência', () => {
  it('novo jogo ganha look; save antigo é migrado a partir do emoji', () => {
    const s = fresh();
    expect(s.character.avatar.look).toBeTruthy();
    expect(s.character.avatar.look!.beard).toBe(2); // 🧔
    const old = fresh();
    delete (old.character.avatar as { look?: unknown }).look;
    const l = ensureAvatar(old);
    expect(l.outfit).toBe('auto');
    expect(old.character.avatar.look).toBe(l);
    expect(defaultLook('f').hairStyle).toBe(4);
  });
  it('setLook limita a pele e atualiza o emoji legado', () => {
    const s = fresh();
    setLook(s, { skin: 99, hairStyle: 7, beard: 0 });
    expect(s.character.avatar.skin).toBe(SKIN_TONES.length - 1);
    expect(s.character.avatar.emoji).toBe(legacyEmoji(s.character.avatar.look!, 'm'));
    expect(s.character.avatar.emoji).toBe('👨‍🦲');
  });
  it('sorteio devolve opções válidas', () => {
    for (let i = 0; i < 50; i++) {
      const { look, skin } = randomLook(i % 2 ? 'f' : 'm', Math.random);
      expect(look.hairStyle).toBeLessThan(HAIR_STYLES.length);
      expect(skin).toBeLessThan(SKIN_TONES.length);
    }
  });
});

describe('uniformes', () => {
  it('todo clube tem camisa titular, reserva e retrô com cores válidas', () => {
    for (const c of [...CLUBS, ...ALL_CLUBS]) for (const k of ['camisa-1', 'camisa-2', 'camisa-retro'] as const) {
      const kit = kitOf(c.id, k);
      expect(kit.body).toMatch(/^#[0-9a-f]{6}$/i);
      expect(kit.trim).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
  it('Corinthians titular é branca; reserva é diferente', () => {
    expect(kitOf('corinthians', 'camisa-1').body).toBe('#f4f4f4');
    expect(kitOf('corinthians', 'camisa-2').body).not.toBe('#f4f4f4');
  });
});

describe('roupa e humor', () => {
  it('roupas só ficam disponíveis depois de comprar', () => {
    const s = fresh();
    expect(availableOutfits(s)).not.toContain('camisa-1');
    expect(setOutfit(s, 'camisa-1').ok).toBe(false);
    own(s, 'camisa-1');
    expect(setOutfit(s, 'camisa-1').ok).toBe(true);
    s.needs.energy = 80; s.needs.sleep = 80;
    const v = characterView(s);
    if (v.mood !== 'dormindo') expect(v.outfit).toBe('camisa-1');
  });
  it('humor segue as necessidades', () => {
    const s = fresh();
    s.now = Math.floor(s.now / DAY) * DAY + 15 * HOUR; // tarde, acordado
    s.activity = null; s.location.transit = null;
    Object.assign(s.needs, { health: 90, energy: 80, sleep: 80, satiety: 80, stress: 20, happiness: 80 });
    expect(moodOf(s)).toBe('feliz');
    s.needs.satiety = 10;
    expect(moodOf(s)).toBe('faminto');
    s.needs.energy = 10;
    expect(moodOf(s)).toBe('cansado');
    s.needs.health = 20;
    expect(moodOf(s)).toBe('doente');
  });
  it('cachecol e boné só aparecem com o item comprado', () => {
    const s = fresh();
    s.activity = null; s.job = null;
    expect(characterView(s).cap).toBe(false);
    own(s, 'bone');
    s.needs.energy = 80; s.needs.sleep = 80;
    s.now = Math.floor(s.now / DAY) * DAY + 15 * HOUR;
    expect(characterView(s).cap).toBe(true);
    ensureAvatar(s).cap = false;
    expect(characterView(s).cap).toBe(false);
  });
});

describe('atributos', () => {
  it('seis atributos entre 0 e 100 que reagem ao estado', () => {
    const s = fresh();
    const a = attributesOf(s);
    expect(a).toHaveLength(6);
    for (const x of a) { expect(x.value).toBeGreaterThanOrEqual(0); expect(x.value).toBeLessThanOrEqual(100); }
    const before = a.find((x) => x.id === 'estilo')!.value;
    own(s, 'roupas'); own(s, 'camisa-1');
    expect(attributesOf(s).find((x) => x.id === 'estilo')!.value).toBeGreaterThan(before);
    s.needs.stress = 100;
    expect(attributesOf(s).find((x) => x.id === 'mente')!.value).toBeLessThan(a.find((x) => x.id === 'mente')!.value);
  });
});
