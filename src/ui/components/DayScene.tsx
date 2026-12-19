import { useMemo } from 'react';
import { minuteOfDay } from '../../engine/time';
import { weatherOf } from '../../engine/narration';
import { useGame } from '../../store/gameStore';

type Period = 'madrugada' | 'amanhecer' | 'dia' | 'entardecer' | 'noite';

export function periodOf(minute: number): Period {
  const h = minute / 60;
  if (h < 5) return 'madrugada';
  if (h < 8) return 'amanhecer';
  if (h < 17) return 'dia';
  if (h < 19.5) return 'entardecer';
  return 'noite';
}

/**
 * Cena do dia: céu muda por horário (madrugada, amanhecer, dia, entardecer, noite) e pelo clima
 * (nublado, chuva, tempestade, neve), com silhueta de estádio. Fica atrás do conteúdo do hero.
 */
export function DayScene() {
  const now = useGame((s) => s.game!.now);
  const city = useGame((s) => s.game!.location.cityId);
  const md = minuteOfDay(now);
  const w = weatherOf(city, now);
  const period = periodOf(md);
  const cond = w.cond === 'noite' ? 'sol' : w.cond;
  const night = period === 'noite' || period === 'madrugada';
  // posição do astro: arco do nascer (6h) ao pôr (18h); lua de 19h às 5h
  const t = night ? ((md / 60 + 5) % 24) / 12 : Math.min(1, Math.max(0, (md / 60 - 5.5) / 13));
  const x = 8 + t * 84;
  const y = 62 - Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) * 48;
  const stars = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ l: (i * 37) % 100, t: (i * 53) % 55, d: (i % 5) * 0.6 })), []);
  const cloudy = cond !== 'sol';
  const drops = cond === 'chuva' || cond === 'tempestade' || cond === 'neve';
  return (
    <div className={`scene p-${period} c-${cond}`} aria-hidden>
      {night && stars.map((s, i) => <i key={i} className="star" style={{ left: `${s.l}%`, top: `${s.t}%`, animationDelay: `${s.d}s` }} />)}
      <i className={night ? 'moon' : 'sun'} style={{ left: `${x}%`, top: `${y}%` }} />
      {cloudy && <><i className="cloud c1" /><i className="cloud c2" /><i className="cloud c3" /></>}
      {drops && <div className="precip">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 97) % 100}%`, animationDelay: `${(i % 6) * 0.17}s` }} />)}</div>}
      {cond === 'tempestade' && <i className="flash" />}
      <svg className="skyline" viewBox="0 0 400 60" preserveAspectRatio="none">
        <path d="M0 60V44h30v-8h24v8h20V30l30-8h100l30 8v14h26v-6h22v6h30V34h38v26z" />
        <g className="lights"><circle cx="82" cy="26" r="2" /><circle cx="318" cy="26" r="2" /><circle cx="200" cy="22" r="2" /></g>
      </svg>
    </div>
  );
}
