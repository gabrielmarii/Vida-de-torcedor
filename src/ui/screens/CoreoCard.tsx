import { useState } from 'react';
import { Tip } from '../tips';
import { Music } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { fmtTime, fmtWeekdayDate } from '../../engine/time';
import { brl } from '../../engine/util';
import type { PayMethod } from '../../engine/finance';
import { isBigGame } from '../../engine/festa';
import { COREOS, GRID_H, GRID_W, MAX_REHEARSALS, MIN_FILL, PRESETS, callCoreoHelpers, coreoCost, coreoInfo, ensureCoreo, fillOf, helperPool, homeGames, planCoreo, rehearse, saveDesign, symmetric, type CoreoId } from '../../engine/coreo';
import { Card, Crest, Empty, Notice, PayPicker } from '../components/ui';
import './coreo.css';

function DesignGrid({ design, onToggle, small }: { design: string; onToggle?: (i: number) => void; small?: boolean }) {
  return (
    <div className={`coreo-grid${small ? ' coreo-sm' : ''}`} style={small ? { maxWidth: 180 } : undefined} role="img" aria-label="Desenho das placas">
      {Array.from({ length: GRID_W * GRID_H }, (_, i) => (
        <button key={i} className={`coreo-cell${design[i] === '1' ? ' on' : ''}`} onClick={() => onToggle?.(i)} tabIndex={small ? -1 : 0} aria-label={`Placa ${i + 1}`} aria-pressed={design[i] === '1'} />
      ))}
    </div>
  );
}

export function CoreoCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const club = clubById(g.character.clubId);
  const games = homeGames(g, 14);
  const co = ensureCoreo(g);
  const [sel, setSel] = useState<string | null>(null);
  const [id, setId] = useState<CoreoId>('ola');
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const f = games.find((x) => x.id === sel) ?? null;
  const info = f ? coreoInfo(g, f.id) : null;
  const big = f ? isBigGame(g, f) : false;
  const design = co.design;
  const toggle = (i: number) => run((s) => saveDesign(s, design.slice(0, i) + (design[i] === '1' ? '0' : '1') + design.slice(i + 1)));
  return (
    <Card title="Coreografias da torcida" icon={<Music size={20} />}>
      <Tip className="tiny muted" style={{ marginTop: 0 }}>Monte, ensaie com a galera e comande no estádio (nos primeiros minutos de jogo). Quanto melhor o preparo e o ritmo, mais clima na arquibancada. O placar não muda.</Tip>
      {games.length === 0 && <Empty>Nenhum jogo em casa nos próximos 14 dias.</Empty>}
      {games.map((x) => {
        const p = g.coreo?.plans[x.id];
        return (
          <button key={x.id} className={`list-item festa-game${sel === x.id ? ' on' : ''}`} onClick={() => setSel(sel === x.id ? null : x.id)}>
            <Crest clubId={x.away} size={28} />
            <div className="grow" style={{ minWidth: 0, textAlign: 'left' }}>
              <div className="bold small ellipsis">{club.short} x {clubById(x.away).short} {isBigGame(g, x) && <span className="chip bad tiny">jogo grande</span>}</div>
              <div className="tiny muted">{fmtWeekdayDate(x.kickoff)} {fmtTime(x.kickoff)}</div>
            </div>
            {p ? <span className={`chip tiny ${p.result ? 'good' : ''}`}>{COREOS.find((c) => c.id === p.id)!.emoji} {p.result ? `nota ${p.result.score}` : 'planejada'}</span> : <span className="tiny muted">planejar</span>}
          </button>
        );
      })}
      {f && !info && (
        <div className="festa-plan">
          <div className="festa-opts">
            {COREOS.map((c) => <button key={c.id} className={`chip${id === c.id ? ' on' : ''}`} disabled={!!c.big && !big} onClick={() => setId(c.id)}>{c.emoji} {c.name}</button>)}
          </div>
          <div className="tiny muted">{COREOS.find((c) => c.id === id)!.desc} Clima até +{COREOS.find((c) => c.id === id)!.clima}.</div>
          {id === 'placas' && (
            <>
              <div className="festa-opts">{PRESETS.map((p) => <button key={p.id} className="chip" onClick={() => run((s) => saveDesign(s, p.make()))}>{p.name}</button>)}<button className="chip" onClick={() => run((s) => saveDesign(s, '0'.repeat(GRID_W * GRID_H)))}>🧹 Limpar</button></div>
              <DesignGrid design={design} onToggle={toggle} />
              <div className="tiny muted">{fillOf(design)} placas acesas (mínimo {MIN_FILL}). {symmetric(design) ? '✅ Simétrico: +8 de preparo.' : 'Desenho simétrico rende +8 de preparo.'}</div>
            </>
          )}
          {coreoCost(g, id) > 0 && <PayPicker value={pay} onChange={setPay} amount={coreoCost(g, id)} />}
          <button className="btn primary block mt" onClick={() => run((s) => planCoreo(s, f.id, id, pay))}>{COREOS.find((c) => c.id === id)!.emoji} Planejar{coreoCost(g, id) ? ` por ${brl(coreoCost(g, id))}` : ' (grátis)'}</button>
        </div>
      )}
      {f && info && (
        <div className="festa-plan">
          <div className="bold small">{info.def.emoji} {info.def.name}</div>
          {info.plan.design && <DesignGrid design={info.plan.design} small />}
          <div className="tiny muted">Preparo {info.prep}% • {info.plan.rehearsals}/{MAX_REHEARSALS} ensaios • {info.plan.helpers} amigo(s) ajudando</div>
          <div className="heat"><i style={{ width: `${info.prep}%` }} /></div>
          {info.plan.result ? <Notice>Comandada: {info.plan.result.label}, nota {info.plan.result.score} ({info.plan.result.hits}/{info.plan.result.total} no ritmo).</Notice> : (
            <>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button className="btn sm" disabled={info.plan.rehearsals >= MAX_REHEARSALS} onClick={() => run((s) => rehearse(s, f.id))}>🎼 Ensaiar (1h)</button>
                <button className="btn sm" disabled={info.plan.helpers > 0 || helperPool(g).length === 0} onClick={() => run((s) => callCoreoHelpers(s, f.id))}>🤝 {info.plan.helpers > 0 ? 'Galera chamada' : `Chamar amigos (${helperPool(g).length})`}</button>
              </div>
              <Notice>Esteja no estádio e comande nos primeiros minutos de jogo. Com bandeirão no setor, o preparo sobe.</Notice>
            </>
          )}
        </div>
      )}
      {co.done > 0 && <div className="tiny muted" style={{ marginTop: 8 }}>🎼 {co.done} coreografia(s) comandadas • {co.perfect} espetacular(es) • melhor nota {co.best}</div>}
    </Card>
  );
}
