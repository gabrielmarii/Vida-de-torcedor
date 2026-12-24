import { venueOf } from '../../engine/world';
import { Fragment, useState, type ReactNode } from 'react';
import { HOME_CARDS, useMenuPrefs } from '../menuPrefs';
import { AlertTriangle, Bed, CalendarDays, CircleDot, Landmark, MapPin, Plane, Ticket, Tv, Utensils, Zap } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { divisionInfo } from '../../engine/brasil';
import { focusName, focusPosition } from '../../engine/focus';
import { useNav } from '../nav';
import { GoalsHomeCard } from './Goals';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { fanLevel } from '../../data/progression';
import { BROADCAST_KIND, nextFixtureOf, standings, compLabel, compName } from '../../engine/league';
import { AGENDA_COLORS, agenda, upcoming } from '../../engine/calendar';
import { fmtDate, fmtDateTime, fmtTime, fmtWeekdayDate, MIN } from '../../engine/time';
import { brl, brlCompact } from '../../engine/util';
import { eat, sleep } from '../../engine/actions';
import { plannedCityAt } from '../../engine/travel';
import { FinalBanner } from '../components/FinalBanner';
import { finalThemeFor, nextMyFinal } from '../../engine/finalDay';
import { Bar, BrandMark, Empty, Card, CompMark, Crest, Meter, Modal, Notice, Tabs, hasBrandLogo } from '../components/ui';
import { LineupPreview } from '../components/MatchViews';
import { left } from '../components/TimeControls';
import { DayScene } from '../components/DayScene';
import { MatchDayCard, MatchDayPlanner } from '../components/MatchDay';
import { ClubMoodCard } from '../components/ClubMood';
import { CrisisCards } from './FriendsScreen';
import { isFlex } from '../../engine/work';
import { homeOfficeActive, quotaView, startHomeOffice } from '../../engine/workFlex';
import { buildToday } from '../../engine/today';
import { backdropProps } from '../../data/compBackdrop';
import type { Fixture } from '../../engine/types';
import '../nextGames.css';
import { careerView, overallOf, ageOf } from '../../engine/career';

