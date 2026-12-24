// Visual de partida: escalações (pré-jogo), campo animado e abas do jogo ao vivo.
import { ecoActive } from '../perf';
import { Tip } from '../tips';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { venueOf } from '../../engine/world';
import { compLabel } from '../../engine/league';
import { squadFor } from '../../engine/brasil';
import { weatherOf } from '../../engine/narration';
import { gearTip } from '../../engine/climate';
import { fmtDateTime, fmtTime } from '../../engine/time';
import { MATCH_END, type LiveView } from '../../engine/live';
import {
  applyFeed, fitnessOf, keeperKit, kitFor, planOf, ratingOf, ratingTone, refereeOf, buildSheet,
  type FieldPlayer, type FieldSide, type Kit, type TeamSheet,
} from '../../engine/lineup';
import { MOMENT_SECONDS, PITCH_H, PITCH_W, frameAt, type Moment } from '../../engine/pitch';
import type { Fixture, LiveItem, SquadPlayer } from '../../engine/types';
import { CompMark, Crest } from './ui';

// ---------- dados da partida ----------

export interface MatchSetup {
  home: TeamSheet;
  away: TeamSheet;
  kit: { home: Kit; away: Kit; gkHome: Kit; gkAway: Kit };
  squads: { home: SquadPlayer[]; away: SquadPlayer[] };
}

export function useMatchSetup(f: Fixture): MatchSetup {
  const g = useGame((s) => s.game)!;
  const sh = squadFor(g.league, f.home);
  const sa = squadFor(g.league, f.away);
  return useMemo(() => {
    const ch = clubById(f.home);
    const ca = clubById(f.away);
    const home = buildSheet(f.home, sh, f.id);
    const away = buildSheet(f.away, sa, f.id);
    const kh = kitFor(ch.colors);
    const ka = kitFor(ca.colors, ch.colors, true);
    const gkH = keeperKit(kh, ka);
    return { home, away, kit: { home: kh, away: ka, gkHome: gkH, gkAway: keeperKit(ka, kh, gkH) }, squads: { home: sh, away: sa } };
  }, [f.id, f.home, f.away, sh, sa]);
}

const shortName = (n: string) => {
  const p = n.split(' ');
  return p.length > 1 ? (p[p.length - 1].length > 2 ? p[p.length - 1] : p[0]) : n;
};

function Shirt({ kit, num, size = 30 }: { kit: Kit; num?: number; size?: number }) {
  return (
    <svg className="shirt" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M11 3 L5 6 L1.5 12 L6 15 L8 12.5 L8 29 L24 29 L24 12.5 L26 15 L30.5 12 L27 6 L21 3 Q16 8 11 3 Z" fill={kit.main} stroke={kit.trim} strokeWidth="1.6" strokeLinejoin="round" />
      {num != null && <text x="16" y="21.5" textAnchor="middle" fontSize="11" fontWeight="800" fill={kit.text} fontFamily="Barlow Condensed, Inter, sans-serif">{num}</text>}
    </svg>
  );
}

export function PitchLines() {
  return (
    <g className="pitch-lines" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="0.35">
      <rect x="0.4" y="0.4" width={PITCH_W - 0.8} height={PITCH_H - 0.8} />
      <line x1={PITCH_W / 2} y1="0.4" x2={PITCH_W / 2} y2={PITCH_H - 0.4} />
      <circle cx={PITCH_W / 2} cy={PITCH_H / 2} r="9.15" />
      <circle cx={PITCH_W / 2} cy={PITCH_H / 2} r="0.5" fill="rgba(255,255,255,.7)" />
      <rect x="0.4" y="13.84" width="16.5" height="40.32" />
      <rect x={PITCH_W - 16.9} y="13.84" width="16.5" height="40.32" />
      <rect x="0.4" y="24.84" width="5.5" height="18.32" />
      <rect x={PITCH_W - 5.9} y="24.84" width="5.5" height="18.32" />
      <rect x="-1.6" y="30.3" width="2" height="7.4" />
      <rect x={PITCH_W - 0.4} y="30.3" width="2" height="7.4" />
      <path d="M16.9 27.5 A9.15 9.15 0 0 1 16.9 40.5" />
      <path d={`M${PITCH_W - 16.9} 27.5 A9.15 9.15 0 0 0 ${PITCH_W - 16.9} 40.5`} />
    </g>
  );
}

// ---------- Pré-jogo ----------

