import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { AGENDA_COLORS, agenda, type AgendaItem } from '../../engine/calendar';
import { DAY, MONTHS, WEEKDAYS, WEEKDAYS_SHORT, dateParts, dayKey, fmtDate, fmtTime, mk, startOfDay, weekday, MIN } from '../../engine/time';
import { addCommitment, editCommitment, removeCommitment } from '../../engine/actions';
import { Card, Modal, Seg, usePaged } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';
import { RoundAgenda } from './RoundAgenda';
import { useNav } from '../nav';

type View = 'prox' | 'rodada' | 'mes' | 'semana' | 'dia';
type Edit = { id: string; title: string; start: number; dur: number };
const NOISE = ['contas', 'feriado', 'aniversario', 'hospedagem'];

const LEGEND: [keyof typeof AGENDA_COLORS, string][] = [
  ['jogo', 'Jogo do time'], ['jogo-ingresso', 'Jogo com ingresso'], ['trabalho', 'Trabalho'], ['viagem', 'Viagem'],
  ['hospedagem', 'Hospedagem'], ['feriado', 'Feriado/folga'], ['aniversario', 'Aniversário'], ['contas', 'Contas e finanças'], ['compromisso', 'Compromisso'], ['passeio', 'Passeio'], ['aluguel', 'Aluguel de carro'],
];

