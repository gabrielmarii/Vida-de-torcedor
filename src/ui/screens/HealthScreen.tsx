import { peek } from '../../engine/peek';
import { Tip } from '../tips';
import { useState } from 'react';
import { Activity, Brain, Cigarette, HeartPulse, Moon, Pill, Stethoscope } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import {
  CIG_OPTIONS, DAY_PASS, DRINK_LABEL, GYMS, MEDS, PACK_PRICE, PLANS, VISITS, WORKOUTS,
  condDef, gymById, planDef, type DrinkHabit, type GymId, type PlanId, type Specialist,
} from '../../data/health';
import {
  bmi, bmiLabel, bookVisit, buyMed, callInSick, cancelGym, cancelVisit, companyPlanOk, condName, dryMonth, ensureHealth, fitnessLabel,
  goER, gymPrice, hasRx, inGrace, joinGym, lastNight, medFree, medPrice, meditate, mentalScore, monthlyUnits, onLeave, planPrice,
  recentWorkouts, rest, setBedtime, setDrink, setPlan, setRoutine, setSmoking, sleepAvg, sleepDebt, sleepQualityNow, takeMed,
  teleconsult, upcomingVisits, visitRoutes, workout, type HealthState, type Via,
} from '../../engine/health';
import { sleep } from '../../engine/actions';
import { conflictsWithWork } from '../../engine/actions';
import { cityFoodFactor } from '../../engine/food';
import { shiftOn } from '../../engine/work';
import { DAY, WEEKDAYS_SHORT, dayKey, fmtDate, fmtDateTime, fmtTime, fromDayKey, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import type { GameState } from '../../engine/types';
import { Bar, Card, Meter, Modal, Notice, Seg, SimTag, Stat, Tabs } from '../components/ui';
import '../health.css';

const PLAN_SHORT: Record<PlanId, string> = { sus: 'SUS', basico: 'Básico', completo: 'Completo', empresa: 'Empresa' };

type Sub = 'resumo' | 'treino' | 'sono' | 'medico' | 'farmacia' | 'habitos';

/** Estado de saúde para leitura (saves antigos ganham um padrão sem mexer no jogo). */
const useHealth = (g: GameState): HealthState => g.health ?? ensureHealth(peek(g));

function useGuard() {
  const g = useGame((s) => s.game)!;
  const [confirm, setConfirm] = useState<{ label: string; fn: () => void } | null>(null);
  const guard = (label: string, minutes: number, fn: () => void) => (conflictsWithWork(g, minutes) ? setConfirm({ label, fn }) : fn());
  const modal = confirm && (
    <Modal title="Conflito com o trabalho" onClose={() => setConfirm(null)}>
      <p>"{confirm.label}" cai no horário do expediente e conta como falta. Continuar?</p>
      <div className="row"><button className="btn danger" onClick={() => { confirm.fn(); setConfirm(null); }}>Sim, ir mesmo assim</button><button className="btn" onClick={() => setConfirm(null)}>Cancelar</button></div>
    </Modal>
  );
  return { guard, modal };
}

export function HealthScreen() {
  const [sub, setSub] = useState<Sub>('resumo');
  return (
    <div className="stack">
      <Tabs value={sub} onChange={setSub} tabs={[
        { id: 'resumo', label: 'Resumo' }, { id: 'treino', label: 'Treino' }, { id: 'sono', label: 'Sono' },
        { id: 'medico', label: 'Médico' }, { id: 'farmacia', label: 'Farmácia' }, { id: 'habitos', label: 'Hábitos' },
      ]} />
      {sub === 'resumo' && <Overview go={setSub} />}
      {sub === 'treino' && <Training />}
      {sub === 'sono' && <Sleep />}
      {sub === 'medico' && <Doctor />}
      {sub === 'farmacia' && <Pharmacy />}
      {sub === 'habitos' && <Habits />}
    </div>
  );
}

// ---------- Resumo ----------

function Overview({ go }: { go: (s: Sub) => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const h = useHealth(g);
  const { guard, modal } = useGuard();
  const avg = sleepAvg(g);
  const b = bmi(h);
  const mental = mentalScore(g);
  const shift = g.job ? shiftOn(g.job, g.now) : null;
  const leaveToday = onLeave(g);
  const conds = h.conditions;
  return (
    <div className="stack">
      <section className="hl-hero">
        <div className="hl-ring" style={{ ['--v' as string]: Math.round(g.needs.health) }}>
          <span>{Math.round(g.needs.health)}</span><small>saúde</small>
        </div>
        <div className="grow stack" style={{ gap: 8 }}>
          <Meter label={`Condicionamento • ${fitnessLabel(h.fitness)}`} value={h.fitness} tone="good" />
          <Meter label="Saúde mental" value={mental} />
          <Meter label="Energia" value={g.needs.energy} />
          <Meter label="Estresse" value={g.needs.stress} tone="inverse" />
        </div>
      </section>
      <div className="grid g4 collapse">
        <Stat label="Sono (7 dias)" value={avg ? `${avg.hours.toFixed(1).replace('.', ',')}h` : '—'} sub={avg ? `qualidade ${Math.round(avg.quality)}` : 'sem registro'} />
        <Stat label="Peso" value={`${h.weight.toFixed(1).replace('.', ',')} kg`} sub={`IMC ${b.toFixed(1).replace('.', ',')} • ${bmiLabel(b).toLowerCase()}`} />
        <Stat label="Treinos (7 dias)" value={recentWorkouts(g).length} sub={gymById(h.gym)?.name ?? 'sem academia'} />
        <Stat label="Plano" value={`${planDef(h.plan).emoji} ${PLAN_SHORT[h.plan]}`} sub={inGrace(g) ? 'em carência' : h.plan === 'sus' ? 'grátis' : brl(planPrice(g, h.plan)) + '/mês'} />
      </div>

      <Card title="Como você está" icon={<HeartPulse size={18} />} aside={conds.length ? `${conds.length} ${conds.length > 1 ? 'problemas' : 'problema'}` : 'tudo bem'}>
        {!conds.length && <p className="small muted">Nenhuma doença ou lesão.</p>}
        <div className="list">
          {conds.map((c) => {
            const d = condDef(c.defId);
            const left = Math.max(0, (c.until - g.now) / DAY);
            const pct = d.kind === 'cronica' ? 100 : Math.min(100, ((g.now - c.since) / (c.until - c.since)) * 100);
            return (
              <div key={c.id} className="list-item" style={{ alignItems: 'flex-start' }}>
                <span style={{ fontSize: 26 }}>{c.diagnosed ? d.emoji : '❓'}</span>
                <div className="grow">
                  <div className="small bold">{condName(c)}</div>
                  <div className="tiny muted">{c.diagnosed ? d.desc : 'Sem diagnóstico. Um médico (ou teleconsulta) descobre o que é e passa o tratamento.'}</div>
                  {d.kind !== 'cronica' && <div className="mt"><Bar value={pct} tone="good" thin /></div>}
                  <div className="tiny dim mt">
                    {d.kind === 'cronica' ? (c.lastDose && g.now - c.lastDose < 30 * 3600000 ? 'Controlada com remédio' : 'Sem controle: tome o remédio') : `~${left < 1 ? 'menos de 1 dia' : `${Math.ceil(left)} dia${Math.ceil(left) > 1 ? 's' : ''}`} para sarar`}
                    {c.relief && c.relief > g.now ? ` • remédio fazendo efeito até ${fmtTime(c.relief)}` : ''}
                    {d.contagious ? ' • contagioso' : ''}{d.noExercise ? ' • sem treino' : ''}{d.noTravel ? ' • evite viajar' : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="row wrap mt" style={{ gap: 8 }}>
          <button className="btn sm" onClick={() => guard('Repouso', 180, () => run((s) => rest(s, 3)))}>🛌 Repousar 3h</button>
          <button className="btn sm" onClick={() => go('farmacia')}>💊 Remédios</button>
          <button className="btn sm" onClick={() => run((s) => teleconsult(s))}>📱 Teleconsulta</button>
          <button className="btn sm" onClick={() => go('medico')}>🩺 Marcar médico</button>
          {shift && g.now < shift[1] && !leaveToday && <button className="btn sm danger" onClick={() => run((s) => callInSick(s))}>📞 Avisar o chefe que está doente</button>}
        </div>
        {leaveToday && <Notice tone="good">Você está de atestado hoje. Descanse (e cuidado com fotos no estádio).</Notice>}
      </Card>

      {h.leaves.some((l) => fromDayKey(l.to) >= startOfDay(g.now) - 30 * DAY) && (
        <Card title="Atestados" icon={<span>📄</span>}>
          <div className="list">
            {h.leaves.slice().reverse().map((l, i) => (
              <div key={i} className="list-item small">
                <span className="grow"><b>{fmtDate(fromDayKey(l.from))} a {fmtDate(fromDayKey(l.to))}</b><div className="tiny muted">{l.reason}</div></span>
                <span className="chip tiny">{l.to > l.paidTo ? `INSS após ${fmtDate(fromDayKey(l.paidTo))}` : 'pago pela empresa'}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title="Histórico de saúde" icon={<Activity size={18} />}>
        {!h.log.length && <p className="small muted">Nada registrado ainda.</p>}
        <div className="list">
          {h.log.slice(0, 12).map((l, i) => (
            <div key={i} className="list-item small"><span>{l.emoji}</span><span className="grow">{l.text}</span><span className="tiny dim">{fmtDate(l.t)}</span></div>
          ))}
        </div>
      </Card>
      {modal}
    </div>
  );
}

// ---------- Treino ----------

function Training() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const h = useHealth(g);
  const { guard, modal } = useGuard();
  const gym = gymById(h.gym);
  const [rt, setRt] = useState(h.routine ?? { days: [1, 3, 5], hour: 19, workout: gym ? 'musculacao' : 'corrida' });
  const days14 = Array.from({ length: 14 }, (_, i) => startOfDay(g.now) - (13 - i) * DAY);
  const pass = Math.round(DAY_PASS * cityFoodFactor(g.location.cityId));
  return (
    <div className="stack">
      <Card title="Condicionamento" icon={<Activity size={18} />} aside={`${Math.round(h.fitness)}/100 • ${fitnessLabel(h.fitness)}`}>
        <Bar value={h.fitness} tone="good" />
        <div className="hl-days mt">
          {days14.map((d) => {
            const w = h.workouts.filter((x) => dayKey(x.t) === dayKey(d));
            return <div key={d} className={`hl-day ${w.length ? 'on' : ''}`} title={fmtDate(d)}><span>{WEEKDAYS_SHORT[new Date(d).getUTCDay()][0]}</span>{w.length ? '✓' : ''}</div>;
          })}
        </div>
        <Tip className="tiny muted mt">Sem treinar por 3 dias o condicionamento cai. Em forma: mais energia, menos estresse, sono melhor, menos lesão na pelada. 6 treinos fortes por semana sem descanso = tendinite.</Tip>
      </Card>

      <Card title="Treinar agora" icon={<span>💪</span>}>
        <div className="grid auto-sm">
          {WORKOUTS.map((w) => {
            const covered = !w.needs || (gym?.perks.includes(w.needs) ?? false);
            const mins = w.minutes + (w.needs ? 20 : 0);
            return (
              <button key={w.id} className="option-card" onClick={() => guard(w.name, mins, () => run((s) => workout(s, w.id, !covered)))}>
                <div className="bold small">{w.emoji} {w.name}</div>
                <div className="tiny muted">{mins} min • {['', 'leve', 'moderado', 'intenso'][w.intensity]} • {covered ? (w.needs ? 'no plano' : 'grátis') : `diária ${brl(pass)}`}</div>
                <div className="tiny dim">{w.desc}</div>
              </button>
            );
          })}
          <button className="option-card" onClick={() => run((s) => meditate(s))}>
            <div className="bold small">🧘 Meditar</div>
            <div className="tiny muted">15 min • grátis</div>
            <div className="tiny dim">Respiração guiada. Estresse −6.</div>
          </button>
        </div>
      </Card>

      <Card title="Academia" icon={<span>🏋️</span>} aside={<SimTag>preços simulados</SimTag>}>
        <div className="list">
          {GYMS.map((x) => (
            <div key={x.id} className="list-item">
              <span style={{ fontSize: 24 }}>{x.emoji}</span>
              <div className="grow">
                <div className="small bold">{x.name} <span className="tiny muted">• {brl(gymPrice(g, x.id), true)}/mês</span></div>
                <div className="tiny muted">{x.desc} {x.open}h–{x.close}h{x.loyalty ? ` • fidelidade ${x.loyalty} meses` : ' • sem fidelidade'}</div>
              </div>
              {h.gym === x.id ? <button className="btn sm" onClick={() => run((s) => cancelGym(s))}>Cancelar</button>
                : <button className="btn sm primary" onClick={() => run((s) => joinGym(s, x.id as GymId))}>Matricular</button>}
            </div>
          ))}
        </div>
        <Tip className="tiny dim">A mensalidade entra nas contas do mês (dia 1º, vence dia 10). Cancelar antes da fidelidade custa 1 mensalidade.</Tip>
      </Card>

      <Card title="Rotina de treino" icon={<span>🗓️</span>} aside={h.routine ? <span className="chip good tiny">ligada</span> : <span className="chip tiny">desligada</span>}>
        <div className="row wrap" style={{ gap: 6 }}>
          {WEEKDAYS_SHORT.map((d, i) => (
            <button key={d} className={`chip ${rt.days.includes(i) ? 'on' : ''}`} onClick={() => setRt({ ...rt, days: rt.days.includes(i) ? rt.days.filter((x) => x !== i) : [...rt.days, i].sort() })}>{d}</button>
          ))}
        </div>
        <div className="row wrap mt" style={{ gap: 8 }}>
          <span className="tiny muted">Horário:</span>
          <Seg options={[6, 7, 12, 18, 19, 20, 21].map((x) => ({ id: x, label: `${x}h` }))} value={rt.hour} onChange={(v) => setRt({ ...rt, hour: v })} />
        </div>
        <div className="row wrap mt" style={{ gap: 6 }}>
          {WORKOUTS.filter((w) => w.id !== 'alongamento').map((w) => <button key={w.id} className={`chip ${rt.workout === w.id ? 'on' : ''}`} onClick={() => setRt({ ...rt, workout: w.id })}>{w.emoji} {w.name}</button>)}
        </div>
        <div className="row mt">
          <button className="btn primary sm" disabled={!rt.days.length} onClick={() => run((s) => setRoutine(s, rt))}>Salvar rotina</button>
          {h.routine && <button className="btn sm" onClick={() => run((s) => setRoutine(s, null))}>Desligar</button>}
        </div>
        <Tip className="tiny dim">No horário, se estiver livre e bem, o personagem vai treinar sozinho. Doente, cansado ou ocupado, o treino é pulado.</Tip>
      </Card>
      {modal}
    </div>
  );
}

// ---------- Sono ----------

function Sleep() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const h = useHealth(g);
  const { guard, modal } = useGuard();
  const nights = h.nights.slice(-7);
  const avg = sleepAvg(g);
  const debt = sleepDebt(g);
  const now = sleepQualityNow(g);
  const last = lastNight(g);
  return (
    <div className="stack">
      <Card title="Últimas noites" icon={<Moon size={18} />} aside={avg ? `média ${avg.hours.toFixed(1).replace('.', ',')}h` : undefined}>
        {!nights.length && <p className="small muted">As noites aparecem aqui depois que você dormir.</p>}
        <div className="hl-nights">
          {nights.map((n) => (
            <div key={n.day} className="hl-night">
              <div className="hl-night-bar"><span style={{ height: `${Math.min(100, (n.hours / 10) * 100)}%`, background: n.quality >= 70 ? 'var(--good)' : n.quality >= 45 ? 'var(--warn)' : 'var(--bad)' }} /></div>
              <b className="tiny">{n.hours.toFixed(1).replace('.', ',')}h</b>
              <span className="tiny dim">{WEEKDAYS_SHORT[new Date(fromDayKey(n.day)).getUTCDay()]}</span>
            </div>
          ))}
        </div>
        <div className="grid g3 mt">
          <Stat label="Última noite" value={last ? `${last.hours.toFixed(1).replace('.', ',')}h` : '—'} sub={last ? `qualidade ${last.quality}` : ''} />
          <Stat label="Dívida de sono" value={`${debt.toFixed(1).replace('.', ',')}h`} sub="últimos 3 dias" tone={debt > 4 ? 'bad' : undefined} />
          <Stat label="Se dormir agora" value={`${Math.round(now.q)}/100`} sub={now.why.slice(0, 2).join(', ') || 'boa noite'} />
        </div>
        {debt > 4 && <Notice tone="warn">Dívida de sono alta: mais estresse, menos humor, mais chance de ficar doente e de render mal no trabalho.</Notice>}
      </Card>
      <Card title="Dormir" icon={<span>😴</span>}>
        <div className="row wrap">
          <button className="btn" onClick={() => guard('Dormir até 7h', 600, () => run((s) => sleep(s)))}>Dormir até as 7h</button>
          <button className="btn" onClick={() => guard('Cochilo', 60, () => run((s) => sleep(s, 1)))}>Cochilo de 1h</button>
          <button className="btn" disabled={!(h.meds.melatonina > 0)} onClick={() => run((s) => takeMed(s, 'melatonina'))}>🌙 Melatonina ({h.meds.melatonina ?? 0})</button>
        </div>
        <div className="row wrap mt" style={{ gap: 8 }}>
          <span className="tiny muted">Hora de deitar (rotina):</span>
          <Seg options={[{ id: -1, label: 'padrão 23h' }, { id: 21, label: '21h' }, { id: 22, label: '22h' }]} value={h.bedtime ?? -1} onChange={(v) => run((s) => setBedtime(s, v === -1 ? null : v))} />
        </div>
        <Tip className="tiny dim mt">O que melhora o sono: casa confortável, treino no dia, melatonina, estresse baixo. O que piora: álcool, cigarro, doença, fome, dormir sem hotel ou no ônibus.</Tip>
      </Card>
      {modal}
    </div>
  );
}

// ---------- Médico ----------

function Doctor() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const h = useHealth(g);
  const [sp, setSp] = useState<Specialist | null>(null);
  const appts = upcomingVisits(g);
  return (
    <div className="stack">
      <Card title="Urgência agora" icon={<span>🚑</span>}>
        <div className="grid auto-sm">
          <button className="option-card" onClick={() => run((s) => goER(s, 'sus'))}><div className="bold small">🏥 UPA (SUS)</div><div className="tiny muted">Grátis • 3 a 6h de espera</div></button>
          <button className="option-card" disabled={h.plan === 'sus'} onClick={() => run((s) => goER(s, 'plano'))}><div className="bold small">🏥 PS do plano</div><div className="tiny muted">{h.plan === 'sus' ? 'Sem plano' : `${brl(planDef(h.plan).copay * 2)} • ${planDef(h.plan).erWait[0]}–${planDef(h.plan).erWait[1]} min`}</div></button>
          <button className="option-card" onClick={() => run((s) => goER(s, 'particular'))}><div className="bold small">🏥 PS particular</div><div className="tiny muted">~{brl(480 * cityFoodFactor(g.location.cityId))} • 20–50 min</div></button>
          <button className="option-card" onClick={() => run((s) => teleconsult(s))}><div className="bold small">📱 Teleconsulta</div><div className="tiny muted">{h.plan !== 'sus' ? 'Inclusa no plano' : brl(95)} • 30 min • atestado até 3 dias</div></button>
        </div>
      </Card>

      <Card title="Marcar consulta" icon={<Stethoscope size={18} />}>
        <div className="grid auto-sm">
          {VISITS.map((v) => (
            <button key={v.id} className={`option-card ${sp === v.id ? 'on' : ''}`} onClick={() => setSp(v.id)}>
              <div className="bold small">{v.emoji} {v.name}</div>
              <div className="tiny dim">{v.desc}</div>
            </button>
          ))}
        </div>
        {sp && <Routes sp={sp} />}
      </Card>

      {appts.length > 0 && (
        <Card title="Próximas consultas" icon={<span>📅</span>}>
          <div className="list">
            {appts.map((c) => (
              <div key={c.id} className="list-item small">
                <span className="grow"><b>{c.title}</b><div className="tiny muted">{fmtDateTime(c.start)}</div></span>
                <button className="btn sm" onClick={() => run((s) => cancelVisit(s, c.id))}>Desmarcar</button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title="Plano de saúde" icon={<span>🩺</span>} aside={<SimTag>preços simulados</SimTag>}>
        <div className="list">
          {PLANS.map((p) => {
            const disabled = p.id === 'empresa' && !companyPlanOk(g);
            return (
              <div key={p.id} className="list-item" style={{ opacity: disabled ? 0.5 : 1 }}>
                <span style={{ fontSize: 24 }}>{p.emoji}</span>
                <div className="grow">
                  <div className="small bold">{p.name} <span className="tiny muted">• {p.base ? `${brl(planPrice(g, p.id), true)}/mês` : 'sem mensalidade'}{p.copay ? ` + ${brl(p.copay)} por consulta` : ''}</span></div>
                  <div className="tiny muted">{p.desc}</div>
                </div>
                {h.plan === p.id ? <span className="chip good">atual</span> : <button className="btn sm" disabled={disabled} onClick={() => run((s) => setPlan(s, p.id as PlanId))}>Escolher</button>}
              </div>
            );
          })}
        </div>
        {inGrace(g) && <Notice tone="warn">Carência até {fmtDate(h.planSince + 30 * DAY)}: consultas eletivas pelo SUS ou particular. Urgência já está coberta.</Notice>}
        <Tip className="tiny dim">Preço muda pela faixa etária. A mensalidade cai nas contas do dia 1º.</Tip>
      </Card>
    </div>
  );
}

function Routes({ sp }: { sp: Specialist }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [hour, setHour] = useState(9);
  const routes = visitRoutes(g, sp);
  const shift = g.job ? [g.job.start, g.job.end] : null;
  return (
    <div className="stack mt">
      <div className="row wrap" style={{ gap: 8 }}>
        <span className="tiny muted">Horário:</span>
        <Seg options={[7, 9, 11, 14, 16, 18].map((x) => ({ id: x, label: `${x}h` }))} value={hour} onChange={setHour} />
      </div>
      {shift && hour >= shift[0] && hour < shift[1] && <Tip as="div" className="tiny muted">No horário do expediente: a declaração de comparecimento abona as horas.</Tip>}
      <div className="list">
        {routes.map((r) => (
          <div key={r.via} className="list-item">
            <div className="grow">
              <div className="small bold">{r.label} <span className="tiny muted">• {r.price ? brl(r.price) : 'grátis'}</span></div>
              <div className="tiny muted">{r.note} • {r.days === 0 ? 'hoje' : `em ${r.days} dia${r.days > 1 ? 's' : ''} (${fmtDate(startOfDay(g.now) + r.days * DAY)})`}</div>
            </div>
            <button className="btn sm primary" disabled={!r.ok} onClick={() => run((s) => bookVisit(s, sp, r.via as Via, hour))}>Marcar</button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Farmácia ----------

function Pharmacy() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const h = useHealth(g);
  const treats = new Set(h.conditions.filter((c) => c.diagnosed).map((c) => c.defId));
  return (
    <div className="stack">
      <Card title="Farmácia" icon={<Pill size={18} />} aside={<SimTag>preços simulados</SimTag>}>
        <div className="list">
          {MEDS.map((m) => {
            const stock = h.meds[m.id] ?? 0;
            const rx = !m.rx || hasRx(g, m.id);
            const useful = m.treats.some((t) => treats.has(t));
            const free = medFree(g, m.id);
            return (
              <div key={m.id} className="list-item" style={{ alignItems: 'flex-start' }}>
                <span style={{ fontSize: 22 }}>{m.emoji}</span>
                <div className="grow">
                  <div className="small bold">{m.name} {useful && <span className="chip good tiny">indicado</span>} {m.rx && <span className={`chip tiny ${rx ? 'gold' : ''}`}>{rx ? 'receita ok' : 'precisa de receita'}</span>}</div>
                  <div className="tiny muted">{m.desc}</div>
                  <div className="tiny dim">Em casa: {stock} dose{stock === 1 ? '' : 's'} • caixa com {m.doses}</div>
                </div>
                <div className="col" style={{ gap: 6 }}>
                  <button className="btn sm primary" disabled={!rx || !!g.location.transit} onClick={() => run((s) => buyMed(s, m.id))}>{free ? 'Grátis' : brl(medPrice(g, m.id), true)}</button>
                  <button className="btn sm" disabled={!stock} onClick={() => run((s) => takeMed(s, m.id))}>Tomar</button>
                </div>
              </div>
            );
          })}
        </div>
        <Tip className="tiny dim">Remédios com receita (antibiótico, antidepressivo, pressão) são tomados sozinhos 1x por dia se estiverem em casa. Anti-inflamatório na dengue piora o quadro.</Tip>
      </Card>
    </div>
  );
}

// ---------- Hábitos ----------

function Habits() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const h = useHealth(g);
  const units = monthlyUnits(h, g.now);
  const dry = h.dryUntil && h.dryUntil > g.now;
  return (
    <div className="stack">
      <Card title="Bebida" icon={<span>🍺</span>} aside={`${units} doses em 4 semanas`}>
        <Seg options={(['nao', 'social', 'frequente'] as DrinkHabit[]).map((d) => ({ id: d, label: DRINK_LABEL[d] }))} value={h.drink} onChange={(d) => run((s) => setDrink(s, d))} />
        <Bar value={units} max={100} tone="inverse" />
        <Tip className="tiny muted mt">Bebe no bar, churrasco, jogo no estádio ou no bar (e em casa, se for frequente). Muito álcool: ressaca no dia seguinte, sono pior, peso, pressão alta e rendimento ruim no trabalho. Acima de 70 doses no mês a saúde cai sem parar.</Tip>
        <div className="row mt">
          {dry ? <span className="chip good">🏅 Mês sem álcool até {fmtDate(h.dryUntil!)}</span>
            : <button className="btn sm" disabled={h.drink === 'nao'} onClick={() => run((s) => dryMonth(s))}>Começar mês sem álcool</button>}
        </div>
      </Card>
      <Card title="Cigarro" icon={<Cigarette size={18} />} aside={h.cigs ? `${h.cigs}/dia • ${brl((h.cigs / 20) * PACK_PRICE * 30)}/mês` : h.quitSince ? `sem fumar há ${Math.floor((g.now - h.quitSince) / DAY)} dias` : 'não fuma'}>
        <Seg options={CIG_OPTIONS.map((c) => ({ id: c, label: c ? `${c}/dia` : 'Não fumo' }))} value={h.cigs} onChange={(c) => run((s) => setSmoking(s, c))} />
        <Tip className="tiny muted mt">Opcional. Fumar alivia o estresse na hora, mas derruba saúde, fôlego (limite de condicionamento) e sono, aumenta gripe e pressão alta e custa todo dia. Parar dá 1 a 2 semanas de abstinência (adesivo ajuda) e risco de recaída quando o estresse sobe.</Tip>
      </Card>
      <Card title="Cabeça" icon={<Brain size={18} />} aside={`saúde mental ${mentalScore(g)}`}>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn sm" onClick={() => run((s) => meditate(s))}>🧘 Meditar 15 min</button>
        </div>
        <Tip className="tiny muted mt">Mais de 5 dias seguidos com estresse acima de 75 viram alerta; passando de 8, pode virar esgotamento (afastamento pelo psiquiatra). Tristeza e estresse juntos por dias abrem espaço para crise de ansiedade. Psicólogo toda semana, folga, treino e sono seguram.</Tip>
      </Card>
    </div>
  );
}

