import { venueOf } from '../../engine/world';
import { Tip } from '../tips';
import { Fragment, useState, type ReactNode } from 'react';
import { HOME_CARDS, useMenuPrefs } from '../menuPrefs';
import { AlertTriangle, CalendarDays, CircleDot, MapPin, Plane, Ticket, Tv, Zap } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { divisionInfo } from '../../engine/brasil';
import { useNav } from '../nav';
import { GoalsHomeCard } from './Goals';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { fanLevel } from '../../data/progression';
import { nextFixtureOf, standings, compLabel, compName } from '../../engine/league';
import { agenda } from '../../engine/calendar';
import { fmtDateTime, fmtTime, fmtWeekdayDate, MIN } from '../../engine/time';
import { brl, brlCompact } from '../../engine/util';
import { eat, sleep } from '../../engine/actions';
import { plannedCityAt } from '../../engine/travel';
import { FinalBanner } from '../components/FinalBanner';
import { finalThemeFor, nextMyFinal } from '../../engine/finalDay';
import { Bar, BrandMark, Empty, Card, CompMark, Crest, Meter, Modal, Notice, hasBrandLogo } from '../components/ui';
import { LineupPreview } from '../components/MatchViews';
import { left } from '../components/TimeControls';
import { DayScene } from '../components/DayScene';
import { MatchDayCard, MatchDayPlanner } from '../components/MatchDay';
import { ClubMoodCard } from '../components/ClubMood';
import { CrisisCards } from './FriendsScreen';
import { isFlex } from '../../engine/work';
import { homeOfficeActive, quotaView, startHomeOffice } from '../../engine/workFlex';
import { buildToday, nextStep } from '../../engine/today';
import { backdropProps } from '../../data/compBackdrop';
import type { Fixture } from '../../engine/types';
import '../nextGames.css';
import { careerView, overallOf, ageOf } from '../../engine/career';

