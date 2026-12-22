import { create } from 'zustand';
import LZ from 'lz-string';
import type { GameState } from '../engine/types';
import { EURO_CLUBS } from '../data/euroClubs';
import { ARG_NEW, URU_NEW } from '../data/mais';
import { LIGAS_NEW } from '../data/ligasMundo';
import { CUP_CLUBS } from '../data/copasClubs';
import { NATION_CLUBS, isBrazilTeam } from '../data/nations';

// as seleções (menos as do Brasil) também: ensureNationTeams refaz os elencos ao carregar
const EURO_ONLY = new Set([...EURO_CLUBS, ...CUP_CLUBS, ...ARG_NEW, ...URU_NEW, ...LIGAS_NEW, ...NATION_CLUBS.filter((c) => !isBrazilTeam(c.id))].map((c) => c.id));
/**
 * Serializa o jogo. Os elencos dos clubes só europeus (centenas de jogadores) não vão no save: são refeitos
 * dos dados reais ao carregar (ensureEuroClubs), o que mantém o save pequeno.
 */
const dropEuro = (k: string, v: unknown) => (k === 'squads' && v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).some((x) => EURO_ONLY.has(x))
  ? Object.fromEntries(Object.entries(v).filter(([id]) => !EURO_ONLY.has(id))) : v);
/** Serialização completa (referência; o save usa a incremental abaixo, que dá o mesmo texto). */
export const serializeGameFull = (g: GameState): string => JSON.stringify(g, (k, v) => dropEuro(k, v));

/**
 * Serialização incremental: o immer mantém a MESMA referência de tudo que não mudou, então o texto JSON de cada
 * jogo do calendário e de cada elenco fica guardado por referência e só o que
 * mudou é serializado de novo. Save de ~3,5 MB: de ~50 ms para poucos ms. A cada 25 gravações o cache é zerado.
 */
let jsonCache = new WeakMap<object, string>();
let cacheUses = 0;
const js = (v: unknown): string => {
  if (v && typeof v === 'object') {
    let c = jsonCache.get(v);
    if (c === undefined) { c = JSON.stringify(v) ?? 'null'; jsonCache.set(v, c); }
    return c;
  }
  return JSON.stringify(v) ?? 'null';
};
const obj = (o: Record<string, unknown>, val: (k: string, v: unknown) => string): string => {
  const out: string[] = [];
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
    out.push(JSON.stringify(k) + ':' + val(k, v));
  }
  return '{' + out.join(',') + '}';
};
export function serializeGame(g: GameState): string {
  if (++cacheUses % 25 === 0) jsonCache = new WeakMap();
  return obj(g as unknown as Record<string, unknown>, (k, v) => {
    // só o calendário e os elencos (>90% do tamanho) vêm do cache; o resto é pequeno e sempre refeito
    if (k !== 'league' || !v || typeof v !== 'object') return JSON.stringify(v, (kk, vv) => dropEuro(kk, vv)) ?? 'null';
    return obj(v as Record<string, unknown>, (lk, lv) => {
      if (lk === 'fixtures' && Array.isArray(lv)) return '[' + lv.map(js).join(',') + ']';
      if (lk === 'squads' && lv && typeof lv === 'object' && !Array.isArray(lv)) {
        const sq = lv as Record<string, unknown>;
        const parts: string[] = [];
        for (const id of Object.keys(sq)) {
          if (EURO_ONLY.has(id) || sq[id] === undefined) continue;
          parts.push(JSON.stringify(id) + ':' + js(sq[id]));
        }
        return '{' + parts.join(',') + '}';
      }
      return JSON.stringify(lv) ?? 'null';
    });
  });
}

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
  /** quando o backup automático deste slot foi feito (relógio real) */
  backupAt?: number;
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
    if (!putSlot(id, raw)) return;
    const m: SlotMeta = { id, name: 'Jogo 1', createdAt: Date.now(), ...meta(g) };
    if (writeIndex({ active: id, slots: [m] })) localStorage.removeItem(LEGACY_KEY);
  } catch { /* mantém o save antigo intacto */ }
}

