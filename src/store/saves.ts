import { create } from 'zustand';
import LZ from 'lz-string';
import type { GameState } from '../engine/types';
import { EURO_CLUBS } from '../data/euroClubs';
import { ARG_NEW, URU_NEW } from '../data/mais';
import { LIGAS_NEW } from '../data/ligasMundo';
import { CUP_CLUBS } from '../data/copasClubs';
import { NATION_CLUBS, isBrazilTeam } from '../data/nations';
import { focusName } from '../engine/focus';
import { openVault, vaultDelete, vaultEstimate, vaultGet, vaultHas, vaultPersist, vaultPut } from './vault';

// as seleções (menos as do Brasil) também: ensureNationTeams refaz os elencos ao carregar
const EURO_ONLY = new Set([...EURO_CLUBS, ...CUP_CLUBS, ...ARG_NEW, ...URU_NEW, ...LIGAS_NEW, ...NATION_CLUBS.filter((c) => !isBrazilTeam(c.id))].map((c) => c.id));
/**
 * Serializa o jogo. Os elencos dos clubes só europeus (centenas de jogadores) não vão no save: são refeitos
 * dos dados reais ao carregar (ensureEuroClubs), o que mantém o save pequeno.
 */
const dropEuro = (k: string, v: unknown, mine = '') => (k === 'squads' && v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).some((x) => EURO_ONLY.has(x))
  ? Object.fromEntries(Object.entries(v).filter(([id]) => id === mine || !EURO_ONLY.has(id))) : v);
/** Serialização completa (referência; o save usa a incremental abaixo, que dá o mesmo texto). */
export const serializeGameFull = (g: GameState): string => JSON.stringify(g, (k, v) => dropEuro(k, v, g.character?.clubId));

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
  // o elenco do seu time vai sempre (nos saves de um campeonato só ele pode ser estrangeiro ou seleção)
  const mine = g.character?.clubId;
  if (++cacheUses % 25 === 0) jsonCache = new WeakMap();
  return obj(g as unknown as Record<string, unknown>, (k, v) => {
    // só o calendário e os elencos (>90% do tamanho) vêm do cache; o resto é pequeno e sempre refeito
    if (k !== 'league' || !v || typeof v !== 'object') return JSON.stringify(v, (kk, vv) => dropEuro(kk, vv, mine)) ?? 'null';
    return obj(v as Record<string, unknown>, (lk, lv) => {
      if (lk === 'fixtures' && Array.isArray(lv)) return '[' + lv.map(js).join(',') + ']';
      if (lk === 'squads' && lv && typeof lv === 'object' && !Array.isArray(lv)) {
        const sq = lv as Record<string, unknown>;
        const parts: string[] = [];
        for (const id of Object.keys(sq)) {
          if ((EURO_ONLY.has(id) && id !== mine) || sq[id] === undefined) continue;
          parts.push(JSON.stringify(id) + ':' + js(sq[id]));
        }
        return '{' + parts.join(',') + '}';
      }
      return JSON.stringify(lv) ?? 'null';
    });
  });
}

/**
 * Vários jogos salvos (slots). O índice com os resumos fica no localStorage; o save de cada slot fica no banco do
 * aparelho (vault.ts), que não tem o limite de ~5 MB. Sem banco, os slots ficam no localStorage, como antes.
 */
const PREFIX = 'minha-vida-meu-futebol';
export const LEGACY_KEY = `${PREFIX}:save`;
const INDEX_KEY = `${PREFIX}:slots`;
/** marca de que este aparelho já guardou saves no banco */
const VAULT_FLAG = `${PREFIX}:banco`;
const slotKey = (id: string) => `${PREFIX}:slot:${id}`;
const backupKey = (id: string) => `${PREFIX}:backup:${id}`;
const exitKey = (id: string) => `${PREFIX}:saida:${id}`;
export const MAX_SLOTS = 50;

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
  /** número da última gravação: a cópia com o maior número é a mais nova */
  seq?: number;
  /** save de um campeonato só: nome e edição (ex.: "Copa do Mundo 2030") */
  focus?: string;
  /** tamanho do save gravado (caracteres) */
  size?: number;
}

interface Index { active: string | null; slots: SlotMeta[]; }

const lsGet = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string): boolean => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const lsDel = (k: string): void => { try { localStorage.removeItem(k); } catch { /* sem acesso */ } };

