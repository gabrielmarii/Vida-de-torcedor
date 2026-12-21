// Coleções do torcedor: bolas oficiais, cachecóis, revistas, pôsteres, moedas, medalhas, figurinhas com troca,
// quadro de autografadas, troca de camisa entre torcedores (com risco de falsa) e almanaque do clube.
import {
  ALBUM_PRIZE, ALBUM_TOTAL, ALMANAC_CHAPTERS, ALMANAC_PRICE, COL_CATEGORY, COL_EMOJI, COL_LABEL, PACK_PRICE, PACK_SIZE, STICKERS_PER_CLUB,
  colCondition, colPrice, colRarity, colRef, foundedOf, stickerList, stickerSlot, subjectsOf, ALBUM_CLUBS, type ColInfo, type ColKind,
} from '../data/collections';
import { CLUBS, clubById } from '../data/clubs';
import { HIST_TITLES } from '../data/titles';
import { rarityOf, shirtTeams, retroCondition, shirtKey, RARITY_LABEL, conditionLabel, type ShirtInfo, type ShirtKind } from '../data/shirts';
import { charge, type PayMethod } from './finance';
import { shopPrice } from './socio';
import { addXp } from './achievements';
import { recordMemory, clubHue } from './memories';
import { shirtPrice } from '../data/shirts';
import { cityById } from '../data/cities';
import { createRng, hashSeed } from './rng';
import { shirtsOf, shirtTitle, nowYear, shirtWorth } from './shirts';
import { clamp, uid, brl } from './util';
import { DAY } from './time';
import { shortName } from './people';
import type { GameState, OwnedItem, Person } from './types';

type Res = { ok: boolean; msg: string };
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export interface CollectionsState {
  /** figurinhas coladas/repetidas: slot -> quantidade */
  stickers: Record<string, number>;
  packs: number;
  /** páginas (clube+ano) já premiadas e álbuns completos */
  pages: string[];
  albums: number[];
  /** clubes com almanaque e capítulos lidos */
  almanac: Record<string, number[]>;
  /** ofertas de troca de camisa já examinadas: chave -> achou suspeita? */
  inspected: Record<string, boolean>;
  tradedOffers: string[];
  medals: string[];
}

export function ensureCollections(s: GameState): CollectionsState {
  const c = (s as { collections?: CollectionsState }).collections;
  if (c) return c;
  const n: CollectionsState = { stickers: {}, packs: 0, pages: [], albums: [], almanac: {}, inspected: {}, tradedOffers: [], medals: [] };
  (s as { collections?: CollectionsState }).collections = n;
  return n;
}

export const colItems = (s: GameState) => s.inventory.filter((i): i is OwnedItem & { col: ColInfo } => !!i.col);
export const ownsCol = (s: GameState, ref: string) => colItems(s).some((i) => i.col.ref === ref);

// ---------- Compra de peças ----------
export interface ColOffer { ref: string; name: string; price: number; rarity: ColInfo['rarity']; condition: number; err: string | null; label: string }

const subjectName = (kind: ColKind, id: string) => subjectsOf(kind).find((x) => x.id === id)?.name ?? id;

export function colName(kind: ColKind, subject: string, season: number): string {
  const sub = subjectName(kind, subject);
  switch (kind) {
    case 'bola': return `Bola oficial ${sub} ${season}`;
    case 'cachecol': return `Cachecol ${sub} ${season}`;
    case 'revista': return `Revista de futebol: ${sub} ${season}`;
    case 'poster': return `Pôster ${sub} ${season}`;
    case 'moeda': return `Moeda comemorativa ${sub} ${season}`;
    default: return `Medalha ${sub}`;
  }
}

