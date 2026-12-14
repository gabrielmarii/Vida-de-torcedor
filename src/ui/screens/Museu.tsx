import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { CLUBS } from '../../data/clubs';
import { MUSEUM, MUSEUM_COMPS, type MuseumMatch, type MuseumSide } from '../../data/museum';
import { clubLogo } from '../logos';
import { backdropIdFor } from '../../data/compBackdrop';
import { ALL, buildTimeline, clockLabel, decadeOf, eventText, minuteText, museumClubs, museumDecades, museumList, museumSeen, museumSeenCount, museumWatched, scoreAt } from '../../engine/museum';
import { Card, Crest, Modal, Seg } from '../components/ui';
import { PitchLines } from '../components/MatchViews';
import { PITCH_H, PITCH_W } from '../../engine/pitch';
import '../museu.css';

function Badge({ side, size = 40 }: { side: MuseumSide; size?: number }) {
  if (side.id && (clubLogo(side.id) || CLUBS.some((c) => c.id === side.id))) return <Crest clubId={side.id} size={size} />;
  return <span className="mu-badge" style={{ width: size, height: size, background: `linear-gradient(135deg, ${side.colors[0]} 50%, ${side.colors[1]} 50%)` }} title={side.name}><b>{side.short}</b></span>;
}

const pens = (m: MuseumMatch) => (m.pens ? ` (${m.pens[0]}-${m.pens[1]} pên.)` : '');

