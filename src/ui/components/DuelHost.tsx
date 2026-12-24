// Duelo ao vivo: convite, espera e a partida em tela cheia. O relógio vem do servidor (online/duels.ts).
import { useEffect, useRef, useState } from 'react';
import { Swords } from 'lucide-react';
import { clubById } from '../../data/clubs';
import { MAX_GUESS, PTS, duelPoints, duelResult, duelView, optionScore, scoreOption, stepPoints, type DuelAnswer, type DuelStep, type DuelView } from '../../engine/duel';
import { duelRecord } from '../../engine/duelLife';
import { buzz } from '../../audio/haptics';
import {
  INVITE_MS, answer, cancelChallenge, closeDuel, duelNow, duelTime, foeOf, rematch, replyInvite, useDuel, type ActiveDuel, type DuelRow,
} from '../../online/duels';
import { useGame } from '../../store/gameStore';
import { Crest, Modal } from './ui';
import './duel.css';

/** Redesenha de tempos em tempos enquanto o relógio anda. */
function useTick(ms: number, on = true) {
  const [, tick] = useState(0);
  useEffect(() => { if (!on) return; const i = setInterval(() => tick((n) => n + 1), ms); return () => clearInterval(i); }, [ms, on]);
}
const secs = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
const guess = (o: number) => optionScore(o).map((g) => (g === MAX_GUESS ? `${g}+` : g)).join(' x ');

export function DuelHost() {
  const { active, waiting, invite, open } = useDuel();
  if (active) return open ? <Duel a={active} /> : <button className="btn primary duel-pill" onClick={() => useDuel.setState({ open: true })}><Swords size={18} /> {active.done ? 'Ver resultado do duelo' : 'Voltar ao duelo'}</button>;
  if (waiting) return <Waiting row={waiting} />;
  if (invite) return <Invite row={invite} />;
  return null;
}

function Match({ row }: { row: DuelRow }) {
  return (
    <div className="duel-match">
      <span><Crest clubId={row.home} size={56} /><b>{clubById(row.home).name}</b></span>
      <em>x</em>
      <span><Crest clubId={row.away} size={56} /><b>{clubById(row.away).name}</b></span>
    </div>
  );
}
function Waiting({ row }: { row: DuelRow }) {
  useTick(500);
  return (
    <Modal title="Duelo ao vivo" onClose={() => void cancelChallenge()}>
      <div className="stack">
        <Match row={row} />
        <p style={{ margin: 0 }} role="status">Esperando <b>{row.guestName}</b> aceitar… {secs(row.createdAt + INVITE_MS - duelNow())} s</p>
        <p className="small muted" style={{ margin: 0 }}>O convite aparece quando {row.guestName} está com o jogo aberto. Pode levar uns 20 segundos.</p>
        <button className="btn block" onClick={() => void cancelChallenge()}>Cancelar</button>
      </div>
    </Modal>
  );
}
function Invite({ row }: { row: DuelRow }) {
  const busy = useDuel((s) => s.busy);
  const error = useDuel((s) => s.error);
  useTick(500);
  useEffect(() => { buzz('aviso'); }, [row.id]);
  const left = secs(row.createdAt + INVITE_MS - duelNow());
  useEffect(() => { if (left <= 0) useDuel.setState({ invite: null }); }, [left]);
  return (
    <Modal title={`${row.hostName} te chamou para um duelo`} onClose={() => void replyInvite(false)}>
      <div className="stack">
        <Match row={row} />
        <p className="small muted" style={{ margin: 0 }}>Os dois veem a mesma partida, ao mesmo tempo. Acertar o placar, os lances e o quiz dá pontos. Dura uns 4 minutos, e seu jogo fica parado enquanto isso.</p>
        {error && <p className="small warn" role="alert" style={{ margin: 0 }}>{error}</p>}
        <button className="btn primary block" disabled={busy} onClick={() => void replyInvite(true)}>Aceitar ({left} s)</button>
        <button className="btn block" disabled={busy} onClick={() => void replyInvite(false)}>Agora não</button>
      </div>
    </Modal>
  );
}

