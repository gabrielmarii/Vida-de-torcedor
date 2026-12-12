import { venueOf } from '../../engine/world';
import { useState } from 'react';
import { AlertTriangle, Bed, CalendarDays, CircleDot, Landmark, MapPin, Plane, Ticket, Tv, Utensils, Zap } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { fanLevel } from '../../data/progression';
import { BROADCAST_KIND, nextFixtureOf, standings, divisionsOf, compLabel, compName } from '../../engine/league';
import { AGENDA_COLORS, agenda, upcoming } from '../../engine/calendar';
import { fmtDate, fmtDateTime, fmtTime, fmtWeekdayDate, MIN } from '../../engine/time';
import { brl } from '../../engine/util';
import { eat, sleep } from '../../engine/actions';
import { plannedCityAt } from '../../engine/travel';
import { FinalBanner } from '../components/FinalBanner';
import { finalThemeFor, nextMyFinal } from '../../engine/finalDay';
import { Bar, BrandMark, Card, CompMark, Crest, Meter, Modal, Notice, Stat, Tabs, hasBrandLogo } from '../components/ui';
import { LineupPreview } from '../components/MatchViews';
import { left } from '../components/TimeControls';
import { MatchDayCard, MatchDayPlanner } from '../components/MatchDay';
import { CrisisCards } from './FriendsScreen';
import { isFlex } from '../../engine/work';
import { homeOfficeActive, quotaView, startHomeOffice } from '../../engine/workFlex';
import { PalpiteCard } from '../components/Palpite';
import { careerView, overallOf, ageOf } from '../../engine/career';

