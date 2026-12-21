// Tema claro/escuro: guardado no aparelho (não faz parte do save do jogo). "auto" segue o aparelho.
export type Theme = 'escuro' | 'claro' | 'auto';
const KEY = 'minha-vida-meu-futebol:tema';

export function getTheme(): Theme {
  try { const v = localStorage.getItem(KEY); return v === 'claro' ? 'claro' : v === 'auto' ? 'auto' : 'escuro'; } catch { return 'escuro'; }
}
/** Tema que está valendo agora (resolve o "auto" pelo aparelho). */
export function effectiveTheme(t: Theme = getTheme()): 'escuro' | 'claro' {
  if (t !== 'auto') return t;
  try { return window.matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro'; } catch { return 'escuro'; }
}
export function applyTheme(t: Theme = getTheme()) {
  const e = effectiveTheme(t);
  document.documentElement.dataset.theme = e === 'claro' ? 'light' : 'dark';
  document.documentElement.style.colorScheme = e === 'claro' ? 'light' : 'dark';
}
export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* sem armazenamento: vale só nesta sessão */ }
  applyTheme(t);
  try { window.dispatchEvent(new Event('mvmf-theme')); } catch { /* sem window */ }
}
/** Com tema "auto", acompanha a troca do aparelho. */
export function watchSystemTheme() {
  try { window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (getTheme() === 'auto') applyTheme(); }); } catch { /* sem matchMedia */ }
}
