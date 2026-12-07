import { useState } from 'react';
import { Home, Rocket, TrendingUp } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { MODE_EMOJI, MODE_NAME, jobDef } from '../../data/jobs';
import { WEEKDAYS_SHORT, DAY, fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { FLEX_QUOTA, fmtHours, isFlex, modeOf, shiftHours } from '../../engine/work';
import { LEVELS, REVIEW_DAYS, homeOfficeActive, homeOfficeEff, homeOfficeSpot, levelName, quotaView, requestWorkMode, setAutoWork, startHomeOffice, stopHomeOffice } from '../../engine/workFlex';
import { Bar, Card, Notice } from '../components/ui';

/** Meta mensal de horas: trabalhe de casa, do hotel ou até no ônibus. */
export function FlexCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [hours, setHours] = useState(2);
  const [autoH, setAutoH] = useState(g.job?.auto?.hours ?? 4);
  const [autoS, setAutoS] = useState(g.job?.auto?.start ?? 9);
  const j = g.job;
  if (!j || !isFlex(j)) return null;
  const v = quotaView(g)!;
  const spot = homeOfficeSpot(g);
  const eff = homeOfficeEff(g);
  const active = homeOfficeActive(g);
  const tone = v.pct >= 1 ? 'good' : v.behind ? 'bad' : 'warn';
  return (
    <Card title="Meta de horas do mês" icon={<Home size={20} />} aside={`${MODE_EMOJI[modeOf(j)]} ${MODE_NAME[modeOf(j)]}`}>
      <div className="row between small"><span>{fmtHours(v.total)} de {fmtHours(v.target)}</span><b className={v.pct >= 1 ? 'good' : v.behind ? 'bad' : ''}>{Math.round(v.pct * 100)}%</b></div>
      <Bar value={Math.min(v.total, v.target)} max={Math.max(1, v.target)} tone={tone} />
      <p className="tiny dim">
        {v.pct >= 1 ? `Meta batida! Horas extras valem 25% a mais (até 130% da meta).` : `Faltam ${fmtHours(v.target - v.total)}: ${fmtHours(v.perDay)} por dia até o fim do mês. Horas não feitas não são pagas.`}
        {v.credit > 0 ? ` Abonadas: ${fmtHours(v.credit)}.` : ''}
      </p>
      {modeOf(j) === 'hibrido' && <p className="tiny dim">🏢 No escritório: {j.days.map((d) => WEEKDAYS_SHORT[d]).join(' e ')}, {j.start}h–{j.end}h ({shiftHours(j)}h). Essas horas contam na meta; o resto você faz de onde quiser.</p>}
      <div className="small mt">📍 Agora: <b>{spot.place}</b>{spot.ok ? ` • rendimento ${Math.round(eff * 100)}%` : ''}{eff < 0.7 && spot.ok ? ' (cansado ou sem estrutura)' : ''}</div>
      {active ? (
        <div className="row wrap mt"><span className="chip good">💻 Trabalhando até {new Date(g.activity!.until).toISOString().slice(11, 16)}</span><button className="btn sm" onClick={() => run((s) => stopHomeOffice(s))}>Parar</button></div>
      ) : (
        <div className="row wrap mt">
          {[1, 2, 4, 6].map((h) => <button key={h} className={`btn sm ${hours === h ? 'primary' : ''}`} onClick={() => setHours(h)}>{h}h</button>)}
          <button className="btn primary" disabled={!spot.ok} onClick={() => run((s) => startHomeOffice(s, hours))}>💻 Trabalhar agora {hours}h</button>
        </div>
      )}
      <hr className="sep" />
      <div className="small bold">Piloto automático</div>
      <div className="row wrap small">
        <select className="input" style={{ width: 'auto' }} value={autoS} onChange={(e) => setAutoS(Number(e.target.value))}>{[7, 8, 9, 10, 13, 14, 19, 20].map((h) => <option key={h} value={h}>às {h}h</option>)}</select>
        <select className="input" style={{ width: 'auto' }} value={autoH} onChange={(e) => setAutoH(Number(e.target.value))}>{[2, 3, 4, 5, 6].map((h) => <option key={h} value={h}>{h}h por dia</option>)}</select>
        <button className="btn sm primary" onClick={() => run((s) => setAutoWork(s, { hours: autoH, start: autoS }))}>{j.auto ? 'Atualizar' : 'Ligar'}</button>
        {j.auto && <button className="btn sm" onClick={() => run((s) => setAutoWork(s, null))}>Desligar</button>}
      </div>
      <p className="tiny dim">{j.auto ? `Ligado: ${j.auto.hours}h por dia útil às ${j.auto.start}h, até bater a meta. Não começa em viagem, férias ou com compromisso.` : 'Cumpre a meta sozinho nos dias úteis. Você ainda pode trabalhar à mão quando quiser.'}</p>
    </Card>
  );
}