export function HomeScreen() {
  const g = useGame((s) => s.game)!;
  const skipMinutes = useGame((s) => s.skipMinutes);
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const [tab, setTab] = useState<'jogo' | 'agenda' | 'indicadores' | 'noticias'>('jogo');
  const club = clubById(g.character.clubId);
  const next = nextFixtureOf(g.league, club.id, g.now);
  const inA = divisionsOf(g.league).a.includes(club.id);
  const table = standings(g.league, inA ? 'brasileirao' : 'serie-b');
  const pos = table.findIndex((r) => r.clubId === club.id) + 1;
  const lvl = fanLevel(g.fan.xp);
  const validTickets = g.tickets.filter((t) => t.status === 'valido').length;
  const unpaid = g.finance.bills.filter((b) => !b.paid && b.overdueDays > 0);

  return (
    <div className="stack">
      <section className="hero">
        <div className="row" style={{ gap: 16, alignItems: 'center' }}>
          <Crest clubId={club.id} size={84} />
          <div className="grow" style={{ minWidth: 0 }}>
            <h1 className="ellipsis">{club.name}</h1>
            <div className="sub">{g.character.firstName} {g.character.lastName} • 📅 {fmtDate(g.now)}</div>
            <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
              <span className="chip on">🏆 {inA ? 'Série A' : 'Série B'} {g.league.season}</span>
              <span className="chip">⭐ {lvl.name}</span>
            </div>
          </div>
        </div>
        <div className="grid g3" style={{ marginTop: 16 }}>
          <div className="tile">
            <div className="upper label">Paixão</div>
            <div className="value" style={{ fontSize: 20 }}>{Math.round(g.fan.passion)}%</div>
            <Bar value={g.fan.passion} thin />
          </div>
          <div className="tile">
            <div className="upper label">Felicidade</div>
            <div className="value" style={{ fontSize: 20 }}>{Math.round(g.needs.happiness)}%</div>
            <Bar value={g.needs.happiness} thin tone="auto" />
          </div>
          <div className="tile clickable" onClick={() => go('financas')} style={{ cursor: 'pointer' }}>
            <div className="upper label">Saldo</div>
            <div className="value gold" style={{ fontSize: 20 }}>{brl(g.finance.balance)}</div>
          </div>
        </div>
      </section>

      {unpaid.length > 0 && (
        <Notice tone="bad" icon={<AlertTriangle size={18} />}>
          Você tem {unpaid.length} conta(s) atrasada(s). <button className="btn sm" onClick={() => go('financas', 'contas')}>Pagar agora</button>
        </Notice>
      )}

      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'jogo', label: 'Próximo Jogo' }, { id: 'agenda', label: 'Agenda' }, { id: 'indicadores', label: 'Indicadores' }, { id: 'noticias', label: 'Notícias' }]} />

      {tab === 'jogo' && (
        <>
          <MatchDayCard />
          <CrisisCards compact />
          {next ? <NextMatchCard /> : <Card><p className="muted">Sem jogos programados. A próxima temporada será divulgada em breve.</p></Card>}
          <div className="grid g3">
            <Card className="center" onClick={() => go('time', 'ingressos')}>
              <Ticket size={26} color="var(--accent)" />
              <div className="muted mt">{validTickets ? `${validTickets} ingresso(s)` : 'Ingressos'}</div>
            </Card>
            <Card className="center" onClick={() => go('viagens')}>
              <Plane size={26} color="var(--accent)" />
              <div className="muted mt">Viagens</div>
            </Card>
            <Card className="center" onClick={() => go('time', 'tabela')}>
              <div className="display" style={{ fontSize: 28, color: 'var(--accent2)' }}>{pos}º</div>
              <div className="muted">Classificação</div>
            </Card>
          </div>
          <Card title="Rotina rápida" icon={<Zap size={20} />}>
            <div className="row wrap">
              <button className="btn" onClick={() => run((s) => eat(s, 'casa'))}><Utensils size={16} /> Cozinhar</button>
              <button className="btn" onClick={() => go('perfil', 'comida')}>🍽️ Comer / mercado</button>
              <button className="btn" onClick={() => go('telefone', 'rango')}>🛵 Rango</button>
              {g.job && isFlex(g.job) && (
                <button className="btn" disabled={homeOfficeActive(g)} onClick={() => run((s) => startHomeOffice(s, 2))}>💻 Trabalhar 2h{(() => { const v = quotaView(g); return v ? ` (${Math.round(v.pct * 100)}% da meta)` : ''; })()}</button>
              )}
              <button className="btn" onClick={() => run((s) => sleep(s))}><Bed size={16} /> Dormir até 7h</button>
              <button className="btn" onClick={() => skipMinutes(4 * 60, '+4 horas')}>⏩ +4 horas</button>
              <button className="btn" onClick={() => skipMinutes(24 * 60, '+1 dia')}>⏩ +1 dia</button>
            </div>
            <div className="grid g3 mt">
              <Meter label="Energia" value={g.needs.energy} />
              <Meter label="Sono" value={g.needs.sleep} />
              <Meter label="Alimentação" value={g.needs.satiety} />
            </div>
          </Card>
          <PalpiteCard />
          <CareerHomeCard />
        </>
      )}

      {tab === 'agenda' && <UpcomingCard />}

      {tab === 'indicadores' && (
        <Card title="Indicadores do personagem" icon={<CircleDot size={20} />} aside={<button className="btn sm" onClick={() => go('perfil')}>Perfil completo</button>}>
          <div className="grid g2 collapse">
            <Meter label="Saúde" value={g.needs.health} />
            <Meter label="Energia" value={g.needs.energy} />
            <Meter label="Felicidade" value={g.needs.happiness} />
            <Meter label="Estresse" value={g.needs.stress} tone="inverse" />
            <Meter label="Paixão pelo time" value={g.fan.passion} tone="gold" />
            <Meter label="Reputação de torcedor" value={g.fan.reputation} tone="gold" />
          </div>
          <div className="grid g4 mt">
            <Stat label="Jogos no estádio" value={g.fan.gamesAttended} />
            <Stat label="Jogos na TV" value={g.fan.gamesTV} />
            <Stat label="Viagens" value={g.fan.trips} />
            <Stat label="Amizades" value={g.people.filter((p) => p.role === 'amigo').length} />
          </div>
          <div className="mt">
            <div className="row between small"><span>{lvl.name}</span><span className="muted">{g.fan.xp} XP{lvl.next ? ` / ${lvl.next.xp}` : ''}</span></div>
            <Bar value={lvl.progress * 100} tone="gold" />
          </div>
        </Card>
      )}

      {tab === 'noticias' && (
        <Card title="Notícias" icon={<Landmark size={20} />}>
          <div className="list">
            {g.league.news.slice(0, 12).map((n) => (
              <div key={n.id} className="list-item">
                {n.clubId ? <Crest clubId={n.clubId} size={28} /> : <span>📰</span>}
                <div className="grow">
                  <div className="bold small">{n.title}</div>
                  <div className="small muted">{n.body}</div>
                  <div className="tiny dim">{fmtDateTime(n.t)}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

    </div>
  );
}

function NextMatchCard() {
  const g = useGame((s) => s.game)!;
  const skipTo = useGame((s) => s.skipTo);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const [lineup, setLineup] = useState(false);
  const [dayPlan, setDayPlan] = useState(false);
  const { go } = useNav();
  const club = clubById(g.character.clubId);
  const f = nextFixtureOf(g.league, club.id, g.now)!;
  const upcomingFinal = nextMyFinal(g, 30);
  const home = clubById(f.home);
  const away = clubById(f.away);
  const stadiumCity = venueOf(f).cityId;
  const ticket = g.tickets.find((t) => t.fixtureId === f.id && t.status === 'valido');
  const plan = plannedCityAt(g, f.kickoff - 30 * MIN);
  const conflicts = agenda(g, f.kickoff - 3 * 3600_000, f.kickoff + 2 * 3600_000).filter((i) => i.conflict && i.ref === f.id);
  const needTravel = stadiumCity !== g.location.cityId && plan.cityId !== stadiumCity;
  return (
    <>
    {upcomingFinal && upcomingFinal.id !== f.id && (
      <div style={{ marginBottom: 12 }}><FinalBanner f={upcomingFinal} prep /></div>
    )}
    <Card title="Próximo Jogo" icon={<CircleDot size={20} />} aside={compLabel(f).split(' • ')[1]}>
      {finalThemeFor(g, f) ? <FinalBanner f={f} prep /> : (
        <div className="match">
          <div><Crest clubId={f.home} size={74} /><div className="team-name">{home.name}</div></div>
          <div className="vs"><CompMark comp={f.comp} group={f.group} name={compName(f)} height={44} />{compName(f).toUpperCase()}<div className="tiny muted" style={{ marginTop: 4 }}>x</div></div>
          <div><Crest clubId={f.away} size={74} /><div className="team-name">{away.name}</div></div>
        </div>
      )}
      <hr className="sep" />
      <div className="info-line"><CalendarDays size={18} /> {fmtWeekdayDate(f.kickoff)} • {fmtTime(f.kickoff)}</div>
      <div className="info-line"><Landmark size={18} /> {venueOf(f).stadium}</div>
      <div className="info-line"><MapPin size={18} /> {cityById(stadiumCity).name} – {cityById(stadiumCity).state}{stadiumCity !== g.character.homeCityId ? ' (fora da sua cidade)' : ''}</div>
      <div className="info-line"><Tv size={18} /> <span className="row wrap" style={{ gap: 6 }}>{f.broadcast.map((b) => hasBrandLogo('tv', b)
        ? <span key={b} className="chip bc-chip"><BrandMark kind="tv" id={b} name={b} height={22} fallback={b} /> <span className="tiny muted">{BROADCAST_KIND[b]}</span></span>
        : <span key={b} className="chip">{b} <span className="tiny muted">{BROADCAST_KIND[b]}</span></span>)}</span></div>
      {conflicts.length > 0 && <Notice tone="warn" icon={<AlertTriangle size={18} />}>Conflito na agenda: o horário do jogo bate com outro compromisso (trabalho ou viagem). Veja no Calendário.</Notice>}
      {ticket && needTravel && <Notice tone="bad" icon={<AlertTriangle size={18} />}>Você tem ingresso, mas ainda não tem viagem para {cityById(stadiumCity).name}! <button className="btn sm" onClick={() => go('viagens', 'planejar', { fixture: f.id })}>Planejar</button></Notice>}
      <div className="row wrap mt">
        {f.kickoff > g.now ? (
          <button className="btn primary" onClick={() => skipTo(f.kickoff, 'Até o apito inicial')}>▶ Ir até o jogo <span className="tiny" style={{ opacity: .75 }}>em {left(f.kickoff - g.now)}</span></button>
        ) : f.live ? (
          <button className="btn primary" onClick={() => setLiveOpen(true)}><span className="live-dot" /> Assistir ao vivo</button>
        ) : null}
        {ticket ? <span className="chip good">🎟️ Ingresso garantido ({ticket.sector})</span> : <button className="btn primary" onClick={() => go('time', 'ingressos', { fixture: f.id })}><Ticket size={16} /> Comprar ingresso</button>}
        {stadiumCity !== g.character.homeCityId && <button className="btn" onClick={() => go('viagens', 'planejar', { fixture: f.id })}><Plane size={16} /> Planejar viagem</button>}
        <button className="btn" onClick={() => setLineup(true)}>👕 Escalações</button>
        {!f.played && <button className="btn" onClick={() => setDayPlan(true)}>🗓️ Dia de jogo</button>}
        <button className="btn" onClick={() => go('social', 'pessoas')}>🍻 Ver com amigos</button>
      </div>
      {dayPlan && <MatchDayPlanner f={f} onClose={() => setDayPlan(false)} />}
      {lineup && (
        <Modal title="Escalações" onClose={() => setLineup(false)} wide>
          <LineupPreview f={f} now={g.now} actions={<button className="btn block" style={{ gridColumn: '1 / -1' }} onClick={() => setLineup(false)}>Fechar</button>} />
        </Modal>
      )}
    </Card>
    </>
  );
}

function UpcomingCard() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const items = upcoming(g, 8);
  return (
    <Card title="Próximos acontecimentos" icon={<CalendarDays size={20} />} aside={<button className="btn sm" onClick={() => go('calendario')}>Calendário</button>}>
      <div className="col">
        {items.length === 0 && <span className="muted">Nada agendado.</span>}
        {items.map((i) => (
          <div key={i.id} className={`agenda-item ${i.conflict ? 'conflict' : ''}`}>
            <span className="stripe" style={{ background: AGENDA_COLORS[i.kind] }} />
            <div className="grow">
              <div className="bold small">{i.title} {i.conflict && <span className="chip bad tiny">conflito</span>}</div>
              {i.subtitle && <div className="tiny muted">{i.subtitle}</div>}
            </div>
            <div className="right tiny muted">{fmtWeekdayDate(i.start)}<br />{i.allDay ? 'dia todo' : fmtTime(i.start)}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

const CAREER_STAGE: Record<string, string> = { amador: 'Amador', base: 'Base', pro: 'Profissional', livre: 'Agente livre' };

/** Atalho do Modo Carreira no Início. */
function CareerHomeCard() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const c = careerView(g);
  if (c.stage === 'aposentado') return null;
  if (c.stage === 'nenhum') {
    const age = ageOf(g);
    if (age < 13 || age > 34) return null;
    return (
      <Card title="Quer virar jogador? ⚽" icon={<CircleDot size={20} />} aside={<button className="btn sm primary" onClick={() => go('perfil', 'carreira')}>Começar</button>}>
        <p className="small muted" style={{ margin: 0 }}>Treine, encare peneiras, entre numa base e assine seu primeiro contrato profissional. Modo Carreira em Perfil.</p>
      </Card>
    );
  }
  const k = c.contract;
  const offers = c.offers.filter((o) => g.now <= o.expires).length;
  const next = g.commitments.filter((x) => !x.done && x.payload?.career && x.start > g.now).sort((a, b) => a.start - b.start)[0];
  return (
    <Card title={`Carreira: ${CAREER_STAGE[c.stage]} ⚽`} icon={<CircleDot size={20} />} aside={<button className="btn sm" onClick={() => go('perfil', 'carreira')}>Abrir</button>}>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="chip on">Nota {overallOf(c.attrs, c.pos)}</span>
        {k && <span className="chip">{clubById(k.clubId).name}</span>}
        <span className="chip">Fama {Math.round(c.fame)}</span>
        {offers > 0 && <span className="chip on">📬 {offers} proposta(s)</span>}
      </div>
      {next && <div className="tiny muted mt">Próximo: {next.title} • {fmtDateTime(next.start)}</div>}
    </Card>
  );
}
