import { useState } from 'react';
import { Briefcase, GraduationCap, Store, TrendingUp, Trophy } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { WorkLogCard } from './LifePlan';
import { useNav } from '../nav';
import { BUSINESSES, COURSES, EDU_NAMES, jobDef } from '../../data/jobs';
import { WEEKDAYS_SHORT, DAY, dayKey, fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { INTERVIEW, askPromotion, askRaise, careerInfo, eduOk, finishInterview, fmtHours, hourlyRate, matchClashes, openBusiness, quitJob, requestDayOff, requestVacation, scheduleOvertime, sellBusiness, severance, shiftHours, vacationLeft } from '../../engine/work';
import { dropCourse, enroll, study, workOnBusiness } from '../../engine/actions';
import { lifeView } from '../../engine/life';
import { IncomeScreen } from './Income';
import { FlexCard, ModeCard, ReviewCard } from './WorkFlex';
import { MODE_EMOJI, MODE_NAME } from '../../data/jobs';
import { isFlex, isRemote, modeOf, monthlyHours } from '../../engine/work';
import { levelName } from '../../engine/workFlex';
import { Bar, Card, Empty, Meter, Modal, Stat, Tabs } from '../components/ui';

type Sub = 'emprego' | 'vagas' | 'estudos' | 'negocio' | 'renda';

export function WorkScreen() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'emprego');
  return (
    <div className="stack">
      <h2 className="page-title">Trabalho e carreira</h2>
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'emprego', label: 'Meu emprego' }, { id: 'vagas', label: 'Vagas' }, { id: 'estudos', label: 'Estudos' }, { id: 'negocio', label: 'Negócio próprio' }, { id: 'renda', label: 'Renda extra' }]} />
      {sub === 'emprego' && <><MyJob onSearch={() => setSub('vagas')} /><WorkLogCard /></>}
      {sub === 'vagas' && <Offers />}
      {sub === 'estudos' && <Studies />}
      {sub === 'negocio' && <Business />}
      {sub === 'renda' && <IncomeScreen />}
    </div>
  );
}

