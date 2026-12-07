import { venueOf } from '../../engine/world';
import { useState } from 'react';
import { Briefcase, Luggage, Plane, Plus, Users } from 'lucide-react';
import '../voyage.css';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { CITIES, cityById, roadKm } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { COUNTRIES } from '../../data/international';
import { AIRLINES, BUS_COMPANIES } from '../../data/companies';
import { ACCESS_EMOJI, ACCESS_LABEL, accessCost, accessOptions, airportInfo, allAirportCodes, busStationInfo, type TerminalInfo } from '../../data/terminals';
import { BUS_TRIPS_PER_VOUCHER, BUS_VOUCHER_CAP, LOYALTY_PROGRAMS } from '../../data/loyalty';
import { DAY, HOUR, MIN, dayKey, fmtDate, fmtDateTime, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { clubFixtures } from '../../engine/league';
import { activeHolds, holdAction, holdSummary, nudgeHold, type GroupHold } from '../../engine/groupPay';
import { MILES_PRICE, buyMiles, cancelPlan, createPlan, ensureVoyage, joinProgram, milesPromo, passportStats, pendingSplits, planProgress, rateStadium, setCardProgram, settlePlan, stadiumRanking, tierIndex, type StadiumSort } from '../../engine/voyage';
import type { PayMethod } from '../../engine/finance';
import type { AccessMode, TransportOption } from '../../engine/types';
import { DREAM_STADIUMS } from '../../data/dreamStadiums';
import { dreamCounts, dreamPoints } from '../../engine/dream';
import '../dream.css';
import { Bar, Card, Crest, Empty, Modal, Notice, PayPicker, PeoplePicker, Seg, Stat } from '../components/ui';

// ---------- Passaporte e ranking de estádios ----------

export function PassportScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const v = ensureVoyage(g);
  const st = passportStats(g);
  const [sort, setSort] = useState<StadiumSort>('nota');
  const docs = g.docs;
  const ranking = stadiumRanking(g, sort);
  const dc = dreamCounts(g);
  const visitedNames = new Set(['Brasil', ...st.countries]);
  const cityList = Object.entries(v.cities).filter(([id]) => cityById(id)).sort((a, b) => b[1].last - a[1].last);
  const unvisited = CITIES.filter((c) => !v.cities[c.id] && c.id !== g.character.homeCityId && c.country === 'Brasil');
  return (
    <div className="stack">
      <div className="vy-passport">
        <h3>República Federativa do Torcedor • Passaporte</h3>
        <div className="vy-name">{g.character.firstName} {g.character.lastName}</div>
        <div className="vy-num">{docs?.passport ? `Nº ${docs.passport.number} • vale até ${fmtDate(docs.passport.expires)}` : 'Passaporte ainda não emitido (use Viagens › Exterior)'}</div>
        <div className="row wrap" style={{ gap: 14, marginTop: 10 }}>
          <div><b>{st.cities}</b><div className="tiny" style={{ opacity: 0.8 }}>cidades</div></div>
          <div><b>{visitedNames.size}</b><div className="tiny" style={{ opacity: 0.8 }}>países</div></div>
          <div><b>{Object.keys(v.stadiums).length}</b><div className="tiny" style={{ opacity: 0.8 }}>estádios</div></div>
          <div><b>{st.km.toLocaleString('pt-BR')}</b><div className="tiny" style={{ opacity: 0.8 }}>km viajados</div></div>
        </div>
      </div>
      <div className="grid g3">
        <Stat label="Voos" value={st.flights} sub={`${st.flightKm.toLocaleString('pt-BR')} km no ar`} />
        <Stat label="Ônibus e carro" value={st.buses + st.cars} />
        <Stat label="Noites fora" value={st.nights} />
      </div>

      <Card title="Carimbos de países">
        <div className="vy-stamps">
          {Object.values(COUNTRIES).map((c) => (
            <div key={c.name} className={`vy-stamp ${visitedNames.has(c.name) ? '' : 'off'}`}><span className="flag">{c.flag}</span><span>{c.name}</span></div>
          ))}
        </div>
      </Card>

      <Card title="Selos dos estádios dos sonhos" aside={<span className="tiny muted">{dc.done}/{dc.total} • {dreamPoints(g)} pts</span>}>
        <div className="dr-stamps">
          {[...DREAM_STADIUMS].sort((a, b) => Number(!!g.dream?.stamps[b.id]) - Number(!!g.dream?.stamps[a.id]) || b.tier - a.tier).map((d) => {
            const sp = g.dream?.stamps[d.id];
            return (
              <div key={d.id} className={`dr-stamp ${sp ? '' : 'off'}`} title={sp ? `${d.name} • ${fmtDate(sp.t)}` : `${d.name} (falta conhecer)`}>
                <span className="em">{sp ? d.emoji : '🔒'}</span>
                <b>{d.name.split(' (')[0]}</b>
                <span className="tiny muted">{sp ? fmtDate(sp.t) : cityById(d.cityId).name}</span>
              </div>
            );
          })}
        </div>
        <p className="tiny dim" style={{ marginBottom: 0 }}>Monte sua lista em Viagens › Estádio dos sonhos. O selo sai quando você assiste a um jogo ou faz o tour do estádio.</p>
      </Card>

      <Card title="Cidades visitadas" aside={<span className="tiny muted">{cityList.length} carimbadas</span>}>
        {cityList.length === 0 ? <Empty>Viaje para carimbar sua primeira cidade.</Empty> : cityList.map(([id, c]) => (
          <div key={id} className="vy-city">
            <span style={{ fontSize: 22 }}>{cityById(id).country !== 'Brasil' ? COUNTRIES[cityById(id).country]?.flag ?? '🌎' : '📍'}</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="bold small">{cityById(id).name} <span className="tiny muted">{cityById(id).state}</span></div>
              <div className="tiny muted">{c.visits} visita(s) • {c.nights} noite(s) • última em {fmtDate(c.last)}</div>
            </div>
          </div>
        ))}
        {unvisited.length > 0 && (
          <div className="row wrap" style={{ gap: 4, marginTop: 8 }}>
            <span className="tiny muted">Faltam:</span>
            {unvisited.slice(0, 18).map((c) => <span key={c.id} className="chip tiny" style={{ opacity: 0.5 }}>{c.name}</span>)}
            {unvisited.length > 18 && <span className="tiny muted">+{unvisited.length - 18}</span>}
          </div>
        )}
      </Card>

      <Card title="Ranking pessoal de estádios" aside={<Seg value={sort} onChange={setSort} options={[{ id: 'nota', label: 'Nota' }, { id: 'visitas', label: 'Visitas' }, { id: 'aproveitamento', label: 'Aprov.' }, { id: 'capacidade', label: 'Tamanho' }]} />}>
        {ranking.length === 0 ? <Empty>Vá a um jogo no estádio para abrir o ranking.</Empty> : ranking.map((e, i) => (
          <div key={e.stadium} className="vy-city">
            <span className={`vy-rank ${i < 3 ? `p${i + 1}` : ''}`}>{i + 1}</span>
            {e.crestId ? <Crest clubId={e.crestId} size={34} /> : <span style={{ fontSize: 26, width: 34, textAlign: 'center' }}>🏟️</span>}
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="bold small ellipsis">{e.stadium}</div>
              <div className="tiny muted ellipsis">{cityById(e.cityId)?.name ?? 'Local'} • {e.visits} jogo(s) • {e.w}V {e.d}E {e.l}D • {e.pct}% • {e.capacity.toLocaleString('pt-BR')} lug.</div>
              <div className={`vy-stars ${e.rated ? '' : 'auto'}`} title={e.rated ? 'Sua nota' : 'Nota automática (clique para avaliar)'}>
                {[1, 2, 3, 4, 5].map((n) => <button key={n} className={e.rating5 >= n - 0.25 ? 'on' : ''} onClick={() => run((s) => rateStadium(s, e.stadium, n))}>★</button>)}
                <span className="tiny muted" style={{ marginLeft: 6 }}>{e.rating5.toFixed(1)}{e.rated ? '' : ' (auto)'}</span>
              </div>
            </div>
          </div>
        ))}
        <p className="tiny dim" style={{ marginBottom: 0 }}>Sem avaliação, a nota vem do clima da torcida, do seu histórico no estádio e do tamanho da casa. Clique nas estrelas para dar a sua.</p>
      </Card>
    </div>
  );
}

