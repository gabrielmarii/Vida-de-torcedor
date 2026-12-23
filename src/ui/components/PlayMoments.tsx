// Lances de torcedor na tela: infiltrado, escondido do chefe, antena e bola na arquibancada.
// Tudo com um dedo (ou espaço/setas). O relógio do jogo espera enquanto o lance está aberto.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { buzz } from '../../audio/haptics';
import { cue } from '../../audio/stadium';
import { CLUBS, clubById, isRival } from '../../data/clubs';
import { arcadeDue } from '../../engine/liveBoost';
import { shoutDue } from '../../engine/liveGames';
import { coreoDue } from '../../engine/coreo';
import {
  ANTENNA_GOOD, ANTENNA_NEED, ANTENNA_SECS, BALL_REACH, BALL_SECS, MOMENT_INFO, MOMENT_KINDS, antennaSignal, antennaSpot, ballCaught, ballX, coverOf, decideBall,
  finishAntenna, finishBall, finishStealth, lookingAt, momentDue, momentStat, pendingChoices, resolvePending, skipMoment, stealthCfg, stealthStart, stealthStep, warningAt,
  type Choice, type Moment, type MomentKind, type StealthMode, type StealthSt,
} from '../../engine/playMoments';
import type { Fixture } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { arcadeEnabled } from './LiveExtras';
import { Card, Modal } from './ui';
import './liveboost.css';
import './playmoments.css';

interface End { win: boolean; stealth?: Pick<StealthSt, 'end' | 'heat'> }
interface GameProps { seed: string; level: 1 | 2 | 3; colors: [string, string]; mode?: 'segurar' | 'fingir'; onEnd: (r: End) => void }

/** Chama `step(dt)` a cada quadro e redesenha o componente até `step` devolver false. */
function useLoop(step: (dt: number) => boolean) {
  const [, redraw] = useState(0);
  const fn = useRef(step);
  fn.current = step;
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); // app minimizado não faz a cena pular
      last = now;
      const go = fn.current(dt);
      redraw((n) => n + 1);
      if (go) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

// ---------- Infiltrado e chefe: segurar e soltar ----------

function StealthGame({ seed, level, colors, mode, chefe, onEnd }: GameProps & { chefe?: boolean }) {
  const kind: StealthMode = chefe ? 'chefe' : mode ?? 'segurar';
  const cfg = useMemo(() => stealthCfg(kind, level, seed), [kind, level, seed]);
  const st = useRef(stealthStart());
  const hold = useRef(false);
  const seen = useRef(false);
  useLoop((dt) => {
    const a = st.current;
    st.current = stealthStep(cfg, a, dt, hold.current);
    const look = lookingAt(cfg, st.current.t);
    if (look && !seen.current) buzz('toque');
    seen.current = look;
    if (st.current.end) { onEnd({ win: st.current.end === 'ok', stealth: { end: st.current.end, heat: st.current.heat } }); return false; }
    return true;
  });
  // soltar vale em qualquer lugar da tela (dedo escorregou para fora do botão)
  useEffect(() => {
    const up = () => { hold.current = false; };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', up);
    return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('blur', up); };
  }, []);
  const a = st.current;
  const look = lookingAt(cfg, a.t);
  const warn = !look && warningAt(cfg, a.t);
  const h = hold.current;
  const press = (on: boolean) => { hold.current = on; };
  const key = (on: boolean) => (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(on); } };
  const say = chefe
    ? (look ? 'SOLTA!' : warn ? 'Passos no corredor…' : 'Caminho livre')
    : (look ? (h ? 'Disfarçando…' : kind === 'fingir' ? 'FINGE!' : 'SEGURA!') : warn ? 'Vão virar…' : 'Ninguém olhando: respira');
  const label = chefe ? (h ? 'Vendo o jogo' : 'Segure para ver o jogo') : kind === 'fingir' ? (h ? 'Uhul…' : 'Segure para fingir') : (h ? 'Cara de paisagem' : 'Segure a comemoração');
  return (
    <div className="pm-game" style={{ ['--pa' as string]: colors[0], ['--pb' as string]: colors[1] } as CSSProperties}>
      {chefe ? <BossScene look={look} warn={warn} phone={h} t={a.t} /> : <RowScene look={look} warn={warn} hold={h} glee={kind === 'segurar'} n={cfg.looks.findIndex((l) => a.t < l.to)} />}
      <div className={`pm-say ${look ? 'hot' : warn ? 'warn' : ''}`} role="status">{say}</div>
      <div className="pm-meters">
        {chefe
          ? <Gauge label="Lance visto" v={a.prog} tone="good" />
          : <Gauge label={kind === 'fingir' ? 'Nó na garganta' : 'Vontade de gritar'} v={a.strain} tone={a.strain > 75 ? 'bad' : 'gold'} />}
        <Gauge label="Suspeita" v={a.heat} tone="bad" />
        <Gauge label="Tempo" v={100 - (a.t / cfg.secs) * 100} tone="dim" />
      </div>
      <button className={`btn primary pm-hold ${h ? 'on' : ''}`} autoFocus onPointerDown={(e) => { e.preventDefault(); press(true); }} onContextMenu={(e) => e.preventDefault()} onKeyDown={key(true)} onKeyUp={key(false)} onBlur={() => press(false)}>{label}</button>
    </div>
  );
}