function MyJob({ onSearch }: { onSearch: () => void }) {
  const g = useGame((s) => s.game)!;
  const act = useGame((s) => s.act);
  const run = useGame((s) => s.run);
  const j = g.job;
  const [day, setDay] = useState(dayKey(g.now + DAY));
  const [hours, setHours] = useState(2);
  const [bank, setBank] = useState(false);
  const [vacDays, setVacDays] = useState(10);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const dayTs = Date.parse(day + 'T12:00:00Z');
  if (!j) {
    return (
      <Card title="Desempregado" icon={<Briefcase size={20} />}>
        <p className="muted">Sem salário, contas e viagens ficam comprometidas. Procure uma vaga ou abra um negócio.</p>
        <button className="btn primary" onClick={onSearch}>Procurar emprego</button>
        {g.jobHistory.length > 0 && <JobHistory />}
      </Card>
    );
  }
  const def = jobDef(j.defId);
  return (
    <div className="stack">
      <Card title={j.title} icon={<Briefcase size={20} />} aside={j.company}>
        <div className="grid g4">
          <Stat label="Salário" value={brl(j.salary)} tone="gold" sub={`${brl(hourlyRate(j), true)}/h`} />
          <Stat label={isRemote(j) ? 'Horário' : 'Escala'} value={isRemote(j) ? 'Livre' : `${j.start}h–${j.end}h`} sub={isRemote(j) ? `meta ${monthlyHours(j)}h/mês` : j.days.map((d) => WEEKDAYS_SHORT[d]).join(' ')} />
          <Stat label="A receber" value={brl(g.finance.pendingSalary)} sub="pago todo dia 5" />
          <Stat label="Banco de horas" value={fmtHours(j.hourBank ?? 0)} sub={`folga paga a cada ${shiftHours(j)}h`} />
        </div>
        <div className="grid g2 collapse mt">
          <Meter label="Desempenho" value={j.performance} />
          <div className="col" style={{ gap: 5 }}>
            <div className="row between small"><span>Faltas (30 dias)</span><b className={j.absences.length >= 2 ? 'bad' : ''}>{j.absences.length}/3</b></div>
            <Bar value={j.absences.length} max={3} tone="inverse" thin />
          </div>
        </div>
        <p className="tiny dim">Setor: {def.sector} • {MODE_EMOJI[modeOf(j)]} {MODE_NAME[modeOf(j)]} • nível {levelName(j)} • {isFlex(j) ? `${monthlyHours(j)}h por mês` : `${shiftHours(j)}h por dia`} • desde {fmtDate(j.hiredAt)}{def.promotesTo ? ` • próxima promoção: ${jobDef(def.promotesTo).title}` : ''}. </p>
        {!!def.perks?.length && <p className="tiny dim">🎁 Benefícios: {def.perks.join(', ')}.{def.vr ? ` Vale-refeição de ${brl(def.vr)} cai junto do salário.` : ''}</p>}
        <p className="tiny dim">Regras: falta sem atestado desconta o dia e o DSR; 2 faltas em 30 dias = advertência, 3 = justa causa. Consulta marcada no horário vira atestado. Feriados, férias e folgas do banco de horas são pagos. 13º em 30/11 e 20/12. Rescisão se demitido sem justa causa hoje: {brl(severance(j, g.now).total)}.</p>
      </Card>

      <FlexCard />
      <ReviewCard />
      <ModeCard />
      <Career />
      <Clashes />

      <Card title="Ações">
        <div className="stack">
          <div className="grid g2 collapse">
            <div className="field"><label>Dia</label><input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} /></div>
            <div className="field"><label>Horas extras</label><select className="input" value={hours} onChange={(e) => setHours(Number(e.target.value))}>{[1, 2, 3, 4].map((h) => <option key={h} value={h}>{h}h</option>)}</select></div>
          </div>
          <div className="row wrap small">
            <span className="muted">Hora extra vira:</span>
            <button className={`btn sm ${!bank ? 'primary' : ''}`} onClick={() => setBank(false)}>💵 Dinheiro (+50%)</button>
            <button className={`btn sm ${bank ? 'primary' : ''}`} onClick={() => setBank(true)}>🏦 Banco de horas</button>
          </div>
          <div className="row wrap">
            <button className="btn" onClick={() => run((s) => requestDayOff(s, dayTs))}>🙏 Pedir folga no dia</button>
            <button className="btn" onClick={() => run((s) => scheduleOvertime(s, dayTs, hours, bank))}>⏱️ Agendar hora extra</button>
            <button className="btn" onClick={() => run((s) => askRaise(s))}>💸 Pedir aumento</button>
          </div>
          <hr className="sep" />
          <div className="row wrap">
            <select className="input" style={{ width: 'auto' }} value={vacDays} onChange={(e) => setVacDays(Number(e.target.value))}>{[5, 10, 15, 20, 30].map((d) => <option key={d} value={d}>{d} dias</option>)}</select>
            <button className="btn" onClick={() => run((s) => requestVacation(s, dayTs, vacDays))}>🏖️ Pedir férias a partir do dia</button>
            <span className="tiny muted">{vacationLeft(g)} dias disponíveis • 1/3 extra pago na aprovação</span>
            {j.vacation && <span className="chip good">Férias: {j.vacation.from.split('-').reverse().join('/')} a {j.vacation.to.split('-').reverse().join('/')}</span>}
          </div>
          {j.dayOffs.length > 0 && <div className="small muted">Folgas aprovadas: {j.dayOffs.slice(-6).map((d) => d.split('-').reverse().slice(0, 2).join('/')).join(', ')}</div>}
          {j.overtime.filter((o) => o.day >= dayKey(g.now)).length > 0 && <div className="small muted">Horas extras: {j.overtime.filter((o) => o.day >= dayKey(g.now)).map((o) => `${o.day.split('-').reverse().slice(0, 2).join('/')} (${o.hours}h)`).join(', ')}</div>}
          <hr className="sep" />
          {confirmQuit ? (
            <div className="row wrap"><span className="small">Tem certeza? Você perde o salário.</span><button className="btn danger" onClick={() => { act((s) => quitJob(s)); setConfirmQuit(false); }}>Sim, pedir demissão</button><button className="btn" onClick={() => setConfirmQuit(false)}>Cancelar</button></div>
          ) : <button className="btn danger" onClick={() => setConfirmQuit(true)}>Pedir demissão</button>}
        </div>
      </Card>
      {g.jobHistory.length > 0 && <Card title="Histórico profissional"><JobHistory /></Card>}
    </div>
  );
}

