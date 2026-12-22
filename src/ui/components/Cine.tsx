// Dia de jogo cinematográfico: chegada, hino, gol e festa em cenas ilustradas (imagens prontas,
// só com zoom lento e papel picado por cima, para não pesar no celular). Toque pula a cena.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { useGame } from '../../store/gameStore';
import { cineText, type CineId, type CineText } from '../../engine/cityMap';
import { liveFixture, liveView } from '../../engine/live';
import { cue } from '../../audio/stadium';
import { ecoActive } from '../perf';
import type { Fixture, GameState } from '../../engine/types';
import chegadaP from '../../assets/cidade/chegada-p.webp';
import chegadaL from '../../assets/cidade/chegada-l.webp';
import hinoP from '../../assets/cidade/hino-p.webp';
import hinoL from '../../assets/cidade/hino-l.webp';
import golP from '../../assets/cidade/gol-p.webp';
import golL from '../../assets/cidade/gol-l.webp';
import festaP from '../../assets/cidade/festa-p.webp';
import festaL from '../../assets/cidade/festa-l.webp';
import './city.css';

const ART: Record<CineId, [string, string]> = { chegada: [chegadaP, chegadaL], hino: [hinoP, hinoL], gol: [golP, golL], festa: [festaP, festaL] };
const TIME: Record<CineId, number> = { chegada: 5200, hino: 6000, gol: 3400, festa: 6500 };
/** Clubes com cenas prontas (as cores da torcida fazem parte da imagem). */
const CLUBS_WITH_ART = new Set(['corinthians']);
export const hasCine = (clubId: string) => CLUBS_WITH_ART.has(clubId);

const KEY = 'minha-vida-meu-futebol:cenas';
const enabled = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };

interface Shot { id: CineId; text: CineText; key: string }
interface CineStore { queue: Shot[]; on: boolean; push: (s: Shot) => void; next: () => void; clear: () => void; setOn: (v: boolean) => void }
export const useCine = create<CineStore>((set) => ({
  queue: [],
  on: enabled(),
  push: (s) => set((st) => (st.queue.some((q) => q.key === s.key) ? st : { queue: [...st.queue, s] })),
  next: () => set((st) => ({ queue: st.queue.slice(1) })),
  clear: () => set({ queue: [] }),
  setOn: (on) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* vale só nesta sessão */ } set({ on }); },
}));

const atStadium = (g: GameState, f: Fixture) =>
  g.matchLog.some((e) => e.fixtureId === f.id && e.how === 'estadio') || g.tickets.some((t) => t.fixtureId === f.id && t.status === 'usado');

/** Observa a partida e dispara cada cena uma única vez, só para quem está no estádio. */
function useCineTriggers() {
  const { push, on } = useCine();
  const seen = useRef(new Set<string>());
  const boot = useRef(true); // ao abrir o jogo salvo, o que já estava em andamento não repete
  const ready = useGame((s) => !!s.game && hasCine(s.game.character.clubId)) && on;

  const arrival = useGame((s) => s.game?.matchDay?.plans.find((p) => p.stage === 'fila' && p.watch === 'estadio')?.fixtureId ?? null);
  const pre = useGame((s) => (ready && s.liveOpen && s.liveStage === 'pre' && s.game ? liveFixture(s.game)?.id ?? null : null));
  // "gol a favor mais recente" vira texto para o seletor só mudar quando muda o lance
  const goal = useGame((s) => {
    if (!ready || !s.game || s.skip || s.liveStage !== 'play') return null;
    const f = liveFixture(s.game);
    const v = f && liveView(f, s.game.now);
    const l = v?.lastGoal;
    return f && l && v.clock.elapsed - l.at < 2 && (l.side === 'home' ? f.home : f.away) === s.game.character.clubId ? `${f.id}|${l.at}` : null;
  });
  const won = useGame((s) => {
    if (!ready || !s.game) return null;
    const p = s.game.matchDay?.plans.find((x) => x.stage === 'pos' && x.watch === 'estadio');
    const e = p && s.game.matchLog.find((x) => x.fixtureId === p.fixtureId);
    return e && e.result === 'V' ? e.fixtureId : null;
  });

  const fire = (id: CineId, fixtureId: string, key: string) => {
    if (boot.current) { seen.current.add(key); return; }
    if (!ready || seen.current.has(key)) return;
    const g = useGame.getState().game!;
    const f = g.league.fixtures.find((x) => x.id === fixtureId);
    if (!f || (id !== 'chegada' && !atStadium(g, f))) return;
    seen.current.add(key);
    const v = id === 'gol' ? liveView(f, g.now) : null;
    push({ id, key, text: cineText(g, f, id, v?.lastGoal ? { text: v.lastGoal.text, score: [v.score[0], v.score[1]] } : undefined) });
  };
  useEffect(() => { if (arrival) fire('chegada', arrival, `chegada-${arrival}`); }, [arrival, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pre) fire('hino', pre, `hino-${pre}`); }, [pre]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (goal) fire('gol', goal.split('|')[0], `gol-${goal}`); }, [goal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (won) fire('festa', won, `festa-${won}`); }, [won]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { boot.current = false; }, []);
}

