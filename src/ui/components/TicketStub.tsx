import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { clubById } from '../../data/clubs';
import { titleKeyOf } from '../../data/finalThemes';
import { themeById } from '../../engine/finalDay';
import { MONTHS, WEEKDAYS, dateParts, weekday } from '../../engine/time';
import { serialOf, type TicketStub as Stub } from '../../engine/ticketStub';
import { CompMark, Crest } from './ui';
import { Trophy } from './Trophy';
import { Beams } from './PosterArt';
import { themeStyle } from './FinalBanner';
import '../ticketStub.css';

const RESULT_LABEL = { V: 'VITÓRIA', E: 'EMPATE', D: 'DERROTA' } as const;
const p2 = (n: number) => String(n).padStart(2, '0');
const hourLabel = (t: number) => { const { h, mi } = dateParts(t); return mi ? `${h}H${p2(mi)}` : `${h}H`; };
const longDate = (t: number) => { const { d, m, y } = dateParts(t); return `${WEEKDAYS[weekday(t)]}, ${d} de ${MONTHS[m - 1]} de ${y}`.toUpperCase(); };

/** Código de barras (simulado) a partir do número de série: barras horizontais empilhadas. */
function Barcode({ serial }: { serial: string }) {
  const bars = useMemo(() => {
    let seed = Number(serial) || 1;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const out: { y: number; h: number; w: number }[] = [];
    let y = 2;
    while (y < 96) { const h = 0.8 + Math.floor(rnd() * 3) * 0.9; out.push({ y, h, w: 0.55 + rnd() * 0.45 }); y += h + 0.7 + rnd() * 1.1; }
    return out;
  }, [serial]);
  return (
    <svg className="tk-barcode" viewBox="0 0 30 100" preserveAspectRatio="none" aria-hidden>
      {bars.map((b, i) => <rect key={i} x={0} y={b.y} width={30 * b.w} height={b.h} fill="currentColor" />)}
    </svg>
  );
}

/** Ingresso (de lembrança ou ainda válido) no estilo do campeonato: cores, troféu, escudos, cidade-sede e código de barras. */
export function TicketStub({ stub, className = '', onClick, children, compact = false }: { stub: Stub; className?: string; onClick?: () => void; children?: ReactNode; compact?: boolean }) {
  const theme = themeById(stub.theme);
  const home = clubById(stub.home);
  const away = clubById(stub.away);
  const score = stub.played ? `${stub.hg} x ${stub.ag}` : 'X';
  const long = Math.max(home.name.length, away.name.length) > 12;
  const place = `${stub.stadium}, ${stub.city}`;
  const serial = stub.serial || serialOf(`${stub.home}${stub.away}${stub.kickoff}`);
  return (
    <div className={`tk-wrap ${className}`}>
      <div className={`tk tk-${theme.pattern} ${compact ? 'tk-compact' : ''} ${onClick ? 'clickable' : ''}`} style={themeStyle(theme) as CSSProperties} data-theme={theme.id} onClick={onClick} role={onClick ? 'button' : undefined}>
        <div className="tk-card">
          <div className="tk-bg" aria-hidden />
          <div className="tk-trophy" aria-hidden><Beams /><Trophy kind={titleKeyOf(theme.id)} size={100} detailed /></div>
          <div className="tk-main">
            <div className="tk-comp"><CompMark comp={stub.comp} group={stub.group} name={theme.name} height={22} /><span className="tk-tagline">{stub.final ? theme.tagline : theme.name}</span></div>
            <div className="tk-hero">
              <Crest clubId={stub.home} size={42} />
              <div className="tk-city"><b style={{ fontSize: `${Math.min(7.6, 36 / (Math.max(stub.city.length, 4) * 0.6))}cqw` }}>{stub.city.toUpperCase()}</b><span>{stub.stage} {stub.season}</span></div>
              <Crest clubId={stub.away} size={42} />
            </div>
            <div className={`tk-teams ${long ? 'long' : ''}`}>{home.name.toUpperCase()} <i>{score}</i> {away.name.toUpperCase()}{stub.pens ? <em> (PÊN. {stub.pens[0]}X{stub.pens[1]})</em> : null}</div>
            <div className="tk-holder-row">
              <div className="tk-holder">{stub.holder.toUpperCase()}{stub.qty > 1 ? ` +${stub.qty - 1}` : ''}{stub.gift ? ' • PRESENTE' : ''}</div>
              {stub.played && stub.result && <div className={`tk-stamp ${stub.champion ? 'camp' : stub.result}`}>{stub.champion ? '🏆 CAMPEÃO' : RESULT_LABEL[stub.result]}</div>}
            </div>
            <div className="tk-info">
              <span>{/^est[áa]dio/i.test(stub.stadium) ? '' : 'ESTÁDIO '}{place.toUpperCase()}</span>
              <span>ABERTURA DOS PORTÕES: {hourLabel(stub.gates)}</span>
              <span>{longDate(stub.kickoff)} • {hourLabel(stub.kickoff)}</span>
              {stub.place && <span>SETOR: {stub.place.toUpperCase()}</span>}
            </div>
          </div>
          <div className="tk-code"><Barcode serial={serial} /><span>Nº {serial} • SIMULADO</span></div>
        </div>
      </div>
      {children && <div className="tk-actions">{children}</div>}
    </div>
  );
}
