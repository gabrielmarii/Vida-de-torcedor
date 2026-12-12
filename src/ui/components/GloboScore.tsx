import { useEffect, useRef, useState } from 'react';
import { clubById } from '../../data/clubs';
import { compLabel } from '../../engine/league';
import { globoClock } from '../../engine/globoClock';
import type { Fixture } from '../../engine/types';
import type { LiveView } from '../../engine/live';
import { Crest } from './ui';

type Mode = 'in' | 'compact' | 'ext' | 'out';

/** Placar da Globo 2025 (reprodução em CSS) com entrada, saída, extenso, acréscimos e animação de gol. */
export function GloboScore({ f, v, finished }: { f: Fixture; v: LiveView; finished: boolean }) {
  const home = clubById(f.home);
  const away = clubById(f.away);
  const [mode, setMode] = useState<Mode>('in');
  const [ext, setExt] = useState(false);
  const [goal, setGoal] = useState<{ key: string; side: 'home' | 'away'; leave: boolean } | null>(null);
  const [gone, setGone] = useState(false);
  const seenGoal = useRef<string | null>(null);
  const seenScore = useRef<[number, number]>(v.score);
  const [bump, setBump] = useState<[number, number]>([0, 0]);

  // entrada: escudos + barras, depois mostra o extenso por alguns segundos
  useEffect(() => {
    const a = setTimeout(() => { setMode('compact'); setExt(true); }, 1700);
    const b = setTimeout(() => setExt(false), 5200);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);

  // gol: anima e mostra o extenso depois
  const g = v.lastGoal;
  const gkey = g ? `${f.id}-${g.at}-${g.side}` : null;
  useEffect(() => {
    if (!gkey || !g) return;
    const first = seenGoal.current === null;
    seenGoal.current = gkey;
    if (first && v.clock.elapsed - g.at > 2) return;
    setGoal({ key: gkey, side: g.side!, leave: false });
    const a = setTimeout(() => setGoal((x) => (x ? { ...x, leave: true } : x)), 3600);
    const b = setTimeout(() => { setGoal(null); setExt(true); }, 4000);
    const c = setTimeout(() => setExt(false), 8000);
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c); };
  }, [gkey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const [h, a] = v.score; const [ph, pa] = seenScore.current;
    if (h !== ph || a !== pa) { setBump([h !== ph ? 1 : 0, a !== pa ? 1 : 0]); seenScore.current = v.score; }
  }, [v.score]);

  // apito final: mostra o extenso e sai
  useEffect(() => {
    if (!finished) return;
    setExt(true);
    const a = setTimeout(() => { setExt(false); setMode('out'); }, 5000);
    const b = setTimeout(() => setGone(true), 6200);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [finished]);

  if (gone) return null;
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const gc = goal ? clubById(goal.side === 'home' ? f.home : f.away) : null;
  const reds = v.cards.reds;
  const cls = `gp${mode === 'in' ? ' in' : ''}${mode === 'out' ? ' out' : ''}${ext && mode !== 'in' ? ' ext' : ''}`;
  return (
    <div className={cls} style={{ ['--hc' as string]: home.colors[0], ['--ac' as string]: away.colors[0], ['--stripe' as string]: '#fff' }} aria-label={`${home.name} ${v.score[0]} x ${v.score[1]} ${away.name}`}>
      <div className="gp-time">
        <span className="gp-ph">{clk.phase || '—'}</span>
        <span className="gp-clk">{clk.phase === 'INT' ? 'INT' : clk.main}</span>
        {clk.extra && <><span className="gp-add">+{clk.extra.add}</span><span className="gp-xclk">{clk.extra.clock}</span></>}
      </div>
      <div className="gp-team gp-h" style={{ ['--stripe' as string]: home.colors[1] === '#111111' ? '#fff' : home.colors[1] }}>
        <span className="gp-crest-w"><Crest clubId={f.home} size={34} /></span>
        <span className="gp-name"><span className="gp-short">{home.short}</span><span className="gp-long">{home.name}</span></span>
        <span key={'h' + v.score[0]} className={`gp-n${bump[0] ? ' bump' : ''}`}>{v.score[0]}</span>
        {reds[0] > 0 && <i className="gp-red">{reds[0]}</i>}
      </div>
      <div className="gp-team gp-a" style={{ ['--stripe' as string]: away.colors[1] === '#111111' ? '#fff' : away.colors[1] }}>
        <span className="gp-crest-w"><Crest clubId={f.away} size={34} /></span>
        <span className="gp-name"><span className="gp-short">{away.short}</span><span className="gp-long">{away.name}</span></span>
        <span key={'a' + v.score[1]} className={`gp-n${bump[1] ? ' bump' : ''}`}>{v.score[1]}</span>
        {reds[1] > 0 && <i className="gp-red">{reds[1]}</i>}
      </div>
      <div className="gp-comp">{compLabel(f).split(' • ')[0]}</div>
      {goal && gc && (
        <div key={goal.key} className={`gp-goal${goal.leave ? ' leave' : ''}`} style={{ ['--gc' as string]: gc.colors[0] }}>
          <div className="gp-gbar" />
          <span className="gp-gcrest"><Crest clubId={gc.id} size={52} /></span>
          <span className="gp-gtxt">G<i>O</i><i>O</i><i>O</i><i>O</i><i>L</i></span>
        </div>
      )}
    </div>
  );
}