function Gauge({ label, v, tone }: { label: string; v: number; tone: 'good' | 'bad' | 'gold' | 'dim' }) {
  return <div className={`pm-gauge ${tone}`}><span>{label}</span><i><b style={{ transform: `scaleX(${Math.max(0, Math.min(100, v)) / 100})` }} /></i></div>;
}

const SKIN = ['#e8b48a', '#8d5a3b', '#c98a5e', '#f0c7a2', '#6e4530'];
const HAIR = ['#2a1a12', '#15100e', '#5a3a1e', '#1d1512', '#0f0c0b'];

/** Fileira da frente: de costas vendo o jogo, ou virada para você. */
function RowScene({ look, warn, hold, glee, n }: { look: boolean; warn: boolean; hold: boolean; glee: boolean; n: number }) {
  // cada olhar vem de pessoas diferentes; os outros continuam no jogo
  const turned = (i: number) => (i + Math.max(0, n)) % 3 !== 0;
  return (
    <svg className="pm-scene" viewBox="0 0 320 150" role="img" aria-label={look ? 'Estão olhando para você' : 'Todos de costas, vendo o jogo'}>
      <rect width="320" height="150" fill="#0c1a14" />
      <path d="M40 0H280L320 58H0Z" fill="#1f7a45" /><path d="M160 0V58M88 0 66 58M232 0 254 58" stroke="#ffffff55" strokeWidth="1.5" fill="none" /><ellipse cx="160" cy="22" rx="34" ry="9" stroke="#ffffff66" strokeWidth="1.5" fill="none" />
      <rect y="58" width="320" height="6" fill="#ffffff22" />
      {[0, 1, 2, 3, 4].map((i) => {
        const x = 32 + i * 64;
        const face = look && turned(i);
        const half = warn && turned(i);
        return (
          <g key={i} transform={`translate(${x} ${i % 2 ? 92 : 88})`}>
            <path d="M-29 64C-29 30-18 21 0 21S29 30 29 64Z" fill="var(--pa)" />
            <path d="M-8 22h16v42H-8Z" fill="var(--pb)" opacity=".75" />
            <circle r="19" fill={SKIN[i]} />
            {face ? (
              <>
                <path d="M-19-2A19 19 0 0 1 19-2C10-11-10-11-19-2Z" fill={HAIR[i]} />
                <path d="M-11-4-3-1M11-4 3-1" stroke="#1a1010" strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="-6" cy="3" r="2.6" fill="#1a1010" /><circle cx="6" cy="3" r="2.6" fill="#1a1010" />
                <path d="M-5 11h10" stroke="#1a1010" strokeWidth="2.2" strokeLinecap="round" />
              </>
            ) : <path d="M-19 0A19 19 0 0 1 19 0C19 9 13 14 0 14S-19 9-19 0Z" fill={HAIR[i]} transform={half ? 'translate(-5 -1) scale(.9 1)' : undefined} />}
          </g>
        );
      })}
      <g transform="translate(160 150)">
        <circle r="30" fill="#0008" /><circle r="26" fill="#e8b48a" /><path d="M-26-4A26 26 0 0 1 26-4C14-18-14-18-26-4Z" fill="#2a1a12" />
        {hold && !glee ? <><path d="M-12-6q4-4 8 0M4-6q4-4 8 0" stroke="#1a1010" strokeWidth="2.4" fill="none" strokeLinecap="round" /></> : <><circle cx="-8" cy="-5" r={hold ? 2.4 : 3.4} fill="#1a1010" /><circle cx="8" cy="-5" r={hold ? 2.4 : 3.4} fill="#1a1010" /></>}
      </g>
    </svg>
  );
}

