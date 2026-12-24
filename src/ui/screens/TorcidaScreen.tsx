import { useState } from 'react';
import { Tip } from '../tips';
import { Flag, Megaphone } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { torcidaById, torcidasOf } from '../../data/torcidas';
import { fmtDate, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { bigText, h2hOf, h2hText, streakOf } from '../../engine/derby';
import { isClassic } from '../../engine/league';
import { goMeet } from '../../engine/actions';
import type { PayMethod } from '../../engine/finance';
import type { TorcidaAla } from '../../engine/types';
import { ALAS, EVENTS, MOSAIC_MINUTES, RANKS, doEsquenta, doEvent, esquentaWindow, eventReady, joinTorcida, leaveTorcida, mosaicCost, myHomeFixtures, prepareMosaic, provokeRival, rankIndex, rivalries, seasonUpcomingCaravans, setAla, torcidaCaravanOff, torcidaStatus, torcidaTicketOff, type TorcidaEvent } from '../../engine/torcida';
import { Bar, Card, Crest, Empty, Modal, Notice, PayPicker, SimTag, Stat } from '../components/ui';
import { Code } from '../components/SocioCard';
import { SUSPEND_AFTER } from '../../engine/torcida';
import { FestaCard } from './FestaScreen';
import { CoreoCard } from './CoreoCard';
import { ClassicCard, MarketCard } from './Mercado';
import '../socio.css';

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function TorcidaScreen() {
  const g = useGame((s) => s.game)!;
  const m = g.torcida;
  return (
    <div className="stack">
      {m ? <Member /> : <Join />}
      <FestaCard />
      <CoreoCard />
      <ClassicCard />
      <Rivalry />
      <MarketCard />
    </div>
  );
}

function Join() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const club = clubById(g.character.clubId);
  const orgs = torcidasOf(club.id);
  const [pick, setPick] = useState<string | null>(null);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const org = orgs.find((o) => o.id === pick);
  return (
    <>
      <Card title={`Torcidas organizadas do ${club.name}`} icon={<Megaphone size={20} />} aside={<SimTag>valores simulados</SimTag>}>
        <Tip className="small muted" style={{ marginTop: 0 }}>Escolha uma organizada real do seu clube. Aqui a vida na torcida é festa: bateria, bandeirões, mosaicos, caravanas, ensaios e ação social. Mensalidade, patentes e benefícios são do jogo. Você pode sair quando quiser.</Tip>
        <div className="grid auto-sm">
          {orgs.map((o) => (
            <div key={o.id} className="org-pick">
              <div className="big">{o.emoji}</div>
              <div className="bold">{o.name}</div>
              <div className="tiny muted">{o.real ? `Organizada real${o.founded ? ` • fundada em ${o.founded}` : ''}` : 'Torcida genérica (simulada)'} • {o.style === 'barra' ? 'estilo barra: canto o jogo todo' : 'uniformizada'}</div>
              <div className="small">Adesão {brl(o.adesao)} • {brl(o.monthly)}/mês</div>
              <button className="btn sm primary mt" onClick={() => setPick(o.id)}>Quero entrar</button>
            </div>
          ))}
        </div>
      </Card>
      <Tip as="div"><Card title="O que a torcida oferece">
        <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Desconto na arquibancada (10% e sobe até 26% com a patente)</li>
          <li>Caravanas oficiais com ônibus fretado (-20% e prioridade)</li>
          <li>Ensaios, oficinas de faixas, esquenta e ação social</li>
          <li>Mosaico nos jogos em casa e festa nos clássicos</li>
          <li>Patentes: Calouro, Componente, Veterano, Liderança e Lenda</li>
          <li>Memórias, reputação e conquistas</li>
        </ul>
      </Card></Tip>
      {org && (
        <Modal title={`Entrar na ${org.name}`} onClose={() => setPick(null)}>
          <p className="small muted" style={{ marginTop: 0 }}>Adesão de {brl(org.adesao)} agora e mensalidade de {brl(org.monthly)} na conta do dia 10. Em atraso há {SUSPEND_AFTER}+ dias os benefícios são suspensos.</p>
          <PayPicker value={pay} onChange={setPay} amount={org.adesao} />
          <button className="btn primary block mt" onClick={() => { if (run((s) => joinTorcida(s, org.id, pay))) setPick(null); }}>Pagar adesão e entrar</button>
        </Modal>
      )}
    </>
  );
}

