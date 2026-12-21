import { useState } from 'react';
import { useGame } from '../../store/gameStore';
import { VENDOR_ITEMS, arenaWeather, filmMoment, guardOf, isInterval, orderVendor, permitOf, requestPermit, talkToGuard, useInterval as chooseInterval, type PermitKind } from '../../engine/arena';
import { brl } from '../../engine/util';
import type { Fixture } from '../../engine/types';
import '../arena.css';

/** Dentro do estádio: câmera, ambulante, intervalo e aviso de atraso. */
export function ArenaLive({ f, elapsed }: { f: Fixture; elapsed: number }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [open, setOpen] = useState(false);
  const a = g.arena;
  const half = a?.half[f.id];
  const late = a?.late[f.id];
  const interval = isInterval(elapsed);
  return (
    <div className="arena-live">
      {late && <div className="small muted">📣 Chegou {late.min} min atrasado{late.heard || late.conceded ? ` e ouviu ${late.heard + late.conceded} gol(s) de fora` : ' e ouviu o hino da porta'}.</div>}
      <div className="row wrap gap">
        <button className="btn sm" onClick={() => run((s) => filmMoment(s, f.id, elapsed))}>📸 Filmar</button>
        <button className="btn sm" onClick={() => setOpen(!open)}>🌭 Ambulante{a?.vend[f.id] ? ` (${a.vend[f.id].n})` : ''}</button>
        {interval && !half && (
          <>
            <button className="btn sm primary" onClick={() => run((s) => chooseInterval(s, f.id, 'banheiro', elapsed))}>🚻 Banheiro</button>
            <button className="btn sm primary" onClick={() => run((s) => chooseInterval(s, f.id, 'chope', elapsed))}>🍺 Fila do chope</button>
            <button className="btn sm" onClick={() => run((s) => chooseInterval(s, f.id, 'ficar', elapsed))}>🪑 Ficar</button>
          </>
        )}
        {half && interval && <span className="tiny muted">Intervalo: {half.choice} ({half.wait} min de fila)</span>}
      </div>
      {open && (
        <div className="row wrap gap arena-vend">
          {VENDOR_ITEMS.map((it) => <button key={it.id} className="btn sm" onClick={() => run((s) => orderVendor(s, f.id, it.id))}>{it.emoji} {it.name} · {brl(it.price)}</button>)}
        </div>
      )}
    </div>
  );
}

const PERMITS: { kind: PermitKind; label: string }[] = [{ kind: 'bandeirao', label: '🚩 Bandeirão gigante' }, { kind: 'papel', label: '🎊 Papel picado' }, { kind: 'custom', label: '🚩 Meu bandeirão (médio/gigante)' }];

/** Antes do jogo: tempo, autorização de bandeira e papo com o segurança. */
export function ArenaPre({ f }: { f: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const w = arenaWeather(g, f);
  const guard = guardOf(g, f.home);
  const hasTicket = g.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
  if (!hasTicket) return null;
  return (
    <div className="arena-pre">
      <div className="small bold">{w.icon} Tempo no estádio: {w.label}</div>
      <div className="small bold" style={{ marginTop: 6 }}>📝 Autorização da organização</div>
      <div className="row wrap gap">
        {PERMITS.map((p) => {
          const st = permitOf(g, f.id, p.kind);
          return <button key={p.kind} className="btn sm" disabled={!!st} onClick={() => run((s) => requestPermit(s, f.id, p.kind))}>{p.label}{st === 'aprovada' ? ' ✅' : st === 'negada' ? ' ⛔' : ''}</button>;
        })}
      </div>
      <div className="small bold" style={{ marginTop: 6 }}>🧑‍✈️ {guard.name} (segurança) · amizade {guard.rapport}/100</div>
      <div className="row wrap gap">
        <button className="btn sm" onClick={() => run((s) => talkToGuard(s, f, 'resenha'))}>💬 Bater papo</button>
        <button className="btn sm" onClick={() => run((s) => talkToGuard(s, f, 'gorjeta'))}>💵 Gorjeta R$ 20</button>
      </div>
    </div>
  );
}
