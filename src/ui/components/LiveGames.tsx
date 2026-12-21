// Jogos rápidos ao vivo: Grito da torcida (toques no ritmo) e Quiz do intervalo.
// Pausam o relógio enquanto abertos e ficam desligados junto dos minigames de bola parada.
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import type { Fixture } from '../../engine/types';
import type { LiveView } from '../../engine/live';
import { answerShout, finishQuiz, quizDone, quizFor, quizPrize, shoutDue, shoutLevel, SHOUT_GOOD, SHOUT_GREAT, SHOUT_SECONDS, QUIZ_BONUS, QUIZ_PER_HIT } from '../../engine/liveGames';
import { difficultyOf } from '../../engine/difficulty';
import { brl } from '../../engine/util';
import { arcadeEnabled } from './LiveExtras';
import './liveboost.css';
import '../screens/goals.css';

export function ShoutHost({ f, v, mySide, enabled }: { f: Fixture; v: LiveView; mySide: 0 | 1; enabled: boolean }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const speed = useGame((s) => s.speed);
  const skip = useGame((s) => s.skip);
  const setSpeed = useGame((s) => s.setSpeed);
  const [cur, setCur] = useState<{ key: string; title: string; line: string; taps: number; left: number; msg: string; over: boolean } | null>(null);
  const due = enabled && speed === 1 && !skip && !cur && arcadeEnabled() && f.live && v.clock.phase !== 'INT' ? shoutDue(g, f, v.clock.elapsed) : null;
  useEffect(() => {
    if (!due) return;
    const mine = v.score[mySide]; const other = v.score[1 - mySide];
    const extra = due.key === 'fim' ? (mine < other ? ' Estamos perdendo: bota fé!' : mine === other ? ' Está empatado: o gol sai com a torcida!' : ' Estamos na frente: segura a pressão!') : '';
    setCur({ key: due.fullKey, title: due.title, line: due.line + extra, taps: 0, left: SHOUT_SECONDS, msg: '', over: false });
    setSpeed(0);
  }, [due?.fullKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const started = useRef(false);
  useEffect(() => {
    if (!cur || cur.over || cur.taps === 0) return;
    if (!started.current) started.current = true;
    const t = window.setInterval(() => setCur((o) => (o && !o.over ? (o.left <= 0.1 ? { ...o, left: 0, over: true } : { ...o, left: Math.max(0, o.left - 0.1) }) : o)), 100);
    return () => window.clearInterval(t);
  }, [cur?.over, cur?.taps === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!cur?.over || cur.msg) return;
    run((d) => { const r = answerShout(d, cur.key, cur.taps); setCur((o) => (o ? { ...o, msg: r.msg } : o)); return { ok: r.ok, msg: '' }; });
  }, [cur?.over]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const close = () => { started.current = false; setCur(null); setSpeed(1); };
  const lvl = shoutLevel(cur.taps);
  return (
    <div className="lb-over" role="dialog" aria-label="Grito da torcida">
      <div className="lb-card">
        <div className="lb-card-t">📣 {cur.title}</div>
        {!cur.over ? (
          <>
            <p className="small">{cur.line}</p>
            <div className="lg-meter" aria-label={`${cur.taps} toques`}><i style={{ width: `${Math.min(100, (cur.taps / SHOUT_GREAT) * 100)}%` }} /></div>
            <div className="row between tiny muted"><span>{cur.taps} toques (meta {SHOUT_GREAT})</span><span>{cur.taps === 0 ? `Começa no 1º toque (${SHOUT_SECONDS}s)` : `${cur.left.toFixed(1)}s`}</span></div>
            <button className="btn primary lg-tap" onPointerDown={(e) => { e.preventDefault(); setCur((o) => (o && !o.over ? { ...o, taps: o.taps + 1 } : o)); }} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') setCur((o) => (o && !o.over ? { ...o, taps: o.taps + 1 } : o)); }}>🔊 CANTAR!</button>
            <button className="btn sm" onClick={() => { run((d) => answerShout(d, cur.key, 0) && { ok: true, msg: '' }); close(); }}>Só assistir</button>
          </>
        ) : (
          <>
            <p className={`bold ${lvl === 'otimo' ? 'lb-win' : ''}`}>{cur.msg || '…'}</p>
            <p className="small muted">{cur.taps} toques. {lvl === 'fraco' ? `Precisa de ${SHOUT_GOOD} para a torcida responder.` : lvl === 'bom' ? `Com ${SHOUT_GREAT} o estádio inteiro canta.` : 'Mandou muito!'}</p>
            <button className="btn primary sm" onClick={close}>▶ Continuar o jogo</button>
          </>
        )}
      </div>
    </div>
  );
}

export function QuizHost({ f, v, enabled }: { f: Fixture; v: LiveView; enabled: boolean }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const speed = useGame((s) => s.speed);
  const skip = useGame((s) => s.skip);
  const setSpeed = useGame((s) => s.setSpeed);
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [done, setDone] = useState(false);
  const due = enabled && speed === 1 && !skip && !open && arcadeEnabled() && f.live && v.clock.phase === 'INT' && !quizDone(g, f);
  useEffect(() => {
    if (!due) return;
    setOpen(true); setI(0); setPicked(null); setRight(0); setDone(false);
    setSpeed(0);
  }, [due]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const qs = quizFor(g, f);
  const q = qs[Math.min(i, qs.length - 1)];
  const k = difficultyOf(g).reward;
  const close = () => { setOpen(false); setSpeed(1); };
  const answer = (n: number) => { if (picked !== null) return; setPicked(n); if (n === q.correct) setRight((r) => r + 1); };
  const next = () => {
    if (i + 1 < qs.length) { setI(i + 1); setPicked(null); return; }
    run((d) => finishQuiz(d, f, right) && { ok: true, msg: '' });
    setDone(true);
  };
  return (
    <div className="lb-over" role="dialog" aria-label="Quiz do intervalo">
      <div className="lb-card">
        <div className="lb-card-t">🧠 Quiz do intervalo</div>
        {!done ? (
          <>
            <div className="tiny muted">Pergunta {i + 1} de {qs.length} • {brl(Math.round(QUIZ_PER_HIT * k))} por acerto, +{brl(Math.round(QUIZ_BONUS * k))} se gabaritar</div>
            <p className="bold" style={{ margin: 0 }}>{q.q}</p>
            <div className="lg-opts">
              {q.options.map((o, n) => (
                <button key={o} className={`btn lg-opt ${picked !== null ? (n === q.correct ? 'right' : n === picked ? 'wrong' : '') : ''}`} disabled={picked !== null} onClick={() => answer(n)}>{o}</button>
              ))}
            </div>
            {picked !== null && (
              <>
                <p className="small">{picked === q.correct ? '✅ Acertou!' : `❌ Era: ${q.options[q.correct]}.`}{q.fun ? ` ${q.fun}` : ''}</p>
                <button className="btn primary sm" onClick={next}>{i + 1 < qs.length ? 'Próxima' : 'Ver prêmio'}</button>
              </>
            )}
            {picked === null && <button className="btn sm" onClick={close}>Pular o quiz</button>}
          </>
        ) : (
          <>
            <p className={`bold ${right >= 3 ? 'lb-win' : ''}`}>{right}/3 acertos {right >= 3 ? '🧠 Gabaritou!' : ''}</p>
            <p className="small muted">{quizPrize(g, right) > 0 ? `O patrocinador do intervalo pagou ${brl(quizPrize(g, right))}.` : 'Sem prêmio dessa vez.'}</p>
            <button className="btn primary sm" onClick={close}>▶ Continuar o jogo</button>
          </>
        )}
      </div>
    </div>
  );
}
