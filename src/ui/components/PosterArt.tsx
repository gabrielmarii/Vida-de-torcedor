import { clubById } from '../../data/clubs';
import { titleKeyOf } from '../../data/finalThemes';
import { clubTitles } from '../../engine/titles';
import type { GameState } from '../../engine/types';

// Peças de arte dos cartazes das finais (tudo original em SVG/CSS).

/** Quantos títulos o clube já tem na competição desta decisão (vira estrelas no escudo). */
export function titlesIn(g: GameState | null, clubId: string, themeId: string): number {
  if (!g) return 0;
  const key = titleKeyOf(themeId);
  try { return clubTitles(g, clubId).find((t) => t.key === key)?.total ?? 0; } catch { return 0; }
}

export function Stars({ n }: { n: number }) {
  if (n <= 0) return <div className="fb-stars" aria-hidden />;
  const shown = Math.min(n, 5);
  return <div className="fb-stars" title={`${n} título${n > 1 ? 's' : ''} na competição`}>{'★'.repeat(shown)}{n > 5 && <b>×{n}</b>}</div>;
}

/** Silhueta genérica de estádio (anel de arquibancada, pilares e refletores). */
export function StadiumSilhouette() {
  const pillars = Array.from({ length: 22 }, (_, i) => 14 + i * 14.3);
  return (
    <svg className="fb-stadium" viewBox="0 0 330 90" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="fbsg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity=".55" /><stop offset="1" stopColor="#000" stopOpacity=".95" /></linearGradient>
      </defs>
      <ellipse cx="165" cy="58" rx="152" ry="22" fill="url(#fbsg)" />
      <ellipse cx="165" cy="52" rx="152" ry="21" fill="none" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.6" />
      <ellipse cx="165" cy="55" rx="118" ry="13" fill="#000" opacity=".5" />
      <rect x="13" y="52" width="304" height="26" fill="url(#fbsg)" />
      {pillars.map((x) => <rect key={x} x={x} y="53" width="2.2" height="24" fill="currentColor" opacity=".32" />)}
      <path d="M0 90 V74 H330 V90 Z" fill="#000" />
      {[22, 308].map((x) => (
        <g key={x}><rect x={x - 1} y="22" width="2" height="34" fill="#000" /><rect x={x - 8} y="14" width="16" height="9" rx="1.5" fill="#000" /><rect x={x - 6} y="16" width="12" height="5" fill="currentColor" opacity=".85" /></g>
      ))}
    </svg>
  );
}

/** Faixas ondulantes nas cores do clube (lado esquerdo ou direito do cartaz). */
export function Waves({ clubId, side }: { clubId: string; side: 'l' | 'r' }) {
  const [a, b] = clubById(clubId).colors;
  const flip = side === 'r' ? 'scale(-1,1) translate(-200,0)' : undefined;
  return (
    <svg className={`fb-waves fb-waves-${side}`} viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden>
      <g transform={flip}>
        <path d="M0 8 C40 2 70 22 120 14 C150 9 175 12 200 20 L200 30 C170 24 150 22 120 26 C70 34 40 14 0 22 Z" fill={a} />
        <path d="M0 24 C40 16 70 36 120 28 C150 23 175 26 200 34 L200 42 C170 36 150 34 120 38 C70 46 40 28 0 36 Z" fill={b} opacity=".92" />
        <path d="M0 38 C40 30 70 50 120 42 C150 37 175 40 200 46 L200 52 C170 48 150 46 120 50 C70 56 40 42 0 50 Z" fill={a} opacity=".75" />
      </g>
    </svg>
  );
}

/** Feixes de luz de palco atrás do troféu. */
export function Beams() {
  return <div className="fb-beams" aria-hidden><i /><i /><i /></div>;
}
