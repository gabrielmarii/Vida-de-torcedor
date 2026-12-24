import { useMemo, useState, type ReactNode } from 'react';
import { Tip } from '../tips';
import { Baby, CalendarHeart, GraduationCap, Heart, Sparkles } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { EDU_NAMES } from '../../data/jobs';
import {
  BUFFETS, CARE_LABEL, DEGREES, HONEYMOONS, KIND_LABEL, LAYETTE, MODALITY_LABEL, PRIVATE_SCHOOL, STAGE_LABEL, WEDDING_STYLES,
  kidBasicCost, schoolStage, type Buffet, type DegreeDef, type WeddingStyle,
} from '../../data/lifeEvents';
import {
  aidOptions, assistedReproduction, attendance, babyShower, buyKidShirt, buyLayette, canEnroll, canPlanBaby, cancelWedding, carrierFor,
  classClash, divorce, dropDegree, earliestWedding, enrollDegree, examScoreEstimate, examValid, fmtH, gradeForecast, grandparentsNear,
  kidTime, lifeAgenda, lifeView, myMatchOn, netMonthly, partnerOf, pauseDegree, planWedding, prepExam, semesterEnd, setBabyName,
  setChildcare, setKidPlan, setSchool, startAdoption, startTrying, studyDegree, takeExam, weddingCost, type StudentAid,
} from '../../engine/life';
import { shortName, isFamilyRole } from '../../engine/people';
import { DAY, ageAt, dayKey, fmtDate, fmtDateTime, fromDayKey } from '../../engine/time';
import { brl } from '../../engine/util';
import type { GameState } from '../../engine/types';
import { Bar, Card, Empty, Modal, Notice, PersonAvatar, Seg, Stat } from '../components/ui';
import { CustomShirtModal } from './Shirts';
import '../life.css';

type Sub = 'estudos' | 'casamento' | 'filhos' | 'marcos';

/** Perfil › Eventos da vida: faculdade, casamento, filhos e marcos. */
export function LifeEvents() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.params.life as Sub) ?? 'estudos');
  return (
    <div className="stack">
      <LifeHero />
      <Seg value={sub} onChange={setSub} options={[{ id: 'estudos', label: 'Estudos' }, { id: 'casamento', label: 'Casamento' }, { id: 'filhos', label: 'Filhos' }, { id: 'marcos', label: 'Marcos' }]} />
      {sub === 'estudos' && <Studies />}
      {sub === 'casamento' && <Wedding />}
      {sub === 'filhos' && <Kids />}
      {sub === 'marcos' && <Milestones />}
    </div>
  );
}

function LifeHero() {
  const g = useGame((s) => s.game)!;
  const L = lifeView(g);
  const kids = g.people.filter((p) => p.role === 'filho');
  const agenda = lifeAgenda(g, 14);
  const clashes = agenda.filter((a) => a.clash);
  const status = { solteiro: 'Solteiro(a)', namorando: 'Namorando', noivo: 'Noivo(a)', casado: 'Casado(a)' }[g.relationship.status];
  return (
    <Card title="Eventos da vida" icon={<Sparkles size={20} />} aside={`${ageAt(g.character.birth, g.now)} anos`}>
      <div className="grid g4 life-stats">
        <Stat label="Escolaridade" value={EDU_NAMES[g.education.level]} sub={L.studies.length ? `${L.studies.length} curso(s)` : undefined} />
        <Stat label="Estado civil" value={status} sub={L.marriedAt ? `desde ${fmtDate(L.marriedAt)}` : undefined} />
        <Stat label="Filhos" value={kids.length} sub={L.pregnancy ? '+1 a caminho' : L.adoption ? 'adoção em curso' : undefined} />
        <Stat label="Diplomas" value={L.diplomas.length} tone="gold" />
      </div>
      {L.grief && <Notice tone="warn">🕊️ Luto por {L.grief.name}. A felicidade demora a voltar.</Notice>}
      {clashes.length > 0 && (
        <Notice tone="bad">⚠️ {clashes.length} compromisso(s) da vida batem com jogos do {clubById(g.character.clubId).short} nas próximas 2 semanas: {clashes.slice(0, 3).map((a) => `${a.c.title} (${fmtDate(a.c.start)})`).join(', ')}.</Notice>
      )}
    </Card>
  );
}

// ---------- Estudos ----------

