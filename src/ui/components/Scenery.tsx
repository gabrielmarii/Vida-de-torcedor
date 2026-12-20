import { useState, useSyncExternalStore, type ReactElement } from 'react';
import type { TabId } from '../nav';
import { applyScenery, getScenery, sceneFor, setScenery, type SceneId } from '../scenery';

/** Fundo ilustrado da tela atual: SVG leve atrás dos cards. Cores vêm do tema (clube e campeonato) via CSS. */
export function Scenery({ tab }: { tab: TabId }) {
  const on = useScenery();
  if (!on) return null;
  const id = sceneFor(tab);
  return (
    <>
    <div className="stadium-bg" aria-hidden />
    <div className="scenery" aria-hidden data-scene={id}>
      <svg key={id} className="sc-svg" viewBox="0 0 800 400" preserveAspectRatio="xMidYMin slice" focusable="false">
        {ART[id]()}
      </svg>
    </div>
    </>
  );
}

const listeners = new Set<() => void>();
function subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
/** Liga/desliga os fundos (Perfil › Jogo e menu Mais). */
export function toggleScenery(on: boolean) { setScenery(on); listeners.forEach((f) => f()); }
function useScenery() { return useSyncExternalStore(subscribe, getScenery, () => true); }

/** Botão de ligar/desligar fundos. */
export function SceneryToggle() {
  const on = useScenery();
  const [, force] = useState(0);
  return (
    <button className="btn eco-btn" aria-pressed={on} onClick={() => { toggleScenery(!on); force((n) => n + 1); }}>
      🖼️ Fundos ilustrados: {on ? 'Ligados' : 'Desligados'}
      <small style={{ display: 'block', opacity: 0.7 }}>Estádio, gramado, cidade e mais atrás das telas. Toque para alternar.</small>
    </button>
  );
}

export function initScenery() { applyScenery(); }

/* ---------- desenhos (viewBox 800x400) ---------- */

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--sc-sky1)' }} /><stop offset="1" style={{ stopColor: 'var(--sc-sky2)' }} /></linearGradient>
      <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--sc-beam)', stopOpacity: 0.55 }} /><stop offset="1" style={{ stopColor: 'var(--sc-beam)', stopOpacity: 0 }} /></linearGradient>
      <pattern id={`${id}-crowd`} width="14" height="12" patternUnits="userSpaceOnUse"><circle cx="7" cy="3.4" r="2.6" /><path d="M1 12a6 6 0 0 1 12 0z" /></pattern>
      <pattern id={`${id}-stripe`} width="60" height="40" patternUnits="userSpaceOnUse"><rect width="30" height="40" className="sc-grass2" /></pattern>
    </defs>
  );
}

const STARS = [[40, 30], [120, 70], [210, 22], [330, 55], [450, 18], [560, 62], [640, 28], [730, 74], [770, 20], [90, 120], [690, 130]];

function Stars() {
  return <g className="sc-star">{STARS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.2} />)}</g>;
}

function Tower({ x, h = 150 }: { x: number; h?: number }) {
  const top = 230 - h;
  return (
    <g>
      <polygon className="sc-beam" points={`${x - 26},${top + 6} ${x + 26},${top + 6} ${x + 150},330 ${x - 150},330`} style={{ fill: 'url(#e-beam)' }} />
      <rect className="sc-ink" x={x - 2.5} y={top + 14} width="5" height={h} />
      <rect className="sc-ink" x={x - 26} y={top} width="52" height="16" rx="3" />
      <g className="sc-lamp">{[-20, -10, 0, 10, 20].map((d) => <circle key={d} cx={x + d} cy={top + 8} r="2.6" />)}</g>
    </g>
  );
}

function Stadium() {
  return (
    <>
      <Defs id="e" />
      <rect width="800" height="400" style={{ fill: 'url(#e-sky)' }} />
      <Stars />
      <g className="sc-flicker"><Tower x={110} h={170} /><Tower x={690} h={170} /></g>
      <g className="sc-flicker2"><Tower x={270} h={130} /><Tower x={530} h={130} /></g>
      <path className="sc-ink2" d="M0 400V225Q400 165 800 225V400z" />
      <path className="sc-crowd" style={{ fill: 'url(#e-crowd)' }} d="M0 300V238Q400 180 800 238V300z" />
      <path className="sc-ink" d="M0 304V296Q400 238 800 296V304z" />
      <path className="sc-crowd" style={{ fill: 'url(#e-crowd)' }} d="M0 372V310Q400 252 800 310V372z" />
      <g className="sc-banner">
        {[80, 220, 360, 500, 640].map((x, i) => <path key={x} className={i % 2 ? 'sc-b2' : 'sc-b1'} d={`M${x} ${284 - Math.abs(x - 400) * 0.12}h110v22h-110z`} />)}
      </g>
      <rect className="sc-pitch" y="368" width="800" height="32" />
      <path className="sc-line" d="M0 376H800M400 368V400" />
    </>
  );
}