export function colOffer(s: GameState, kind: ColKind, subject: string, season: number): ColOffer {
  const now = nowYear(s);
  const ref = colRef(kind, subject, season);
  const sub = subjectsOf(kind).find((x) => x.id === subject);
  const rarity = colRarity(kind, subject, season, now);
  let price = colPrice(kind, subject, season, now);
  const mine = (kind === 'cachecol' || kind === 'revista' || kind === 'poster') && subject === s.character.clubId;
  if (mine) price = shopPrice(s, price, true);
  let err: string | null = null;
  if (!sub || !sub.ok(season, now)) err = 'Essa edição não existe.';
  else if (ownsCol(s, ref)) err = 'Você já tem essa peça.';
  return { ref, name: colName(kind, subject, season), price, rarity, condition: colCondition(kind, subject, season, now), err, label: COL_LABEL[kind] };
}

function pushCol(s: GameState, kind: ColKind, subject: string, season: number, price: number, note: string, extra: Partial<ColInfo> = {}): OwnedItem {
  const now = nowYear(s);
  const club = CLUBS.find((c) => c.id === subject);
  const info: ColInfo = { kind, ref: colRef(kind, subject, season), subject, season, rarity: colRarity(kind, subject, season, now), condition: colCondition(kind, subject, season, now), clubId: club?.id, ...extra };
  const it: OwnedItem = {
    id: uid(s, 'i'), itemId: `col:${info.ref}`, name: colName(kind, subject, season), category: COL_CATEGORY[kind], acquiredAt: s.now,
    note, displayed: false, value: price, col: info,
  };
  s.inventory.push(it);
  return it;
}

export function buyCol(s: GameState, kind: ColKind, subject: string, season: number, pay: PayMethod): Res {
  if (kind === 'medalha') return fail('Medalha não se compra: se conquista.');
  const o = colOffer(s, kind, subject, season);
  if (o.err) return fail(o.err);
  const res = charge(s, o.price, 'compras', o.name, pay);
  if (!res.ok) return fail(res.error!);
  const it = pushCol(s, kind, subject, season, o.price, `${RARITY_LABEL[o.rarity]} • ${conditionLabel(o.condition)}`);
  s.needs.happiness = clamp(s.needs.happiness + (o.rarity === 'comum' ? 2 : 5));
  if (it.col!.clubId === s.character.clubId) s.fan.passion = clamp(s.fan.passion + 1);
  if (o.rarity !== 'comum') {
    recordMemory(s, { key: `col:${o.ref}`, category: 'colecao', art: COL_EMOJI[kind], title: `${COL_LABEL[kind]} ${RARITY_LABEL[o.rarity].toLowerCase()} na coleção`, desc: `${o.name}. Achado de colecionador.`, place: cityById(s.location.cityId).name, hue: 45, details: [{ label: 'Peça', value: o.name }, { label: 'Valor', value: brl(o.price) }] });
  }
  addXp(s, o.rarity === 'comum' ? 2 : 6);
  const med = claimMedals(s);
  return ok(`Comprada: ${o.name}.${med.length ? ` Medalha: ${med.join(', ')} 🏅` : ''}`);
}

/** Revista: ler dá uma curiosidade, uma vez por exemplar. */
export function readMagazine(s: GameState, invId: string): Res {
  const it = s.inventory.find((x) => x.id === invId);
  if (!it?.col || it.col.kind !== 'revista') return fail('Revista não encontrada.');
  if (it.col.read) return fail('Você já leu essa revista.');
  it.col.read = true;
  s.needs.happiness = clamp(s.needs.happiness + 3);
  s.needs.stress = clamp(s.needs.stress - 2);
  const club = CLUBS.find((c) => c.id === it.col!.subject);
  const line = club ? `Em ${it.col.season}, o ${club.short} fazia a torcida lotar o ${club.stadium}.` : 'Uma edição para guardar.';
  return ok(`Leu a revista. ${line} 📰`);
}