function Studies() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const L = lifeView(g);
  const [pick, setPick] = useState<string | null>(null);
  const ex = examValid(g);
  return (
    <div className="stack">
      <Card title="Cursando" icon={<GraduationCap size={20} />}>
        {!L.studies.length && <Empty>Nenhuma faculdade ou curso técnico em andamento. Diploma aumenta salário e libera cargos.</Empty>}
        {L.studies.map((e) => {
          const def = DEGREES.find((d) => d.id === e.degreeId)!;
          const fc = gradeForecast(g, e);
          const freq = attendance(e);
          return (
            <div key={e.id} className="life-course">
              <div className="row between">
                <div><div className="bold">{def.emoji} {def.name}</div><div className="tiny muted">{def.inst} • {MODALITY_LABEL[def.modality]}</div></div>
                <span className="chip">{e.paused ? 'trancado' : `${e.semester}º/${def.semesters} sem.`}</span>
              </div>
              {!e.paused && (
                <>
                  <div className="tiny muted mt">Estudo no semestre: {Math.round(e.studyHours)}/{def.studyPerSem}h</div>
                  <Bar value={e.studyHours} max={def.studyPerSem} thin />
                  <div className="row wrap tiny mt" style={{ gap: 10 }}>
                    <span>📝 Nota prevista <b className={fc >= 6 ? 'good' : 'bad'}>{fc.toFixed(1)}</b></span>
                    {def.days.length > 0 && <span>🙋 Frequência <b className={freq >= 0.75 ? 'good' : 'bad'}>{Math.round(freq * 100)}%</b> ({e.missed} falta(s))</span>}
                    <span>📅 Provas em {fmtDate(semesterEnd(e))}</span>
                    <span>💳 {netMonthly(def, e) ? `${brl(netMonthly(def, e))}/mês` : e.aid === 'fies' ? `FIES: ${brl(e.financed)} financiado` : 'Gratuita'}</span>
                    {e.dps > 0 && <span className="bad">DP: {e.dps}</span>}
                  </div>
                  {def.days.length > 0 && <div className="tiny dim mt">Aulas {def.modality === 'sabado' ? 'aos sábados' : 'seg a sex'}, {fmtH(def.start)}–{fmtH(def.end)} (entram na agenda). Faltou mais de 25%? Reprova.</div>}
                </>
              )}
              <div className="row wrap mt">
                {!e.paused && <button className="btn sm primary" onClick={() => run((s) => studyDegree(s, e.id))}>📖 Estudar {def.modality === 'ead' ? 3 : 2}h</button>}
                <button className="btn sm" onClick={() => run((s) => pauseDegree(s, e.id))}>{e.paused ? 'Destrancar' : 'Trancar'}</button>
                <Confirm className="btn sm danger" ask={`Cancelar ${def.name}?`} onYes={() => run((s) => dropDegree(s, e.id))}>Cancelar</Confirm>
              </div>
            </div>
          );
        })}
      </Card>
      <Card title="Vestibular" aside={ex ? `nota ${ex.score}` : 'sem nota'}>
        <Tip className="small muted" style={{ marginTop: 0 }}>Públicas pedem nota de corte. A nota também vale para ProUni (bolsa) e FIES (financiamento) por 1 ano.</Tip>
        <div className="row wrap">
          <span className="chip">📚 {L.prepHours}h estudadas</span>
          <span className="chip">🎯 Nota esperada ~{examScoreEstimate(g)}</span>
        </div>
        <div className="row wrap mt">
          <button className="btn sm" onClick={() => run(prepExam)}>📖 Estudar 3h</button>
          <button className="btn sm primary" onClick={() => run(takeExam)}>📝 Fazer vestibular (R$ 95)</button>
        </div>
      </Card>
      <Card title="Cursos e faculdades">
        <div className="list">
          {DEGREES.map((d) => {
            const why = canEnroll(g, d);
            const done = L.diplomas.some((x) => x.degreeId === d.id);
            return (
              <div key={d.id} className="list-item clickable" onClick={() => setPick(d.id)}>
                <span className="life-emoji">{d.emoji}</span>
                <div className="grow">
                  <div className="bold small">{d.name} {done && <span className="chip good tiny">diploma</span>}</div>
                  <div className="tiny muted">{KIND_LABEL[d.kind]} • {d.publica ? 'pública' : 'particular'} • {MODALITY_LABEL[d.modality]} • {d.semesters} sem. • {d.monthly ? `${brl(d.monthly)}/mês` : 'gratuita'}{d.entrance === 'vestibular' ? ` • corte ${d.cutoff}` : ''}</div>
                </div>
                <span className={`chip tiny ${why ? '' : 'good'}`}>{why ? 'ver' : 'disponível'}</span>
              </div>
            );
          })}
        </div>
      </Card>
      {L.diplomas.length > 0 && (
        <Card title="Diplomas">
          {L.diplomas.map((d) => <div key={d.degreeId} className="info-line">🎓 {d.name} • média {d.grade.toFixed(1)} • {fmtDate(d.t)}</div>)}
        </Card>
      )}
      {pick && <DegreeModal def={DEGREES.find((d) => d.id === pick)!} onClose={() => setPick(null)} />}
    </div>
  );
}

