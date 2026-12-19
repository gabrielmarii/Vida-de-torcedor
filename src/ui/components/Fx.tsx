import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { brl } from '../../engine/util';

interface Float { id: number; delta: number }
interface Piece { id: number; x: number; c: string; d: number; r: number; w: number; dur: number }

const CONFETTI = ['#ffc94d', '#ff5f57', '#36d399', '#6aa6ff', '#ffffff', '#ff9277'];
let uid = 1;

/**
 * Camada de feedback: "+R$ / -R$" flutuando quando o saldo muda e chuva de confete
 * quando o seu clube ganha um título. Só CSS (leve); no Modo economia some sozinha.
 */
export function FxLayer() {
  const [floats, setFloats] = useState<Float[]>([]);
  const [confetti, setConfetti] = useState<Piece[]>([]);
  const acc = useRef(0);
  useEffect(() => {
    let last = useGame.getState().game?.finance.balance ?? 0;
    let titles = titlesOf();
    let timer = 0;
    const flush = () => {
      timer = 0;
      const d = acc.current; acc.current = 0;
      if (Math.abs(d) < 5) return;
      const f = { id: uid++, delta: d };
      setFloats((l) => [...l.slice(-2), f]);
      setTimeout(() => setFloats((l) => l.filter((x) => x.id !== f.id)), 2300);
    };
    const unsub = useGame.subscribe((st) => {
      const g = st.game;
      if (!g) { last = 0; titles = 0; return; }
      const b = g.finance.balance;
      if (b !== last) {
        acc.current += b - last; last = b;
        // junta várias mudanças seguidas (avanço de tempo) numa só animação
        if (!timer) timer = window.setTimeout(flush, 650);
      }
      const t = titlesOf();
      if (t > titles && titles > 0) burst();
      titles = t;
    });
    return () => { unsub(); if (timer) clearTimeout(timer); };
  }, []);
  const burst = () => {
    const ps: Piece[] = Array.from({ length: 46 }, () => ({ id: uid++, x: Math.random() * 100, c: CONFETTI[Math.floor(Math.random() * CONFETTI.length)], d: Math.random() * 0.5, r: Math.random() * 360, w: 6 + Math.random() * 6, dur: 2.2 + Math.random() * 1.6 }));
    setConfetti(ps);
    setTimeout(() => setConfetti([]), 4600);
  };
  return (
    <>
      <div className="fx-floats" aria-hidden>
        {floats.map((f) => <span key={f.id} className={`fx-float ${f.delta > 0 ? 'up' : 'down'}`}>{f.delta > 0 ? '+' : '−'}{brl(Math.abs(f.delta))}</span>)}
      </div>
      {confetti.length > 0 && (
        <div className="fx-confetti" aria-hidden>
          {confetti.map((p) => <i key={p.id} style={{ left: `${p.x}%`, background: p.c, width: p.w, height: p.w * 1.6, animationDelay: `${p.d}s`, animationDuration: `${p.dur}s`, transform: `rotate(${p.r}deg)` }} />)}
        </div>
      )}
    </>
  );
}

/** Quantos títulos o clube do jogador tem (some em Libertadores, Copa etc.). */
function titlesOf(): number {
  const g = useGame.getState().game;
  if (!g) return 0;
  return (g.league.titles[g.character.clubId] ?? []).length;
}