function Duel({ a }: { a: ActiveDuel }) {
  useTick(150, !a.done);
  const seenAt = useDuel((s) => s.seenAt);
  const { row, script } = a;
  const t = duelTime(a);
  const v = duelView(script, t);
  const foe = foeOf(row);
  const mine = duelPoints(script, a.mine, t);
  const theirs = duelPoints(script, a.theirs, t);
  const goals = v.score[0] + v.score[1];
  const before = useRef(goals);
  useEffect(() => { if (goals > before.current) buzz('gol'); before.current = goals; }, [goals]);
  return (
    <div className="duel" role="dialog" aria-modal="true" aria-label="Duelo ao vivo">
      <div className="duel-in">
        <div className="duel-pts">
          <span className={mine >= theirs ? 'up' : ''}><small>Você</small><b>{mine}</b></span>
          <Swords size={20} aria-hidden />
          <span className={theirs >= mine ? 'up' : ''}><small>{foe.name}</small><b>{theirs}</b></span>
        </div>
        <div className="duel-board">
          <Crest clubId={row.home} size={44} />
          <div><b className="duel-score" aria-label="Placar">{v.score[0]} x {v.score[1]}</b><span className="tiny">{v.phase === 'fim' ? 'Fim de jogo' : v.phase === 'espera' ? 'Pré-jogo' : v.step?.kind === 'quiz' ? 'Intervalo' : `${v.minute}'`}</span></div>
          <Crest clubId={row.away} size={44} />
        </div>
        {!a.done && Date.now() - seenAt > 7_000 && <p className="small warn" role="status">Sem contato com o servidor. Tentando de novo…</p>}
        {v.phase === 'espera' && <div className="duel-count"><p>Começa em</p><b>{Number.isFinite(t) ? secs(-t) : '…'}</b></div>}
        {v.step && <Question key={v.step.id} a={a} step={v.step} v={v} foe={foe.name} />}
        {v.phase === 'jogo' && <Feed v={v} />}
        {v.phase === 'fim' && (a.done ? <End a={a} mine={mine} theirs={theirs} foe={foe} /> : <p className="muted" role="status">Conferindo as últimas respostas…</p>)}
        {!a.done && <button className="btn ghost sm duel-leave" onClick={closeDuel}>Minimizar</button>}
      </div>
    </div>
  );
}