function readIndex(): Index {
  try {
    const v = JSON.parse(localStorage.getItem(INDEX_KEY) ?? 'null') as Index | null;
    if (v && Array.isArray(v.slots)) return { active: v.active ?? null, slots: v.slots };
  } catch { /* índice corrompido: recomeça vazio (os dados dos slots continuam lá) */ }
  return { active: null, slots: [] };
}
function writeIndex(ix: Index): boolean {
  if (!lsSet(INDEX_KEY, JSON.stringify(ix))) return false;
  useSlotsUI.setState({ version: useSlotsUI.getState().version + 1 });
  return true;
}
const patchSlot = (id: string, p: Partial<SlotMeta>) => {
  const ix = readIndex();
  const s = ix.slots.find((x) => x.id === id);
  if (s) { Object.assign(s, p); writeIndex(ix); }
};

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
    focus: g.focus ? focusName(g) : undefined,
    ...(base ?? {}),
  };
}

function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function nextName(slots: SlotMeta[]) {
  let n = slots.length + 1;
  while (slots.some((s) => s.name === `Jogo ${n}`)) n++;
  return `Jogo ${n}`;
}

export const listSlots = () => readIndex().slots;
export const activeSlotId = () => readIndex().active;
export function setActiveSlot(id: string | null) { const ix = readIndex(); ix.active = id; writeIndex(ix); }

// ---------- Compressão ----------
/** Save comprimido (lossless, ~10x menor): backups, exportação e o localStorage quando falta espaço. */
const LZ_PREFIX = 'lz1:';
const isPacked = (v: string) => v.startsWith(LZ_PREFIX);
const unpack = (v: string | null): string | null => (v && isPacked(v) ? LZ.decompressFromUTF16(v.slice(LZ_PREFIX.length)) : v);
/** Texto de um save exportado (JSON puro ou comprimido `lz1:`) → JSON puro; null se estiver corrompido. */
export const unpackText = (v: string): string | null => { try { return unpack(v.trim()); } catch { return null; } };
/** Comprime o JSON para exportar (arquivo ~10x menor). */
export const packText = (json: string): string => (isPacked(json) ? json : LZ_PREFIX + LZ.compressToUTF16(json));

let lzWorker: Worker | null | undefined;
let lzJob = 0;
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
/** Comprime fora da tela principal quando dá; sem Worker, comprime aqui mesmo. */
async function packInBackground(text: string): Promise<string> {
  if (isPacked(text)) return text;
  const w = getLzWorker();
  const packed = w && await new Promise<string | null>((resolve) => {
    const id = String(++lzJob);
    lzWaiting.set(id, resolve);
    w.postMessage({ id, text });
  });
  return packed || packText(text);
}

// ---------- Abertura ----------
/** false = saves no localStorage (sem banco, ou antes de abrir). */
let useVault = false;
let blocked = false;
/** O banco já guardou saves neste aparelho, mas não abriu agora: os jogos existem, só não dá para ler. */
export const savesBlocked = () => blocked;

/** Abre o banco e leva para ele o que ainda estiver no localStorage. Chamar uma vez, antes de ler qualquer save. */
export async function openSaves(): Promise<void> {
  useVault = await openVault();
  blocked = !useVault && lsGet(VAULT_FLAG) !== null;
  if (useVault) {
    lsSet(VAULT_FLAG, '1');
    void vaultPersist();
    for (const s of listSlots()) await moveToVault(s);
    trimMirrors();
  }
  await migrateLegacy();
  await refreshUsage();
}

/** Só apaga do localStorage depois de reler do banco e conferir. */
async function moveToVault(s: SlotMeta): Promise<void> {
  try {
    const v = lsGet(slotKey(s.id));
    if (v !== null) {
      // a cópia de saída da última gravação é mais nova que este texto
      const exit = readExit(s.id);
      const seq = (s.seq ?? 0) - (exit && exit.seq === s.seq ? 1 : 0);
      if (await vaultPut(slotKey(s.id), v, seq) && (await vaultGet(slotKey(s.id)))?.v === v) {
        lsDel(slotKey(s.id));
        patchSlot(s.id, { size: v.length });
      }
    }
    const b = lsGet(backupKey(s.id));
    if (b !== null && !vaultHas(backupKey(s.id))) await vaultPut(backupKey(s.id), b, 0);
  } catch { /* continua no localStorage, de onde readSlot também lê */ }
}

/** Move o save único antigo para o slot "Jogo 1" (sem apagar o original até o slot estar gravado). */
export async function migrateLegacy(): Promise<void> {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw || listSlots().length) return;
    const g = JSON.parse(raw) as GameState;
    const id = newId();
    if (!await putSlot(id, raw, 0)) return;
    const m: SlotMeta = { id, name: 'Jogo 1', createdAt: Date.now(), ...meta(g), size: raw.length };
    if (writeIndex({ active: id, slots: [m] })) lsDel(LEGACY_KEY);
  } catch { /* mantém o save antigo intacto */ }
}