/** Corredor do trabalho: a sombra do chefe avisa antes de ele aparecer. */
function BossScene({ look, warn, phone, t }: { look: boolean; warn: boolean; phone: boolean; t: number }) {
  const ball = 50 + Math.sin(t * 2.3) * 34;
  return (
    <svg className="pm-scene" viewBox="0 0 320 150" role="img" aria-label={look ? 'O chefe está olhando' : 'Corredor vazio'}>
      <rect width="320" height="150" fill="#26303a" /><rect y="104" width="320" height="46" fill="#1a2128" />
      {[8, 62, 116].map((x) => <g key={x}><rect x={x} y="16" width="46" height="88" fill="#3a4854" />{[26, 52, 78].map((y) => <g key={y}><rect x={x + 4} y={y} width="38" height="2" fill="#20292f" />{[0, 1, 2].map((k) => <rect key={k} x={x + 6 + k * 12} y={y - 10} width="9" height="10" rx="1" fill={['#8a5a4a', '#5b7a8a', '#a08a4a'][(k + x + y) % 3]} />)}</g>)}</g>)}
      <rect x="196" y="10" width="92" height="94" fill="#0f1418" /><rect x="196" y="10" width="92" height="94" fill="none" stroke="#4d5c69" strokeWidth="4" />
      {warn && <path d="M250 104 214 150H262L280 104Z" fill="#0009" />}
      <g className="pm-boss" style={{ transform: `translateX(${look ? 0 : warn ? 62 : 110}px)`, opacity: look ? 1 : warn ? 0.55 : 0 }}>
        <path d="M210 104C210 72 222 62 242 62S274 72 274 104Z" fill="#dfe6ec" /><path d="M238 63h8l3 26-7 8-7-8Z" fill="#8b1d2c" />
        <circle cx="242" cy="42" r="19" fill="#c98a5e" /><path d="M223 40A19 19 0 0 1 261 40C252 30 232 30 223 40Z" fill="#3a3a3a" />
        <path d="M231 38l8 3M253 38l-8 3" stroke="#1a1010" strokeWidth="2.6" strokeLinecap="round" /><circle cx="236" cy="45" r="2.6" fill="#1a1010" /><circle cx="248" cy="45" r="2.6" fill="#1a1010" /><path d="M236 54q6-4 12 0" stroke="#1a1010" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </g>
      <g className="pm-phone" style={{ transform: `translateY(${phone ? 0 : 60}px)` }}>
        <rect x="60" y="78" width="112" height="68" rx="8" fill="#05080a" stroke="#5a6872" strokeWidth="2" /><rect x="66" y="84" width="100" height="56" rx="3" fill="#1f7a45" />
        <path d="M116 84v56M66 98h12v28H66M166 98h-12v28h12" stroke="#ffffff77" fill="none" /><circle cx={66 + ball} cy={112 + Math.cos(t * 3.1) * 16} r="3" fill="#fff" />
      </g>
    </svg>
  );
}

// ---------- Antena ----------