// ---------- Milhas e fidelidade ----------

export function MilesScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const v = ensureVoyage(g);
  const [buying, setBuying] = useState<string | null>(null);
  const claims = v.bags;
  const busEntries = BUS_COMPANIES.filter((c) => v.bus[c.id]);
  return (
    <div className="stack">
      <Notice tone="good" icon={<Plane size={16} />}>Voe com as companhias e acumule: <b>milhas e pontos viram passagens</b> (você paga só as taxas), e a categoria dá mala grátis, embarque prioritário e mais.</Notice>
      {LOYALTY_PROGRAMS.map((p) => {
        const acc = v.accounts.find((a) => a.programId === p.id);
        const idx = tierIndex(p, acc);
        const tier = p.tiers[idx];
        const next = p.tiers[idx + 1];
        return (
          <div key={p.id} className="vy-loyal" style={{ ['--c' as string]: p.color }}>
            <div className="row between">
              <b>{p.name}</b>
              {acc ? <span className="chip tiny" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }}>{tier.name}</span> : <span className="tiny">não participa</span>}
            </div>
            {acc ? (
              <>
                <div className="vy-bal">{acc.miles.toLocaleString('pt-BR')} <span className="tiny">{p.unit}</span></div>
                <div className="tiny">Nº {acc.number} • {acc.segments} trecho(s) em {acc.year}{next ? ` • faltam ${Math.max(0, next.segments - acc.segments)} para ${next.name}` : ' • categoria máxima'}</div>
                {next && <Bar value={acc.segments} max={next.segments} tone="gold" thin />}
                <div className="tiny">Benefícios: {[tier.bonus ? `+${Math.round(tier.bonus * 100)}% ${p.unit}` : null, tier.freeBag ? 'mala de 23 kg grátis' : null, tier.priority ? 'embarque prioritário (não perde voo na fila)' : null, tier.lounge ? 'sala VIP' : null, tier.upgrade ? `${Math.round(tier.upgrade * 100)}% de chance de upgrade` : null].filter(Boolean).join(' • ') || 'acúmulo básico'}</div>
                <div className="row wrap" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={() => setBuying(p.id)}>Comprar {p.unit}</button>
                  <button className={`btn sm ${v.cardProgram === p.id ? 'primary' : ''}`} onClick={() => run((s) => setCardProgram(s, v.cardProgram === p.id ? null : p.id))}>{v.cardProgram === p.id ? '💳 Cartão pontua aqui' : '💳 Usar no cartão'}</button>
                </div>
              </>
            ) : (
              <>
                <div className="tiny">{p.airlines.map((a) => AIRLINES.find((x) => x.id === a)?.name ?? a).join(', ')} • {p.earnPerReal} {p.unit} por R$ 1 em passagens</div>
                <div className="row"><button className="btn sm primary" onClick={() => run((s) => joinProgram(s, p.id))}>Participar (grátis, +500 {p.unit})</button></div>
              </>
            )}
          </div>
        );
      })}
      {v.cardProgram && <div className="tiny muted">💳 Compras no crédito (passagens e hospedagens) pontuam 1 ponto por real no {LOYALTY_PROGRAMS.find((p) => p.id === v.cardProgram)?.name}.</div>}

      <Card title="Viações: viaje e ganhe passagem" icon={<Briefcase size={16} />}>
        <p className="small muted" style={{ marginTop: 0 }}>A cada {BUS_TRIPS_PER_VOUCHER} viagens com a mesma viação você ganha uma passagem grátis (até {brl(BUS_VOUCHER_CAP)}).</p>
        {busEntries.length === 0 ? <Empty>Faça viagens de ônibus para começar a contar.</Empty> : busEntries.map((c) => {
          const e = v.bus[c.id];
          return (
            <div key={c.id} className="list-item small">
              <span className="carrier" style={{ width: 28, height: 28, background: c.color }}>{c.name.replace('Viação ', '').slice(0, 2).toUpperCase()}</span>
              <div className="grow"><b>{c.name}</b><Bar value={e.trips % BUS_TRIPS_PER_VOUCHER} max={BUS_TRIPS_PER_VOUCHER} tone="gold" thin /></div>
              <span className="tiny muted">{e.trips % BUS_TRIPS_PER_VOUCHER}/{BUS_TRIPS_PER_VOUCHER}</span>
              {e.vouchers > 0 && <span className="chip tiny good">🎟️ {e.vouchers}</span>}
            </div>
          );
        })}
      </Card>

      <Card title="Bagagens" icon={<Luggage size={16} />}>
        {claims.length === 0 ? <Empty>Nenhum problema com mala até agora. Malas despachadas em voos com conexão têm mais risco; categoria alta reduz.</Empty> : claims.slice(0, 8).map((c) => (
          <div key={c.id} className="list-item small">
            <span style={{ fontSize: 22 }}>{c.kind === 'extraviada' ? '🧳❓' : '🧳💥'}</span>
            <div className="grow">
              <b>{c.kind === 'extraviada' ? 'Mala extraviada' : 'Mala danificada'} • {c.company}</b>
              <div className="tiny muted">{cityById(c.cityId).name} • aberta em {fmtDate(c.t)}{c.spent ? ` • gasto ${brl(c.spent)}` : ''}</div>
            </div>
            <span className={`chip tiny ${c.status === 'entregue' || c.status === 'indenizada' ? 'good' : c.status === 'perdida' ? 'bad' : 'warn'}`}>{c.status === 'aberta' ? `até ${fmtDate(c.readyAt)}` : c.status === 'perdida' ? `indeniza ${fmtDate(c.readyAt)}` : c.status}</span>
          </div>
        ))}
      </Card>

      <Card title="Extrato de milhas e pontos">
        {v.log.length === 0 ? <Empty>Sem movimentações.</Empty> : v.log.slice(0, 10).map((l) => (
          <div key={l.id} className="list-item small">
            <div className="grow"><b>{l.desc}</b><div className="tiny muted">{LOYALTY_PROGRAMS.find((p) => p.id === l.programId)?.name} • {fmtDate(l.t)}</div></div>
            <b className={l.delta >= 0 ? 'good' : 'bad'}>{l.delta >= 0 ? '+' : ''}{l.delta.toLocaleString('pt-BR')}</b>
          </div>
        ))}
      </Card>
      {buying && <BuyMilesModal programId={buying} onClose={() => setBuying(null)} />}
    </div>
  );
}