// ---------- Valorização mensal ----------
export function collectionsMonthly(s: GameState) {
  for (const i of colItems(s)) {
    const r = i.col.rarity === 'lendaria' ? 0.02 : i.col.rarity === 'rara' ? 0.01 : 0.002;
    if (i.col.kind !== 'medalha') i.value = Math.round(i.value * (1 + r));
  }
  claimMedals(s);
}

// ---------- Medalhas ----------
export interface MedalDef { id: string; name: string; desc: string; test: (s: GameState) => boolean }
const stubs = (s: GameState) => s.inventory.filter((i) => i.stub).length;
export const MEDALS: MedalDef[] = [
  { id: 'estreia', name: 'Estreia na arquibancada', desc: 'Guardou o primeiro ingresso de lembrança.', test: (s) => stubs(s) >= 1 },
  { id: 'ingressos-10', name: 'Fiel da Geral', desc: '10 ingressos de lembrança guardados.', test: (s) => stubs(s) >= 10 },
  { id: 'ingressos-25', name: 'Presença de ouro', desc: '25 ingressos de lembrança guardados.', test: (s) => stubs(s) >= 25 },
  { id: 'colecionador', name: 'Colecionador', desc: '15 peças na coleção.', test: (s) => s.inventory.length >= 15 },
  { id: 'camisas-5', name: 'Guarda-roupa de torcedor', desc: '5 camisas na coleção.', test: (s) => shirtsOf(s).length >= 5 },
  { id: 'album', name: 'Álbum completo', desc: 'Completou um álbum de figurinhas.', test: (s) => ensureCollections(s).albums.length >= 1 },
  { id: 'lendaria', name: 'Peça lendária', desc: 'Tem uma peça lendária.', test: (s) => [...colItems(s).map((i) => i.col.rarity), ...shirtsOf(s).map((i) => i.shirt.rarity)].includes('lendaria') },
];

/** Entrega as medalhas merecidas (idempotente). Medalha é item da vitrine, não se compra. */
export function claimMedals(s: GameState): string[] {
  const c = ensureCollections(s);
  const got: string[] = [];
  for (const m of MEDALS) {
    if (c.medals.includes(m.id) || !m.test(s)) continue;
    c.medals.push(m.id);
    const it = pushCol(s, 'medalha', m.id, nowYear(s), 0, m.desc);
    it.name = `Medalha: ${m.name}`;
    it.col!.rarity = m.id === 'lendaria' ? 'lendaria' : 'rara';
    got.push(m.name);
  }
  return got;
}

// ---------- Figurinhas ----------
export const stickerYear = (s: GameState) => nowYear(s);
const stickerCount = (s: GameState, slot: string) => ensureCollections(s).stickers[slot] ?? 0;

export function albumProgress(s: GameState) {
  const y = stickerYear(s);
  const list = stickerList(y);
  const have = list.filter((d) => stickerCount(s, d.slot) > 0).length;
  const dupes = list.reduce((a, d) => a + Math.max(0, stickerCount(s, d.slot) - 1), 0);
  const perClub = ALBUM_CLUBS.map((c) => ({ clubId: c.id, have: list.filter((d) => d.clubId === c.id && stickerCount(s, d.slot) > 0).length }));
  return { year: y, total: ALBUM_TOTAL, have, dupes, perClub, list };
}

/** Abre um pacote: cinco figurinhas sorteadas (o escudo brilhante é raro). Páginas e álbum completos rendem prêmio. */
export function openPack(s: GameState, pay: PayMethod): Res {
  const c = ensureCollections(s);
  const res = charge(s, PACK_PRICE, 'compras', 'Pacote de figurinhas', pay);
  if (!res.ok) return fail(res.error!);
  const rng = createRng(hashSeed('pack', c.packs, s.character.firstName, stickerYear(s)));
  c.packs += 1;
  const y = stickerYear(s);
  const got: string[] = [];
  let fresh = 0;
  for (let i = 0; i < PACK_SIZE; i++) {
    const club = rng.pick(ALBUM_CLUBS);
    const n = rng.chance(0.07) ? 0 : rng.int(1, STICKERS_PER_CLUB - 1);
    const slot = stickerSlot(y, club.id, n);
    if (!c.stickers[slot]) fresh++;
    c.stickers[slot] = (c.stickers[slot] ?? 0) + 1;
    got.push(slot);
  }
  s.needs.happiness = clamp(s.needs.happiness + 2);
  const extra = rewardAlbum(s);
  return ok(`Pacote aberto: ${fresh} nova${fresh === 1 ? '' : 's'} e ${PACK_SIZE - fresh} repetida${PACK_SIZE - fresh === 1 ? '' : 's'}.${extra ? ' ' + extra : ''}`);
}

