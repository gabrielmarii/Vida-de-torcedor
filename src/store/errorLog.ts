/** Relatório de erros do aparelho: guarda os últimos erros (não entra no save) para o jogador copiar e mandar. */
const KEY = 'minha-vida-meu-futebol:erros';
const MAX = 30;

export interface ErrorEntry { t: number; where: string; msg: string; stack?: string }

export function readErrors(): ErrorEntry[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

export function logError(where: string, err: unknown): void {
  try {
    const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : JSON.stringify(err) ?? String(err));
    const list = readErrors();
    const last = list[list.length - 1];
    if (last && last.msg === e.message && Date.now() - last.t < 2000) return; // mesma falha em rajada
    list.push({ t: Date.now(), where, msg: String(e.message).slice(0, 300), stack: e.stack?.split('\n').slice(0, 6).join('\n').slice(0, 800) });
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch { /* o log nunca pode derrubar o jogo */ }
}

export function clearErrors(): void { try { localStorage.removeItem(KEY); } catch { /* ok */ } }

/** Texto pronto para colar numa mensagem: versão do navegador, tela e os últimos erros. */
export function errorReport(extra: string[] = []): string {
  const n = typeof navigator !== 'undefined' ? navigator : ({} as Navigator);
  const head = [
    'Minha Vida, Meu Futebol — relatório de erros',
    `Data: ${new Date().toLocaleString('pt-BR')}`,
    `Aparelho: ${n.userAgent ?? '?'} | núcleos ${n.hardwareConcurrency ?? '?'}`,
    ...extra,
  ];
  const errs = readErrors().map((e) => `[${new Date(e.t).toLocaleString('pt-BR')}] ${e.where}: ${e.msg}${e.stack ? `\n${e.stack}` : ''}`);
  return [...head, '', errs.length ? errs.join('\n\n') : 'Nenhum erro registrado.'].join('\n');
}

let installed = false;
export function installErrorLog(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (e) => logError('janela', e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => logError('promessa', e.reason));
}
