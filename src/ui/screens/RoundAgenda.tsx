import { useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { CATS, LEADS, bellState, peekAlarms, resetLeads, roundGroups, setAlarmsOn, toggleCat, toggleGameBell, toggleLead, upcomingAlarms } from '../../engine/roundAgenda';
import { clubById } from '../../data/clubs';
import { venueOf } from '../../engine/world';
import { fmtTime, fmtWeekdayDate } from '../../engine/time';
import { Card, Empty } from '../components/ui';

const leadText = (m: number) => LEADS.find((l) => l.min === m)?.label ?? `${m} min`;

/** Agenda de rodada: jogos dos próximos dias com sino, próximos alarmes e ajustes. */
export function RoundAgenda() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const al = peekAlarms(g);
  const [cfg, setCfg] = useState(false);
  const groups = roundGroups(g);
  const next = upcomingAlarms(g, 5);
  const my = g.character.clubId;
  return (
    <div className="stack">
      <div className="row between wrap">
        <label className="row small" style={{ gap: 6 }}>
          <input type="checkbox" checked={al.on} onChange={(e) => run((s) => setAlarmsOn(s, e.target.checked))} /> Alarmes de jogos ligados
        </label>
        <button className="btn sm ghost" onClick={() => setCfg((x) => !x)} aria-expanded={cfg}>{cfg ? 'Fechar ajustes' : '⚙️ Ajustar avisos'}</button>
      </div>

      {cfg && (
        <Card title="Avisos por categoria">
          <div className="stack" style={{ gap: 10 }}>
            {CATS.map((c) => (
              <div key={c.id} className="stack" style={{ gap: 4 }}>
                <label className="row small" style={{ gap: 6 }}>
                  <input type="checkbox" checked={al.cats[c.id]} onChange={() => run((s) => toggleCat(s, c.id))} /> <b>{c.emoji} {c.label}</b>
                </label>
                <div className="tiny muted">{c.desc}</div>
                <div className="row wrap" style={{ gap: 6, opacity: al.cats[c.id] ? 1 : 0.5 }}>
                  {LEADS.map((l) => <button key={l.min} className={`chip ${al.leads[c.id].includes(l.min) ? 'on' : ''}`} onClick={() => run((s) => toggleLead(s, c.id, l.min))}>{l.label} antes</button>)}
                </div>
              </div>
            ))}
            <button className="btn sm ghost" onClick={() => run((s) => resetLeads(s))}>Voltar ao padrão</button>
          </div>
        </Card>
      )}

      <Card title="Próximos alarmes" icon="⏰">
        {!al.on && <Empty>Alarmes desligados.</Empty>}
        {al.on && next.length === 0 && <Empty>Nenhum alarme à vista. Marque o sino em um jogo.</Empty>}
        {al.on && next.map((n) => (
          <div key={n.key} className="list-item small">
            <span className="muted" style={{ width: 92 }}>{fmtWeekdayDate(n.fireAt)} {fmtTime(n.fireAt)}</span>
            <span className="grow ellipsis">{n.target.title}<div className="tiny muted">avisa {leadText(n.lead)} antes</div></span>
          </div>
        ))}
      </Card>

      {groups.length === 0 && <Empty>Sem jogos nos próximos dias.</Empty>}
      {groups.map((gr) => (
        <Card key={gr.label} title={gr.label}>
          {gr.games.map((f) => {
            const mine = f.home === my || f.away === my;
            const on = bellState(g, f) === 'on';
            return (
              <div key={f.id} className="list-item small" style={mine ? { borderLeft: '3px solid var(--accent)', paddingLeft: 8 } : undefined}>
                <span className="muted" style={{ width: 92 }}>{fmtWeekdayDate(f.kickoff)}<div>{fmtTime(f.kickoff)}</div></span>
                <span className="grow">
                  <b>{clubById(f.home).short} x {clubById(f.away).short}</b>{mine ? ' ⭐' : ''}
                  <div className="tiny muted ellipsis">{venueOf(f).stadium}{f.broadcast?.length ? ` • ${f.broadcast.slice(0, 2).join(', ')}` : ''}</div>
                </span>
                <button className={`icon-btn ${on ? 'on' : ''}`} onClick={() => run((s) => toggleGameBell(s, f.id))} aria-label={`${on ? 'Desligar' : 'Ligar'} alarme de ${clubById(f.home).short} x ${clubById(f.away).short}`} aria-pressed={on} title={mine ? 'Alarme do jogo do seu time' : 'Marcar para receber aviso'}>
                  {on ? <Bell size={16} /> : <BellOff size={16} />}
                </button>
              </div>
            );
          })}
        </Card>
      ))}
    </div>
  );
}