function rewardAlbum(s: GameState): string {
  const c = ensureCollections(s);
  const p = albumProgress(s);
  const msgs: string[] = [];
  for (const pc of p.perClub) {
    const key = `${p.year}:${pc.clubId}`;
    if (pc.have === STICKERS_PER_CLUB && !c.pages.includes(key)) {
      c.pages.push(key);
      s.needs.happiness = clamp(s.needs.happiness + 4);
      addXp(s, 8);
      msgs.push(`Página do ${clubById(pc.clubId).short} completa! 🎉`);
    }
  }
  if (p.have === p.total && !c.albums.includes(p.year)) {
    c.albums.push(p.year);
    s.finance.balance += ALBUM_PRIZE;
    addXp(s, 40);
    recordMemory(s, { key: `album-figurinhas:${p.year}`, category: 'colecao', art: '📒', title: `Álbum de figurinhas ${p.year} completo`, desc: `Todas as ${p.total} figurinhas coladas. A editora mandou ${brl(ALBUM_PRIZE)} de prêmio.`, place: cityById(s.location.cityId).name, hue: 45, details: [{ label: 'Prêmio', value: brl(ALBUM_PRIZE) }] });
    msgs.push(`ÁLBUM COMPLETO! Prêmio de ${brl(ALBUM_PRIZE)}.`);
    claimMedals(s);
  }
  return msgs.join(' ');
}

/** Amigos que trocam figurinha. A pessoa tem ou não cada figurinha de forma estável (hash). */
export function friendHas(p: Person, slot: string) { return hashSeed('fhas', p.id, slot) % 100 < 52; }
export function friendNeeds(p: Person, slot: string) { return hashSeed('fneed', p.id, slot) % 100 < 58; }

export function tradeStickers(s: GameState, personId: string, give: string, want: string): Res {
  const c = ensureCollections(s);
  const p = s.people.find((x) => x.id === personId);
  if (!p) return fail('Pessoa não encontrada.');
  if ((c.stickers[give] ?? 0) < 2) return fail('Só dá para trocar figurinha repetida.');
  if ((c.stickers[want] ?? 0) > 0) return fail('Você já tem essa figurinha.');
  if (!friendHas(p, want)) return fail(`${shortName(p)} não tem essa figurinha.`);
  if (!friendNeeds(p, give)) return fail(`${shortName(p)} já tem a que você ofereceu.`);
  const key = `trade-fig-${p.id}`;
  const today = Math.floor(s.now / DAY);
  if (s.counters[key] === today) return fail(`${shortName(p)} já trocou com você hoje. Amanhã tem mais.`);
  s.counters[key] = today;
  c.stickers[give] -= 1;
  c.stickers[want] = 1;
  p.affinity = clamp(p.affinity + 2);
  p.lastContact = s.now;
  s.needs.happiness = clamp(s.needs.happiness + 3);
  const extra = rewardAlbum(s);
  return ok(`Troca feita com ${shortName(p)}! 🔄${extra ? ' ' + extra : ''}`);
}