function Pitch() {
  return (
    <>
      <Defs id="p" />
      <rect width="800" height="400" style={{ fill: 'url(#p-sky)' }} />
      <g className="sc-star"><circle cx="150" cy="60" r="1.6" /><circle cx="420" cy="38" r="1.3" /><circle cx="680" cy="70" r="1.6" /></g>
      <polygon className="sc-pitch" points="60,150 740,150 900,400 -100,400" />
      <g className="sc-grass2">
        <polygon points="190,150 330,150 280,400 40,400" /><polygon points="470,150 610,150 760,400 520,400" />
      </g>
      <g className="sc-line" fill="none">
        <polygon points="60,150 740,150 900,400 -100,400" /><path d="M400 150V400" /><ellipse cx="400" cy="272" rx="105" ry="38" />
        <path d="M290 150L250 200H550L510 150" /><path d="M350 150L338 172H462L450 150" />
      </g>
      <g className="sc-ball"><circle cx="400" cy="272" r="9" /><path className="sc-ink" d="M400 266l5 4-2 6h-6l-2-6z" /></g>
      <g className="sc-goal" fill="none"><path d="M335 150v-34h130v34" /><path d="M335 124h130M350 116v34M380 116v34M410 116v34M440 116v34" /></g>
    </>
  );
}

function Office() {
  const bl = [[20, 150, 70], [100, 90, 64], [175, 130, 56], [240, 60, 80], [330, 110, 60], [400, 40, 90], [500, 100, 66], [575, 70, 74], [660, 125, 60], [730, 85, 70]];
  return (
    <>
      <Defs id="o" />
      <rect width="800" height="400" style={{ fill: 'url(#o-sky)' }} />
      <circle className="sc-moon" cx="690" cy="60" r="24" />
      {bl.map(([x, y, w], i) => (
        <g key={i}>
          <rect className={i % 2 ? 'sc-ink' : 'sc-ink2'} x={x} y={y + 30} width={w} height={400 - y - 30} />
          <g className="sc-win">
            {Array.from({ length: 8 }, (_, r) => Array.from({ length: Math.floor(w / 16) }, (_, c) => ((r * 7 + c * 3 + i) % 4 === 0 ? <rect key={`${r}-${c}`} x={x + 6 + c * 16} y={y + 42 + r * 22} width="8" height="10" /> : null)))}
          </g>
        </g>
      ))}
      <g className="sc-line" fill="none"><path d="M120 330h560M120 346h420" /></g>
      <g className="sc-gear" fill="none"><circle cx="90" cy="70" r="22" /><circle cx="90" cy="70" r="9" /><path d="M90 40v8M90 92v8M60 70h8M112 70h8M69 49l6 6M105 85l6 6M111 49l-6 6M75 85l-6 6" /></g>
    </>
  );
}

function City() {
  return (
    <>
      <Defs id="c" />
      <rect width="800" height="400" style={{ fill: 'url(#c-sky)' }} />
      <Stars />
      <path className="sc-ink2" d="M0 400V250h50v-40h60v60h40v-90h70v70h50v-30h60v100h50V200h70v60h60v-40h60v80h60v-70h70v140z" />
      <path className="sc-ink" d="M0 400V310h90v-30h70v40h80v-60h60v70h90v-40h70v50h80v-70h80v140z" />
      <g className="sc-win">{[[70, 230], [190, 190], [330, 250], [470, 200], [560, 240], [700, 230], [130, 330], [380, 320], [610, 320]].map(([x, y]) => <rect key={x} x={x} y={y} width="9" height="12" />)}</g>
      <g className="sc-float">
        <rect className="sc-b1" x="100" y="60" width="130" height="40" rx="14" /><path className="sc-b1" d="M120 100l-6 14 18-14z" />
        <rect className="sc-b2" x="560" y="90" width="150" height="40" rx="14" /><path className="sc-b2" d="M690 130l8 14-20-14z" />
        <rect className="sc-b1" x="330" y="40" width="100" height="32" rx="12" />
      </g>
    </>
  );
}

