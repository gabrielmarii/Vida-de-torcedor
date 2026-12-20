import { create } from 'zustand';
import type { GameState } from '../engine/types';
import { EURO_CLUBS } from '../data/euroClubs';
import { CUP_CLUBS } from '../data/copasClubs';

const EURO_ONLY = new Set([...EURO_CLUBS, ...CUP_CLUBS].map((c) => c.id));
/**
 * Serializa o jogo. Os elencos dos clubes só europeus (centenas de jogadores) não vão no save: são refeitos
 * dos dados reais ao carregar (ensureEuroClubs), o que mantém o save pequeno.
 */
export const serializeGame = (g: GameState): string =>
  JSON.stringify(g, (k, v) => (k === 'squads' && v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).some((x) => EURO_ONLY.has(x))
    ? Object.fromEntries(Object.entries(v).filter(([id]) => !EURO_ONLY.has(id))) : v));

/** Vários jogos salvos (slots). Cada slot é uma chave própria no localStorage + um índice com os resumos. */
export const LEGACY_KEY = 'minha-vida-meu-futebol:save';
const INDEX_KEY = 'minha-vida-meu-futebol:slots';
const slotKey = (id: string) => `minha-vida-meu-futebol:slot:${id}`;
export const MAX_SLOTS = 10;

export interface SlotMeta {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** resumo para a lista (nada de lógica do jogo aqui) */
  player: string;
  clubId: string;
  cityId: string;
  /** relógio do jogo */
  now: number;
  balance: number;
  season: number;
}

interface Index { active: string | null; slots: SlotMeta[]; }

function readIndex(): Index {
  try {
    const v = JSON.parse(localStorage.getItem(INDEX_KEY) ?? 'null') as Index | null;
    if (v && Array.isArray(v.slots)) return { active: v.active ?? null, slots: v.slots };
  } catch { /* índice corrompido: recomeça vazio (os dados dos slots continuam lá) */ }
  return { active: null, slots: [] };
}
function writeIndex(ix: Index): boolean {
  try { localStorage.setItem(INDEX_KEY, JSON.stringify(ix)); } catch { return false; }
  useSlotsUI.setState({ version: useSlotsUI.getState().version + 1 });
  return true;
}

/** Só a interface: tela "Meus jogos" aberta e contador para redesenhar a lista. */
export const useSlotsUI = create<{ open: boolean; creating: boolean; version: number; setOpen: (o: boolean) => void; setCreating: (c: boolean) => void }>((set) => ({
  open: false, creating: false, version: 0, setOpen: (open) => set({ open }), setCreating: (creating) => set({ creating }),
}));

export function meta(g: GameState, base?: Partial<SlotMeta>): Omit<SlotMeta, 'id' | 'name' | 'createdAt'> {
  return {
    updatedAt: Date.now(),
    player: `${g.character.firstName} ${g.character.lastName}`,
    clubId: g.character.clubId,
    cityId: g.location.cityId,
    now: g.now,
    balance: Math.round(g.finance.balance),
    season: g.league.season,
    ...(base ?? {}),
  };
}

function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function nextName(slots: SlotMeta[]) {
  let n = slots.length + 1;
  while (slots.some((s) => s.name === `Jogo ${n}`)) n++;
  return `Jogo ${n}`;
}

/** Move o save único antigo para o slot "Jogo 1" (sem apagar o original até o slot estar gravado). */
export function migrateLegacy(): void {
  try {
    const ix = readIndex();
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw || ix.slots.length) return;
    const g = JSON.parse(raw) as GameState;
    const id = newId();
    localStorage.setItem(slotKey(id), raw);
    const m: SlotMeta = { id, name: 'Jogo 1', createdAt: Date.now(), ...meta(g) };
    if (writeIndex({ active: id, slots: [m] })) localStorage.removeItem(LEGACY_KEY);
  } catch { /* mantém o save antigo intacto */ }
}

export const listSlots = () => readIndex().slots;
export const activeSlotId = () => readIndex().active;
export const readSlot = (id: string) => { try { return localStorage.getItem(slotKey(id)); } catch { return null; } };
export function setActiveSlot(id: string | null) { const ix = readIndex(); ix.active = id; writeIndex(ix); }

/** Grava o jogo no slot ativo (cria um slot se não houver). Devolve false se o armazenamento falhar/encher. */
export function writeActive(g: GameState): boolean {
  try {
    const ix = readIndex();
    let cur = ix.slots.find((s) => s.id === ix.active);
    if (!cur) {
      if (ix.slots.length >= MAX_SLOTS) return false;
      cur = { id: newId(), name: nextName(ix.slots), createdAt: Date.now(), ...meta(g) };
      ix.slots.push(cur);
      ix.active = cur.id;
    }
    localStorage.setItem(slotKey(cur.id), serializeGame(g));
    Object.assign(cur, meta(g));
    return writeIndex(ix);
  } catch { return false; }
}

export function addSlotFromJson(json: string, g: GameState, name?: string): string | null {
  const ix = readIndex();
  if (ix.slots.length >= MAX_SLOTS) return null;
  try {
    const id = newId();
    localStorage.setItem(slotKey(id), json);
    ix.slots.push({ id, name: name ?? nextName(ix.slots), createdAt: Date.now(), ...meta(g) });
    return writeIndex(ix) ? id : null;
  } catch { return null; }
}

export function renameSlot(id: string, name: string) {
  const ix = readIndex();
  const s = ix.slots.find((x) => x.id === id);
  const n = name.trim().slice(0, 30);
  if (!s || !n) return;
  s.name = n;
  writeIndex(ix);
}

export function duplicateSlot(id: string): string | null {
  const ix = readIndex();
  const s = ix.slots.find((x) => x.id === id);
  const raw = readSlot(id);
  if (!s || !raw || ix.slots.length >= MAX_SLOTS) return null;
  try {
    const nid = newId();
    localStorage.setItem(slotKey(nid), raw);
    ix.slots.push({ ...s, id: nid, name: `${s.name} (cópia)`.slice(0, 30), createdAt: Date.now() });
    return writeIndex(ix) ? nid : null;
  } catch { return null; }
}

export function deleteSlot(id: string) {
  const ix = readIndex();
  ix.slots = ix.slots.filter((s) => s.id !== id);
  if (ix.active === id) ix.active = null;
  try { localStorage.removeItem(slotKey(id)); } catch { /* ignora */ }
  writeIndex(ix);
}