/** Figurinhas repetidas que a pessoa ainda não tem + as que ela tem e você não. */
export function tradeOptions(s: GameState, p: Person) {
  const c = ensureCollections(s);
  const list = albumProgress(s).list;
  return {
    give: list.filter((d) => (c.stickers[d.slot] ?? 0) > 1 && friendNeeds(p, d.slot)),
    want: list.filter((d) => !(c.stickers[d.slot] > 0) && friendHas(p, d.slot)),
  };
}

// ---------- Quadro de autografadas ----------
export const FRAME_PRICE = 180;
export const frameable = (i: OwnedItem) => !!i.shirt && !i.shirt.fake && (i.shirt.kind === 'autografada' || i.shirt.rarity !== 'comum');

export function frameShirt(s: GameState, invId: string, pay: PayMethod): Res {
  const it = s.inventory.find((x) => x.id === invId);
  if (!it?.shirt) return fail('Camisa não encontrada.');
  if (it.shirt.framed) return fail('Essa já está no quadro.');
  if (!frameable(it)) return fail('Só autografadas e peças raras valem a moldura (e falsa ninguém emoldura).');
  const res = charge(s, FRAME_PRICE, 'compras', `Moldura para ${shirtTitle(it.shirt)}`, pay);
  if (!res.ok) return fail(res.error!);
  it.shirt.framed = true;
  it.displayed = true;
  s.needs.happiness = clamp(s.needs.happiness + 4);
  addXp(s, 5);
  return ok('Camisa emoldurada e pendurada na parede! 🖼️');
}

export function unframeShirt(s: GameState, invId: string): Res {
  const it = s.inventory.find((x) => x.id === invId);
  if (!it?.shirt?.framed) return fail('Essa camisa não está no quadro.');
  it.shirt.framed = false;
  return ok('Tirou do quadro. A moldura ficou guardada.');
}

// ---------- Troca de camisa entre torcedores ----------
export interface ShirtOffer { key: string; fan: string; shirt: ShirtInfo; est: number; fake: boolean }
const FANS = ['Rogerinho', 'Dona Neide', 'Tio Celso', 'Beto da Geral', 'Marcão', 'Cacá', 'Seu Osmar', 'Luana', 'Pedrão', 'Júlio'];

/** Ofertas do dia: 3 torcedores com camisa para trocar. Em peças raras a chance de falsa é alta. */
export function shirtOffers(s: GameState): ShirtOffer[] {
  const day = Math.floor(s.now / DAY);
  const y = nowYear(s);
  const teams = shirtTeams().filter((t) => !t.national);
  const out: ShirtOffer[] = [];
  for (let i = 0; i < 3; i++) {
    const h = hashSeed('troca', day, i, s.character.firstName);
    const team = teams[h % teams.length];
    const kind: ShirtKind = h % 3 === 0 ? 'retro' : h % 3 === 1 ? 'reserva' : 'titular';
    const season = kind === 'retro' ? 1985 + (h % Math.max(1, y - 1985 - 3)) : y - (h % 3);
    const kind2: ShirtKind = kind === 'retro' ? 'retro' : season === y ? kind : 'retro';
    const rarity = rarityOf(team.id, season, kind2);
    const risk = rarity === 'lendaria' ? 55 : rarity === 'rara' ? 35 : 6;
    const fake = hashSeed('fake', day, i, team.id) % 100 < risk;
    const shirt: ShirtInfo = { teamId: team.id, teamName: team.name, season, kind: kind2, size: 'M', condition: kind2 === 'retro' ? retroCondition(team.id, season) : 85, rarity, worn: 0 };
    out.push({ key: `${day}:${i}`, fan: FANS[(h >>> 3) % FANS.length], shirt, est: shirtPrice(team.id, season, kind2, y), fake });
  }
  return out;
}

