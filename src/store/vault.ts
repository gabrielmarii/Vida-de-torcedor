/**
 * Cofre dos saves: banco de dados do próprio aparelho (IndexedDB). O localStorage aguenta só ~5 MB no total;
 * o banco usa o espaço livre do aparelho (GBs) e grava em segundo plano, sem travar a tela.
 * Se o banco não existir ou não abrir, `openVault` devolve false e quem chama usa o localStorage.
 */
const DB_NAME = 'minha-vida-meu-futebol';
const STORE = 'saves';
/** Banco que não responde (raro, WebView com defeito): segue sem ele em vez de prender a tela de abertura. */
const OPEN_TIMEOUT_MS = 6000;
const REPLY_TIMEOUT_MS = 15_000;

/** `seq` cresce a cada gravação do slot: diz qual cópia é a mais nova sem depender do relógio do aparelho. */
export interface VaultRecord { v: string; seq: number }

let db: IDBDatabase | null = null;
const keys = new Set<string>();

function connect(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => { late = true; reject(new Error('banco sem resposta')); }, OPEN_TIMEOUT_MS);
    const fail = (e: unknown) => { clearTimeout(timer); reject(e); };
    try {
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE); };
      rq.onerror = () => fail(rq.error);
      rq.onsuccess = () => {
        clearTimeout(timer);
        const d = rq.result;
        if (late) { d.close(); return; }
        const drop = () => { if (db === d) db = null; };
        d.onversionchange = () => { d.close(); drop(); };
        d.onclose = drop; // o sistema pode fechar a conexão com o app em segundo plano: a próxima operação reabre
        resolve(d);
      };
    } catch (e) { fail(e); }
  });
}

/** O pedido sai na mesma hora (sem esperar nada) quando o banco já está aberto: importante ao fechar o app. */
function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const go = (d: IDBDatabase) => new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('banco sem resposta')), REPLY_TIMEOUT_MS);
    const tx = d.transaction(STORE, mode);
    const rq = fn(tx.objectStore(STORE));
    tx.onabort = () => { clearTimeout(timer); reject(tx.error ?? new Error('gravação cancelada')); };
    // leitura: vale a resposta do pedido (no Chrome, com valor grande, a transação pode acabar antes dela chegar);
    // gravação: só vale quando a transação inteira foi confirmada
    if (mode === 'readonly') rq.onsuccess = () => { clearTimeout(timer); resolve(rq.result); };
    else { tx.oncomplete = () => { clearTimeout(timer); resolve(undefined as T); }; tx.commit?.(); }
  });
  const reopen = () => connect().then((d) => { db = d; return go(d); });
  if (!db) return reopen();
  return go(db).catch((e: unknown) => {
    if ((e as { name?: string })?.name !== 'InvalidStateError') throw e;
    db = null;
    return reopen();
  });
}

export async function openVault(): Promise<boolean> {
  if (typeof indexedDB === 'undefined' || !indexedDB) return false;
  for (let i = 0; i < 2; i++) {
    try {
      const all = await run('readonly', (s) => s.getAllKeys());
      keys.clear();
      all.forEach((k) => keys.add(String(k)));
      return true;
    } catch { db = null; }
  }
  return false;
}

export const vaultHas = (key: string) => keys.has(key);
export const vaultGet = (key: string): Promise<VaultRecord | null> => run('readonly', (s) => s.get(key) as IDBRequest<VaultRecord | undefined>).then((r) => r ?? null);
/** true só depois que o banco confirmou; se falhar, o valor anterior continua intacto. */
export const vaultPut = (key: string, v: string, seq: number): Promise<boolean> =>
  run('readwrite', (s) => s.put({ v, seq } satisfies VaultRecord, key)).then(() => { keys.add(key); return true; }, () => false);
export const vaultDelete = (key: string): Promise<void> => {
  keys.delete(key);
  return run('readwrite', (s) => s.delete(key)).then(() => undefined, () => undefined);
};

/** Espaço que o navegador reserva para o jogo (bytes); null se o aparelho não informa. */
export async function vaultEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const e = await navigator.storage.estimate();
    return e.quota ? { usage: e.usage ?? 0, quota: e.quota } : null;
  } catch { return null; }
}
/** Pede para o sistema não apagar os saves quando faltar espaço no aparelho (pode negar). */
export async function vaultPersist(): Promise<void> {
  try { if (!(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* sem suporte */ }
}