export function HomeScreen() {
  const g = useGame((s) => s.game)!;
  const skipMinutes = useGame((s) => s.skipMinutes);
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const [tab, setTab] = useState<'jogo' | 'agenda'>('jogo');
  const [exact, setExact] = useState(false);
  const [custom, setCustom] = useState(false);
  const home = useMenuPrefs((st) => st.home);
  const club = clubById(g.character.clubId);
  const next = nextFixtureOf(g.league, club.id, g.now);
  // save de um campeonato só: vale a tabela dele
  const div = g.focus ? null : divisionInfo(g.league, club.id);
  const pos = div ? standings(g.league, div.comp, div.group).findIndex((r) => r.clubId === club.id) + 1 : focusPosition(g)?.pos ?? 0;
  const lvl = fanLevel(g.fan.xp);
  const validTickets = g.tickets.filter((t) => t.status === 'valido').length;
  const unpaid = g.finance.bills.filter((b) => !b.paid && b.overdueDays > 0);

  return (
    <div className="stack">
      <section className="hero">
        <DayScene />
        <div className="row" style={{ gap: 16, alignItems: 'center' }}>
          <Crest clubId={club.id} size={84} />
          <div className="grow" style={{ minWidth: 0 }}>
            <h1 className="ellipsis">{club.name}</h1>
            <div className="sub">{g.character.firstName} {g.character.lastName} • 📅 {fmtDate(g.now)}</div>
            <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
              <span className="chip on">🏆 {div ? `${div.label} ${g.league.season}` : focusName(g)}</span>
              <span className="chip">⭐ {lvl.name}</span>
            </div>
          </div>
        </div>
        <div className="grid g3" style={{ marginTop: 16 }}>
          <div className="tile">
            <div className="upper label">Paixão</div>
            <div className="value">{Math.round(g.fan.passion)}%</div>
            <Bar value={g.fan.passion} thin />
          </div>
          <div className="tile">
            <div className="upper label">Felicidade</div>
            <div className="value">{Math.round(g.needs.happiness)}%</div>
            <Bar value={g.needs.happiness} thin tone="auto" />
          </div>
          <div className="tile clickable" onClick={() => setExact((x) => !x)} style={{ cursor: 'pointer' }} role="button" aria-label="Saldo: toque para alternar entre valor resumido e exato">
            <div className="upper label row between"><span>Saldo</span><button className="tile-go" aria-label="Abrir Finanças" onClick={(e) => { e.stopPropagation(); go('financas'); }}>›</button></div>
            <div className={`value gold money ${exact ? 'exact' : ''}`}>{exact ? brl(g.finance.balance) : brlCompact(g.finance.balance)}</div>
          </div>
        </div>
      </section>

      {unpaid.length > 0 && home.hidden.includes('hoje') && (
        <Notice tone="bad" icon={<AlertTriangle size={18} />}>
          Você tem {unpaid.length} conta(s) atrasada(s). <button className="btn sm" onClick={() => go('financas', 'contas')}>Pagar agora</button>
        </Notice>
      )}

      <div className="home-tabs">
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'jogo', label: 'Próximo Jogo' }, { id: 'agenda', label: 'Agenda' }]} />
        <button className="btn sm ghost" onClick={() => setCustom(true)} aria-label="Personalizar o Início">⚙️ Personalizar</button>
      </div>
      {custom && <HomeCustomize onClose={() => setCustom(false)} />}

      {tab === 'jogo' && (() => {
        const cards: Record<string, ReactNode> = {
          hoje: <TodayCard />,
          diadejogo: <MatchDayCard />,
          clima: <ClubMoodCard />,
          crises: <CrisisCards compact />,
          proximo: next ? <NextMatchCard /> : <Card>
            <Empty>{g.focus ? 'Seu time não tem jogo marcado agora. Veja o andamento em Meu campeonato.' : 'Sem jogos programados por enquanto. A próxima temporada será divulgada em breve.'}</Empty>
            <div className="row wrap center-row">
              <button className="btn" onClick={() => setTab('agenda')}><CalendarDays size={16} /> Ver agenda</button>
              <button className="btn" onClick={() => go('time', 'tabela')}>🏆 {g.focus ? 'Meu campeonato' : 'Ver classificação'}</button>
            </div>
          </Card>,
          atalhos: <div className="grid g3">
            <Card className="center quick" onClick={() => go('time', 'ingressos')}>
              <span className="quick-ico"><Ticket size={26} color="var(--accent)" /></span>
              <div className="muted quick-lbl">{validTickets ? `${validTickets} ingresso(s)` : 'Ingressos'}</div>
            </Card>
            <Card className="center quick" onClick={() => go('viagens')}>
              <span className="quick-ico"><Plane size={26} color="var(--accent)" /></span>
              <div className="muted quick-lbl">Viagens</div>
            </Card>
            <Card className="center quick" onClick={() => go('time', 'tabela')}>
              <span className="quick-ico display" style={{ fontSize: 28, color: 'var(--accent2)' }}>{pos ? `${pos}º` : '–'}</span>
              <div className="muted quick-lbl">{g.focus ? 'Meu campeonato' : 'Classificação'}</div>
            </Card>
          </div>,
          rotina: <Card title="Rotina rápida" icon={<Zap size={20} />}>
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
          </Card>,
          metas: <GoalsHomeCard onOpen={() => go('perfil', 'metas')} />,
          carreira: <CareerHomeCard />,
          estado: <Card title="Como você está" icon={<CircleDot size={20} />} aside={<button className="btn sm" onClick={() => go('perfil')}>Perfil</button>}>
            <div className="grid g2 collapse">
              <Meter label="Saúde" value={g.needs.health} />
              <Meter label="Energia" value={g.needs.energy} />
              <Meter label="Felicidade" value={g.needs.happiness} />
              <Meter label="Estresse" value={g.needs.stress} tone="inverse" />
            </div>
          </Card>,
        };
        const col = (c: 'main' | 'side') => home.order.filter((id) => HOME_CARDS.find((x) => x.id === id)?.col === c && !home.hidden.includes(id)).map((id) => <Fragment key={id}>{cards[id]}</Fragment>);
        return (
          <div className="home-cols">
            <div className="home-main">{col('main')}</div>
            <div className="home-side">{col('side')}</div>
          </div>
        );
      })()}

      {tab === 'agenda' && <UpcomingCard />}

    </div>
  );
}