/** Examinar a etiqueta: grátis, mas nem sempre pega a falsa. */
export function inspectOffer(s: GameState, key: string): Res {
  const c = ensureCollections(s);
  const o = shirtOffers(s).find((x) => x.key === key);
  if (!o) return fail('Essa oferta já passou.');
  if (key in c.inspected) return fail('Você já examinou essa camisa.');
  const caught = o.fake && hashSeed('insp', key, s.character.firstName) % 100 < 65;
  c.inspected[key] = caught;
  return ok(caught ? 'A etiqueta está torta e o escudo é de outra cor... parece FALSA. ⚠️' : 'Parece original. Mas nem sempre dá para ter certeza.');
}

export function tradeShirt(s: GameState, offerKey: string, giveInvId: string): Res {
  const c = ensureCollections(s);
  const o = shirtOffers(s).find((x) => x.key === offerKey);
  if (!o) return fail('Essa oferta já passou.');
  if (c.tradedOffers.includes(offerKey)) return fail('Você já trocou com esse torcedor hoje.');
  const mine = s.inventory.find((x) => x.id === giveInvId);
  if (!mine?.shirt) return fail('Escolha uma camisa sua para a troca.');
  if (mine.shirt.framed) return fail('Essa está na moldura. Tire do quadro antes.');
  c.tradedOffers.push(offerKey);
  s.inventory = s.inventory.filter((x) => x.id !== giveInvId);
  const sh = { ...o.shirt, size: mine.shirt.size, fake: o.fake || undefined };
  const name = shirtTitle(sh);
  s.inventory.push({
    id: uid(s, 'i'), itemId: `camisa:${shirtKey(sh.teamId, sh.season, sh.kind)}`, name: `${name} (troca com ${o.fan})`, category: 'camisa', acquiredAt: s.now,
    note: `${RARITY_LABEL[sh.rarity]} • tam. ${sh.size} • ${conditionLabel(sh.condition)}`, displayed: false, value: o.est, shirt: sh,
  });
  s.needs.happiness = clamp(s.needs.happiness + 3);
  if (o.fake) return ok(`Trocou com ${o.fan}. Ela parece boa... mas vale conferir a autenticidade.`);
  return ok(`Trocou com ${o.fan}: ${name}. Deu certo! 🔄`);
}

export const CHECK_PRICE = 40;
/** Conferir autenticidade na loja: revela se a peça é falsa. */
export function authenticate(s: GameState, invId: string, pay: PayMethod): Res {
  const it = s.inventory.find((x) => x.id === invId);
  if (!it?.shirt) return fail('Camisa não encontrada.');
  if (it.shirt.checked) return fail('Essa camisa já foi conferida.');
  const res = charge(s, CHECK_PRICE, 'compras', 'Conferir autenticidade da camisa', pay);
  if (!res.ok) return fail(res.error!);
  it.shirt.checked = true;
  if (it.shirt.fake) {
    it.note = `FALSA • ${it.note}`;
    s.needs.happiness = clamp(s.needs.happiness - 5);
    return ok('Era falsa. 😞 Perdeu a graça, vale quase nada.');
  }
  it.note = `Autêntica • ${it.note}`;
  it.shirt.rarity !== 'comum' && (s.needs.happiness = clamp(s.needs.happiness + 3));
  return ok('Autêntica, com certificado! ✅');
}

// ---------- Almanaque do clube ----------
export const almanacOf = (s: GameState) => ensureCollections(s).almanac;

export function buyAlmanac(s: GameState, clubId: string, pay: PayMethod): Res {
  const c = ensureCollections(s);
  if (c.almanac[clubId]) return fail('Você já tem o almanaque desse clube.');
  const price = shopPrice(s, ALMANAC_PRICE, clubId === s.character.clubId);
  const res = charge(s, price, 'compras', `Almanaque ${clubById(clubId).name}`, pay);
  if (!res.ok) return fail(res.error!);
  c.almanac[clubId] = [];
  return ok(`Almanaque do ${clubById(clubId).name} comprado. 📘`);
}

