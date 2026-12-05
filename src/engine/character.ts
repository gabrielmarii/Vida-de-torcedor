// Personagem: aparência, roupa, humor visível e atributos derivados do estado do jogo.
// Tudo aqui é puro (sem UI). A tela de personagem só desenha o que este módulo calcula.

import { clubById } from '../data/clubs';
import { fanLevel } from '../data/progression';
import { EDU_ORDER } from '../data/jobs';
import { weatherOf } from './narration';
import { liveFixture } from './live';
import { statusAt } from './sim';
import { DAY, hourOf, startOfDay } from './time';
import type { Avatar, AvatarLook, GameState, OutfitChoice } from './types';

// ---------- Opções de aparência ----------

export const SKIN_TONES = ['#f2d3b1', '#e0b48c', '#c68b5f', '#9c6440', '#6e4428', '#47301c'];
export const HAIR_COLORS = [
  { name: 'Preto', hex: '#1b1412' }, { name: 'Castanho escuro', hex: '#3a2316' }, { name: 'Castanho', hex: '#5b3a22' },
  { name: 'Loiro escuro', hex: '#9a7440' }, { name: 'Loiro', hex: '#d9b866' }, { name: 'Ruivo', hex: '#a8481f' },
  { name: 'Grisalho', hex: '#8f8f95' }, { name: 'Platinado', hex: '#e7e3d6' },
];
export const EYE_COLORS = [
  { name: 'Castanhos', hex: '#4a2c17' }, { name: 'Pretos', hex: '#171313' }, { name: 'Mel', hex: '#9a6a1c' },
  { name: 'Verdes', hex: '#3f7a4a' }, { name: 'Azuis', hex: '#3c6fb0' },
];
export const HAIR_STYLES = ['Curto', 'Raspado', 'Social', 'Cacheado', 'Longo', 'Rabo de cavalo', 'Black power', 'Careca', 'Coque', 'Ondulado'];
export const BROW_STYLES = ['Naturais', 'Grossas', 'Finas'];
export const BEARD_STYLES = ['Sem barba', 'Barba por fazer', 'Barba cheia', 'Cavanhaque', 'Bigode'];
export const GLASSES_STYLES = ['Sem óculos', 'Redondo', 'Quadrado', 'Escuros'];
export const BUILDS = ['Magro', 'Médio', 'Forte'];

export const OUTFIT_LABEL: Record<OutfitChoice, string> = {
  auto: 'Automático', casual: 'Casual', social: 'Social', novo: 'Look novo',
  'camisa-1': 'Camisa titular', 'camisa-2': 'Camisa reserva', 'camisa-retro': 'Camisa retrô',
};

/** Aparência inicial coerente com o gênero e com o avatar (emoji) de saves antigos. */
export function defaultLook(gender: 'm' | 'f' | 'x', emoji = ''): AvatarLook {
  const fem = gender === 'f' || /👩|🧕|👱‍♀️/.test(emoji);
  const look: AvatarLook = {
    hairStyle: fem ? 4 : 0, hairColor: 1, eyes: 0, brows: 0, beard: 0, glasses: 0, build: 1,
    outfit: 'auto', cap: true, scarf: true,
  };
  if (/🧔/.test(emoji)) look.beard = 2;
  if (/👱/.test(emoji)) look.hairColor = 4;
  if (/🧑‍🦱|👩‍🦱/.test(emoji)) look.hairStyle = 3;
  if (/🧑‍🦰|👩‍🦰/.test(emoji)) look.hairColor = 5;
  if (/👨‍🦲/.test(emoji)) look.hairStyle = 7;
  if (/🧕/.test(emoji)) look.hairStyle = 7;
  return look;
}

/** Saves antigos ganham a aparência desenhada sem perder o avatar escolhido. */
export function ensureAvatar(s: GameState): AvatarLook {
  const a = s.character.avatar as Avatar;
  if (!a.look) a.look = defaultLook(s.character.gender, a.emoji);
  const l = a.look;
  const d = defaultLook(s.character.gender);
  for (const k of Object.keys(d) as (keyof AvatarLook)[]) if (l[k] === undefined) (l as unknown as Record<string, unknown>)[k] = d[k];
  return l;
}

