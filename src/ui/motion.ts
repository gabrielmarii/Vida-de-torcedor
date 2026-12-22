// Movimento do toque: direção da troca de aba, janelas arrastáveis para baixo e carregamento antecipado das telas.
import { useNav, type TabId } from './nav';

const ORDER: TabId[] = ['inicio', 'calendario', 'time', 'trabalho', 'social', 'telefone', 'viagens', 'financas', 'compras', 'perfil'];

/** Marca em <html> se a nova aba fica à frente ou atrás da anterior, para a animação deslizar para o lado certo. */
function trackDirection() {
  let prev = useNav.getState().tab;
  useNav.subscribe((s) => {
    if (s.tab === prev) { delete document.documentElement.dataset.dir; return; }
    document.documentElement.dataset.dir = ORDER.indexOf(s.tab) >= ORDER.indexOf(prev) ? 'fwd' : 'back';
    prev = s.tab;
  });
}

/** Arrastar o cabeçalho da janela para baixo fecha (celular): acompanha o dedo e solta de volta se for pouco. */
function sheetDrag() {
  let modal: HTMLElement | null = null, y0 = 0, dy = 0;
  document.addEventListener('touchstart', (e) => {
    const t = e.target as HTMLElement;
    const head = t.closest?.('.modal-head');
    modal = head ? (head.closest('.modal') as HTMLElement | null) : null;
    if (!modal || window.innerWidth >= 640) { modal = null; return; }
    y0 = e.touches[0].clientY; dy = 0;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!modal) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 6) { modal.dataset.drag = '1'; modal.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  const end = () => {
    const m = modal; modal = null;
    if (!m || !m.dataset.drag) return;
    if (dy > 110) {
      const close = m.querySelector<HTMLElement>('.modal-head .icon-btn, .modal-head button');
      if (close) { close.click(); return; }
    }
    m.dataset.drag = 'back'; m.style.transform = '';
    setTimeout(() => { delete m.dataset.drag; }, 240);
  };
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
}

/** Depois da primeira tela, baixa em silêncio as telas que o jogador mais abre: a troca de aba deixa de esperar rede/parse. */
export function prefetchScreens(loaders: Array<() => Promise<unknown>>) {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return;
  const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
  let i = 0;
  const next = () => {
    if (i >= loaders.length) return;
    loaders[i++]().catch(() => undefined);
    ric(next, { timeout: 4000 });
  };
  ric(next, { timeout: 4000 });
}

export function initMotion() { trackDirection(); sheetDrag(); }