// ---------- Cópia de saída ----------
/**
 * O banco grava em segundo plano, e o sistema pode matar o app no meio. Ao sair, o save também vai para o
 * localStorage, que grava na hora; a cópia some quando o banco confirma. Se não couber como texto, vai com dois
 * bytes por caractere (metade do espaço, instantâneo, ao contrário da compressão).
 */
const exitSeq = new Map<string, number>();
function writeExit(id: string, json: string, seq: number): void {
  if (!lsSet(exitKey(id), `j1:${seq}|${json}`)) {
    const bytes = new TextEncoder().encode(json);
    const padded = new Uint8Array(bytes.length + (bytes.length % 2));
    padded.set(bytes);
    const units = new Uint16Array(padded.buffer);
    const parts: string[] = [];
    for (let i = 0; i < units.length; i += 8192) parts.push(String.fromCharCode(...units.subarray(i, i + 8192)));
    if (!lsSet(exitKey(id), `j2:${seq}:${bytes.length}|${parts.join('')}`)) return;
  }
  exitSeq.set(id, seq);
}
function readExit(id: string): { seq: number; json: string } | null {
  try {
    const t = lsGet(exitKey(id));
    if (!t) return null;
    const cut = t.indexOf('|');
    const [kind, seq, size] = t.slice(0, cut).split(':');
    if (kind === 'j1') return { seq: Number(seq), json: t.slice(cut + 1) };
    const units = new Uint16Array(t.length - cut - 1);
    for (let i = 0; i < units.length; i++) units[i] = t.charCodeAt(cut + 1 + i);
    // fatal: texto estragado pelo navegador vira erro, nunca um save quebrado
    return { seq: Number(seq), json: new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(units.buffer, 0, Number(size))) };
  } catch { return null; }
}

// ---------- Leitura e gravação de um slot ----------
/** JSON da cópia mais nova do slot (null se não existir ou se o banco não abriu). */
export async function readSlot(id: string): Promise<string | null> {
  try {
    const exit = readExit(id);
    const newest = exit && exit.seq === (listSlots().find((s) => s.id === id)?.seq ?? 0);
    const local = lsGet(slotKey(id));
    if (local !== null) return newest ? exit.json : unpack(local); // só existe aqui se o banco falhou: é o mais novo
    const rec = useVault ? await vaultGet(slotKey(id)) : null;
    if (exit && (newest || !rec || exit.seq > rec.seq) && exit.seq !== rec?.seq) return exit.json;
    if (exit && rec) lsDel(exitKey(id)); // o banco confirmou: a cópia de saída já cumpriu o papel
    if (rec) return unpack(rec.v);
    // o sistema apagou o banco (aparelho sem espaço): volta do backup
    return blocked ? null : await readBackup(id);
  } catch { return null; }
}

/** Número da gravação que caiu no localStorage porque o banco falhou. */
const localSeq = new Map<string, number>();
async function putSlot(id: string, json: string, seq: number): Promise<boolean> {
  if (useVault && await vaultPut(slotKey(id), json, seq)) {
    if ((localSeq.get(id) ?? 0) <= seq) lsDel(slotKey(id));
    if ((exitSeq.get(id) ?? 0) <= seq) lsDel(exitKey(id));
    return true;
  }
  if (!putLocal(id, json)) return false;
  localSeq.set(id, seq);
  return true;
}

/**
 * Grava no localStorage sem nunca perder o save anterior: tenta o JSON puro (rápido); se estourar a cota,
 * comprime (~10x menor); se ainda faltar espaço, comprime os outros slots e apaga só o formato antigo já migrado.
 * O valor antigo só é trocado quando a gravação nova dá certo (setItem que falha não altera nada).
 */
function putLocal(id: string, json: string): boolean {
  const key = slotKey(id);
  if (lsSet(key, json)) return true;
  const packed = packText(json);
  if (lsSet(key, packed)) return true;
  const slots = listSlots();
  for (const s of slots) if (s.id !== id) packLocal(slotKey(s.id));
  if (slots.length) lsDel(LEGACY_KEY);
  return lsSet(key, packed);
}
function packLocal(key: string): void {
  const v = lsGet(key);
  if (v && !isPacked(v)) lsSet(key, packText(v));
}