function HalfPanel({ sheet, kit, gk, label }: { sheet: TeamSheet; kit: Kit; gk: Kit; label: string }) {
  return (
    <div className="lineup-side">
      <div className="lineup-label"><span>{sheet.formation}</span><b>{label}</b></div>
      <div className="half-pitch">
        <svg className="half-lines" viewBox="0 0 68 52.5" preserveAspectRatio="none" aria-hidden>
          <g fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="0.35">
            <rect x="0.4" y="0.4" width="67.2" height="51.7" />
            <path d="M24.8 0.4 A9.15 9.15 0 0 0 43.2 0.4" />
            <rect x="13.8" y="35.6" width="40.4" height="16.5" />
            <rect x="24.8" y="46.6" width="18.4" height="5.5" />
            <path d="M26.5 35.6 A9.15 9.15 0 0 0 41.5 35.6" />
          </g>
        </svg>
        {sheet.starters.map((p) => (
          <div key={p.id} className="lp" style={{ left: `${6 + p.slot.w * 88}%`, top: `${5 + (1 - p.slot.d) * 76}%` }}>
            <div className="lp-shirt"><Shirt kit={p.slot.pos === 'GOL' ? gk : kit} num={p.number} size={30} />{p.id === sheet.captainId && <i className="cap">C</i>}<em className="ovr">{p.overall}</em></div>
            <span className="lp-name">{shortName(p.name)}</span>
            <span className="lp-bar"><span style={{ width: '100%' }} /></span>
          </div>
        ))}
      </div>
      <div className="lineup-foot tiny muted"><span>Média {sheet.avg}</span><span>Banco: {sheet.bench.slice(0, 3).map((b) => shortName(b.name)).join(', ')}…</span></div>
    </div>
  );
}

export function LineupPreview({ f, now, actions }: { f: Fixture; now: number; actions: React.ReactNode }) {
  const m = useMatchSetup(f);
  const home = clubById(f.home);
  const away = clubById(f.away);
  const v = venueOf(f);
  const w = weatherOf(v.cityId, f.kickoff);
  const confirmed = f.kickoff - now <= 3600_000;
  const lab = confirmed ? 'ESCALAÇÃO CONFIRMADA' : 'ESCALAÇÃO PROVÁVEL';
  return (
    <div className="lineup-wrap">
      <div className="lineup-head">
        <div className="lineup-teams">
          <div className="lt"><Shirt kit={m.kit.home} size={34} /><Crest clubId={f.home} size={50} /><span>{home.short}</span></div>
          <div className="lt-mid"><CompMark comp={f.comp} group={f.group} name={compLabel(f).split(' • ')[0]} height={26} /><b>X</b><em>{fmtTime(f.kickoff)}</em></div>
          <div className="lt"><Crest clubId={f.away} size={50} /><Shirt kit={m.kit.away} size={34} /><span>{away.short}</span></div>
        </div>
        <div className="lineup-info small">
          <b>{v.stadium}</b> • {cityById(v.cityId).name} • {fmtDateTime(f.kickoff)}<br />
          Árbitro: {refereeOf(f)} • {w.icon} {w.temp}° ({w.text}) • {gearTip(v.cityId, f.kickoff)} • {compLabel(f).split(' • ').slice(1).join(' • ')}
        </div>
      </div>
      <div className="lineup-grid">
        <HalfPanel sheet={m.home} kit={m.kit.home} gk={m.kit.gkHome} label={`${home.name} • ${lab}`} />
        <HalfPanel sheet={m.away} kit={m.kit.away} gk={m.kit.gkAway} label={`${away.name} • ${lab}`} />
      </div>
      <div className="lineup-actions">{actions}</div>
    </div>
  );
}

// ---------- Campo ao vivo ----------

const MOMENT_KINDS = new Set(Object.keys(MOMENT_SECONDS));

