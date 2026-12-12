import { useEffect, useRef, useState } from 'react';
import { clubById } from '../../data/clubs';
import { globoClock } from '../../engine/globoClock';
import type { Fixture } from '../../engine/types';
import type { LiveView } from '../../engine/live';
import { useGame } from '../../store/gameStore';
import trofeu from '../../assets/placar-paulista-trofeu.webp';

/** Placar do Campeonato Paulista (reprodução em CSS): duas linhas, faixa de cor, agregado, acréscimos e GOOOOOOL. */
export function PaulistaScore({ f, v, finished }: { f: Fixture; v: LiveView; finished: boolean }) {
  const home = clubById(f.home);
  const away = clubById(f.away);
  const fixtures = useGame((s) => s.game?.league.fixtures);
  const [on, setOn] = useState(false);
  const [goal, setGoal] = useState<{ key: string; leave: boolean } | null>(null);
  const [bump, setBump] = useState<[number, number]>([0, 0]);
  const seenGoal = useRef<string | null>(null);
  const seenScore = useRef<[number, number]>(v.score);

  useEffect(() => { const t = setTimeout(() => setOn(true), 60); return () => clearTimeout(t); }, []);

  const g = v.lastGoal;
  const gkey = g ? `${f.id}-${g.at}-${g.side}` : null;
  useEffect(() => {
    if (!gkey || !g) return;
    const first = seenGoal.current === null;
    seenGoal.current = gkey;
    if (first && v.clock.elapsed - g.at > 2) return;
    setGoal({ key: gkey, leave: false });
    const a = setTimeout(() => setGoal((x) => (x ? { ...x, leave: true } : x)), 3800);
    const b = setTimeout(() => setGoal(null), 4200);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [gkey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const [h, a] = v.score; const [ph, pa] = seenScore.current;
    if (h !== ph || a !== pa) { setBump([h !== ph ? 1 : 0, a !== pa ? 1 : 0]); seenScore.current = v.score; }
  }, [v.score]);

  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  // agregado: jogo de volta soma a ida (o mandante da volta foi visitante na ida)
  let agg: [number, number] | null = null;
  if (f.leg === 2 && fixtures) {
    const first = fixtures.find((x) => x.id === f.id.replace(/-2$/, '-1'));
    if (first?.played) agg = [v.score[0] + first.ag, v.score[1] + first.hg];
  }
  const time = clk.phase === 'INT' ? 'INTERVALO' : clk.phase === 'FIM' ? 'FIM DE JOGO' : `${clk.phase} ${clk.main}`;
  return (
    <div className={`pp${on ? ' on' : ''}${agg ? ' agg' : ''}${clk.extra ? ' acr' : ''}`} aria-label={`${home.name} ${v.score[0]} x ${v.score[1]} ${away.name}`}>
      <img className="pp-cup" src={trofeu} alt="" />
      <div className="pp-board">
        {[{ c: home, n: v.score[0], i: 0, a: agg?.[0] }, { c: away, n: v.score[1], i: 1, a: agg?.[1] }].map((r) => (
          <div key={r.i} className="pp-row">
            <i className="pp-stripe" style={{ background: r.c.colors[0] }} />
            <span className="pp-name">{r.c.short}</span>
            <span key={r.n} className={`pp-n${bump[r.i] ? ' bump' : ''}`}>{r.n}</span>
            {r.a !== undefined && <span className="pp-agg">{r.a}</span>}
          </div>
        ))}
        {goal && (
          <div key={goal.key} className={`pp-goal${goal.leave ? ' leave' : ''}`}><b>GOOOOOOL</b></div>
        )}
      </div>
      <div className="pp-strip"><span>{time}</span>{clk.extra && <em>+{clk.extra.add} {clk.extra.clock}</em>}</div>
    </div>
  );
}
