import { useState } from 'react';
import { Tip } from '../tips';
import { Award, Cake, CalendarClock, ChevronLeft, ChevronRight, Gift as GiftIcon, ScrollText } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { ACHIEVEMENTS } from '../../data/progression';
import { AGENDA_COLORS } from '../../engine/calendar';
import { claimReward, ensureLifeUp, nextAchievements, pendingRewards, recapNow, rewardOf, upcomingBirthdays, weekRoutine, weekStart, catName } from '../../engine/lifeUp';
import { DAY, WEEKDAYS_SHORT, dateParts, fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Card, Empty, GroupTabs, Notice, Stat } from './../components/ui';
import { GiftModal, PixModal } from './GiftPix';

type Sub = 'rotina' | 'aniv' | 'ano';

export function PlanScreen({ initial = 'rotina' as Sub }) {
  const [sub, setSub] = useState<Sub>(initial);
  return (
    <div className="stack">
      <GroupTabs value={sub} onChange={setSub} groups={[
        { id: 'rotina', label: '🗓️ Rotina da semana', items: [{ id: 'rotina', label: 'Rotina da semana' }] },
        { id: 'aniv', label: '🎂 Aniversários', items: [{ id: 'aniv', label: 'Aniversários' }] },
        { id: 'ano', label: '📊 Resumo do ano', items: [{ id: 'ano', label: 'Resumo do ano' }] },
      ]} />
      {sub === 'rotina' && <WeekRoutine />}
      {sub === 'aniv' && <Birthdays />}
      {sub === 'ano' && <YearSummary />}
    </div>
  );
}

const H0 = 6;
const H1 = 24;
const KIND_NAME: Record<string, string> = { trabalho: 'Trabalho', 'hora-extra': 'Hora extra', jogo: 'Jogo', 'jogo-ingresso': 'Jogo (ingresso)', viagem: 'Viagem', compromisso: 'Compromisso', atividade: 'Atividade', passeio: 'Passeio', aluguel: 'Carro alugado', ferias: 'Férias', folga: 'Folga' };

/** 45. Rotina semanal visual: horas ocupadas por dia e linha do tempo. */
export function WeekRoutine() {
  const g = useGame((s) => s.game)!;
  const [off, setOff] = useState(0);
  const start = weekStart(g.now) + off * 7 * DAY;
  const w = weekRoutine(g, start);
  const today = weekStart(g.now) === start ? Math.floor((g.now - start) / DAY) : -1;
  return (
    <div className="stack">
      <div className="row between">
        <button className="icon-btn" onClick={() => setOff(off - 1)} aria-label="Semana anterior"><ChevronLeft size={18} /></button>
        <div className="bold center">{off === 0 ? 'Esta semana' : `Semana de ${fmtDate(start)}`}</div>
        <button className="icon-btn" onClick={() => setOff(off + 1)} aria-label="Próxima semana"><ChevronRight size={18} /></button>
      </div>
      <div className="grid g4">
        <Stat label="Trabalho" value={`${w.work} h`} />
        <Stat label="Futebol e viagem" value={`${w.fut} h`} tone="gold" />
        <Stat label="Outros compromissos" value={`${w.other} h`} />
        <Stat label="Tempo livre" value={`${w.free} h`} tone="good" sub="já sem 8h de sono/dia" />
      </div>
      {w.conflicts > 0 && <Notice tone="bad" icon="⚠️">{w.conflicts} compromisso(s) em conflito nesta semana. Veja no Calendário.</Notice>}
      <Card title="Linha do tempo" icon={<CalendarClock size={20} />} aside={`mais cheio: ${WEEKDAYS_SHORT[new Date(w.heaviest.day).getUTCDay()]} (${Math.round(w.heaviest.busy * 10) / 10} h)`}>
        <div className="lm-week" role="img" aria-label="Rotina da semana">
          <div className="lm-hours">{Array.from({ length: H1 - H0 + 1 }, (_, i) => (i % 3 === 0 ? <span key={i} style={{ top: `${(i / (H1 - H0)) * 100}%` }}>{H0 + i}h</span> : null))}</div>
          {w.days.map((d, i) => (
            <div key={d.day} className={`lm-day ${i === today ? 'today' : ''}`}>
              <div className="lm-dh">{WEEKDAYS_SHORT[i]}<small>{dateParts(d.day).d}</small></div>
              <div className="lm-col">
                {d.blocks.map((b) => {
                  const from = Math.max(H0, b.from);
                  const to = Math.min(H1, b.to);
                  if (to <= from) return null;
                  return <div key={b.id} className="lm-blk" title={`${b.title} ${Math.floor(b.from)}h–${Math.ceil(b.to)}h`} style={{ top: `${((from - H0) / (H1 - H0)) * 100}%`, height: `${Math.max(2, ((to - from) / (H1 - H0)) * 100)}%`, background: AGENDA_COLORS[b.kind as keyof typeof AGENDA_COLORS] ?? '#a0a0b8' }} />;
                })}
              </div>
              <div className="tiny muted center">{Math.round(d.free * 10) / 10}h livre</div>
            </div>
          ))}
        </div>
        <div className="row wrap tiny muted mt" style={{ gap: 10 }}>
          {Array.from(new Set(w.days.flatMap((d) => d.blocks.map((b) => b.kind)))).map((k) => <span key={k}><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: AGENDA_COLORS[k as keyof typeof AGENDA_COLORS] ?? '#a0a0b8', marginRight: 4 }} />{KIND_NAME[k] ?? k}</span>)}
        </div>
        {w.days.every((d) => d.blocks.length === 0) && <Empty>Semana livre: nada marcado.</Empty>}
      </Card>
    </div>
  );
}

