import { useCalmGame } from '../../store/calmGame';
import { Tip } from '../tips';
import { useMemo, useState } from 'react';
import { clubById } from '../../data/clubs';
import { toggleTvPick } from '../../engine/champions';
import { BROADCAST_KIND } from '../../engine/league';
import { COMP_GROUPS, DEFAULT_FILTER, listOtherGames, type GameFilter, type GameRow, type SortBy, type WhereFilter } from '../../engine/otherGames';
import { packagesForFixture, type TripPackage } from '../../engine/tripPlanner';
import { FULL_TIME } from '../../engine/live';
import { fmtWeekdayDate, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { BrandMark, Card, CompMark, Crest, Empty, Modal, Notice, SimTag, hasBrandLogo } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';
import { PackageModal } from './TripPlanner';

const MODE_LABEL = { local: '🚶 na sua cidade', estrada: '🚌 estrada (ônibus ou carro)', voo: '✈️ avião' } as const;
const WHERE: { id: WhereFilter; label: string }[] = [{ id: 'todos', label: 'Qualquer lugar' }, { id: 'perto', label: 'Perto (até 400 km)' }, { id: 'brasil', label: 'Brasil' }, { id: 'exterior', label: 'Exterior' }];
const SORT: { id: SortBy; label: string }[] = [{ id: 'data', label: 'Data' }, { id: 'destaque', label: 'Destaques' }, { id: 'preco', label: 'Mais barato (ingresso + viagem)' }, { id: 'perto', label: 'Mais perto' }];
const DAYS = [7, 15, 30, 60, 120];

function hoursLabel(h: number) {
  const m = Math.round(h * 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
}

function GameCard({ r, onOpen, onPackage }: { r: GameRow; onOpen: () => void; onPackage: () => void }) {
  const g = useCalmGame();
  const run = useGame((s) => s.run);
  const skipTo = useGame((s) => s.skipTo);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const { go } = useNav();
  const f = r.f;
  const live = !!f.live && g.now >= f.kickoff && g.now < f.kickoff + FULL_TIME * 60000;
  const foreign = r.country !== 'Brasil';
  return (
    <div className="card inner og-card">
      <div className="row" style={{ gap: 6 }}>
        <CompMark comp={f.comp} group={f.group} name={r.label.split(' • ')[0]} height={20} fallback={<span className="tiny muted">{r.label.split(' • ')[0]}</span>} />
        <span className="tiny muted grow ellipsis">{r.label.split(' • ')[1]}</span>
        {f.stage === 'Final' && <span className="chip tiny gold">final</span>}
        {r.hot >= 28 && <span className="chip tiny bad">🔥 destaque</span>}
      </div>
      <div className="list-item clickable" onClick={onOpen} style={{ padding: '6px 0' }}>
        <Crest clubId={f.home} size={32} /><b className="grow">{clubById(f.home).short}</b>
        <span className="small muted">x</span>
        <b className="grow right">{clubById(f.away).short}</b><Crest clubId={f.away} size={32} />
      </div>
      <div className="small">{fmtWeekdayDate(f.kickoff)} • {fmtTime(f.kickoff)}</div>
      <div className="tiny muted">🏟️ {r.stadium} • {r.flag} {r.cityName}</div>
      <div className="og-facts">
        <span className="chip tiny">🎟️ a partir de {brl(r.price)}</span>
        <span className="chip tiny">{MODE_LABEL[r.trip.mode]}{r.trip.mode !== 'local' ? ` • ${r.trip.km.toLocaleString('pt-BR')} km • ${hoursLabel(r.trip.hours)}` : ''}</span>
        {r.trip.mode !== 'local' && <span className="chip tiny">💸 viagem ~{brl(r.trip.cost)} ida e volta</span>}
        {r.trip.nights > 0 && <span className="chip tiny">🛏️ {r.trip.nights} noite(s)</span>}
        {foreign && <span className="chip tiny">🛂 {r.docs?.ok ? 'documento ok' : 'exige passaporte/visto'}</span>}
      </div>
      <div className="row wrap" style={{ gap: 4, margin: '4px 0' }}>
        {f.broadcast.map((b) => hasBrandLogo('tv', b)
          ? <span key={b} className="chip bc-chip"><BrandMark kind="tv" id={b} name={b} height={16} fallback={b} /> <span className="tiny muted">{BROADCAST_KIND[b]}</span></span>
          : <span key={b} className="chip tiny">{b}</span>)}
      </div>
      {r.alerts.map((a, i) => <div key={i} className={`og-alert ${a.tone}`}>{a.tone === 'bad' ? '⛔' : a.tone === 'warn' ? '⚠️' : '💡'} {a.text}</div>)}
      <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
        {live ? <button className="btn sm primary" onClick={() => setLiveOpen(true)}><span className="live-dot" /> Assistir ao vivo</button>
          : <button className={`btn sm${r.tv ? ' primary' : ''}`} onClick={() => run((s) => toggleTvPick(s, s.league.fixtures.find((x) => x.id === f.id)!))}>{r.tv ? '📺 Na minha TV ✓' : '📺 Assistir pela TV'}</button>}
        {r.tv && f.kickoff > g.now && <button className="btn sm" onClick={() => skipTo(f.kickoff, 'Até o apito inicial')}>▶ Ir até o jogo</button>}
        {r.ticket ? <span className="chip good">🎟️ Ingresso garantido</span>
          : <button className="btn sm" disabled={!r.salesOpen} title={r.salesOpen ? '' : 'Vendas ainda não abriram'} onClick={() => go('time', 'ingressos', { fixture: f.id })}>🎟️ Ingresso</button>}
        {r.trip.mode !== 'local' && <button className="btn sm" onClick={() => go('viagens', 'planejar', { fixture: f.id })}>✈️ Viagem</button>}
        {r.trip.mode !== 'local' && <button className="btn sm primary" onClick={onPackage}>🎫 Pacote completo</button>}
        {r.cluster.length > 0 && <button className="btn sm" onClick={() => go('viagens', 'roteiro', { planCity: r.cityId })}>🗺️ Roteiro ({r.cluster.length + 1} jogos)</button>}
      </div>
    </div>
  );
}

/** Aba "Outros jogos": ingresso, TV e logística para qualquer partida do calendário, de qualquer time. */
export function OtherGames() {
  const g = useCalmGame();
  const [flt, setFlt] = useState<GameFilter>(DEFAULT_FILTER);
  const [detail, setDetail] = useState<string | null>(null);
  const [pkgFor, setPkgFor] = useState<string | null>(null);
  const [shown, setShown] = useState(6);
  const day = Math.floor(g.now / 86_400_000);
  const rows = useMemo(() => listOtherGames(g, flt, 200), [day, g.tickets.length, g.tvPicks?.length, g.location.cityId, g.bookings.length, flt]);
  const set = (patch: Partial<GameFilter>) => { setFlt((x) => ({ ...x, ...patch })); setShown(6); };
  const pkgs = useMemo(() => {
    if (!pkgFor) return [];
    const f = g.league.fixtures.find((x) => x.id === pkgFor);
    return f ? packagesForFixture(g, f) : [];
  }, [pkgFor, g]);
  const [chosen, setChosen] = useState<TripPackage | null>(null);
  const { go } = useNav();
  const tvCount = g.tvPicks?.length ?? 0;
  return (
    <div className="stack">
      <Card title="Outros jogos" aside={<SimTag />}>
        <Tip className="tiny dim">Qualquer jogo do calendário, de qualquer time: veja pela TV (até 12 marcados) ou vá ao estádio. Cada jogo mostra preço, como chegar, documentos, avisos de trabalho e conflito com o seu time.</Tip>
        <div className="og-filters">
          <div className="og-chips">
            {COMP_GROUPS.map((c) => <button key={c.id} className={`chip${flt.group === c.id ? ' on' : ''}`} onClick={() => set({ group: c.id })}>{c.emoji} {c.label}</button>)}
          </div>
          <div className="og-grid">
            <div className="field"><label>Onde</label>
              <select className="input" value={flt.where} onChange={(e) => set({ where: e.target.value as WhereFilter })}>{WHERE.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
            <div className="field"><label>Ordenar por</label>
              <select className="input" value={flt.sort} onChange={(e) => set({ sort: e.target.value as SortBy })}>{SORT.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
            <div className="field"><label>Próximos</label>
              <select className="input" value={flt.days} onChange={(e) => set({ days: Number(e.target.value) })}>{DAYS.map((d) => <option key={d} value={d}>{d} dias</option>)}</select></div>
            <div className="field"><label>Buscar clube, cidade ou estádio</label>
              <input className="input" value={flt.q} placeholder="Ex.: Maracanã, Madri, River" onChange={(e) => set({ q: e.target.value })} /></div>
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className={`chip${flt.openOnly ? ' on' : ''}`} onClick={() => set({ openOnly: !flt.openOnly })}>🎟️ Venda aberta</button>
            <button className={`chip${flt.freeDays ? ' on' : ''}`} onClick={() => set({ freeDays: !flt.freeDays })}>🛋️ Sem expediente</button>
            <span className="tiny muted">📺 {tvCount}/12 na TV</span>
          </div>
        </div>
      </Card>
      {rows.length === 0 && <Empty>Nenhum jogo com esses filtros. Aumente os dias ou troque o campeonato.</Empty>}
      <div className="stack">{rows.slice(0, shown).map((r) => <GameCard key={r.f.id} r={r} onOpen={() => setDetail(r.f.id)} onPackage={() => { setChosen(null); setPkgFor(r.f.id); }} />)}</div>
      {rows.length > shown && <button className="btn block" onClick={() => setShown(shown + 12)}>Mostrar mais ({rows.length - shown})</button>}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
      {pkgFor && !chosen && (
        <Modal title="🎫 Pacote completo" onClose={() => setPkgFor(null)} wide>
          {pkgs.length === 0 ? <Notice tone="warn">Sem pacote disponível: o jogo está muito perto, ou você já está na cidade.</Notice> : (
            <div className="stack">
              <Tip className="tiny dim">Passagem, hospedagem e ingresso do jogo, com desconto da agência. Você pode personalizar depois em Viagens.</Tip>
              {pkgs.map((p) => (
                <div key={p.key} className="list-item clickable" onClick={() => setChosen(p)}>
                  <span className="pkg-emoji">{p.tpl.emoji}</span>
                  <div className="grow"><div className="bold small">{p.tpl.name}</div><div className="tiny muted">{p.tpl.nights ? `${p.tpl.nights} noite(s)` : 'bate-volta'} • {p.tpl.agency}</div></div>
                  <div className="right"><s className="tiny dim">{brl(p.est.bookable)}</s><div className="bold">{brl(p.price)}</div></div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
      {chosen && <PackageModal p={chosen} onClose={() => { setChosen(null); setPkgFor(null); }} onCustomize={() => { go('viagens', 'roteiro', { planCity: chosen.draft.cityId }); }} />}
    </div>
  );
}