function BuyMilesModal({ programId, onClose }: { programId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const p = LOYALTY_PROGRAMS.find((x) => x.id === programId)!;
  const [qty, setQty] = useState(10000);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const promo = milesPromo(g, programId);
  const cost = Math.round(qty * MILES_PRICE);
  return (
    <Modal title={`Comprar ${p.unit} — ${p.name}`} onClose={onClose}>
      {promo > 0 ? <Notice tone="good">🔥 Promoção de hoje: <b>+{Math.round(promo * 100)}% de bônus</b> na compra.</Notice> : <Notice>Hoje não há bônus na compra. Promoções aparecem alguns dias do mês.</Notice>}
      <div className="row wrap" style={{ gap: 6, margin: '10px 0' }}>
        {[5000, 10000, 20000, 50000].map((n) => <button key={n} className={`chip ${qty === n ? 'on' : ''}`} onClick={() => setQty(n)}>{n.toLocaleString('pt-BR')}</button>)}
      </div>
      <div className="small">Você recebe <b>{Math.round(qty * (1 + promo)).toLocaleString('pt-BR')}</b> {p.unit} por <b className="gold">{brl(cost)}</b>. Vale cerca de {brl(Math.round(qty * (1 + promo) * p.value))} em passagens.</div>
      <div className="mt"><PayPicker value={pay} onChange={setPay} amount={cost} /></div>
      <div className="buy-bar"><div><span className="tiny muted">Total</span><b className="gold">{brl(cost)}</b></div><button className="btn primary" onClick={() => { if (run((s) => buyMiles(s, programId, qty, pay))) onClose(); }}>Comprar</button></div>
    </Modal>
  );
}

// ---------- Terminais ----------

export function TerminalCard({ t, compact }: { t: TerminalInfo; compact?: boolean }) {
  const city = cityById(t.cityId);
  const opts = accessOptions(t, 40);
  return (
    <div className="vy-term">
      <div className="row between" style={{ gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <b>{t.kind === 'aeroporto' ? '✈️' : '🚌'} {t.code ? `${t.code} — ` : ''}{t.name}</b>
          <div className="tiny muted">{city.name} • {t.kmFromCenter} km do centro • porte {t.size === 3 ? 'grande' : t.size === 2 ? 'médio' : 'pequeno'}</div>
        </div>
      </div>
      <div className="small">{t.tip}</div>
      {!compact && (
        <>
          {t.terminals && <div className="tiny muted">Terminais: {t.terminals.join(' • ')}</div>}
          <div className="row wrap" style={{ gap: 4 }}>{t.services.map((s) => <span key={s} className="chip tiny">{s}</span>)}</div>
          <div className="tiny muted">Comida no terminal custa ~{Math.round((t.foodMult - 1) * 100)}% mais que na rua.</div>
          <div className="upper tiny muted">Como chegar</div>
          {opts.map((o) => (
            <div key={o.name} className="row between small" style={{ gap: 8 }}>
              <span>{ACCESS_EMOJI[o.mode]} {o.name}{o.note ? <span className="tiny muted"> — {o.note}</span> : null}</span>
              <span className="tiny muted" style={{ whiteSpace: 'nowrap' }}>{brl(o.price, true)} • ~{o.minutes} min</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function TerminalsScreen() {
  const g = useGame((s) => s.game)!;
  const [kind, setKind] = useState<'aeroporto' | 'rodoviaria'>('aeroporto');
  const [city, setCity] = useState(g.location.cityId);
  const c = cityById(city);
  const list: TerminalInfo[] = kind === 'aeroporto'
    ? [...new Set(c.airports.map((a) => a.code))].map((code) => airportInfo(code))
    : [busStationInfo(city)];
  return (
    <div className="stack">
      <Seg value={kind} onChange={setKind} options={[{ id: 'aeroporto', label: '✈️ Aeroportos' }, { id: 'rodoviaria', label: '🚌 Rodoviárias' }]} />
      <div className="field">
        <label>Cidade</label>
        <select className="input" value={city} onChange={(e) => setCity(e.target.value)}>{CITIES.map((x) => <option key={x.id} value={x.id}>{x.name} – {x.state}</option>)}</select>
      </div>
      {list.map((t) => <TerminalCard key={t.key} t={t} />)}
      <p className="tiny dim">Aeroportos e rodoviárias reais; linhas, preços e tempos de acesso são aproximados/simulados. Nos grandes, chegue mais cedo. Aeroportos do jogo: {allAirportCodes().length}.</p>
    </div>
  );
}

// ---------- Escolha do acesso ao terminal (na compra da passagem) ----------

export function AccessPicker({ o, side, value, onChange, passengers }: { o: TransportOption; side: 'from' | 'to'; value: AccessMode; onChange: (m: AccessMode) => void; passengers: number }) {
  const term = side === 'from'
    ? (o.mode === 'aviao' ? airportInfo(o.fromTerminal.slice(0, 3)) : busStationInfo(o.fromCity))
    : (o.mode === 'aviao' ? airportInfo(o.toTerminal.slice(0, 3)) : busStationInfo(o.toCity));
  const base = side === 'from' ? o.fromTransferMin ?? o.transferMin : o.transferMin;
  const opts = accessOptions(term, base);
  const cur = opts.find((x) => x.mode === value) ?? opts[0];
  const intl = cityById(o.fromCity).country !== cityById(o.toCity).country;
  const buffer = o.mode === 'aviao' ? (intl ? 150 : 75) : 25;
  const atTerminal = o.depart - buffer * MIN;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="upper tiny muted">{side === 'from' ? `Como ir ao ${term.kind === 'aeroporto' ? 'aeroporto' : 'terminal'} (${term.code ?? term.name})` : `Como sair de ${term.code ?? term.name} na chegada`}</div>
      <div className="vy-access">
        {opts.map((x) => (
          <button key={x.mode + x.name} className={value === x.mode ? 'on' : ''} onClick={() => onChange(x.mode)}>
            <b className="small">{ACCESS_EMOJI[x.mode]} {ACCESS_LABEL[x.mode]}</b>
            <span className="tiny muted">{brl(accessCost(x, passengers), true)} • ~{x.minutes} min</span>
          </button>
        ))}
      </div>
      {side === 'from' && cur && <div className="tiny muted">Chegue ao terminal às <b>{fmtTime(atTerminal)}</b> ({buffer} min antes) → saia às <b>{fmtTime(atTerminal - cur.minutes * MIN - 10 * MIN)}</b> pelo {ACCESS_LABEL[cur.mode].toLowerCase()}. {cur.mode === 'app' || cur.mode === 'taxi' ? 'Trânsito pode atrasar.' : cur.mode === 'metro' || cur.mode === 'trem' ? 'Sem trânsito: horário confiável.' : ''}</div>}
    </div>
  );
}

// ---------- Viagens em grupo ----------

export function GroupScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const v = ensureVoyage(g);
  const [creating, setCreating] = useState(false);
  const plans = v.plans.filter((p) => p.status === 'aberto');
  const old = v.plans.filter((p) => p.status !== 'aberto').slice(0, 5);
  const debts = pendingSplits(g);
  return (
    <div className="stack">
      <div className="row between">
        <div className="small muted">Combine data e cidade, convide a galera e divida os custos no Pix.</div>
        <button className="btn sm primary" onClick={() => setCreating(true)}><Plus size={14} /> Novo plano</button>
      </div>
      {plans.length === 0 && <Card><Empty>Nenhum plano aberto. Crie um para chamar os amigos para o próximo jogo fora.</Empty></Card>}
      {plans.map((p) => {
        const pr = planProgress(g, p);
        const crew = pr.confirmed.length;
        const perHead = crew ? Math.round(pr.spent / (crew + 1)) : pr.spent;
        const f = p.fixtureId ? g.league.fixtures.find((x) => x.id === p.fixtureId) : undefined;
        return (
          <Card key={p.id} title={<span><Users size={14} /> {p.title}</span>} aside={<span className="tiny muted">{fmtDate(p.start)} → {fmtDate(p.end)}</span>}>
            <div className="small">{cityById(p.cityId).name}{f ? ` • ${clubById(f.home).short} x ${clubById(f.away).short} (${fmtWeekdayDate(f.kickoff)})` : ''}</div>
            <div className="row wrap" style={{ gap: 6, margin: '8px 0' }}>
              {p.members.map((m) => {
                const per = g.people.find((x) => x.id === m.personId);
                return <span key={m.personId} className={`chip tiny ${m.status === 'topou' ? 'good' : m.status === 'recusou' ? 'bad' : ''}`} title={m.reason}>{per?.emoji} {per ? per.nickname || per.name.split(' ')[0] : '?'} • {m.status === 'topou' ? 'topou' : m.status === 'recusou' ? 'não vai' : 'pensando'}</span>;
              })}
            </div>
            <div className={`vy-check ${pr.transport.length ? 'ok' : 'no'}`}>{pr.transport.length ? '✓' : '○'} Passagem ({pr.transport.length} reserva(s))</div>
            <div className={`vy-check ${pr.stay ? 'ok' : 'no'}`}>{pr.stay ? '✓' : '○'} Hospedagem {pr.stay ? `— ${pr.stay.name.split(' — ')[0]}` : ''}</div>
            {p.fixtureId && <div className={`vy-check ${pr.ticket ? 'ok' : 'no'}`}>{pr.ticket ? '✓' : '○'} Ingresso do jogo</div>}
            <div className="tiny muted" style={{ marginTop: 6 }}>Gasto até agora: <b>{brl(pr.spent)}</b>{crew ? ` • ${brl(perHead)} por pessoa (${crew + 1})` : ''}</div>
            {crew > 0 && <div className="tiny muted">💸 Passagem, casa e ingresso já abrem com os {crew + 1} selecionados. Pague só a sua parte: a galera tem 48h para mandar o Pix.</div>}
            {activeHolds(g).filter((h) => h.planId === p.id).map((h) => <HoldCard key={h.id} h={h} />)}
            <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
              <button className="btn sm" onClick={() => nav.go('viagens', 'planejar', { ...(p.fixtureId ? { fixture: p.fixtureId } : {}), ...(crew ? { companion: pr.confirmed.join(',') } : {}), plan: p.id })}>Buscar passagens{crew ? ` (${crew + 1})` : ''}</button>
              <button className="btn sm" onClick={() => nav.go('viagens', 'hospedagem', { stayCity: p.cityId, stayIn: dayKey(p.start), stayOut: dayKey(p.end), stayGuests: String(crew + 1), plan: p.id })}>Casa para o grupo{crew ? ` (${crew + 1})` : ''}</button>
              {p.fixtureId && <button className="btn sm" onClick={() => nav.go('time', 'ingressos', { fixture: p.fixtureId!, ...(crew ? { companions: pr.confirmed.join(',') } : {}), plan: p.id })}>Ingressos{crew ? ` (${crew + 1})` : ''}</button>}
              <button className="btn sm" disabled={!crew} onClick={() => run((s) => settlePlan(s, p.id))}>Dividir no Pix</button>
              <button className="btn sm" onClick={() => run((s) => cancelPlan(s, p.id))}>Cancelar plano</button>
            </div>
          </Card>
        );
      })}
      {activeHolds(g).some((h) => !h.planId || !plans.some((p) => p.id === h.planId)) && (
        <Card title="Reservas aguardando o Pix da galera">
          {activeHolds(g).filter((h) => !h.planId || !plans.some((p) => p.id === h.planId)).map((h) => <HoldCard key={h.id} h={h} />)}
        </Card>
      )}
      <Card title="Rachas no Pix">
        {debts.length === 0 ? <Empty>Ninguém te deve nada agora.</Empty> : debts.map((d) => {
          const per = g.people.find((x) => x.id === d.personId);
          return <div key={d.id} className="list-item small"><span>{per?.emoji}</span><div className="grow"><b>{per?.nickname || per?.name}</b><div className="tiny muted">{d.desc} • previsto {fmtDate(d.dueAt)}{d.tries ? ` • ${d.tries} cobrança(s)` : ''}</div></div><b className="gold">{brl(d.amount, true)}</b></div>;
        })}
        {v.splits.filter((d) => d.status !== 'pendente').slice(-4).reverse().map((d) => {
          const per = g.people.find((x) => x.id === d.personId);
          return <div key={d.id} className="list-item small"><span>{per?.emoji}</span><div className="grow"><b>{per?.nickname || per?.name}</b><div className="tiny muted">{d.desc}</div></div><span className={`chip tiny ${d.status === 'pago' ? 'good' : 'bad'}`}>{d.status === 'pago' ? `pago ${brl(d.amount, true)}` : 'calote'}</span></div>;
        })}
      </Card>
      {old.length > 0 && <Card title="Planos anteriores">{old.map((p) => <div key={p.id} className="list-item small"><div className="grow"><b>{p.title}</b><div className="tiny muted">{fmtDate(p.start)}</div></div><span className={`chip tiny ${p.status === 'concluido' ? 'good' : 'bad'}`}>{p.status}</span></div>)}</Card>}
      {creating && <NewPlanModal onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewPlanModal({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const my = g.character.clubId;
  const fixtures = clubFixtures(g.league, my).filter((f) => !f.played && f.kickoff > g.now + 2 * DAY).slice(0, 14);
  const [fixtureId, setFixtureId] = useState('');
  const [city, setCity] = useState(CITIES.find((c) => c.id !== g.character.homeCityId)!.id);
  const [title, setTitle] = useState('');
  const [start, setStart] = useState(dayKey(g.now + 5 * DAY));
  const [end, setEnd] = useState(dayKey(g.now + 7 * DAY));
  const [people, setPeople] = useState<string[]>([]);
  const [split, setSplit] = useState(true);
  const pick = (id: string) => {
    setFixtureId(id);
    const f = g.league.fixtures.find((x) => x.id === id);
    if (!f) return;
    const dest = venueOf(f).cityId;
    setCity(dest);
    const far = roadKm(g.character.homeCityId, dest) > 600;
    setStart(dayKey(f.kickoff - (far ? DAY : 0)));
    setEnd(dayKey(f.kickoff + DAY));
    setTitle(`${clubById(f.home).short} x ${clubById(f.away).short} em ${cityById(dest).name}`);
  };
  const s0 = Date.parse(start + 'T00:00:00Z') + 8 * HOUR;
  const e0 = Date.parse(end + 'T00:00:00Z') + 20 * HOUR;
  return (
    <Modal title="Novo plano de viagem" onClose={onClose}>
      <div className="stack">
        <div className="field">
          <label>Jogo (opcional)</label>
          <select className="input" value={fixtureId} onChange={(e) => pick(e.target.value)}>
            <option value="">Viagem livre</option>
            {fixtures.map((f) => <option key={f.id} value={f.id}>{clubById(f.home).short} x {clubById(f.away).short} • {fmtDateTime(f.kickoff)}</option>)}
          </select>
        </div>
        <div className="field"><label>Destino</label><select className="input" value={city} onChange={(e) => setCity(e.target.value)}>{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}</select></div>
        <div className="field"><label>Nome do plano</label><input className="input" value={title} placeholder={`Viagem para ${cityById(city).name}`} onChange={(e) => setTitle(e.target.value)} maxLength={40} /></div>
        <div className="row" style={{ gap: 8 }}>
          <div className="field grow"><label>Ida</label><input type="date" className="input" value={start} min={dayKey(g.now + DAY)} onChange={(e) => e.target.value && setStart(e.target.value)} /></div>
          <div className="field grow"><label>Volta</label><input type="date" className="input" value={end} min={start} onChange={(e) => e.target.value && setEnd(e.target.value)} /></div>
        </div>
        <div><div className="upper tiny muted" style={{ marginBottom: 6 }}>Quem você convida</div><PeoplePicker value={people} onChange={setPeople} max={12} /></div>
        <label className="vy-check"><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} /> Dividir os gastos no Pix com quem topar</label>
        <div className="buy-bar"><span className="tiny muted">Cada convidado responde em algumas horas pelo Resenha.</span><button className="btn primary" onClick={() => { if (run((s) => createPlan(s, { title, cityId: city, fixtureId: fixtureId || undefined, start: s0, end: e0, personIds: people, split }))) onClose(); }}>Criar plano</button></div>
      </div>
    </Modal>
  );
}

const HOLD_EMOJI: Record<GroupHold['kind'], string> = { passagem: '✈️', hospedagem: '🏠', ingresso: '🎟️' };

/** Reserva em grupo aguardando o Pix de cada um: quem pagou, prazo e o que fazer. */
function HoldCard({ h }: { h: GroupHold }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const sum = holdSummary(g, h);
  const hrs = Math.floor(sum.left / HOUR);
  const decide = h.status === 'decidir';
  return (
    <div className={`gp-hold ${decide ? 'decidir' : ''}`}>
      <div className="row between small">
        <b>{HOLD_EMOJI[h.kind]} {h.desc}</b>
        <span className={`chip tiny ${decide ? 'bad' : ''}`}>{decide ? 'prazo acabou' : hrs >= 1 ? `faltam ${hrs}h` : 'última hora'}</span>
      </div>
      <div className="tiny muted">Total {brl(h.total)} • sua parte {brl(h.mine, true)} (paga) • {sum.paid}/{sum.total} amigos pagaram • prazo {fmtDate(h.deadline)} {fmtTime(h.deadline)}</div>
      <div className="gp-bar"><i style={{ width: `${Math.round((sum.paidSum / Math.max(1, h.total)) * 100)}%` }} /></div>
      <div className="gp-people">
        {h.shares.map((x) => {
          const per = g.people.find((p) => p.id === x.personId);
          return <span key={x.personId} className={`chip tiny ${x.status === 'pago' ? 'good' : x.status === 'coberto' ? '' : x.status === 'removido' ? 'bad' : ''}`}>{per?.emoji} {per ? per.nickname || per.name.split(' ')[0] : '?'} • {x.status === 'pago' ? 'pagou' : x.status === 'coberto' ? 'você cobriu' : x.status === 'removido' ? 'fora' : `${brl(x.amount, true)} pendente`}</span>;
        })}
      </div>
      <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
        {!decide && <button className="btn sm" disabled={!h.shares.some((x) => x.status === 'pendente' && !x.nudged)} onClick={() => run((s) => nudgeHold(s, h.id))}>Cobrar no Resenha</button>}
        <button className="btn sm" onClick={() => run((s) => holdAction(s, h.id, 'cobrir'))}>Cobrir o que falta ({brl(sum.missing, true)})</button>
        {decide && h.kind !== 'hospedagem' && <button className="btn sm" onClick={() => run((s) => holdAction(s, h.id, 'remover'))}>Tirar quem não pagou</button>}
        {decide && !h.extended && <button className="btn sm" onClick={() => run((s) => holdAction(s, h.id, 'prorrogar'))}>+24h</button>}
        <button className="btn sm" onClick={() => run((s) => holdAction(s, h.id, 'cancelar'))}>Cancelar reserva</button>
      </div>
    </div>
  );
}