function DegreeModal({ def, onClose }: { def: DegreeDef; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const why = canEnroll(g, def);
  const aids = aidOptions(g, def);
  const [aid, setAid] = useState<StudentAid | ''>('');
  const clash = classClash(g, def);
  const total = def.monthly * def.semesters * 6;
  return (
    <Modal title={`${def.emoji} ${def.name}`} onClose={onClose}>
      <div className="list">
        <div className="info-line">🏫 {def.inst} ({def.publica ? 'pública' : 'particular'})</div>
        <div className="info-line">🕒 {MODALITY_LABEL[def.modality]}{def.days.length ? `, ${fmtH(def.start)}–${fmtH(def.end)}` : ' — estude quando puder, provas no polo'}</div>
        <div className="info-line">⏳ {def.semesters} semestres ({def.semesters / 2} anos) • {def.studyPerSem}h de estudo por semestre</div>
        <div className="info-line">💰 {def.monthly ? `${brl(def.monthly)}/mês (curso todo ≈ ${brl(total)})` : 'Gratuita'}</div>
        <div className="info-line">🎓 Concede: {EDU_NAMES[def.grants]} • requer {EDU_NAMES[def.requires]}</div>
        <div className="info-line">💼 Valorizado em: {def.sectors.join(', ')}</div>
        {def.entrance === 'vestibular' && <div className="info-line">📝 Vestibular: nota de corte {def.cutoff}</div>}
      </div>
      {clash && <Notice tone="warn">{clash}</Notice>}
      {def.modality === 'integral' && <Notice tone="bad">Curso integral: quase impossível conciliar com emprego de dia. Muita gente larga o trabalho ou vira estagiário.</Notice>}
      {def.modality === 'sabado' && <Notice tone="warn">Aula aos sábados: vai bater com jogos do seu time em muitas rodadas.</Notice>}
      {aids.length > 0 && (
        <div className="field mt">
          <label className="small bold">Bolsa ou financiamento</label>
          <select className="input" value={aid} onChange={(e) => setAid(e.target.value as StudentAid | '')}>
            <option value="">Pagar a mensalidade cheia</option>
            {aids.map((a) => <option key={a.id} value={a.id} disabled={!a.ok}>{a.label}{a.ok ? '' : ` — exige ${a.why}`}</option>)}
          </select>
        </div>
      )}
      {why ? <Notice tone="bad">{why}</Notice> : (
        <button className="btn primary block mt" onClick={() => { if (run((s) => enrollDegree(s, def.id, aid || undefined))) onClose(); }}>
          Matricular{netMonthly(def, aid ? { aid } : undefined) ? ` (${brl(netMonthly(def, aid ? { aid } : undefined))})` : ''}
        </button>
      )}
    </Modal>
  );
}

// ---------- Casamento ----------

function Wedding() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const L = lifeView(g);
  const p = partnerOf(g);
  const rel = g.relationship;
  const w = L.wedding;
  const [planning, setPlanning] = useState(false);
  if (!p) return <Card title="Casamento" icon={<Heart size={20} />}><Empty>Primeiro encontre alguém especial. Vá em Social › Conhecer gente.</Empty></Card>;
  return (
    <div className="stack">
      <Card title={`Você e ${shortName(p)}`} icon={<Heart size={20} />} aside={{ solteiro: '', namorando: 'Namorando', noivo: 'Noivos 💍', casado: 'Casados 💒' }[rel.status]}>
        <div className="row">
          <PersonAvatar p={p} />
          <div className="grow">
            <div className="bold">{p.name}</div>
            <div className="tiny muted">desde {fmtDate(rel.since)} • torce para o {clubById(p.clubId).short}{L.spouse && rel.status === 'casado' ? ` • ${L.spouse.title} (${brl(L.spouse.salary)})` : ''}</div>
            <Bar value={p.romance} tone="gold" thin />
          </div>
        </div>
        {rel.status === 'namorando' && <Tip className="small muted">Para noivar: 90 dias de namoro e romance 70+. Peça em Social › Relacionamento.</Tip>}
        {rel.status === 'namorando' && <button className="btn mt" onClick={() => nav.go('social', 'mais', { part: 'amor' })}>💍 Ir para Relacionamento</button>}
        {rel.status === 'casado' && L.spouse && <Tip className="small muted">{shortName(p)} coloca {brl(Math.round(L.spouse.salary * 0.3))} nas contas da casa todo dia 5. Viagens sem {shortName(p)} esfriam o romance.</Tip>}
        {rel.status === 'casado' && <Confirm className="btn sm danger mt" ask={'Pedir divórcio? Advogado R$ 3.800, metade da poupança e investimentos e pensão se houver filhos.'} onYes={() => run(divorce)}>Pedir divórcio</Confirm>}
      </Card>
      {w?.status === 'planejando' && <WeddingSummary />}
      {rel.status === 'noivo' && w?.status !== 'planejando' && (
        <Card title="Planejar o casamento" icon={<CalendarHeart size={20} />}>
          <Tip className="small muted" style={{ marginTop: 0 }}>Escolha estilo, data, convidados, padrinhos e lua de mel. Sinal de 30% agora, resto no dia. Quem é próximo e não for convidado fica chateado.</Tip>
          <button className="btn primary" onClick={() => setPlanning(true)}>💒 Começar a planejar</button>
        </Card>
      )}
      {w?.status === 'realizado' && (
        <Card title="Nosso casamento">
          <div className="info-line">💒 {WEDDING_STYLES.find((x) => x.id === w.style)?.name} em {fmtDate(w.date)}</div>
          <div className="info-line">👥 {w.guests.length + w.extraGuests} convidados • custo {brl(w.total)}</div>
        </Card>
      )}
      {planning && <WeddingPlanner onClose={() => setPlanning(false)} />}
    </div>
  );
}

