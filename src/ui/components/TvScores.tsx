import { useEffect, useRef, useState } from 'react';
import { clubById } from '../../data/clubs';
import { CUPS, nationInfo } from '../../data/nations';
import { EURO_DEFS, isEuroComp } from '../../data/euro';
import { globoClock } from '../../engine/globoClock';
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

/** Placar da Champions League (reprodução em CSS do modelo atual): relógio cinza com a bola de estrelas, barra azul com siglas e gols, caixa de acréscimos e agregado. */
export function ChampionsScore({ f, v, finished }: P) {
  const h = clubById(f.home), a = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4200);
  const agg = useAgg(f, v);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : clk.main;
  const gs = goal ? clubById(goal.side === 'home' ? f.home : f.away).short : null;
  return (
    <div className={`uc${on ? ' on' : ''}`} aria-label={`${h.name} ${v.score[0]} x ${v.score[1]} ${a.name}`}>
      <div className="uc-row">
        <div className="uc-clock">
          <svg viewBox="0 0 24 24" className="uc-ball" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#fff" stroke="#10163f" strokeWidth="1.6" /><path d="M12 6.2l3.6 2.6-1.4 4.3H9.8L8.4 8.8z" fill="#10163f" /><path d="M12 1.6v4.6M20.6 8l-5 .8M17.6 19.4l-3.4-6.3M6.4 19.4l3.4-6.3M3.4 8l5 .8" stroke="#10163f" strokeWidth="1.4" fill="none" /></svg>
          <b>{time}</b>
        </div>
        <i className="uc-sep" />
        <div className="uc-bar">
          <span className={`uc-t h${goal?.side === 'home' ? ' hot' : ''}`}>{h.short}</span>
          <b key={'h' + v.score[0]} className={`uc-n${bump[0] ? ' bump' : ''}`}>{v.score[0]}</b>
          <i className="uc-div" />
          <b key={'a' + v.score[1]} className={`uc-n${bump[1] ? ' bump' : ''}`}>{v.score[1]}</b>
          <span className={`uc-t a${goal?.side === 'away' ? ' hot' : ''}`}>{a.short}</span>
        </div>
        <i className="uc-red" />
      </div>
      {clk.extra && <div className="uc-add"><b>{clk.extra.clock.replace(/^0/, '')}</b><i>+{clk.extra.add}</i></div>}
      {agg && <div className="uc-agg">AGG {agg[0]}–{agg[1]}</div>}
      {gs && <div key={goal!.key} className="uc-goal">GOOOL! {gs}</div>}
    </div>
  );
}

/** Placar das copas de seleções (modelo do jogo, não é de emissora): bandeiras, placar, relógio e GOOOL. */
export function SelecaoScore({ f, v, finished }: P) {
  const h = nationInfo(f.home), a = nationInfo(f.away);
  const hc = clubById(f.home), ac = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4200);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : clk.main;
  const gs = goal ? clubById(goal.side === 'home' ? f.home : f.away).short : null;
  const cup = f.cup ? CUPS[f.cup] : undefined;
  return (
    <div className={`sel-sc${on ? ' on' : ''}`} data-cup={cup?.theme} aria-label={`${hc.name} ${v.score[0]} x ${v.score[1]} ${ac.name}`}>
      <div className="sel-tag">{cup?.emoji} {cup?.short}{f.stage ? ` • ${f.stage}` : f.cup === 'eliminatorias' ? ` • Rodada ${f.round}` : f.group ? ` • Grupo ${f.group}` : ''}</div>
      <div className="sel-row">
        <span className={`sel-t h${goal?.side === 'home' ? ' hot' : ''}`}><i>{h?.flag}</i>{hc.short}</span>
        <b key={'h' + v.score[0]} className={`sel-n${bump[0] ? ' bump' : ''}`}>{v.score[0]}</b>
        <span className="sel-time">{time}</span>
        <b key={'a' + v.score[1]} className={`sel-n${bump[1] ? ' bump' : ''}`}>{v.score[1]}</b>
        <span className={`sel-t a${goal?.side === 'away' ? ' hot' : ''}`}>{ac.short}<i>{a?.flag}</i></span>
      </div>
      {clk.extra && <div className="sel-add">+{clk.extra.add}</div>}
      {f.pens && finished && <div className="sel-add">pên. {f.pens[0]}–{f.pens[1]}</div>}
      {gs && <div key={goal!.key} className="sel-goal">GOOOL! {gs}</div>}
    </div>
  );
}

/** Placar das ligas europeias, Europa League, Conference e supercopas (modelo do jogo, não é de emissora). */
export function EuroScore({ f, v, finished }: P) {
  const h = clubById(f.home), a = clubById(f.away);
  const { on, goal, bump } = useFx(f, v, 4200);
  const clk = globoClock(v.clock.elapsed, finished || v.clock.phase === 'FIM');
  const time = clk.phase === 'INT' ? 'INT' : clk.phase === 'FIM' ? 'FIM' : clk.main;
  const gs = goal ? clubById(goal.side === 'home' ? f.home : f.away).short : null;
  const def = isEuroComp(f.comp) ? EURO_DEFS[f.comp] : undefined;
  const agg = useAgg(f, v);
  return (
    <div className={`sel-sc eu-sc${on ? ' on' : ''}`} data-eu={f.comp} aria-label={`${h.name} ${v.score[0]} x ${v.score[1]} ${a.name}`}>
      <div className="sel-tag">{def?.emoji} {def?.short}{f.stage ? ` • ${f.stage}` : f.round ? ` • Rodada ${f.round}` : ''}</div>
      <div className="sel-row">
        <span className={`sel-t h${goal?.side === 'home' ? ' hot' : ''}`}>{h.short}</span>
        <b key={'h' + v.score[0]} className={`sel-n${bump[0] ? ' bump' : ''}`}>{v.score[0]}</b>
        <span className="sel-time">{time}</span>
        <b key={'a' + v.score[1]} className={`sel-n${bump[1] ? ' bump' : ''}`}>{v.score[1]}</b>
        <span className={`sel-t a${goal?.side === 'away' ? ' hot' : ''}`}>{a.short}</span>
      </div>
      {clk.extra && <div className="sel-add">+{clk.extra.add}</div>}
      {agg && <div className="sel-add">AGG {agg[0]}–{agg[1]}</div>}
      {f.pens && finished && <div className="sel-add">pên. {f.pens[0]}–{f.pens[1]}</div>}
      {gs && <div key={goal!.key} className="sel-goal">GOOOL! {gs}</div>}
    </div>
  );
}