export function randomLook(gender: 'm' | 'f' | 'x', rnd: () => number = Math.random): { look: AvatarLook; skin: number } {
  const pick = (n: number) => Math.floor(rnd() * n);
  const fem = gender === 'f' || (gender === 'x' && rnd() < 0.5);
  const hairStyle = fem ? [3, 4, 5, 6, 8, 9][pick(6)] : [0, 1, 2, 3, 6, 7, 9][pick(7)];
  return {
    skin: pick(SKIN_TONES.length),
    look: {
      hairStyle, hairColor: pick(HAIR_COLORS.length), eyes: pick(EYE_COLORS.length), brows: pick(BROW_STYLES.length),
      beard: fem ? 0 : rnd() < 0.45 ? 1 + pick(4) : 0, glasses: rnd() < 0.3 ? 1 + pick(3) : 0, build: pick(BUILDS.length),
      outfit: 'auto', cap: true, scarf: true,
    },
  };
}

/** Texto curto usado como "emoji" legado (telefone, fotos). */
export function legacyEmoji(look: AvatarLook, gender: 'm' | 'f' | 'x'): string {
  if (look.hairStyle === 7) return gender === 'f' ? '👩‍🦲' : '👨‍🦲';
  if (look.beard >= 2) return '🧔';
  if (gender === 'f') return look.hairColor === 4 ? '👱‍♀️' : '👩';
  return look.hairColor === 4 ? '👱‍♂️' : look.hairStyle === 3 ? '🧑‍🦱' : '🧑';
}

// ---------- Uniformes ----------

export interface Kit {
  body: string;
  trim: string;
  pattern: 'solid' | 'vstripes' | 'hoops' | 'sash';
  stripe?: string;
}

const HOME_KITS: Record<string, Kit> = {
  corinthians: { body: '#f4f4f4', trim: '#111111', pattern: 'solid' },
  santos: { body: '#f4f4f4', trim: '#111111', pattern: 'solid' },
  flamengo: { body: '#c4161c', trim: '#111111', pattern: 'hoops', stripe: '#111111' },
  gremio: { body: '#0d80c4', trim: '#111111', pattern: 'vstripes', stripe: '#111111' },
  botafogo: { body: '#111111', trim: '#f4f4f4', pattern: 'vstripes', stripe: '#f4f4f4' },
  'atletico-mg': { body: '#111111', trim: '#f4f4f4', pattern: 'vstripes', stripe: '#f4f4f4' },
  vasco: { body: '#111111', trim: '#f4f4f4', pattern: 'sash', stripe: '#f4f4f4' },
  fluminense: { body: '#7a1f3d', trim: '#f4f4f4', pattern: 'vstripes', stripe: '#0d6b3d' },
  'sao-paulo': { body: '#f4f4f4', trim: '#d8232a', pattern: 'hoops', stripe: '#111111' },
  'ceara': { body: '#111111', trim: '#f4f4f4', pattern: 'vstripes', stripe: '#f4f4f4' },
  'ponte-preta': { body: '#111111', trim: '#f4f4f4', pattern: 'vstripes', stripe: '#f4f4f4' },
};

/** Uniforme do clube. Reserva inverte as cores; retrô usa listras clássicas. */
export function kitOf(clubId: string, kind: 'camisa-1' | 'camisa-2' | 'camisa-retro'): Kit {
  const c = clubById(clubId);
  const home: Kit = HOME_KITS[clubId] ?? { body: c.colors[0], trim: c.colors[1], pattern: 'solid' };
  if (kind === 'camisa-1') return home;
  if (kind === 'camisa-2') {
    const light = (h: string) => (parseInt(h.slice(1, 3), 16) * 299 + parseInt(h.slice(3, 5), 16) * 587 + parseInt(h.slice(5, 7), 16) * 114) / 1000 > 190;
    const alt = light(home.body) ? (light(home.trim) ? '#1d2a4a' : home.trim) : '#f4f4f4';
    return { body: alt, trim: light(alt) ? home.body : home.trim, pattern: 'solid' };
  }
  return { body: home.trim === '#f4f4f4' || home.trim === c.colors[1] ? home.body : home.trim, trim: home.body === '#f4f4f4' ? '#111111' : '#f4f4f4', pattern: 'vstripes', stripe: home.pattern === 'solid' ? c.colors[1] : (home.stripe ?? c.colors[1]) };
}

// ---------- O que o personagem vive agora ----------

export type Mood = 'feliz' | 'normal' | 'triste' | 'cansado' | 'estressado' | 'faminto' | 'doente' | 'dormindo' | 'torcendo';

export interface CharacterView {
  mood: Mood;
  outfit: Exclude<OutfitChoice, 'auto'> | 'pijama';
  outfitReason: string;
  scene: 'casa' | 'trabalho' | 'estadio' | 'viagem' | 'rua' | 'bar';
  night: boolean;
  rain: boolean;
  temp: number;
  cap: boolean;
  scarf: boolean;
  line: string;
  /** o clube joga hoje */
  gameDay: boolean;
}

