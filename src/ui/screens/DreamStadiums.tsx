import { useCalmGame } from '../../store/calmGame';
import { Tip } from '../tips';
// Viagens › Estádios dos sonhos: lista de desejos, coleções, selos e planejamento.

import { useState } from 'react';
import { Camera, Star } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { cityById } from '../../data/cities';
import { KIND_META } from '../../data/attractions';
import { countryOf } from '../../data/international';
import { clubById } from '../../data/clubs';
import { DREAM_SETS, DREAM_STADIUMS, type DreamScope } from '../../data/dreamStadiums';
import { TIER_LABEL, dreamCounts, dreamEstimate, dreamPoints, dreamRank, dreamStatus, nextDream, prioritizeWish, setProgress, toggleWish, ensureDream, type DreamStatus } from '../../engine/dream';
import { visitNow } from '../../engine/tourism';
import { fmtDate, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Empty, Seg, SimTag, usePaged } from '../components/ui';
import '../dream.css';

type Filter = 'todos' | 'faltam' | 'conhecidos' | 'perto' | 'jogo';
type Scope = DreamScope | 'todos' | 'desejos';

export function DreamStadiums({ onTours, onPlan, onDayTrip, onDocs, onGame }: {
  onTours: (cityId: string) => void;
  onPlan: (cityId: string, nights: number) => void;
  onDayTrip: (cityId: string) => void;
  onDocs: () => void;
  onGame: (fixtureId: string) => void;
}) {
  const g = useCalmGame();
  const run = useGame((s) => s.run);
  const [scope, setScope] = useState<Scope>('todos');
  const [filter, setFilter] = useState<Filter>('todos');
  const [setSel, setSetSel] = useState<string | null>(null);
  const c = dreamCounts(g);
  const pts = dreamPoints(g);
  const rank = dreamRank(pts);
  const next = nextDream(g);
  const dr = ensureDream(g);
  const all = DREAM_STADIUMS.map((d) => dreamStatus(g, d));
  let list = all.filter((x) => (scope === 'todos' ? true : scope === 'desejos' ? x.wish > 0 : x.d.scope === scope));
  if (setSel) list = list.filter((x) => x.d.sets.includes(setSel));
  list = list.filter((x) => filter === 'todos' ? true : filter === 'faltam' ? !x.stamp : filter === 'conhecidos' ? !!x.stamp : filter === 'perto' ? x.km <= 450 && !x.stamp : !!x.next);
  if (scope === 'desejos') list = [...list].sort((a, b) => a.wish - b.wish);
  const [shown, more] = usePaged(list, 6, `${scope}|${filter}|${setSel}`);
  return (
    <div className="stack">
      <div className="dr-hero">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="upper tiny" style={{ opacity: 0.8 }}>Estádio dos sonhos</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 20 }}>{c.done === 0 ? 'Quais estádios você quer conhecer?' : `${c.done} de ${c.total} estádios conhecidos`}</h3>
            <div className="tiny" style={{ opacity: 0.85 }}>{rank.name} • {pts} pontos de colecionador</div>
          </div>
          <SimTag>estádios reais • custos simulados</SimTag>
        </div>
        <Bar value={c.done} max={c.total} tone="gold" thin />
        <div className="row wrap small" style={{ gap: 12, marginTop: 6 }}>
          <span>🇧🇷 {c.brasil.done}/{c.brasil.total}</span>
          <span>🌍 {c.mundo.done}/{c.mundo.total}</span>
          <span>🎟️ {c.games} vendo jogo</span>
          <span>⭐ {dr.wishes.length} desejo(s)</span>
        </div>
        {next && (
          <div className="dr-next">
            <span className="tiny upper">Próximo sonho</span>
            <b>{next.emoji} {next.name}</b>
            <span className="tiny">{cityById(next.cityId).name}{cityById(next.cityId).country !== 'Brasil' ? `, ${cityById(next.cityId).country}` : ''}</span>
            <button className="btn sm primary" onClick={() => onPlan(next.cityId, next.nights)}>Montar viagem</button>
          </div>
        )}
      </div>

      <div className="dr-sets">
        {DREAM_SETS.map((s) => {
          const p = setProgress(g, s.id);
          const done = p.done >= p.total;
          return (
            <button key={s.id} className={`dr-set ${setSel === s.id ? 'on' : ''} ${done ? 'done' : ''}`} onClick={() => setSetSel(setSel === s.id ? null : s.id)} title={s.desc}>
              <span style={{ fontSize: 22 }}>{done ? '🏅' : s.emoji}</span>
              <b className="tiny">{s.name}</b>
              <span className="tiny muted">{p.done}/{p.total}</span>
              <Bar value={p.done} max={p.total} tone={done ? 'gold' : 'good'} thin />
            </button>
          );
        })}
      </div>

      <Seg<Scope> value={scope} onChange={setScope} options={[{ id: 'todos', label: `Todos (${c.total})` }, { id: 'brasil', label: `🇧🇷 Brasil` }, { id: 'mundo', label: `🌍 Mundo` }, { id: 'desejos', label: `⭐ Desejos (${dr.wishes.length})` }]} />
      <div className="filter-row">
        {([['todos', 'Todos'], ['faltam', '📍 Falta conhecer'], ['conhecidos', '✓ Conhecidos'], ['perto', '🚌 Mais perto'], ['jogo', '🎟️ Tem jogo do meu time']] as [Filter, string][]).map(([k, l]) => (
          <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
        {setSel && <button className="chip on" onClick={() => setSetSel(null)}>✕ {DREAM_SETS.find((x) => x.id === setSel)?.name}</button>}
      </div>

      <div className="stay-grid">
        {shown.map((x) => (
          <DreamCard key={x.d.id} st={x} onTours={onTours} onPlan={onPlan} onDayTrip={onDayTrip} onDocs={onDocs} onGame={onGame} onVisit={() => run((s) => visitNow(s, x.d.spotId))} />
        ))}
      </div>
      {more}
      {list.length === 0 && <Empty>{scope === 'desejos' ? 'Nenhum desejo ainda. Toque na ⭐ de um estádio para marcar.' : 'Nenhum estádio com esse filtro.'}</Empty>}
      <Tip className="tiny dim">O estádio vale quando você assiste a um jogo nele ou faz o tour (Passeios). O selo vai para o Passaporte, rende XP, reputação e uma foto na galeria do celular. Conclua uma coleção para ganhar conquista e um quadro na estante.</Tip>
    </div>
  );
}

function DreamCard({ st, onTours, onPlan, onDayTrip, onDocs, onGame, onVisit }: {
  st: DreamStatus;
  onTours: (cityId: string) => void;
  onPlan: (cityId: string, nights: number) => void;
  onDayTrip: (cityId: string) => void;
  onDocs: () => void;
  onGame: (fixtureId: string) => void;
  onVisit: () => void;
}) {
  const g = useCalmGame();
  const run = useGame((s) => s.run);
  const { d } = st;
  const city = cityById(d.cityId);
  const ct = countryOf(city.country);
  const [est, setEst] = useState<ReturnType<typeof dreamEstimate> | null>(null);
  const fx = st.next;
  return (
    <div className={`stay-card spot-card dr-card ${st.stamp ? 'visited' : ''} tier${d.tier}`}>
      <div className="stay-cover" style={{ background: KIND_META.futebol.grad }}>
        <span className="stay-emoji big">{d.emoji}</span>
        <span className="stay-kind">{ct.flag} {TIER_LABEL[d.tier]}</span>
        {st.stamp && <span className="stay-tag">✓ Selo {st.stamp.how === 'jogo' ? '🎟️' : '📸'}</span>}
        <button className={`dr-wish ${st.wish ? 'on' : ''}`} aria-label={st.wish ? 'Tirar dos desejos' : 'Marcar desejo'} disabled={!!st.stamp} onClick={() => run((s) => toggleWish(s, d.id))}>
          <Star size={18} fill={st.wish ? 'currentColor' : 'none'} />{st.wish ? <i>{st.wish}</i> : null}
        </button>
      </div>
      <div className="stay-body">
        <b>{d.name}</b>
        <span className="tiny muted">{city.name}{city.country !== 'Brasil' ? `, ${city.country}` : ` – ${city.state}`} • {st.km.toLocaleString('pt-BR')} km de casa</span>
        <span className="tiny">{d.why}</span>
        <div className="row wrap" style={{ gap: 4 }}>
          <span className="chip tiny">👥 {d.capacity.toLocaleString('pt-BR')}</span>
          <span className="chip tiny">📅 {d.opened}</span>
          <span className="chip tiny">⚽ {d.home}</span>
          {st.dayTrip && !st.stamp && <span className="chip tiny good">🔁 Dá bate e volta</span>}
          {st.doc && <span className={`chip tiny ${st.doc.ok ? 'good' : 'bad'}`} title={st.doc.msg}>🛂 {st.doc.ok ? 'Documento ok' : 'Documento'}</span>}
          {city.altitude && <span className="chip tiny warn">⛰️ {city.altitude.toLocaleString('pt-BR')} m</span>}
        </div>
        {st.stamp && <span className="tiny good">Carimbado em {fmtDate(st.stamp.t)} ({st.stamp.how === 'jogo' ? 'vendo um jogo' : 'no tour'}).</span>}
        {fx && !st.stamp && (
          <button className="dr-game" onClick={() => onGame(fx.id)}>
            🎟️ <b>{clubById(fx.home).short} x {clubById(fx.away).short}</b> • {fmtWeekdayDate(fx.kickoff)} {fmtTime(fx.kickoff)}
            <span className="tiny"> • montar viagem para o jogo ›</span>
          </button>
        )}
        <div className="stay-price">
          <div>
            {est ? <><b className="gold">{brl(est.total)}</b><div className="tiny muted">{est.nights} noite(s) de {est.go === 'aviao' ? 'avião' : est.go === 'onibus' ? 'ônibus' : 'carro'}, hotel, comida e tour (ida em ~30 dias)</div></>
              : !st.stamp ? <button className="btn sm ghost" onClick={() => setEst(dreamEstimate(g, d))}>💰 Quanto custa?</button> : null}
          </div>
          <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end' }}>
            {st.wish > 1 && <button className="btn sm ghost" onClick={() => run((s) => prioritizeWish(s, d.id))}>⬆ Prioridade</button>}
            <button className="btn sm" onClick={() => onTours(d.cityId)}><Camera size={14} /> Passeios</button>
            {st.inCity && st.spot && !st.stamp && <button className="btn sm primary" disabled={!st.open} title={st.open ? '' : 'Fechado agora'} onClick={onVisit}>{st.open ? 'Visitar agora' : 'Tour fechado'}</button>}
            {!st.stamp && st.dayTrip && <button className="btn sm" onClick={() => onDayTrip(d.cityId)}>🔁 Bate e volta</button>}
            {!st.stamp && !st.inCity && (st.doc && !st.doc.ok ? <button className="btn sm primary" onClick={onDocs}>🛂 Documentos</button> : <button className="btn sm primary" onClick={() => onPlan(d.cityId, d.nights)}>Montar viagem</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}
