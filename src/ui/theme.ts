// Tema claro/escuro: guardado no aparelho (não faz parte do save do jogo).
export type Theme = 'escuro' | 'claro';
const KEY = 'minha-vida-meu-futebol:tema';

export function getTheme(): Theme {
  try { return localStorage.getItem(KEY) === 'claro' ? 'claro' : 'escuro'; } catch { return 'escuro'; }
}
export function applyTheme(t: Theme = getTheme()) {
  document.documentElement.dataset.theme = t === 'claro' ? 'light' : 'dark';
  document.documentElement.style.colorScheme = t === 'claro' ? 'light' : 'dark';
}
export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* sem armazenamento: vale só nesta sessão */ }
  applyTheme(t);
}
