import type { ColKind } from '../../data/collections';
import type { ShirtRarity } from '../../data/shirts';
import { clubById } from '../../data/clubs';

/** Peças das coleções em SVG (sem marcas): bola, cachecol, revista, pôster, moeda e medalha. */
export function ColArt({ kind, subject, rarity = 'comum', season, size = 56 }: { kind: ColKind; subject: string; rarity?: ShirtRarity; season?: number; size?: number }) {
  const club = kind === 'cachecol' || kind === 'revista' || kind === 'poster' ? clubById(subject) : null;
  const [a, b] = club ? club.colors : ['#2a7a4b', '#f3c623'];
  const glow = rarity === 'lendaria' ? 'rgba(255,210,90,.85)' : rarity === 'rara' ? 'rgba(150,200,255,.6)' : 'transparent';
  const id = `ca-${kind}-${subject}-${season ?? 0}`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={kind} className={`col-art ${rarity}`} style={{ filter: `drop-shadow(0 0 7px ${glow}) drop-shadow(0 3px 4px rgba(0,0,0,.35))` }}>
      {kind === 'bola' && <g><circle cx="50" cy="50" r="38" fill="#f4f4f4" stroke="#222" strokeWidth="2.5" /><polygon points="50,30 66,42 60,62 40,62 34,42" fill="#222" />{[[50,12],[88,40],[74,86],[26,86],[12,40]].map(([x,y],i) => <line key={i} x1="50" y1="30" x2={x} y2={y} stroke="#222" strokeWidth="2" />)}<circle cx="50" cy="50" r="38" fill="none" stroke={a} strokeWidth="3" opacity=".6" /></g>}
      {kind === 'cachecol' && <g><defs><clipPath id={id}><rect x="8" y="30" width="84" height="26" rx="4" /></clipPath></defs><g clipPath={`url(#${id})`}><rect x="8" y="30" width="84" height="26" fill={a} />{[18,34,50,66,82].map((x,i) => i % 2 === 0 && <rect key={x} x={x - 4} y="30" width="8" height="26" fill={b} />)}</g><rect x="14" y="54" width="22" height="34" rx="3" fill={a} /><rect x="14" y="66" width="22" height="8" fill={b} />{[16,22,28,34].map((x) => <line key={x} x1={x} y1="88" x2={x} y2="96" stroke={b} strokeWidth="2" />)}</g>}
      {kind === 'revista' && <g><rect x="22" y="10" width="56" height="80" rx="3" fill="#fff" stroke="#222" strokeWidth="2" /><rect x="22" y="10" width="56" height="16" fill={a} /><rect x="28" y="32" width="44" height="34" fill={b} opacity=".85" /><circle cx="50" cy="49" r="9" fill={a} /><rect x="28" y="72" width="30" height="4" fill="#555" /><rect x="28" y="80" width="20" height="3" fill="#999" /></g>}
      {kind === 'poster' && <g><rect x="14" y="12" width="72" height="76" fill={a} stroke="#222" strokeWidth="2.5" /><rect x="20" y="18" width="60" height="64" fill={b} opacity=".35" />{[0,1,2,3,4].map((i) => <circle key={i} cx={26 + i * 12} cy="46" r="6" fill="#f5d2a8" stroke="#222" strokeWidth="1" />)}{[0,1,2,3,4].map((i) => <rect key={i} x={21 + i * 12} y="53" width="10" height="16" fill={b} stroke="#222" strokeWidth="1" />)}<text x="50" y="30" textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff">{season ?? ''}</text></g>}
      {kind === 'moeda' && <g><circle cx="50" cy="50" r="38" fill="#d9a928" stroke="#8a6410" strokeWidth="3" /><circle cx="50" cy="50" r="30" fill="none" stroke="#8a6410" strokeWidth="2" strokeDasharray="3 3" /><text x="50" y="47" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6b4a05">{season ?? ''}</text><text x="50" y="64" textAnchor="middle" fontSize="20">⚽</text></g>}
      {kind === 'medalha' && <g><path d="M34 6 L50 40 L66 6 Z" fill="#c4161c" /><path d="M34 6 L42 6 L56 40 L50 40 Z" fill="#fff" opacity=".7" /><circle cx="50" cy="62" r="28" fill="#e6b422" stroke="#8a6410" strokeWidth="3" /><circle cx="50" cy="62" r="20" fill="none" stroke="#8a6410" strokeWidth="2" /><text x="50" y="70" textAnchor="middle" fontSize="22">★</text></g>}
    </svg>
  );
}
