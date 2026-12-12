import { useEffect, useRef, useState } from 'react';
import { clubById } from '../../data/clubs';
import { globoClock } from '../../engine/globoClock';
import { globo2015Color } from '../../engine/tvScore';
import type { Fixture } from '../../engine/types';
import type { LiveView } from '../../engine/live';
import { useGame } from '../../store/gameStore';

interface P { f: Fixture; v: LiveView; finished: boolean }

/** Efeitos comuns: gol (aparece alguns segundos), número que "pula" e entrada. */
function useFx(f: Fixture, v: LiveView, goalMs: number) {
  const [on, setOn] = useState(false);
  const [goal, setGoal] = useState<{ key: string; side: 'home' | 'away' } | null>(null);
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
    setGoal({ key: gkey, side: g.side! });
    const t = setTimeout(() => setGoal(null), goalMs);
    return () => clearTimeout(t);
  }, [gkey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const [h, a] = v.score; const [ph, pa] = seenScore.current;
    if (h !== ph || a !== pa) { setBump([h !== ph ? 1 : 0, a !== pa ? 1 : 0]); seenScore.current = v.score; }
  }, [v.score]);
  return { on, goal, bump };
}

const label = (phase: string) => (phase === '1T' ? '1º' : phase === '2T' ? '2º' : phase);

/** Placar do SporTV 2021 (reprodução em CSS): nomes + placar escuro + faixa vermelha, relógio ciano, acréscimos e GOOOOOOOL. */
export function SporTVScore({ f, v, finished }: P) {
  const h = clubById(f.home), a = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4200);
  const [ext, setExt] = useState(true);
  useEffect(() => { const t = setTimeout(() => setExt(false), 4500); return () => clearTimeout(t); }, []);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const long = ext || finished;
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : `${label(clk.phase) || ''} ${clk.run}`;
  const gc = goal ? clubById(goal.side === 'home' ? f.home : f.away) : null;
  return (
    <div className={`sp${on ? ' on' : ''}${long ? ' long' : ''}`} aria-label={`${h.name} ${v.score[0]} x ${v.score[1]} ${a.name}`}>
      <div className="sp-main">
        <i className="sp-mark" />
        {goal && gc ? (
          <div key={goal.key} className="sp-goal"><span>★</span><b>GOOOOOOOL! {gc.short}</b></div>
        ) : (
          <>
            <span className="sp-name">{long ? h.name : h.short}</span>
            <span className="sp-score"><em key={'h' + v.score[0]} className={bump[0] ? 'bump' : ''}>{v.score[0]}</em> – <em key={'a' + v.score[1]} className={bump[1] ? 'bump' : ''}>{v.score[1]}</em></span>
            <span className="sp-name">{long ? a.name : a.short}</span>
          </>
        )}
        <i className="sp-red" />
      </div>
      <div className="sp-time">{time}</div>
      {clk.extra && <div className="sp-add">+{clk.extra.add}</div>}
    </div>
  );
}

/** Placar da Band 2014 (reprodução em CSS): barra escura inclinada, caixas vermelhas de gols, relógio branco e aba do tempo. */
export function BandScore({ f, v, finished }: P) {
  const h = clubById(f.home), a = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4200);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : clk.run;
  const tab = clk.phase === 'INT' || clk.phase === 'FIM' ? '' : clk.phase === '1T' ? '1' : '2';
  return (
    <div className={`bd${on ? ' on' : ''}`} aria-label={`${h.name} ${v.score[0]} x ${v.score[1]} ${a.name}`}>
      <div className="bd-bar">
        <span className="bd-name l">{h.short}</span>
        <span key={'h' + v.score[0]} className={`bd-n${bump[0] ? ' bump' : ''}${goal?.side === 'home' ? ' hot' : ''}`}>{v.score[0]}</span>
        <span className="bd-clk">{time}</span>
        <span key={'a' + v.score[1]} className={`bd-n${bump[1] ? ' bump' : ''}${goal?.side === 'away' ? ' hot' : ''}`}>{v.score[1]}</span>
        <span className="bd-name r">{a.short}</span>
      </div>
      {tab && <div className="bd-tab">{tab}{clk.extra ? <b>+{clk.extra.add}</b> : null}</div>}
      {goal && <div key={goal.key} className="bd-goal">GOOOL! {clubById(goal.side === 'home' ? f.home : f.away).short}</div>}
    </div>
  );
}

/** Placar da Globo 2018 (reprodução em CSS): duas linhas azul-petróleo, bolinha de gol verde-limão, aba do tempo e acréscimos. */
export function Globo2018Score({ f, v, finished }: P) {
  const h = clubById(f.home), a = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4500);
  const [ext, setExt] = useState(true);
  useEffect(() => { const t = setTimeout(() => setExt(false), 4000); return () => clearTimeout(t); }, []);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const long = ext || !!goal || finished;
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : clk.run;
  return (
    <div className={`g18${on ? ' on' : ''}${long ? ' long' : ''}`} aria-label={`${h.name} ${v.score[0]} x ${v.score[1]} ${a.name}`}>
      {[{ c: h, n: v.score[0], i: 0, s: 'home' }, { c: a, n: v.score[1], i: 1, s: 'away' }].map((r) => (
        <div key={r.i} className={`g18-row${goal?.side === r.s ? ' hot' : ''}`}>
          <i style={{ background: r.c.colors[0] }} />
          <span className="g18-name">{long ? r.c.name : r.c.short}</span>
          <b key={r.n} className={`g18-n${bump[r.i] ? ' bump' : ''}`}>{r.n}</b>
        </div>
      ))}
      <div className="g18-foot">
        <span className="g18-ph">{label(clk.phase) || '–'}</span>
        <span className="g18-clk">{time}</span>
        {clk.extra && <span className="g18-add">+{clk.extra.add}</span>}
      </div>
    </div>
  );
}

