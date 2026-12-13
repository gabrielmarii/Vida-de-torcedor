import { useState } from 'react';
import { useGame } from '../../store/gameStore';
import { inviteTripCrew, tripCandidates, type TripCtx } from '../../engine/tripCrew';
import { PersonAvatar } from './ui';
import { shortName } from '../../engine/people';
import { brl } from '../../engine/util';

const APP = { topa: ['✅', 'topa fácil'], talvez: ['🤔', 'talvez'], dificil: ['😬', 'difícil'] } as const;

/** Quem vai na viagem: confirmados + chamar a galera pelo Resenha (cada um responde pela agenda, grana e amizade). */
export function TripCrewBox({ ctx, value, onChange, max }: { ctx: TripCtx; value: string[]; onChange: (v: string[]) => void; max: number }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const [note, setNote] = useState<string[]>([]);
  const cands = tripCandidates(g, ctx);
  const going = cands.filter((c) => value.includes(c.p.id));
  const ask = cands.filter((c) => !value.includes(c.p.id));
  const room = Math.max(0, max - value.length);
  const toggle = (id: string) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < room ? [...p, id] : p));
  const call = () => {
    let yes: string[] = [];
    let lines: string[] = [];
    const ok = run((s) => {
      const r = inviteTripCrew(s, pick, ctx);
      yes = r.yes; lines = r.lines;
      return { ok: r.yes.length > 0, msg: r.yes.length ? `${r.yes.map((i) => shortName(s.people.find((p) => p.id === i))).join(', ')} topou(aram)! 🧳` : 'Ninguém topou desta vez.' };
    });
    void ok;
    if (yes.length) onChange([...value, ...yes]);
    setNote(lines);
    setPick([]);
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      {going.length > 0 && (
        <div className="row wrap" style={{ gap: 6 }}>
          {going.map((c) => (
            <button key={c.p.id} className="chip on" title="Tirar da viagem" onClick={() => onChange(value.filter((x) => x !== c.p.id))}>{c.p.emoji} {shortName(c.p)} ✕</button>
          ))}
        </div>
      )}
      {value.filter((id) => !going.some((c) => c.p.id === id)).length > 0 && (
        <div className="row wrap" style={{ gap: 6 }}>
          {value.filter((id) => !going.some((c) => c.p.id === id)).map((id) => { const p = g.people.find((x) => x.id === id); return p ? <button key={id} className="chip on" onClick={() => onChange(value.filter((x) => x !== id))}>{p.emoji} {shortName(p)} ✕</button> : null; })}
        </div>
      )}
      <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} disabled={!room} onClick={() => setOpen(!open)}>{open ? 'Fechar' : '📱 Chamar a galera'}{!room ? ' (lotado)' : ''}</button>
      {open && (
        <div className="stack" style={{ gap: 6 }}>
          {ask.length === 0 && <span className="small muted">Ninguém para chamar.</span>}
          {ask.map((c) => {
            const on = pick.includes(c.p.id);
            const [ic, lb] = APP[c.appetite];
            return (
              <button key={c.p.id} className={`row crew-row ${on ? 'on' : ''}`} style={{ gap: 8, textAlign: 'left', padding: 6, borderRadius: 10, border: '1px solid var(--line, #333)', background: on ? 'rgba(255,200,0,.12)' : 'transparent' }} onClick={() => toggle(c.p.id)}>
                <PersonAvatar p={c.p} size="sm" />
                <span style={{ flex: 1 }}><b>{shortName(c.p)}</b>{c.level > 0 ? <span className="tiny muted"> • nível {c.level}</span> : null}<br /><span className="tiny muted">{c.already ? 'já topou o jogo' : c.appetite === 'topa' ? 'Deve topar' : c.reason}</span></span>
                <span className="tiny">{ic} {lb}</span>
              </button>
            );
          })}
          <div className="tiny muted">Custo por pessoa ~{brl(ctx.perHead)} • {ctx.split ? 'a galera racha' : 'você paga'}. Avisar com antecedência ajuda.</div>
          <button className="btn primary sm" disabled={!pick.length} onClick={call}>Chamar {pick.length || ''} pelo Resenha</button>
          {note.map((n) => <div key={n} className="tiny muted">😕 {n}</div>)}
        </div>
      )}
    </div>
  );
}
