// Mapa do estádio visto de cima (SVG original) e grade de lugares do setor.
import type { SeatSector } from '../../engine/types';
import { VIEW_H, VIEW_W, seatId, seatLabel, type StadiumBlock, type StadiumLayout } from '../../engine/stadium';

export const SECTOR_COLORS: Record<SeatSector, string> = {
  arquibancada: '#e0475b',
  cadeira: '#3f86e8',
  'cadeira-especial': '#9b5de5',
  camarote: '#f0b43c',
  visitante: '#2fb57a',
};

export interface BlockState {
  allowed: boolean;
  soldOut: boolean;
  free: number;
  total: number;
}

export function StadiumMap({ layout, states, selected, onSelect }: {
  layout: StadiumLayout;
  states: Record<string, BlockState>;
  selected: string | null;
  onSelect: (b: StadiumBlock) => void;
}) {
  const { pitch: p } = layout;
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  const box = 32; // grande área
  return (
    <svg className="stadium-map" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" aria-label={`Mapa do estádio ${layout.stadium}`}>
      <text x={VIEW_W / 2} y={14} className="stand-label">NORTE</text>
      <text x={VIEW_W / 2} y={VIEW_H - 4} className="stand-label">SUL</text>
      <text x={10} y={VIEW_H / 2} className="stand-label" transform={`rotate(-90 10 ${VIEW_H / 2})`}>OESTE</text>
      <text x={VIEW_W - 10} y={VIEW_H / 2} className="stand-label" transform={`rotate(90 ${VIEW_W - 10} ${VIEW_H / 2})`}>LESTE</text>

      {/* gramado */}
      <rect x={p.x - 4} y={p.y - 4} width={p.w + 8} height={p.h + 8} rx={4} fill="#1f5e35" />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={p.x} y={p.y + (p.h / 8) * i} width={p.w} height={p.h / 8} fill={i % 2 ? '#257040' : '#21663a'} />
      ))}
      <g fill="none" stroke="rgba(255,255,255,.75)" strokeWidth={1.2}>
        <rect x={p.x} y={p.y} width={p.w} height={p.h} />
        <line x1={p.x} y1={cy} x2={p.x + p.w} y2={cy} />
        <circle cx={cx} cy={cy} r={16} />
        <rect x={cx - box} y={p.y} width={box * 2} height={26} />
        <rect x={cx - 13} y={p.y} width={26} height={9} />
        <rect x={cx - box} y={p.y + p.h - 26} width={box * 2} height={26} />
        <rect x={cx - 13} y={p.y + p.h - 9} width={26} height={9} />
      </g>
      <circle cx={cx} cy={cy} r={1.8} fill="#fff" />
      <text x={cx} y={cy + 36} className="pitch-label" {...(layout.stadium.length > 13 ? { textLength: p.w - 14, lengthAdjust: 'spacingAndGlyphs' } : {})}>{layout.stadium}</text>

      {layout.blocks.map((b) => {
        const st = states[b.id];
        const disabled = !st?.allowed || st.soldOut;
        const sel = selected === b.id;
        const fill = st?.soldOut ? '#3a2a2e' : SECTOR_COLORS[b.type];
        return (
          <g
            key={b.id}
            className={`stadium-block ${disabled ? 'off' : ''} ${sel ? 'sel' : ''}`}
            onClick={() => !disabled && onSelect(b)}
            role="button"
            aria-label={`${b.name}${st?.soldOut ? ' esgotado' : ''}`}
          >
            <polygon points={b.points.map((pt) => pt.join(',')).join(' ')} fill={fill} opacity={!st?.allowed ? 0.22 : st.soldOut ? 0.9 : sel ? 1 : 0.85} />
            <text x={b.label[0]} y={b.label[1] + 3} className="block-label">{st?.soldOut ? '✕' : b.num}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function SeatGrid({ block, taken, selected, max, onToggle }: {
  block: StadiumBlock;
  taken: Set<string>;
  selected: string[];
  max: number;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="seat-wrap">
      <div className="field-bar">⬆ CAMPO</div>
      <div className="stadium-seats" style={{ gridTemplateColumns: `18px repeat(${block.perRow}, 1fr)` }}>
        {Array.from({ length: block.rows }, (_, row) => (
          <SeatRow key={row} block={block} row={row} taken={taken} selected={selected} max={max} onToggle={onToggle} />
        ))}
      </div>
    </div>
  );
}

function SeatRow({ block, row, taken, selected, max, onToggle }: { block: StadiumBlock; row: number; taken: Set<string>; selected: string[]; max: number; onToggle: (id: string) => void }) {
  return (
    <>
      <span className="row-label">{seatLabel(row, 0)[0]}</span>
      {Array.from({ length: block.perRow }, (_, n) => {
        const id = seatId(block.id, row, n);
        const isTaken = taken.has(id);
        const sel = selected.includes(id);
        const full = !sel && selected.length >= max;
        return (
          <button
            key={id}
            className={`sseat ${isTaken ? 'taken' : ''} ${sel ? 'sel' : ''}`}
            disabled={isTaken || full}
            title={`Fila ${seatLabel(row, n)[0]}, lugar ${n + 1}${isTaken ? ' (vendido)' : ''}`}
            onClick={() => onToggle(id)}
          >
            {sel ? n + 1 : ''}
          </button>
        );
      })}
    </>
  );
}