function WeddingSummary() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const w = lifeView(g).wedding!;
  const st = WEDDING_STYLES.find((x) => x.id === w.style)!;
  const h = HONEYMOONS.find((x) => x.id === w.honeymoon)!;
  const days = Math.max(0, Math.round((w.date - g.now) / DAY));
  const f = myMatchOn(g, w.date);
  return (
    <Card title={`${st.emoji} Casamento marcado`} aside={`faltam ${days} dia(s)`}>
      <div className="life-countdown"><b>{fmtDate(w.date)}</b> às 16h • {cityById(g.character.homeCityId).name}</div>
      <div className="list mt">
        <div className="info-line">👥 {w.guests.length + w.extraGuests} convidados • padrinhos: {w.godparents.map((id) => shortName(g.people.find((x) => x.id === id))).join(', ') || '—'}</div>
        <div className="info-line">✈️ Lua de mel: {h.emoji} {h.name}{h.id !== 'nenhuma' ? ` (${w.nights} noites)` : ''}</div>
        <div className="info-line">💰 Total {brl(w.total)} • pago {brl(w.paid)} • falta {brl(w.total - w.paid)} no dia</div>
      </div>
      {f && <Notice tone="warn">⚽ Seu time joga nesse dia: {clubById(f.home).short} x {clubById(f.away).short}.</Notice>}
      <p className="tiny dim">Esteja na sua cidade no dia: faltar ao próprio casamento é o fim. A licença-gala dá 3 dias de folga paga.</p>
      <Confirm className="btn sm danger" ask={'Desmarcar? O sinal fica com os fornecedores.'} onYes={() => run(cancelWedding)}>Desmarcar casamento</Confirm>
    </Card>
  );
}

