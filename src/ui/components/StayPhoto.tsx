// Fotos ilustradas (SVG) das hospedagens: não são fotos reais, são cenas desenhadas pelo jogo.
import type { PhotoScene } from '../../engine/tripExtras';

export function StayPhoto({ scene, hue, className }: { scene: PhotoScene; hue: number; className?: string }) {
  const wall = `hsl(${hue} 28% 34%)`;
  const wallD = `hsl(${hue} 30% 22%)`;
  const accent = `hsl(${(hue + 160) % 360} 55% 58%)`;
  const floor = `hsl(${(hue + 20) % 360} 22% 18%)`;
  const light = 'hsl(48 95% 68%)';
  const body = (() => {
    switch (scene) {
      case 'fachada':
        return (
          <>
            <rect width="160" height="100" fill="#142a47" /><circle cx="130" cy="18" r="9" fill="#f6e7a1" opacity=".9" />
            <rect x="30" y="20" width="100" height="72" fill={wall} /><rect x="30" y="20" width="100" height="8" fill={wallD} />
            {[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={40 + c * 22} y={34 + r * 16} width="12" height="10" fill={(r + c) % 3 === 0 ? light : '#9fc4e8'} opacity={(r + c) % 3 === 0 ? 1 : 0.6} />))}
            <rect x="70" y="72" width="20" height="20" fill={wallD} /><rect x="73" y="75" width="14" height="17" fill={accent} opacity=".7" />
            <rect y="92" width="160" height="8" fill="#222" />
          </>
        );
      case 'quarto':
        return (
          <>
            <rect width="160" height="100" fill={wall} /><rect y="70" width="160" height="30" fill={floor} />
            <rect x="108" y="14" width="34" height="34" rx="2" fill="#9fc4e8" /><path d="M125 14v34M108 31h34" stroke={wallD} strokeWidth="2" />
            <rect x="20" y="46" width="76" height="30" rx="4" fill={accent} /><rect x="20" y="40" width="22" height="18" rx="5" fill="#f2f2f2" />
            <rect x="46" y="50" width="48" height="22" rx="3" fill="#fff" opacity=".9" />
            <rect x="100" y="60" width="14" height="14" fill={wallD} /><circle cx="107" cy="54" r="5" fill={light} />
          </>
        );
      case 'banheiro':
        return (
          <>
            <rect width="160" height="100" fill="#cfe3ee" /><rect y="74" width="160" height="26" fill="#9db4c2" />
            {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${i * 20} 0v74`} stroke="#b9d0dc" />)}
            <rect x="14" y="14" width="34" height="42" rx="3" fill="#eaf6fc" stroke="#7fa0b2" strokeWidth="2" />
            <rect x="96" y="20" width="4" height="54" fill="#8aa" /><path d="M76 20h24" stroke="#8aa" strokeWidth="3" />
            {[84, 90, 96].map((x) => <path key={x} d={`M${x} 28v16`} stroke="#6cb4e8" strokeDasharray="2 3" />)}
            <ellipse cx="124" cy="84" rx="20" ry="8" fill="#fff" />
          </>
        );
      case 'cafe':
        return (
          <>
            <rect width="160" height="100" fill={wall} /><rect y="62" width="160" height="38" fill={`hsl(${(hue + 30) % 360} 40% 30%)`} />
            <ellipse cx="80" cy="66" rx="64" ry="12" fill="#e9dcc3" />
            <ellipse cx="50" cy="62" rx="12" ry="5" fill="#fff" /><rect x="40" y="52" width="20" height="10" rx="3" fill="#c98b4a" />
            <circle cx="84" cy="60" r="8" fill="#e8b34a" /><circle cx="84" cy="60" r="4" fill="#f6d77a" />
            <rect x="106" y="50" width="14" height="14" rx="3" fill="#fff" /><path d="M120 54q6 3 0 8" stroke="#fff" fill="none" strokeWidth="2" />
            <path d="M110 44q-3-6 0-10M116 44q-3-6 0-10" stroke="#fff" opacity=".6" fill="none" />
          </>
        );
      case 'piscina':
        return (
          <>
            <rect width="160" height="100" fill="#7fc1e8" /><rect y="0" width="160" height="30" fill="#9fd6f2" />
            <rect x="12" y="38" width="136" height="48" rx="8" fill="#2b8fd0" />
            {[0, 1, 2, 3].map((i) => <path key={i} d={`M20 ${48 + i * 10}q10-5 20 0t20 0t20 0t20 0t20 0t20 0`} stroke="#9fe0ff" fill="none" />)}
            <rect x="0" y="86" width="160" height="14" fill="#d8c9a5" /><rect x="116" y="76" width="30" height="8" rx="3" fill={accent} />
          </>
        );
      case 'sala':
        return (
          <>
            <rect width="160" height="100" fill={wall} /><rect y="72" width="160" height="28" fill={floor} />
            <rect x="12" y="46" width="78" height="28" rx="6" fill={accent} /><rect x="12" y="38" width="78" height="14" rx="6" fill={accent} opacity=".8" />
            <rect x="104" y="26" width="42" height="26" rx="2" fill="#0d1b2a" /><rect x="107" y="29" width="36" height="20" fill="#26a269" /><circle cx="125" cy="39" r="5" stroke="#fff" fill="none" />
            <rect x="110" y="52" width="30" height="6" fill={wallD} />
          </>
        );
      case 'churrasqueira':
        return (
          <>
            <rect width="160" height="100" fill="#26394f" /><rect y="76" width="160" height="24" fill="#4b3b2a" />
            <rect x="46" y="44" width="68" height="34" fill="#7a3b2a" /><rect x="50" y="58" width="60" height="4" fill="#222" />
            {[58, 72, 86, 100].map((x) => <path key={x} d={`M${x} 56q-5-10 0-18q6 8 0 18z`} fill="#ff8a1f" />)}
            <rect x="52" y="48" width="56" height="3" fill="#aaa" />
            <rect x="56" y="38" width="10" height="4" rx="2" fill="#c25" /><rect x="76" y="38" width="10" height="4" rx="2" fill="#c25" />
          </>
        );
      case 'vista':
        return (
          <>
            <defs><linearGradient id={`sky${hue}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2c1f55" /><stop offset="1" stopColor="#ef8d4a" /></linearGradient></defs>
            <rect width="160" height="100" fill={`url(#sky${hue})`} />
            <path d="M0 78h24v-18h12v18h14v-28h10v28h20v-10h12v10h68v22H0z" fill="#16132a" />
            <path d="M52 70q28-26 56 0z" fill="#2a2548" /><path d="M58 70q22-18 44 0" stroke={light} fill="none" opacity=".8" />
            <path d="M40 46v-8M120 46v-8" stroke="#ddd" /><circle cx="40" cy="36" r="2.5" fill={light} /><circle cx="120" cy="36" r="2.5" fill={light} />
          </>
        );
    }
  })();
  return <svg className={className} viewBox="0 0 160 100" role="img" aria-label={scene} preserveAspectRatio="xMidYMid slice">{body}</svg>;
}
