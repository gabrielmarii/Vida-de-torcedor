import { clubById } from '../../data/clubs';
import { planById, socioStatus } from '../../engine/socio';
import { fmtDate } from '../../engine/time';
import type { GameState } from '../../engine/types';
import { Crest } from './ui';
import '../socio.css';

const hashStr = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0; return h; };

/** Código de leitura da catraca (padrão fixo gerado a partir do número). */
export function Code({ seed }: { seed: string }) {
  const n = 17;
  let h = hashStr(seed);
  const cells: [number, number][] = [];
  const finder = (x: number, y: number) => (x < 5 && y < 5) || (x >= n - 5 && y < 5) || (x < 5 && y >= n - 5);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (finder(x, y)) continue;
    h = (h * 1103515245 + 12345) >>> 0;
    if (h & 0x10000) cells.push([x, y]);
  }
  const box = (x: number, y: number) => <g key={`f${x}${y}`}><rect x={x} y={y} width={5} height={5} fill="#000" /><rect x={x + 1} y={y + 1} width={3} height={3} fill="#fff" /><rect x={x + 2} y={y + 2} width={1} height={1} fill="#000" /></g>;
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} className="socio-code" aria-label="Código da carteirinha">
      <rect x={-1} y={-1} width={n + 2} height={n + 2} fill="#fff" />
      {box(0, 0)}{box(n - 5, 0)}{box(0, n - 5)}
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#000" />)}
    </svg>
  );
}

/** Carteirinha digital do sócio-torcedor. */
export function SocioCard({ g }: { g: GameState }) {
  const m = g.socio;
  if (!m) return null;
  const club = clubById(m.clubId);
  const plan = planById(m.plan);
  const status = socioStatus(g);
  const c = g.character;
  return (
    <div className="socio-card" style={{ ['--c1' as string]: club.colors[0], ['--c2' as string]: club.colors[1], ['--plan' as string]: plan.color }}>
      <div className="socio-top">
        <Crest clubId={club.id} size={40} />
        <div className="grow">
          <div className="socio-club">{club.name}</div>
          <div className="socio-kind">SÓCIO-TORCEDOR</div>
        </div>
        <span className="socio-plan">{plan.name.toUpperCase()}</span>
      </div>
      <div className="socio-mid">
        <div className="grow">
          <div className="socio-name">{c.firstName} {c.lastName}</div>
          <div className="socio-num">Nº {m.number}</div>
          <div className="socio-meta">Sócio desde {fmtDate(m.since)}</div>
          <div className="socio-meta">{m.points} pontos • {m.checkins} check-in(s)</div>
          <span className={`socio-status ${status === 'ativo' ? 'ok' : 'off'}`}>{status === 'ativo' ? '● ATIVO' : '● SUSPENSO'}</span>
        </div>
        <Code seed={m.number} />
      </div>
    </div>
  );
}
