// Dia de jogo completo: card na tela inicial, planejador do dia, mini-mapa
// animado do caminho até o estádio e diários dos dias de jogo.
import { forecastDay, gearTip } from '../../engine/climate';
import { backdropIdFor } from '../../data/compBackdrop';
import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { clubById } from '../../data/clubs';
import { URBAN_MODES } from '../../data/companies';
import { venueOf } from '../../engine/world';
import { DAY, fmtTime, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import { shiftOn, requestDayOff } from '../../engine/work';
import { urbanCost, STADIUM_BASE_MIN } from '../../engine/travel';
import {
  DRINKS, FOODS, MEETUPS, RITUALS, climaLabel, climaOf, costEstimate, defaultPlan, matchDayFixture, planOf, queueEstimate, routeEmoji,
  routeProgress, savePlan, schedule, shirtLuck, shirtsOwned, type MatchDayPlan, type MatchDiary, type MdStage, type MdWatch,
} from '../../engine/matchDay';
import type { Fixture, UrbanMode } from '../../engine/types';
import { Card, Crest, Modal, Notice, PeoplePicker, Seg } from './ui';
import './matchday.css';

const STAGES: { id: MdStage[]; label: string; emoji: string }[] = [
  { id: ['ritual'], label: 'Ritual', emoji: '⏰' },
  { id: ['caminho', 'encontro'], label: 'Caminho', emoji: '🚶' },
  { id: ['fila'], label: 'Portão', emoji: '🎫' },
  { id: ['arquibancada', 'jogo'], label: 'Jogo', emoji: '⚽' },
  { id: ['pos', 'volta'], label: 'Pós-jogo', emoji: '🍻' },
  { id: ['casa', 'fim'], label: 'Dia seguinte', emoji: '🛏️' },
];

const stageIdx = (st: MdStage) => (st === 'plano' ? -1 : STAGES.findIndex((x) => x.id.includes(st)));

/** Card "Dia de jogo" na tela inicial (aparece até 3 dias antes e no dia seguinte). */
export function MatchDayCard() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const [open, setOpen] = useState<'plano' | 'diario' | null>(null);
  const f = matchDayFixture(g);
  const diaries = g.matchDay?.diaries ?? [];
  if (!f) return diaries.length ? <DiaryButton /> : null;
  const p = planOf(g, f.id);
  const plan = p ?? defaultPlan(g, f);
  // antes de o dia começar, o cartão Próximo Jogo já traz o jogo e o "Meu plano"
  if (plan.stage === 'plano' && !f.played) return diaries.length ? <DiaryButton /> : null;
  const idx = stageIdx(plan.stage);
  const today = startOfDay(f.kickoff) === startOfDay(g.now);
  const rows = schedule(g, f, plan);
  const nextRow = rows.find((r) => r.t > g.now && r.key !== 'trabalho');
  const clash = rows.find((r) => r.key === 'trabalho' && r.tone === 'bad');
  if (f.played) {
    // Depois do apito final: resumo de uma linha, sem etapas nem linha do tempo repetida.
    const last = plan.log[plan.log.length - 1];
    return (
      <Card className="md-card md-compact" title="Dia de jogo" icon={<CalendarClock size={20} />} aside={<span className="chip">{fmtWeekdayDate(f.kickoff)}</span>}>
        <div className="md-head">
          <Crest clubId={f.home} size={28} />
          <div className="grow">
            <div className="bold">{clubById(f.home).short} {f.hg} x {f.ag} {clubById(f.away).short}</div>
            {last && <div className="tiny muted">{last.emoji} {last.text}</div>}
          </div>
          <Crest clubId={f.away} size={28} />
        </div>
        {diaries.length > 0 && <div className="row wrap mt"><button className="btn" onClick={() => setOpen('diario')}>📚 Diários ({diaries.length})</button></div>}
        {open === 'diario' && <DiariesModal onClose={() => setOpen(null)} />}
      </Card>
    );
  }
  const showMap = plan.watch === 'estadio' && ['caminho', 'encontro', 'fila', 'arquibancada', 'jogo', 'volta'].includes(plan.stage);
  return (
    <Card className="md-card" title={today ? 'Hoje é dia de jogo!' : 'Dia de jogo'} icon={<CalendarClock size={20} />} aside={<span className="chip">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)}</span>}>
      <div className="md-head">
        <Crest clubId={f.home} size={36} />
        <div className="grow">
          <div className="bold">{clubById(f.home).short} x {clubById(f.away).short}</div>
          <div className="tiny muted">{plan.watch === 'estadio' ? `🏟️ ${venueOf(f).stadium}` : plan.watch === 'bar' ? '🍻 No bar com a galera' : '📺 Em casa'}{plan.watch === 'estadio' && <> • Clima previsto: {climaLabel(climaOf(g, f))} • {(() => { const fc = forecastDay(venueOf(f).cityId, g.now, f.kickoff); return `${fc.icon} ${fc.max}° (${fc.rainPct}% chuva)`; })()} • {gearTip(venueOf(f).cityId, f.kickoff)}</>}</div>
        </div>
        <Crest clubId={f.away} size={36} />
      </div>
      <div className="row wrap md-actions">
        {(plan.stage === 'plano' || plan.stage === 'ritual') && !f.played && <button className="btn primary" onClick={() => setOpen('plano')}>🚶 Ir ao jogo</button>}
        {plan.stage !== 'plano' && plan.stage !== 'ritual' && <button className="btn" onClick={() => setOpen('plano')}>📖 Linha do tempo</button>}
        {diaries.length > 0 && <button className="btn" onClick={() => setOpen('diario')}>📚 Diários ({diaries.length})</button>}
        <button className="btn" onClick={() => nav.go('perfil', 'antesdepois')}>🍖 Antes e depois</button>
      </div>
      <div className="md-stages">
        {STAGES.map((s, i) => (
          <div key={s.label} className={`md-stage ${i < idx ? 'done' : i === idx ? 'now' : ''}`}><span>{s.emoji}</span><em>{s.label}</em></div>
        ))}
      </div>
      {showMap && <RouteMap f={f} p={plan} />}
      {plan.log.length > 0 ? (
        <div className="md-log">
          {plan.log.slice(-3).reverse().map((l, i) => <LogRow key={i} l={l} />)}
        </div>
      ) : nextRow ? (
        <div className="small muted mt">Próximo: {nextRow.emoji} {nextRow.label} às {fmtTime(nextRow.t)}</div>
      ) : null}
      {clash && plan.stage === 'plano' && <Notice tone="warn">💼 {clash.detail}</Notice>}
      {open === 'plano' && <MatchDayPlanner f={f} onClose={() => setOpen(null)} />}
      {open === 'diario' && <DiariesModal onClose={() => setOpen(null)} />}
    </Card>
  );
}

