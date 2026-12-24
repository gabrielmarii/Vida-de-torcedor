import { useMemo, useState } from 'react';
import { clubById } from '../../data/clubs';
import { FOCUS_CATS, editionLabel, focusCatalog, focusDef, type FocusCat } from '../../engine/focusCatalog';
import { CompMark, Crest, Empty, Seg, hasBrandLogo } from './ui';
import '../focus.css';

export interface ChampChoice { key: string; season: number }
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const byName = (a: string, b: string) => clubById(a).name.localeCompare(clubById(b).name, 'pt-BR');

/** Logo do campeonato, ou o emoji quando não há logo. */
export function ChampMark({ champ, height = 30 }: { champ: string; height?: number }) {
  const d = focusDef(champ);
  const id = d.uf ? `estadual-${d.uf.toLowerCase()}` : d.cup ?? d.comp;
  if (!hasBrandLogo('comp', id)) return <span className="champ-emoji" style={{ fontSize: height * 0.8 }}>{d.emoji}</span>;
  return <span className={`champ-logo${d.comp === 'champions' ? ' dark' : ''}`}><CompMark comp={d.cup ?? d.comp} group={d.uf} name={d.name} height={height} /></span>;
}

/** Escolha do campeonato do save: por categoria, com busca e edição. */
export function ChampPicker({ value, onChange }: { value: ChampChoice | null; onChange: (c: ChampChoice) => void }) {
  const [cat, setCat] = useState<FocusCat>(value ? focusDef(value.key).cat : 'brasil');
  const [q, setQ] = useState('');
  const all = focusCatalog();
  const list = useMemo(() => {
    const k = norm(q.trim());
    return k ? all.filter((d) => norm(`${d.name} ${d.uf ?? ''}`).includes(k)) : all.filter((d) => d.cat === cat);
  }, [all, cat, q]);
  const sel = value ? focusDef(value.key) : null;
  const n = sel && value ? sel.clubs(value.season).length : 0;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar entre ${all.length} campeonatos`} aria-label="Buscar campeonato" />
      {!q.trim() && <div className="champ-cats" role="tablist">{FOCUS_CATS.map((c) => <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={`chip${cat === c.id ? ' on' : ''}`} onClick={() => setCat(c.id)}>{c.label}</button>)}</div>}
      {sel && value && (
        <div className="champ-info">
          <div className="row" style={{ gap: 10 }}><ChampMark champ={sel.key} /><b className="grow">{sel.name}</b><span className="tiny muted">{sel.open ? `${n} candidatos` : `${n} times`}</span></div>
          <p className="small" style={{ margin: '6px 0' }}>{sel.rules}</p>
          {sel.editions.length > 1
            ? <Seg value={String(value.season)} onChange={(v) => onChange({ key: sel.key, season: Number(v) })} options={sel.editions.map((e) => ({ id: String(e), label: editionLabel(sel.key, e) }))} />
            : <span className="tiny muted">Edição {editionLabel(sel.key, value.season)} • {sel.when}</span>}
        </div>
      )}
      {list.length === 0 && <Empty>Nenhum campeonato com esse nome.</Empty>}
      <div className="champ-grid">
        {list.map((d) => (
          <button key={d.key} type="button" className={`champ-card${value?.key === d.key ? ' on' : ''}`} aria-pressed={value?.key === d.key} onClick={() => onChange({ key: d.key, season: d.editions[0] })}>
            <ChampMark champ={d.key} />
            <span className="champ-name">{d.name}</span>
            <span className="tiny muted">{d.when}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Times (ou seleções) da edição escolhida. */
export function ChampClubs({ choice, value, onChange }: { choice: ChampChoice; value: string; onChange: (id: string) => void }) {
  const d = focusDef(choice.key);
  const [q, setQ] = useState('');
  const all = useMemo(() => [...d.clubs(choice.season)].sort(byName), [d, choice.season]);
  const k = norm(q.trim());
  const list = k ? all.filter((id) => norm(clubById(id).name).includes(k)) : all;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8 }}><ChampMark champ={d.key} height={24} /><b className="small">{d.name} {editionLabel(d.key, choice.season)}</b></div>
      {all.length > 20 && <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar entre ${all.length} times`} aria-label="Buscar time" />}
      <div className="club-pick">
        {list.map((id) => (
          <button key={id} type="button" className={value === id ? 'on' : ''} onClick={() => onChange(id)}><Crest clubId={id} size={44} />{clubById(id).name}</button>
        ))}
      </div>
      {list.length === 0 && <Empty>Nenhum time com esse nome.</Empty>}
      {d.open && <p className="tiny dim" style={{ margin: 0 }}>O time que você escolher tem vaga garantida; os outros se classificam pela força.</p>}
    </div>
  );
}
