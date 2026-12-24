import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { EURO_CUPS, EURO_DEFS, EURO_LEAGUES, EURO_SUPERS, EURO_UEFA, UEFA_KO, type EuroComp, type EuroLeagueId } from '../../data/euro';
import { championsPackageDraft, championsPackageOk, toggleTvPick } from '../../engine/champions';
import { euroTable, euroWinner, uefaFinalInfo } from '../../engine/euro';
import { cupFinalInfo } from '../../engine/copas';
import { CUP_SPECS } from '../../data/copas';
import { standings } from '../../engine/league';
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
import { VENUES } from '../../data/world';
import { BrandMark, Modal, PayPicker, PeoplePicker, Card, CompMark, Crest, Empty, Notice, Seg, SimTag, hasBrandLogo } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';

export type Tab = 'jogos' | 'tabela' | 'mata' | 'chave' | 'campeoes';
type Cat = 'uefa' | 'ligas' | 'copas' | 'super';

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

const CATS: { id: Cat; label: string; comps: EuroComp[] }[] = [
  { id: 'uefa', label: '⭐ UEFA', comps: EURO_UEFA },
  { id: 'ligas', label: '🌍 Ligas', comps: EURO_LEAGUES },
  { id: 'copas', label: '🏆 Copas', comps: EURO_CUPS },
  { id: 'super', label: '🛡️ Supercopas', comps: EURO_SUPERS },
];

/** Cor da zona de classificação nas ligas (Champions, Europa League, Conference, rebaixamento). */
function zoneOf(comp: EuroComp, pos: number, total: number): { color: string; label: string } | null {
  const def = EURO_DEFS[comp];
  if (def.kind === 'uefa') return pos < 8 ? { color: 'var(--good)', label: 'Oitavas' } : pos < 24 ? { color: 'var(--warn, #e6b94d)', label: 'Playoff' } : { color: 'var(--bad, #e5534b)', label: 'Eliminado' };
  const sl = def.slots;
  if (!sl) return null;
  if (pos < sl.ucl) return { color: '#4aa3ff', label: 'Champions' };
  if (pos < sl.ucl + sl.uel) return { color: '#ff8a1f', label: 'Europa League' };
  if (pos < sl.ucl + sl.uel + sl.uecl) return { color: '#3de08a', label: 'Conference' };
  if (pos >= total - (def.relegated ?? 3)) return { color: 'var(--bad, #e5534b)', label: 'Rebaixamento' };
  return null;
}