function DiaryButton() {
  const [open, setOpen] = useState(false);
  const n = useGame((s) => s.game?.matchDay?.diaries.length ?? 0);
  return (
    <>
      <button className="btn block md-diary-btn" onClick={() => setOpen(true)}>📚 Diários dos dias de jogo ({n})</button>
      {open && <DiariesModal onClose={() => setOpen(false)} />}
    </>
  );
}

function LogRow({ l }: { l: { t: number; emoji: string; title: string; text: string; tone?: string } }) {
  return (
    <div className={`md-row ${l.tone ?? ''}`}>
      <span className="md-time">{fmtTime(l.t)}</span>
      <span className="md-emoji">{l.emoji}</span>
      <div className="grow"><div className="small bold">{l.title}</div><div className="tiny muted">{l.text}</div></div>
    </div>
  );
}

/** Mini-mapa animado: casa → encontro → portão → estádio. */
export function RouteMap({ f, p }: { f: Fixture; p: MatchDayPlan }) {
  const g = useGame((s) => s.game)!;
  const rp = routeProgress(g, p, f);
  const W = 320, H = 70, pad = 24;
  const xOf = (v: number) => pad + v * (W - pad * 2);
  const yOf = (v: number) => H / 2 + Math.sin(v * Math.PI * 2) * 10;
  const path = Array.from({ length: 41 }, (_, i) => { const v = i / 40; return `${i ? 'L' : 'M'}${xOf(v).toFixed(1)},${yOf(v).toFixed(1)}`; }).join(' ');
  const done = Array.from({ length: 41 }, (_, i) => { const v = (i / 40) * rp.pos; return `${i ? 'L' : 'M'}${xOf(v).toFixed(1)},${yOf(v).toFixed(1)}`; }).join(' ');
  const mover = p.stage === 'volta' ? '🏠' : routeEmoji(p.meetup === 'torcida' && p.stage === 'fila' ? 'a-pe' : p.route);
  return (
    <div className="md-map">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Caminho até o estádio">
        <path d={path} className="md-road" />
        <path d={done} className="md-road-done" />
        {rp.pts.map((pt, i) => {
          const v = i / (rp.pts.length - 1);
          return (
            <g key={pt.key} transform={`translate(${xOf(v)},${yOf(v)})`}>
              <circle r="11" className={`md-pin ${v <= rp.pos + 0.001 ? 'on' : ''}`} />
              <text textAnchor="middle" dy="4" fontSize="12">{pt.emoji}</text>
              <text textAnchor="middle" dy="26" className="md-pin-label">{pt.label.length > 14 ? pt.label.slice(0, 13) + '…' : pt.label}</text>
            </g>
          );
        })}
        <g transform={`translate(${xOf(rp.pos)},${yOf(rp.pos) - 16})`} className={rp.moving ? 'md-mover moving' : 'md-mover'}>
          <text textAnchor="middle" fontSize="16">{mover}</text>
        </g>
      </svg>
    </div>
  );
}

