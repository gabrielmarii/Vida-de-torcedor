import { MUNDIAL_GROUPS, conmebolRanking, intercontinentalDay, mundialEntries, mundialRun, mundialStart, venueOf } from '../../engine/world';
import { INTERCONTINENTAL, MUNDIAL, VENUES, nextMundialYear } from '../../data/world';
import { useMemo, useState } from 'react';
import { AlertTriangle, Landmark, Ticket, Trophy } from 'lucide-react';
import { rentalAvailableIn } from '../../engine/rental';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { CLUBS, clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { URBAN_MODES } from '../../data/companies';
import { CUP_STAGES, GROUP_LETTERS, continentalOf, ESTADUAL_KO, clubFixtures, compLabel, divisionsOf, estadualKoSize, estadualName, isClassic, matchWinner, standings } from '../../engine/league';
import { CONTINENTAL, CONT_IDS, SUPERCOPA, estadualOf } from '../../data/competitions';
import { DAY, fmtDate, fmtDateTime, fmtTime, fmtWeekdayDate, MIN } from '../../engine/time';
import { brl } from '../../engine/util';
import { MAX_TICKETS, blockAllowed, blockPrice, buyTicket, salesOpen, salesOpenAt, sectorsFor, watchAtBar } from '../../engine/actions';
import { ensureVoyage } from '../../engine/voyage';
import { GroupPayBox, effectiveGroup, groupPayNow, initialGroupPay } from '../components/GroupPay';
import { torcidaTicketOff } from '../../engine/torcida';
import { presaleDays, socioTicketDiscount } from '../../engine/socio';
import { SocioScreen } from './SocioScreen';
import { TorcidaScreen } from './TorcidaScreen';
import { Estante } from './Estante';
import { Museum } from './Museum';
import { ChampionsScreen } from './ChampionsScreen';
import { CompHub } from './CompHub';
import { zoneAt, zonesOf } from '../../engine/compHub';
import { SelecoesScreen } from './SelecoesScreen';
import { bestSeats, blockAvailability, describeSeats, sectorLabel, stadiumLayout, ticketPlace } from '../../engine/stadium';
import { SECTOR_COLORS, SeatGrid, StadiumMap } from '../components/StadiumMap';
import { STADIUM_BASE_MIN, checkArrival, plannedCityAt, urbanCost } from '../../engine/travel';
import type { PayMethod } from '../../engine/finance';
import type { Fixture, UrbanMode } from '../../engine/types';
import { Card, CompMark, Crest, Empty, Modal, Notice, PayPicker, PeoplePicker, GroupTabs, Seg, SimTag, Stat } from '../components/ui';
import { TicketStub } from '../components/TicketStub';
import { ScalperCard } from '../components/ScalperCard';
import { stubOf } from '../../engine/ticketStub';
import { MatchDetail } from '../components/MatchDetail';
import { shortName } from '../../engine/people';
import { decisionCalendar, finalsAhead, type PhaseRow } from '../../engine/decisions';
import { LAST_REAL_FINAL } from '../../data/finals';
import { themeForComp } from '../../data/finalThemes';
import { countdownTo, myFinals } from '../../engine/finalDay';
import { OtherGames } from './OtherGames';
import { FinalBanner, FinalPoster } from '../components/FinalBanner';

type Sub = 'jogos' | 'torcida' | 'decisoes' | 'tabela' | 'estadual' | 'copa' | 'copas' | 'mundial' | 'champions' | 'central' | 'selecoes' | 'elenco' | 'clube' | 'ingressos' | 'outros' | 'socio' | 'historico' | 'estante' | 'museu';

export function TeamScreen() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'jogos');
  const club = clubById(g.character.clubId);
  return (
    <div className="stack">
      <div className="club-banner" style={{ ['--c1' as string]: club.colors[0], ['--c2' as string]: club.colors[1] }}>
        <Crest clubId={club.id} size={58} />
        <div className="grow">
          <div className="upper tiny banner-kicker">Meu time</div>
          <h2 className="page-title">{club.name}</h2>
          <div className="small banner-meta">{club.stadium} • Técnico: {g.league.coaches[club.id]} <SimTag /></div>
        </div>
      </div>
      <GroupTabs value={sub} onChange={setSub} groups={[
        { id: 'jogos', label: '⚽ Jogos', items: [{ id: 'jogos', label: 'Calendário' }, { id: 'decisoes', label: 'Decisões' }] },
        { id: 'ingressos', label: '🎟️ Ingressos', items: [{ id: 'ingressos', label: 'Ingressos' }, { id: 'outros', label: 'Outros jogos' }, { id: 'socio', label: 'Sócio' }] },
        { id: 'tabelas', label: '📊 Tabelas', items: [{ id: 'tabela', label: 'Classificação' }, { id: 'estadual', label: 'Estadual' }, { id: 'copa', label: 'Copa' }, { id: 'copas', label: 'Libertadores' }, { id: 'mundial', label: 'Mundial' }, { id: 'champions', label: '⭐ Champions' }, { id: 'central', label: '🏅 Central' }] },
        { id: 'selecoes', label: '🇧🇷 Seleções', items: [{ id: 'selecoes', label: 'Copas' }] },
        { id: 'clube', label: '🏟️ Clube', items: [{ id: 'elenco', label: 'Elenco' }, { id: 'clube', label: 'Clube' }, { id: 'torcida', label: 'Torcida' }] },
        { id: 'estante', label: '🏆 Títulos', items: [{ id: 'estante', label: 'Estante' }, { id: 'museu', label: 'Museu' }, { id: 'historico', label: 'Histórico' }] },
      ]} />
      {sub === 'jogos' && <Fixtures />}
      {sub === 'ingressos' && <Tickets key={nav.params.plan ?? 'livre'} initialFixture={nav.params.fixture} initialCompanions={nav.params.companions} planId={nav.params.plan} />}
      {sub === 'outros' && <OtherGames />}
      {sub === 'socio' && <SocioScreen />}
      {sub === 'torcida' && <TorcidaScreen />}
      {sub === 'decisoes' && <Decisions />}
      {sub === 'tabela' && <Table />}
      {sub === 'estadual' && <Estadual />}
      {sub === 'copa' && <Cup />}
      {sub === 'copas' && <Continental />}
      {sub === 'mundial' && <WorldCups />}
      {sub === 'champions' && <ChampionsScreen />}
      {sub === 'central' && <CompHub />}
      {sub === 'selecoes' && <SelecoesScreen />}
      {sub === 'elenco' && <Squad />}
      {sub === 'clube' && <Club />}
      {sub === 'estante' && <Estante />}
      {sub === 'museu' && <Museum />}
      {sub === 'historico' && <History />}
    </div>
  );
}

