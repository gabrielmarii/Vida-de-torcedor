// Coreografia ao vivo: no estádio, nos primeiros minutos, o setor espera o seu comando.
// Minigame de ritmo: acenda cada ponto da onda no tempo certo. Pausa o relógio enquanto aberto.
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import type { Fixture } from '../../engine/types';
import { coreoDef, coreoDue, prepOf, runCoreo } from '../../engine/coreo';
import { arcadeEnabled } from './LiveExtras';
import './liveboost.css';
import '../screens/coreo.css';

const BEAT_MS = 800;

export function CoreoHost({ f, elapsed, enabled }: { f: Fixture; elapsed: number; enabled: boolean }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const speed = useGame((s) => s.speed);
  const skip = useGame((s) => s.skip);
  const setSpeed = useGame((s) => s.setSpeed);
  const [open, setOpen] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [hitIdx, setHitIdx] = useState<number[]>([]);
  const [msg, setMsg] = useState('');
  const due = enabled && speed === 1 && !skip && !open && arcadeEnabled() && f.live ? coreoDue(g, f, elapsed) : null;
  useEffect(() => { if (due) { setOpen(true); setBeat(-1); setHitIdx([]); setMsg(''); setSpeed(0); } }, [due?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = g.coreo?.plans[f.id];
  const def = plan ? coreoDef(plan.id) : null;
  const total = def?.beats ?? 0;
  const hits = hitIdx.length;
  const live = useRef({ beat: -1, hitIdx: [] as number[] });
  live.current = { beat, hitIdx };
  useEffect(() => {
    if (!open || !total || msg) return;
    if (beat < 0) { const t = window.setTimeout(() => setBeat(0), 900); return () => window.clearTimeout(t); }
    if (beat >= total) {
      run((d) => { const r = runCoreo(d, f.id, live.current.hitIdx.length, total); setMsg(r.msg); return { ok: r.ok, msg: '' }; });
      return;
    }
    const t = window.setTimeout(() => setBeat((b) => b + 1), BEAT_MS);
    return () => window.clearTimeout(t);
  }, [open, beat, total, msg]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open || !plan || !def) return null;
  const tap = (i: number) => {
    const c = live.current;
    if (c.beat !== i || c.hitIdx.includes(i)) return;
    setHitIdx((h) => [...h, i]);
  };
  const close = () => { setOpen(false); setSpeed(1); };
  const skipIt = () => { run((d) => { runCoreo(d, f.id, 0, Math.max(1, total)); return { ok: true, msg: '' }; }); close(); };
  return (
    <div className="lb-over" role="dialog" aria-label="Coreografia da torcida">
      <div className="lb-card">
        <div className="lb-card-t">{def.emoji} {def.name}</div>
        {!msg ? (
          <>
            <p className="small">Preparo do setor: {prepOf(g, f.id)}%. Toque no ponto aceso no tempo certo!</p>
            <div className="coreo-beats" aria-label="Pontos da coreografia">
              {Array.from({ length: total }, (_, i) => (
                <button key={i} className={`coreo-beat${beat === i ? ' on' : ''}${hitIdx.includes(i) ? ' hit' : ''}${i < beat && !hitIdx.includes(i) ? ' miss' : ''}`} onPointerDown={(e) => { e.preventDefault(); tap(i); }} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') tap(i); }} aria-label={`Ponto ${i + 1}`}>{i + 1}</button>
              ))}
            </div>
            <div className="tiny muted">{beat < 0 ? 'Preparar…' : `${Math.min(beat + 1, total)}/${total} • acertos ${hits}`}</div>
            {beat < 0 && <button className="btn sm" onClick={skipIt}>Deixar o setor fazer sozinho</button>}
          </>
        ) : (
          <>
            <p className="bold">{msg}</p>
            <p className="small muted">{hits}/{total} no ritmo.</p>
            <button className="btn primary sm" onClick={close}>▶ Continuar o jogo</button>
          </>
        )}
      </div>
    </div>
  );
}