export const MOOD_LABEL: Record<Mood, string> = {
  feliz: 'Feliz', normal: 'Tranquilo', triste: 'Desanimado', cansado: 'Cansado', estressado: 'Estressado',
  faminto: 'Com fome', doente: 'Mal de saúde', dormindo: 'Dormindo', torcendo: 'Torcendo',
};
export const MOOD_EMOJI: Record<Mood, string> = {
  feliz: '😄', normal: '🙂', triste: '😔', cansado: '🥱', estressado: '😤', faminto: '🍽️', doente: '🤒', dormindo: '😴', torcendo: '📣',
};

export const hasItem = (s: GameState, itemId: string) => s.inventory.some((i) => i.itemId === itemId);

/** Roupas que o personagem pode usar agora (as de loja dependem de ter comprado). */
export function availableOutfits(s: GameState): OutfitChoice[] {
  const out: OutfitChoice[] = ['auto', 'casual', 'social'];
  if (hasItem(s, 'roupas')) out.push('novo');
  for (const k of ['camisa-1', 'camisa-2', 'camisa-retro'] as const) if (hasItem(s, k)) out.push(k);
  return out;
}

function playsToday(s: GameState): boolean {
  const my = s.character.clubId;
  const d0 = startOfDay(s.now);
  return s.league.fixtures.some((f) => !f.played && (f.home === my || f.away === my) && f.kickoff >= d0 && f.kickoff < d0 + DAY);
}

export function moodOf(s: GameState): Mood {
  const n = s.needs;
  const st = statusAt(s);
  if (st.status === 'sono') return 'dormindo';
  const live = liveFixture(s);
  if (live && (live.home === s.character.clubId || live.away === s.character.clubId)) return 'torcendo';
  if (n.health < 35) return 'doente';
  if (n.energy < 22 || n.sleep < 22) return 'cansado';
  if (n.satiety < 22) return 'faminto';
  if (n.stress > 72) return 'estressado';
  if (n.happiness < 28) return 'triste';
  if (n.happiness > 68 && n.stress < 55) return 'feliz';
  return 'normal';
}

const LINES: Record<Mood, string[]> = {
  feliz: ['A vida está boa. Bora pro jogo!', 'Dia leve. Sem reclamar.', 'Coração tranquilo e time em forma.'],
  normal: ['Dia normal. Vamos tocando.', 'Tudo no eixo por aqui.', 'Sem pressa. Um passo por vez.'],
  triste: ['Estou meio pra baixo. Um jogo ajudaria.', 'Preciso espairecer com os amigos.', 'Dia pesado. Quero colo e um pastel.'],
  cansado: ['Estou morto. Preciso dormir.', 'Meus olhos estão pesados.', 'Se deitar agora, apago.'],
  estressado: ['Cabeça cheia. Preciso respirar.', 'Muita coisa ao mesmo tempo.', 'Hora de uma pausa, antes que estoure.'],
  faminto: ['Meu estômago está roncando.', 'Preciso comer alguma coisa já.', 'Fome de leão. Rango!'],
  doente: ['Não estou bem. Melhor cuidar da saúde.', 'Corpo pedindo socorro.', 'Quero um médico e uma sopa.'],
  dormindo: ['Zzz…', 'Zzz… gol… Zzz…'],
  torcendo: ['VAMOS, MEU TIME!', 'Não tira o olho da bola!', 'Coração na boca!'],
};