function WeddingPlanner({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const p = partnerOf(g)!;
  const min = earliestWedding(g);
  const [style, setStyle] = useState<WeddingStyle>('classico');
  const [buffet, setBuffet] = useState<Buffet>('completo');
  const [date, setDate] = useState(dayKey(min + 30 * DAY));
  const candidates = g.people.filter((x) => x.id !== p.id && x.role !== 'rival' && (isFamilyRole(x.role) || x.role === 'amigo' || x.role === 'colega' || x.role === 'conhecido'));
  const [guests, setGuests] = useState<string[]>(() => candidates.filter((x) => x.affinity >= 55 || isFamilyRole(x.role)).map((x) => x.id));
  const [extra, setExtra] = useState(40);
  const [god, setGod] = useState<string[]>([]);
  const [honey, setHoney] = useState('porto-galinhas');
  const [nights, setNights] = useState(5);
  const st = WEDDING_STYLES.find((x) => x.id === style)!;
  const extraG = Math.max(0, Math.min(extra, st.maxGuests - guests.length));
  const cost = weddingCost({ style, buffet, guests, extraGuests: extraG, honeymoon: honey, nights });
  const t = fromDayKey(date);
  const f = myMatchOn(g, t);
  const snubbed = candidates.filter((x) => !guests.includes(x.id) && x.affinity >= 70 && x.role !== 'conhecido' && x.role !== 'colega');
  const toggle = (arr: string[], set: (v: string[]) => void, id: string, max?: number) => set(arr.includes(id) ? arr.filter((x) => x !== id) : max && arr.length >= max ? arr : [...arr, id]);
  return (
    <Modal title={`💒 Casamento com ${shortName(p)}`} onClose={onClose} wide>
      <div className="grid g2">
        {WEDDING_STYLES.map((x) => (
          <button key={x.id} className={`tile life-pick ${style === x.id ? 'on' : ''}`} onClick={() => setStyle(x.id)}>
            <div className="bold">{x.emoji} {x.name}</div>
            <div className="tiny muted">{x.desc}</div>
            <div className="tiny">a partir de {brl(x.base)}{x.perGuest ? ` + ${brl(x.perGuest)}/convidado` : ''} • até {x.maxGuests}</div>
          </button>
        ))}
      </div>
      <div className="grid g2 mt">
        <div className="field">
          <label className="small bold">Data (mín. {fmtDate(min)})</label>
          <input className="input" type="date" value={date} min={dayKey(min)} onChange={(e) => setDate(e.target.value)} />
        </div>
        {style !== 'cartorio' && (
          <div className="field">
            <label className="small bold">Buffet</label>
            <select className="input" value={buffet} onChange={(e) => setBuffet(e.target.value as Buffet)}>{BUFFETS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          </div>
        )}
      </div>
      {f && <Notice tone="warn">⚽ Nesse dia tem {clubById(f.home).short} x {clubById(f.away).short}. Metade dos convidados vai ficar de olho no celular.</Notice>}
      <div className="field mt">
        <label className="small bold">Convidados da sua lista ({guests.length})</label>
        <div className="row wrap" style={{ gap: 6 }}>
          {candidates.map((x) => <button key={x.id} className={`chip ${guests.includes(x.id) ? 'on' : ''}`} onClick={() => toggle(guests, setGuests, x.id)}>{x.emoji} {shortName(x)}</button>)}
        </div>
      </div>
      {style !== 'cartorio' && (
        <div className="field mt">
          <label className="small bold">Outros convidados (família de {shortName(p)}, colegas): {extraG}</label>
          <input type="range" min={0} max={Math.max(0, st.maxGuests - guests.length)} value={extraG} onChange={(e) => setExtra(Number(e.target.value))} />
        </div>
      )}
      <div className="field mt">
        <label className="small bold">Padrinhos/madrinhas (até 6)</label>
        <div className="row wrap" style={{ gap: 6 }}>
          {candidates.filter((x) => guests.includes(x.id)).map((x) => <button key={x.id} className={`chip ${god.includes(x.id) ? 'on' : ''}`} onClick={() => toggle(god, setGod, x.id, 6)}>💐 {shortName(x)}</button>)}
        </div>
      </div>
      <div className="grid g2 mt">
        <div className="field">
          <label className="small bold">Lua de mel</label>
          <select className="input" value={honey} onChange={(e) => setHoney(e.target.value)}>{HONEYMOONS.map((h) => <option key={h.id} value={h.id}>{h.emoji} {h.name}{h.perNight ? ` (${brl(h.perNight)}/noite)` : ''}</option>)}</select>
        </div>
        {honey !== 'nenhuma' && (
          <div className="field">
            <label className="small bold">Noites: {nights}</label>
            <input type="range" min={2} max={12} value={nights} onChange={(e) => setNights(Number(e.target.value))} />
          </div>
        )}
      </div>
      {snubbed.length > 0 && <Notice tone="warn">Vão ficar chateados se não forem convidados: {snubbed.map((x) => shortName(x)).join(', ')}.</Notice>}
      {honey !== 'nenhuma' && g.job && nights > 2 && <Notice>Licença-gala cobre 3 dias. Os outros dias da lua de mel precisam de férias (Trabalho) ou viram falta.</Notice>}
      <div className="life-total mt">
        <div>Festa ({cost.guests} convidados) <b>{brl(cost.party)}</b></div>
        {cost.honeymoon > 0 && <div>Lua de mel <b>{brl(cost.honeymoon)}</b></div>}
        <div className="bold">Total {brl(cost.total)} • sinal agora {brl(Math.round(cost.total * 0.3))}</div>
        <Tip as="div" className="tiny muted">Presentes dos convidados voltam em Pix no dia (mais para família e quem é próximo).</Tip>
      </div>
      <button className="btn primary block mt" onClick={() => { if (run((s) => planWedding(s, { style, date: t, buffet, guests, extraGuests: style === 'cartorio' ? 0 : extraG, godparents: god, honeymoon: honey, nights }))) onClose(); }}>Marcar casamento</button>
    </Modal>
  );
}

// ---------- Filhos ----------

function Kids() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const L = lifeView(g);
  const kids = g.people.filter((p) => p.role === 'filho');
  const why = canPlanBaby(g);
  const carrier = carrierFor(g);
  const gp = grandparentsNear(g);
  return (
    <div className="stack">
      {L.pregnancy ? <PregnancyCard /> : (
        <Card title="Aumentar a família" icon={<Baby size={20} />}>
          {L.trying && <Notice tone="good">❤️ Tentando desde {fmtDate(L.trying)}. Leva em média 4 a 6 meses; idade e saúde contam.</Notice>}
          {L.adoption && <Notice tone="good">📋 Adoção: {L.adoption.stage === 'habilitacao' ? `habilitação (cursos ${L.adoption.courses}/2), prevista para ${fmtDate(L.adoption.ready)}` : 'na fila do Sistema Nacional de Adoção. O fórum liga quando houver uma criança.'}</Notice>}
          {why && !L.adoption && <p className="small muted">{why}</p>}
          <div className="row wrap mt">
            {carrier && <button className="btn primary" disabled={!!why} onClick={() => run(startTrying)}>{L.trying ? 'Parar de tentar' : '👶 Tentar engravidar'}</button>}
            {partnerOf(g) && <Confirm className="btn" disabled={!!why} ask={'Ciclo de FIV por R$ 18.000 (até 12x). Chance de ~45%. Seguir?'} onYes={() => run(assistedReproduction)}>🧪 Reprodução assistida</Confirm>}
            {!L.adoption && <button className="btn" onClick={() => run(startAdoption)}>🏡 Iniciar adoção</button>}
          </div>
        </Card>
      )}
      <Card title="Quem fica com as crianças" aside={kids.length ? undefined : 'sem filhos'}>
        <Tip className="small muted" style={{ marginTop: 0 }}>Quando você vai ao estádio sem eles ou dorme fora em viagem. Levar o filho como acompanhante no ingresso conta como jogo juntos.</Tip>
        <Seg value={L.childcare} onChange={(v) => run((s) => setChildcare(s, v))} options={[{ id: 'parceiro', label: '❤️ Parceiro(a)' }, { id: 'avos', label: `👵 Avós${gp.length ? '' : ' (longe)'}` }, { id: 'baba', label: '🧑‍🍼 Babá' }]} />
        <p className="tiny dim">Parceiro(a): romance cai a cada saída • Avós: de graça, mas cansa • Babá: R$ 95 por jogo e R$ 170 por noite.</p>
      </Card>
      {kids.map((k) => <KidCard key={k.id} id={k.id} />)}
    </div>
  );
}

function PregnancyCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const L = lifeView(g);
  const pg = L.pregnancy!;
  const p = partnerOf(g);
  const weeks = Math.floor((g.now - pg.start) / (7 * DAY)) + 2;
  const [name, setName] = useState(pg.name ?? '');
  const next = g.commitments.find((c) => c.payload?.life === 'prenatal' && !c.done);
  return (
    <Card title="Bebê a caminho 🤰" aside={`${weeks} semanas`}>
      <Bar value={weeks} max={40} tone="gold" />
      <div className="list mt">
        <div className="info-line">📅 Previsão: {fmtDate(pg.due)} • {pg.carrier === 'eu' ? 'você está gestando' : `${p ? shortName(p) : 'seu par'} está gestando`}</div>
        <div className="info-line">🏥 {CARE_LABEL[pg.care]}{pg.care === 'plano' && pg.planSince ? ` (parto coberto a partir de ${fmtDate(pg.planSince + 300 * DAY)})` : ''}</div>
        <div className="info-line">🩺 Pré-natal: {pg.checkups} consulta(s){pg.missed ? `, ${pg.missed} perdida(s)` : ''}{next ? ` • próxima ${fmtDateTime(next.start)}` : ''}</div>
        {pg.sex && <div className="info-line">{pg.sex === 'm' ? '💙 Menino' : '💗 Menina'}</div>}
      </div>
      {pg.due - g.now < 21 * DAY && <Notice tone="warn">Reta final: evite viagens longas. Perder o parto marca para sempre.</Notice>}
      <div className="field mt">
        <label className="small bold">Nome do bebê</label>
        <div className="row"><input className="input grow" value={name} maxLength={30} placeholder="Ex.: Helena, Miguel" onChange={(e) => setName(e.target.value)} /><button className="btn sm" onClick={() => run((s) => setBabyName(s, name))}>Salvar</button></div>
      </div>
      <div className="small bold mt">Enxoval</div>
      <div className="grid g2 life-layette">
        {LAYETTE.map((it) => {
          const has = pg.layette.includes(it.id);
          return (
            <button key={it.id} className={`tile life-pick ${has ? 'on' : ''}`} disabled={has} onClick={() => run((s) => buyLayette(s, it.id))}>
              <div className="small bold">{it.emoji} {it.name}</div>
              <div className="tiny muted">{has ? 'comprado ✓' : `${brl(it.price)}${it.essential ? ' • essencial' : ''}`}</div>
            </button>
          );
        })}
      </div>
      <Tip className="tiny dim">Faltou item essencial no parto? Compra correndo, 30% mais caro. O body do time já deixa o bebê mais perto de torcer junto.</Tip>
      {!pg.shower && <button className="btn mt" onClick={() => run(babyShower)}>🍼 Fazer chá de bebê (R$ 450)</button>}
    </Card>
  );
}

