// Camisaria e coleção de camisas: compra por time/temporada/tipo/tamanho, estado, raridade, valorização e uso.
import { PRINT_FEE, checkPrint, SIZES, conditionLabel, rarityOf, retroCondition, shirtKey, shirtPrice, shirtTeam, signerOf, canSign, KIND_LABEL, RARITY_LABEL, type ShirtInfo, type ShirtKind, type ShirtSize } from '../data/shirts';
import { hashSeed } from './rng';
import { charge, type PayMethod } from './finance';
import { shopPrice } from './socio';
import { addXp, checkAchievements } from './achievements';
import { clubHue, memoryOnShirt, recordMemory } from './memories';
import { cityById } from '../data/cities';
import { ensureLife } from './life';
import { giveKidShirt } from './miniFan';
import { shortName } from './people';
import { HOUR } from './time';
import { brl, clamp, uid } from './util';
import type { GameState, OwnedItem, Person } from './types';

type Res = { ok: boolean; msg: string };
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export const nowYear = (s: GameState) => new Date(s.now).getUTCFullYear();

/** Tamanho do personagem (fixo por jogo). */
export function mySize(s: GameState): ShirtSize {
  return SIZES[hashSeed('size', s.character.firstName, s.character.lastName, s.character.birth) % 4];
}

export const isShirt = (i: OwnedItem): i is OwnedItem & { shirt: ShirtInfo } => !!i.shirt;
export const shirtsOf = (s: GameState) => s.inventory.filter(isShirt);

export function shirtTitle(i: ShirtInfo) {
  return `Camisa ${KIND_LABEL[i.kind].toLowerCase()} ${i.teamName} ${i.season}`;
}

/** Retrô, autografada e rara são peças únicas: não dá para comprar a mesma duas vezes. */
export const isUnique = (kind: ShirtKind, teamId: string, season: number) => kind === 'autografada' || (kind === 'retro' && rarityOf(teamId, season, kind) !== 'comum');
export const ownsShirt = (s: GameState, teamId: string, season: number, kind: ShirtKind) => shirtsOf(s).some((i) => i.shirt.teamId === teamId && i.shirt.season === season && i.shirt.kind === kind);

/** Preço com desconto de sócio quando a camisa é do seu clube. */
export const shirtCost = (s: GameState, teamId: string, season: number, kind: ShirtKind) =>
  shopPrice(s, shirtPrice(teamId, season, kind, nowYear(s)), teamId === s.character.clubId);

export function shirtCheck(s: GameState, teamId: string, season: number, kind: ShirtKind): string | null {
  const y = nowYear(s);
  if (kind === 'autografada' && !canSign(teamId)) return 'Esse time não tem autógrafos disponíveis.';
  if ((kind === 'titular' || kind === 'reserva' || kind === 'autografada') && season !== y) return 'Só a temporada atual está à venda.';
  if (kind === 'retro' && (season >= y - 2 || season < 1950)) return 'Retrô só de temporadas mais antigas.';
  if (isUnique(kind, teamId, season) && ownsShirt(s, teamId, season, kind)) return 'Você já tem essa peça.';
  return null;
}

export interface BuyOpts { print?: { name: string; number: number }; forId?: string }

/** Preço total: camisa + personalização (taxa fixa, sem desconto de sócio). */
export const shirtTotal = (s: GameState, teamId: string, season: number, kind: ShirtKind, print?: unknown) => shirtCost(s, teamId, season, kind) + (print ? PRINT_FEE : 0);

function giftShirt(s: GameState, target: Person, info: ShirtInfo, name: string): Res {
  const first = shortName(target);
  const print = { name: info.printName ?? first.toUpperCase(), number: info.printNumber ?? 10 };
  const kid = target.role === 'filho' ? ensureLife(s).kids[target.id] : undefined;
  target.affinity = clamp(target.affinity + (kid ? 6 : 8));
  target.lastContact = s.now;
  if (target.clubId === info.teamId) target.affinity = clamp(target.affinity + 3);
  s.needs.happiness = clamp(s.needs.happiness + 3);
  if (kid) giveKidShirt(s, target, kid, { ...print, teamId: info.teamId });
  recordMemory(s, {
    key: `camisa-presente:${target.id}:${info.teamId}:${info.season}:${info.kind}:${print.name}${print.number}`, category: 'vida', art: '🎁',
    title: `Camisa ${print.name} ${print.number} para ${first}`, desc: `${name}. ${kid ? 'O pequeno não quis mais tirar.' : `${first} adorou o presente.`}`,
    place: cityById(s.location.cityId).name, hue: clubHue(s), details: [{ label: 'Time', value: info.teamName }, { label: 'Nome e número', value: `${print.name} ${print.number}` }],
  });
  return ok(`${first} ganhou a camisa ${print.name} ${print.number}! 🎁${kid ? ' Ia dormir com ela.' : ''}`);
}

