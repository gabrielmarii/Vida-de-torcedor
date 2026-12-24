import { useId } from 'react';
import type { TitleKey } from '../../data/titles';
import sulamericana from '../../assets/trophies/sulamericana.png';
import mundial from '../../assets/trophies/mundial.png';
import supercopa from '../../assets/trophies/supercopa.png';
import libertadores from '../../assets/trophies/libertadores.png';
import brasileirao from '../../assets/trophies/brasileirao.png';
import copa from '../../assets/trophies/copa.png';

/** Fotos recortadas (PNG/WebP transparente) das taças reais; as demais seguem em SVG. */
const PHOTOS: Partial<Record<TitleKey, string>> = { sulamericana, mundial, supercopa, libertadores, copa, brasileirao };

// Troféus originais em SVG (formas estilizadas, sem copiar réplicas oficiais).

interface Look {
  /** claro, médio, escuro do metal */
  m: [string, string, string];
  base: string;
  base2: string;
  shape: 'cup' | 'globe' | 'star' | 'tall';
}

const SILVER: Look['m'] = ['#f4f6f8', '#b9c0c8', '#6c747e'];
const GOLD: Look['m'] = ['#fff1b0', '#e8b83a', '#8c5f0c'];

const LOOKS: Record<TitleKey, Look> = {
  'copa-mundo': { m: GOLD, base: '#0f1d3c', base2: '#27478f', shape: 'globe' },
  'copa-feminina': { m: GOLD, base: '#2a0f3f', base2: '#6b2aa6', shape: 'globe' },
  'copa-america': { m: GOLD, base: '#0b2e5a', base2: '#0e7c66', shape: 'tall' },
  olimpiadas: { m: GOLD, base: '#101a3f', base2: '#2144a8', shape: 'star' },
  mundial: { m: GOLD, base: '#1c1c22', base2: '#34343e', shape: 'globe' },
  intercontinental: { m: GOLD, base: '#1a2a52', base2: '#2e4a8c', shape: 'tall' },
  libertadores: { m: SILVER, base: '#16161a', base2: '#2c2c34', shape: 'tall' },
  brasileirao: { m: GOLD, base: '#0f3a22', base2: '#1d6b3f', shape: 'star' },
  copa: { m: SILVER, base: '#2a1b0a', base2: '#5a3b16', shape: 'cup' },
  sulamericana: { m: SILVER, base: '#0d2e4a', base2: '#1d5a8a', shape: 'cup' },
  recopa: { m: GOLD, base: '#3a1010', base2: '#7a2222', shape: 'cup' },
  supercopa: { m: GOLD, base: '#101a3a', base2: '#2a3f86', shape: 'cup' },
  serieb: { m: SILVER, base: '#202020', base2: '#444', shape: 'cup' },
  seriec: { m: SILVER, base: '#10261a', base2: '#2a5a3a', shape: 'cup' },
  seried: { m: SILVER, base: '#1c1c10', base2: '#4a4a22', shape: 'cup' },
  nordeste: { m: GOLD, base: '#3a1a08', base2: '#a8481a', shape: 'tall' },
  verde: { m: GOLD, base: '#0a2e14', base2: '#1d7a3a', shape: 'tall' },
  copinha: { m: GOLD, base: '#3a0f10', base2: '#c4161c', shape: 'cup' },
  estadual: { m: GOLD, base: '#241508', base2: '#4d2f12', shape: 'cup' },
  outro: { m: SILVER, base: '#14243a', base2: '#33527d', shape: 'tall' },
};