/**
 * Grava o jogo no slot ativo (cria um slot se não houver). Devolve false se o armazenamento falhar/encher.
 * O texto e o pedido de gravação saem na hora, antes do primeiro await. `leaving`: também faz a cópia de saída.
 */
export async function writeActive(g: GameState, leaving = false): Promise<boolean> {
  try {
    const ix = readIndex();
    let cur = ix.slots.find((s) => s.id === ix.active);
    const isNew = !cur;
    if (!cur) {
      if (ix.slots.length >= MAX_SLOTS) return false;
      cur = { id: newId(), name: nextName(ix.slots), createdAt: Date.now(), ...meta(g) };
      ix.slots.push(cur);
      ix.active = cur.id;
    }
    const { id } = cur;
    const json = serializeGame(g);
    const seq = (cur.seq ?? 0) + 1;
    if (leaving && useVault) writeExit(id, json, seq);
    backupPrevious(cur);
    Object.assign(cur, meta(g, { backupAt: cur.backupAt, seq, size: json.length }));
    const saving = putSlot(id, json, seq);
    const indexed = writeIndex(ix);
    if (await saving) return indexed;
    if (isNew) removeFromIndex(id); // nada foi gravado: não deixa um jogo vazio na lista
    return false;
  } catch { return false; }
}
/** Gravação de quem está saindo do app (minimizar, fechar, recarregar). */
export const writeExitSave = (g: GameState) => writeActive(g, true);

export async function addSlotFromJson(json: string, g: GameState, name?: string): Promise<string | null> {
  if (listSlots().length >= MAX_SLOTS) return null;
  const id = newId();
  if (!await putSlot(id, json, 0)) return null;
  const ix = readIndex();
  ix.slots.push({ id, name: name ?? nextName(ix.slots), createdAt: Date.now(), ...meta(g), size: json.length });
  return writeIndex(ix) ? id : null;
}

export function renameSlot(id: string, name: string) {
  const n = name.trim().slice(0, 30);
  if (n) patchSlot(id, { name: n });
}

export async function duplicateSlot(id: string): Promise<string | null> {
  const s = listSlots().find((x) => x.id === id);
  const raw = await readSlot(id);
  if (!s || !raw || listSlots().length >= MAX_SLOTS) return null;
  const nid = newId();
  if (!await putSlot(nid, raw, 0)) return null;
  const ix = readIndex();
  ix.slots.push({ ...s, id: nid, name: `${s.name} (cópia)`.slice(0, 30), createdAt: Date.now(), backupAt: undefined, seq: 0, size: raw.length });
  return writeIndex(ix) ? nid : null;
}

function removeFromIndex(id: string) {
  const ix = readIndex();
  ix.slots = ix.slots.filter((s) => s.id !== id);
  if (ix.active === id) ix.active = null;
  writeIndex(ix);
}
export function deleteSlot(id: string) {
  removeFromIndex(id);
  for (const k of [slotKey(id), backupKey(id), exitKey(id)]) lsDel(k);
  if (useVault) { void vaultDelete(slotKey(id)); void vaultDelete(backupKey(id)); }
}

// ---------- Backup automático ----------
/** Intervalo mínimo (tempo real) entre backups de um mesmo slot. */
export const BACKUP_EVERY_MS = 10 * 60_000;
/**
 * Os backups ficam no banco e os dos jogos mais recentes também no localStorage: se o sistema apagar o banco por
 * falta de espaço, ainda dá para voltar. O teto deixa lugar para a cópia de saída.
 */
const MIRROR_LIMIT = 1_000_000;

/** Sem Worker: o backup comprimido (lento) só acontece quando o relógio está parado. */
let backupSync = true;
export const setBackupSync = (v: boolean) => { backupSync = v; };
let backupJob: Promise<void> = Promise.resolve();

