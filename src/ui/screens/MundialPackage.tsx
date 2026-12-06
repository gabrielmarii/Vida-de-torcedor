import { useMemo, useState } from 'react';
import { AlertTriangle, Briefcase, Check, Globe2, PiggyBank, Wallet } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { MUNDIAL } from '../../data/world';
import { requestPassport, requestUsVisa } from '../../engine/abroad';
import { addGoal, type PayMethod } from '../../engine/finance';
import {
  MUNDIAL_PKG, activePass, bookMundial, defaultOpts, defaultSelection, docsStatus, endPass, estimateMundial, extendPass, mundialJourney,
  addPassCrew, passGoalTarget, pendingKeys, requestPassLeave, setPassOpts, type MundialMatch, type MundialPass, type PassOpts,
} from '../../engine/mundialTrip';
import { FOOD_STYLES, LOCAL_MODES, STAY_CHOICES } from '../../engine/tripPlanner';
import { DAY, fmtDate, fmtTime, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import { Modal, Notice, PayPicker, PeoplePicker, Seg, Stat } from '../components/ui';

const TICKET_LABEL: Record<MundialMatch['ticket'], string> = { tem: '🎟️ ingresso comprado', aberta: '🎟️ venda aberta', fechada: '🎟️ venda abre', 'a-definir': '🎟️ a definir' };
const STAY_OPTS = STAY_CHOICES.filter((x) => ['hostel', 'pousada', 'hotel', 'apartamento'].includes(x.id));
const LOCAL_OPTS = LOCAL_MODES.filter((x) => ['metro', 'onibus', 'app', 'taxi', 'aluguel'].includes(x.id));

/** Cartão do pacote do Mundial, no topo de Pacotes. */
export function MundialCard() {
  const g = useGame((s) => s.game)!;
  const [open, setOpen] = useState(false);
  const j = useMemo(() => mundialJourney(g), [g.now, g.league.fixtures.length, g.tickets.length, g.mundialPasses?.length]);
  if (!j || (j.finished && !activePass(g))) return null;
  const pass = activePass(g);
  const first = j.matches[0];
  const last = j.matches[j.matches.length - 1];
  const club = clubById(j.club);
  return (
    <div className="pkg-card mundial-card">
      <div className="pkg-top">
        <span className="pkg-emoji">{MUNDIAL.emoji}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold ellipsis">{MUNDIAL.name} {j.year} — pacote completo</div>
          <div className="tiny muted ellipsis">{MUNDIAL_PKG.agency} • EUA • até a final</div>
        </div>
        <span className="chip tiny good">-{Math.round(MUNDIAL_PKG.discount * 100)}%</span>
      </div>
      <div className="small">
        {pass ? <b className="good">Pacote ativo: {pass.covered.length} jogo(s) reservados{pendingKeys(g, pass).length ? `, ${pendingKeys(g, pass).length} a definir` : ''}</b>
          : j.fan ? <>{club.short} {j.qualified ? 'foi eliminado' : 'não está no Mundial'}: siga a final como torcedor.</>
          : <>{club.short} joga {j.matches.length} jogo(s) possíveis até a final.</>}
      </div>
      {first && last && <div className="tiny muted">{fmtWeekdayDate(first.t)} → {fmtWeekdayDate(last.t)} • voos, hotel, locomoção, comida e ingressos</div>}
      <button className="btn sm primary" onClick={() => setOpen(true)}><Globe2 size={14} /> {pass ? 'Ver meu pacote' : 'Montar pacote do Mundial'}</button>
      {open && <MundialModal onClose={() => setOpen(false)} />}
    </div>
  );
}

function MundialModal({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const pass = activePass(g);
  return (
    <Modal title={`${MUNDIAL.emoji} ${MUNDIAL.name} — pacote até a final`} onClose={onClose} wide>
      {pass ? <PassPanel pass={pass} /> : <Buy onDone={() => undefined} />}
    </Modal>
  );
}

function MatchRow({ m, on, toggle, covered }: { m: MundialMatch; on?: boolean; toggle?: () => void; covered?: boolean }) {
  const city = m.cityId ? cityById(m.cityId).name : 'cidade a definir';
  return (
    <label className={`plan-line mundial-row ${covered ? 'good' : ''}`} style={{ cursor: toggle ? 'pointer' : 'default' }}>
      {toggle ? <input type="checkbox" checked={!!on} onChange={toggle} /> : <span className="pl-ic">{covered ? <Check size={14} /> : '⏳'}</span>}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="small bold">{m.stage}{m.mine ? '' : ' • torcedor'}</div>
        <div className="tiny muted ellipsis">{m.label} • {m.stadium ?? city}{m.stadium ? `, ${city}` : ''}</div>
        <div className="tiny muted">{fmtWeekdayDate(m.t)} {m.status === 'definido' ? fmtTime(m.t) : '(data prevista ±2 dias)'} • {TICKET_LABEL[m.ticket]}{m.salesAt ? ` ${fmtDate(m.salesAt)}` : ''}</div>
      </div>
      <span className={`chip tiny ${m.status === 'definido' ? 'good' : ''}`}>{covered ? 'no pacote' : m.status}</span>
    </label>
  );
}

function Buy({ onDone }: { onDone: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const j = useMemo(() => mundialJourney(g), [g.now, g.league.fixtures.length]);
  const [sel, setSel] = useState<string[] | null>(null);
  const [o, setO] = useState<PassOpts>(defaultOpts());
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const selected = sel ?? (j ? defaultSelection(j) : []);
  const est = useMemo(() => (j ? estimateMundial(g, j, selected, o) : null), [g, j, selected.join(), JSON.stringify(o)]);
  if (!j || !est) return <Notice>Sem Mundial no calendário.</Notice>;
  const club = clubById(j.club);
  const set = (p: Partial<PassOpts>) => setO({ ...o, ...p });
  const toggle = (k: string) => setSel(selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k]);
  const net = est.total - est.saving;
  const docs = est.start ? docsStatus(g, est.start) : null;
  const left = g.finance.balance - net;
  return (
    <div className="stack">
      <div className="small muted">
        {j.fan
          ? `${club.short} ${j.qualified ? 'caiu no Mundial' : 'não está no Mundial'}, mas dá para ver a final ao vivo. As datas e a sede são simuladas (${MUNDIAL.host}).`
          : `Todas as datas do ${club.short} até a final, em ${MUNDIAL.host} (sede e datas simuladas). Fases ainda não sorteadas ficam previstas e entram no pacote quando saírem; se o time cair, o pacote se ajusta.`}
      </div>
      <div className="upper tiny muted">Datas e jogos</div>
      <div className="plan-lines">{j.matches.map((m) => <MatchRow key={m.key} m={m} on={selected.includes(m.key)} toggle={() => toggle(m.key)} />)}</div>
      <div className="upper tiny muted">Hospedagem</div>
      <Seg value={o.stay} onChange={(v) => set({ stay: v })} options={STAY_OPTS.map((x) => ({ id: x.id, label: `${x.emoji} ${x.label}` }))} />
      <div className="upper tiny muted">Alimentação</div>
      <Seg value={o.food} onChange={(v) => set({ food: v })} options={FOOD_STYLES.map((x) => ({ id: x.id, label: `${x.emoji} ${x.label}` }))} />
      <div className="upper tiny muted">Locomoção nas cidades</div>
      <Seg value={o.local} onChange={(v) => set({ local: v })} options={[{ id: 'auto' as const, label: '✨ Automático' }, ...LOCAL_OPTS.map((x) => ({ id: x.id, label: `${x.emoji} ${x.label}` }))]} />
      <div className="upper tiny muted">Passeios por cidade</div>
      <Seg<number> value={o.spots} onChange={(v) => set({ spots: v })} options={[0, 1, 2, 3].map((n) => ({ id: n, label: n ? `📸 ${n}` : 'Nenhum' }))} />
      <div className="upper tiny muted">Quem vai com você</div>
      <PeoplePicker value={o.companions} onChange={(v) => set({ companions: v })} max={5} />
      {o.companions.length > 0 && (
        <>
          <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={o.split !== false} onChange={(e) => set({ split: e.target.checked })} /> Dividir os custos: cada amigo paga a parte dele por Pix</label>
          <Notice tone="good">
            {(() => {
              const shared = est.lines.filter((l) => ['voos', 'hospedagem', 'jogos'].includes(l.id)).reduce((a, l) => a + l.amount, 0) - est.saving;
              const each = Math.round(shared / est.travelers);
              return o.split !== false
                ? <>Cada amigo decide se topa (amizade e valor pesam). Voos, hotel e ingressos: {brl(each)} por pessoa. Você paga tudo agora e recebe {brl(each * o.companions.length)} de volta por Pix em até 2 dias (pode atrasar ou dar calote). Comida e locomoção do dia a dia ficam por sua conta.</>
                : <>Cada amigo decide se topa. Sem dividir, você paga tudo sozinho e eles vão de convidados.</>;
            })()}
          </Notice>
        </>
      )}
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={o.follow} onChange={(e) => set({ follow: e.target.checked })} /> Se o time cair, seguir até a final como torcedor</label>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={o.auto} onChange={(e) => set({ auto: e.target.checked })} /> Reservar sozinho as fases que forem definidas</label>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={o.leave} onChange={(e) => set({ leave: e.target.checked })} /> Pedir férias/folgas no trabalho ao comprar</label>

      <div className="card stack plan-sum">
        <div className="grid g3">
          <Stat label="Total estimado" value={brl(net)} sub={`${est.days} dia(s)`} />
          <Stat label="Por pessoa" value={brl(Math.round(net / est.travelers))} sub={`${est.travelers} pessoa(s)`} />
          <Stat label="Desconto sócio + pacote" value={brl(est.saving)} sub="nas passagens e hotéis" />
        </div>
        {est.blockers.map((b) => <Notice key={b} tone="bad" icon={<AlertTriangle size={16} />}>{b}</Notice>)}
        <div className="plan-lines">
          {est.lines.map((l) => (
            <div key={l.id} className="plan-line"><span className="pl-ic">{l.icon}</span><div className="grow" style={{ minWidth: 0 }}><div className="small bold">{l.label}</div><div className="tiny muted ellipsis">{l.detail}</div></div><b className="small">{brl(l.amount)}</b></div>
          ))}
          {est.saving > 0 && <div className="plan-line good"><span className="pl-ic">🏷️</span><div className="grow small bold">Desconto do pacote</div><b className="small">-{brl(est.saving)}</b></div>}
        </div>
        <div className="upper tiny muted">Roteiro</div>
        <div className="tiny muted">{est.legs.map((x) => `${cityById(x.leg.draft.cityId).name} (${fmtDate(x.leg.draft.start)}–${fmtDate(startOfDay(x.leg.draft.start) + x.leg.draft.nights * DAY)}${x.leg.bookable ? '' : ', previsto'})`).join(' → ')} → casa</div>
        {docs && !docs.ok && (
          <Notice tone="bad" icon={<Globe2 size={16} />}>
            {docs.msg}
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <button className="btn sm" onClick={() => run((s) => requestPassport(s))}>Tirar passaporte</button>
              <button className="btn sm" onClick={() => run((s) => requestUsVisa(s))}>Pedir visto americano</button>
            </div>
          </Notice>
        )}
        {docs?.ok && <Notice tone="good" icon={<Globe2 size={16} />}>{docs.msg}</Notice>}
        {est.workDays.length > 0 && (
          <Notice tone="warn" icon={<Briefcase size={16} />}>
            {est.workDays.length} dia(s) de expediente na viagem (férias restantes: veja Trabalho).
            <div style={{ marginTop: 6 }}><button className="btn sm" onClick={() => run((s) => requestPassLeave(s, est.start, est.end))}>Pedir férias/folgas agora</button></div>
          </Notice>
        )}
        {est.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
        <Notice tone={left >= 0 ? 'good' : est.money.ok ? 'warn' : 'bad'} icon={<Wallet size={16} />}>
          Saldo {brl(g.finance.balance)} • limite do cartão {brl(est.money.card)}. {left >= 0 ? `Sobram ${brl(left)} depois do pacote.` : est.money.ok ? `Falta ${brl(-left)} no saldo: parcele no cartão.` : 'Dinheiro insuficiente para o pacote inteiro.'}
          <div style={{ marginTop: 6 }}>
            <button className="btn sm" onClick={() => run((s) => {
              const months = Math.max(1, Math.round((est.start - s.now) / (30 * DAY)));
              const r = addGoal(s, `Mundial ${j.year}`, '🌐', passGoalTarget(est), months);
              return { ok: r.ok, msg: r.ok ? `Meta criada em Finanças: ${brl(passGoalTarget(est))} em ${months} mês(es).` : r.error! };
            })}><PiggyBank size={14} /> Criar meta de poupança</button>
          </div>
        </Notice>
      </div>
      <PayPicker value={pay} onChange={setPay} amount={est.upfront - est.saving} />
      <button className="btn primary" disabled={est.blockers.length > 0 || !est.legs.some((x) => x.leg.bookable)} onClick={() => { if (run((s) => bookMundial(s, selected, o, pay))) onDone(); }}>
        Comprar pacote • {brl(est.upfront - est.saving)} agora
      </button>
      <p className="tiny dim">Agora entram passagens e hotéis das fases já definidas, com {Math.round(MUNDIAL_PKG.discount * 100)}% de desconto (somado ao de sócio). Ingressos são comprados sozinhos quando a venda abre. O resto da estimativa (comida, locomoção, fases futuras) é pago no dia a dia.</p>
    </div>
  );
}

function PassPanel({ pass }: { pass: MundialPass }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const j = mundialJourney(g);
  const pend = pendingKeys(g, pass);
  const rows = (j?.matches ?? []).filter((m) => pass.selected.includes(m.key));
  const ready = j?.matches.some((m) => pend.includes(m.key) && (m.status === 'definido' || (pass.mode === 'torcedor' && m.cityId)));
  return (
    <div className="stack">
      <Notice tone="good" icon={<Check size={16} />}>
        Pacote ativo ({pass.mode === 'time' ? 'seguindo o seu time' : 'como torcedor até a final'}). Desconto já recebido: {brl(pass.discount)}.
        {pass.returnBooked ? ' Voo de volta reservado.' : ' A volta para casa é reservada ao fim do último jogo.'}
      </Notice>
      <div className="upper tiny muted">Jogos do pacote</div>
      <div className="plan-lines">{rows.map((m) => <MatchRow key={m.key} m={m} covered={pass.covered.includes(m.key)} />)}</div>
      {!rows.length && <div className="small muted">Nenhum jogo restante.</div>}
      <div className="row wrap" style={{ gap: 8 }}>
        {(ready || (!pass.returnBooked && !pend.length)) && <button className="btn primary" onClick={() => run((s) => extendPass(s, activePass(s)!))}>{ready ? 'Reservar próximas fases' : 'Reservar volta para casa'}</button>}
        <button className="btn" onClick={() => run((s) => requestPassLeave(s, pass.lastEnd ? startOfDay(pass.createdAt) + DAY : s.now, pass.lastEnd || s.now))}><Briefcase size={14} /> Pedir folgas</button>
      </div>
      <Crew pass={pass} />
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={pass.opts.follow} onChange={(e) => run((s) => setPassOpts(s, pass.id, { follow: e.target.checked }))} /> Se o time cair, seguir até a final como torcedor</label>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={pass.opts.auto} onChange={(e) => run((s) => setPassOpts(s, pass.id, { auto: e.target.checked }))} /> Reservar sozinho as fases definidas</label>
      {pass.log.length > 0 && (<><div className="upper tiny muted">Histórico</div>{pass.log.slice(0, 6).map((l) => <div key={l.t + l.text} className="tiny muted">{fmtDate(l.t)} — {l.text}</div>)}</>)}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn sm" onClick={() => run((s) => endPass(s, pass.id))}>Encerrar pacote</button>
      </div>
      <p className="tiny dim">Voos, hotéis e viagens aparecem em Minhas viagens e Meus roteiros. A locomoção diária é cobrada à meia-noite.</p>
    </div>
  );
}

function Crew({ pass }: { pass: MundialPass }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [ids, setIds] = useState<string[]>([]);
  const names = pass.opts.companions.map((id) => g.people.find((p) => p.id === id)).filter(Boolean).map((p) => p!.nickname || p!.name.split(' ')[0]);
  return (
    <div className="card stack">
      <div className="upper tiny muted">Quem vai com você</div>
      <div className="small">{names.length ? names.join(', ') : 'Só você por enquanto.'}</div>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={pass.opts.split === true} onChange={(e) => run((s) => setPassOpts(s, pass.id, { split: e.target.checked }))} /> Dividir os custos das próximas reservas por Pix</label>
      <PeoplePicker value={ids} onChange={setIds} max={Math.max(0, 5 - pass.opts.companions.length)} />
      <button className="btn sm" disabled={!ids.length} onClick={() => { if (run((s) => addPassCrew(s, pass.id, ids))) setIds([]); }}>Chamar para o pacote</button>
      <p className="tiny dim">Cada um decide se topa. Quem entra vai nas fases e ingressos que ainda vão ser reservados; o que já foi comprado fica como está.</p>
    </div>
  );
}