/** Europa: ligas nacionais, Champions, Europa League, Conference e supercopas (calendário real 2026/27; resultados futuros simulados). */
export function ChampionsScreen({ initial = 'champions', initialTab = 'jogos' }: { initial?: EuroComp; initialTab?: Tab } = {}) {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const E = L.euro;
  const [comp, setComp] = useState<EuroComp>(initial);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [detail, setDetail] = useState<string | null>(null);
  const def = EURO_DEFS[comp];
  const cat: Cat = def.kind === 'uefa' ? 'uefa' : def.kind === 'league' ? 'ligas' : def.kind === 'cup' ? 'copas' : 'super';
  const games = L.fixtures.filter((f) => f.comp === comp).sort((a, b) => a.kickoff - b.kickoff);
  const upcoming = games.filter((f) => !f.played && f.kickoff > g.now - 2 * 3600_000).slice(0, 8);
  const recent = games.filter((f) => f.played).slice(-8).reverse();
  const table = def.kind === 'super' || def.kind === 'cup' ? [] : euroTable(L, comp as EuroLeagueId);
  const champ = euroWinner(L, comp);
  const season = E ? `${E.season}/${String(E.season + 1).slice(2)}` : `${L.season}`;
  const fin = def.kind === 'uefa' && E ? uefaFinalInfo(comp as 'champions', E.season, g.createdAt) : def.kind === 'cup' && E ? cupFinalInfo(L, comp as 'fa-cup') : null;
  const past = Object.entries(E?.winners[comp] ?? {}).map(([y, c]) => ({ y: Number(y), c })).sort((a, b) => b.y - a.y);
  const tabs: { id: Tab; label: string }[] = [{ id: 'jogos', label: 'Jogos' }, ...(def.kind === 'super' || def.kind === 'cup' ? [] : [{ id: 'tabela' as Tab, label: 'Classificação' }]), ...(def.kind === 'uefa' ? [{ id: 'mata' as Tab, label: 'Mata-mata' }] : []), ...(def.kind === 'cup' ? [{ id: 'chave' as Tab, label: 'Chave' }] : []), { id: 'campeoes', label: 'Campeões' }];
  const curTab: Tab = tabs.some((t) => t.id === tab) ? tab : 'jogos';
  const note = def.kind === 'uefa'
    ? `36 clubes, fase de liga com ${def.games} jogos, playoff, oitavas, quartas, semifinais e final única. Jogos, datas e resultados reais até onde o calendário já andou; o resto é simulado.`
    : def.kind === 'cup' ? `${CUP_SPECS[comp as 'fa-cup'].rule} Os cruzamentos já sorteados na vida real são os reais; o resto é sorteado pelo jogo no fim de cada fase.`
    : def.kind === 'league' ? `${table.length} clubes, ida e volta, rodadas nos dias reais. Vagas europeias e rebaixamento coloridos na tabela.`
      : comp === 'super-esp' ? 'Quatro clubes (campeão e vice da liga, campeão e vice da copa): semifinais e final. A edição de 2027 é em Istambul, de 2 a 6 de fevereiro (estádios divulgados pela RFEF).'
      : 'Jogo único (ou semifinal e final) no início da temporada, entre campeões e vices.';
  return (
    <div className="stack">
      <Card title={<><CompMark comp={comp} name={def.full} height={44} fallback={`${def.emoji} `} />{`${def.full} ${season}`}</>} aside={<SimTag>calendário real • resultados futuros simulados</SimTag>}>
        <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
          {CATS.map((c) => <button key={c.id} className={`btn sm${cat === c.id ? ' primary' : ''}`} onClick={() => { setComp(c.comps[0]); setTab('jogos'); }}>{c.label}</button>)}
        </div>
        <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
          {CATS.find((c) => c.id === cat)!.comps.map((c) => <button key={c} className={`chip${comp === c ? ' good' : ''}`} style={{ cursor: 'pointer' }} onClick={() => { setComp(c); setTab('jogos'); }}>{EURO_DEFS[c].emoji} {EURO_DEFS[c].short}</button>)}
        </div>
        <Tip className="tiny dim">{note} Seu clube não joga: marque jogos para ver pela TV ou viaje para ver de perto (ingresso, passagem e hospedagem, também pela Eurotrip).</Tip>
        {fin && <div className="small">🏟️ Final: {VENUES[fin.venue].stadium}, {cityById(VENUES[fin.venue].cityId).name} • {fmtDate(fin.day)} <span className="muted tiny">({fin.real ? 'sede oficial' : 'sede sorteada pelo jogo'})</span></div>}
        {champ && <Notice tone="good">🏆 Campeão {season}: {clubById(champ).name}</Notice>}
      </Card>
      <Seg<Tab> value={curTab} onChange={setTab} options={tabs} />
      {curTab === 'jogos' && (
        <>
          <Card title="Próximos jogos">
            {upcoming.length === 0 && <Empty>Sem jogos agora. {def.kind === 'uefa' ? 'A próxima fase é sorteada ao fim da anterior.' : 'A próxima temporada europeia começa em agosto.'}</Empty>}
            <div className="stack">{upcoming.map((f) => <GameCard key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
          {recent.length > 0 && <Card title="Últimos resultados"><div className="list">{recent.map((f) => <Row key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div></Card>}
        </>
      )}
      {curTab === 'tabela' && (
        <Card title={def.kind === 'uefa' ? 'Fase de liga' : 'Classificação'} aside={def.kind === 'uefa' ? '1º–8º oitavas • 9º–24º playoff' : 'Champions • Europa • Conference • queda'}>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>#</th><th>Clube</th><th className="num">P</th><th className="num">J</th><th className="num">V</th><th className="num">E</th><th className="num">D</th><th className="num">SG</th></tr></thead>
              <tbody>
                {table.map((r, i) => {
                  const z = zoneOf(comp, i, table.length);
                  return (
                    <tr key={r.clubId}>
                      <td style={{ color: z?.color, fontWeight: 700 }} title={z?.label}>{i + 1}</td>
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
      {curTab === 'mata' && UEFA_KO.map((st) => {
        const list = games.filter((f) => f.stage === st);
        return (
          <Card key={st} title={`${def.short} • ${st}`} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">Definido ao fim da fase anterior.</span>}
            <div className="list">{list.map((f) => <div key={f.id}>{f.leg && <div className="tiny muted">{f.leg === 1 ? 'Ida' : 'Volta'}</div>}<Row f={f} onOpen={() => setDetail(f.id)} /></div>)}</div>
          </Card>
        );
      })}
      {curTab === 'chave' && def.kind === 'cup' && CUP_SPECS[comp as 'fa-cup'].stages.map((st) => {
        const list = games.filter((f) => f.stage === st.name);
        return (
          <Card key={st.name} title={`${def.short} • ${st.name}`} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">{st.size} clubes: o sorteio sai quando a fase anterior termina.</span>}
            <div className="list">{list.map((f) => <div key={f.id}>{f.leg && <div className="tiny muted">{f.leg === 1 ? 'Ida' : 'Volta'}</div>}<Row f={f} onOpen={() => setDetail(f.id)} /></div>)}</div>
          </Card>
        );
      })}
      {curTab === 'campeoes' && (
        <Card title={`Campeões • ${def.name}`}>
          {past.length === 0 && !champ && <Empty>O primeiro campeão do jogo sai ao fim da temporada {season}.</Empty>}
          <div className="list">
            {champ && !past.some((p) => p.c === champ && p.y === L.season) && <div className="list-item"><span className="muted">{season}</span><Crest clubId={champ} size={24} /><span className="grow">{clubById(champ).name}</span></div>}
            {past.map((h) => <div key={h.y} className="list-item"><span className="muted">{h.y - 1}/{String(h.y).slice(2)}</span><Crest clubId={h.c} size={24} /><span className="grow">{clubById(h.c).name}</span></div>)}
          </div>
        </Card>
      )}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
void standings;
