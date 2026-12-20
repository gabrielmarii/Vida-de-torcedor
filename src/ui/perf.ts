// Modo economia: menos animação, sem desfoque e sem sombras pesadas (celulares simples, menos bateria).
// Guardado no aparelho (não entra no save). 'auto' liga sozinho em aparelho fraco ou com economia de dados.
export type EcoMode = 'auto' | 'on' | 'off';
const KEY = 'minha-vida-meu-futebol:economia';

export function getEco(): EcoMode {
  try { const v = localStorage.getItem(KEY); return v === 'on' || v === 'off' ? v : 'auto'; } catch { return 'auto'; }
}

/** Aparelho fraco: poucos núcleos, pouca memória ou "economizar dados" ligado. */
export function weakDevice(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 3 || !!n.connection?.saveData;
}

const SLOW_KEY = 'minha-vida-meu-futebol:aparelho-lento';
/** Aparelho que a própria medição de quadros achou lento (vale também nas próximas aberturas). */
function measuredSlow(): boolean {
  try { return localStorage.getItem(SLOW_KEY) === '1'; } catch { return false; }
}

export function ecoActive(m: EcoMode = getEco()): boolean {
  return m === 'on' || (m === 'auto' && (weakDevice() || measuredSlow()));
}

/**
 * Medição de desempenho: no modo automático, se o app roda abaixo de ~25 quadros/s por 3 janelas de 2 s seguidas
 * (aba visível), liga o modo economia sozinho e lembra disso. Só gasta CPU enquanto não estiver em economia.
 */
function watchFrames() {
  let last = 0, sum = 0, n = 0, start = 0, bad = 0;
  const loop = (t: number) => {
    if (getEco() !== 'auto' || ecoActive()) return; // parou de valer: encerra a medição
    if (document.hidden) { last = 0; start = 0; bad = 0; requestAnimationFrame(loop); return; }
    if (last) { const dt = t - last; if (dt < 500) { sum += dt; n++; } }
    last = t;
    if (!start) start = t;
    if (t - start >= 2000) {
      if (n > 20 && sum / n > 40) bad++; else bad = 0;
      if (bad >= 3) {
        try { localStorage.setItem(SLOW_KEY, '1'); } catch { /* vale só nesta sessão */ }
        applyEco();
        return;
      }
      sum = 0; n = 0; start = t;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

export function applyEco(m: EcoMode = getEco()) {
  const r = document.documentElement;
  if (ecoActive(m)) r.dataset.eco = '1'; else delete r.dataset.eco;
}

export function setEco(m: EcoMode) {
  if (m === 'auto') try { localStorage.removeItem(SLOW_KEY); } catch { /* ok */ }
  try { localStorage.setItem(KEY, m); } catch { /* vale só nesta sessão */ }
  applyEco(m);
}

/** Aba/app em segundo plano: pausa as animações CSS (economiza bateria). */
export function initPerf() {
  applyEco();
  const sync = () => { if (document.hidden) document.documentElement.dataset.bg = '1'; else delete document.documentElement.dataset.bg; };
  document.addEventListener('visibilitychange', sync);
  sync();
  if (getEco() === 'auto' && !ecoActive()) watchFrames();
}
