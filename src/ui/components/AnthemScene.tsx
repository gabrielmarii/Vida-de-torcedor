import { useEffect, useState } from 'react';
import { clubById } from '../../data/clubs';
import { playAnthem } from '../../audio/soundtrack';
import { Crest } from './ui';
import type { Fixture } from '../../engine/types';

/** Jogos cuja entrada já passou nesta sessão (não repete ao reabrir a tela). */
const seen = new Set<string>();

function Flag() {
  return (
    <svg viewBox="0 0 200 140" className="an-flag" role="img" aria-label="Bandeira do Brasil">
      <rect width="200" height="140" fill="#009b3a" />
      <polygon points="100,12 188,70 100,128 12,70" fill="#ffdf00" />
      <circle cx="100" cy="70" r="30" fill="#002776" />
      <path d="M72 62 Q100 54 128 78" stroke="#fff" strokeWidth="5" fill="none" />
    </svg>
  );
}

function Line({ color, side }: { color: string; side: 'h' | 'a' }) {
  return (
    <div className={`an-line ${side}`}>
      {Array.from({ length: 11 }, (_, i) => <i key={i} style={{ background: color, animationDelay: `${i * 0.35}s` }} />)}
    </div>
  );
}

/** Entrada dos jogadores com o Hino Nacional: túnel, bandeira do Brasil no centro e os escudos ao lado. */
export function AnthemScene({ f }: { f: Fixture }) {
  const [done, setDone] = useState(seen.has(f.id));
  useEffect(() => {
    if (done) return;
    const stop = playAnthem(() => { seen.add(f.id); setDone(true); });
    return () => { stop(); };
  }, [f.id, done]);
  if (done) return null;
  const home = clubById(f.home); const away = clubById(f.away);
  return (
    <div className="an-scene" aria-label="Entrada dos jogadores">
      <div className="an-title">🎺 Entrada dos jogadores • Hino Nacional</div>
      <div className="an-pitch">
        <div className="an-tunnel">TÚNEL</div>
        <Line color={home.colors[0]} side="h" />
        <Line color={away.colors[0]} side="a" />
        <div className="an-mid">
          <Crest clubId={f.home} size={46} />
          <Flag />
          <Crest clubId={f.away} size={46} />
        </div>
      </div>
      <button className="btn sm" onClick={() => { seen.add(f.id); setDone(true); }}>⏭ Pular cena</button>
    </div>
  );
}