function Member() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const m = g.torcida!;
  const org = torcidaById(m.orgId)!;
  const club = clubById(m.clubId);
  const status = torcidaStatus(g);
  const idx = rankIndex(m.presence);
  const rank = RANKS[idx];
  const next = RANKS[idx + 1];
  const inCity = !g.location.transit && g.location.cityId === club.cityId;
  const lateBill = g.finance.bills.find((b) => b.kind === 'torcida' && !b.paid && b.overdueDays > 0);
  const home = myHomeFixtures(g, 21).slice(0, 4);
  const away = seasonUpcomingCaravans(g).slice(0, 3);
  const [confirm, setConfirm] = useState(false);
  const c = g.character;
  return (
    <>
      <div className="row wrap" style={{ gap: 16, alignItems: 'flex-start' }}>
        <div className="org-card" data-emoji={org.emoji} style={{ ['--c1' as string]: club.colors[0], ['--c2' as string]: club.colors[1] === '#ffffff' ? '#e8e8e8' : club.colors[1] }}>
          <div className="socio-top">
            <Crest clubId={club.id} size={40} />
            <div className="grow"><div className="socio-club">{org.name}</div><div className="socio-kind">TORCIDA ORGANIZADA • {club.short}</div></div>
            <span className="socio-plan" style={{ ['--plan' as string]: '#fff' }}>{rank.emoji} {rank.name.toUpperCase()}</span>
          </div>
          <div className="socio-mid">
            <div className="grow">
              <div className="socio-name">{c.firstName} {c.lastName}</div>
              <div className="socio-num">Nº {m.number}</div>
              <div className="socio-meta">Filiado desde {fmtDate(m.since)} • ala {ALAS.find((a) => a.id === m.ala)!.name}</div>
              <div className="socio-meta">{m.presence} de presença • {m.games} jogos • {m.caravans} caravanas</div>
              <span className={`socio-status ${status === 'ativo' ? 'ok' : 'off'}`}>{status === 'ativo' ? '● EM DIA' : '● SUSPENSO'}</span>
            </div>
            <Code seed={m.number} />
          </div>
        </div>
        <div className="grid g2 grow" style={{ minWidth: 220 }}>
          <Stat label="Patente" value={`${rank.emoji} ${rank.name}`} tone="gold" />
          <Stat label="Mensalidade" value={brl(org.monthly)} sub="conta todo dia 10" />
          <Stat label="Arquibancada" value={`-${pct(torcidaTicketOff(g))}`} sub="desconto no ingresso" />
          <Stat label="Caravana oficial" value={`-${pct(torcidaCaravanOff(g))}`} sub="ônibus fretado" />
        </div>
      </div>
      {next && <Card title={`Próxima patente: ${next.emoji} ${next.name}`} aside={`${m.presence}/${next.min}`}><Bar value={m.presence - rank.min} max={next.min - rank.min} tone="gold" /></Card>}
      {status === 'suspenso' && <Notice tone="bad">Benefícios suspensos: mensalidade atrasada há {SUSPEND_AFTER}+ dias. Pague em Finanças › Contas.</Notice>}
      {status === 'ativo' && lateBill && <Notice tone="warn">Mensalidade atrasada. Com {SUSPEND_AFTER} dias de atraso os benefícios são suspensos.</Notice>}

      <Card title="Ala" icon={<Flag size={20} />}>
        <div className="grid auto-sm">
          {ALAS.map((a) => (
            <button key={a.id} className={`org-pick ${m.ala === a.id ? 'on' : ''}`} style={{ textAlign: 'left', color: 'inherit', cursor: 'pointer', borderColor: m.ala === a.id ? 'var(--accent)' : undefined }} onClick={() => run((s) => setAla(s, a.id as TorcidaAla))}>
              <div className="big">{a.emoji}</div><div className="bold small">{a.name}</div><div className="tiny muted">{a.desc}</div>
            </button>
          ))}
        </div>
      </Card>

      <Card title="Agenda da torcida" aside={`na sede em ${cityById(club.cityId).name}`}>
        {!inCity && <Tip className="tiny muted">Os eventos acontecem em {cityById(club.cityId).name}. Viaje até lá para participar.</Tip>}
        <div className="grid auto-sm">
          {(Object.keys(EVENTS) as TorcidaEvent[]).map((k) => {
            const e = EVENTS[k];
            const ready = eventReady(g, k);
            const wait = g.now < ready;
            return (
              <div key={k} className="tile">
                <div style={{ fontSize: 28 }}>{e.emoji}</div>
                <div className="bold small">{e.name}</div>
                <div className="tiny muted">{e.desc} • {e.minutes / 60}h • {e.cost ? brl(e.cost) : 'grátis'} • +{e.presence} presença</div>
                <button className="btn sm primary mt" disabled={!inCity || status !== 'ativo' || wait} onClick={() => run((s) => doEvent(s, k))}>{wait ? `volta ${fmtDate(ready)}` : 'Participar'}</button>
              </div>
            );
          })}
          <div className="tile">
            <div style={{ fontSize: 28 }}>📣</div>
            <div className="bold small">Encontro de torcedores</div>
            <div className="tiny muted">Conheça gente nova que torce pelo seu clube • 3h • R$ 20</div>
            <button className="btn sm mt" onClick={() => run((s) => goMeet(s, 'torcida'))}>Ir ao encontro</button>
          </div>
        </div>
      </Card>

      <Card title="Jogos em casa: mosaico e esquenta" icon={<Megaphone size={20} />}>
        {home.length === 0 && <Empty>Nenhum jogo em casa nas próximas 3 semanas.</Empty>}
        {home.map((f) => {
          const done = m.mosaics.includes(f.id);
          const open = f.kickoff - g.now <= 14 * 86400000;
          const esq = esquentaWindow(g, f) && !g.counters[`torcida:esquenta:${f.id}`];
          return (
            <div key={f.id} className="list-item">
              <Crest clubId={f.away} size={28} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold small ellipsis">vs {clubById(f.away).name} {isClassic(f) && <span className="chip bad tiny">clássico</span>}</div>
                <div className="tiny muted">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • mosaico {brl(mosaicCost(g, f))} ({MOSAIC_MINUTES} min)</div>
              </div>
              <div className="right">
                {done ? <span className="chip good tiny">🎨 mosaico pronto</span> : <button className="btn sm" disabled={!inCity || status !== 'ativo' || !open} onClick={() => run((s) => prepareMosaic(s, f.id))}>{open ? 'Preparar mosaico' : 'abre 14d antes'}</button>}
                {esq && <button className="btn sm primary mt" disabled={!inCity || status !== 'ativo'} onClick={() => run((s) => doEsquenta(s, f.id))}>🍢 Esquenta (R$ 30)</button>}
              </div>
            </div>
          );
        })}
        <Tip className="tiny dim">Para o mosaico contar, esteja no estádio no dia. A ala Mosaico paga menos e rende mais.</Tip>
      </Card>

      <Card title="Caravanas oficiais" icon={<Megaphone size={20} />}>
        <Tip className="tiny muted" style={{ marginTop: 0 }}>Jogos fora de casa nos próximos 30 dias. A caravana oficial ({org.name}) é exclusiva de filiados e rende presença e uma memória.</Tip>
        {away.length === 0 && <Empty>Sem jogos fora da sua cidade no próximo mês.</Empty>}
        {away.map((f) => (
          <div key={f.id} className="list-item">
            <Crest clubId={f.home === m.clubId ? f.away : f.home} size={28} />
            <div className="grow"><div className="bold small">{clubById(f.home).short} x {clubById(f.away).short}</div><div className="tiny muted">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {cityById(clubById(f.home).cityId).name}</div></div>
            <button className="btn sm primary" onClick={() => nav.go('viagens', 'planejar', { fixture: f.id })}>Ver caravana</button>
          </div>
        ))}
      </Card>

      <div className="row wrap">
        {confirm ? <><button className="btn danger" onClick={() => { run((s) => leaveTorcida(s)); setConfirm(false); }}>Confirmar: sair da {org.short}</button><button className="btn" onClick={() => setConfirm(false)}>Voltar</button></> : <button className="btn" onClick={() => setConfirm(true)}>Sair da torcida</button>}
      </div>
    </>
  );
}