/** Planejador do dia de jogo (antes) e linha do tempo (durante/depois). */
export function MatchDayPlanner({ f, onClose }: { f: Fixture; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const existing = planOf(g, f.id);
  const [d, setD] = useState<MatchDayPlan>(() => ({ ...(existing ?? defaultPlan(g, f)) }));
  const started = !!existing && existing.stage !== 'plano' && existing.stage !== 'ritual';
  const ticket = g.tickets.find((t) => t.fixtureId === f.id && t.status !== 'perdido');
  const shirts = shirtsOwned(g);
  const set = (patch: Partial<MatchDayPlan>) => setD((x) => ({ ...x, ...patch }));
  const toggleRitual = (id: MatchDayPlan['rituals'][number]) => set({ rituals: d.rituals.includes(id) ? d.rituals.filter((r) => r !== id) : [...d.rituals, id] });
  const rows = schedule(g, f, d);
  const cost = costEstimate(g, f, d);
  const day = startOfDay(f.kickoff);
  const shiftToday = g.job ? shiftOn(g.job, day) : null;
  const shiftNext = g.job ? shiftOn(g.job, day + DAY) : null;
  const torcidaOk = !!g.torcida && f.home === g.character.clubId;
  const save = () => { if (run((s) => savePlan(s, f.id, d))) onClose(); };

  if (started && existing) {
    return (
      <Modal title={<span>📖 Dia de jogo • {clubById(f.home).short} x {clubById(f.away).short}</span>} onClose={onClose} wide backdrop={backdropIdFor(f)}>
        {existing.watch === 'estadio' && <RouteMap f={f} p={existing} />}
        <div className="md-log full">
          {existing.log.map((l, i) => <LogRow key={i} l={l} />)}
        </div>
        <div className="row between mt small muted"><span>Gasto até agora: <b className="gold">{brl(existing.spent)}</b></span><span>🍺 {existing.drinks}</span>{existing.clima !== undefined && <span>Clima: {climaLabel(existing.clima)}</span>}</div>
      </Modal>
    );
  }

  return (
    <Modal title={<span>🗓️ Planejar o dia de jogo</span>} onClose={onClose} wide>
      <div className="md-plan">
        <section>
          <h4>Onde ver o jogo</h4>
          <Seg<MdWatch> value={d.watch} onChange={(w) => set({ watch: w, meetup: w === 'estadio' ? d.meetup : d.meetup === 'portao' || d.meetup === 'torcida' ? 'nenhum' : d.meetup })} options={[
            { id: 'estadio', label: '🏟️ Estádio' }, { id: 'bar', label: '🍻 Bar' }, { id: 'casa', label: '📺 Casa' },
          ]} />
          {d.watch === 'estadio' && !ticket && <Notice tone="warn">Sem ingresso. <button className="btn sm" onClick={() => { onClose(); go('time', 'ingressos', { fixture: f.id }); }}>Comprar</button></Notice>}
        </section>

        <section>
          <h4>Ritual da manhã</h4>
          <div className="md-shirts">
            {shirts.length === 0 && <span className="small muted">Nenhuma camisa do time. <button className="btn sm" onClick={() => { onClose(); go('compras'); }}>Ir à loja</button></span>}
            {shirts.map((it) => {
              const l = shirtLuck(g, it.id);
              return (
                <button key={it.id} className={`md-shirt ${d.shirtId === it.id ? 'on' : ''}`} onClick={() => set({ shirtId: d.shirtId === it.id ? null : it.id, rituals: d.shirtId === it.id ? d.rituals.filter((r) => r !== 'camisa') : [...new Set([...d.rituals, 'camisa' as const])] })}>
                  <span>👕</span><b className="ellipsis">{it.name}</b><em className={l.tone}>{l.label}</em>
                </button>
              );
            })}
          </div>
          <div className="row wrap mt" style={{ gap: 6 }}>
            {RITUALS.filter((r) => r.id !== 'camisa').map((r) => (
              <button key={r.id} className={`chip ${d.rituals.includes(r.id) ? 'on' : ''}`} title={r.desc} onClick={() => toggleRitual(r.id)}>{r.emoji} {r.name}</button>
            ))}
          </div>
        </section>

        {d.watch !== 'casa' && (
          <section>
            <h4>Encontro com a galera</h4>
            <div className="md-options">
              {MEETUPS.filter((m) => (d.watch === 'estadio' || (m.id !== 'portao' && m.id !== 'torcida')) && (m.id !== 'torcida' || torcidaOk)).map((m) => (
                <button key={m.id} className={`md-opt ${d.meetup === m.id ? 'on' : ''}`} onClick={() => set({ meetup: m.id })}>
                  <span>{m.emoji}</span><b>{m.name}</b><em>{m.desc}</em>
                </button>
              ))}
            </div>
            {d.meetup !== 'nenhum' && d.meetup !== 'torcida' && <div className="mt"><div className="tiny muted" style={{ marginBottom: 6 }}>Quem vai junto</div><PeoplePicker value={d.withIds} onChange={(v) => set({ withIds: v })} /></div>}
            {(d.meetup === 'bar' || d.meetup === 'churrasco' || d.meetup === 'torcida') && (
              <label className="md-range"><span>Encontro <b>{Math.floor(d.meetMin / 60)}h{String(d.meetMin % 60).padStart(2, '0')}</b> antes do jogo</span>
                <input type="range" min={90} max={360} step={15} value={d.meetMin} onChange={(e) => set({ meetMin: Number(e.target.value) })} />
              </label>
            )}
            <div className="tiny muted mt" style={{ marginBottom: 6 }}>Bebida</div>
            <Seg<number> value={d.drinkLevel} onChange={(v) => set({ drinkLevel: v as MatchDayPlan['drinkLevel'] })} options={DRINKS.map((x, i) => ({ id: i, label: x }))} />
            {d.drinkLevel >= 2 && <div className="tiny" style={{ color: 'var(--warn)', marginTop: 6 }}>⚠️ Mais cerveja = mais festa hoje e ressaca amanhã{shiftNext ? ' (você trabalha no dia seguinte)' : ''}.</div>}
          </section>
        )}

        {d.watch === 'estadio' && (
          <section>
            <h4>Caminho até o estádio</h4>
            <div className="md-options routes">
              {URBAN_MODES.filter((u) => u.id !== 'carro' || g.car).map((u) => {
                const c = urbanCost(u.id as UrbanMode, STADIUM_BASE_MIN);
                return (
                  <button key={u.id} className={`md-opt ${d.route === u.id ? 'on' : ''}`} onClick={() => set({ route: u.id as UrbanMode })}>
                    <span>{routeEmoji(u.id as UrbanMode)}</span><b>{u.name.replace(' (+ estacionamento)', '')}</b><em>~{c.minutes} min • {c.price ? brl(c.price) : 'grátis'}</em>
                  </button>
                );
              })}
            </div>
            <label className="md-range"><span>Chegar no portão <b>{d.gateMin} min</b> antes (fila prevista: ~{queueEstimate(g, f, d.gateMin)} min)</span>
              <input type="range" min={15} max={150} step={5} value={d.gateMin} onChange={(e) => set({ gateMin: Number(e.target.value) })} />
            </label>
            <div className="tiny muted mt" style={{ marginBottom: 6 }}>Comida</div>
            <Seg value={d.food} onChange={(v) => set({ food: v })} options={FOODS.map((x) => ({ id: x.id, label: `${x.emoji} ${x.name}` }))} />
          </section>
        )}

        <section>
          <h4>Agenda do dia</h4>
          <div className="md-sched">
            {rows.map((r, i) => (
              <div key={i} className={`md-row ${r.tone ?? ''}`}><span className="md-time">{fmtTime(r.t)}</span><span className="md-emoji">{r.emoji}</span><div className="grow"><div className="small bold">{r.label}</div>{r.detail && <div className="tiny muted">{r.detail}</div>}</div></div>
            ))}
          </div>
          {(shiftToday || shiftNext) && (
            <div className="row wrap mt" style={{ gap: 6 }}>
              {shiftToday && <button className="btn sm" onClick={() => run((s) => requestDayOff(s, day))}>💼 Pedir folga no dia do jogo</button>}
              {shiftNext && <button className="btn sm" onClick={() => run((s) => requestDayOff(s, day + DAY))}>🛌 Pedir folga no dia seguinte</button>}
            </div>
          )}
        </section>

        <div className="md-cost">
          <div><span className="tiny muted">Gasto estimado</span><b className="gold">{brl(cost.total)}</b></div>
          <div className="tiny muted">🚇 {brl(cost.urban)} • 🍺 {brl(cost.drinks)} • 🍻 {brl(cost.meet)} • 🍢 {brl(cost.food)}</div>
        </div>
        <button className="btn primary block" onClick={save}>Salvar plano</button>
      </div>
    </Modal>
  );
}

export function DiariesModal({ onClose }: { onClose: () => void }) {
  const list = useGame((s) => s.game?.matchDay?.diaries ?? []);
  const [sel, setSel] = useState<MatchDiary | null>(null);
  return (
    <Modal title={sel ? <span>📖 {sel.score}</span> : <span>📚 Diários dos dias de jogo</span>} onClose={sel ? () => setSel(null) : onClose} wide>
      {sel ? (
        <>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className={`chip ${sel.result === 'V' ? 'good' : sel.result === 'D' ? 'bad' : ''}`}>{sel.result === 'V' ? 'Vitória' : sel.result === 'D' ? 'Derrota' : sel.result === 'E' ? 'Empate' : '—'}</span>
            <span className="chip">{sel.how === 'estadio' ? '🏟️ Estádio' : sel.how === 'bar' ? '🍻 Bar' : sel.how === 'tv' ? '📺 TV' : '📱 Celular'}</span>
            {sel.clima !== undefined && <span className="chip">{climaLabel(sel.clima)}</span>}
            <span className="chip gold">{brl(sel.spent)}</span>
            <span className="chip">🍺 {sel.drinks}</span>
            <span className="chip">{sel.mood}</span>
          </div>
          <div className="md-log full mt">{sel.log.map((l, i) => <LogRow key={i} l={l} />)}</div>
          <button className="btn block mt" onClick={() => setSel(null)}>Voltar</button>
        </>
      ) : (
        <div className="list">
          {list.length === 0 && <span className="muted small">Nenhum dia de jogo registrado ainda.</span>}
          {list.map((d) => (
            <button key={d.fixtureId + d.t} className="list-item md-diary" onClick={() => setSel(d)}>
              <span className="md-emoji">{d.result === 'V' ? '🎉' : d.result === 'D' ? '😞' : '😐'}</span>
              <div className="grow" style={{ textAlign: 'left' }}>
                <div className="bold small">{d.score}</div>
                <div className="tiny muted">{fmtWeekdayDate(d.t)} • {d.how === 'estadio' ? 'Estádio' : d.how === 'bar' ? 'Bar' : d.how === 'tv' ? 'TV' : 'Celular'} • {d.mood} • {brl(d.spent)}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
