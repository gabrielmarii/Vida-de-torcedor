import { useMemo, useState } from 'react';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { CHAMPIONS, CHAMPIONS_KO_ORDER } from '../../data/champions';
import { championsPackageDraft, championsPackageOk, championsChampion, championsFinalInfo, championsRun, championsTable, toggleTvPick } from '../../engine/champions';
import { BROADCAST_KIND } from '../../engine/league';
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
import { BrandMark, Modal, PayPicker, PeoplePicker, Card, CompMark, Crest, Empty, Notice, Seg, SimTag, hasBrandLogo } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';

type Tab = 'jogos' | 'tabela' | 'mata' | 'campeoes';

const score = (f: Fixture) => `${f.hg} x ${f.ag}${f.pens ? ` (${f.pens[0]}x${f.pens[1]})` : ''}`;

function Row({ f, onOpen }: { f: Fixture; onOpen: () => void }) {
  return (
    <div className="list-item clickable" onClick={onOpen}>
      <Crest clubId={f.home} size={24} /><span className="grow small">{clubById(f.home).name}</span>
      <b>{f.played ? score(f) : `${fmtDate(f.kickoff)} ${fmtTime(f.kickoff)}`}</b>
      <span className="grow small right">{clubById(f.away).name}</span><Crest clubId={f.away} size={24} />
    </div>
  );
}

function PackageModal({ f, onClose }: { f: Fixture; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [stay, setStay] = useState<StayChoice>('hotel');
  const [companions, setCompanions] = useState<string[]>([]);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const draft = useMemo(() => championsPackageDraft(g, f, { stay, companions }), [g, f, stay, companions]);
  const est = useMemo(() => estimateEuro(g, draft), [g, draft]);
  return (
    <Modal title={`Pacote: ${clubById(f.home).short} x ${clubById(f.away).short}`} onClose={onClose} wide>
      <p className="small muted">{f.stage ?? `Rodada ${f.round}`} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {venueOf(f).stadium}. Voo de ida e volta, 3 noites, comida, transporte local, 1 passeio e o ingresso.</p>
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
  return (
    <div className="card inner" style={{ padding: 10 }}>
      <div className="tiny muted">{f.stage ? `${f.stage}${f.leg ? ` (${f.leg === 1 ? 'ida' : 'volta'})` : ''}` : `Rodada ${f.round}`} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)}</div>
      <div className="list-item clickable" onClick={onOpen} style={{ padding: '6px 0' }}>
        <Crest clubId={f.home} size={30} /><b className="grow">{clubById(f.home).short}</b>
        <span className="small muted">x</span>
        <b className="grow right">{clubById(f.away).short}</b><Crest clubId={f.away} size={30} />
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
        {championsPackageOk(f, g.now) && <button className="btn sm primary" onClick={() => setPkg(true)}>🎫 Pacote completo</button>}
        {travel && <button className="btn sm" onClick={() => go('viagens', 'eurotrip')}>🌍 Eurotrip</button>}
      </div>
      {pkg && <PackageModal f={f} onClose={() => setPkg(false)} />}
    </div>
  );
}

