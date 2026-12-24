import type React from 'react';
import { Tip } from '../tips';
import { useState } from 'react';
import { PartyPopper } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { fmtDate, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { isClassic } from '../../engine/league';
import type { PayMethod } from '../../engine/finance';
import { MAX_MSG, PATTERNS, PHRASES, PREP_MINUTES, PYROS, SIZES, THEMES, adhesion, bigGames, callHelpers, discardFlag, flagCost, helperCandidates, mosaicInfo, mosaicPrice, orderFlag, planMosaic, quality, type FlagPattern, type FlagSize, type MosaicTheme, type PyroId } from '../../engine/festa';
import { torcidaActive } from '../../engine/torcida';
import { Card, Crest, Empty, Notice, PayPicker, SimTag } from '../components/ui';
import '../festa.css';

/** Desenho do bandeirão com as cores do clube. */
export function FlagArt({ pattern, colors, msg, small, w }: { pattern: FlagPattern; colors: [string, string]; msg: string; small?: boolean; w?: number }) {
  const [a, b] = colors;
  const cells: React.ReactElement[] = [];
  if (pattern === 'listras') for (let i = 0; i < 8; i++) cells.push(<rect key={i} x={i * 15} y={0} width={15} height={80} fill={i % 2 ? b : a} />);
  if (pattern === 'xadrez') for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) cells.push(<rect key={`${i}-${j}`} x={i * 15} y={j * 20} width={15} height={20} fill={(i + j) % 2 ? b : a} />);
  if (pattern === 'faixa') cells.push(<rect key="bg" x={0} y={0} width={120} height={80} fill={a} />, <polygon key="f" points="0,60 0,20 120,0 120,40" fill={b} />);
  if (pattern === 'escudo') cells.push(<rect key="bg" x={0} y={0} width={120} height={80} fill={a} />, <circle key="c" cx={60} cy={34} r={24} fill={b} />, <circle key="d" cx={60} cy={34} r={16} fill={a} />);
  return (
    <svg className={`festa-flag${small ? ' sm' : ''}`} style={w ? { width: w, maxWidth: w } : undefined} viewBox="0 0 120 80" role="img" aria-label={`Bandeirão: ${msg}`}>
      <g className="wave">{cells}</g>
      <rect x={0} y={56} width={120} height={24} fill="rgba(0,0,0,.55)" />
      <text x={60} y={72} textAnchor="middle" fontSize={msg.length > 18 ? 7.5 : 9} fill="#fff" fontWeight={800}>{msg || '...'}</text>
    </svg>
  );
}

const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) % 100;

/** Prévia do mosaico no setor; a qualidade define quantas folhas ficam de fora. */
export function MosaicArt({ theme, colors, phrase, miss }: { theme: MosaicTheme; colors: [string, string]; phrase: string; miss: number }) {
  const W = 24, H = 12;
  const [a, b] = colors;
  const cells: React.ReactElement[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - (W - 1) / 2, dy = y - (H - 1) / 2;
    let fill = a;
    if (theme === 'escudo') fill = Math.hypot(dx / 1.6, dy) < 4.4 ? (Math.hypot(dx / 1.6, dy) < 2.6 ? a : b) : a;
    if (theme === 'bandeira') fill = Math.floor((x + y + Math.sin(x / 2) * 2) / 3) % 2 ? b : a;
    if (theme === 'tributo') fill = Math.abs(dx) / 5 + Math.abs(dy) / 3 < 1 ? '#f5c542' : a;
    if (theme === 'frase') fill = a;
    const gone = hash(x, y) < miss;
    cells.push(<rect key={`${x}-${y}`} x={x * 5} y={y * 5} width={4.4} height={4.4} rx={0.8} fill={gone ? '#1d1d22' : fill} />);
  }
  return (
    <svg className="festa-mosaic" viewBox={`0 0 ${W * 5} ${H * 5}`} role="img" aria-label={`Prévia do mosaico ${THEMES[theme].name}`}>
      {cells}
      {theme === 'frase' && <text x={W * 2.5} y={H * 2.5 + 3} textAnchor="middle" fontSize={11} fontWeight={900} fill={b} stroke="#000" strokeWidth={0.6} paintOrder="stroke">{phrase.slice(0, 16).toUpperCase()}</text>}
    </svg>
  );
}

export function FestaCard() {
  return (
    <>
      <FlagMaker />
      <MosaicPlanner />
    </>
  );
}