function KidCard({ id }: { id: string }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [shirtFor, setShirtFor] = useState(false);
  const L = lifeView(g);
  const p = g.people.find((x) => x.id === id)!;
  const k = L.kids[id];
  const age = ageAt(p.birth, g.now);
  const stage = schoolStage(age);
  if (!k) return null;
  const cost = (age < 18 ? kidBasicCost(age) : 0) + (k.school === 'particular' ? PRIVATE_SCHOOL[stage] : 0) + (k.plan ? 260 : 0);
  return (
    <Card title={`${p.emoji} ${p.name}`} aside={`${age < 1 ? `${Math.floor((g.now - p.birth) / (30.4 * DAY))} meses` : `${age} anos`}`}>
      <div className="row wrap" style={{ gap: 8 }}>
        <span className="chip">{STAGE_LABEL[stage]}</span>
        <span className="chip">💰 ~{brl(cost)}/mês</span>
        <span className="chip">🏟️ {k.games} jogo(s) juntos</span>
        {k.decided ? <span className={`chip ${k.decided === g.character.clubId ? 'good' : 'bad'}`}>Torce para o {clubById(k.decided).short}</span> : <span className="chip">Ainda escolhendo o time</span>}
      </div>
      <div className="mt"><span className="small">Afinidade</span><Bar value={p.affinity} thin tone="auto" /></div>
      {!k.decided && <div className="mt"><span className="small">Puxando para o {clubById(g.character.clubId).short}</span><Bar value={k.loyalty} thin tone="gold" /><Tip as="div" className="tiny dim">Aos 6 anos escolhe o time. Estádio juntos, camisa e ver jogo em casa ajudam; parentes rivais atrapalham.</Tip></div>}
      {stage !== 'adulto' && (
        <div className="field mt">
          <label className="small bold">Escola {k.waitlist ? '(na fila da creche pública)' : ''}</label>
          <Seg value={k.school} onChange={(v) => run((s) => setSchool(s, id, v))} options={[...(age < 4 ? [{ id: 'nenhuma' as const, label: 'Em casa' }] : []), { id: 'publica', label: 'Pública' }, { id: 'particular', label: `Particular ${brl(PRIVATE_SCHOOL[stage])}` }]} />
          {age < 4 && k.school === 'nenhuma' && g.job && <Tip className="tiny dim">Sem creche e trabalhando: babá mensal de R$ 1.900, a não ser que os avós cuidem.</Tip>}
        </div>
      )}
      <div className="row wrap mt">
        <button className="btn sm" onClick={() => run((s) => kidTime(s, id, false))}>🧸 Brincar</button>
        <button className="btn sm" onClick={() => run((s) => kidTime(s, id, true))}>📺 Ver futebol juntos</button>
        <button className="btn sm" onClick={() => run((s) => buyKidShirt(s, id))}>👕 Camisa infantil (R$ 189)</button>
        <button className="btn sm" onClick={() => setShirtFor(true)}>✍️ Camisa com nome e número</button>
        {age < 18 && <button className="btn sm" onClick={() => run((s) => setKidPlan(s, id))}>{k.plan ? 'Cancelar plano de saúde' : '🩺 Plano de saúde (R$ 260)'}</button>}
      </div>
      {k.shirt && <div className="tiny gold mt">👕 Veste a camisa {k.shirt.name} {k.shirt.number}</div>}
      {!!k.moments?.length && <div className="mt"><div className="small bold">🧒 Torcedor mirim</div>{k.moments.slice(0, 4).map((m, i) => <div key={i} className="tiny dim">• {fmtDate(m.t)}: {m.text}</div>)}</div>}
      {shirtFor && <CustomShirtModal forId={id} onClose={() => setShirtFor(false)} />}
    </Card>
  );
}