function Career() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = careerInfo(g);
  if (!c) {
    return (
      <Card title="Plano de carreira" icon={<TrendingUp size={20} />}>
        <p className="small muted">Seu cargo é o topo desta trilha. Para crescer, estude e procure vagas melhores na aba Vagas.</p>
      </Card>
    );
  }
  return (
    <Card title="Plano de carreira" icon={<TrendingUp size={20} />} aside={c.ready ? 'pronto para promoção' : 'em evolução'}>
      <div className="small">Próximo cargo: <b>{c.next.title}</b> <span className="muted">• a partir de {brl(Math.max(Math.round(g.job!.salary * 1.2 / 10) * 10, c.next.salary))}</span></div>
      <div className="list mt">
        {c.checks.map((x) => (
          <div key={x.label} className="list-item small"><span>{x.ok ? '✅' : '⬜'}</span><span className="grow">{x.label}</span><span className={x.ok ? 'good' : 'muted'}>{x.detail}</span></div>
        ))}
      </div>
      {c.ladder.length > 1 && <div className="tiny muted mt">Trilha: {[g.job!.title, ...c.ladder.map((l) => l.title)].join(' → ')}</div>}
      <div className="row wrap mt">
        <button className="btn primary" disabled={!c.canAsk} onClick={() => run((s) => askPromotion(s))}>🎯 Pedir promoção</button>
        <span className="tiny muted">{!c.canAsk ? `Nova conversa em ${c.askIn} dia(s).` : c.ready ? `Chance estimada: ${Math.round(c.chance * 100)}%. Também pode vir sozinha.` : 'Cumpra todos os requisitos para pedir.'}</span>
      </div>
    </Card>
  );
}

function Clashes() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const list = matchClashes(g, 21).slice(0, 6);
  return (
    <Card title="Jogos x expediente" icon={<Trophy size={20} />} aside="próximas 3 semanas">
      {list.length === 0 && <Empty>Nenhum jogo do seu time bate com o expediente nas próximas 3 semanas.</Empty>}
      <div className="list">
        {list.map((c) => (
          <div key={c.fixture.id} className="list-item">
            <div className="grow">
              <div className="bold small">{c.label}</div>
              <div className="tiny muted">Expediente de {WEEKDAYS_SHORT[new Date(c.shiftDay).getUTCDay()]} {fmtDate(c.shiftDay)} {c.hasTicket ? '• 🎟️ você tem ingresso' : ''}</div>
            </div>
            {c.off ? <span className="chip good">{c.off === 'ferias' ? 'De férias' : 'Folga aprovada'}</span> : (
              <button className="btn sm primary" onClick={() => run((s) => requestDayOff(s, c.shiftDay + 12 * 3600_000))}>{c.bankEnough ? '🏦 Folga (banco)' : '🙏 Pedir folga'}</button>
            )}
          </div>
        ))}
      </div>
      {list.length > 0 && <p className="tiny dim">Com horas no banco a folga é garantida e paga. Sem banco, depende do desempenho e o dia é descontado.</p>}
    </Card>
  );
}