function AntennaGame({ seed, level, colors, onEnd }: GameProps) {
  const st = useRef({ t: 0, ok: 0, sig: 0 });
  const [x, setX] = useState(50);
  const cv = useRef<HTMLCanvasElement>(null);
  const tuned = useRef(false);
  useLoop((dt) => {
    const a = st.current;
    a.t += dt;
    a.sig = antennaSignal(x, antennaSpot(seed, level, a.t));
    const good = a.sig >= ANTENNA_GOOD;
    if (good && !tuned.current) buzz('toque');
    tuned.current = good;
    a.ok = Math.max(0, a.ok + (good ? dt : -dt * 0.4));
    const c = cv.current?.getContext('2d');
    if (c) {
      const img = c.createImageData(64, 36);
      const k = Math.pow(1 - a.sig, 0.7) * 255;
      for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 235; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = Math.random() * 40 + k * 0.85; }
      c.putImageData(img, 0, 0);
    }
    if (a.ok >= ANTENNA_NEED) { onEnd({ win: true }); return false; }
    if (a.t >= ANTENNA_SECS) { onEnd({ win: false }); return false; }
    return true;
  });
  const a = st.current;
  const tilt = (x - 50) * 1.1;
  return (
    <div className="pm-game">
      <div className="pm-tv">
        <svg className="pm-ant" viewBox="0 0 120 40" aria-hidden><g transform={`rotate(${tilt} 60 40)`}><path d="M60 40 34 6M60 40 86 6" stroke="#b8c2cc" strokeWidth="3" strokeLinecap="round" /><circle cx="34" cy="6" r="3.5" fill="#b8c2cc" /><circle cx="86" cy="6" r="3.5" fill="#b8c2cc" /></g></svg>
        <div className="pm-screen">
          <svg viewBox="0 0 160 90" style={{ transform: `translateX(${(1 - a.sig) * Math.sin(a.t * 21) * 9}px)` }} aria-hidden>
            <rect width="160" height="90" fill="#1f7a45" /><path d="M80 0v90M0 25h18v40H0M160 25h-18v40h18" stroke="#ffffff88" fill="none" /><circle cx="80" cy="45" r="13" stroke="#ffffff88" fill="none" />
            {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={30 + i * 25 + Math.sin(a.t * 1.7 + i) * 9} cy={20 + ((i * 29) % 56) + Math.cos(a.t * 1.3 + i) * 7} r="4" fill={i % 2 ? colors[0] : '#f4f4f4'} stroke="#0006" />)}
            <circle cx={80 + Math.sin(a.t * 1.9) * 46} cy={45 + Math.cos(a.t * 2.4) * 26} r="2.6" fill="#fff" />
          </svg>
          <canvas ref={cv} width={64} height={36} aria-hidden />
          {a.sig < 0.25 && <b>SEM SINAL</b>}
        </div>
      </div>
      <div className="pm-meters">
        <Gauge label="Sinal" v={a.sig * 100} tone={a.sig >= ANTENNA_GOOD ? 'good' : 'gold'} />
        <Gauge label="Travando a imagem" v={(a.ok / ANTENNA_NEED) * 100} tone="good" />
        <Gauge label="Tempo" v={100 - (a.t / ANTENNA_SECS) * 100} tone="dim" />
      </div>
      <input className="pm-range" type="range" min={0} max={100} value={x} autoFocus onChange={(e) => setX(Number(e.target.value))} aria-label="Posição da antena" data-noswipe />
      <div className="tiny muted center">Arraste devagar e pare onde a imagem limpar.</div>
    </div>
  );
}

// ---------- Bola na arquibancada ----------

