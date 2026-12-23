// Jogo ao vivo mais rico: sons de estádio, torcida cantando, palpite do jogo, minigames de
// bola parada, replay do gol, estatísticas avançadas e resumo pós-jogo.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { MATCH_END, type LiveView } from '../../engine/live';
import { goalsOf, momentum, replayPath, statsPlus, crowdMood, type Crowd } from '../../engine/liveExtra';
import { answerArcade, arcadeDue, guessOf, guessOpen, makeGuess, peekLiveBoost, type ArcadePrompt, type GuessPick } from '../../engine/liveBoost';
import { PITCH_H, PITCH_W } from '../../engine/pitch';
import { ratingOf } from '../../engine/lineup';
import { cue, getStadiumPrefs, setAmbience, setStadiumPrefs, stopAmbience, subscribeStadium, type Cue } from '../../audio/stadium';
import { getTouchPrefs, setTouchPrefs, subscribeTouch } from '../../audio/haptics';
import type { Fixture, LiveItem } from '../../engine/types';
import type { FieldSide } from '../../engine/lineup';
import { Crest } from './ui';
import { PitchLines, statsOf, type MatchSetup } from './MatchViews';
import './liveboost.css';

// ---------- opções (som e minigames) ----------

const ARC_KEY = 'minha-vida-meu-futebol:bola-parada';
export function arcadeEnabled() { try { return localStorage.getItem(ARC_KEY) !== 'off'; } catch { return true; } }
const setArcadeEnabled = (on: boolean) => { try { localStorage.setItem(ARC_KEY, on ? 'on' : 'off'); } catch { /* ok */ } };

export function LiveOptions() {
  const p = useSyncExternalStore(subscribeStadium, getStadiumPrefs);
  const [open, setOpen] = useState(false);
  const [arc, setArc] = useState(arcadeEnabled());
  const vib = useSyncExternalStore(subscribeTouch, getTouchPrefs);
  return (
    <span className="lb-opt">
      <button className={`icon-btn ${p.on ? 'on' : ''}`} onClick={() => setOpen((o) => !o)} aria-label="Som do estádio e minigames" title="Som do estádio e minigames">
        {p.on ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
      {open && (
        <div className="lb-pop" onClick={(e) => e.stopPropagation()}>
          <label className="small"><input type="checkbox" checked={p.on} onChange={(e) => setStadiumPrefs({ on: e.target.checked })} /> Sons de estádio</label>
          <label className="tiny muted col" style={{ gap: 2 }}>Volume {Math.round(p.volume * 100)}%
            <input type="range" min={0} max={100} step={10} value={Math.round(p.volume * 100)} onChange={(e) => setStadiumPrefs({ volume: Number(e.target.value) / 100 })} aria-label="Volume do estádio" />
          </label>
          <label className="small"><input type="checkbox" checked={vib.vibrate} onChange={(e) => setTouchPrefs({ vibrate: e.target.checked })} /> Vibração</label>
          <label className="small"><input type="checkbox" checked={arc} onChange={(e) => { setArc(e.target.checked); setArcadeEnabled(e.target.checked); }} /> Minigames: bola parada, grito, quiz e lances de torcedor</label>
        </div>
      )}
    </span>
  );
}

// ---------- sons e humor da torcida ----------

export function useLiveCrowd(f: Fixture, v: LiveView, mySide: 0 | 1, active: boolean, tvMode: boolean): Crowd {
  const crowd = crowdMood(f, v, mySide);
  const speed = useGame((s) => s.speed);
  const lastKey = useRef<string | null>(null);
  const top: LiveItem | undefined = v.feed[0];
  const key = top ? `${f.id}-${top.at}-${top.kind}-${top.player ?? ''}` : null;
  useEffect(() => {
    if (!active || !top || !key || key === lastKey.current) return;
    const first = lastKey.current === null;
    lastKey.current = key;
    if (first && v.clock.elapsed - top.at > 2) return; // abriu a tela depois do lance
    const mine = top.side ? (top.side === 'home' ? 0 : 1) === mySide : false;
    const map: Partial<Record<LiveItem['kind'], Cue>> = { apito: 'apito', intervalo: 'apito', fim: 'fim', amarelo: 'cartao', vermelho: 'cartao', trave: 'trave', chance: 'chance', defesa: 'chance' };
    const c: Cue | undefined = top.kind === 'gol' || top.kind === 'penalti' ? (mine ? 'gol' : 'gol-contra') : map[top.kind];
    if (c) cue(c);
  }, [key, active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!active) { stopAmbience(); return; }
    setAmbience(crowd.level * (tvMode ? 0.55 : 1) * (speed === 0 ? 0.4 : 1));
  }, [active, crowd.level, tvMode, speed]);
  useEffect(() => () => stopAmbience(), []);
  return crowd;
}