/** Placar da Globo 2015 (reprodução em CSS): barra cinza inclinada, bola no meio, caixa colorida do tempo (cor por competição). */
export function Globo2015Score({ f, v, finished }: P) {
  const h = clubById(f.home), a = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4200);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : clk.run;
  return (
    <div className={`g15${on ? ' on' : ''}`} style={{ ['--cc' as string]: globo2015Color(f.comp) }} aria-label={`${h.name} ${v.score[0]} x ${v.score[1]} ${a.name}`}>
      <div className="g15-bar">
        <span className="g15-name l">{h.short}</span>
        <b key={'h' + v.score[0]} className={`g15-n${bump[0] ? ' bump' : ''}`}>{v.score[0]}</b>
        <i className={`g15-ball${goal ? ' spin' : ''}`} />
        <b key={'a' + v.score[1]} className={`g15-n${bump[1] ? ' bump' : ''}`}>{v.score[1]}</b>
        <span className="g15-name r">{a.short}</span>
        <span className="g15-time"><i>{label(clk.phase) || '–'}</i>{time}</span>
      </div>
      {clk.extra && <div className="g15-add">+{clk.extra.add}</div>}
      {goal && <div key={goal.key} className="g15-goal">GOL! {clubById(goal.side === 'home' ? f.home : f.away).short}</div>}
    </div>
  );
}

/** Agregado (jogo de volta soma a ida). */
function useAgg(f: Fixture, v: LiveView): [number, number] | null {
  const fixtures = useGame((s) => s.game?.league.fixtures);
  if (f.leg !== 2 || !fixtures) return null;
  const first = fixtures.find((x) => x.id === f.id.replace(/-2$/, '-1'));
  return first?.played ? [v.score[0] + first.ag, v.score[1] + first.hg] : null;
}

/** Placar da Libertadores (dourado/preto) e da Sul-Americana (prata/azul), 2019-2022: nomes, gols com taça no meio, relógio e +acréscimos em vermelho. */
export function ContinentalScore({ f, v, finished, cup }: P & { cup: 'libertadores' | 'sulamericana' | 'recopa' }) {
  const h = clubById(f.home), a = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4200);
  const agg = useAgg(f, v);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : clk.run;
  return (
    <div className={`ct ${cup}${on ? ' on' : ''}`} aria-label={`${h.name} ${v.score[0]} x ${v.score[1]} ${a.name}`}>
      <div className="ct-bar">
        <i className="ct-red" />
        <span className="ct-name">{h.short}</span>
        <b key={'h' + v.score[0]} className={`ct-n${bump[0] ? ' bump' : ''}`}>{v.score[0]}</b>
        <span className="ct-cup">{cup === 'recopa' ? '⚽' : '🏆'}</span>
        <b key={'a' + v.score[1]} className={`ct-n${bump[1] ? ' bump' : ''}`}>{v.score[1]}</b>
        <span className="ct-name">{a.short}</span>
        <i className="ct-blue" />
        <span className="ct-clk">{time}</span>
        {agg && <span className="ct-agg">{agg[0]}-{agg[1]}</span>}
      </div>
      {clk.extra && <div className="ct-add">+{clk.extra.add}'</div>}
      {goal && <div key={goal.key} className="ct-goal">GOOOL! {clubById(goal.side === 'home' ? f.home : f.away).short}</div>}
    </div>
  );
}

/** Placar da Supercopa do Brasil 2022 (azul-marinho com frisos dourados, taça em cima, relógio branco). */
export function SupercopaScore({ f, v, finished }: P) {
  const h = clubById(f.home), a = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4200);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : clk.run;
  return (
    <div className={`sc${on ? ' on' : ''}`} aria-label={`${h.name} ${v.score[0]} x ${v.score[1]} ${a.name}`}>
      <span className="sc-cup">🏆</span>
      <div className="sc-bar">
        <span className="sc-name">{h.short}</span>
        <span className="sc-score"><em key={'h' + v.score[0]} className={bump[0] ? 'bump' : ''}>{v.score[0]}</em> - <em key={'a' + v.score[1]} className={bump[1] ? 'bump' : ''}>{v.score[1]}</em></span>
        <span className="sc-name">{a.short}</span>
        <span className="sc-clk">{time}</span>
        {clk.extra && <span className="sc-add">+{clk.extra.add}</span>}
      </div>
      {goal && <div key={goal.key} className="sc-goal">GOOOL! {clubById(goal.side === 'home' ? f.home : f.away).short}</div>}
    </div>
  );
}