/** Presencial, híbrido ou home office (conforme o cargo). */
export function ModeCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const j = g.job;
  if (!j) return null;
  const def = jobDef(j.defId);
  const modes = def.modes ?? ['presencial'];
  return (
    <Card title="Modelo de trabalho" aside={`${MODE_EMOJI[modeOf(j)]} ${MODE_NAME[modeOf(j)]}`}>
      <div className="row wrap">
        {modes.map((m) => <button key={m} className={`btn sm ${modeOf(j) === m ? 'primary' : ''}`} onClick={() => run((s) => requestWorkMode(s, m))}>{MODE_EMOJI[m]} {MODE_NAME[m]}</button>)}
      </div>
      <p className="tiny dim">
        {modes.length === 1 ? `O cargo de ${def.title} exige presença no local. Procure vagas com home office na aba Vagas.` : `Jornada reduzida: no flexível a meta é de ${FLEX_QUOTA}h por mês (cerca de 5h por dia útil), de qualquer lugar, na hora que quiser. Presencial tem escala fixa de até ${shiftHours(j)}h por dia. Mais flexibilidade exige 3 meses de casa e desempenho 65+.`}
      </p>
    </Card>
  );
}

/** Aumentos e promoções automáticos: sem precisar pedir. */
export function ReviewCard() {
  const g = useGame((s) => s.game)!;
  const j = g.job;
  if (!j) return null;
  const lvl = j.level ?? 0;
  const next = (j.lastReview ?? j.hiredAt) + REVIEW_DAYS * DAY;
  const inDays = Math.max(0, Math.ceil((next - g.now) / DAY));
  const tenure = (g.now - (j.roleSince ?? j.hiredAt)) / (30 * DAY);
  const needMonths = lvl < 3 ? 3 * (lvl + 1) : 0;
  const raises = (j.raises ?? []).slice(0, 5);
  return (
    <Card title="Aumentos automáticos" icon={<Rocket size={20} />} aside={`Nível ${levelName(j)}`}>
      <div className="row wrap small">
        {LEVELS.map((l, i) => <span key={l} className={`chip ${i === lvl ? 'good' : i < lvl ? '' : 'muted'}`}>{i <= lvl ? '✅' : '⬜'} {l}</span>)}
      </div>
      <p className="small mt">Próxima avaliação em <b>{inDays} dia(s)</b> ({fmtDate(next)}). A empresa avalia sozinha: desempenho 70+, sem faltas{isFlex(j) ? ' e meta de horas ≥ 90%' : ''} dão aumento de 6 a 9% e novo nível{needMonths ? ` (você tem ${Math.floor(tenure)} de ${needMonths} meses no nível)` : ''}; promoção de cargo vem na mesma avaliação. Todo ano ainda tem reajuste de 4,5%.</p>
      {raises.length > 0 ? (
        <div className="list mt">
          {raises.map((r) => <div key={r.t + r.kind} className="list-item small"><span>{r.kind === 'promocao' ? '🎉' : r.kind === 'nivel' ? '🚀' : r.kind === 'anual' ? '📈' : '💸'}</span><span className="grow">{r.note}<div className="tiny muted">{fmtDate(r.t)}</div></span><b className="good">{brl(r.from)} → {brl(r.to)}</b></div>)}
        </div>
      ) : <Notice icon={<TrendingUp size={16} />}>Nenhum aumento ainda. O primeiro vem na avaliação, se o desempenho estiver bom.</Notice>}
    </Card>
  );
}