function resultChip(f: Fixture, my: string) {
  if (!f.played) return null;
  const w = matchWinner(f);
  const r = w === my ? 'V' : w === null ? 'E' : 'D';
  return <span className={`form-dot ${r}`}>{r}</span>;
}

function Fixtures() {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const [filter, setFilter] = useState<'todos' | 'liga' | 'estadual' | 'copa' | 'conti'>('todos');
  const [detail, setDetail] = useState<string | null>(null);
  const list = clubFixtures(g.league, my).filter((f) => filter === 'todos' || f.comp === filter || (filter === 'copa' && f.comp === 'supercopa') || (filter === 'liga' && (f.comp === 'brasileirao' || f.comp === 'serie-b')) || (filter === 'conti' && (f.comp === 'recopa' || f.comp === 'libertadores' || f.comp === 'sulamericana' || f.comp === 'intercontinental' || f.comp === 'mundial')));
  const nextIdx = list.findIndex((f) => !f.played);
  return (
    <Card title="Calendário de jogos" icon={<Trophy size={20} />} aside={<Seg value={filter} onChange={setFilter} options={[{ id: 'todos', label: 'Todos' }, { id: 'liga', label: 'Liga' }, { id: 'estadual', label: 'Estadual' }, { id: 'copa', label: 'Copa' }, { id: 'conti', label: 'Internacional' }]} />}>
      <div className="list">
        {list.map((f, i) => {
          const opp = f.home === my ? f.away : f.home;
          const log = g.matchLog.find((e) => e.fixtureId === f.id);
          const ticket = g.tickets.find((t) => t.fixtureId === f.id);
          return (
            <div key={f.id} className="list-item clickable" onClick={() => setDetail(f.id)} style={i === nextIdx ? { background: 'rgba(239,111,116,.08)', borderRadius: 10 } : undefined}>
              <Crest clubId={opp} size={30} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold small ellipsis">{f.home === my ? 'vs' : '@'} {clubById(opp).name} {isClassic(f) && <span className="chip bad tiny">clássico</span>} {f.stage === 'Final' && <span className="chip gold tiny">FINAL</span>}</div>
                <div className="tiny muted"><CompMark comp={f.comp} group={f.group} name={compLabel(f).split(' • ')[0]} height={16} /> {compLabel(f, true)} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {venueOf(f).stadium}</div>
              </div>
              {ticket && <span title="ingresso">🎟️</span>}
              {log?.how === 'estadio' && <span title="assistiu no estádio">🏟️</span>}
              <div className="right" style={{ minWidth: 54 }}>
                {f.played ? <><b>{f.hg} x {f.ag}</b> {resultChip(f, my)}</> : <span className="tiny muted">{f.home === my ? 'Casa' : 'Fora'}</span>}
              </div>
            </div>
          );
        })}
      </div>
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </Card>
  );
}

function Table() {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const inA = divisionsOf(g.league).a.includes(my);
  const [div, setDiv] = useState<'brasileirao' | 'serie-b'>(inA ? 'brasileirao' : 'serie-b');
  const rows = standings(g.league, div);
  const n = rows.length;
  const zones = zonesOf(div, n);
  const zone = (i: number) => zoneAt(zones, i + 1)?.color;
  return (
    <Card title={<><CompMark comp={div} name={div === 'brasileirao' ? 'Brasileirão Série A' : 'Brasileirão Série B'} height={40} />{`${div === 'brasileirao' ? 'Série A' : 'Série B'} ${g.league.season}`}</>} aside={<Seg value={div} onChange={setDiv} options={[{ id: 'brasileirao', label: 'Série A' }, { id: 'serie-b', label: 'Série B' }]} />}>
      <StandingsTable rows={rows} me={my} zone={zone} />
      <div className="hub-legend">{zones.map((z) => <span key={z.short} className="tiny"><i className="hub-dot" style={{ background: z.color, display: 'inline-block', width: 10, height: 10, marginRight: 4 }} />{z.label}</span>)}</div>
      <p className="tiny dim">Mais probabilidades, artilharia e regulamento na aba 🏅 Central.</p>
    </Card>
  );
}