export const listSlots = () => readIndex().slots;
export const activeSlotId = () => readIndex().active;
/** Save comprimido (lossless) guardado quando o localStorage (~5 MB no celular) não comporta o JSON puro. */
const LZ_PREFIX = 'lz1:';
const unpack = (v: string | null): string | null => (v && v.startsWith(LZ_PREFIX) ? LZ.decompressFromUTF16(v.slice(LZ_PREFIX.length)) : v);
/** Texto de um save exportado (JSON puro ou comprimido `lz1:`) → JSON puro; null se estiver corrompido. */
export const unpackText = (v: string): string | null => {
  const s = v.trim();
  if (!s.startsWith(LZ_PREFIX)) return s;
  try { return LZ.decompressFromUTF16(s.slice(LZ_PREFIX.length)); } catch { return null; }
};
/** Comprime o JSON para exportar (arquivo ~10x menor). */
export const packText = (json: string): string => LZ_PREFIX + LZ.compressToUTF16(json);
export const readSlot = (id: string) => { try { return unpack(localStorage.getItem(slotKey(id))); } catch { return null; } };

// ---------- Backup automático e uso do armazenamento ----------
const backupKey = (id: string) => `minha-vida-meu-futebol:backup:${id}`;
/** Intervalo mínimo (tempo real) entre backups de um mesmo slot. */
export const BACKUP_EVERY_MS = 10 * 60_000;
/** Estimativa conservadora da cota do localStorage (caracteres). */
export const STORAGE_LIMIT = 5_000_000;

let lzWorker: Worker | null | undefined;
const lzWaiting = new Map<string, (packed: string | null) => void>();
function getLzWorker(): Worker | null {
  if (lzWorker !== undefined) return lzWorker;
  try {
    const w = new Worker(new URL('./lzWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: string; packed: string }>) => { lzWaiting.get(e.data.id)?.(e.data.packed); lzWaiting.delete(e.data.id); };
    w.onerror = () => { lzWorker = null; lzWaiting.forEach((f) => f(null)); lzWaiting.clear(); };
    lzWorker = w;
  } catch { lzWorker = null; }
  return lzWorker;
}

/**
 * Guarda (comprimida) a versão que está prestes a ser substituída, sem travar: a compressão roda num Worker.
 * Sem Worker, só comprime com o relógio parado (ver backupSync). Nunca lança erro.
 */
function backupPrevious(ix: Index, cur: SlotMeta): void {
  try {
    if (Date.now() - (cur.backupAt ?? 0) < BACKUP_EVERY_MS) return;
    const w = getLzWorker();
    if (!w && !backupSync) return;
    const prev = localStorage.getItem(slotKey(cur.id));
    if (!prev) return;
    cur.backupAt = Date.now();
    if (prev.startsWith(LZ_PREFIX)) { localStorage.setItem(backupKey(cur.id), prev); return; }
    if (!w) { localStorage.setItem(backupKey(cur.id), LZ_PREFIX + LZ.compressToUTF16(prev)); return; }
    const id = cur.id + ':' + Date.now();
    lzWaiting.set(id, (packed) => { try { if (packed) localStorage.setItem(backupKey(cur.id), packed); } catch { /* sem espaço */ } });
    w.postMessage({ id, text: prev });
  } catch { /* sem espaço para o backup: o save principal tem prioridade */ }
  void ix;
}
/** Sem Worker: o backup comprimido (lento) só acontece quando o relógio está parado. */
let backupSync = true;
export const setBackupSync = (v: boolean) => { backupSync = v; };
export const hasBackup = (id: string): boolean => { try { return localStorage.getItem(backupKey(id)) !== null; } catch { return false; } };
/** JSON do backup do slot (ou null). */
export const readBackup = (id: string): string | null => { try { return unpack(localStorage.getItem(backupKey(id))); } catch { return null; } };
/** Troca o save do slot pelo backup. O save atual não é perdido: vira o novo backup. */
export function restoreBackup(id: string): boolean {
  const ix = readIndex();
  const s = ix.slots.find((x) => x.id === id);
  try {
    const b = localStorage.getItem(backupKey(id));
    const cur = localStorage.getItem(slotKey(id));
    if (!s || !b) return false;
    localStorage.setItem(slotKey(id), b);
    if (cur) { try { localStorage.setItem(backupKey(id), cur.startsWith(LZ_PREFIX) ? cur : LZ_PREFIX + LZ.compressToUTF16(cur)); } catch { /* ok */ } }
    s.backupAt = Date.now();
    return writeIndex(ix);
  } catch { return false; }
}

/** Uso do localStorage deste jogo (caracteres) contra a cota estimada. */
export function storageUsage(): { used: number; limit: number; pct: number } {
  let used = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('minha-vida-meu-futebol')) continue;
      // o save aberto tem MBs: usa o tamanho da última gravação em vez de relê-lo
      used += k.length + (lastWritten && k === lastWritten.key ? lastWritten.len : (localStorage.getItem(k)?.length ?? 0));
    }
  } catch { /* sem acesso */ }
  return { used, limit: STORAGE_LIMIT, pct: Math.min(100, Math.round((used / STORAGE_LIMIT) * 100)) };
}