/** Champions League: jogos, classificação, mata-mata e campeões. Seu time não joga: você assiste ou viaja. */
export function ChampionsScreen() {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const [tab, setTab] = useState<Tab>('jogos');
  const [detail, setDetail] = useState<string | null>(null);
  const games = L.fixtures.filter((f) => f.comp === 'champions').sort((a, b) => a.kickoff - b.kickoff);
  const upcoming = games.filter((f) => !f.played && f.kickoff > g.now - 2 * 3600_000).slice(0, 8);
  const recent = games.filter((f) => f.played).slice(-8).reverse();
  const table = championsTable(L);
  const champ = championsChampion(L);
  const fin = championsFinalInfo(L.season, g.createdAt);
  const past = L.history.filter((h) => h.champions);
  return (
    <div className="stack">
      <Card title={<><CompMark comp="champions" name={CHAMPIONS.full} height={44} fallback={`${CHAMPIONS.emoji} `} />{`${CHAMPIONS.full} ${L.season}`}</>} aside={<SimTag>formato real • resultados simulados</SimTag>}>
        <p className="tiny dim">36 clubes europeus, fase de liga com 8 jogos (terças e quartas), playoff, oitavas, quartas, semifinais e final única. Seu clube não joga: marque jogos para ver pela TV ou viaje para ver a Champions de perto (ingresso, passagem e hospedagem, também pela Eurotrip). O calendário é compactado para caber na temporada do jogo.</p>
        <div className="small">🏟️ Final: {fin.venue.stadium}, {cityById(fin.venue.cityId).name} • {fmtDate(fin.kickoff)} {fmtTime(fin.kickoff)} <span className="muted tiny">({fin.real ? 'sede oficial' : 'sede sorteada pelo jogo'})</span></div>
        {champ && <Notice tone="good">🏆 Campeão {L.season}: {clubById(champ).name}</Notice>}
      </Card>
      <Seg<Tab> value={tab} onChange={setTab} options={[{ id: 'jogos', label: 'Jogos' }, { id: 'tabela', label: 'Classificação' }, { id: 'mata', label: 'Mata-mata' }, { id: 'campeoes', label: 'Campeões' }]} />
      {tab === 'jogos' && (
        <>
          <Card title="Próximos jogos">
            {upcoming.length === 0 && <Empty>Sem jogos agora. A próxima fase é sorteada ao fim da anterior.</Empty>}
            <div className="stack">{upcoming.map((f) => <GameCard key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
          {recent.length > 0 && <Card title="Últimos resultados"><div className="list">{recent.map((f) => <Row key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div></Card>}
        </>
      )}
      {tab === 'tabela' && (
        <Card title="Fase de liga" aside="1º–8º oitavas • 9º–24º playoff">
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>#</th><th>Clube</th><th className="num">P</th><th className="num">J</th><th className="num">V</th><th className="num">E</th><th className="num">D</th><th className="num">SG</th></tr></thead>
              <tbody>
                {table.map((r, i) => {
                  const z = i < 8 ? 'var(--good)' : i < 24 ? 'var(--warn, #e6b94d)' : 'var(--bad, #e5534b)';
                  return (
                    <tr key={r.clubId}>
                      <td style={{ color: z, fontWeight: 700 }}>{i + 1}</td>
                      <td><span className="row" style={{ gap: 6 }}><Crest clubId={r.clubId} size={20} />{clubById(r.clubId).name}</span></td>
                      <td className="num bold">{r.pts}</td><td className="num">{r.p}</td><td className="num">{r.w}</td><td className="num">{r.d}</td><td className="num">{r.l}</td><td className="num">{r.gf - r.ga}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {tab === 'mata' && CHAMPIONS_KO_ORDER.map((st) => {
        const list = games.filter((f) => f.stage === st);
        return (
          <Card key={st} title={`Champions • ${st}`} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">Definido ao fim da fase anterior.</span>}
            <div className="list">{list.map((f) => <div key={f.id}>{f.leg && <div className="tiny muted">{f.leg === 1 ? 'Ida' : 'Volta'}</div>}<Row f={f} onOpen={() => setDetail(f.id)} /></div>)}</div>
          </Card>
        );
      })}
      {tab === 'campeoes' && (
        <Card title="Campeões da Champions">
          {past.length === 0 && !champ && <Empty>O primeiro campeão do jogo sai na final de {fmtDate(fin.kickoff)}.</Empty>}
          <div className="list">
            {champ && <div className="list-item"><span className="muted">{L.season}</span><Crest clubId={champ} size={24} /><span className="grow">{clubById(champ).name}</span><span className="tiny muted">{championsRun(L, champ)}</span></div>}
            {past.map((h) => <div key={h.season} className="list-item"><span className="muted">{h.season}</span><Crest clubId={h.champions!} size={24} /><span className="grow">{clubById(h.champions!).name}</span></div>)}
          </div>
        </Card>
      )}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