/** 46. Aniversários com lembrete e presente. */
export function Birthdays() {
  const g = useGame((s) => s.game)!;
  const [sheet, setSheet] = useState<{ id: string; kind: 'gift' | 'pix' } | null>(null);
  const list = upcomingBirthdays(g, 90);
  return (
    <div className="stack">
      {sheet?.kind === 'gift' && <GiftModal id={sheet.id} onClose={() => setSheet(null)} onPix={() => setSheet({ id: sheet.id, kind: 'pix' })} />}
      {sheet?.kind === 'pix' && <PixModal id={sheet.id} onClose={() => setSheet(null)} onGift={() => setSheet({ id: sheet.id, kind: 'gift' })} />}
      <Card title="Próximos aniversários" icon={<Cake size={20} />} aside="aviso 7 dias e 1 dia antes">
        {list.length === 0 && <Empty>Nenhum aniversário nos próximos 90 dias.</Empty>}
        <div className="list">
          {list.map((b) => (
            <div key={b.id || 'eu'} className="list-item">
              <div style={{ fontSize: 24 }}>{b.emoji}</div>
              <div className="grow">
                <div className="bold small">{b.name} <span className="tiny muted">{b.role}</span></div>
                <div className="tiny muted">{b.days === 0 ? 'Hoje! 🎉' : b.days === 1 ? 'Amanhã' : `Em ${b.days} dias`} • {fmtDate(b.t)} • faz {b.age} anos</div>
              </div>
              {!b.self && <button className="btn sm primary" onClick={() => setSheet({ id: b.id, kind: 'gift' })}><GiftIcon size={14} /> Presentear</button>}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/** 50. Resumo do ano. */
export function YearSummary() {
  const g = useGame((s) => s.game)!;
  const L = ensureLifeUp(g);
  const done = Object.keys(L.recaps).sort().reverse();
  const [pick, setPick] = useState<string | 'agora'>('agora');
  const now = recapNow(g);
  const rec = pick === 'agora' ? now : L.recaps[pick];
  return (
    <div className="stack">
      <div className="row wrap" style={{ gap: 6 }}>
        <button className={`chip ${pick === 'agora' ? 'on' : ''}`} onClick={() => setPick('agora')}>{now?.year ?? dateParts(g.now).y} (em andamento)</button>
        {done.map((y) => <button key={y} className={`chip ${pick === y ? 'on' : ''}`} onClick={() => setPick(y)}>{y}</button>)}
      </div>
      {!rec ? <Empty>O resumo começa a ser montado hoje e fecha em 1º de janeiro.</Empty> : (
        <Card title={`Seu ${rec.year}`} icon={<ScrollText size={20} />} aside={pick === 'agora' ? 'parcial' : 'fechado'}>
          <div className="grid g3">
            <Stat label="Jogos no estádio" value={rec.games} />
            <Stat label="Viagens" value={rec.trips} />
            <Stat label="Estádios novos" value={rec.newStadiums} />
            <Stat label="Entrou" value={brl(rec.income)} tone="good" />
            <Stat label="Gastou" value={brl(rec.expense)} />
            <Stat label="Patrimônio" value={`${rec.netEnd >= rec.netStart ? '+' : '−'}${brl(Math.abs(rec.netEnd - rec.netStart))}`} tone={rec.netEnd >= rec.netStart ? 'good' : 'bad'} sub={`${brl(rec.netStart)} → ${brl(rec.netEnd)}`} />
          </div>
          {rec.topCats.length > 0 && <p className="small mt">Onde o dinheiro foi: {rec.topCats.map(([c, v]) => `${catName(c)} ${brl(v)}`).join(' • ')}.</p>}
          <p className="small">XP de torcedor: <b>+{rec.xp}</b> • Amigos novos: <b>{rec.friends >= 0 ? rec.friends : 0}</b> • Guardado (poupança + metas): <b>{brl(rec.savedEnd)}</b> • Eventos no trabalho: <b>{rec.workEvents}</b></p>
          <div className="tiny upper muted mt">Conquistas do ano ({rec.achievements.length}) • recompensas {brl(rec.rewards)}</div>
          <div className="row wrap" style={{ gap: 6 }}>
            {rec.achievements.length === 0 && <span className="tiny muted">Nenhuma ainda.</span>}
            {rec.achievements.map((id) => { const a = ACHIEVEMENTS.find((x) => x.id === id)!; return <span key={id} className="chip on" title={a.desc}>{a.emoji} {a.name}</span>; })}
          </div>
        </Card>
      )}
    </div>
  );
}

/** 49. Conquistas com recompensa visível. */
export function RewardsCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const pend = pendingRewards(g);
  const L = ensureLifeUp(g);
  const total = Object.values(L.rewards).reduce((a, b) => a + b, 0);
  const next = nextAchievements(g, 3);
  return (
    <Card title="Recompensas" icon={<Award size={20} />} aside={`${brl(total)} recebidos`}>
      <Tip className="small">Cada conquista paga dinheiro na hora: <b>3× o XP</b> dela, em reais.</Tip>
      {pend.length > 0 && (
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="small">{pend.length} recompensa(s) antiga(s) para resgatar ({brl(pend.reduce((a, x) => a + rewardOf(x), 0))}).</span>
          <button className="btn sm primary" onClick={() => run((s) => { let n = 0; for (const a of pendingRewards(s)) if (claimReward(s, a.id).ok) n++; return { ok: true, msg: `${n} recompensas resgatadas.` }; })}>Resgatar todas</button>
        </div>
      )}
      {next.length > 0 && <div className="tiny muted mt">Mais próximas: {next.map((a) => `${a.emoji} ${a.name} (${brl(rewardOf(a))})`).join(' • ')}</div>}
    </Card>
  );
}

/** 44. Últimos acontecimentos no trabalho. */
export function WorkLogCard() {
  const g = useGame((s) => s.game)!;
  const w = ensureLifeUp(g).work;
  return (
    <Card title="Dia a dia no trabalho" icon={<ScrollText size={20} />} aside={`${w.count} acontecimentos`}>
      {w.log.length === 0 ? <Empty>Reuniões, pedidos de colegas, clientes difíceis e plantões aparecem por aqui. Suas escolhas mexem no desempenho.</Empty> : (
        <div className="list">{w.log.slice(0, 6).map((l, i) => <div key={i} className="info-line">{l.emoji} {l.text} <span className="tiny muted">{fmtDate(l.t)}</span></div>)}</div>
      )}
    </Card>
  );
}