function FlagMaker() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const club = clubById(g.character.clubId);
  const [pattern, setPattern] = useState<FlagPattern>('listras');
  const [size, setSize] = useState<FlagSize>('m');
  const [msg, setMsg] = useState(PHRASES[0]);
  const [invert, setInvert] = useState(false);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const colors: [string, string] = invert ? [club.colors[1], club.colors[0]] : [club.colors[0], club.colors[1]];
  const cost = flagCost(g, size);
  const mine = g.festa?.flags ?? [];
  return (
    <Card title="Meu bandeirão" icon={<PartyPopper size={20} />} aside={<SimTag>valores simulados</SimTag>}>
      <Tip className="tiny muted" style={{ marginTop: 0 }}>Monte o seu e leve para os jogos (antes do apito, no pré-jogo). Quanto maior, mais clima na arquibancada. Filiado paga menos.</Tip>
      <FlagArt pattern={pattern} colors={colors} msg={msg.trim()} />
      <div className="festa-opts">
        {PATTERNS.map((p) => <button key={p.id} className={`chip${pattern === p.id ? ' on' : ''}`} onClick={() => setPattern(p.id)}>{p.name}</button>)}
        <button className={`chip${invert ? ' on' : ''}`} onClick={() => setInvert(!invert)}>🔄 Cores invertidas</button>
      </div>
      <div className="festa-opts">
        {(Object.keys(SIZES) as FlagSize[]).map((k) => <button key={k} className={`chip${size === k ? ' on' : ''}`} onClick={() => setSize(k)}>{SIZES[k].name} · {SIZES[k].meters}</button>)}
      </div>
      <div className="tiny muted">Clima +{SIZES[size].clima} • pede {SIZES[size].people} pessoa(s) para abrir • {SIZES[size].days} dia(s) para ficar pronto • dura {SIZES[size].uses} jogos</div>
      <input className="festa-input" value={msg} maxLength={MAX_MSG} onChange={(e) => setMsg(e.target.value)} placeholder="Frase do bandeirão" aria-label="Frase do bandeirão" />
      <div className="festa-opts">{PHRASES.map((p) => <button key={p} className="chip" onClick={() => setMsg(p)}>{p}</button>)}</div>
      <PayPicker value={pay} onChange={setPay} amount={cost} />
      <button className="btn primary block mt" disabled={mine.length >= 6 || msg.trim().length < 3} onClick={() => run((s) => orderFlag(s, { pattern, size, msg, invert }, pay))}>🚩 Encomendar por {brl(cost)}</button>
      {mine.length > 0 && <div className="bold small" style={{ marginTop: 12 }}>No depósito ({mine.length}/6)</div>}
      {mine.map((f) => (
        <div key={f.id} className="list-item">
          <FlagArt pattern={f.pattern} colors={f.colors} msg={f.msg} small />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="bold small ellipsis">{f.name}</div>
            <div className="tiny muted">{f.readyAt > g.now ? `Pronto ${fmtDate(f.readyAt)}` : 'Pronto'} • {f.uses} jogo(s) de vida</div>
          </div>
          <button className="btn sm ghost" onClick={() => run((s) => discardFlag(s, f.id))}>Doar</button>
        </div>
      ))}
    </Card>
  );
}