function JobHistory() {
  const g = useGame((s) => s.game)!;
  return (
    <div className="list">
      {g.jobHistory.map((h, i) => (
        <div key={i} className="list-item small"><span className="grow">{h.title} — {h.company}<div className="tiny muted">{fmtDate(h.from)} a {fmtDate(h.to)}</div></span><span className="muted">{h.reason}</span></div>
      ))}
    </div>
  );
}

function Offers() {
  const g = useGame((s) => s.game)!;
  const [interview, setInterview] = useState<string | null>(null);
  const offers = g.jobOffers.filter((o) => o.status === 'aberta' && o.expires > g.now);
  return (
    <Card title="Vagas abertas" aside={`${offers.length} vagas • atualiza toda segunda`}>
      {offers.length === 0 && <Empty>Sem vagas no momento. Novas vagas surgem toda segunda-feira.</Empty>}
      <div className="list">
        {offers.map((o) => {
          const def = jobDef(o.defId);
          const okEdu = eduOk(g, def);
          return (
            <div key={o.id} className="list-item">
              <div className="grow">
                <div className="bold small">{def.title} <span className="muted">• {o.company}</span>{g.job && <span className={`chip tiny ${o.salary > g.job.salary ? 'good' : 'bad'}`} style={{ marginLeft: 6 }}>{o.salary >= g.job.salary ? '+' : ''}{Math.round((o.salary / g.job.salary - 1) * 100)}% vs atual</span>}</div>
                <div className="tiny muted">{brl(o.salary)}/mês • {(def.modes ?? ['presencial']).map((m) => `${MODE_EMOJI[m]} ${MODE_NAME[m]}`).join(' / ')} • {def.days.map((d) => WEEKDAYS_SHORT[d]).join(' ')} • {def.start}h–{def.end}h • exige {EDU_NAMES[def.education]} • expira {fmtDate(o.expires)}</div>
                {def.days.includes(0) || def.days.includes(6) ? <div className="tiny warn">Trabalha no fim de semana: pode conflitar com jogos.</div> : null}
              </div>
              <button className="btn sm primary" disabled={!okEdu} onClick={() => setInterview(o.id)}>{okEdu ? 'Candidatar' : 'Sem requisito'}</button>
            </div>
          );
        })}
      </div>
      {interview && <InterviewModal offerId={interview} onClose={() => setInterview(null)} />}
    </Card>
  );
}

function InterviewModal({ offerId, onClose }: { offerId: string; onClose: () => void }) {
  const act = useGame((s) => s.act);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{ hired: boolean; msg: string } | null>(null);
  const q = INTERVIEW[answers.length];
  const pick = (score: number) => {
    const next = [...answers, score];
    setAnswers(next);
    if (next.length === INTERVIEW.length) setResult(act((s) => finishInterview(s, offerId, next.reduce((a, b) => a + b, 0))));
  };
  return (
    <Modal title="Entrevista de emprego" onClose={onClose}>
      {!result && q && (
        <div className="stack">
          <div className="small muted">Pergunta {answers.length + 1} de {INTERVIEW.length}</div>
          <div className="bold">{q.q}</div>
          {q.options.map((o) => <button key={o.text} className="btn block" style={{ justifyContent: 'flex-start' }} onClick={() => pick(o.score)}>{o.text}</button>)}
        </div>
      )}
      {result && (
        <div className="stack center">
          <div style={{ fontSize: 48 }}>{result.hired ? '🎉' : '😕'}</div>
          <div className="bold">{result.msg}</div>
          <button className="btn primary" onClick={onClose}>OK</button>
        </div>
      )}
    </Modal>
  );
}

/** Faculdade, técnico e pós agora ficam em Perfil › Eventos da vida (matrículas antigas continuam aqui). */
const LEGACY_DEGREES = ['faculdade', 'tecnico', 'pos'];