// ---------- Marcos ----------

function Milestones() {
  const g = useGame((s) => s.game)!;
  const L = lifeView(g);
  const agenda = lifeAgenda(g, 30);
  const upcoming = useMemo(() => upcomingBirthdays(g), [g]);
  const mems = (g.memories ?? []).filter((m) => m.category === 'vida').sort((a, b) => b.t - a.t);
  return (
    <div className="stack">
      <Card title="Agenda da vida (30 dias)">
        {!agenda.length && <Empty>Nada marcado. Aulas, casamento, pré-natal, reuniões da escola e festas aparecem aqui.</Empty>}
        {agenda.some((a) => a.c.payload?.life === 'aula') && <div className="info-line">📚 {agenda.filter((a) => a.c.payload?.life === 'aula').length} aula(s) na agenda{agenda.some((a) => a.c.payload?.life === 'aula' && a.clash) ? ` • ${agenda.filter((a) => a.c.payload?.life === 'aula' && a.clash).length} no horário de jogo ⚽` : ''}</div>}
        {agenda.filter((a) => a.c.payload?.life !== 'aula').slice(0, 10).map(({ c, clash }) => (
          <div key={c.id} className="list-item">
            <div className="grow"><div className="small bold">{c.title}</div><div className="tiny muted">{fmtDateTime(c.start)}</div></div>
            {clash && <span className="chip bad tiny">⚽ {clubById(clash.home).short} x {clubById(clash.away).short}</span>}
          </div>
        ))}
      </Card>
      <Card title="Próximos aniversários">
        {upcoming.slice(0, 6).map((b) => <div key={b.name} className="info-line">🎂 {b.name} — {fmtDate(b.t)} ({b.age} anos)</div>)}
      </Card>
      <Card title="Linha da vida" aside={`${mems.length} marco(s)`}>
        {!mems.length && <Empty>Formaturas, casamento, nascimentos, festas e despedidas ficam guardados aqui e em Memórias.</Empty>}
        <div className="life-timeline">
          {mems.map((m) => (
            <div key={m.id} className="life-node">
              <span className="life-dot">{m.art}</span>
              <div><div className="small bold">{m.title}</div><div className="tiny muted">{fmtDate(m.t)} • {m.desc}</div></div>
            </div>
          ))}
        </div>
      </Card>
      {L.lost.length > 0 && (
        <Card title="Saudade 🕊️">
          {L.lost.map((x) => <div key={x.id} className="info-line">{x.emoji} {x.name} • {fmtDate(x.birth)} – {fmtDate(x.died)} • {clubById(x.clubId).short}</div>)}
        </Card>
      )}
    </div>
  );
}