function MosaicPlanner() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const club = clubById(g.character.clubId);
  const games = bigGames(g, 30);
  const [sel, setSel] = useState<string | null>(null);
  const [theme, setTheme] = useState<MosaicTheme>('escudo');
  const [pyro, setPyro] = useState<PyroId>('papel');
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [phrase, setPhrase] = useState('Aqui é nosso lugar');
  const member = torcidaActive(g);
  const f = games.find((x) => x.id === sel) ?? null;
  const info = f ? mosaicInfo(g, f.id) : null;
  const price = mosaicPrice(g, theme, pyro);
  const adh = adhesion(g, info?.plan.helpers ?? 0, member);
  const q = quality(adh);
  const miss = q.id === 'perfeito' ? 0 : q.id === 'bom' ? 12 : 35;
  const open = f ? f.kickoff - g.now <= 14 * 86400000 : false;
  return (
    <Card title="Mosaico nos jogos grandes" icon={<PartyPopper size={20} />}>
      <Tip className="tiny muted" style={{ marginTop: 0 }}>Clássicos, finais, mata-matas e copas em casa. {member ? 'A organizada banca parte do papel e você ganha presença.' : 'Sem organizada a cota avulsa sai mais cara e não rende presença.'} Pirotecnia tem risco de multa.</Tip>
      {games.length === 0 && <Empty>Nenhum jogo grande em casa nos próximos 30 dias.</Empty>}
      {games.map((x) => {
        const planned = !!g.festa?.mosaics[x.id];
        return (
          <button key={x.id} className={`list-item festa-game${sel === x.id ? ' on' : ''}`} onClick={() => setSel(sel === x.id ? null : x.id)}>
            <Crest clubId={x.away} size={28} />
            <div className="grow" style={{ minWidth: 0, textAlign: 'left' }}>
              <div className="bold small ellipsis">{club.short} x {clubById(x.away).short} {isClassic(x) && <span className="chip bad tiny">clássico</span>}</div>
              <div className="tiny muted">{fmtWeekdayDate(x.kickoff)} {fmtTime(x.kickoff)}</div>
            </div>
            {planned ? <span className="chip good tiny">🎨 planejado</span> : <span className="tiny muted">{x.kickoff - g.now <= 14 * 86400000 ? 'abrir' : 'abre 14d antes'}</span>}
          </button>
        );
      })}
      {f && !info && (
        <div className="festa-plan">
          <MosaicArt theme={theme} colors={club.colors} phrase={phrase} miss={miss} />
          <div className="tiny muted">Prévia com adesão {adh}% ({q.label}). Chame amigos depois de planejar para subir a qualidade.</div>
          <div className="festa-opts">
            {(Object.keys(THEMES) as MosaicTheme[]).map((k) => <button key={k} className={`chip${theme === k ? ' on' : ''}`} disabled={!!THEMES[k].big && !isClassic(f) && f.stage !== 'Final'} title={THEMES[k].desc} onClick={() => setTheme(k)}>{THEMES[k].emoji} {THEMES[k].name}</button>)}
          </div>
          <div className="tiny muted">{THEMES[theme].desc} Clima +{THEMES[theme].clima}.</div>
          {theme === 'frase' && <input className="festa-input" value={phrase} maxLength={16} onChange={(e) => setPhrase(e.target.value)} aria-label="Frase do mosaico" />}
          <div className="festa-opts">
            {(Object.keys(PYROS) as PyroId[]).map((k) => <button key={k} className={`chip${pyro === k ? ' on' : ''}`} title={PYROS[k].desc} onClick={() => setPyro(k)}>{PYROS[k].emoji} {PYROS[k].name}{PYROS[k].cost ? ` · ${brl(PYROS[k].cost)}` : ''}</button>)}
          </div>
          <div className="tiny muted">{PYROS[pyro].desc}{PYROS[pyro].risk > 0 && ` Risco de multa ${Math.round(PYROS[pyro].risk * 100)}% (${brl(PYROS[pyro].fine)}).`}</div>
          <PayPicker value={pay} onChange={setPay} amount={price} />
          <button className="btn primary block mt" disabled={!open} onClick={() => run((s) => planMosaic(s, f.id, theme, pyro, pay))}>{open ? `🎨 Planejar por ${brl(price)} (${PREP_MINUTES / 60}h)` : 'Abre 14 dias antes do jogo'}</button>
        </div>
      )}
      {f && info && (
        <div className="festa-plan">
          <MosaicArt theme={info.plan.theme} colors={club.colors} phrase={phrase} miss={info.q.id === 'perfeito' ? 0 : info.q.id === 'bom' ? 12 : 35} />
          <div className="bold small">{THEMES[info.plan.theme].emoji} {THEMES[info.plan.theme].name} • {PYROS[info.plan.pyro].emoji} {PYROS[info.plan.pyro].name}</div>
          <div className="tiny muted">Adesão {info.adh}% ({info.q.label}) • {info.plan.helpers} amigo(s) ajudando • clima de entrada +{info.clima}</div>
          <div className="heat"><i style={{ width: `${info.adh}%` }} /></div>
          <button className="btn sm mt" disabled={info.plan.helpers > 0 || helperCandidates(g).length === 0} onClick={() => run((s) => callHelpers(s, f.id))}>🤝 {info.plan.helpers > 0 ? 'Galera chamada' : `Chamar amigos (${helperCandidates(g).length} torcem pelo clube)`}</button>
          <Notice>Esteja no estádio no dia para o mosaico subir. O placar não muda, só a festa.</Notice>
        </div>
      )}
    </Card>
  );
}