export function useFields(f: Fixture, v: LiveView, m: MatchSetup): { home: FieldSide; away: FieldSide } {
  return useMemo(() => ({
    home: applyFeed(m.home, m.squads.home, v.feed, 'home'),
    away: applyFeed(m.away, m.squads.away, v.feed, 'away'),
  }), [m, v.feed.length, v.feed[0]?.at, f.id]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Lance atual da animação: o último revelado que tem animação e há quantos segundos começou. */
function useMoment(v: LiveView, fid: string, a: number): Moment | null {
  const ref = useRef<{ key: string; start: number } | null>(null);
  const it: LiveItem | undefined = v.feed.find((i) => MOMENT_KINDS.has(i.kind));
  if (!it) return null;
  const key = `${fid}-${it.at}-${it.kind}-${it.player ?? it.inn ?? ''}`;
  if (!ref.current) ref.current = { key, start: v.clock.elapsed - it.at > 2.5 ? a - 99 : a };
  else if (ref.current.key !== key) ref.current = { key, start: a };
  return { kind: it.kind, side: it.side, player: it.player, out: it.out, inn: it.inn, t: a - ref.current.start };
}

export function LivePitch({ f, v, m, fields, live, children }: { f: Fixture; v: LiveView; m: MatchSetup; fields: { home: FieldSide; away: FieldSide }; live: boolean; children?: React.ReactNode }) {
  const [a, setA] = useState(0);
  const t0 = useRef(0);
  const liveRef = useRef(false);
  liveRef.current = live && (v.clock.phase === '1T' || v.clock.phase === '2T');
  useEffect(() => {
    let raf = 0;
    let last = 0;
    t0.current = performance.now();
    const loop = (t: number) => {
      // 30 quadros/s; modo economia 15; jogo encerrado/intervalo quase parado (menos render e bateria)
      const gap = !liveRef.current ? 500 : ecoActive() ? 66 : 32;
      if (t - last > gap) { last = t; setA((t - t0.current) / 1000); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const moment = useMoment(v, f.id, a);
  const isLive = live && (v.clock.phase === '1T' || v.clock.phase === '2T');
  const frame = frameAt({ fixtureId: f.id, home: fields.home, away: fields.away, possHome: v.stats.possHome, live: isLive, a, moment: isLive ? moment : null });
  const wx = weatherOf(venueOf(f).cityId, f.kickoff + Math.round(v.clock.elapsed) * 60_000);
  const hot = moment && moment.t < (MOMENT_SECONDS[moment.kind] ?? 0) ? moment : null;
  const kitOf = (side: 'home' | 'away', gk: boolean) => (side === 'home' ? (gk ? m.kit.gkHome : m.kit.home) : gk ? m.kit.gkAway : m.kit.away);
  return (
    <div className="pitch-wrap">
      <svg className="pitch-svg" viewBox={`-2 -2 ${PITCH_W + 4} ${PITCH_H + 4}`} role="img" aria-label="Campo animado da partida">
        <defs>
          <linearGradient id="grass" x1="0" x2="1"><stop offset="0" stopColor="#14442c" /><stop offset="1" stopColor="#0f3a26" /></linearGradient>
        </defs>
        <rect x="-2" y="-2" width={PITCH_W + 4} height={PITCH_H + 4} fill="url(#grass)" />
        {Array.from({ length: 10 }).map((_, i) => <rect key={i} x={(i * PITCH_W) / 10} y="0" width={PITCH_W / 10} height={PITCH_H} fill={i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'} />)}
        <PitchLines />
        {frame.dots.map((d) => {
          const k = kitOf(d.side, d.gk);
          const glow = d.hot === 'gol' || d.hot === 'chute';
          return (
            <g key={d.id} style={{ transform: `translate(${d.x.toFixed(2)}px, ${d.y.toFixed(2)}px)` }} className={`dot ${d.ball ? 'has-ball' : ''}`}>
              {(glow || d.ball) && <circle r="3.4" fill="none" stroke={d.hot === 'gol' ? '#ffc94d' : 'rgba(255,255,255,.7)'} strokeWidth="0.4" />}
              <circle r="2.15" fill={k.main} stroke={k.trim} strokeWidth="0.55" />
              <text y="0.95" textAnchor="middle" fontSize="2.7" fontWeight="800" fill={k.text} fontFamily="Barlow Condensed, Inter, sans-serif">{d.num}</text>
              {d.yellow > 0 && !d.red && <rect x="1.4" y="-3.4" width="1.5" height="2.1" rx="0.2" fill="#ffd400" stroke="#000" strokeWidth="0.15" />}
              {d.red && <rect x="1.4" y="-3.4" width="1.5" height="2.1" rx="0.2" fill="#e5232e" stroke="#000" strokeWidth="0.15" />}
              {d.hot === 'entrou' && <text y="-3.2" textAnchor="middle" fontSize="3" fill="#36d399">⇄</text>}
              {(d.hot === 'amarelo' || d.hot === 'vermelho') && <rect x="-1" y="-6.6" width="2" height="2.9" rx="0.3" fill={d.hot === 'amarelo' ? '#ffd400' : '#e5232e'} stroke="#000" strokeWidth="0.2" />}
              {(d.hot === 'gol' || d.hot === 'chute') && <text y="-4.2" textAnchor="middle" fontSize="2.8" fontWeight="700" fill="#fff" stroke="#000" strokeWidth="0.35" paintOrder="stroke" fontFamily="Barlow Condensed, Inter, sans-serif">{shortName(d.name)}</text>}
            </g>
          );
        })}
        <circle cx={frame.referee.x} cy={frame.referee.y} r="1.25" fill="#111" stroke="#ffd400" strokeWidth="0.4" />
        <ellipse cx={frame.ball.x + 0.4} cy={frame.ball.y + 0.9} rx="0.9" ry="0.45" fill="rgba(0,0,0,.35)" />
        {isLive && <ellipse cx={frame.ball.x - 0.9} cy={frame.ball.y + 0.2} rx="1.8" ry="0.5" fill="rgba(255,255,255,.18)" className="ball-trail" />}
        <circle cx={frame.ball.x} cy={frame.ball.y - frame.ball.lift * 0.5} r={0.95 + frame.ball.lift * 0.05} fill="#fff" stroke="#111" strokeWidth="0.25" />
      </svg>
      {wx.raining && <div className={`pitch-rain ${wx.cond === 'tempestade' ? 'storm' : ''}`} aria-hidden>{Array.from({ length: wx.cond === 'tempestade' ? 46 : 28 }).map((_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${((i * 53) % 70) / 100}s` }} />)}</div>}
      {(wx.raining || wx.hot || wx.cold) && <div className="pitch-wx">{wx.icon} {wx.temp}° {wx.raining ? (wx.cond === 'tempestade' ? 'Temporal' : 'Chuva') : wx.hot ? 'Calorão' : 'Frio'}</div>}
      {live && v.clock.phase === 'INT' && <div className="pitch-note">Intervalo</div>}
      {!isLive && !live && <div className="pitch-note">Fim de jogo</div>}
      {children}
      {hot && hot.kind === 'substituicao' && <div className="pitch-note sub">⇄ {hot.inn} entra • {hot.out} sai</div>}
      {hot && (hot.kind === 'escanteio' || hot.kind === 'trave' || hot.kind === 'defesa' || hot.kind === 'impedimento' || hot.kind === 'var') && <div className="pitch-note tag">{hot.kind === 'escanteio' ? '🚩 Escanteio' : hot.kind === 'trave' ? '🥅 NA TRAVE!' : hot.kind === 'defesa' ? '🧤 Defesaça' : hot.kind === 'var' ? '📺 VAR' : '🏳️ Impedimento'}</div>}
    </div>
  );
}

// ---------- Abas ----------

export type MatchTab = 'cond' | 'notas' | 'stats' | 'plano' | 'lances';
export const MATCH_TABS: { id: MatchTab; label: string }[] = [
  { id: 'cond', label: 'Condição' }, { id: 'notas', label: 'Notas' }, { id: 'stats', label: 'Estatísticas' }, { id: 'plano', label: 'Plano de jogo' }, { id: 'lances', label: 'Lances' },
];

export function statsOf(feed: LiveItem[], name: string, side: 'home' | 'away', gk: boolean) {
  let goals = 0, yellow = 0, red = false, saves = 0;
  for (const i of feed) {
    if ((i.kind === 'gol' || i.kind === 'penalti') && i.player === name) goals++;
    if (i.kind === 'amarelo' && i.player === name) yellow++;
    if (i.kind === 'vermelho' && i.player === name) red = true;
    if (gk && i.kind === 'defesa' && i.side && i.side !== side) saves++;
  }
  return { goals, yellow, red, saves };
}

export function SideRow({ p, side, tab, v, elapsed, bench, entered, left }: { p: FieldPlayer | { player: SquadPlayer; since: number; yellow: number; red: boolean; slot?: undefined }; side: 'home' | 'away'; tab: MatchTab; v: LiveView; elapsed: number; bench?: boolean; entered?: boolean; left?: boolean }) {
  const pl = p.player;
  const st = statsOf(v.feed, pl.name, side, pl.pos === 'GOL');
  const diff = side === 'home' ? v.score[0] - v.score[1] : v.score[1] - v.score[0];
  const playing = !bench || entered;
  const fit = playing ? fitnessOf(pl, p.since, elapsed) : 100;
  const note = ratingOf(pl, { ...st, yellow: st.yellow, teamDiff: diff, played: playing ? Math.max(0, Math.min(elapsed, MATCH_END) - p.since) : 0 });
  return (
    <div className={`srow ${side} ${left ? 'left' : ''} ${bench && !entered ? 'idle' : ''} ${p.red ? 'sent' : ''}`}>
      <span className="sn">{pl.number}</span>
      <span className="sname">{shortName(pl.name)}{st.goals > 0 && <i title="gols"> ⚽{st.goals > 1 ? st.goals : ''}</i>}{st.yellow > 0 && <i className="cd y" />}{p.red && <i className="cd r" />}{entered && !bench && <i className="sb in">▲</i>}{left && <i className="sb out">▼</i>}</span>
      {tab === 'cond' ? (
        <span className="cbar" title={`${fit}%`}><span className={fit > 66 ? 'g' : fit > 40 ? 'y' : 'r'} style={{ width: `${fit}%` }} /></span>
      ) : (
        <span className={`rate ${playing ? ratingTone(note) : 'none'}`}>{playing ? note.toFixed(1) : '—'}</span>
      )}
    </div>
  );
}

export function LineupTabs({ f, v, m, fields, elapsed, tab, setTab, children }: { f: Fixture; v: LiveView; m: MatchSetup; fields: { home: FieldSide; away: FieldSide }; elapsed: number; tab: MatchTab; setTab: (t: MatchTab) => void; children: { stats: React.ReactNode; feed: React.ReactNode } }) {
  const [bench, setBench] = useState(false);
  const g = useGame((s) => s.game)!;
  const home = clubById(f.home);
  const away = clubById(f.away);
  const lists = tab === 'cond' || tab === 'notas';
  const renderSide = (side: 'home' | 'away') => {
    const fs = fields[side];
    if (!bench) {
      const off = fs.out.map((id) => m.squads[side].find((x) => x.id === id)!).filter(Boolean);
      return (
        <>
          {fs.field.map((p) => <SideRow key={p.player.id} p={p} side={side} tab={tab} v={v} elapsed={elapsed} entered={p.since > 0} />)}
          {off.map((pl) => <SideRow key={`o${pl.id}`} p={{ player: pl, since: 0, yellow: 0, red: false }} side={side} tab={tab} v={v} elapsed={elapsed} left />)}
        </>
      );
    }
    const on = new Set(fs.inn);
    return fs.sheet.bench.map((pl) => <SideRow key={pl.id} p={{ player: pl, since: v.feed.find((i) => i.kind === 'substituicao' && i.inn === pl.name)?.at ?? 0, yellow: 0, red: false }} side={side} tab={tab} v={v} elapsed={elapsed} bench entered={on.has(pl.id)} />);
  };
  const plan = (side: 'home' | 'away') => {
    const id = side === 'home' ? f.home : f.away;
    const opp = side === 'home' ? f.away : f.home;
    const fs = fields[side];
    return planOf(id, g.league.strength[id] ?? 60, g.league.strength[opp] ?? 60, side === 'home', fs.sheet.formation);
  };
  return (
    <div className="mtabs">
      <div className="mtab-bar" role="tablist">
        {MATCH_TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>
      {lists && (
        <>
          <div className="mtab-sub">
            <button className={!bench ? 'on' : ''} onClick={() => setBench(false)}>Titulares</button>
            <button className={bench ? 'on' : ''} onClick={() => setBench(true)}>Banco</button>
          </div>
          <div className="mlists">
            <div className="mlist"><div className="mlist-h"><Crest clubId={f.home} size={18} /> {home.short} <em>{fields.home.sheet.formation}</em></div>{renderSide('home')}</div>
            <div className="mlist"><div className="mlist-h right"><em>{fields.away.sheet.formation}</em> {away.short} <Crest clubId={f.away} size={18} /></div>{renderSide('away')}</div>
          </div>
          {!bench && <Tip className="tiny dim center mt">▲ entrou • ▼ saiu • cartões e gols aparecem ao lado do nome.</Tip>}
        </>
      )}
      {tab === 'stats' && children.stats}
      {tab === 'lances' && children.feed}
      {tab === 'plano' && (
        <div className="mplans">
          {(['home', 'away'] as const).map((side) => {
            const p = plan(side);
            const c = side === 'home' ? home : away;
            const coach = g.league.coaches[c.id];
            return (
              <div key={side} className="mplan">
                <div className="mlist-h"><Crest clubId={c.id} size={20} /> {c.name}</div>
                <div className="tiny muted">Técnico: {coach ?? '—'}</div>
                <div className="plan-form">{p.formation}</div>
                <dl>
                  <dt>Mentalidade</dt><dd>{p.mentality}</dd>
                  <dt>Marcação</dt><dd>{p.pressing}</dd>
                  <dt>Construção</dt><dd>{p.build}</dd>
                  <dt>Amplitude</dt><dd>{p.width}</dd>
                  <dt>Capitão</dt><dd>{fields[side].sheet.starters.find((s) => s.id === fields[side].sheet.captainId)?.name ?? '—'}</dd>
                </dl>
              </div>
            );
          })}
          <Tip className="tiny dim center" style={{ gridColumn: '1 / -1' }}>O plano vem da diferença de força entre os times e do mando de campo. Quem decide o jogo é a simulação.</Tip>
        </div>
      )}
    </div>
  );
}