export function almanacChapter(clubId: string, ch: number): { title: string; lines: string[] } {
  const c = clubById(clubId);
  const hist = HIST_TITLES[clubId];
  const t = ALMANAC_CHAPTERS[ch];
  if (ch === 0) {
    const f = foundedOf(clubId);
    return { title: t, lines: [f ? `${c.name} foi fundado em ${f}.` : `${c.name} tem história própria.`, `Cores: ${c.colors[0]} e ${c.colors[1]}. Sede em ${cityById(c.cityId).name}.`] };
  }
  if (ch === 1) return { title: t, lines: [`${c.stadium}, com capacidade para ${c.capacity.toLocaleString('pt-BR')} torcedores.`, c.capacity > 50000 ? 'Um gigante: o som da torcida se ouve de longe.' : 'Casa pequena e quente, onde a torcida fica colada no gramado.'] };
  if (ch === 2) {
    const rows = (ROSTERSOF(clubId)).slice(0, 4);
    return { title: t, lines: rows.length ? rows.map((r) => `${r} • peça-chave do elenco atual.`) : ['O elenco será revelado na próxima edição.'] };
  }
  if (ch === 3) return { title: t, lines: c.rivals.length ? c.rivals.map((r) => `Rival: ${clubById(r).name}. Jogo que para a cidade.`) : ['Rivalidade ainda em construção.'] };
  const keys = hist ? (Object.keys(hist) as (keyof typeof hist)[]).filter((k) => hist[k]?.years.length) : [];
  return { title: t, lines: keys.length ? keys.slice(0, 6).map((k) => `${k}: ${hist![k]!.years.length}x (último em ${Math.max(...hist![k]!.years)})`) : ['Sem títulos nacionais registrados.'] };
}
import { ROSTERS } from '../data/rosters';
const ROSTERSOF = (id: string) => (ROSTERS[id] ?? []).slice().sort((a, b) => b[4] - a[4]).map((r) => r[1]);

/** Lê um capítulo (uma vez por dia por almanaque). Todos os 5 lidos viram memória e paixão. */
export function readChapter(s: GameState, clubId: string, ch: number): Res {
  const c = ensureCollections(s);
  const read = c.almanac[clubId];
  if (!read) return fail('Compre o almanaque primeiro.');
  if (read.includes(ch)) return ok('Você já leu esse capítulo.');
  const key = `almanac-${clubId}`;
  const today = Math.floor(s.now / DAY);
  if (s.counters[key] === today) return fail('Leitura de hoje já feita. Volte amanhã para o próximo capítulo.');
  s.counters[key] = today;
  read.push(ch);
  s.needs.happiness = clamp(s.needs.happiness + 2);
  if (clubId === s.character.clubId) s.fan.passion = clamp(s.fan.passion + 1);
  if (read.length === ALMANAC_CHAPTERS.length) {
    addXp(s, 15);
    recordMemory(s, { key: `almanaque:${clubId}`, category: 'colecao', art: '📘', title: `Almanaque do ${clubById(clubId).name} lido`, desc: 'Fundação, estádio, ídolos, rivais e títulos: agora é enciclopédia da arquibancada.', place: cityById(s.location.cityId).name, hue: clubHue(s), details: [] });
    return ok('Almanaque inteiro lido! Você virou enciclopédia do clube. 📘');
  }
  return ok(`Capítulo lido: ${ALMANAC_CHAPTERS[ch]}.`);
}

// ---------- Resumo ----------
export function collectionSummary(s: GameState) {
  const items = colItems(s);
  const count = (k: ColKind) => items.filter((i) => i.col.kind === k).length;
  const worth = items.reduce((a, i) => a + i.value, 0) + shirtsOf(s).reduce((a, i) => a + shirtWorth(i), 0);
  return { bolas: count('bola'), cachecois: count('cachecol'), revistas: count('revista'), posteres: count('poster'), moedas: count('moeda'), medalhas: count('medalha'), framed: shirtsOf(s).filter((i) => i.shirt.framed).length, worth };
}
