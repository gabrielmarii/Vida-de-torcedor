/**
 * Após um novo deploy, a aba aberta ainda aponta para arquivos (chunks) com hash antigo.
 * Recarrega a página uma vez (o save fica no localStorage) com guarda anti-loop.
 */
const KEY = 'vmmf-chunk-reload';
const WINDOW_MS = 60_000;

export function isChunkError(e: unknown): boolean {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Loading chunk|Unable to preload/i.test(msg);
}

/** true se recarregou (ou vai recarregar). */
export function reloadOnceForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (last && Date.now() - last < WINDOW_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* sem sessionStorage: recarrega mesmo assim uma vez por chamada */ }
  window.location.reload();
  return true;
}

export function initChunkReload() {
  window.addEventListener('vite:preloadError', (ev) => {
    if (reloadOnceForNewVersion()) ev.preventDefault();
  });
}
