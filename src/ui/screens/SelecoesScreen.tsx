import { useMemo, useState } from 'react';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { CUPS, CUP_ORDER, EDITIONS, PAST, editionOf, isBrazilTeam, nationLabel, type CupId, type Edition } from '../../data/nations';
import { braOf, cupChampion, cupRun, cupVice, groupTable, nationsPackageDraft, nationsPackageOk, nationsUpcoming, nextEditions } from '../../engine/nations';
import { toggleTvPick } from '../../engine/champions';
import { BROADCAST_KIND, compLabel } from '../../engine/league';
import { salesOpen } from '../../engine/actions';
import { fmtDate, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { venueOf } from '../../engine/world';
import { FULL_TIME } from '../../engine/live';
import type { Fixture } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { bookEuro, estimateEuro } from '../../engine/eurotrip';
import type { PayMethod } from '../../engine/finance';
import type { StayChoice } from '../../engine/tripPlanner';
import { brl } from '../../engine/util';
import { BrandMark, Card, Crest, Empty, Modal, Notice, PayPicker, PeoplePicker, Seg, SimTag, hasBrandLogo } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';

type Tab = 'jogos' | 'grupos' | 'mata' | 'historia';

const score = (f: Fixture) => `${f.hg} x ${f.ag}${f.pens ? ` (${f.pens[0]}x${f.pens[1]})` : ''}`;
const dd = (t: number) => new Date(t).toISOString().slice(8, 10) + '/' + new Date(t).toISOString().slice(5, 7);
const name = (id: string) => nationLabel(id);

function Row({ f, onOpen }: { f: Fixture; onOpen: () => void }) {
  const br = isBrazilTeam(f.home) || isBrazilTeam(f.away);
  return (
    <div className={`list-item clickable${br ? ' sel-br' : ''}`} onClick={onOpen}>
      <Crest clubId={f.home} size={24} /><span className="grow small">{name(f.home)}</span>
      <b>{f.played ? score(f) : `${fmtDate(f.kickoff)} ${fmtTime(f.kickoff)}`}</b>
      <span className="grow small right">{name(f.away)}</span><Crest clubId={f.away} size={24} />
    </div>
  );
}

function PackageModal({ f, onClose }: { f: Fixture; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [stay, setStay] = useState<StayChoice>('hotel');
  const [companions, setCompanions] = useState<string[]>([]);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const draft = useMemo(() => nationsPackageDraft(g, f, { stay, companions }), [g, f, stay, companions]);
  const est = useMemo(() => estimateEuro(g, draft), [g, draft]);
  return (
    <Modal title={`Pacote: ${clubById(f.home).short} x ${clubById(f.away).short}`} onClose={onClose} wide>
      <p className="small muted">{compLabel(f)} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {venueOf(f).stadium}. Voo de ida e volta, 3 noites, comida, transporte local, 1 passeio e o ingresso.</p>
      <div className="field"><label>Hospedagem</label>
        <Seg<StayChoice> value={stay} onChange={setStay} options={[{ id: 'hostel', label: 'Hostel' }, { id: 'hotel', label: 'Hotel' }, { id: 'apartamento', label: 'Apto' }]} />
      </div>
      <div className="field"><label>Quem vai com você</label><PeoplePicker value={companions} onChange={setCompanions} /></div>
      <div className="list">{est.lines.map((l) => <div key={l.id} className="list-item small"><span>{l.icon}</span><span className="grow">{l.label} <span className="tiny muted">{l.detail}</span></span><b>{brl(l.amount)}</b></div>)}</div>
      <div className="row between bold" style={{ margin: '8px 0' }}><span>Total ({est.travelers} {est.travelers > 1 ? 'pessoas' : 'pessoa'})</span><span className="gold">{brl(est.total)}</span></div>
      {est.blockers.map((b) => <Notice key={b} tone="bad">{b}</Notice>)}
      {est.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
      <PayPicker value={pay} onChange={setPay} amount={est.upfront} />
      <button className="btn primary block mt" disabled={est.blockers.length > 0} onClick={() => { if (run((s) => bookEuro(s, draft, pay))) onClose(); }}>✈️ Reservar pacote</button>
    </Modal>
  );
}

function GameCard({ f, onOpen }: { f: Fixture; onOpen: () => void }) {
  const [pkg, setPkg] = useState(false);
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const skipTo = useGame((s) => s.skipTo);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const { go } = useNav();
  const v = venueOf(f);
  const city = cityById(v.cityId);
  const travel = city.airports.length > 0;
  const live = !!f.live && g.now >= f.kickoff && g.now < f.kickoff + FULL_TIME * 60000;
  const picked = !!g.tvPicks?.includes(f.id);
  const ticket = g.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
  const br = isBrazilTeam(f.home) || isBrazilTeam(f.away);
  return (
    <div className={`card inner${br ? ' sel-br' : ''}`} style={{ padding: 10 }}>
      <div className="tiny muted">{br && '🇧🇷 '}{f.stage ?? `Grupo ${f.group}, rodada ${f.round}`} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} (Brasília)</div>
      <div className="list-item clickable" onClick={onOpen} style={{ padding: '6px 0' }}>
        <Crest clubId={f.home} size={30} /><b className="grow">{name(f.home)}</b>
        <span className="small muted">x</span>
        <b className="grow right">{name(f.away)}</b><Crest clubId={f.away} size={30} />
      </div>
      <div className="tiny muted">🏟️ {v.stadium} • {city.name}, {city.country}</div>
      <div className="row wrap" style={{ gap: 6, margin: '6px 0' }}>
        {f.broadcast.map((b) => hasBrandLogo('tv', b)
          ? <span key={b} className="chip bc-chip"><BrandMark kind="tv" id={b} name={b} height={18} fallback={b} /> <span className="tiny muted">{BROADCAST_KIND[b]}</span></span>
          : <span key={b} className="chip">{b}</span>)}
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        {live ? <button className="btn sm primary" onClick={() => setLiveOpen(true)}><span className="live-dot" /> Assistir ao vivo</button>
          : <button className={`btn sm${picked ? ' primary' : ''}`} onClick={() => run((s) => toggleTvPick(s, s.league.fixtures.find((x) => x.id === f.id)!))}>{picked ? '📺 Na minha TV ✓' : '📺 Assistir pela TV'}</button>}
        {picked && f.kickoff > g.now && <button className="btn sm" onClick={() => skipTo(f.kickoff, 'Até o apito inicial')}>▶ Ir até o jogo</button>}
        {ticket ? <span className="chip good">🎟️ Ingresso garantido</span>
          : travel ? <button className="btn sm" disabled={!salesOpen(g, f)} title={salesOpen(g, f) ? '' : 'Vendas ainda não abriram'} onClick={() => go('time', 'ingressos', { fixture: f.id })}>🎟️ Ingresso</button>
            : <span className="chip tiny">Sem voos para {city.name} no jogo</span>}
        {travel && <button className="btn sm" onClick={() => go('viagens', 'planejar', { fixture: f.id })}>✈️ Planejar viagem</button>}
        {nationsPackageOk(g, f) && <button className="btn sm primary" onClick={() => setPkg(true)}>🎫 Pacote completo</button>}
      </div>
      {pkg && <PackageModal f={f} onClose={() => setPkg(false)} />}
    </div>
  );
}

/** Edição ativa da copa (sorteada nesta temporada) ou a próxima do calendário. */
function useEdition(cup: CupId) {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const st = L.nations?.[cup];
  const active = st ? editionOf(cup, st.year) : undefined;
  const next = active ?? EDITIONS.filter((e) => e.cup === cup && e.year >= L.season).sort((a, b) => a.year - b.year)[0];
  return { L, g, active, next };
}

function CupInfo({ ed, live }: { ed: Edition; live: boolean }) {
  const first = Date.UTC(ed.year, ed.groupStart[0] - 1, ed.groupStart[1]);
  const fin = ed.ko[ed.ko.length - 1];
  const finDay = Date.UTC(ed.year, fin.day[0] - 1, fin.day[1]);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="small"><b>{ed.title}</b> • {ed.host}</div>
      <div className="small">📅 {dd(first)}/{ed.year} a {dd(finDay)}/{ed.year} • {ed.teams.length} seleções • final no {venueOf({ home: '', venue: ed.finalVenue }).stadium}</div>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className={`chip ${ed.real ? 'good' : ''}`}>{ed.real ? '📌 Datas e sedes oficiais' : '🧪 Datas e/ou sede simuladas'}</span>
        {!live && <span className="chip">Sorteio no início de {ed.year}</span>}
      </div>
      <p className="tiny dim">{ed.note}</p>
    </div>
  );
}

function CupBody({ cup }: { cup: CupId }) {
  const { L, g, active, next } = useEdition(cup);
  const [tab, setTab] = useState<Tab>('jogos');
  const [detail, setDetail] = useState<string | null>(null);
  const bra = braOf(cup);
  const games = L.fixtures.filter((f) => f.comp === 'selecoes' && f.cup === cup).sort((a, b) => a.kickoff - b.kickoff);
  const upcoming = nationsUpcoming(L, cup, g.now);
  const recent = games.filter((f) => f.played).slice(-8).reverse();
  const champ = cupChampion(L, cup);
  const vice = cupVice(L, cup);
  const run = cupRun(L, cup, bra);
  const braNext = upcoming.find((f) => f.home === bra || f.away === bra);
  const hist = (L.nationsHistory ?? []).filter((h) => h.cup === cup);
  const past = PAST.filter((p) => p.cup === cup);
  if (!next) return <Card title={CUPS[cup].name}><Empty>Sem próxima edição no calendário do jogo.</Empty></Card>;
  const stages = active ? active.ko.map((k) => k.stage) : [];
  return (
    <div className="stack">
      <Card title={<>{CUPS[cup].emoji} {active ? active.title : `Próxima: ${next.title}`}</>} aside={<SimTag>{next.real ? 'calendário oficial' : 'em parte simulado'}</SimTag>}>
        <CupInfo ed={next} live={!!active} />
        {active && (
          <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
            <span className="chip">🇧🇷 {name(bra)}: {run ?? 'fora da copa'}</span>
            {braNext && <span className="chip good">Próximo: {fmtWeekdayDate(braNext.kickoff)} {fmtTime(braNext.kickoff)} vs {name(braNext.home === bra ? braNext.away : braNext.home)}</span>}
          </div>
        )}
        {champ && <Notice tone="good">🏆 Campeão: {name(champ)}{vice ? ` • vice: ${name(vice)}` : ''}</Notice>}
        {active && champ === bra && <Notice tone="good">🇧🇷 O Brasil é campeão! O troféu já está na sua Estante (Seleção Brasileira).</Notice>}
      </Card>
      <Seg<Tab> value={tab} onChange={setTab} options={[{ id: 'jogos', label: 'Jogos' }, { id: 'grupos', label: 'Grupos' }, { id: 'mata', label: 'Mata-mata' }, { id: 'historia', label: 'História' }]} />
      {tab === 'jogos' && (
        <>
          <Card title="Próximos jogos">
            {!active && <Empty>A copa ainda não foi sorteada. O sorteio sai na virada para {next.year} e os jogos do Brasil já entram na sua TV.</Empty>}
            {active && upcoming.length === 0 && <Empty>Sem jogos agora. A próxima fase sai ao fim da anterior.</Empty>}
            <div className="stack">{upcoming.slice(0, 8).map((f) => <GameCard key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
          {recent.length > 0 && <Card title="Últimos resultados"><div className="list">{recent.map((f) => <Row key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div></Card>}
        </>
      )}
      {tab === 'grupos' && (!active ? <Card title="Grupos"><Empty>Os grupos saem no sorteio, no início de {next.year}.</Empty></Card> : Object.keys(L.nations![cup]!.groups).map((gr) => (
        <Card key={gr} title={`Grupo ${gr}`} aside={active.thirds ? '1º e 2º + melhores 3º' : '1º e 2º avançam'}>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>#</th><th>Seleção</th><th className="num">P</th><th className="num">J</th><th className="num">V</th><th className="num">E</th><th className="num">D</th><th className="num">SG</th></tr></thead>
              <tbody>
                {groupTable(L, cup, gr).map((r, i) => (
                  <tr key={r.clubId} className={isBrazilTeam(r.clubId) ? 'sel-br' : ''}>
                    <td style={{ color: i < 2 ? 'var(--good)' : i === 2 && active.thirds ? 'var(--warn, #e6b94d)' : undefined, fontWeight: 700 }}>{i + 1}</td>
                    <td><span className="row" style={{ gap: 6 }}><Crest clubId={r.clubId} size={20} />{name(r.clubId)}</span></td>
                    <td className="num bold">{r.pts}</td><td className="num">{r.p}</td><td className="num">{r.w}</td><td className="num">{r.d}</td><td className="num">{r.l}</td><td className="num">{r.gf - r.ga}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )))}
      {tab === 'mata' && (!active ? <Card title="Mata-mata"><Empty>O mata-mata é definido depois da fase de grupos.</Empty></Card> : stages.map((st) => {
        const list = games.filter((f) => f.stage === st);
        return (
          <Card key={st} title={st} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">Definido ao fim da fase anterior.</span>}
            <div className="list">{list.map((f) => <Row key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
        );
      }))}
      {tab === 'historia' && (
        <Card title={`${CUPS[cup].name}: campeões`}>
          <div className="list">
            {champ && active && <div className="list-item"><span className="muted">{active.year}</span><Crest clubId={champ} size={24} /><span className="grow">{name(champ)}</span><span className="tiny muted">edição em curso</span></div>}
            {hist.map((h) => (
              <div key={`${h.cup}${h.year}`} className="list-item"><span className="muted">{h.year}</span><Crest clubId={h.champion} size={24} /><span className="grow">{name(h.champion)}</span><span className="tiny muted">Brasil: {h.bra ?? '—'}</span></div>
            ))}
            {past.map((p) => {
              const gender = CUPS[p.cup].gender === 'f' ? '-f' : '';
              return (
                <div key={`${p.cup}${p.year}`} className="list-item"><span className="muted">{p.year}</span><Crest clubId={`sel-${p.champion.toLowerCase()}${gender}`} size={24} /><span className="grow">{name(`sel-${p.champion.toLowerCase()}${gender}`)}<span className="tiny muted"> • vice {name(`sel-${p.vice.toLowerCase()}${gender}`)}</span>{p.note && <div className="tiny muted">{p.note}</div>}</span><span className="tiny muted">Brasil: {p.bra}</span></div>
              );
            })}
          </div>
          <p className="tiny dim">Edições anteriores à entrada do jogo (2023 a 2026) são resultados reais. As próximas são simuladas.</p>
        </Card>
      )}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

/** Seleções: Copa do Mundo, Copa Feminina, Copa América e Olimpíadas. Você é torcedor do Brasil: assiste pela TV, vai ao estádio, viaja. */
export function SelecoesScreen() {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const [cup, setCup] = useState<CupId>(() => CUP_ORDER.find((c) => L.nations?.[c]) ?? nextEditions(L.season)[0]?.cup ?? 'copa-mundo');
  const agenda = nextEditions(L.season);
  return (
    <div className="stack">
      <Card title={<>🇧🇷 Seleção Brasileira</>} aside={<SimTag>calendário real • resultados simulados</SimTag>}>
        <p className="tiny dim">Os jogos do Brasil entram sozinhos na sua TV e abrem no apito. Dá para comprar ingresso, planejar a viagem e montar o pacote. A taça do Brasil vai para a Estante e para o Meu museu.</p>
        <div className="list">
          {agenda.sort((a, b) => a.year - b.year || CUP_ORDER.indexOf(a.cup) - CUP_ORDER.indexOf(b.cup)).map((e) => (
            <div key={`${e.cup}${e.year}`} className="list-item clickable" onClick={() => setCup(e.cup)}>
              <span className="muted">{e.year}</span><span className="grow small">{CUPS[e.cup].emoji} {e.title} <span className="tiny muted">• {e.host}</span></span>
              <span className={`chip ${e.real ? 'good' : ''}`}>{e.real ? 'oficial' : 'simulado'}</span>
            </div>
          ))}
        </div>
      </Card>
      <Seg<CupId> value={cup} onChange={setCup} options={CUP_ORDER.map((c) => ({ id: c, label: `${CUPS[c].emoji} ${CUPS[c].short}` }))} />
      <CupBody key={cup} cup={cup} />
    </div>
  );
}