export function HomeScreen() {
  const g = useGame((s) => s.game)!;
  const skipMinutes = useGame((s) => s.skipMinutes);
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const [custom, setCustom] = useState(false);
  const home = useMenuPrefs((st) => st.home);
  const club = clubById(g.character.clubId);
  const next = nextFixtureOf(g.league, club.id, g.now);
  const div = divisionInfo(g.league, club.id);
  const table = standings(g.league, div.comp, div.group);
  const pos = table.findIndex((r) => r.clubId === club.id) + 1;
  const lvl = fanLevel(g.fan.xp);
  const quota = g.job && isFlex(g.job) ? quotaView(g) : null;
  const validTickets = g.tickets.filter((t) => t.status === 'valido').length;
  const unpaid = g.finance.bills.filter((b) => !b.paid && b.overdueDays > 0);

  return (
    <div className="stack">
      <section className="hero">
        <DayScene />
        <div className="row" style={{ gap: 14, alignItems: 'center' }}>
          <Crest clubId={club.id} size={64} />
          <div className="grow" style={{ minWidth: 0 }}>
            <h1 className="ellipsis">{club.name}</h1>
            <div className="sub">{g.character.firstName} • {lvl.name}</div>
          </div>
        </div>
        <div className="hero-stats">
          <HeroStat icon="❤️" label="Paixão" value={g.fan.passion} />
          <HeroStat icon="😊" label="Felicidade" value={g.needs.happiness} />
          <button className="hero-stat" onClick={() => go('financas')} aria-label={`Saldo ${brl(g.finance.balance)}: abrir Finanças`}>
            <span className="hs-top"><i aria-hidden>💰</i><b className="gold money">{brlCompact(g.finance.balance)}</b></span>
          </button>
        </div>
      </section>

      {unpaid.length > 0 && home.hidden.includes('hoje') && (
        <Notice tone="bad" icon={<AlertTriangle size={18} />}>
          Você tem {unpaid.length} conta(s) atrasada(s). <button className="btn sm" onClick={() => go('financas', 'contas')}>Pagar agora</button>
        </Notice>
      )}

      {(() => {
        const cards: Record<string, ReactNode> = {
          hoje: <TodayCard />,
          diadejogo: <MatchDayCard />,
          clima: <ClubMoodCard />,
          crises: <CrisisCards compact />,
          proximo: next ? <NextMatchCard /> : <Card>
            <Empty>Sem jogos marcados.</Empty>
            <div className="row wrap center-row">
              <button className="btn" onClick={() => go('calendario')}><CalendarDays size={16} /> Agenda</button>
              <button className="btn" onClick={() => go('time', 'tabela')}>🏆 Tabela</button>
            </div>
          </Card>,
          atalhos: <div className="grid g3">
            <Card className="center quick" onClick={() => go('time', 'ingressos')}>
              <span className="quick-ico"><Ticket size={26} color="var(--accent)" /></span>
              <div className="muted quick-lbl">Ingressos{validTickets ? ` (${validTickets})` : ''}</div>
            </Card>
            <Card className="center quick" onClick={() => go('viagens')}>
              <span className="quick-ico"><Plane size={26} color="var(--accent)" /></span>
              <div className="muted quick-lbl">Viagens</div>
            </Card>
            <Card className="center quick" onClick={() => go('time', 'tabela')}>
              <span className="quick-ico display" style={{ fontSize: 28, color: 'var(--accent2)' }}>{pos ? `${pos}º` : '–'}</span>
              <div className="muted quick-lbl">Tabela</div>
            </Card>
          </div>,
          rotina: <Card title="Rotina" icon={<Zap size={20} />}>
            <div className="act-grid">
              <Act icon="🍳" label="Cozinhar" onClick={() => run((s) => eat(s, 'casa'))} />
              <Act icon="🍽️" label="Comer fora" onClick={() => go('perfil', 'comida')} />
              <Act icon="🛵" label="Rango" onClick={() => go('telefone', 'rango')} />
              <Act icon="🛏️" label="Dormir" onClick={() => run((s) => sleep(s))} />
              <Act icon="⏩" label="+4 horas" onClick={() => skipMinutes(4 * 60, '+4 horas')} />
              <Act icon="📆" label="+1 dia" onClick={() => skipMinutes(24 * 60, '+1 dia')} />
              {g.job && isFlex(g.job) && <Act icon="💻" label={quota ? `Trabalhar (${Math.round(quota.pct * 100)}%)` : 'Trabalhar 2h'} disabled={homeOfficeActive(g)} onClick={() => run((s) => startHomeOffice(s, 2))} />}
            </div>
            <div className="grid g3 mt">
              <Meter label="Energia" value={g.needs.energy} />
              <Meter label="Sono" value={g.needs.sleep} />
              <Meter label="Fome" value={g.needs.satiety} />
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

      <button className="btn sm ghost home-custom" onClick={() => setCustom(true)}>⚙️ Personalizar</button>
      {custom && <HomeCustomize onClose={() => setCustom(false)} />}
    </div>
  );
}

/** Número do topo: ícone, valor e barrinha. O nome fica para leitor de tela. */
function HeroStat({ icon, label, value }: { icon: string; label: string; value: number }) {
  const v = Math.round(value);
  return (
    <div className="hero-stat" role="img" aria-label={`${label}: ${v}%`} title={label}>
      <span className="hs-top"><i aria-hidden>{icon}</i><b>{v}</b></span>
      <Bar value={value} thin tone="auto" />
    </div>
  );
}

/** Ação em ícone com nome curto. */
function Act({ icon, label, onClick, disabled }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return <button className="act" onClick={onClick} disabled={disabled}><span className="act-ico" aria-hidden>{icon}</span>{label}</button>;
}

/** O que fazer agora: um passo em destaque e, embaixo, só as outras pendências do dia. */
function TodayCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const skipTo = useGame((s) => s.skipTo);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const { go } = useNav();
  const step = nextStep(g);
  const act = () => {
    if (step.to) { go(...step.to); return; }
    if (step.id === 'ao-vivo') setLiveOpen(true);
    else if (step.id === 'sono') run((s) => sleep(s));
    else if (step.id === 'jogo') { const f = nextFixtureOf(g.league, g.character.clubId, g.now); if (f) skipTo(f.kickoff, 'Até o apito inicial'); }
  };
  // o jogo já aparece no cartão Próximo Jogo
  const others = buildToday(g).filter((i) => i.id !== step.id && i.id !== 'jogo');
  return (
    <Card className="step-card">
      <button className="step" onClick={act}>
        <span className="step-ico" aria-hidden>{step.icon}</span>
        <span className="grow step-title">{step.title}</span>
        <span className="btn primary step-cta">{step.cta}</span>
      </button>
      {others.length > 0 && (
        <div className="step-more">
          {others.map((i) => <button key={i.id} className={`chip step-chip ${i.tone}`} onClick={() => go(i.to[0], i.to[1])}>{i.icon} {i.text}</button>)}
        </div>
      )}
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
      <div className="nm-info">
        <span><CalendarDays size={16} /> <b>{fmtWeekdayDate(f.kickoff)}, {fmtTime(f.kickoff)}</b></span>
        <span><MapPin size={16} /> {venueOf(f).stadium}{stadiumCity !== g.character.homeCityId ? ` • ${cityById(stadiumCity).name}` : ''}</span>
        <span className="nm-tv"><Tv size={16} /> {f.broadcast.map((b) => (hasBrandLogo('tv', b) ? <BrandMark key={b} kind="tv" id={b} name={b} height={20} fallback={b} /> : <span key={b}>{b}</span>))}</span>
      </div>
      {conflicts.length > 0 && <Notice tone="warn" icon={<AlertTriangle size={18} />}>Bate com outro compromisso. <button className="btn sm" onClick={() => go('calendario')}>Ver</button></Notice>}
      {ticket && needTravel && <Notice tone="bad" icon={<AlertTriangle size={18} />}>Falta a viagem para {cityById(stadiumCity).name}. <button className="btn sm" onClick={() => go('viagens', 'planejar', { fixture: f.id })}>Planejar</button></Notice>}
      <div className="nm-main mt">
        {f.kickoff > g.now ? (
          <button className="btn primary" onClick={() => skipTo(f.kickoff, 'Até o apito inicial')}>▶ Ir ao jogo <span className="tiny" style={{ opacity: .75 }}>{left(f.kickoff - g.now)}</span></button>
        ) : f.live ? (
          <button className="btn primary" onClick={() => setLiveOpen(true)}><span className="live-dot" /> Assistir</button>
        ) : null}
        {ticket ? <span className="chip good">🎟️ {ticket.sector}</span> : <button className="btn" onClick={() => go('time', 'ingressos', { fixture: f.id })}><Ticket size={16} /> Ingresso</button>}
      </div>
      <div className="act-grid mt">
        {stadiumCity !== g.character.homeCityId && <Act icon="🚌" label="Viagem" onClick={() => go('viagens', 'planejar', { fixture: f.id })} />}
        <Act icon="👕" label="Escalação" onClick={() => setLineup(true)} />
        {!f.played && <Act icon="🗓️" label="Meu plano" onClick={() => setDayPlan(true)} />}
        <Act icon="🍖" label="Pré-jogo" onClick={() => go('perfil', 'antesdepois')} />
        <Act icon="🍻" label="Amigos" onClick={() => go('social', 'pessoas')} />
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
        <p className="small muted" style={{ margin: 0 }}>Treine, passe na peneira e assine contrato.</p>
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
      <Tip className="small muted" style={{ marginTop: 0 }}>Marque o que quer ver e mude a ordem. No celular tudo aparece em uma coluna: primeiro o grupo “Principal”, depois o “Lateral”.</Tip>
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
