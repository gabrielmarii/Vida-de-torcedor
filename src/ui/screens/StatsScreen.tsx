import { useCalmGame } from '../../store/calmGame';
import { useEffect, useMemo, useState } from 'react';
import { buildStats } from '../../engine/stats';
import { Bar, Card, Stat } from '../components/ui';
import { buildCard, type CardKind } from '../../engine/statsCard';
import { drawStatsCard, shareStatsCard } from '../statsCardImage';
import './stats.css';

const FORM_COLOR = { V: 'good', E: 'warn', D: 'bad' } as const;

/** Perfil › Estatísticas: tudo do jogo reunido num só lugar. */
export function StatsScreen() {
  const g = useCalmGame();
  const r = buildStats(g);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [kind, setKind] = useState<CardKind>('temporada');
  // o cartão só é redesenhado quando os números mudam, fora do redesenho da tela
  const cardKey = JSON.stringify(buildCard(g, kind));
  const card = useMemo(() => JSON.parse(cardKey) as ReturnType<typeof buildCard>, [cardKey]);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    let url: string | undefined, off = false;
    const id = setTimeout(() => drawStatsCard(card).toBlob((b) => {
      if (!b || off) return;
      url = URL.createObjectURL(b);
      setPreview(url);
    }, 'image/jpeg', 0.9), 150);
    return () => { off = true; clearTimeout(id); if (url) URL.revokeObjectURL(url); };
  }, [card]);
  const top = r.spendByCat.slice(0, 8);
  const max = top[0]?.total ?? 1;
  const hero = [r.sections[0].rows[0], r.sections[0].rows[1], r.sections[2].rows[0], r.sections[2].rows[1], r.sections[1].rows[0], r.sections[3].rows[1]];
  return (
    <div className="stack">
      <Card title="Cartão para compartilhar" icon={<span>🖼️</span>}>
        <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
          {([['temporada', 'Temporada'], ['ano', 'Meu ano'], ...(g.lenda?.doneAt !== undefined ? [['lenda', 'Lenda']] : [])] as [CardKind, string][]).map(([id, l]) => (
            <button key={id} className={`chip ${kind === id ? 'on' : ''}`} onClick={() => setKind(id)}>{l}</button>
          ))}
        </div>
        <img className="stats-card-img" width={1080} height={1350} src={preview} alt="Cartão de estatísticas da temporada" />
        <button className="btn primary" onClick={async () => setMsg((await shareStatsCard(card)) === 'baixado' ? 'Imagem salva.' : 'Compartilhado.')}>Salvar / compartilhar imagem</button>
        {msg && <div className="small muted">{msg}</div>}
      </Card>
      <div className="stats-hero">
        {hero.map((h) => <Stat key={h.label} label={h.label} value={h.value} sub={h.sub} />)}
      </div>
      {r.form.length > 0 && (
        <Card title="Últimos jogos que vi" icon={<span>📈</span>}>
          <div className="stats-form">
            {r.form.map((f, i) => <span key={i} className={`stats-pill ${FORM_COLOR[f]}`}>{f}</span>)}
          </div>
        </Card>
      )}
      {r.records.length > 0 && (
        <Card title="Recordes" icon={<span>🏅</span>}>
          <div className="stack" style={{ gap: 8 }}>
            {r.records.map((x) => (
              <div key={x.label} className="row" style={{ gap: 10 }}>
                <span aria-hidden>{x.emoji}</span>
                <div className="grow"><div className="small muted">{x.label}</div><div>{x.value}</div></div>
              </div>
            ))}
          </div>
        </Card>
      )}
      {top.length > 0 && (
        <Card title="Para onde foi o dinheiro" icon={<span>💸</span>}>
          <div className="stack" style={{ gap: 8 }}>
            {top.map((c) => (
              <div key={c.cat}>
                <div className="row between small"><span>{c.label}</span><b>R$ {Math.round(c.total).toLocaleString('pt-BR')}</b></div>
                <Bar value={c.total} max={max} thin tone="gold" />
              </div>
            ))}
          </div>
        </Card>
      )}
      {r.sections.map((sec) => {
        const isOpen = open[sec.id] ?? true;
        return (
          <Card key={sec.id} title={sec.title} icon={<span>{sec.emoji}</span>}
            aside={<button className="btn ghost sm" onClick={() => setOpen({ ...open, [sec.id]: !isOpen })}>{isOpen ? 'Recolher' : 'Ver'}</button>}>
            {isOpen && (
              <div className="stats-rows">
                {sec.rows.map((row) => (
                  <div key={row.label} className="stats-row">
                    <div className="grow">
                      <div>{row.label}</div>
                      {row.sub && <div className="small muted">{row.sub}</div>}
                    </div>
                    <b>{row.value}</b>
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
