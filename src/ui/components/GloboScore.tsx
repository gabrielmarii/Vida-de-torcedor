import { useEffect, useRef, useState } from 'react';
import { clubById } from '../../data/clubs';
import { compLabel } from '../../engine/league';
import { globoClock } from '../../engine/globoClock';
import type { Fixture } from '../../engine/types';
import type { LiveView } from '../../engine/live';
import { Crest } from './ui';

type Mode = 'in' | 'compact';

/** Placar da Globo 2025 (reprodução em CSS) do pós-jogo: entrada animada e modo extenso fixo. */
export function GloboScore({ f, v }: { f: Fixture; v: LiveView }) {
  const home = clubById(f.home);
  const away = clubById(f.away);
  const [mode, setMode] = useState<Mode>('in');
  const [ext, setExt] = useState(false);
  const seenScore = useRef<[number, number]>(v.score);
  const [bump, setBump] = useState<[number, number]>([0, 0]);

  // entrada: escudos + barras, depois mostra o extenso por alguns segundos
  useEffect(() => {
    const a = setTimeout(() => { setMode('compact'); setExt(true); }, 1700);
    return () => clearTimeout(a);
  }, []);

  useEffect(() => {
    const [h, a] = v.score; const [ph, pa] = seenScore.current;
    if (h !== ph || a !== pa) { setBump([h !== ph ? 1 : 0, a !== pa ? 1 : 0]); seenScore.current = v.score; }
  }, [v.score]);

  const clk = globoClock(v.clock.elapsed, true);
  const reds = v.cards.reds;
  const cls = `gp${mode === 'in' ? ' in' : ''}${ext && mode !== 'in' ? ' ext' : ''}`;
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
    </div>
  );
}