/** Comprime os saves e backups que ainda estão em JSON puro (menos o aberto, que é regravado toda hora). */
export function compactStorage(): number {
  const before = storageUsage().used;
  try {
    const ix = readIndex();
    const keys = ix.slots.filter((s) => s.id !== ix.active).map((s) => slotKey(s.id)).concat(ix.slots.map((s) => backupKey(s.id)));
    for (const k of keys) {
      const v = localStorage.getItem(k);
      if (v && !v.startsWith(LZ_PREFIX)) { try { localStorage.setItem(k, LZ_PREFIX + LZ.compressToUTF16(v)); } catch { /* segue */ } }
    }
  } catch { /* ok */ }
  return Math.max(0, before - storageUsage().used);
}

/**
 * Grava um slot sem nunca perder o save anterior: tenta o JSON puro (rápido); se estourar a cota,
 * comprime (~10x menor); se ainda faltar espaço, comprime os outros slots e apaga só o formato antigo já migrado.
 * O valor antigo só é trocado quando a gravação nova dá certo (setItem que falha não altera nada).
 */
export function putSlot(id: string, json: string): boolean {
  const key = slotKey(id);
  try { localStorage.setItem(key, json); return true; } catch { /* cota: tenta comprimido */ }
  let packed: string | null = null;
  try { packed = LZ_PREFIX + LZ.compressToUTF16(json); localStorage.setItem(key, packed); return true; } catch { /* ainda sem espaço */ }
  try {
    for (const s of readIndex().slots) {
      if (s.id === id) continue;
      const k = slotKey(s.id);
      const v = localStorage.getItem(k);
      if (v && !v.startsWith(LZ_PREFIX)) { try { localStorage.setItem(k, LZ_PREFIX + LZ.compressToUTF16(v)); } catch { /* segue */ } }
    }
    if (listSlots().length) localStorage.removeItem(LEGACY_KEY);
    localStorage.setItem(key, packed ?? LZ_PREFIX + LZ.compressToUTF16(json));
    return true;
  } catch { return false; }
}
export function setActiveSlot(id: string | null) { const ix = readIndex(); ix.active = id; writeIndex(ix); }

/** Grava o jogo no slot ativo (cria um slot se não houver). Devolve false se o armazenamento falhar/encher. */
let writes = 0;
let lastWritten: { key: string; len: number } | null = null;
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
    const json = serializeGame(g);
    backupPrevious(ix, cur);
    if (!putSlot(cur.id, json)) return false;
    lastWritten = { key: slotKey(cur.id), len: json.length };
    // conferência: o que foi gravado tem que ter o tamanho certo (setItem que falha calado não pode passar)
    // (reler 3,5 MB do armazenamento a cada gravação custa caro: confere só a cada 8ª)
    if (++writes % 8 === 1) {
      const back = localStorage.getItem(slotKey(cur.id));
      if (!back || (!back.startsWith(LZ_PREFIX) && back.length !== json.length)) return false;
    }
    Object.assign(cur, meta(g, { backupAt: cur.backupAt }));
    return writeIndex(ix);
  } catch { return false; }
}

export function addSlotFromJson(json: string, g: GameState, name?: string): string | null {
  const ix = readIndex();
  if (ix.slots.length >= MAX_SLOTS) return null;
  try {
    const id = newId();
    if (!putSlot(id, json)) return null;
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
    if (!putSlot(nid, raw)) return null;
    ix.slots.push({ ...s, id: nid, name: `${s.name} (cópia)`.slice(0, 30), createdAt: Date.now() });
    return writeIndex(ix) ? nid : null;
  } catch { return null; }
}

export function deleteSlot(id: string) {
  const ix = readIndex();
  ix.slots = ix.slots.filter((s) => s.id !== id);
  if (ix.active === id) ix.active = null;
  try { localStorage.removeItem(slotKey(id)); localStorage.removeItem(backupKey(id)); } catch { /* ignora */ }
  writeIndex(ix);
}