function Travel() {
  return (
    <>
      <Defs id="v" />
      <rect width="800" height="400" style={{ fill: 'url(#v-sky)' }} />
      <circle className="sc-moon" cx="130" cy="80" r="26" />
      <g className="sc-cloud"><g className="sc-drift"><path d="M520 90a22 22 0 0 1 40-8 26 26 0 0 1 48 8 18 18 0 0 1 0 36H540a18 18 0 0 1-20-36z" /><path d="M200 150a16 16 0 0 1 30-6 20 20 0 0 1 36 6 14 14 0 0 1 0 28h-56a14 14 0 0 1-10-28z" /></g></g>
      <path className="sc-trail" d="M80 190Q300 120 560 70" />
      <g className="sc-plane"><path d="M560 70l36 -6 14 -12 6 4 -6 12 22 -2 4 4 -22 8 -8 14 -6 -2 2 -14 -22 4 -3 -4z" /></g>
      <path className="sc-ink2" d="M0 300l90-70 70 40 80-90 90 100 80-60 90 70 100-90 70 60 130-50v190H0z" />
      <path className="sc-ink" d="M0 400V330Q400 290 800 330V400z" />
      <path className="sc-road" d="M330 400L390 318H410L470 400z" />
      <path className="sc-line" d="M400 396v-14M400 366v-10M400 342v-6M400 326v-3" strokeWidth="3" />
    </>
  );
}

function Finance() {
  return (
    <>
      <Defs id="f" />
      <rect width="800" height="400" style={{ fill: 'url(#f-sky)' }} />
      <g className="sc-grid" fill="none">{[80, 140, 200, 260, 320].map((y) => <path key={y} d={`M0 ${y}H800`} />)}{[100, 220, 340, 460, 580, 700].map((x) => <path key={x} d={`M${x} 40V360`} />)}</g>
      <g className="sc-bar2">{[[60, 250], [140, 220], [220, 235], [300, 190], [380, 200], [460, 150], [540, 160], [620, 110], [700, 90]].map(([x, y]) => <rect key={x} x={x} y={y + 60} width="34" height={360 - y - 60} />)}</g>
      <path className="sc-chart" fill="none" d="M20 300L100 270 180 285 260 235 340 245 420 195 500 205 580 150 660 160 760 100" />
      <g className="sc-coin"><circle cx="680" cy="300" r="34" /><circle cx="680" cy="300" r="24" className="sc-coin-in" /><text x="680" y="310" textAnchor="middle">R$</text><circle cx="120" cy="90" r="22" /><circle cx="120" cy="90" r="15" className="sc-coin-in" /></g>
    </>
  );
}

function Shop() {
  return (
    <>
      <Defs id="s" />
      <rect width="800" height="400" style={{ fill: 'url(#s-sky)' }} />
      <g className="sc-scarf">{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => <polygon key={i} className={i % 2 ? 'sc-b2' : 'sc-b1'} points={`${i * 90 - 80},0 ${i * 90 - 40},0 ${i * 90 + 120},400 ${i * 90 + 80},400`} />)}</g>
      <g className="sc-shirt"><path d="M140 120l50-24c8 12 52 12 60 0l50 24 30 50-34 14-12-18v160H156V166l-12 18-34-14z" /><path className="sc-collar" d="M190 96c8 12 52 12 60 0" /></g>
      <g className="sc-shirt2"><path d="M520 150l44-20c8 10 44 10 52 0l44 20 26 44-30 12-10-16v130H534V190l-10 16-30-12z" /></g>
    </>
  );
}

function Profile() {
  return (
    <>
      <Defs id="u" />
      <rect width="800" height="400" style={{ fill: 'url(#u-sky)' }} />
      <Stars />
      <g className="sc-scarf">{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <polygon key={i} className={i % 2 ? 'sc-b2' : 'sc-b1'} points={`${i * 70 - 100},400 ${i * 70 - 60},400 ${i * 70 + 140},0 ${i * 70 + 100},0`} />)}</g>
      <g className="sc-cup"><path d="M350 90h100c0 70-18 98-50 108-32-10-50-38-50-108z" /><path d="M350 110h-34c0 40 20 54 40 58M450 110h34c0 40-20 54-40 58" fill="none" strokeWidth="9" /><rect x="388" y="198" width="24" height="46" /><rect x="360" y="244" width="80" height="22" rx="4" /></g>
    </>
  );
}

const ART: Record<SceneId, () => ReactElement> = {
  estadio: Stadium, gramado: Pitch, escritorio: Office, cidade: City, viagem: Travel, financas: Finance, loja: Shop, perfil: Profile,
};