export function CalendarScreen() {
  const g = useGame((s) => s.game)!;
  const skipTo = useGame((s) => s.skipTo);
  const run = useGame((s) => s.run);
  const nav = useNav();
  const [view, setView] = useState<View>(nav.sub === 'rodada' ? 'rodada' : 'prox');
  const [sel, setSel] = useState(startOfDay(g.now));
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [onlyKey, setOnlyKey] = useState(true);
  const [match, setMatch] = useState<string | null>(null);
  const { y, m } = dateParts(sel);

  const range = useMemo(() => {
    if (view === 'mes') {
      const first = mk(y, m, 1);
      const start = first - weekday(first) * DAY;
      return [start, start + 42 * DAY] as const;
    }
    if (view === 'semana') {
      const start = sel - weekday(sel) * DAY;
      return [start, start + 7 * DAY] as const;
    }
    if (view === 'prox') return [startOfDay(g.now), startOfDay(g.now) + 30 * DAY] as const;
    return [sel, sel + DAY] as const;
  }, [g.now, view, sel, y, m]);
  const [hide, setHide] = useState<string[]>([]);
  const allItems = useMemo(() => agenda(g, range[0], range[1]), [g, range]);
  const items = useMemo(() => allItems.filter((i) => !hide.includes(i.kind)), [allItems, hide]);
  const dayItems = (d: number) => items.filter((i) => i.start < d + DAY && i.end > d);
  const today = startOfDay(g.now);

  const shift = (dir: number) => {
    if (view === 'prox') return;
    if (view === 'mes') setSel(mk(y, m + dir, 1));
    else setSel(sel + dir * (view === 'semana' ? 7 : 1) * DAY);
  };

  const upcoming = useMemo(() => items.filter((i) => i.end > g.now && (!onlyKey || !NOISE.includes(i.kind))).sort((a, b) => a.start - b.start), [items, g.now, onlyKey]);
  const nextGame = useMemo(() => agenda(g, g.now, g.now + 120 * DAY).filter((i) => i.kind.startsWith('jogo') && i.end > g.now).sort((a, b) => a.start - b.start)[0], [g]);
  const nextTrip = useMemo(() => agenda(g, g.now, g.now + 120 * DAY).filter((i) => i.kind === 'viagem' && i.end > g.now).sort((a, b) => a.start - b.start)[0], [g]);
  const openEdit = (it: AgendaItem) => {
    const c = g.commitments.find((x) => x.id === it.ref);
    if (c) setEdit({ id: c.id, title: c.title, start: c.start, dur: Math.round((c.end - c.start) / MIN) });
  };
  const jump = (it: AgendaItem) => { setSel(startOfDay(it.start)); setView('dia'); };
  const days = Array.from(new Set(upcoming.map((i) => startOfDay(Math.max(i.start, g.now)))));
  const [shownDays, moreDays] = usePaged(days, 7);
  const conflicts = allItems.filter((i) => i.conflict && i.end > g.now);

  const head = (
    <div className="row between wrap">
      <h2 className="page-title">Calendário</h2>
      <Seg value={view} onChange={setView} options={[{ id: 'prox', label: 'Próximos' }, { id: 'rodada', label: '🔔 Rodada' }, { id: 'dia', label: 'Dia' }, { id: 'semana', label: 'Semana' }, { id: 'mes', label: 'Mês' }]} />
    </div>
  );
  if (view === 'rodada') return <div className="stack">{head}<RoundAgenda /></div>;

  return (
    <div className="stack">
      {head}
      <div className="row between" style={view === 'prox' ? { display: 'none' } : undefined}>
        <button className="icon-btn" onClick={() => shift(-1)} aria-label="Anterior"><ChevronLeft size={18} /></button>
        <div className="bold center">
          {view === 'prox' ? 'Próximos 30 dias' : view === 'mes' ? `${MONTHS[m - 1]} de ${y}` : view === 'semana' ? `Semana de ${fmtDate(range[0])}` : `${WEEKDAYS[weekday(sel)]}, ${fmtDate(sel)}`}
        </div>
        <button className="icon-btn" onClick={() => shift(1)} aria-label="Próximo"><ChevronRight size={18} /></button>
      </div>
      <div className="row wrap">
        <button className="btn sm" onClick={() => setSel(today)}>Hoje</button>
        <button className="btn sm" onClick={() => setAdding(true)}><Plus size={14} /> Compromisso</button>
        {sel > today && <button className="btn sm" onClick={() => skipTo(sel + 7 * 60 * MIN, `Até ${fmtDate(sel)} 7h`)}>⏩ Avançar até {fmtDate(sel)} 7h</button>}
      </div>

      <div className="row wrap" style={{ gap: 6 }} aria-label="Filtrar calendário">
        {LEGEND.map(([k, label]) => (
          <button key={k} type="button" className={`chip ${hide.includes(k) ? '' : 'on'}`} onClick={() => setHide(hide.includes(k) ? hide.filter((x) => x !== k) : [...hide, k])}>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: AGENDA_COLORS[k], marginRight: 4 }} />{label}
          </button>
        ))}
      </div>

      {conflicts.length > 0 && (
        <div className="notice bad"><span>⚠️</span><div className="small">{conflicts.length} compromisso(s) em conflito neste período. Ex.: {conflicts[0].title} em {fmtDate(conflicts[0].start)}. Negocie folga na aba Trabalho ou ajuste a viagem.</div></div>
      )}

      {view === 'prox' && (
        <>
          <div className="grid g2 collapse">
            <button className="agenda-item" style={{ textAlign: 'left' }} disabled={!nextGame} onClick={() => nextGame && jump(nextGame)}>
              <span className="stripe" style={{ background: AGENDA_COLORS[nextGame?.kind ?? 'jogo'] }} />
              <div className="grow"><div className="tiny muted">⚽ Próximo jogo</div><div className="bold small">{nextGame ? nextGame.title : 'Sem jogo marcado'}</div>{nextGame && <div className="tiny muted">{fmtDate(nextGame.start)} {fmtTime(nextGame.start)}</div>}</div>
            </button>
            <button className="agenda-item" style={{ textAlign: 'left' }} disabled={!nextTrip} onClick={() => nextTrip && jump(nextTrip)}>
              <span className="stripe" style={{ background: AGENDA_COLORS.viagem }} />
              <div className="grow"><div className="tiny muted">✈️ Próxima viagem</div><div className="bold small">{nextTrip ? nextTrip.title : 'Nenhuma viagem'}</div>{nextTrip && <div className="tiny muted">{fmtDate(nextTrip.start)} {fmtTime(nextTrip.start)}</div>}</div>
            </button>
          </div>
          <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={onlyKey} onChange={(e) => setOnlyKey(e.target.checked)} /> Esconder contas, feriados e aniversários</label>
          {upcoming.length === 0 && <p className="muted small">Nada nos próximos 30 dias.</p>}
          {shownDays.map((d) => (
            <Card key={d} title={d === today ? `Hoje, ${fmtDate(d)}` : d === today + DAY ? `Amanhã, ${fmtDate(d)}` : `${WEEKDAYS[weekday(d)]}, ${fmtDate(d)}`}>
              <DayTimeline items={upcoming.filter((i) => startOfDay(Math.max(i.start, g.now)) === d)} onMatch={setMatch} onRemove={(id) => run((s) => removeCommitment(s, id))} onEdit={openEdit} />
            </Card>
          ))}
          {moreDays}
        </>
      )}

      {view === 'mes' && (
        <div className="card" style={{ padding: 10 }}>
          <div className="cal-grid">
            {WEEKDAYS_SHORT.map((w) => <div key={w} className="cal-head">{w}</div>)}
            {Array.from({ length: 42 }, (_, i) => {
              const d = range[0] + i * DAY;
              const its = dayItems(d).filter((x) => x.kind !== 'hospedagem');
              const dp = dateParts(d);
              return (
                <div key={i} className={`cal-cell ${dp.m !== m ? 'other' : ''} ${d === today ? 'today' : ''} ${d === sel ? 'sel' : ''}`} onClick={() => setSel(d)}>
                  <div className="d">{dp.d}</div>
                  {its.slice(0, 3).map((it) => (
                    <div key={it.id} className={`cal-ev ${it.conflict ? 'conflict' : ''}`} style={{ background: AGENDA_COLORS[it.kind] }}>{it.title}</div>
                  ))}
                  {its.length > 3 && <div className="tiny muted">+{its.length - 3}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === 'semana' && (
        <div className="week">
          {Array.from({ length: 7 }, (_, i) => {
            const d = range[0] + i * DAY;
            return (
              <div key={i} className={`card flat ${d === today ? 'today' : ''}`} style={{ padding: 8, minHeight: 160, borderColor: d === today ? 'var(--accent)' : undefined }} onClick={() => setSel(d)}>
                <div className="bold small">{WEEKDAYS_SHORT[weekday(d)]} {dateParts(d).d}</div>
                <div className="col" style={{ gap: 4, marginTop: 6 }}>
                  {dayItems(d).map((it) => <MiniItem key={it.id} it={it} onClick={() => it.kind.startsWith('jogo') && it.ref && setMatch(it.ref)} />)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view !== 'prox' && <Card title={`${WEEKDAYS[weekday(sel)]}, ${fmtDate(sel)}`}>
        <DayTimeline items={dayItems(sel)} onMatch={setMatch} onRemove={(id) => run((s) => removeCommitment(s, id))} onEdit={openEdit} />
      </Card>}

      <Card>
        <div className="row wrap" style={{ gap: 10 }}>
          {LEGEND.map(([k, l]) => <span key={k} className="row tiny" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: AGENDA_COLORS[k] }} />{l}</span>)}
          <span className="row tiny" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, outline: '2px solid var(--bad)' }} />Conflito</span>
        </div>
      </Card>

      {adding && <AddCommitment day={sel} onClose={() => setAdding(false)} />}
      {edit && <AddCommitment day={startOfDay(edit.start)} edit={edit} onClose={() => setEdit(null)} />}
      {match && <MatchDetail fixtureId={match} onClose={() => setMatch(null)} />}
    </div>
  );
}

function MiniItem({ it, onClick }: { it: AgendaItem; onClick?: () => void }) {
  return (
    <div className={`agenda-item ${it.conflict ? 'conflict' : ''}`} style={{ padding: 6 }} onClick={onClick}>
      <span className="stripe" style={{ background: AGENDA_COLORS[it.kind] }} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="tiny bold ellipsis">{it.title}</div>
        <div className="tiny muted">{it.allDay ? 'dia todo' : fmtTime(it.start)}</div>
      </div>
    </div>
  );
}

function DayTimeline({ items, onMatch, onRemove, onEdit }: { items: AgendaItem[]; onMatch: (id: string) => void; onRemove: (id: string) => void; onEdit: (it: AgendaItem) => void }) {
  if (!items.length) return <p className="muted small">Dia livre. Que tal marcar algo com os amigos?</p>;
  return (
    <div className="col">
      {items.map((it) => (
        <div key={it.id} className={`agenda-item ${it.conflict ? 'conflict' : ''}`} onClick={() => it.kind.startsWith('jogo') && it.ref && onMatch(it.ref)} style={{ cursor: it.kind.startsWith('jogo') ? 'pointer' : undefined }}>
          <span className="stripe" style={{ background: AGENDA_COLORS[it.kind] }} />
          <div className="grow">
            <div className="bold small">{it.title} {it.conflict && <span className="chip bad tiny">conflito</span>}</div>
            {it.subtitle && <div className="tiny muted">{it.subtitle}</div>}
          </div>
          <div className="right tiny muted">{it.allDay ? 'dia todo' : `${fmtTime(it.start)} – ${fmtTime(it.end)}`}</div>
          {it.kind === 'compromisso' && it.ref && <button className="icon-btn" onClick={(e) => { e.stopPropagation(); onEdit(it); }} aria-label="Editar"><Pencil size={14} /></button>}
          {(it.kind === 'compromisso' || it.kind === 'passeio') && it.ref && <button className="icon-btn" onClick={(e) => { e.stopPropagation(); onRemove(it.ref!); }} aria-label="Remover"><Trash2 size={14} /></button>}
        </div>
      ))}
    </div>
  );
}

function AddCommitment({ day, edit, onClose }: { day: number; edit?: Edit; onClose: () => void }) {
  const run = useGame((s) => s.run);
  const [title, setTitle] = useState(edit?.title ?? '');
  const [kind, setKind] = useState<'pessoal' | 'consulta' | 'familia' | 'social'>('pessoal');
  const [date, setDate] = useState(dayKey(edit ? edit.start : day));
  const [time, setTime] = useState(edit ? fmtTime(edit.start) : '10:00');
  const [dur, setDur] = useState(edit?.dur ?? 60);
  const submit = () => {
    const [hh, mm] = time.split(':').map(Number);
    const start = Date.parse(date + 'T00:00:00Z') + (hh * 60 + mm) * MIN;
    if (edit) { if (run((s) => editCommitment(s, edit.id, title, start, dur))) onClose(); return; }
    if (run((s) => addCommitment(s, title || (kind === 'consulta' ? 'Consulta médica' : 'Compromisso'), kind, start, dur))) onClose();
  };
  return (
    <Modal title={edit ? 'Editar compromisso' : 'Novo compromisso'} onClose={onClose}>
      <div className="stack">
        <div className="field"><label>Título</label><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Dentista, aniversário da avó..." /></div>
        {!edit && <div className="row wrap" style={{ gap: 6 }}>
          {[['Dentista', 'consulta'], ['Almoço em família', 'familia'], ['Churrasco', 'social'], ['Academia', 'pessoal']].map(([n, k]) => <button key={n} className="btn sm" onClick={() => { setTitle(n); setKind(k as typeof kind); }}>{n}</button>)}
        </div>}
        <div className="field" style={edit ? { display: 'none' } : undefined}><label>Tipo</label>
          <Seg value={kind} onChange={setKind} options={[{ id: 'pessoal', label: 'Pessoal' }, { id: 'consulta', label: 'Consulta (R$ 150)' }, { id: 'familia', label: 'Família' }, { id: 'social', label: 'Social' }]} />
        </div>
        <div className="grid g3 collapse">
          <div className="field"><label>Data</label><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="field"><label>Horário</label><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
          <div className="field"><label>Duração</label>
            <select className="input" value={dur} onChange={(e) => setDur(Number(e.target.value))}>
              {[30, 60, 90, 120, 180, 240].map((d) => <option key={d} value={d}>{d >= 60 ? `${d / 60}h` : `${d} min`}</option>)}
            </select>
          </div>
        </div>
        <p className="tiny dim" style={{ margin: 0 }}>Compromissos ocupam o personagem: se cair no horário de trabalho, conta como falta.</p>
        <button className="btn primary" onClick={submit}>{edit ? 'Salvar' : 'Agendar'}</button>
      </div>
    </Modal>
  );
}