export function CineHost() {
  useCineTriggers();
  const shot = useCine((s) => s.queue[0]);
  const next = useCine((s) => s.next);
  return shot ? <CineShot key={shot.key} shot={shot} onDone={next} /> : null;
}

function CineShot({ shot, onDone }: { shot: Shot; onDone: () => void }) {
  const { id, text } = shot;
  const more = useCine((s) => s.queue.length > 1);
  const [p, l] = ART[id];
  useEffect(() => {
    if (id === 'gol' || id === 'festa') cue('gol');
    const t = setTimeout(onDone, TIME[id]);
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onDone(); } };
    window.addEventListener('keydown', h, true);
    return () => { clearTimeout(t); window.removeEventListener('keydown', h, true); };
  }, [id, onDone]);
  return createPortal(
    <button type="button" className={`cine cine-${id}`} style={{ ['--cine-t' as string]: `${TIME[id]}ms` }} onClick={onDone} aria-label={`${text.title}. ${text.line} Toque para continuar.`}>
      <picture>
        <source media="(orientation: landscape)" srcSet={l} />
        <img src={p} alt="" className="cine-img" decoding="async" />
      </picture>
      {(id === 'gol' || id === 'festa') && <Confetti />}
      <span className="cine-text">
        <span className="cine-kicker">{text.kicker}</span>
        <span className="cine-title">{text.title}</span>
        <span className="cine-line">{text.line}</span>
      </span>
      <span className="cine-skip">{more ? 'Próxima ›' : 'Pular ›'}</span>
    </button>,
    document.body,
  );
}

/** Papel picado em um único canvas (90 papéis, 30 quadros/s; nada no modo economia). */
function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [off] = useState(() => ecoActive() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext('2d');
    if (!cv || !c) return;
    const W = (cv.width = cv.clientWidth), H = (cv.height = cv.clientHeight);
    const cols = ['#ffffff', '#ffffff', '#151517', '#ffc94d'];
    const bits = Array.from({ length: 90 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H * 1.2 - H * 0.4, s: 4 + Math.random() * 6, v: 60 + Math.random() * 120, a: Math.random() * 6, w: 1 + Math.random() * 5, c: cols[i % cols.length] }));
    let raf = 0, last = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 32) return;
      const dt = Math.min(0.06, (t - last) / 1000);
      last = t;
      c.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.y += b.v * dt; b.a += b.w * dt; b.x += Math.sin(b.a) * 20 * dt;
        if (b.y > H) { b.y = -12; b.x = Math.random() * W; }
        c.fillStyle = b.c;
        c.setTransform(Math.cos(b.a), Math.sin(b.a), -Math.sin(b.a) * 0.6, Math.cos(b.a) * 0.6, b.x, b.y);
        c.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * 1.6);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return off ? null : <canvas ref={ref} className="cine-confetti" aria-hidden />;
}
