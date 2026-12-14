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

export function ecoActive(m: EcoMode = getEco()): boolean {
  return m === 'on' || (m === 'auto' && weakDevice());
}

export function applyEco(m: EcoMode = getEco()) {
  const r = document.documentElement;
  if (ecoActive(m)) r.dataset.eco = '1'; else delete r.dataset.eco;
}

export function setEco(m: EcoMode) {
  try { localStorage.setItem(KEY, m); } catch { /* vale só nesta sessão */ }
  applyEco(m);
}

/** Aba/app em segundo plano: pausa as animações CSS (economiza bateria). */
export function initPerf() {
  applyEco();
  const sync = () => { if (document.hidden) document.documentElement.dataset.bg = '1'; else delete document.documentElement.dataset.bg; };
  document.addEventListener('visibilitychange', sync);
  sync();
}
