import { venueOf } from '../../engine/world';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { fmtDateTime } from '../../engine/time';
import { derbyLine } from '../../engine/derby';
import { compLabel, isClassic } from '../../engine/league';
import { CompMark, Crest, Modal } from './ui';
import { FinalBanner } from './FinalBanner';
import { finalThemeFor } from '../../engine/finalDay';

const EV_ICON = { gol: '⚽', penalti: '⚽ (pên.)', amarelo: '🟨', vermelho: '🟥' };
const HOW = { estadio: '🏟️ Você estava no estádio', tv: '📺 Você assistiu pela TV', bar: '🍻 Você assistiu no bar', radio: '📻 Você acompanhou pelo rádio/celular', perdeu: '❌ Você não acompanhou' };

import { backdropIdFor } from '../../data/compBackdrop';

export function MatchDetail({ fixtureId, onClose }: { fixtureId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const f = g.league.fixtures.find((x) => x.id === fixtureId);
  if (!f) return null;
  const log = g.matchLog.find((e) => e.fixtureId === f.id);
  return (
    <Modal title={compLabel(f)} onClose={onClose} backdrop={backdropIdFor(f)}>
      {finalThemeFor(g, f) && <div className="ev-poster"><FinalBanner f={f} variant="wide" /></div>}
      <div className="center"><CompMark comp={f.comp} group={f.group} name={compLabel(f).split(' • ')[0]} height={34} /></div>
      <div className="match">
        <div><Crest clubId={f.home} size={60} /><div className="team-name">{clubById(f.home).name}</div></div>
        <div className="score">{f.played ? `${f.hg} x ${f.ag}` : 'x'}{f.pens && <div className="small muted">pên. {f.pens[0]} x {f.pens[1]}</div>}</div>
        <div><Crest clubId={f.away} size={60} /><div className="team-name">{clubById(f.away).name}</div></div>
      </div>
      <p className="center small muted">{fmtDateTime(f.kickoff)} • {venueOf(f).stadium}{f.attendance ? ` • público ${f.attendance.toLocaleString('pt-BR')}` : ''}{isClassic(f) ? ' • CLÁSSICO' : ''}</p>
      {derbyLine(g, f) && <p className="center tiny bold">⚔️ {derbyLine(g, f)}</p>}
      {log && <p className="center small">{HOW[log.how]}{log.late ? ' (chegou atrasado)' : ''}</p>}
      {f.played ? (
        <div className="list">
          {f.events.map((e, i) => (
            <div key={i} className="list-item" style={{ justifyContent: e.side === 'home' ? 'flex-start' : 'flex-end' }}>
              <span className="tiny muted">{e.minute}'</span> {EV_ICON[e.type]} <span className="small">{e.player}</span>
            </div>
          ))}
          {f.events.length === 0 && <span className="muted small">Sem lances registrados.</span>}
        </div>
      ) : (
        <p className="center muted">A partida ainda não terminou.</p>
      )}
      <p className="tiny dim center">Partida simulada pelo jogo.</p>
    </Modal>
  );
}
