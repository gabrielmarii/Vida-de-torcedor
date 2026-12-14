import type { ShirtInfo } from '../../data/shirts';
import { shirtTeam } from '../../data/shirts';

/** Camisa desenhada em SVG com as cores do time (sem marcas). Retrô ganha listras; autografada, uma assinatura. */
export function ShirtArt({ shirt, size = 72 }: { shirt: Pick<ShirtInfo, 'teamId' | 'kind' | 'rarity' | 'signedBy' | 'season'> & Partial<Pick<ShirtInfo, 'printName' | 'printNumber'>>; size?: number }) {
  const t = shirtTeam(shirt.teamId);
  const alt = shirt.kind === 'reserva';
  const [a, b] = alt ? [t.colors[1], t.colors[0]] : t.colors;
  const body = a.toLowerCase() === '#ffffff' && b.toLowerCase() === '#ffffff' ? '#eeeeee' : a;
  const id = `st-${shirt.teamId}-${shirt.kind}-${shirt.season}`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Camisa ${t.name}`} className={`shirt-art ${shirt.rarity}`}>
      <defs><clipPath id={id}><path d="M30 12 L12 24 L20 42 L30 36 L30 90 L70 90 L70 36 L80 42 L88 24 L70 12 Q50 24 30 12 Z" /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <rect x="0" y="0" width="100" height="100" fill={body} />
        {shirt.kind === 'retro' && [30, 40, 50, 60, 70].map((x, i) => i % 2 === 0 && <rect key={x} x={x} y="0" width="10" height="100" fill={b} opacity="0.85" />)}
        {shirt.kind !== 'retro' && <rect x="0" y="62" width="100" height="6" fill={b} opacity="0.8" />}
      </g>
      <path d="M30 12 L12 24 L20 42 L30 36 L30 90 L70 90 L70 36 L80 42 L88 24 L70 12 Q50 24 30 12 Z" fill="none" stroke="rgba(0,0,0,.45)" strokeWidth="2" />
      <path d="M38 13 Q50 26 62 13" fill="none" stroke={b} strokeWidth="4" />
      <circle cx="58" cy="38" r="5" fill={b} opacity="0.9" />
      {shirt.printName && <text x="50" y="46" textAnchor="middle" fontSize="8" fontWeight="700" fill={b} stroke="rgba(0,0,0,.35)" strokeWidth=".4">{shirt.printName.slice(0, 9)}</text>}
      {shirt.printNumber != null && <text x="50" y="76" textAnchor="middle" fontSize="26" fontWeight="800" fill={b} stroke="rgba(0,0,0,.35)" strokeWidth=".6">{shirt.printNumber}</text>}
      {shirt.kind === 'autografada' && <path d="M34 78 q6 -14 10 -2 t10 -4 t12 2" fill="none" stroke="#1a1a1a" strokeWidth="2.2" strokeLinecap="round" />}
      {shirt.rarity !== 'comum' && <text x="84" y="16" fontSize="16">{shirt.rarity === 'lendaria' ? '💎' : '⭐'}</text>}
    </svg>
  );
}