function BallGame({ seed, level, colors, onEnd }: GameProps) {
  const st = useRef({ t: -0.7, x: 50, done: 0 });
  const box = useRef<HTMLDivElement>(null);
  useLoop((dt) => {
    const a = st.current;
    if (a.done) { a.done += dt; if (a.done > 0.55) { onEnd({ win: ballCaught(a.x, seed, level) }); return false; } return true; }
    a.t += dt;
    if (a.t >= BALL_SECS) { a.t = BALL_SECS; a.done = 0.001; buzz(ballCaught(a.x, seed, level) ? 'aviso' : 'cartao'); }
    return true;
  });
  const move = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (r && !st.current.done) st.current.x = Math.max(4, Math.min(96, ((e.clientX - r.left) / r.width) * 100));
  };
  const key = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -6 : e.key === 'ArrowRight' ? 6 : 0;
    if (d && !st.current.done) { e.preventDefault(); st.current.x = Math.max(4, Math.min(96, st.current.x + d)); }
  };
  const a = st.current;
  const k = Math.max(0, a.t / BALL_SECS);
  const bx = ballX(seed, level, Math.max(0, a.t));
  const by = 14 + k * k * 62 - Math.sin(k * Math.PI) * 10;
  const got = a.done > 0 && ballCaught(a.x, seed, level);
  return (
    <div className="pm-game">
      <div ref={box} className="pm-ballbox" data-noswipe tabIndex={0} role="application" aria-label="Arraste as mãos até a bola" onPointerDown={move} onPointerMove={move} onKeyDown={key} style={{ ['--pa' as string]: colors[0] } as CSSProperties}>
        <div className="pm-field" />
        <div className="pm-crowd">{Array.from({ length: 11 }, (_, i) => <i key={i} style={{ background: SKIN[i % 5], transform: `translateY(${Math.sin(a.t * 6 + i * 1.7) * 3}px)` }} />)}</div>
        <div className="pm-shadow" style={{ left: `${bx}%`, opacity: 0.15 + k * 0.4, transform: `translateX(-50%) scale(${1.7 - k * 0.8})` }} />
        <div className="pm-ball" style={{ left: `${got ? a.x : bx}%`, top: `${a.done && !got ? 82 + a.done * 50 : by}%`, transform: `translate(-50%,-50%) scale(${0.35 + k * 0.85}) rotate(${a.t * 260}deg)` }}>⚽</div>
        <div className={`pm-hands ${got ? 'got' : ''}`} style={{ left: `${a.x}%`, width: `${BALL_REACH * 2}%` }}><span>🤚</span><span>🤚</span></div>
        {a.t < 0 && <b className="pm-ready">Olha a bola!</b>}
      </div>
      <div className="tiny muted center">Arraste as mãos para onde a bola vai cair.{level > 1 ? ' Cuidado: ela pode desviar em alguém.' : ''}</div>
    </div>
  );
}

function Play({ kind, ...p }: GameProps & { kind: MomentKind }) {
  if (kind === 'antena') return <AntennaGame {...p} />;
  if (kind === 'bola') return <BallGame {...p} />;
  return <StealthGame {...p} chefe={kind === 'chefe'} />;
}

// ---------- No jogo ao vivo ----------

const INTRO: Record<string, { t: string; d: string; go: string }> = {
  segurar: { t: 'Gol nosso! E agora?', d: 'Você está cercado pela torcida deles. Segure o botão enquanto estiverem olhando e solte para respirar.', go: 'Segurar a emoção' },
  fingir: { t: 'Gol deles…', d: 'Todo mundo pulou, menos você. Segure o botão para fingir alegria enquanto estiverem olhando e solte para respirar.', go: 'Fingir alegria' },
  chefe: { t: 'Uma espiadinha?', d: 'O jogo está rolando no celular. Segure para ver e solte assim que o chefe aparecer.', go: 'Espiar o jogo' },
  antena: { t: 'Caiu o sinal!', d: 'Logo agora. Arraste a antena e pare onde a imagem limpar.', go: 'Mexer na antena' },
  bola: { t: 'Vem na sua direção!', d: 'O chute saiu torto e a bola vem para o seu setor. Arraste as mãos até onde ela vai cair.', go: 'Vou pegar!' },
};
const introOf = (kind: MomentKind, mode?: string) => INTRO[kind === 'infiltrado' ? mode ?? 'segurar' : kind];