function DerbyHistory({ clubId }: { clubId: string }) {
  const g = useGame((s) => s.game)!;
  const h = h2hOf(g, clubId);
  const st = streakOf(h);
  if (h.v + h.e + h.d === 0) return <div className="tiny muted">Nenhum clássico no seu histórico ainda</div>;
  return (
    <>
      <div className="tiny muted">Retrospecto: {h2hText(h)}{st ? ` • ${st.n} ${st.kind === 'vitorias' ? 'vitórias seguidas' : 'derrotas seguidas'}` : ''}</div>
      <div className="row" style={{ gap: 4, margin: '3px 0' }}>
        {h.last.map((x, i) => <span key={i} className={`chip tiny ${x === 'V' ? 'good' : x === 'D' ? 'bad' : ''}`}>{x}</span>)}
      </div>
      {h.bigWin && <div className="tiny muted">Maior alegria: {bigText(h.bigWin)}</div>}
      {h.bigLoss && <div className="tiny muted">Maior dor: {bigText(h.bigLoss)}</div>}
      {h.atStadium > 0 && <div className="tiny muted">No estádio: {h.atStadium} {h.atStadium === 1 ? 'clássico' : 'clássicos'}</div>}
    </>
  );
}

function Rivalry() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const club = clubById(g.character.clubId);
  const rows = rivalries(g);
  return (
    <Card title="Rivalidade e clássicos" icon={<Flag size={20} />} aside={<SimTag>zoeira saudável</SimTag>}>
      {rows.length === 0 && <Empty>{club.name} não tem rival cadastrado.</Empty>}
      {rows.map((r) => (
        <div key={r.clubId} className="list-item" style={{ alignItems: 'flex-start' }}>
          <Crest clubId={r.clubId} size={34} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="bold small">{clubById(r.clubId).name}</div>
            <DerbyHistory clubId={r.clubId} />
            <div className="heat mt" title={`Temperatura da rivalidade: ${r.heat}`}><i style={{ width: `${r.heat}%` }} /></div>
            <div className="tiny muted">{r.next ? `Próximo: ${fmtWeekdayDate(r.next.kickoff)} ${fmtTime(r.next.kickoff)} (${r.next.home === club.id ? 'em casa' : 'fora'})` : 'Sem clássico marcado'}</div>
          </div>
          <button className="btn sm" onClick={() => run((s) => provokeRival(s, r.clubId))}>😜 Resenha</button>
        </div>
      ))}
      <Tip className="tiny dim">Na semana do clássico o rival provoca no Resenha: rebater rende fama se você ganhar, e cobra caro se perder. Cada clássico vira uma Memória. Briga e violência não fazem parte da torcida deste jogo.</Tip>
    </Card>
  );
}