export function Trophy({ kind, size = 84, detailed = false }: { kind: TitleKey; size?: number; detailed?: boolean }) {
  const id = useId().replace(/:/g, '');
  const photo = PHOTOS[kind];
  if (photo) return <img className="trophy-svg trophy-photo" src={photo} alt={kind} height={Math.round(size * 1.3)} style={{ height: Math.round(size * 1.3), width: 'auto' }} draggable={false} decoding="async" />;
  const L = LOOKS[kind];
  const [c1, c2, c3] = L.m;
  const grad = `url(#g${id})`;
  const handle = (side: 1 | -1, y0: number, y1: number, out: number) => {
    const x0 = 50 + side * 21;
    return <path d={`M${x0} ${y0} C${50 + side * (21 + out)} ${y0 - 2} ${50 + side * (21 + out)} ${y1 + 2} ${50 + side * 16} ${y1}`} fill="none" stroke={grad} strokeWidth="3.6" strokeLinecap="round" />;
  };
  return (
    <svg className="trophy-svg" viewBox="0 0 100 130" width={size} height={Math.round(size * 1.3)} role="img" aria-label={kind}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={c3} /><stop offset="0.28" stopColor={c1} /><stop offset="0.55" stopColor={c2} /><stop offset="1" stopColor={c3} />
        </linearGradient>
        <linearGradient id={`b${id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={L.base2} /><stop offset="1" stopColor={L.base} /></linearGradient>
        <radialGradient id={`s${id}`} cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor={c1} /><stop offset="0.55" stopColor={c2} /><stop offset="1" stopColor={c3} /></radialGradient>
      </defs>
      {L.shape === 'cup' && (
        <>
          {handle(1, 24, 48, 15)}{handle(-1, 24, 48, 15)}
          <path d="M26 16 H74 C74 46 66 62 50 66 C34 62 26 46 26 16 Z" fill={grad} />
          <ellipse cx="50" cy="16" rx="24" ry="4" fill={c1} opacity="0.9" />
          <rect x="45" y="64" width="10" height="22" rx="3" fill={grad} />
          <path d="M36 88 H64 L68 98 H32 Z" fill={grad} />
          <path d="M38 24 C38 44 42 54 48 60" stroke="#fff" strokeOpacity="0.5" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      )}
      {L.shape === 'tall' && (
        <>
          {handle(1, 20, 44, 12)}{handle(-1, 20, 44, 12)}
          <path d="M30 10 H70 C70 28 64 44 56 52 L54 80 H46 L44 52 C36 44 30 28 30 10 Z" fill={grad} />
          <ellipse cx="50" cy="10" rx="20" ry="3.6" fill={c1} />
          <path d="M40 18 C40 32 43 42 47 48" stroke="#fff" strokeOpacity="0.5" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <rect x="38" y="78" width="24" height="7" rx="2" fill={grad} />
        </>
      )}
      {L.shape === 'star' && (
        <>
          <path d="M50 4 L55 18 L70 18 L58 27 L63 41 L50 32 L37 41 L42 27 L30 18 L45 18 Z" fill={grad} />
          <path d="M34 46 C34 40 66 40 66 46 C66 62 58 70 50 72 C42 70 34 62 34 46 Z" fill={grad} />
          <rect x="45" y="70" width="10" height="16" rx="3" fill={grad} />
          <path d="M36 88 H64 L68 98 H32 Z" fill={grad} />
          <path d="M40 48 C40 58 44 64 48 67" stroke="#fff" strokeOpacity="0.5" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </>
      )}
      {L.shape === 'globe' && (
        <>
          <path d="M22 76 C28 62 36 58 40 56 M78 76 C72 62 64 58 60 56" stroke={grad} strokeWidth="4" fill="none" strokeLinecap="round" />
          <circle cx="50" cy="32" r="24" fill={`url(#s${id})`} />
          <ellipse cx="50" cy="32" rx="24" ry="9" fill="none" stroke={c3} strokeOpacity="0.55" strokeWidth="1.6" />
          <ellipse cx="50" cy="32" rx="10" ry="24" fill="none" stroke={c3} strokeOpacity="0.55" strokeWidth="1.6" />
          <path d="M26 32 H74" stroke={c3} strokeOpacity="0.5" strokeWidth="1.4" />
          <rect x="45" y="56" width="10" height="30" rx="3" fill={grad} />
          <path d="M36 88 H64 L68 98 H32 Z" fill={grad} />
        </>
      )}
      <rect x="26" y="98" width="48" height="16" rx="3" fill={`url(#b${id})`} />
      <rect x="26" y="98" width="48" height="3" rx="1.5" fill="#fff" opacity="0.18" />
      {detailed && (
        <>
          {/* placas gravadas no pedestal, brilhos e figura/bola no topo (arte original) */}
          {L.shape === 'tall' && <rect x="45" y="80" width="10" height="18" fill={grad} />}
          {[0, 1, 2].map((i) => <rect key={i} x={30 + i * 14.5} y="103" width="11.5" height="7" rx="1" fill="#000" opacity="0.28" />)}
          {[0, 1, 2].map((i) => <rect key={`l${i}`} x={32 + i * 14.5} y="105" width="7.5" height="1.2" fill={c1} opacity="0.7" />)}
          {L.shape === 'tall' && (<><circle cx="50" cy="3.4" r="3" fill={grad} /><path d="M47.4 8 L52.6 8 L53.4 9.6 L46.6 9.6 Z" fill={grad} /></>)}
          {L.shape === 'cup' && <path d="M32 30 H68" stroke={c3} strokeOpacity="0.45" strokeWidth="1.2" />}
          {L.shape === 'cup' && <path d="M34 40 H66" stroke={c3} strokeOpacity="0.35" strokeWidth="1" />}
          <path d="M44 84 H56" stroke={c1} strokeOpacity="0.8" strokeWidth="1.4" />
          <g fill="#fff" opacity="0.95"><path d="M62 30 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 l3 -1.2 Z" /><path d="M36 66 l.8 2 l2 .8 l-2 .8 l-.8 2 l-.8 -2 l-2 -.8 l2 -.8 Z" opacity="0.8" /></g>
        </>
      )}
    </svg>
  );
}