export function CrowdStrip({ crowd }: { crowd: Crowd }) {
  return (
    <div className={`lb-crowd c-${crowd.id}`} aria-live="polite">
      <span className="lb-crowd-ico">{crowd.emoji}</span>
      <span key={crowd.line} className="small now-line">{crowd.line}</span>
      <span className="lb-vu" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} className={crowd.level * 5 > i ? 'on' : ''} />)}</span>
    </div>
  );
}

// ---------- palpite do jogo ----------

const FIRST: { id: GuessPick['first']; label: (h: string, a: string) => string }[] = [
  { id: 'home', label: (h) => `${h} abre` }, { id: 'away', label: (_h, a) => `${a} abre` }, { id: 'none', label: () => '0 x 0' },
];

function Step({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <span className="lb-step">
      <button className="btn sm" onClick={() => onChange(Math.max(0, value - 1))} aria-label="Menos">−</button>
      <b>{value}</b>
      <button className="btn sm" onClick={() => onChange(Math.min(9, value + 1))} aria-label="Mais">+</button>
    </span>
  );
}

export function GuessCard({ f }: { f: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const saved = guessOf(g, f.id);
  const open = guessOpen(g, f);
  const [edit, setEdit] = useState(!saved);
  const [p, setP] = useState<GuessPick>(saved?.pick ?? { home: 1, away: 0, first: 'home', goals: 'menos', red: false });
  const home = clubById(f.home);
  const away = clubById(f.away);
  const set = (x: Partial<GuessPick>) => setP((o) => {
    const n = { ...o, ...x };
    if (n.home + n.away === 0) n.first = 'none';
    else if (n.first === 'none') n.first = n.home >= n.away ? 'home' : 'away';
    return n;
  });
  const rank = peekLiveBoost(g).rank;
  if (!open && !saved) return null;
  return (
    <div className="lb-guess">
      <div className="small bold">🎯 Palpite do jogo <span className="tiny muted">vale até o apito</span></div>
      {saved && !edit ? (
        <div className="row wrap gap">
          <span className="small">{home.short} <b>{saved.pick.home} x {saved.pick.away}</b> {away.short} • {saved.pick.first === 'none' ? 'sem gols' : `${saved.pick.first === 'home' ? home.short : away.short} abre`} • {saved.pick.goals} de 2,5 • {saved.pick.red ? 'com expulsão' : 'sem expulsão'}</span>
          {open && <button className="btn sm" onClick={() => setEdit(true)}>Editar</button>}
        </div>
      ) : (
        <>
          <div className="lb-score">
            <span className="lb-team"><Crest clubId={f.home} size={26} />{home.short}</span>
            <Step value={p.home} onChange={(n) => set({ home: n })} />
            <em>x</em>
            <Step value={p.away} onChange={(n) => set({ away: n })} />
            <span className="lb-team"><Crest clubId={f.away} size={26} />{away.short}</span>
          </div>
          <div className="row wrap gap lb-chips">
            {FIRST.map((o) => <button key={o.id} className={`chip-btn${p.first === o.id ? ' on' : ''}`} disabled={(o.id === 'none') !== (p.home + p.away === 0) && !(o.id !== 'none' && p.home + p.away > 0)} onClick={() => set({ first: o.id })}>{o.label(home.short, away.short)}</button>)}
          </div>
          <div className="row wrap gap lb-chips">
            <button className={`chip-btn${p.goals === 'mais' ? ' on' : ''}`} onClick={() => set({ goals: 'mais' })}>Mais de 2,5 gols</button>
            <button className={`chip-btn${p.goals === 'menos' ? ' on' : ''}`} onClick={() => set({ goals: 'menos' })}>Menos de 2,5</button>
            <button className={`chip-btn${p.red ? ' on' : ''}`} onClick={() => set({ red: !p.red })}>🟥 Vai ter expulsão</button>
          </div>
          <button className="btn primary sm" onClick={() => { if (run((d) => makeGuess(d, f.id, p))) setEdit(false); }}>{saved ? 'Atualizar palpite' : 'Salvar palpite'}</button>
        </>
      )}
      <div className="tiny muted">Resultado 10 • placar exato 25 • 1º gol 8 • gols 6 • expulsão 15. Você tem {rank.pts} pts na temporada{rank.games ? ` (${rank.games} jogo(s), ${rank.exact} placar(es) exato(s))` : ''}.</div>
    </div>
  );
}

/** Resultado do palpite e ranking com os amigos (depois do apito final). */
export function GuessResult({ f }: { f: Fixture }) {
  const g = useGame((s) => s.game)!;
  const gs = guessOf(g, f.id);
  if (!gs?.done) return null;
  const rk = peekLiveBoost(g).rank;
  const table = [{ name: 'Você', pts: rk.pts, me: true }, ...Object.values(rk.friends).map((x) => ({ name: x.name, pts: x.pts, me: false }))].sort((a, b) => b.pts - a.pts);
  return (
    <div className="lb-guess">
      <div className="small bold">🎯 Seu palpite: {gs.pts} pontos</div>
      <ul className="lb-parts">{gs.parts?.map((x) => <li key={x.label} className={x.hit ? 'ok' : ''}><span>{x.hit ? '✓' : '✗'} {x.label}</span><b>{x.pts ? `+${x.pts}` : '0'}</b></li>)}</ul>
      {gs.friends && gs.friends.length > 0 && <div className="tiny muted">Amigos neste jogo: {gs.friends.map((x) => `${x.name} ${x.score} (${x.pts})`).join(' • ')}</div>}
      <div className="lb-rank">{table.slice(0, 6).map((r, i) => <div key={r.name} className={r.me ? 'me' : ''}><span>{i + 1}º {r.name}</span><b>{r.pts}</b></div>)}</div>
    </div>
  );
}

// ---------- minigames de bola parada ----------

export function ArcadeHost({ f, elapsed, enabled }: { f: Fixture; elapsed: number; enabled: boolean }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const speed = useGame((s) => s.speed);
  const skip = useGame((s) => s.skip);
  const setSpeed = useGame((s) => s.setSpeed);
  const [cur, setCur] = useState<{ p: ArcadePrompt; pick: number | null; msg: string } | null>(null);
  const prev = useRef<1 | 2 | 3>(1);
  const due = enabled && speed === 1 && !skip && !cur && arcadeEnabled() && f.live ? arcadeDue(g, f, elapsed) : null;
  useEffect(() => {
    if (!due) return;
    prev.current = 1;
    setCur({ p: due, pick: null, msg: '' });
    setSpeed(0);
  }, [due?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const { p } = cur;
  const club = clubById(p.side === 'home' ? f.home : f.away);
  const choose = (i: number) => {
    run((d) => { const r = answerArcade(d, f, p.key, i); setCur((o) => (o ? { ...o, pick: i, msg: r.msg } : o)); return { ok: r.ok, msg: '' }; });
  };
  const hit = cur.pick === p.correct;
  return (
    <div className="lb-over" role="dialog" aria-label="Bola parada">
      <div className="lb-card">
        <div className="lb-card-t">{p.kind === 'pen' ? '⚠️ PÊNALTI!' : '🚩 Escanteio!'} <span className="tiny muted">{club.short}</span></div>
        {cur.pick === null ? (
          <>
            <p className="small">{p.kind === 'pen' ? `${p.player ?? 'O batedor'} vai para a bola. Onde ele bate?` : `${p.player ?? 'O cobrador'} levanta a bola. Onde ela cai?`}</p>
            <div className="lb-goal" aria-hidden>{p.kind === 'pen' ? '🥅' : '🏟️'}</div>
            <div className="row wrap gap">{p.options.map((o, i) => <button key={o} className="btn primary sm" onClick={() => choose(i)}>{o}</button>)}</div>
            <button className="btn sm" onClick={() => { setCur(null); setSpeed(1); run((d) => answerArcade(d, f, p.key, -1) && { ok: true, msg: '' }); }}>Só assistir</button>
          </>
        ) : (
          <>
            <p className={`bold ${hit ? 'lb-win' : ''}`}>{hit ? `🎉 Acertou! +${p.win} pts` : 'Não foi dessa vez.'}</p>
            <p className="small muted">{p.reveal}</p>
            <button className="btn primary sm" onClick={() => { setCur(null); setSpeed(1); }}>▶ Continuar o jogo</button>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- replay do gol ----------

export function ReplayButton({ v, onOpen }: { v: LiveView; onOpen: () => void }) {
  if (goalsOf(v).length === 0) return null;
  return <button className="btn sm lb-replay-btn" onClick={onOpen}>🎬 Replay dos gols</button>;
}

export function ReplayModal({ f, v, m, onClose }: { f: Fixture; v: LiveView; m: MatchSetup; onClose: () => void }) {
  const goals = goalsOf(v);
  const [idx, setIdx] = useState(goals.length - 1);
  const [slow, setSlow] = useState(true);
  const [t, setT] = useState(0);
  const speed = useGame((s) => s.speed);
  const setSpeed = useGame((s) => s.setSpeed);
  const was = useRef(speed);
  useEffect(() => { was.current = speed; if (speed !== 0) setSpeed(0); return () => { if (was.current !== 0) setSpeed(was.current); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const goal = goals[idx];
  const path = goal?.side && goal.player ? replayPath(f.id, goal.at, goal.side, goal.player, (goal.side === 'home' ? m.home : m.away).starters.map((p) => p.name), goal.kind === 'penalti') : [];
  const SEG = slow ? 1.6 : 0.8;
  const total = Math.max(1, path.length) * SEG + 1.4;
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const loop = (n: number) => { setT(((n - t0) / 1000) % (total + 1.2)); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [idx, slow, total]);
  if (!goal || !path.length) return null;
  const seg = Math.min(path.length - 1, Math.floor(t / SEG));
  const k = Math.min(1, Math.max(0, t / SEG - seg));
  const ease = k * k * (3 - 2 * k);
  const from = t < SEG ? { x: path[0].x - (goal.side === 'home' ? 8 : -8), y: path[0].y } : path[Math.min(path.length - 1, seg - 1)];
  const to = t < SEG ? path[0] : path[Math.min(path.length - 1, seg)];
  const bx = from.x + (to.x - from.x) * ease;
  const by = from.y + (to.y - from.y) * ease;
  const shown = Math.min(path.length - 1, t < SEG ? 0 : seg);
  const done = t >= path.length * SEG;
  const club = clubById(goal.side === 'home' ? f.home : f.away);
  const kit = goal.side === 'home' ? m.kit.home : m.kit.away;
  const trail = path.slice(0, shown + 1).map((s) => `${s.x},${s.y}`).join(' ');
  return (
    <div className="lb-over" role="dialog" aria-label="Replay do gol" onClick={onClose}>
      <div className="lb-card lb-replay" onClick={(e) => e.stopPropagation()}>
        <div className="lb-card-t">🎬 REPLAY • {goal.minute}' {club.short}</div>
        <svg viewBox={`-2 -2 ${PITCH_W + 4} ${PITCH_H + 4}`} className="lb-replay-pitch" role="img" aria-label="Caminho da bola até o gol">
          <rect x="-2" y="-2" width={PITCH_W + 4} height={PITCH_H + 4} fill="#14442c" />
          <PitchLines />
          <polyline points={trail} fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="0.5" strokeDasharray="1.4 1" />
          {path.slice(0, shown + 1).map((s, i) => <g key={i} transform={`translate(${s.x} ${s.y})`}><circle r="2.2" fill={kit.main} stroke={kit.trim} strokeWidth="0.5" /></g>)}
          <circle cx={bx} cy={by} r="1.1" fill="#fff" stroke="#111" strokeWidth="0.25" />
          {done && <text x={PITCH_W / 2} y="8" textAnchor="middle" fontSize="7" fontWeight="800" fill="#ffc94d" stroke="#000" strokeWidth="0.5" paintOrder="stroke">GOOOL!</text>}
        </svg>
        <div className="small"><b>{path[shown].who}</b> {path[shown].verb}{done ? ` — ${goal.text.split('!')[0]}!` : '…'}</div>
        <div className="row wrap gap">
          {goals.map((gl, i) => <button key={gl.at} className={`chip-btn${i === idx ? ' on' : ''}`} onClick={() => setIdx(i)}>{gl.minute}' {gl.player?.split(' ').pop()}</button>)}
          <button className="btn sm" onClick={() => setSlow((x) => !x)}>{slow ? '🐢 Câmera lenta' : '⏩ Normal'}</button>
          <button className="btn primary sm" onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

// ---------- estatísticas avançadas ----------

export function StatsPlus({ f, v }: { f: Fixture; v: LiveView }) {
  const s = statsPlus(f, v);
  const rows: [string, string | number, string | number][] = [
    ['Gols esperados (xG)', s.xg[0].toFixed(2), s.xg[1].toFixed(2)],
    ['Grandes chances', s.bigChances[0], s.bigChances[1]],
    ['Passes', s.passes[0], s.passes[1]],
    ['Precisão de passe', `${s.passAcc[0]}%`, `${s.passAcc[1]}%`],
    ['Faltas cometidas', s.fouls[0], s.fouls[1]],
  ];
  const mom = momentum(v, Math.max(10, v.clock.elapsed));
  const max = Math.max(4, ...mom.map((b) => Math.abs(b.val)));
  return (
    <div className="lb-stats">
      <div className="stat-grid">{rows.map(([l, a, b]) => <div key={l} className="stat-row small"><b>{a}</b><span className="tiny muted">{l}</span><b>{b}</b></div>)}</div>
      <div className="small bold" style={{ marginTop: 8 }}>🔥 Quem pressiona (a cada 5 min)</div>
      <svg className="lb-mom" viewBox={`0 0 ${mom.length * 8} 40`} preserveAspectRatio="none" role="img" aria-label="Pressão por período">
        <line x1="0" x2={mom.length * 8} y1="20" y2="20" stroke="rgba(255,255,255,.25)" strokeWidth="0.4" />
        {mom.map((b, i) => {
          const h = (Math.abs(b.val) / max) * 18;
          return <rect key={i} x={i * 8 + 1} y={b.val >= 0 ? 20 - h : 20} width="6" height={Math.max(0.6, h)} rx="1" fill={b.val >= 0 ? clubById(f.home).colors[0] : clubById(f.away).colors[0]} opacity="0.9" />;
        })}
      </svg>
      <div className="tiny muted row" style={{ justifyContent: 'space-between' }}><span>▲ {clubById(f.home).short}</span><span>{clubById(f.away).short} ▼</span></div>
    </div>
  );
}

// ---------- resumo pós-jogo ----------

function mvpOf(v: LiveView, fields: { home: FieldSide; away: FieldSide }, finalDiff: [number, number]) {
  let best: { name: string; note: number; side: 'home' | 'away'; goals: number } | null = null;
  for (const side of ['home', 'away'] as const) {
    const diff = side === 'home' ? finalDiff[0] - finalDiff[1] : finalDiff[1] - finalDiff[0];
    for (const p of fields[side].field) {
      const st = statsOf(v.feed, p.player.name, side, p.player.pos === 'GOL');
      const note = ratingOf(p.player, { ...st, yellow: st.yellow, teamDiff: diff, played: Math.max(0, MATCH_END - p.since) });
      if (!best || note > best.note) best = { name: p.player.name, note, side, goals: st.goals };
    }
  }
  return best;
}

export function PostMatch({ f, v, fields, mySide }: { f: Fixture; v: LiveView; fields: { home: FieldSide; away: FieldSide }; mySide: 0 | 1 }) {
  const home = clubById(f.home);
  const away = clubById(f.away);
  const goals = goalsOf(v);
  const sp = statsPlus(f, v);
  const mvp = mvpOf(v, fields, v.score);
  const me = mySide === 0 ? home : away;
  const mine = v.score[mySide], theirs = v.score[1 - mySide];
  const mom = momentum(v);
  const homePress = mom.reduce((n, b) => n + Math.max(0, b.val), 0);
  const awayPress = mom.reduce((n, b) => n + Math.max(0, -b.val), 0);
  const dominant = homePress > awayPress * 1.4 ? home.short : awayPress > homePress * 1.4 ? away.short : null;
  const tl = mine === theirs ? `Empate com ${me.short} sem vencer o duelo.` : mine > theirs ? `${me.short} venceu${mine - theirs >= 3 ? ' com sobras' : ''}.` : `${me.short} perdeu${theirs - mine >= 3 ? ' feio' : ''}.`;
  const side = (g: LiveItem) => (g.side === 'home' ? home : away).short;
  return (
    <div className="lb-summary">
      <div className="small bold">📋 Resumo do jogo</div>
      <div className="small">{tl}{dominant ? ` ${dominant} controlou mais a partida.` : ' Jogo equilibrado.'}{f.pens ? ` Decidido nos pênaltis: ${f.pens[0]} x ${f.pens[1]}.` : ''}</div>
      {goals.length > 0 && <ul className="lb-goals">{goals.map((g) => <li key={g.at}><span>{g.minute}'</span> ⚽ <b>{g.player ?? 'Gol'}</b> <em>({side(g)}{g.kind === 'penalti' ? ', pênalti' : ''})</em></li>)}</ul>}
      <div className="lb-chips2">
        <span>Posse <b>{v.stats.possHome}% x {100 - v.stats.possHome}%</b></span>
        <span>Chutes <b>{v.stats.shots[0]} x {v.stats.shots[1]}</b></span>
        <span>xG <b>{sp.xg[0].toFixed(1)} x {sp.xg[1].toFixed(1)}</b></span>
        <span>Escanteios <b>{v.stats.corners[0]} x {v.stats.corners[1]}</b></span>
        <span>Cartões <b>{v.cards.home + v.cards.reds[0]} x {v.cards.away + v.cards.reds[1]}</b></span>
      </div>
      {mvp && <div className="small">⭐ Melhor em campo: <b>{mvp.name}</b> ({(mvp.side === 'home' ? home : away).short}) nota {mvp.note.toFixed(1)}{mvp.goals ? `, ${mvp.goals} gol(s)` : ''}</div>}
    </div>
  );
}