/** Meu time › Títulos › Museu: acervo de partidas históricas que dá para reviver. */
export function Museu() {
  const g = useGame((s) => s.game)!;
  const mine = g.character.clubId;
  const [club, setClub] = useState(ALL);
  const [comp, setComp] = useState(ALL);
  const [decade, setDecade] = useState(ALL);
  const [open, setOpen] = useState<MuseumMatch | null>(null);
  const list = useMemo(() => museumList({ club, comp, decade }, mine), [club, comp, decade, mine]);
  const seen = museumSeenCount(g);
  const clubs = museumClubs().sort((a, b) => Number(b === mine) - Number(a === mine) || a.localeCompare(b));
  const name = (id: string) => CLUBS.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="stack">
      <div className="mu-hero">
        <div className="mu-hero-t">🏛️ Museu do Futebol</div>
        <div className="mu-hero-s">Reviva as noites que fizeram história. Toque numa partida e assista de novo, lance a lance.</div>
        <div className="mu-hero-n"><b>{seen}</b> de {MUSEUM.length} revistas</div>
      </div>
      <div className="mu-filters">
        <select className="input" value={club} onChange={(e) => setClub(e.target.value)} aria-label="Clube">
          <option value={ALL}>Todos os clubes</option>
          {clubs.map((c) => <option key={c} value={c}>{c === mine ? `★ ${name(c)}` : name(c)}</option>)}
        </select>
        <select className="input" value={decade} onChange={(e) => setDecade(e.target.value)} aria-label="Década">
          <option value={ALL}>Todas as décadas</option>
          {museumDecades().map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>
      <Seg value={comp} onChange={setComp} options={[{ id: ALL, label: 'Todas' }, ...MUSEUM_COMPS.map((c) => ({ id: c.id as string, label: c.label }))]} />
      {list.length === 0 && <Card><div className="muted small">Nada por aqui com esses filtros.</div></Card>}
      <div className="mu-grid">
        {list.map((m) => (
          <button key={m.id} className={`mu-card ${m.clubs.includes(mine) ? 'mine' : ''}`} data-cb={backdropIdFor({ comp: m.comp as never })} onClick={() => setOpen(m)}>
            <div className="mu-card-top">
              <span>{m.badge} {m.compLabel}</span>
              <span>{museumSeen(g, m.id) ? '✓ Revista' : m.clubs.includes(mine) ? '★ Seu time' : ''}</span>
            </div>
            <div className="mu-card-score">
              <Badge side={m.home} size={38} />
              <b>{m.score[0]} <i>x</i> {m.score[1]}</b>
              <Badge side={m.away} size={38} />
            </div>
            <div className="mu-card-names">{m.home.name} x {m.away.name}{pens(m)}</div>
            <div className="mu-card-title">{m.title}</div>
            <div className="mu-card-meta">{m.date} • {m.venue}, {m.city} • {decadeOf(m.year)}</div>
          </button>
        ))}
      </div>
      <div className="muted small">Placares, datas e gols reais, conferidos em fontes públicas. O replay anima os gols e a narração; os demais lances do campo são só ilustração.</div>
      {open && <Replay m={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

const SPEEDS = [{ v: 1, l: '1x' }, { v: 2, l: '2x' }, { v: 4, l: '4x' }];
/** segundos reais por minuto de jogo, em 1x */
const SEC_PER_MIN = 0.4;
const HOLD_GOAL = 3.6;
const HOLD_CARD = 2;
const HOLD_BREAK = 1.6;

function Replay({ m, onClose }: { m: MuseumMatch; onClose: () => void }) {
  const t = useMemo(() => buildTimeline(m), [m]);
  const game = useGame((s) => s.game)!;
  const act = useGame((s) => s.act);
  const [u, setU] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(2);
  const [banner, setBanner] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ side: 'home' | 'away'; text: string; goal: boolean } | null>(null);
  const [done, setDone] = useState(false);
  const st = useRef({ u: 0, hold: 0, lastEv: -1, lastBreak: -1 });
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const playRef = useRef(playing);
  playRef.current = playing;
  const [a, setA] = useState(0);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setA((x) => x + dt);
      const s = st.current;
      if (playRef.current && s.u < t.total) {
        if (s.hold > 0) {
          s.hold -= dt;
          if (s.hold <= 0) { setFlash(null); setBanner(null); }
        } else {
          const prev = s.u;
          s.u = Math.min(t.total, s.u + (dt * speedRef.current) / SEC_PER_MIN);
          // eventos cruzados neste passo
          const ei = t.events.findIndex((e, i) => i > s.lastEv && e.u > prev && e.u <= s.u);
          const brk = t.periods.findIndex((p, i) => i > s.lastBreak && p.breakAfter && p.start + p.len > prev && p.start + p.len <= s.u && p.start + p.len < t.total);
          if (ei >= 0 && (brk < 0 || t.events[ei].u <= t.periods[brk].start + t.periods[brk].len)) {
            const e = t.events[ei];
            s.lastEv = ei;
            s.u = e.u;
            s.hold = e.kind === 'gol' ? HOLD_GOAL : HOLD_CARD;
            setFlash({ side: e.side, text: eventText(m, e), goal: e.kind === 'gol' });
          } else if (brk >= 0) {
            const p = t.periods[brk];
            s.lastBreak = brk;
            s.u = p.start + p.len;
            s.hold = HOLD_BREAK;
            setBanner(p.breakAfter!);
          }
        }
        setU(s.u);
        if (s.u >= t.total && s.hold <= 0) { setPlaying(false); setDone(true); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [t, m]);

  useEffect(() => {
    if (done) act((s) => { museumWatched(s, m); });
  }, [done, act, m]);

  const seek = (v: number) => {
    const s = st.current;
    s.u = v; s.hold = 0;
    s.lastEv = t.events.reduce((acc, e, i) => (e.u <= v ? i : acc), -1);
    s.lastBreak = t.periods.reduce((acc, p, i) => (p.breakAfter && p.start + p.len <= v ? i : acc), -1);
    setFlash(null); setBanner(null); setU(v); setDone(false);
    if (v >= t.total) { setPlaying(false); setDone(true); }
  };
  const restart = () => { seek(0); setPlaying(true); };
  const skipGoal = () => {
    const nx = t.events.find((e) => e.kind === 'gol' && e.u > st.current.u + 0.01);
    if (nx) { seek(Math.max(0, nx.u - 2)); setPlaying(true); } else seek(t.total);
  };

  const [sh, sa] = u >= t.total && !flash ? m.score : scoreAt(t, u);
  const shown = t.events.filter((_, i) => i <= st.current.lastEv && t.events[i].u <= u + 0.001).reverse();
  const finished = u >= t.total && !flash;
  const ball = ballPos(t, u, a, flash);
  const seen = museumSeen(game, m.id);

  return (
    <Modal title={<span>{m.badge} {m.title}</span>} onClose={onClose} wide backdrop={backdropIdFor({ comp: m.comp as never })}>
      <div className="stack mu-replay">
        <div className="mu-meta a-meta">{m.compLabel} • {m.date} • {m.venue}, {m.city}</div>
        <div className="mu-board a-board">
          <div className="mu-team"><Badge side={m.home} size={44} /><span>{m.home.short}</span></div>
          <div className="mu-sc"><b>{sh}</b><i>x</i><b>{sa}</b></div>
          <div className="mu-team"><span>{m.away.short}</span><Badge side={m.away} size={44} /></div>
          <div className="mu-clock">{finished ? 'FIM' : banner ?? clockLabel(t, u)}</div>
        </div>
        <div className="mu-pitch-wrap a-pitch">
          <svg className="mu-pitch" viewBox={`-2 -2 ${PITCH_W + 4} ${PITCH_H + 4}`} role="img" aria-label="Campo do replay">
            <rect x="-2" y="-2" width={PITCH_W + 4} height={PITCH_H + 4} fill="#14442c" />
            {Array.from({ length: 10 }).map((_, i) => <rect key={i} x={(i * PITCH_W) / 10} y="0" width={PITCH_W / 10} height={PITCH_H} fill={i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'} />)}
            <PitchLines />
            {dots(m, ball, a).map((d) => <circle key={d.k} cx={d.x} cy={d.y} r="1.9" style={{ fill: d.c, stroke: d.t, strokeWidth: 0.5 }} />)}
            <ellipse cx={ball.x + 0.4} cy={ball.y + 0.9} rx="0.9" ry="0.45" fill="rgba(0,0,0,.35)" />
            <circle cx={ball.x} cy={ball.y} r="1" fill="#fff" stroke="#111" strokeWidth="0.25" />
          </svg>
          <div className="mu-sepia" />
          {flash && <div className={`mu-flash ${flash.goal ? 'goal' : 'card'}`}>{flash.text}</div>}
          {!flash && banner && <div className="mu-flash brk">{banner}</div>}
          {finished && <div className="mu-flash end">Fim de jogo{pens(m)}</div>}
        </div>
        <input className="mu-scrub a-scrub" type="range" min={0} max={t.total} step={0.1} value={u} onChange={(e) => seek(Number(e.target.value))} aria-label="Linha do tempo" />
        <div className="mu-ctl a-ctl">
          <button className="btn" onClick={() => (finished ? restart() : setPlaying((p) => !p))}>{finished ? '↺ Rever' : playing ? '⏸ Pausar' : '▶ Continuar'}</button>
          <button className="btn ghost" onClick={skipGoal}>⏭ Próximo gol</button>
          <div className="mu-speed">{SPEEDS.map((x) => <button key={x.v} className={speed === x.v ? 'on' : ''} onClick={() => setSpeed(x.v)}>{x.l}</button>)}</div>
        </div>
        <div className="mu-feed a-feed">
          {shown.length === 0 && <div className="muted small">{u > 0 ? 'Jogo rolando, sem lances de destaque ainda.' : 'Toque em ▶ e reviva o jogo.'}</div>}
          {shown.map((e, i) => <div key={i} className={`mu-ev ${e.kind}`}><b>{minuteText(e)}</b> {eventText(m, e)}</div>)}
          {m.events.length === 0 && <div className="muted small">Sem gols: o jogo foi para os pênaltis.</div>}
        </div>
        {finished && (
          <div className="mu-end a-end">
            <div className="mu-end-score">{m.home.name} {m.score[0]} x {m.score[1]} {m.away.name}{pens(m)}</div>
            <div>{m.story}</div>
            {seen && <div className="mu-end-mem">📸 Guardado em Perfil › Memórias.</div>}
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------- animação simples do campo ----------

function ballPos(t: ReturnType<typeof buildTimeline>, u: number, a: number, flash: { side: 'home' | 'away'; goal: boolean } | null) {
  // bola passeia pelo meio; antes de um gol, vai para a área; no gol, entra na rede
  const wander = { x: PITCH_W / 2 + Math.sin(a * 0.9) * 22 + Math.sin(a * 2.3) * 6, y: PITCH_H / 2 + Math.cos(a * 1.3) * 16 };
  if (flash) {
    const gx = flash.side === 'home' ? PITCH_W - 1 : 1;
    if (flash.goal) return { x: gx, y: PITCH_H / 2 + Math.sin(a * 6) * 0.8 };
    return { x: PITCH_W / 2 + (flash.side === 'home' ? 8 : -8), y: PITCH_H / 2 };
  }
  const nx = t.events.find((e) => e.kind === 'gol' && e.u > u && e.u - u < 2.5);
  if (nx) {
    const k = 1 - (nx.u - u) / 2.5;
    const gx = nx.side === 'home' ? PITCH_W - 12 : 12;
    return { x: wander.x + (gx - wander.x) * k, y: wander.y + (PITCH_H / 2 - wander.y) * k };
  }
  return wander;
}

const HOME_FORM: [number, number][] = [[6, 34], [22, 12], [22, 26], [22, 42], [22, 56], [38, 12], [38, 26], [38, 42], [38, 56], [54, 26], [54, 42]];

function dots(m: MuseumMatch, ball: { x: number; y: number }, a: number) {
  const out: { k: string; x: number; y: number; c: string; t: string }[] = [];
  (['home', 'away'] as const).forEach((side) => {
    const team = side === 'home' ? m.home : m.away;
    // camisas parecidas (ex.: preto e branco x preto e branco): o visitante joga com a cor invertida
    const flip = side === 'away' && m.away.colors[0] === m.home.colors[0];
    const kit: [string, string] = flip ? [team.colors[1], team.colors[0]] : team.colors;
    HOME_FORM.forEach(([bx, by], i) => {
      const x0 = side === 'home' ? bx : PITCH_W - bx;
      const pull = i === 0 ? 0.05 : 0.35;
      const x = x0 + (ball.x - x0) * pull + Math.sin(a * 0.8 + i * 1.7) * 2.2;
      const y = by + (ball.y - by) * pull * 0.6 + Math.cos(a * 0.7 + i * 2.1) * 2.2;
      out.push({ k: `${side}${i}`, x, y, c: i === 0 ? '#e0c04a' : kit[0], t: kit[1] });
    });
  });
  return out;
}