/** Guarda (comprimida) a versão que está prestes a ser substituída, sem travar. Nunca lança erro. */
function backupPrevious(cur: SlotMeta): void {
  if (!cur.seq && !lsGet(slotKey(cur.id)) && !vaultHas(slotKey(cur.id))) return;
  if (Date.now() - (cur.backupAt ?? 0) < BACKUP_EVERY_MS) return;
  if (!getLzWorker() && !backupSync) return;
  const { id } = cur;
  // lê ANTES do pedido de gravação que vem a seguir (o banco atende na ordem)
  const local = lsGet(slotKey(id));
  const reading = local === null && useVault ? vaultGet(slotKey(id)).then((r) => r?.v ?? null) : Promise.resolve(local);
  cur.backupAt = Date.now();
  backupJob = reading.then(async (prev) => {
    if (!prev) return;
    const packed = await packInBackground(prev);
    if (listSlots().some((s) => s.id === id)) await putBackup(id, packed); // pode ter sido excluído no meio
  }).catch(() => { /* sem espaço para o backup: o save principal tem prioridade */ });
}
async function putBackup(id: string, packed: string): Promise<boolean> {
  if (!useVault) return lsSet(backupKey(id), packed);
  const saved = await vaultPut(backupKey(id), packed, 0);
  if (saved) trimMirrors(id, packed.length);
  else lsDel(backupKey(id));
  return (packed.length <= MIRROR_LIMIT && lsSet(backupKey(id), packed)) || saved;
}
/** Tira do localStorage os backups mais antigos (já guardados no banco) até caber no teto. */
function trimMirrors(keep?: string, incoming = 0): void {
  let total = incoming;
  for (const s of listSlots().sort((a, b) => b.updatedAt - a.updatedAt)) {
    if (s.id === keep) continue;
    total += lsGet(backupKey(s.id))?.length ?? 0;
    if (total > MIRROR_LIMIT && vaultHas(backupKey(s.id))) lsDel(backupKey(s.id));
  }
  if (keep && incoming > MIRROR_LIMIT) lsDel(backupKey(keep));
}
async function rawBackup(id: string): Promise<string | null> {
  await backupJob;
  const rec = useVault ? await vaultGet(backupKey(id)).catch(() => null) : null;
  return rec?.v ?? lsGet(backupKey(id));
}
export const hasBackup = (id: string): boolean => (useVault && vaultHas(backupKey(id))) || lsGet(backupKey(id)) !== null;
/** JSON do backup do slot (ou null). */
export async function readBackup(id: string): Promise<string | null> { try { return unpack(await rawBackup(id)); } catch { return null; } }
/** Troca o save do slot pelo backup. O save atual não é perdido: vira o novo backup. */
export async function restoreBackup(id: string): Promise<boolean> {
  try {
    const b = await rawBackup(id);
    const s = listSlots().find((x) => x.id === id);
    if (!s || !b) return false;
    const cur = await readSlot(id);
    const seq = (s.seq ?? 0) + 1;
    if (!await putSlot(id, b, seq)) return false;
    lsDel(exitKey(id));
    if (cur) await putBackup(id, await packInBackground(cur));
    patchSlot(id, { seq, size: b.length, backupAt: Date.now() });
    return true;
  } catch { return false; }
}

// ---------- Uso do armazenamento ----------
/** Estimativa conservadora da cota do localStorage (caracteres). */
const LOCAL_LIMIT = 5_000_000;
let estimate: { usage: number; quota: number } | null = null;
/** Atualiza a medida do espaço do aparelho usada por storageUsage. */
export async function refreshUsage(): Promise<void> { if (useVault) estimate = await vaultEstimate(); }

/** Espaço usado pelos saves contra o disponível (~bytes). `limit` null: o aparelho não informa. */
export function storageUsage(): { used: number; limit: number | null; pct: number } {
  let used = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) used += k.length + (localStorage.getItem(k)?.length ?? 0);
    }
  } catch { /* sem acesso */ }
  if (!useVault) return { used, limit: LOCAL_LIMIT, pct: Math.min(100, Math.round((used / LOCAL_LIMIT) * 100)) };
  for (const s of listSlots()) used += s.size ?? 0;
  if (!estimate) return { used, limit: null, pct: 0 };
  return { used, limit: estimate.quota, pct: Math.min(100, Math.round((Math.max(used, estimate.usage) / estimate.quota) * 100)) };
}

/** Comprime os saves que ainda estão em JSON puro (menos o aberto, que é regravado toda hora). Devolve o que liberou. */
export async function compactStorage(): Promise<number> {
  const before = storageUsage().used;
  const { active, slots } = readIndex();
  for (const s of slots) {
    packLocal(backupKey(s.id));
    if (s.id === active) continue;
    packLocal(slotKey(s.id));
    if (!useVault) continue;
    try {
      const rec = await vaultGet(slotKey(s.id));
      if (!rec || isPacked(rec.v)) continue;
      const packed = await packInBackground(rec.v);
      if (activeSlotId() !== s.id && await vaultPut(slotKey(s.id), packed, rec.seq)) patchSlot(s.id, { size: packed.length });
    } catch { /* segue */ }
  }
  await refreshUsage();
  return Math.max(0, before - storageUsage().used);
}