function Studies() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const run = useGame((s) => s.run);
  return (
    <div className="stack">
      <Card title="Faculdade e cursos técnicos" icon={<GraduationCap size={20} />} aside={`${lifeView(g).studies.length} em andamento`}>
        <p className="small muted" style={{ marginTop: 0 }}>Vestibular, ProUni/FIES, aulas na agenda, provas, diploma e aumento na carreira.</p>
        <button className="btn primary sm" onClick={() => nav.go('perfil', 'eventos', { life: 'estudos' })}>🎓 Abrir Estudos</button>
      </Card>
      <Card title="Cursos livres" icon={<GraduationCap size={20} />} aside={EDU_NAMES[g.education.level]}>
        {g.education.courses.length === 0 && <p className="small muted">Nenhum curso em andamento. Cursos liberam profissões melhores.</p>}
        {g.education.courses.map((c) => {
          const def = COURSES.find((x) => x.id === c.courseId)!;
          return (
            <div key={c.courseId} className="list-item">
              <div className="grow">
                <div className="bold small">{def.name}</div>
                <Bar value={c.hoursDone} max={def.hours} thin />
                <div className="tiny muted">{c.hoursDone}/{def.hours}h • {brl(def.monthly)}/mês</div>
              </div>
              <button className="btn sm primary" onClick={() => run((s) => study(s, c.courseId))}>Estudar {def.perSession}h</button>
              <button className="btn sm" onClick={() => run((s) => dropCourse(s, c.courseId))}>Trancar</button>
            </div>
          );
        })}
      </Card>
      <Card title="Cursos disponíveis">
        <div className="list">
          {COURSES.filter((c) => !g.education.courses.some((x) => x.courseId === c.id) && !LEGACY_DEGREES.includes(c.id)).map((c) => (
            <div key={c.id} className="list-item">
              <div className="grow">
                <div className="bold small">{c.name} {g.education.completed.includes(c.id) && <span className="chip good tiny">concluído</span>}</div>
                <div className="tiny muted">{c.hours}h no total • {brl(c.monthly)}/mês • requer {EDU_NAMES[c.requires]}{c.grants ? ` • concede ${EDU_NAMES[c.grants]}` : ''}</div>
              </div>
              <button className="btn sm" disabled={g.education.completed.includes(c.id)} onClick={() => run((s) => enroll(s, c.id))}>Matricular</button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Business() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const act = useGame((s) => s.act);
  const toast = useGame((s) => s.toast);
  const b = g.business;
  if (b) {
    return (
      <Card title={b.name} icon={<Store size={20} />} aside={`desde ${fmtDate(b.openedAt)}`}>
        <div className="grid g3">
          <Stat label="Investido" value={brl(b.invested)} />
          <Stat label="Último mês" value={brl(b.lastProfit)} tone={b.lastProfit >= 0 ? 'good' : 'bad'} />
          <Stat label="Gestão" value={`${Math.round(b.management)}%`} />
        </div>
        <p className="small muted">O lucro sai todo dia 1º e depende da gestão, que cai a cada mês. Dedique horas ao negócio para mantê-lo saudável.</p>
        <div className="row wrap">
          <button className="btn primary" onClick={() => run((s) => workOnBusiness(s))}>Trabalhar no negócio (4h)</button>
          <button className="btn danger" onClick={() => { const v = act((s) => sellBusiness(s)); toast(`Negócio vendido por ${brl(v ?? 0)}.`); }}>Vender negócio</button>
        </div>
      </Card>
    );
  }
  return (
    <Card title="Abrir meu próprio negócio" icon={<Store size={20} />}>
      <div className="list">
        {BUSINESSES.map((x) => (
          <div key={x.kind} className="list-item">
            <div className="grow"><div className="bold small">{x.name}</div><div className="tiny muted">Investimento {brl(x.cost)} • lucro base ~{brl(x.baseProfit)}/mês • ~{x.hours}h de gestão/mês</div></div>
            <button className="btn sm primary" onClick={() => { const r = act((s) => openBusiness(s, x.kind)); toast(r.msg, r.ok); }}>Abrir</button>
          </div>
        ))}
      </div>
      <p className="tiny dim">Valores simulados. Dá para manter o emprego e o negócio ao mesmo tempo.</p>
    </Card>
  );
}