/** Resumo do dia: só o que precisa de atenção (jogo, contas, convites, corpo). */
function TodayCard() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const items = buildToday(g);
  if (!items.length) return null;
  return (
    <Card title="Hoje" icon={<CalendarDays size={20} />}>
      <div className="col today-list">
        {items.map((i) => (
          <button key={i.id} className={`today-item ${i.tone}`} onClick={() => go(i.to[0], i.to[1])}>
            <span className="today-ico">{i.icon}</span>
            <span className="grow small">{i.text}</span>
            <span className="muted">›</span>
          </button>
        ))}
      </div>
    </Card>
  );
}

/** Os jogos seguintes do clube, cada um nas cores do seu campeonato. Tocar abre os ingressos do jogo. */
function NextGamesStrip({ after }: { after: Fixture }) {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const my = g.character.clubId;
  const list = g.league.fixtures.filter((f) => (f.home === my || f.away === my) && !f.played && f.id !== after.id && f.kickoff > after.kickoff).sort((a, b) => a.kickoff - b.kickoff).slice(0, 4);
  if (!list.length) return null;
  return (
    <div className="fold-keep">
      <h4 className="ng-title">Próximos jogos</h4>
      <div className="ng-strip" data-noswipe>
        {list.map((f) => {
          const has = g.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
          return (
            <button key={f.id} className="ng" {...backdropProps(f)} aria-label={`${compName(f)}: ${clubById(f.home).name} x ${clubById(f.away).name}, ${fmtWeekdayDate(f.kickoff)} às ${fmtTime(f.kickoff)}`} onClick={() => go('time', has ? 'jogos' : 'ingressos', { fixture: f.id })}>
              <span className="ng-tag"><b>{compName(f)}</b>{has && <span>🎟️</span>}</span>
              <span className="ng-row"><Crest clubId={f.home} size={36} /><b>{fmtTime(f.kickoff)}</b><Crest clubId={f.away} size={36} /></span>
              <small>{venueOf(f).stadium}</small>
              <small>{fmtWeekdayDate(f.kickoff)}</small>
            </button>
          );
        })}
      </div>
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
      {finalThemeFor(g, f) ? <div className="fold-keep"><FinalBanner f={f} prep /></div> : (
        <div className="match fold-keep">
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
      <NextGamesStrip after={f} />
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

/** Escolher quais cartões aparecem no Início e em que ordem (vale só neste aparelho). */
function HomeCustomize({ onClose }: { onClose: () => void }) {
  const home = useMenuPrefs((s) => s.home);
  const setHidden = useMenuPrefs((s) => s.setHidden);
  const move = useMenuPrefs((s) => s.moveCard);
  const reset = useMenuPrefs((s) => s.resetHome);
  const section = (col: 'main' | 'side', title: string) => {
    const ids = home.order.filter((id) => HOME_CARDS.find((c) => c.id === id)?.col === col);
    return (
      <div>
        <div className="upper tiny muted">{title}</div>
        <div className="list mt">
          {ids.map((id, i) => {
            const c = HOME_CARDS.find((x) => x.id === id)!;
            const shown = !home.hidden.includes(id);
            return (
              <div key={id} className="list-item">
                <label className="grow row" style={{ gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={shown} onChange={(e) => setHidden(id, !e.target.checked)} />
                  <span className="small">{c.label}</span>
                </label>
                <button className="btn sm ghost" disabled={i === 0} aria-label={`Subir ${c.label}`} onClick={() => move(id, -1)}>↑</button>
                <button className="btn sm ghost" disabled={i === ids.length - 1} aria-label={`Descer ${c.label}`} onClick={() => move(id, 1)}>↓</button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };
  return (
    <Modal title="⚙️ Personalizar o Início" onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>Marque o que quer ver e mude a ordem. No celular tudo aparece em uma coluna: primeiro o grupo “Principal”, depois o “Lateral”.</p>
      <div className="stack">
        {section('main', 'Principal')}
        {section('side', 'Lateral')}
      </div>
      <div className="row mt" style={{ justifyContent: 'space-between' }}>
        <button className="btn" onClick={reset}>Restaurar padrão</button>
        <button className="btn primary" onClick={onClose}>Pronto</button>
      </div>
    </Modal>
  );
}