export function characterView(s: GameState): CharacterView {
  const look = s.character.avatar.look ?? defaultLook(s.character.gender, s.character.avatar.emoji);
  const mood = moodOf(s);
  const st = statusAt(s);
  const w = weatherOf(s.location.cityId, s.now);
  const h = hourOf(s.now);
  const gameDay = playsToday(s);
  const live = liveFixture(s);
  const myLive = !!live && (live.home === s.character.clubId || live.away === s.character.clubId);
  const entry = live ? s.matchLog.find((e) => e.fixtureId === live.id) : undefined;
  const away = s.location.cityId !== s.character.homeCityId;
  let scene: CharacterView['scene'] = 'casa';
  if (s.location.transit) scene = 'viagem';
  else if (s.activity?.kind === 'estadio' || (myLive && entry?.how === 'estadio')) scene = 'estadio';
  else if (s.activity?.kind === 'bar-jogo' || (myLive && entry?.how === 'bar')) scene = 'bar';
  else if (st.status === 'trabalho') scene = 'trabalho';
  else if (away || st.status === 'atividade') scene = 'rua';

  const avail = availableOutfits(s);
  let outfit: CharacterView['outfit'];
  let reason: string;
  if (mood === 'dormindo') { outfit = 'pijama'; reason = 'Hora de dormir'; }
  else if (look.outfit !== 'auto' && avail.includes(look.outfit)) { outfit = look.outfit as CharacterView['outfit']; reason = 'Escolhida por você'; }
  else if (st.status === 'trabalho' || s.activity?.kind === 'trabalho') { outfit = 'social'; reason = 'Expediente'; }
  else if ((myLive || gameDay || scene === 'estadio') && (hasItem(s, 'camisa-1') || hasItem(s, 'camisa-2') || hasItem(s, 'camisa-retro'))) {
    outfit = hasItem(s, 'camisa-1') ? 'camisa-1' : hasItem(s, 'camisa-2') ? 'camisa-2' : 'camisa-retro'; reason = 'Dia de jogo do seu time';
  } else if (hasItem(s, 'roupas') && (h >= 18 || scene === 'rua')) { outfit = 'novo'; reason = 'Saída'; }
  else { outfit = 'casual'; reason = 'Dia a dia'; }

  const showClubStuff = outfit.startsWith('camisa') || myLive || gameDay || scene === 'estadio';
  const lines = LINES[mood];
  const line = lines[Math.abs(Math.floor(s.now / (6 * 3600000)) + s.character.firstName.length) % lines.length];
  return {
    mood, outfit, outfitReason: reason, scene,
    night: h >= 19 || h < 6, rain: w.text === 'chuva', temp: w.temp,
    cap: look.cap && hasItem(s, 'bone') && mood !== 'dormindo' && outfit !== 'social',
    scarf: look.scarf && hasItem(s, 'cachecol') && showClubStuff && mood !== 'dormindo',
    line, gameDay,
  };
}

// ---------- Atributos ----------

export interface Attribute { id: string; label: string; emoji: string; value: number; hint: string }

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function attributesOf(s: GameState): Attribute[] {
  const n = s.needs;
  const friends = s.people.filter((p) => p.role === 'amigo' || p.role === 'parceiro');
  const avgAff = friends.length ? friends.reduce((a, p) => a + p.affinity, 0) / friends.length : 0;
  const eduIdx = EDU_ORDER.indexOf(s.education.level);
  const wardrobe = ['roupas', 'camisa-1', 'camisa-2', 'camisa-retro', 'bone', 'cachecol'].filter((i) => hasItem(s, i)).length;
  const career = s.job ? s.job.performance * 0.6 + eduIdx * 8 + 10 : eduIdx * 8;
  return [
    { id: 'fisico', label: 'Físico', emoji: '💪', value: clamp(n.health * 0.55 + n.energy * 0.45), hint: 'Saúde e energia' },
    { id: 'mente', label: 'Equilíbrio', emoji: '🧘', value: clamp((100 - n.stress) * 0.5 + n.happiness * 0.3 + n.sleep * 0.2), hint: 'Estresse, humor e sono' },
    { id: 'social', label: 'Social', emoji: '🤝', value: clamp(Math.min(friends.length, 8) * 5 + avgAff * 0.6), hint: 'Amigos e proximidade' },
    { id: 'carreira', label: 'Carreira', emoji: '💼', value: clamp(career), hint: 'Desempenho e estudos' },
    { id: 'estilo', label: 'Estilo', emoji: '🧢', value: clamp(wardrobe * 14 + (hasItem(s, 'roupas') ? 8 : 0) + 6), hint: 'Roupas e itens do clube' },
    { id: 'torcedor', label: 'Torcedor', emoji: '❤️', value: clamp(s.fan.passion * 0.5 + s.fan.reputation * 0.3 + fanLevel(s.fan.xp).level * 2), hint: 'Paixão, reputação e nível' },
  ];
}

// ---------- Ações (usadas via run(s => ...)) ----------

export function setLook(s: GameState, patch: Partial<AvatarLook> & { skin?: number }): { ok: boolean; msg: string } {
  const look = ensureAvatar(s);
  const { skin, ...rest } = patch;
  Object.assign(look, rest);
  if (skin !== undefined) s.character.avatar.skin = Math.max(0, Math.min(SKIN_TONES.length - 1, skin));
  s.character.avatar.emoji = legacyEmoji(look, s.character.gender);
  return { ok: true, msg: 'Visual atualizado.' };
}

export function setOutfit(s: GameState, outfit: OutfitChoice): { ok: boolean; msg: string } {
  if (!availableOutfits(s).includes(outfit)) return { ok: false, msg: 'Você ainda não tem essa roupa.' };
  ensureAvatar(s).outfit = outfit;
  return { ok: true, msg: outfit === 'auto' ? 'Agora ele se veste sozinho.' : `Vestindo: ${OUTFIT_LABEL[outfit].toLowerCase()}.` };
}