function Feed({ v }: { v: DuelView }) {
  if (!v.feed.length) return <p className="duel-feed">Bola rolando!</p>;
  return <ul className="duel-feed" aria-live="polite">{v.feed.slice(0, 7).map((f, i) => <li key={`${f.minute}-${f.text}`} className={i ? '' : 'now'}><b>{f.minute}'</b> {f.text}</li>)}</ul>;
}

const KIND = { placar: 'Palpite do jogo', lance: 'E agora?', quiz: 'Quiz do intervalo' };
function Question({ a, step, v, foe }: { a: ActiveDuel; step: DuelStep; v: DuelView; foe: string }) {
  const mine = a.mine[step.id];
  const theirs = a.theirs[step.id];
  const shown = v.phase === 'resposta';
  const pct = (v.left / (step.close - step.at)) * 100;
  return (
    <div className="duel-ask">
      <div className="duel-ask-t"><span>{KIND[step.kind]}</span>{!shown && <b>{secs(v.left)} s</b>}</div>
      <div className="duel-time" aria-hidden><i style={{ width: `${shown ? 0 : pct}%` }} /></div>
      <h3>{step.title}</h3>
      {step.kind === 'placar' ? <ScoreGuess a={a} step={step} mine={mine} /> : (
        <div className="duel-opts">
          {step.options.map((o, i) => {
            const cls = shown ? (i === step.correct ? 'ok' : i === mine?.pick ? 'no' : 'off') : i === mine?.pick ? 'on' : '';
            return (
              <button key={o} className={`btn ${cls}`} aria-pressed={mine?.pick === i} disabled={!!mine || shown} onClick={() => { answer(step.id, i); buzz('toque'); }}>
                <span>{o}</span>{shown && <small>{[mine?.pick === i && 'Você', theirs?.pick === i && foe].filter(Boolean).join(' e ')}</small>}
              </button>
            );
          })}
        </div>
      )}
      {shown ? (
        <div className="duel-reveal" role="status">
          {step.reveal && <p>{step.reveal}</p>}
          <p className="small"><b>Você {gain(a, step, mine)}</b> · {foe} {theirs || duelTime(a) > step.close + 3_000 ? gain(a, step, theirs) : '…'}</p>
        </div>
      ) : <p className="small muted" role="status">{mine ? 'Resposta enviada.' : step.kind === 'placar' ? `Placar exato vale ${PTS.exact} pontos. Acertar só o vencedor vale ${PTS.winner}.` : 'Quem responde antes ganha mais.'} {theirs ? `${foe} já respondeu.` : ''}</p>}
    </div>
  );
}
const gain = (a: ActiveDuel, s: DuelStep, r: DuelAnswer | undefined) => (r ? `+${stepPoints(a.script, s, r)}` : 'não respondeu');

function ScoreGuess({ a, step, mine }: { a: ActiveDuel; step: DuelStep; mine?: DuelAnswer }) {
  const [g, setG] = useState<[number, number]>([1, 1]);
  if (mine) return <p className="duel-guess">{guess(mine.pick)}</p>;
  const side = (i: 0 | 1, club: string) => {
    const name = clubById(club).name;
    const change = (n: number) => setG((c) => (i ? [c[0], Math.max(0, Math.min(MAX_GUESS, c[1] + n))] : [Math.max(0, Math.min(MAX_GUESS, c[0] + n)), c[1]]));
    return (
      <div className="duel-side">
        <span className="small">{name}</span>
        <div><button className="btn" aria-label={`Menos um gol do ${name}`} disabled={g[i] === 0} onClick={() => change(-1)}>−</button><b>{g[i] === MAX_GUESS ? `${MAX_GUESS}+` : g[i]}</b><button className="btn" aria-label={`Mais um gol do ${name}`} disabled={g[i] === MAX_GUESS} onClick={() => change(1)}>+</button></div>
      </div>
    );
  };
  return (
    <>
      <div className="duel-sides">{side(0, a.row.home)}{side(1, a.row.away)}</div>
      <button className="btn primary block" onClick={() => { answer(step.id, scoreOption(...g)); buzz('toque'); }}>Confirmar {guess(scoreOption(...g))}</button>
    </>
  );
}

function End({ a, mine, theirs, foe }: { a: ActiveDuel; mine: number; theirs: number; foe: { uid: string; name: string } }) {
  const busy = useDuel((s) => s.busy);
  const error = useDuel((s) => s.error);
  const game = useGame((s) => s.game);
  const res = duelResult(mine, theirs);
  const rec = game ? duelRecord(game, foe.uid) : null;
  const sum = (kind: DuelStep['kind'], ans: ActiveDuel['mine']) => a.script.steps.filter((s) => s.kind === kind).reduce((n, s) => n + stepPoints(a.script, s, ans[s.id]), 0);
  const [placar] = a.script.steps;
  return (
    <div className="duel-end">
      <h2 className={`r-${res}`} role="status">{res === 'V' ? 'Você venceu!' : res === 'D' ? `${foe.name} venceu` : 'Empate!'}</h2>
      <table>
        <thead><tr><th scope="col">Pontos</th><th scope="col">Você</th><th scope="col">{foe.name}</th></tr></thead>
        <tbody>
          <tr><th scope="row">Placar</th>{[a.mine, a.theirs].map((x, i) => <td key={i}>{sum('placar', x)} <small>{x[placar.id] ? `(${guess(x[placar.id].pick)})` : '(sem palpite)'}</small></td>)}</tr>
          <tr><th scope="row">Lances</th><td>{sum('lance', a.mine)}</td><td>{sum('lance', a.theirs)}</td></tr>
          <tr><th scope="row">Quiz</th><td>{sum('quiz', a.mine)}</td><td>{sum('quiz', a.theirs)}</td></tr>
        </tbody>
      </table>
      {rec && <p className="small muted">Contra {foe.name}: {rec.V}V {rec.E}E {rec.D}D</p>}
      {error && <p className="small warn" role="alert">{error}</p>}
      <button className="btn primary block" disabled={busy} onClick={rematch}>Revanche</button>
      <button className="btn block" onClick={closeDuel}>Fechar</button>
    </div>
  );
}