export function buyShirt(s: GameState, teamId: string, season: number, kind: ShirtKind, size: ShirtSize, pay: PayMethod, opts: BuyOpts = {}): Res {
  const bad = shirtCheck(s, teamId, season, kind);
  if (bad) return fail(bad);
  let print: { name: string; number: number } | undefined;
  if (opts.print) {
    if (kind !== 'titular' && kind !== 'reserva') return fail('Só dá para personalizar camisa titular ou reserva.');
    const c = checkPrint(opts.print.name, opts.print.number);
    if (c.error) return fail(c.error);
    print = { name: c.name, number: opts.print.number };
  }
  const target = opts.forId ? s.people.find((p) => p.id === opts.forId) : undefined;
  if (opts.forId && !target) return fail('Pessoa não encontrada.');
  const team = shirtTeam(teamId);
  const list = shirtPrice(teamId, season, kind, nowYear(s));
  const price = shirtCost(s, teamId, season, kind) + (print ? PRINT_FEE : 0);
  const rarity = rarityOf(teamId, season, kind);
  const info: ShirtInfo = {
    teamId, teamName: team.name, season, kind, size, rarity, worn: 0,
    condition: kind === 'retro' ? retroCondition(teamId, season) : 100,
    signedBy: kind === 'autografada' ? signerOf(teamId, season) : undefined,
    ...(print ? { printName: print.name, printNumber: print.number } : {}),
  };
  const name = shirtTitle(info) + (info.signedBy ? ` (autógrafo de ${info.signedBy})` : '') + (print ? ` — ${print.name} ${print.number}` : '');
  const res = charge(s, price, 'compras', name + (price < list + (print ? PRINT_FEE : 0) ? ' (desconto de sócio)' : ''), pay);
  if (!res.ok) return fail(res.error!);
  if (target) return giftShirt(s, target, info, name);
  const mine = teamId === s.character.clubId;
  s.inventory.push({
    id: uid(s, 'i'), itemId: `camisa:${shirtKey(teamId, season, kind)}`, name, category: kind === 'autografada' ? 'autografo' : 'camisa',
    acquiredAt: s.now, note: `${RARITY_LABEL[rarity]} • tam. ${size} • ${conditionLabel(info.condition)}`, displayed: mine, value: price, shirt: info,
  });
  s.fan.passion = clamp(s.fan.passion + (mine ? 3 : 1));
  s.needs.happiness = clamp(s.needs.happiness + (rarity === 'comum' ? 3 : 6));
  memoryOnShirt(s, name, price, 'Comprada na camisaria. Agora é vestir e ir pro jogo.');
  if (rarity !== 'comum' || kind === 'autografada') {
    recordMemory(s, {
      key: `camisa:${shirtKey(teamId, season, kind)}`, category: 'colecao', art: kind === 'autografada' ? '✍️' : '👕', title: kind === 'autografada' ? `Camisa autografada por ${info.signedBy}` : `Camisa ${RARITY_LABEL[rarity].toLowerCase()} ${team.name} ${season}`,
      desc: `${name}. Peça rara para a coleção.`, place: cityById(s.location.cityId).name, hue: 350, details: [{ label: 'Peça', value: name }, { label: 'Valor', value: brl(price) }, { label: 'Estado', value: conditionLabel(info.condition) }],
    });
  }
  addXp(s, rarity === 'comum' ? 3 : 8);
  checkAchievements(s);
  return ok(`Comprada: ${name}.`);
}

/** Vestir a camisa: bom humor e paixão, mas gasta (só retrô/rara perde estado mais rápido). Tamanho errado não rende. */
export function wearShirt(s: GameState, invId: string): Res {
  const it = s.inventory.find((x) => x.id === invId);
  if (!it?.shirt) return fail('Camisa não encontrada.');
  const sh = it.shirt;
  if (sh.framed) return fail('Essa camisa está na moldura. Tire do quadro para vestir.');
  if (sh.lastWorn && s.now - sh.lastWorn < 12 * HOUR) return fail('Você já vestiu essa camisa há pouco.');
  sh.lastWorn = s.now;
  sh.worn += 1;
  if (sh.size !== mySize(s)) return ok(`Não serviu direito (seu tamanho é ${mySize(s)}). Sem efeito.`);
  const wear = sh.kind === 'retro' || sh.rarity !== 'comum' ? 3 : 1;
  sh.condition = clamp(sh.condition - wear);
  s.needs.happiness = clamp(s.needs.happiness + 2);
  if (sh.teamId === s.character.clubId) s.fan.passion = clamp(s.fan.passion + 1);
  if (sh.printName) s.needs.happiness = clamp(s.needs.happiness + 1);
  return ok(`Vestiu a ${shirtTitle(sh)}. Estado: ${conditionLabel(sh.condition)}.`);
}

/** Valor atual de mercado da peça (estado e valorização contam). */
export function shirtWorth(i: OwnedItem): number {
  if (!i.shirt) return i.value;
  return Math.round(i.value * (0.55 + i.shirt.condition / 100 * 0.45) * (i.shirt.printName ? 0.85 : 1) * (i.shirt.fake ? 0.08 : 1) * (i.shirt.framed ? 1.12 : 1));
}

/** Todo dia 1: peças raras/lendárias/autografadas valorizam (usada a valorização guardada em value). */
export function shirtsMonthly(s: GameState) {
  for (const i of shirtsOf(s)) {
    const r = i.shirt.rarity === 'lendaria' ? 0.025 : i.shirt.kind === 'autografada' ? 0.015 : i.shirt.rarity === 'rara' ? 0.012 : i.shirt.kind === 'retro' ? 0.004 : 0;
    if (r) i.value = Math.round(i.value * (1 + r));
  }
}

export interface ShirtSummary { total: number; clubs: number; rare: number; signed: number; retro: number; worth: number; nations: number }
export function shirtSummary(s: GameState): ShirtSummary {
  const l = shirtsOf(s);
  return {
    total: l.length,
    clubs: new Set(l.filter((i) => !i.shirt.teamId.startsWith('sel-')).map((i) => i.shirt.teamId)).size,
    nations: new Set(l.filter((i) => i.shirt.teamId.startsWith('sel-')).map((i) => i.shirt.teamId)).size,
    rare: l.filter((i) => i.shirt.rarity !== 'comum').length,
    signed: l.filter((i) => i.shirt.kind === 'autografada').length,
    retro: l.filter((i) => i.shirt.kind === 'retro').length,
    worth: l.reduce((a, i) => a + shirtWorth(i), 0),
  };
}

