// Card "Palpite do jogo": cravar o placar do seu time antes do apito, apostar
// (opcional) e disputar o ranking com a galera do Resenha.
import { useState } from 'react';
import { Target } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { PAY_EXACT, PAY_RESULT, STAKES, ensurePalpites, palpiteFixture, palpiteOf, placePalpite } from '../../engine/palpite';
import { fmtWeekdayDate, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { Card, Crest, Modal } from './ui';

function Stepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="row" style={{ gap: 6, alignItems: 'center' }}>
      <button className="btn sm" onClick={() => onChange(Math.max(0, value - 1))} aria-label={`Menos gols ${label}`}>−</button>
      <b style={{ fontSize: 28, minWidth: 28, textAlign: 'center' }}>{value}</b>
      <button className="btn sm" onClick={() => onChange(Math.min(9, value + 1))} aria-label={`Mais gols ${label}`}>+</button>
    </div>
  );
}

export function PalpiteCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [open, setOpen] = useState(false);
  const f = palpiteFixture(g);
  const st = ensurePalpites(g);
  const last = [...st.list].reverse().find((p) => p.done);
  const mine = f ? palpiteOf(g, f.id) : undefined;
  const [hg, setHg] = useState(mine?.hg ?? 1);
  const [ag, setAg] = useState(mine?.ag ?? 1);
  const [stake, setStake] = useState<number>(mine?.stake ?? 0);
  if (!f && !last) return null;
  const home = f ? clubById(f.home) : undefined;
  const away = f ? clubById(f.away) : undefined;
  return (
    <Card title="Palpite do jogo 🎯" icon={<Target size={20} />} aside={f && <button className="btn sm primary" onClick={() => setOpen(true)}>{mine ? 'Mudar' : 'Palpitar'}</button>}>
      {f && home && away && (
        <div className="row between" style={{ alignItems: 'center' }}>
          <span className="small"><b>{home.short} x {away.short}</b> • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)}</span>
          {mine ? <span className="chip on">{mine.hg} x {mine.ag}{mine.stake ? ` • ${brl(mine.stake)}` : ''}</span> : <span className="chip">sem palpite</span>}
        </div>
      )}
      {last?.done && (
        <div className="tiny muted mt">
          Último: {last.done.kind === 'exato' ? '🎯 cravou' : last.done.kind === 'resultado' ? '✅ acertou o resultado' : '❌ errou'} ({last.done.pts} pt) {last.friends.length ? `• ${last.done.rank}º entre a galera` : ''}{last.done.prize ? ` • +${brl(last.done.prize)}` : ''}
        </div>
      )}
      <div className="tiny muted mt">{st.pts} pts • {st.exact} cravadas • {st.right}/{st.total} resultados • sequência {st.streak} (recorde {st.best}) • lucro {brl(st.profit)}</div>
      {open && f && home && away && (
        <Modal title="Seu palpite" onClose={() => setOpen(false)}>
          <div className="row between" style={{ alignItems: 'center', gap: 8 }}>
            <div className="stack center" style={{ alignItems: 'center', gap: 4 }}><Crest clubId={f.home} size={44} /><span className="tiny">{home.short}</span><Stepper value={hg} onChange={setHg} label={home.short} /></div>
            <b>x</b>
            <div className="stack center" style={{ alignItems: 'center', gap: 4 }}><Crest clubId={f.away} size={44} /><span className="tiny">{away.short}</span><Stepper value={ag} onChange={setAg} label={away.short} /></div>
          </div>
          <div className="tiny muted mt">Aposta (opcional): placar exato paga {PAY_EXACT}x, só o resultado paga {PAY_RESULT}x. Errou, perde.</div>
          <div className="row wrap" style={{ gap: 6 }}>
            {STAKES.map((v) => <button key={v} className={`chip ${stake === v ? 'on' : ''}`} onClick={() => setStake(v)}>{v ? brl(v) : 'Só a glória'}</button>)}
          </div>
          <button className="btn primary block mt" onClick={() => { if (run((s) => placePalpite(s, f.id, hg, ag, stake))) setOpen(false); }}>Confirmar palpite</button>
          <p className="tiny muted">Pontos: 5 placar exato • 3 resultado e saldo certos • 2 só o resultado. A galera do Resenha também palpita.</p>
        </Modal>
      )}
    </Card>
  );
}
