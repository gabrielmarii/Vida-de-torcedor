// Dentro da caravana: a estrada passando, quem está a bordo, o clima, o diário e a
// cantoria jogável (acertar o surdo e a palma no ritmo). Aberta pela janelinha "Agora".

import { useEffect, useMemo, useRef, useState } from 'react';
import { hit, notesOf, playSong } from '../../audio/road';
import { cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { ROLES, arrivalBonus, rideNow, rideView, roadSing, roadTalk } from '../../engine/caravanRoad';
import { weatherOf } from '../../engine/climate';
import { SONGS } from '../../engine/preAfter';
import { shortName } from '../../engine/people';
import { fmtDuration, fmtTime, hourOf } from '../../engine/time';
import { tripProgress } from '../../engine/tripMap';
import { useGame, type Speed } from '../../store/gameStore';
import { TripMap } from './TripMap';
import { Bar, Modal, Notice } from './ui';
import './caravanlive.css';

type Panel = 'bordo' | 'mapa';

export default function CaravanLive({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [song, setSong] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>('bordo');
  const b = rideNow(g);
  const gone = !b;
  useEffect(() => { if (gone) onClose(); }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!b) return null;
  const v = rideView(g, b);
  const pr = tripProgress(b, g.now);
  const t = v.trip;
  const club = clubById(g.character.clubId);
  const f = v.fixture;
  if (song) {
    return <SingGame songId={song} onDone={(acc) => run((s) => roadSing(s, b.id, song, acc))} onClose={() => setSong(null)} />;
  }
  const bonus = !t || t.back ? 0 : arrivalBonus({ vibe: v.vibe, banner: !!t.banner, songs: 0, at: 0 });
  const wx = weatherOf(pr.frac < 0.5 ? b.option.fromCity : b.option.toCity, g.now);
  const h = hourOf(g.now);
  const canSing = v.sing.left > 0 && v.sing.waitMin === 0;
  return (
    <Modal title={`🚌 ${cityById(b.option.fromCity).name} → ${cityById(b.option.toCity).name}`} onClose={onClose} wide>
      <div className="cl-grid">
        <div className="cl-col">
          <div className={`cl-scene ${h >= 19 || h < 6 ? 'night' : h >= 17 ? 'dusk' : ''} ${pr.phase === 'andando' ? 'go' : ''}`} role="img" aria-label={`Ônibus da caravana. ${pr.where}`}>
            <div className="cl-hills" />
            {wx.raining && <div className="cl-rain" />}
            <div className="cl-road" />
            <div className="cl-bus" style={{ ['--b1' as string]: club.colors[0], ['--b2' as string]: club.colors[1] }}>
              <div className="cl-win">{[...v.people.map((p) => p.emoji), '🧑', '👩', '👨', '👵', '🧔'].slice(0, 5).map((e, i) => <span key={i}>{e}</span>)}</div>
              {t?.banner && <div className="cl-flag">{club.short}</div>}
              <i /><i />
            </div>
            <span className="cl-where">{pr.where}</span>
          </div>
          <div className="cl-stats">
            <div><span className="tiny muted">Chegada</span><b>{fmtTime(b.actualArrive)}</b></div>
            <div><span className="tiny muted">Faltam</span><b>{pr.kmLeft} km</b></div>
            <div>
              <span className="tiny muted">{v.slack === null ? 'Atraso' : 'Folga até o jogo'}</span>
              <b className={v.slack !== null && v.slack < 45 ? 'bad' : ''}>{v.slack === null ? `${b.delayMin} min` : v.slack > 0 ? fmtDuration(v.slack) : 'Jogo começa antes'}</b>
            </div>
          </div>
          <div>
            <div className="row between"><b className="small">Clima da galera: {v.label.toLowerCase()}</b><b className="small">{v.vibe}%</b></div>
            <Bar value={v.vibe} tone={v.vibe >= 60 ? 'good' : v.vibe >= 40 ? 'gold' : 'bad'} />
            {bonus !== 0 && f && <div className="tiny muted" style={{ marginTop: 4 }}>Se chegar assim, a arquibancada começa com {bonus > 0 ? '+' : ''}{bonus} de clima{t?.banner ? ' (com a faixa)' : ''}.</div>}
          </div>
        </div>
        <div className="cl-col">
          <div className="row between"><b className="small">Puxar o canto</b><span className="tiny muted">{v.sing.left === 0 ? 'A voz acabou nesta viagem' : v.sing.waitMin > 0 ? `Descanso: ${v.sing.waitMin} min` : `${v.sing.left} de 3 disponíveis`}</span></div>
          <div className="cl-songs">
            {SONGS.map((s) => (
              <button key={s.id} className={`cl-song ${t?.ask === s.id ? 'ask' : ''}`} disabled={!canSing} onClick={() => setSong(s.id)}>
                <span>{s.emoji}</span><b>{s.name}</b>
                {t?.ask === s.id && <em>A galera pediu</em>}
                {t?.sung.includes(s.id) && <em>Já tocou: rende menos</em>}
              </button>
            ))}
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className={`chip ${panel === 'bordo' ? 'on' : ''}`} onClick={() => setPanel('bordo')}>A bordo</button>
            <button className={`chip ${panel === 'mapa' ? 'on' : ''}`} onClick={() => setPanel('mapa')}>Mapa</button>
          </div>
          {panel === 'mapa' ? <TripMap booking={b} /> : (
            <>
              <div className="small muted">{v.count} pessoas{t?.role ? `. Seu lugar: ${ROLES[t.role].name.toLowerCase()}` : ''}.</div>
              {v.people.length > 0 && (
                <div className="cl-people">
                  {v.people.slice(0, 12).map((p) => {
                    const done = !!t?.talked.includes(p.id);
                    return <button key={p.id} className="chip" disabled={done} onClick={() => run((s) => roadTalk(s, b.id, p.id))}>{p.emoji} {shortName(p)} {done ? '✓' : '💬'}</button>;
                  })}
                </div>
              )}
              {t && t.log.length > 0 ? (
                <ul className="cl-log">{t.log.map((e, i) => <li key={i} className={e.tone}><span className="tiny muted">{fmtTime(e.t)}</span><span>{e.emoji} {e.text}</span></li>)}</ul>
              ) : <Notice>A viagem está só começando. Os imprevistos aparecem conforme o relógio anda.</Notice>}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ---------- Cantoria ----------

const PX_PER_SEC = 190;
const HIT_X = 56;
const PERFECT = 0.09;
const GOOD = 0.18;
type Mark = 'otimo' | 'bom' | 'erro';

/** Nota de 0 a 1: ótimo vale 1, bom vale 0,6, e toque no vazio desconta. */
export const scoreOf = (marks: (Mark | undefined)[], stray: number) =>
  Math.max(0, Math.min(1, (marks.reduce((a, m) => a + (m === 'otimo' ? 1 : m === 'bom' ? 0.6 : 0), 0) - stray * 0.25) / Math.max(1, marks.length)));

function SingGame({ songId, onDone, onClose }: { songId: string; onDone: (acc: number) => void; onClose: () => void }) {
  const song = SONGS.find((s) => s.id === songId)!;
  const { notes, total } = useMemo(() => notesOf(songId), [songId]);
  const setSpeed = useGame((s) => s.setSpeed);
  const [phase, setPhase] = useState<'pronto' | 'tocando' | 'fim'>('pronto');
  const [marks, setMarks] = useState<(Mark | undefined)[]>([]);
  const [last, setLast] = useState<{ k: number; text: string; tone: Mark } | null>(null);
  const [acc, setAcc] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const live = useRef({ start: 0, marks: [] as (Mark | undefined)[], stray: 0, k: 0, on: false });
  const before = useRef<Speed>(1);

  // o relógio do jogo espera a música acabar
  useEffect(() => {
    before.current = useGame.getState().speed;
    setSpeed(0);
    return () => setSpeed(before.current);
  }, [setSpeed]);

  const say = (text: string, tone: Mark) => { live.current.k += 1; setLast({ k: live.current.k, text, tone }); };

  useEffect(() => {
    if (phase !== 'tocando') return;
    const l = live.current;
    l.start = performance.now(); l.marks = notes.map(() => undefined); l.stray = 0; l.on = true;
    setMarks([...l.marks]);
    const stop = playSong(songId);
    let raf = 0;
    const loop = () => {
      const now = (performance.now() - l.start) / 1000;
      if (track.current) track.current.style.transform = `translate3d(${(HIT_X - now * PX_PER_SEC).toFixed(1)}px,0,0)`;
      let missed = false;
      for (let i = 0; i < notes.length && notes[i].t < now - GOOD; i++) if (!l.marks[i]) { l.marks[i] = 'erro'; missed = true; }
      if (missed) { setMarks([...l.marks]); say('Passou', 'erro'); }
      if (now >= total) {
        l.on = false;
        const a = scoreOf(l.marks, l.stray);
        setAcc(a); setPhase('fim'); onDone(a);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { l.on = false; cancelAnimationFrame(raf); stop(); };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (lane: 's' | 'p') => {
    hit(lane);
    const l = live.current;
    if (!l.on) return;
    const now = (performance.now() - l.start) / 1000;
    let best = -1;
    for (let i = 0; i < notes.length; i++) {
      if (l.marks[i] || notes[i].lane !== lane) continue;
      const d = Math.abs(notes[i].t - now);
      if (d <= GOOD && (best < 0 || d < Math.abs(notes[best].t - now))) best = i;
    }
    if (best < 0) { if (now > notes[0].t - GOOD) { l.stray += 1; say('Fora do tempo', 'erro'); } return; }
    const m: Mark = Math.abs(notes[best].t - now) <= PERFECT ? 'otimo' : 'bom';
    l.marks[best] = m;
    setMarks([...l.marks]);
    say(m === 'otimo' ? 'Na mosca!' : 'Boa!', m);
  };
  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'f') tapRef.current('s');
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'j') tapRef.current('p');
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const leave = () => { if (phase !== 'tocando') onClose(); };
  return (
    <Modal title={`${song.emoji} ${song.name}`} onClose={leave}>
      <div className="cl-sing">
        <p className="small muted" style={{ margin: 0 }}>{phase === 'fim' ? song.verse : 'Toque no surdo ou na palma quando a nota passar pela linha.'}</p>
        <div className="cl-lane">
          <div className="cl-line" />
          <div className="cl-track" ref={track} style={{ transform: `translate3d(${HIT_X}px,0,0)` }}>
            {notes.map((n, i) => <span key={i} className={`cl-note ${n.lane} ${marks[i] ?? ''}`} style={{ left: n.t * PX_PER_SEC }}>{n.lane === 's' ? '🥁' : '👏'}</span>)}
          </div>
        </div>
        <div className="cl-say" aria-live="polite">{phase === 'fim' ? <b>{Math.round(acc * 100)}% no ritmo</b> : last ? <span key={last.k} className={last.tone}>{last.text}</span> : <span>{phase === 'tocando' ? 'Espere a contagem' : 'O relógio do jogo fica pausado'}</span>}</div>
        {phase === 'tocando' ? (
          <div className="cl-pads">
            <button className="cl-pad s" onPointerDown={(e) => { e.preventDefault(); tap('s'); }}>🥁<b>Surdo</b></button>
            <button className="cl-pad p" onPointerDown={(e) => { e.preventDefault(); tap('p'); }}>👏<b>Palma</b></button>
          </div>
        ) : phase === 'pronto' ? (
          <button className="btn primary block" onClick={() => setPhase('tocando')}>Puxar o canto</button>
        ) : <button className="btn primary block" onClick={onClose}>Voltar para a viagem</button>}
      </div>
    </Modal>
  );
}