function upcomingBirthdays(g: GameState) {
  const all = [{ name: 'Você', birth: g.character.birth }, ...g.people.filter((p) => p.role !== 'conhecido' && p.role !== 'rival').map((p) => ({ name: shortName(p), birth: p.birth }))];
  const now = new Date(g.now);
  return all.map((x) => {
    const b = new Date(x.birth);
    let t = Date.UTC(now.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
    if (t < g.now - DAY) t = Date.UTC(now.getUTCFullYear() + 1, b.getUTCMonth(), b.getUTCDate());
    return { name: x.name, t, age: ageAt(x.birth, t + DAY) };
  }).sort((a, b) => a.t - b.t);
}

/** Botão de dois toques para ações que não dá para desfazer. */
function Confirm({ className, disabled, ask, onYes, children }: { className: string; disabled?: boolean; ask: string; onYes: () => void; children: ReactNode }) {
  const [armed, setArmed] = useState(false);
  if (!armed) return <button className={className} disabled={disabled} onClick={() => setArmed(true)}>{children}</button>;
  return (
    <span className="life-confirm">
      <span className="tiny">{ask}</span>
      <button className="btn sm danger" onClick={() => { setArmed(false); onYes(); }}>Sim</button>
      <button className="btn sm" onClick={() => setArmed(false)}>Não</button>
    </span>
  );
}