type Cur = { m: Moment | null; phase: 'intro' | 'play' | 'fim'; msg: string; win: boolean; choices: Choice[] };

export function MomentHost({ f, elapsed }: { f: Fixture; elapsed: number }) {
  const g = useGame((s) => s.game)!;
  const act = useGame((s) => s.act);
  const speed = useGame((s) => s.speed);
  const skip = useGame((s) => s.skip);
  const setSpeed = useGame((s) => s.setSpeed);
  const [cur, setCur] = useState<Cur | null>(null);
  const free = speed === 1 && !skip && !cur && arcadeEnabled() && !!f.live;
  // um lance por vez: pênalti, grito e coreografia que abrem neste minuto vêm primeiro
  const due = free && !arcadeDue(g, f, elapsed) && !shoutDue(g, f, elapsed) && !coreoDue(g, f, elapsed) ? momentDue(g, f, elapsed) : null;
  const open = !cur && g.moments?.pending?.fixtureId === f.id; // fechou o app no meio do flagra
  useEffect(() => {
    if (open) { setCur({ m: null, phase: 'fim', msg: 'Você foi descoberto. E agora?', win: false, choices: pendingChoices(g) }); setSpeed(0); return; }
    if (!due) return;
    setCur({ m: due, phase: 'intro', msg: '', win: false, choices: [] });
    setSpeed(0);
    buzz('aviso');
  }, [due?.key, open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const { m } = cur;
  const close = () => { setCur(null); setSpeed(1); };
  const end = (r: End) => {
    if (!m) return;
    const o = act((d) => {
      const fx = d.league.fixtures.find((x) => x.id === f.id) ?? f;
      return m.kind === 'antena' ? finishAntenna(d, fx, m, r.win) : m.kind === 'bola' ? finishBall(d, fx, m, r.win) : finishStealth(d, fx, m, r.stealth ?? { end: 'pouco', heat: 0 });
    });
    if (!o.win && o.choices) cue('cartao'); else if (o.win) buzz('aviso');
    setCur({ m, phase: 'fim', msg: o.msg, win: o.win, choices: [...(o.choices ?? [])] });
  };
  const choose = (id: string) => {
    const r = act((d) => (m?.kind === 'bola' ? decideBall(d, d.league.fixtures.find((x) => x.id === f.id) ?? f, m, id) : resolvePending(d, id)));
    if (!r.ok) { useGame.getState().toast(r.msg, false); return; }
    setCur({ ...cur, msg: r.msg, win: r.won, choices: [] });
  };
  const it = m ? introOf(m.kind, m.mode) : null;
  // cores de quem está em volta: a torcida deles quando infiltrado (e o adversário na TV), a sua na arquibancada
  const host = clubById(m?.kind === 'bola' ? g.character.clubId : f.home === g.character.clubId ? f.away : f.home);
  return (
    <div className="lb-over" role="dialog" aria-label="Lance de torcedor" data-noswipe>
      <div className="lb-card pm-card">
        {cur.phase === 'intro' && m && it && (
          <>
            <div className="lb-card-t">{MOMENT_INFO[m.kind].emoji} {it.t}</div>
            <p className="small">{it.d}</p>
            <button className="btn primary block" onClick={() => setCur({ ...cur, phase: 'play' })}>{it.go}</button>
            <button className="btn sm" onClick={() => { act((d) => skipMoment(d, m)); close(); }}>Só assistir</button>
          </>
        )}
        {cur.phase === 'play' && m && <Play kind={m.kind} mode={m.mode} level={m.level} seed={m.seed} colors={host.colors} onEnd={end} />}
        {cur.phase === 'fim' && (
          <>
            <div className={`lb-card-t ${cur.win ? 'lb-win' : ''}`}>{cur.win ? 'Deu certo!' : cur.choices.length ? 'Flagrado!' : 'Não foi dessa vez'}</div>
            <p className="small" aria-live="polite">{cur.msg}</p>
            {cur.choices.length > 0
              ? cur.choices.map((c) => <button key={c.id} className="btn pm-choice" onClick={() => choose(c.id)}><b>{c.label}</b><span>{c.hint}</span></button>)
              : <button className="btn primary block" onClick={close}>Continuar o jogo</button>}
          </>
        )}
      </div>
    </div>
  );
}

/** Faixa do disfarce: ocupa o lugar dos cantos quando você está no meio da torcida deles. */
export function CoverStrip({ f, where }: { f: Fixture; where: 'estadio' | 'bar' }) {
  const g = useGame((s) => s.game)!;
  const c = coverOf(g, f);
  return (
    <div className="pm-cover">
      <span aria-hidden>🕶️</span>
      <div className="grow">
        <b className="small">Infiltrado {where === 'bar' ? 'no bar dos rivais' : `na torcida do ${clubById(f.home).short}`}</b>
        <div className="tiny muted">{c < 25 ? 'Ninguém desconfia. Nada de cantar aqui.' : c < 60 ? 'Alguns olhares tortos. Cuidado no próximo gol.' : 'Estão de olho em você. Mais um vacilo e acabou.'}</div>
        <Gauge label="Suspeita" v={c} tone={c < 25 ? 'good' : c < 60 ? 'gold' : 'bad'} />
      </div>
    </div>
  );
}

// ---------- Treino (Perfil › Metas) ----------

export function MomentsCard() {
  const g = useGame((s) => s.game)!;
  const [play, setPlay] = useState<{ kind: MomentKind; n: number; end: End | null } | null>(null);
  const rival = useMemo(() => CLUBS.find((c) => isRival(c.id, g.character.clubId)) ?? CLUBS.find((c) => c.id !== g.character.clubId)!, [g.character.clubId]);
  const mode = play && play.n % 2 ? 'fingir' : 'segurar';
  return (
    <Card title="Lances de torcedor" icon={<span aria-hidden>⚡</span>}>
      <p className="small muted" style={{ marginTop: 0 }}>Aparecem sozinhos no jogo ao vivo, na velocidade Normal, conforme o jeito que você assiste. Treinar não dá prêmio nem risco.</p>
      <div className="pm-list">
        {MOMENT_KINDS.map((k) => {
          const i = MOMENT_INFO[k]; const st = momentStat(g, k);
          return (
            <div key={k} className="pm-item">
              <span aria-hidden>{i.emoji}</span>
              <div className="grow"><b className="small">{i.name}</b><div className="tiny muted">{i.where}</div><div className="tiny muted">{st.n ? `${st.win} de ${st.n} vencidos` : 'Ainda não jogou'}</div></div>
              <button className="btn sm" onClick={() => setPlay({ kind: k, n: 0, end: null })} aria-label={`Treinar ${i.name}`}>Treinar</button>
            </div>
          );
        })}
      </div>
      {play && (
        <Modal title={`${MOMENT_INFO[play.kind].emoji} ${MOMENT_INFO[play.kind].name}`} onClose={() => setPlay(null)}>
          {play.end ? (
            <div className="stack">
              <b className={play.end.win ? 'pm-win' : ''}>{play.end.win ? 'Deu certo!' : 'Não foi dessa vez'}</b>
              <p className="small muted" style={{ margin: 0 }}>{MOMENT_INFO[play.kind].how}</p>
              <div className="row"><button className="btn primary" onClick={() => setPlay({ ...play, n: play.n + 1, end: null })}>Tentar de novo</button><button className="btn" onClick={() => setPlay(null)}>Fechar</button></div>
            </div>
          ) : (
            <>
              <p className="small muted" style={{ marginTop: 0 }}>{MOMENT_INFO[play.kind].how}</p>
              <Play key={play.n} kind={play.kind} mode={mode} level={Math.min(3, 1 + play.n) as 1 | 2 | 3} seed={`treino${play.n}:${Math.floor(g.now)}`} colors={rival.colors} onEnd={(end) => setPlay((p) => (p ? { ...p, end } : p))} />
            </>
          )}
        </Modal>
      )}
    </Card>
  );
}