function StandingsTable({ rows, me, zone }: { rows: ReturnType<typeof standings>; me: string; zone: (i: number) => string | undefined }) {
  return (
    <div className="table-wrap">
      <table className="t">
        <thead><tr><th>#</th><th>Clube</th><th className="num">P</th><th className="num">J</th><th className="num">V</th><th className="num">E</th><th className="num">D</th><th className="num">SG</th><th className="hide-sm">Últimos</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.clubId} className={r.clubId === me ? 'me' : ''}>
              <td style={{ color: zone(i), fontWeight: zone(i) ? 700 : undefined }}>{i + 1}</td>
              <td><span className="row" style={{ gap: 6 }}><Crest clubId={r.clubId} size={20} />{clubById(r.clubId).name}</span></td>
              <td className="num bold">{r.pts}</td><td className="num">{r.p}</td><td className="num">{r.w}</td><td className="num">{r.d}</td><td className="num">{r.l}</td><td className="num">{r.gf - r.ga}</td>
              <td className="hide-sm">{r.form.map((x, k) => <span key={k} className={`form-dot ${x}`}>{x}</span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function KoGame({ f, onOpen }: { f: Fixture; onOpen: () => void }) {
  return (
    <div className="list-item clickable" onClick={onOpen}>
      <Crest clubId={f.home} size={24} /><span className="grow small">{clubById(f.home).name}</span>
      <b>{f.played ? `${f.hg} x ${f.ag}${f.pens ? ` (${f.pens[0]}x${f.pens[1]})` : ''}` : `${fmtDate(f.kickoff)} ${fmtTime(f.kickoff)}`}</b>
      <span className="grow small right">{clubById(f.away).name}</span><Crest clubId={f.away} size={24} />
    </div>
  );
}

function Estadual() {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const mine = estadualOf(my);
  const ufs = Array.from(new Set(g.league.fixtures.filter((f) => f.comp === 'estadual').map((f) => f.group!)));
  const [uf, setUf] = useState(mine?.uf ?? ufs[0] ?? 'SP');
  const [detail, setDetail] = useState<string | null>(null);
  const rows = standings(g.league, 'estadual', uf);
  const ko = estadualKoSize(rows.length);
  const games = g.league.fixtures.filter((f) => f.comp === 'estadual' && f.group === uf);
  const champ = games.find((f) => f.stage === 'Final' && f.played);
  return (
    <div className="stack">
      <Card title={<><CompMark comp="estadual" group={uf} name={estadualName(uf)} height={40} fallback={<Trophy size={20} />} />{`${estadualName(uf)} ${g.league.season}`}</>} aside={
        <select className="input" style={{ width: 'auto' }} value={uf} onChange={(e) => setUf(e.target.value)} aria-label="Estadual">
          {ufs.map((u) => <option key={u} value={u}>{estadualName(u)} ({u})</option>)}
        </select>}>
        {!mine && <Notice tone="warn">Seu time não disputa estadual nesta versão. Acompanhe os outros campeonatos.</Notice>}
        {champ && <Notice tone="good">🏆 Campeão: {clubById(matchWinner(champ)!).name}</Notice>}
        <StandingsTable rows={rows} me={my} zone={(i) => (i < ko ? 'var(--good)' : undefined)} />
        <p className="tiny dim">Fase única com até 8 rodadas; os {ko} primeiros vão ao mata-mata ({ESTADUAL_KO[ko].join(' → ')}), jogo único na casa do mais bem colocado. Empate vai para os pênaltis.</p>
      </Card>
      {ESTADUAL_KO[ko].map((st) => {
        const list = games.filter((f) => f.stage === st);
        return (
          <Card key={st} title={st} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">Definido ao fim da fase anterior.</span>}
            <div className="list">{list.map((f) => <KoGame key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
        );
      })}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function Continental() {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const L = g.league;
  const mine = continentalOf(L, my);
  const [comp, setComp] = useState<'libertadores' | 'sulamericana'>(mine ?? 'libertadores');
  const [detail, setDetail] = useState<string | null>(null);
  const def = CONTINENTAL[comp];
  const groups = L.continental?.[comp]?.groups ?? {};
  const games = L.fixtures.filter((f) => f.comp === comp);
  const stages = ['Quartas de final', 'Semifinal', 'Final'];
  const champ = games.find((f) => f.stage === 'Final' && f.played);
  return (
    <div className="stack">
      <Card title={<><CompMark comp={comp} name={def.full} height={40} fallback={`${def.emoji} `} />{`${def.full} ${L.season}`}</>} aside={<Seg value={comp} onChange={setComp} options={CONT_IDS.map((c) => ({ id: c, label: CONTINENTAL[c].name }))} />}>
        {mine ? <Notice tone="good">Seu {clubById(my).name} está na {CONTINENTAL[mine].full}.</Notice> : <Notice tone="warn">Seu time não está em nenhuma copa continental esta temporada. Os 8 primeiros do Brasileirão vão à Libertadores (e o campeão da Copa do Brasil) e os 6 seguintes à Sul-Americana.</Notice>}
        {champ && <Notice tone="good">🏆 Campeão: {clubById(matchWinner(champ)!).name}</Notice>}
        <p className="tiny dim">16 clubes, 4 grupos de 4 em ida e volta. Os 2 primeiros avançam. Quartas e semifinal em ida e volta; final em jogo único na casa da melhor campanha. Participantes reais, resultados simulados.</p>
      </Card>
      {GROUP_LETTERS.map((gl) => (
        <Card key={gl} title={`Grupo ${gl}`}>
          {groups[gl] && <StandingsTable rows={standings(L, comp, gl)} me={my} zone={(i) => (i < 2 ? 'var(--good)' : undefined)} />}
          <div className="list">
            {games.filter((f) => f.group === gl && !f.stage && (f.home === my || f.away === my || !mine)).slice(0, 6).map((f) => <KoGame key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}
          </div>
        </Card>
      ))}
      {stages.map((st) => {
        const list = games.filter((f) => f.stage === st);
        return (
          <Card key={st} title={st} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">Definido ao fim da fase anterior.</span>}
            <div className="list">{list.map((f) => <KoGame key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
        );
      })}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

const PHASE_CHIP: Record<PhaseRow['status'], [string, string]> = { jogado: ['', 'jogado'], definido: ['good', 'definido'], previsto: ['warn', 'previsto'] };
const FINAL_NAME = { supercopa: 'Supercopa do Brasil', copa: 'Copa do Brasil', libertadores: 'Libertadores', sulamericana: 'Sul-Americana' } as const;
const dateSpan = (p: PhaseRow) => (startOfDayUTC(p.from) === startOfDayUTC(p.to) ? fmtWeekdayDate(p.from) : `${fmtDate(p.from)} a ${fmtDate(p.to)}`);
const startOfDayUTC = (t: number) => Math.floor(t / DAY);

/** Calendário de decisões: sedes das finais únicas e datas de todos os mata-matas. */
function Decisions() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const [detail, setDetail] = useState<string | null>(null);
  const finals = useMemo(() => finalsAhead(g), [g]);
  const comps = useMemo(() => decisionCalendar(g).sort((a, b) => Number(b.mine) - Number(a.mine)), [g]);
  const my = g.character.clubId;
  const home = g.character.homeCityId;
  const mineFinals = myFinals(g);
  return (
    <div className="stack">
      {mineFinals.map((f) => (
        <FinalBanner key={f.id} f={f} prep>
          {!f.played && <button className="btn sm primary" onClick={() => nav.go('time', 'ingressos', { fixture: f.id })}>🎟️ Ingressos</button>}
          {!f.played && venueOf(f).cityId !== home && <button className="btn sm" onClick={() => nav.go('viagens', 'planejar', { fixture: f.id })}>✈️ Viagem</button>}
          <button className="btn sm" onClick={() => setDetail(f.id)}>Detalhes</button>
        </FinalBanner>
      ))}
      {finals.map((list, i) => (
        <Card key={i} title={`🏟️ Finais únicas ${list[0].season}`} aside={i === 0 ? 'esta temporada' : 'próxima'}>
          <div className="list">
            {list.map((f) => {
              const city = cityById(f.venue.cityId);
              const abroad = city.country !== 'Brasil';
              return (
                <div key={f.comp} className="list-item">
                  <div className="grow">
                    <FinalPoster theme={themeForComp(f.comp)} variant="mini" comp={f.comp} kicker={FINAL_NAME[f.comp]} ribbon={i === 0 ? countdownTo(g, f.kickoff) || undefined : undefined} />
                    <div className="small">{f.venue.stadium}</div>
                    <div className="tiny muted">{city.name}{abroad ? ` (${city.country})` : ''} • {fmtWeekdayDate(f.kickoff)} às {fmtTime(f.kickoff)} • {f.venue.capacity.toLocaleString('pt-BR')} lugares</div>
                    {f.note && <div className="tiny dim">{f.note}</div>}
                  </div>
                  <div className="stack" style={{ gap: 4, alignItems: 'flex-end' }}>
                    <span className={`chip ${f.real ? 'good' : 'warn'}`}>{f.real ? 'oficial' : 'sorteada'}</span>
                    {i === 0 && f.venue.cityId !== home && <button className="btn sm" onClick={() => nav.go('viagens')}>Viagem</button>}
                  </div>
                </div>
              );
            })}
          </div>
          {i === 0 && <p className="tiny dim">Sedes oficiais vêm da CBF e da Conmebol; as outras o jogo sorteia entre estádios candidatos na abertura do ano e não mudam mais. Últimas finais reais: {(Object.keys(LAST_REAL_FINAL) as (keyof typeof LAST_REAL_FINAL)[]).map((c) => `${FINAL_NAME[c]} ${LAST_REAL_FINAL[c].when} (${VENUES[LAST_REAL_FINAL[c].venue].stadium})`).join(' • ')}.</p>}
        </Card>
      ))}
      {comps.map((c) => (
        <Card key={c.id} title={`${c.emoji} ${c.name}`} aside={c.mine ? <span className="chip on">seu time</span> : undefined}>
          <FinalPoster theme={themeForComp(c.id)} variant="strip" comp={c.id.startsWith('estadual-') ? 'estadual' : c.id} group={c.id.startsWith('estadual-') ? c.id.slice(9) : undefined} />
          {c.note && <p className="tiny dim">{c.note}</p>}
          <div className="list">
            {c.phases.map((p) => {
              const mineGame = p.games.find((f) => f.home === my || f.away === my);
              const [tone, label] = PHASE_CHIP[p.status];
              return (
                <div key={p.stage} className={`list-item${mineGame ? ' clickable' : ''}`} onClick={mineGame ? () => setDetail(mineGame.id) : undefined} style={mineGame ? { outline: '1px solid var(--accent)' } : undefined}>
                  <div className="grow">
                    <div className="small bold">{p.stage}{p.legs ? ' (ida e volta)' : ''}</div>
                    <div className="tiny muted">{dateSpan(p)}{p.venue ? ` • ${p.venue.stadium}, ${cityById(p.venue.cityId).name}` : ''}</div>
                    {mineGame && <div className="tiny">Seu jogo: {clubById(mineGame.home).short} x {clubById(mineGame.away).short} • {fmtDateTime(mineGame.kickoff)}</div>}
                  </div>
                  <span className={`chip ${tone}`}>{label}</span>
                </div>
              );
            })}
          </div>
        </Card>
      ))}
      <p className="tiny dim">Datas "previstas" seguem o calendário do jogo e podem mudar alguns dias no sorteio (para nenhum clube jogar duas vezes em menos de 40h).</p>
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

/** Torneios da FIFA: Copa Intercontinental (todo dezembro) e Mundial de Clubes (de 4 em 4 anos). */
function WorldCups() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const my = g.character.clubId;
  const L = g.league;
  const [detail, setDetail] = useState<string | null>(null);
  const itc = L.fixtures.filter((f) => f.comp === 'intercontinental');
  const libFinal = L.fixtures.find((f) => f.comp === 'libertadores' && f.stage === 'Final');
  const sides = L.intercontinental;
  const cwc = L.fixtures.filter((f) => f.comp === 'mundial');
  const year = L.mundial ? L.season : nextMundialYear(L.season + (L.seasonClosed ? 1 : 0));
  const entries = L.mundial ? Object.entries(L.mundial.qualified).map(([clubId, reason]) => ({ clubId, reason })) : mundialEntries(L, year).filter((e) => e.confed === 'CONMEBOL');
  const ranking = conmebolRanking(L, year).slice(0, 10);
  const myRun = mundialRun(L, my);
  const myEntry = entries.find((e) => e.clubId === my);
  const mineIn = !!myEntry;
  const provisional = !L.mundial && myEntry?.reason === 'Ranking da Conmebol';
  const pendingLib = L.mundial ? [] : [year - 4, year - 3, year - 2, year - 1].filter((y) => !entries.some((e) => e.reason.endsWith(String(y))) && !L.history.some((h) => h.season === y) && y >= L.season);
  const docsTip = (country: string) => (
    <Notice tone="warn">🛂 {country === 'Catar' ? 'Para ir ao Catar, só com passaporte (brasileiro não precisa de visto).' : 'Para os EUA: passaporte e visto americano (B1/B2). O visto leva semanas: peça cedo.'} <button className="btn sm" onClick={() => nav.go('viagens', 'exterior')}>Documentos</button></Notice>
  );
  return (
    <div className="stack">
      <Card title={<><CompMark comp="intercontinental" name={INTERCONTINENTAL.full} height={40} fallback={`${INTERCONTINENTAL.emoji} `} />{`${INTERCONTINENTAL.full} ${L.season}`}</>} aside={<SimTag>formato real • resultados simulados</SimTag>}>
        <p className="tiny dim">Dérbi das Américas (campeão da Libertadores x campeão da Concacaf), Copa Challenger (contra o campeão do playoff África-Ásia-Pacífico) e final contra o campeão europeu. Jogo único em Doha, no Catar, em dezembro. Horários de Brasília.</p>
        {!itc.length && <Notice tone="warn">Aguardando o campeão da Libertadores{libFinal && !libFinal.played ? ` (final em ${fmtDate(libFinal.kickoff)})` : ' (final em novembro)'}. O Dérbi das Américas é em {fmtDate(intercontinentalDay(L.season))}.</Notice>}
        {sides && <div className="small muted">Já no Catar: {clubById(sides.concacaf).name} (Concacaf), {clubById(sides.challenger).name} (Challenger) e {clubById(sides.uefa).name} (Europa).</div>}
        <div className="list">{itc.map((f) => <div key={f.id}><div className="tiny muted">{f.stage} • {VENUES[f.venue!].stadium}</div><KoGame f={f} onOpen={() => setDetail(f.id)} /></div>)}</div>
        {itc.some((f) => !f.played && (f.home === my || f.away === my)) && docsTip('Catar')}
      </Card>

      <Card title={<><CompMark comp="mundial" name={MUNDIAL.full} height={40} fallback={`${MUNDIAL.emoji} `} />{`${MUNDIAL.full} ${year}`}</>} aside={<SimTag>sede e datas simuladas</SimTag>}>
        {MUNDIAL.extraEditions.includes(year) && <Notice tone="good">Edição extra de {year}, só no jogo{MUNDIAL.invited[year] ? `, com o ${clubById(MUNDIAL.invited[year]).name} convidado` : ''}. Depois o Mundial volta ao ciclo de 4 em 4 anos ({nextMundialYear(year + 1)}).</Notice>}
        <p className="tiny dim">De 4 em 4 anos, 32 clubes: 12 da Europa, 6 da América do Sul, 4 da Concacaf, 4 da África, 4 da Ásia, 1 da Oceania e 1 do país-sede. Grupos de 4 e mata-mata em jogo único. A FIFA ainda não confirmou sede e datas de {year}: o jogo usa os {MUNDIAL.host} (Nova York, Miami e Orlando), de {fmtDate(mundialStart(year))} a {fmtDate(mundialStart(year) + 28 * DAY)}.</p>
        {mineIn ? <Notice tone={provisional ? 'warn' : 'good'}>🌐 {provisional ? `Por enquanto, seu ${clubById(my).name} entra pelo ranking. Cada jogo da Libertadores conta.` : `Seu ${clubById(my).name} está no Mundial${myRun && L.mundial ? ` • ${myRun}` : ''}!`}</Notice> : <Notice tone="warn">Vagas da América do Sul: os 4 campeões da Libertadores de {year - 4} a {year - 1} e os 2 melhores do ranking da Conmebol (no máximo 2 por país).</Notice>}
        {mineIn && docsTip('Estados Unidos')}
        {!L.mundial && (
          <>
            <div className="bold small" style={{ marginTop: 8 }}>Classificados até agora (Conmebol)</div>
            <div className="list">
              {entries.map((e) => <div key={e.clubId} className="list-item small"><Crest clubId={e.clubId} size={22} /><span className="grow">{clubById(e.clubId).name}</span><span className="tiny muted">{e.reason}{e.reason.startsWith('Ranking') ? ' (por enquanto)' : ''}</span></div>)}
              {pendingLib.map((y) => <div key={y} className="list-item small muted"><span className="grow">❔ Campeão da Libertadores {y}</span><span className="tiny">a definir</span></div>)}
            </div>
            <div className="bold small" style={{ marginTop: 8 }}>Ranking da Conmebol ({year - 4}–{year - 1})</div>
            <div className="list">{ranking.map(([c, p], i) => <div key={c} className="list-item small" style={c === my ? { outline: '1px solid var(--accent)' } : undefined}><span className="muted">{i + 1}º</span><Crest clubId={c} size={20} /><span className="grow">{clubById(c).name}</span><b>{p} pts</b></div>)}</div>
          </>
        )}
      </Card>

      {L.mundial && [...MUNDIAL_GROUPS].sort((a, b) => Number(L.mundial!.groups[b].includes(my)) - Number(L.mundial!.groups[a].includes(my))).map((gl) => (
        <Card key={gl} title={`Mundial • Grupo ${gl}`}>
          <StandingsTable rows={standings(L, 'mundial', gl)} me={my} zone={(i) => (i < 2 ? 'var(--good)' : undefined)} />
          <div className="list">{cwc.filter((f) => f.group === gl && !f.stage).map((f) => <div key={f.id}><div className="tiny muted">{venueOf(f).stadium}</div><KoGame f={f} onOpen={() => setDetail(f.id)} /></div>)}</div>
        </Card>
      ))}
      {L.mundial && ['Oitavas', 'Quartas de final', 'Semifinal', 'Final'].map((st) => {
        const list = cwc.filter((f) => f.stage === st);
        return (
          <Card key={st} title={`Mundial • ${st}`} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">Definido ao fim da fase anterior.</span>}
            <div className="list">{list.map((f) => <KoGame key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
        );
      })}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function Cup() {
  const g = useGame((s) => s.game)!;
  const [detail, setDetail] = useState<string | null>(null);
  return (
    <div className="stack">
      <SupercopaCard onOpen={setDetail} />
      <Card title={<><CompMark comp="copa" name="Copa do Brasil" height={40} />{`Copa do Brasil ${g.league.season}`}</>} />
      {CUP_STAGES.map((st, i) => {
        const games = g.league.fixtures.filter((f) => f.comp === 'copa' && f.round === i + 1);
        return (
          <Card key={st.stage} title={st.stage} aside={games[0] ? fmtDate(games[0].kickoff) : `sorteio em breve`}>
            {games.length === 0 && <span className="small muted">Aguardando a fase anterior.</span>}
            <div className="list">
              {games.map((f) => (
                <div key={f.id} className="list-item clickable" onClick={() => setDetail(f.id)}>
                  <Crest clubId={f.home} size={24} /><span className="grow small">{clubById(f.home).name}</span>
                  <b>{f.played ? `${f.hg} x ${f.ag}${f.pens ? ` (${f.pens[0]}x${f.pens[1]})` : ''}` : fmtTime(f.kickoff)}</b>
                  <span className="grow small right">{clubById(f.away).name}</span><Crest clubId={f.away} size={24} />
                </div>
              ))}
            </div>
          </Card>
        );
      })}
      <PlayoffB onOpen={setDetail} />
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

/** Supercopa do Brasil da temporada: jogo único em campo neutro. */
function SupercopaCard({ onOpen }: { onOpen: (id: string) => void }) {
  const g = useGame((s) => s.game)!;
  const f = g.league.fixtures.find((x) => x.comp === 'supercopa');
  if (!f) return null;
  const v = venueOf(f);
  const city = cityById(v.cityId);
  return (
    <Card title={<><CompMark comp="supercopa" name={SUPERCOPA.full} height={40} fallback={`${SUPERCOPA.emoji} `} />{`${SUPERCOPA.full} ${g.league.season}`}</>} aside={<SimTag>sede simulada</SimTag>}>
      <div className="list"><KoGame f={f} onOpen={() => onOpen(f.id)} /></div>
      <p className="tiny dim">{v.stadium}, {city.name} • {fmtWeekdayDate(f.kickoff)} às {fmtTime(f.kickoff)}. Campeão do Brasileirão x campeão da Copa do Brasil do ano anterior (se for o mesmo clube, o vice do Brasileirão). Jogo único; empate vai para os pênaltis.</p>
    </Card>
  );
}

function PlayoffB({ onOpen }: { onOpen: (id: string) => void }) {
  const g = useGame((s) => s.game)!;
  const games = g.league.fixtures.filter((f) => f.comp === 'serie-b' && f.leg);
  if (!games.length) return null;
  return (
    <Card title="Série B • Playoff de acesso" aside="ida e volta">
      <div className="list">{games.map((f) => <KoGame key={f.id} f={f} onOpen={() => onOpen(f.id)} />)}</div>
      <p className="tiny dim">3º x 6º e 4º x 5º. O mais bem colocado decide em casa; empate no agregado vai para os pênaltis. Os vencedores sobem.</p>
    </Card>
  );
}

function Squad() {
  const g = useGame((s) => s.game)!;
  const squad = [...g.league.squads[g.character.clubId]].sort((a, b) => 'GOLZAGLATVOLMEIATA'.indexOf(a.pos) - 'GOLZAGLATVOLMEIATA'.indexOf(b.pos) || b.overall - a.overall);
  return (
    <Card title="Elenco" aside={<SimTag>elenco simulado</SimTag>}>
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Nº</th><th>Pos</th><th>Nome</th><th className="num">Idade</th><th className="num">Overall</th><th className="num">Gols</th><th className="num">Valor</th></tr></thead>
          <tbody>
            {squad.map((p) => (
              <tr key={p.id}><td>{p.number}</td><td className="muted">{p.pos}</td><td>{p.name}</td><td className="num">{p.age}</td><td className="num bold" style={{ color: p.overall >= 80 ? 'var(--gold)' : undefined }}>{p.overall}</td><td className="num">{p.goals}</td><td className="num">R$ {p.value.toFixed(1)}M</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Club() {
  const g = useGame((s) => s.game)!;
  const c = clubById(g.character.clubId);
  const L = g.league;
  const value = L.squads[c.id].reduce((a, p) => a + p.value, 0);
  return (
    <div className="stack">
      <div className="grid g3">
        <Stat label="Diretoria" value={`${Math.round(L.boardApproval[c.id])}%`} sub="aprovação" />
        <Stat label="Força" value={Math.round(L.strength[c.id])} sub="índice simulado" />
        <Stat label="Elenco" value={`R$ ${Math.round(value)}M`} sub="valor de mercado" tone="gold" />
      </div>
      <Card title="Ficha do clube" icon={<Landmark size={20} />}>
        <div className="info-line">🏟️ Estádio: {c.stadium} ({c.capacity.toLocaleString('pt-BR')} lugares)</div>
        <div className="info-line">📍 Cidade: {cityById(c.cityId).name} – {cityById(c.cityId).state}</div>
        <div className="info-line">🧑‍💼 Treinador: {L.coaches[c.id]} <SimTag /></div>
        <div className="info-line">🏛️ Presidente: {L.presidents[c.id]} <SimTag /></div>
        <div className="info-line">⚔️ Rivais: {c.rivals.map((r) => clubById(r).name).join(', ') || '—'}</div>
        <div className="info-line">🏆 Títulos no jogo: {(L.titles[c.id] ?? []).join(', ') || 'nenhum ainda'}</div>
      </Card>
    </div>
  );
}

function History() {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const attended = g.matchLog.filter((e) => e.how === 'estadio');
  return (
    <div className="stack">
      <Card title="Temporadas" icon={<Trophy size={20} />}>
        {L.history.length === 0 && <Empty>A primeira temporada ({L.season}) está em andamento.</Empty>}
        <div className="list">
          {L.history.map((h) => (
            <div key={h.season} className="list-item">
              <b>{h.season}</b>
              <div className="grow small">Campeão: {clubById(h.champion).name}{h.cupChampion ? ` • Copa: ${clubById(h.cupChampion).name}` : ''}{h.supercopa ? ` • Supercopa: ${clubById(h.supercopa).name}` : ''}{h.libertadores ? ` • Libertadores: ${clubById(h.libertadores).name}` : ''}{h.sulamericana ? ` • Sul-Americana: ${clubById(h.sulamericana).name}` : ''}{h.intercontinental ? ` • Intercontinental: ${clubById(h.intercontinental).name}` : ''}{h.mundial ? ` • Mundial: ${clubById(h.mundial).name}` : ''}{h.myContinental ? <><br /><span className="tiny muted">Seu time: {h.myContinental}</span></> : null}</div>
              <div className="right small">Seu time: <b>{h.myClubPos}º</b> ({h.myClubPts} pts)<br /><span className="tiny muted">{h.attended} jogo(s) no estádio</span></div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Partidas assistidas no estádio" icon={<Ticket size={20} />} aside={`${attended.length}`}>
        {attended.length === 0 && <Empty>Você ainda não foi ao estádio.</Empty>}
        <div className="list">
          {attended.map((e) => {
            const f = L.fixtures.find((x) => x.id === e.fixtureId);
            const it = g.inventory.find((i) => i.category === 'ingresso' && i.acquiredAt >= e.t && i.acquiredAt <= e.t + DAY);
            return (
              <div key={e.fixtureId + e.t} className="list-item">
                <span>🎟️</span>
                <div className="grow small">{f ? `${clubById(f.home).name} ${f.hg} x ${f.ag} ${clubById(f.away).name}` : it?.name ?? 'Partida de temporada anterior'}<div className="tiny muted">{fmtDate(e.t)} {e.late ? '• chegou atrasado' : ''}</div></div>
                {e.result && <span className={`form-dot ${e.result}`}>{e.result}</span>}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

// ---------- Ingressos ----------

function Tickets({ initialFixture, initialCompanions, planId }: { initialFixture?: string; initialCompanions?: string; planId?: string }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const my = g.character.clubId;
  const [buying, setBuying] = useState<string | null>(initialFixture ?? null);
  const [barFor, setBarFor] = useState<string | null>(null);
  const upcomingF = clubFixtures(g.league, my).filter((f) => !f.played && f.kickoff > g.now).slice(0, 8);
  const mine = g.tickets.filter((t) => t.status === 'valido' && g.league.fixtures.some((x) => x.id === t.fixtureId));
  const past = g.tickets.filter((t) => t.status !== 'valido').slice(-15).reverse();
  return (
    <div className="stack">
      <Card title="Meus ingressos" icon={<Ticket size={20} />}>
        {mine.length === 0 && <Empty>Nenhum ingresso válido.</Empty>}
        <div className="stack">{mine.map((t) => {
          const f = g.league.fixtures.find((x) => x.id === t.fixtureId);
          if (!f) return null;
          return (
            <TicketStub key={t.id} stub={stubOf(g, f, t)}>
              <span className="tiny muted grow">{t.qty}x {ticketPlace(t)}{t.companions.length ? ` • com ${t.companions.map((id) => shortName(g.people.find((p) => p.id === id))).join(', ')}` : ''}</span>
              <span className="small gold">{brl(t.price)}</span>
            </TicketStub>
          );
        })}</div>
      </Card>
      <Card title="Comprar ingresso" aside={g.socio ? "sócio compra antes" : "vendas abrem 20 dias antes"}>
        <div className="list">
          {upcomingF.map((f) => {
            const open = salesOpen(g, f);
            const has = g.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
            const soon = f.kickoff - g.now < 3 * 3600_000;
            return (
              <div key={f.id} className="list-item">
                <Crest clubId={f.home === my ? f.away : f.home} size={30} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="small bold ellipsis">{clubById(f.home).short} x {clubById(f.away).short} • {venueOf(f).stadium}</div>
                  <div className="tiny muted">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {cityById(venueOf(f).cityId).name}</div>
                </div>
                {soon && <button className="btn sm" onClick={() => setBarFor(f.id)}>🍻 Bar</button>}
                {has ? <span className="chip good">comprado</span> : <button className="btn sm primary" disabled={!open} onClick={() => setBuying(f.id)}>{open ? (presaleDays(g, f) && g.now < f.kickoff - 20 * DAY ? 'Pré-venda' : 'Comprar') : `abre ${fmtDate(salesOpenAt(g, f))}`}</button>}
              </div>
            );
          })}
        </div>
      </Card>
      <ScalperCard />
      <Card title="Ingressos históricos">
        {past.length === 0 && <Empty>Seus ingressos usados aparecem aqui e na coleção.</Empty>}
        <div className="stack">{past.map((t) => {
          const f = g.league.fixtures.find((x) => x.id === t.fixtureId);
          const why = t.status === 'perdido' ? t.lostReason ?? 'Não foi usado.' : 'Você entrou no estádio.';
          if (!f) return <div key={t.id} className="list-item small"><span>{t.status === 'usado' ? '✅' : '❌'}</span><span className="grow">Temporada anterior • {ticketPlace(t)}</span><span className="muted">{t.status}</span></div>;
          return (
            <TicketStub key={t.id} stub={stubOf(g, f, t)} compact>
              <span className="tiny muted grow">{t.status === 'usado' ? '✅ Usado' : '❌ Perdido'} • {why}</span>
            </TicketStub>
          );
        })}</div>
      </Card>
      {buying && <BuyTicketModal fixtureId={buying} initialCompanions={buying === initialFixture ? initialCompanions : undefined} planId={buying === initialFixture ? planId : undefined} onClose={() => setBuying(null)} />}
      {barFor && <BarModal fixtureId={barFor} onClose={() => setBarFor(null)} onConfirm={(ids) => { if (run((s) => watchAtBar(s, s.league.fixtures.find((x) => x.id === barFor)!, ids))) setBarFor(null); }} />}
    </div>
  );
}

function BarModal({ fixtureId, onClose, onConfirm }: { fixtureId: string; onClose: () => void; onConfirm: (ids: string[]) => void }) {
  const [ids, setIds] = useState<string[]>([]);
  const g = useGame((s) => s.game)!;
  const f = g.league.fixtures.find((x) => x.id === fixtureId)!;
  return (
    <Modal title="Mesa no Boteco do Seu Valdir" onClose={onClose}>
      <p className="small muted">{clubById(f.home).name} x {clubById(f.away).name} às {fmtTime(f.kickoff)}. Reserva sem custo: o consumo é cobrado no apito final. Esteja em casa 45 min antes.</p>
      <PeoplePicker value={ids} onChange={setIds} />
      <button className="btn primary block mt" onClick={() => onConfirm(ids)}>Reservar mesa</button>
    </Modal>
  );
}

function BuyTicketModal({ fixtureId, initialCompanions, planId, onClose }: { fixtureId: string; initialCompanions?: string; planId?: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const f = g.league.fixtures.find((x) => x.id === fixtureId)!;
  const sectors = sectorsFor(g, f);
  const layout = useMemo(() => stadiumLayout(f.venue ?? f.home), [f.home, f.venue]);
  const avail = useMemo(() => Object.fromEntries(layout.blocks.map((b) => [b.id, blockAvailability(g, f, b)])), [layout, g.tickets, f]);
  const states = useMemo(() => Object.fromEntries(layout.blocks.map((b) => [b.id, { allowed: blockAllowed(g, f, b), soldOut: avail[b.id].soldOut, free: avail[b.id].free, total: avail[b.id].total }])), [layout, avail]);
  const [blockId, setBlockId] = useState<string | null>(null);
  const block = layout.blocks.find((b) => b.id === blockId) ?? null;
  const initialIds = (initialCompanions ?? '').split(',').filter((id) => id && g.people.some((p) => p.id === id)).slice(0, MAX_TICKETS - 1);
  const [qty, setQty] = useState(1 + initialIds.length);
  const [seats, setSeats] = useState<string[]>([]);
  const [companions, setCompanions] = useState<string[]>(initialIds);
  const [gp, setGp] = useState(() => initialGroupPay(initialIds, planId, f.kickoff, g.now));
  const groupPlan = planId ? ensureVoyage(g).plans.find((p) => p.id === planId) : undefined;
  const city = cityById(venueOf(f).cityId);
  const [urban, setUrban] = useState<UrbanMode>(city.metro ? 'metro' : 'uber');
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const price = block ? blockPrice(g, f, block) : 0;
  const socioOff = block ? socioTicketDiscount(g, f, price) : 0;
  const total = price * qty - socioOff;
  const plan = plannedCityAt(g, f.kickoff - 30 * MIN);
  const inCity = plan.cityId === city.id && !plan.transit;
  const arrival = inCity && plan.arrive ? checkArrival(plan.arrive, plan.transferMin ?? 30, f, urban) : null;
  const urb = urbanCost(urban, STADIUM_BASE_MIN);
  const anyOpen = layout.blocks.some((b) => states[b.id].allowed && !states[b.id].soldOut);
  const away = f.away === g.character.clubId;

  const pickBlock = (id: string) => {
    setBlockId(id);
    const b = layout.blocks.find((x) => x.id === id)!;
    setSeats(bestSeats(b, avail[id].taken, Math.min(qty, avail[id].free)));
  };
  const changeQty = (n: number) => {
    setQty(n);
    setCompanions(companions.slice(0, n - 1));
    if (block) setSeats(bestSeats(block, avail[block.id].taken, n));
  };
  const changeCompanions = (v: string[]) => {
    setCompanions(v);
    setGp((x) => ({ ...x, with: v }));
    if (v.length + 1 > qty) { const n = Math.min(MAX_TICKETS, v.length + 1); setQty(n); if (block) setSeats(bestSeats(block, avail[block.id].taken, Math.min(n, avail[block.id].free))); }
  };
  const toggleSeat = (id: string) => setSeats(seats.includes(id) ? seats.filter((x) => x !== id) : [...seats, id].slice(-qty));

  return (
    <Modal title="Comprar ingresso" onClose={onClose}>
      <div className="match" style={{ marginBottom: 10 }}>
        <div><Crest clubId={f.home} size={44} /><div className="small bold">{clubById(f.home).short}</div></div>
        <div className="small muted">{fmtWeekdayDate(f.kickoff)}<br />{fmtTime(f.kickoff)}</div>
        <div><Crest clubId={f.away} size={44} /><div className="small bold">{clubById(f.away).short}</div></div>
      </div>
      <p className="center small muted" style={{ marginTop: 0 }}>{venueOf(f).stadium} • {city.name}</p>
      <div className="stack">
        <div className="field"><label>1. Escolha o setor no mapa</label>
          <div className="tiny muted" style={{ marginBottom: 6 }}>{away ? 'Jogo fora de casa: só o setor visitante (verde) e as cadeiras estão liberados para você.' : 'Toque num setor colorido. Setores escuros com ✕ estão esgotados.'}</div>
          <StadiumMap layout={layout} states={states} selected={blockId} onSelect={(b) => pickBlock(b.id)} />
          <div className="sector-legend">
            {sectors.map((x) => {
              const prices = layout.blocks.filter((b) => b.type === x.id).map((b) => blockPrice(g, f, b));
              if (!prices.length) return null;
              return <span key={x.id}><i style={{ background: SECTOR_COLORS[x.id] }} />{x.name} <b className="gold">a partir de {brl(Math.min(...prices))}</b></span>;
            })}
            <span><i style={{ background: '#3a2a2e' }} />Esgotado</span>
            <span><i style={{ background: SECTOR_COLORS[away ? 'arquibancada' : 'visitante'], opacity: 0.25 }} />{away ? 'Torcida da casa' : 'Torcida visitante'}</span>
          </div>
          <div className="tiny muted stadium-note">🏟️ {venueOf(f).stadium} • capacidade {venueOf(f).capacity.toLocaleString('pt-BR')}{layout.def.note ? ` • ${layout.def.note}` : ''}{layout.def.aprox ? ' • Desenho aproximado.' : ''}</div>
          {!anyOpen && <Notice tone="bad">Ingressos esgotados para esta partida. 😢</Notice>}
        </div>

        {block && (
          <>
            <div className="option-card on">
              <div className="row between"><b>{block.name}</b><b className="gold">{brl(price)} / lugar</b></div>
              <div className="tiny muted">{sectorLabel(block.type)} • {block.level} • {states[block.id].free} de {states[block.id].total} lugares livres{block.type === 'arquibancada' && g.torcida && torcidaTicketOff(g) > 0 ? ` • ${Math.round(torcidaTicketOff(g) * 100)}% off da torcida` : ''}</div>
            </div>
            <div className="field"><label>2. Quantos ingressos?</label>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => <button key={n} className={`btn sm ${qty === n ? 'primary' : ''}`} disabled={n > states[block.id].free} onClick={() => changeQty(n)}>{n}</button>)}
                <input className="input" type="number" min={1} max={Math.min(MAX_TICKETS, states[block.id].free)} value={qty} style={{ width: 90 }} onChange={(e) => changeQty(Math.max(1, Math.min(MAX_TICKETS, states[block.id].free, Math.floor(Number(e.target.value)) || 1)))} aria-label="Quantidade de ingressos" />
              </div>
            </div>
            <div className="field"><label>3. Escolha os lugares ({seats.length}/{qty})</label>
              <SeatGrid block={block} taken={avail[block.id].taken} selected={seats} max={qty} onToggle={toggleSeat} />
              <div className="seat-legend tiny muted"><span><i className="sseat" />livre</span><span><i className="sseat sel" />seu</span><span><i className="sseat taken" />vendido</span>
                <button className="btn sm" onClick={() => setSeats(bestSeats(block, avail[block.id].taken, qty))}>Melhores lugares juntos</button>
              </div>
              {seats.length > 0 && <div className="small">🎟️ {describeSeats(seats)}</div>}
            </div>
            {groupPlan && <div className="tiny" style={{ color: 'var(--gold)' }}>👥 {groupPlan.title}: {initialIds.length} amigo(s) que toparam já selecionados.</div>}
            <div className="field"><label>Acompanhantes (opcional)</label><PeoplePicker value={companions} onChange={changeCompanions} /></div>
            <div className="field"><label>Ida ao estádio</label>
              <select className="input" value={urban} onChange={(e) => setUrban(e.target.value as UrbanMode)}>
                {URBAN_MODES.filter((u) => (u.id !== 'metro' || city.metro) && (u.id !== 'carro' || g.car || rentalAvailableIn(g, city.id, f.kickoff))).map((u) => <option key={u.id} value={u.id}>{u.name} — {brl(urbanCost(u.id, STADIUM_BASE_MIN).price)} • ~{urbanCost(u.id, STADIUM_BASE_MIN).minutes} min</option>)}
              </select>
            </div>
          </>
        )}
        {!inCity && (
          <Notice tone="warn" icon={<AlertTriangle size={18} />}>
            Pelas suas viagens atuais, você não estará em {city.name} na hora do jogo. Compre a passagem em Viagens.
            <div className="mt"><button className="btn sm" onClick={() => { onClose(); go('viagens', 'planejar', { fixture: f.id }); }}>Planejar viagem</button></div>
          </Notice>
        )}
        {arrival && <Notice tone={arrival.level === 'ok' ? 'good' : arrival.level === 'apertado' ? 'warn' : 'bad'}>{arrival.message}</Notice>}
        {block && (
          <>
            {socioOff > 0 && <div className="row between small"><span className="muted">💳 Desconto de sócio (seu ingresso)</span><span className="good">-{brl(socioOff)}</span></div>}
            <GroupPayBox companions={companions} total={total} eventAt={f.kickoff} value={gp} onChange={setGp} />
            <PayPicker value={pay} onChange={setPay} amount={groupPayNow(total, gp, companions)} />
            <div className="row between"><span className="muted">Total ({qty}x {brl(price)}) + transporte no dia ≈ {brl(urb.price)}{groupPayNow(total, gp, companions) < total ? ` • agora ${brl(groupPayNow(total, gp, companions), true)}` : ''}</span><b className="gold" style={{ fontSize: 20 }}>{brl(total)}</b></div>
          </>
        )}
        <button className="btn primary block" disabled={!block || seats.length !== qty} onClick={() => { if (block && run((s) => buyTicket(s, s.league.fixtures.find((x) => x.id === fixtureId)!, block.type, qty, companions, urban, pay, { blockId: block.id, seats }, effectiveGroup(gp, companions)))) onClose(); }}>
          {!block ? 'Escolha um setor no mapa' : seats.length !== qty ? `Escolha ${qty - seats.length} lugar(es)` : (gp.mode === 'parte' && effectiveGroup(gp, companions) ? `Reservar e pagar minha parte • ${brl(groupPayNow(total, gp, companions), true)}` : `Confirmar compra • ${brl(total)}`)}
        </button>
      </div>
    </Modal>
  );
}

export { CLUBS };
