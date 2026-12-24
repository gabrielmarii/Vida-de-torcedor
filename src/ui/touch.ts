import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { buzz, getTouchPrefs } from '../audio/haptics';

const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** Escolhe o botão vizinho de uma lista de abas (-1 anterior, +1 próximo). */
export function neighborTab(list: HTMLElement[], dir: 1 | -1): HTMLElement | undefined {
  const i = list.findIndex((b) => b.classList.contains('on') || b.getAttribute('aria-selected') === 'true');
  return i < 0 ? undefined : list[i + dir];
}

const EDGE = 24; // a beirada é do gesto "voltar" do Android
/** O movimento foi um deslize lateral de propósito? 1 = próxima aba, -1 = anterior, 0 = não. */
export function swipeDir(dx: number, dy: number, ms: number): 1 | -1 | 0 {
  if (Math.abs(dx) < 90 || Math.abs(dy) > Math.abs(dx) * 0.45 || ms > 700) return 0;
  return dx < 0 ? 1 : -1;
}

/** Lugares onde deslizar já tem outro uso ou faria perder algo: celular do jogo, formulários, rolagem lateral. */
function blocked(target: Element) {
  if (!target.closest('main.content') || target.closest('.phone, canvas, input, textarea, select, [data-noswipe]')) return true;
  if (target.closest('.card')?.querySelector('input, select, textarea')) return true;
  for (let n: Element | null = target; n && !n.matches('main.content'); n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
  }
  return false;
}

/** Deslizar para os lados: sub-aba vizinha, depois o grupo vizinho; em tela sem abas, o menu principal. */
export function useSwipeTabs(mainNext: (dir: 1 | -1) => void) {
  useEffect(() => {
    let x0 = 0, y0 = 0, t0 = 0, ok = false;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      x0 = t.clientX; y0 = t.clientY; t0 = e.timeStamp;
      ok = e.touches.length === 1 && getTouchPrefs().swipe && x0 > EDGE && x0 < innerWidth - EDGE
        && !document.body.classList.contains('sheet-open') && !blocked(e.target as Element);
    };
    const end = (e: TouchEvent) => {
      if (!ok) return;
      ok = false;
      const t = e.changedTouches[0];
      const dir = swipeDir(t.clientX - x0, t.clientY - y0, e.timeStamp - t0);
      if (!dir) return;
      const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(`main.content ${sel}`)];
      const subs = all('.gtabs-sub [role=tab]');
      const groups = all('.gtabs-main button');
      const sub = neighborTab(subs, dir);
      if (sub) { sub.click(); return; }
      if (groups.length) {
        const group = neighborTab(groups, dir);
        group?.click();
        // voltando, entra pela última aba do grupo anterior
        if (group && dir === -1) requestAnimationFrame(() => all('.gtabs-sub [role=tab]').at(-1)?.click());
        return;
      }
      const tabs = all('.tabs .tab');
      if (tabs.length) { neighborTab(tabs, dir)?.click(); return; }
      mainNext(dir);
      buzz('toque');
    };
    const cancel = () => { ok = false; };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', cancel);
    };
  }, [mainNext]);
}

/** Vibração curtinha ao tocar em botões (só em tela de toque). */
export function useTapBuzz() {
  useEffect(() => {
    if (!coarse()) return;
    const h = (e: MouseEvent) => { if ((e.target as Element | null)?.closest?.('button')) buzz('toque'); };
    document.addEventListener('click', h, { passive: true, capture: true });
    return () => document.removeEventListener('click', h, { capture: true });
  }, []);
}

const LONG_CARD = 560;
/**
 * Cartão comprido no celular ganha botão de abrir/fechar. Os que aparecem já na primeira tela,
 * ou que têm campos para preencher, começam abertos; os de baixo começam fechados.
 * null = cartão comum.
 */
export function useFold(ref: RefObject<HTMLElement | null>, enabled: boolean): [boolean | null, () => void] {
  const [open, setOpen] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el || !coarse() || !getTouchPrefs().fold || !el.closest('main.content') || el.parentElement?.closest('.card')) return;
    if (el.offsetHeight < LONG_CARD) return;
    const firstScreen = el.getBoundingClientRect().top + window.scrollY < window.innerHeight;
    setOpen(firstScreen || !!el.querySelector('input, select, textarea'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [open, () => setOpen((o) => !o)];
}
