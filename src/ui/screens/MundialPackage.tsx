import { useEffect, useMemo, useState } from 'react';
import { Tip } from '../tips';
import { AlertTriangle, Briefcase, Check, Globe2, PiggyBank, Users, Wallet } from 'lucide-react';
import { useNav } from '../nav';
import { useGame } from '../../store/gameStore';
import { cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { MUNDIAL } from '../../data/world';
import { requestPassport, requestUsVisa } from '../../engine/abroad';
import { addGoal, type PayMethod } from '../../engine/finance';
import {
  MUNDIAL_PKG, activePass, bookMundial, defaultOpts, defaultSelection, docsStatus, endPass, estimateMundial, extendPass, mundialJourney,
  passGoalTarget, pendingKeys, requestPassLeave, setPassOpts, splitters, type MundialJourney, type MundialMatch, type MundialPass, type PassOpts,
} from '../../engine/mundialTrip';
import { CREW_STATUS, crewCandidates, ensureCrew, inviteCrew, type CrewMember } from '../../engine/mundialCrew';
import { pendingSplits } from '../../engine/voyage';
import { shortName } from '../../engine/people';
import { FOOD_STYLES, LOCAL_MODES, STAY_CHOICES } from '../../engine/tripPlanner';
import { DAY, fmtDate, fmtTime, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import { Modal, Notice, PayPicker, Seg, Stat } from '../components/ui';

const TICKET_LABEL: Record<MundialMatch['ticket'], string> = { tem: '🎟️ ingresso comprado', aberta: '🎟️ venda aberta', fechada: '🎟️ venda abre', 'a-definir': '🎟️ a definir' };
const STAY_OPTS = STAY_CHOICES.filter((x) => ['hostel', 'pousada', 'hotel', 'apartamento'].includes(x.id));
const LOCAL_OPTS = LOCAL_MODES.filter((x) => ['metro', 'onibus', 'app', 'taxi', 'aluguel'].includes(x.id));

/** Cartão do pacote do Mundial, no topo de Pacotes. */
export function MundialCard() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const [open, setOpen] = useState(nav.params.mundial === '1');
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
  // galera: quem topou entra no pacote (dá para tirar) e racha por Pix (ou você banca)
  const [excluded, setExcluded] = useState<string[]>([]);
  const [gift, setGift] = useState<string[]>([]);
  const crew = j && g.mundialCrew?.year === j.year ? g.mundialCrew.members : [];
  const topou = crew.filter((m) => m.status === 'topou').map((m) => m.personId);
  const companions = topou.filter((id) => !excluded.includes(id));
  const oo: PassOpts = { ...o, companions, split: companions.filter((id) => !gift.includes(id)) };
  const selected = sel ?? (j ? defaultSelection(j) : []);
  const est = useMemo(() => (j ? estimateMundial(g, j, selected, oo) : null), [g, j, selected.join(), JSON.stringify(oo)]);
  if (!j || !est) return <Notice>Sem Mundial no calendário.</Notice>;
  const club = clubById(j.club);
  const set = (p: Partial<PassOpts>) => setO({ ...o, ...p });
  const quoteFor = (ids: string[]) => {
    const e = estimateMundial(g, j, selected, { ...oo, companions: [...companions, ...ids] });
    return Math.round((e.total - e.saving) / e.travelers);
  };
  const myShare = Math.round(((est.total - est.saving) / est.travelers) * (est.travelers - splitters(oo).length));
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
      <CrewBox j={j} start={est.start} end={est.end} city={est.route[0]} quote={quoteFor} pkg={companions} excluded={excluded} gift={gift}
        onPkg={(id) => setExcluded(excluded.includes(id) ? excluded.filter((x) => x !== id) : [...excluded, id])}
        onGift={(id) => setGift(gift.includes(id) ? gift.filter((x) => x !== id) : [...gift, id])} />
      <div className="upper tiny muted">Hospedagem</div>
      <Seg value={o.stay} onChange={(v) => set({ stay: v })} options={STAY_OPTS.map((x) => ({ id: x.id, label: `${x.emoji} ${x.label}` }))} />
      <div className="upper tiny muted">Alimentação</div>
      <Seg value={o.food} onChange={(v) => set({ food: v })} options={FOOD_STYLES.map((x) => ({ id: x.id, label: `${x.emoji} ${x.label}` }))} />
      <div className="upper tiny muted">Locomoção nas cidades</div>
      <Seg value={o.local} onChange={(v) => set({ local: v })} options={[{ id: 'auto' as const, label: '✨ Automático' }, ...LOCAL_OPTS.map((x) => ({ id: x.id, label: `${x.emoji} ${x.label}` }))]} />
      <div className="upper tiny muted">Passeios por cidade</div>
      <Seg<number> value={o.spots} onChange={(v) => set({ spots: v })} options={[0, 1, 2, 3].map((n) => ({ id: n, label: n ? `📸 ${n}` : 'Nenhum' }))} />
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={o.follow} onChange={(e) => set({ follow: e.target.checked })} /> Se o time cair, seguir até a final como torcedor</label>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={o.auto} onChange={(e) => set({ auto: e.target.checked })} /> Reservar sozinho as fases que forem definidas</label>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={o.leave} onChange={(e) => set({ leave: e.target.checked })} /> Pedir férias/folgas no trabalho ao comprar</label>

      <div className="card stack plan-sum">
        <div className="grid g3">
          <Stat label="Total estimado" value={brl(net)} sub={`${est.days} dia(s)`} />
          {splitters(oo).length
            ? <Stat label="Sua parte" value={brl(myShare)} sub={`${splitters(oo).length} rachando • ${brl(net - myShare)} volta no Pix`} tone="good" />
            : <Stat label="Por pessoa" value={brl(Math.round(net / est.travelers))} sub={`${est.travelers} pessoa(s)`} />}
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
      <button className="btn primary" disabled={est.blockers.length > 0 || !est.legs.some((x) => x.leg.bookable)} onClick={() => { if (run((s) => bookMundial(s, selected, oo, pay))) onDone(); }}>
        Comprar pacote • {brl(est.upfront - est.saving)} agora
      </button>
      <p className="tiny dim">{companions.length ? `Passagens, quartos e ingressos saem para ${est.travelers} pessoas. ` : ''}Agora entram passagens e hotéis das fases já definidas, com {Math.round(MUNDIAL_PKG.discount * 100)}% de desconto (somado ao de sócio). Ingressos são comprados sozinhos quando a venda abre. O resto da estimativa (comida, locomoção, fases futuras) é pago no dia a dia.</p>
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
      {j && <PassCrew pass={pass} j={j} />}
      {!rows.length && <div className="small muted">Nenhum jogo restante.</div>}
      <div className="row wrap" style={{ gap: 8 }}>
        {(ready || (!pass.returnBooked && !pend.length)) && <button className="btn primary" onClick={() => run((s) => extendPass(s, activePass(s)!))}>{ready ? 'Reservar próximas fases' : 'Reservar volta para casa'}</button>}
        <button className="btn" onClick={() => run((s) => requestPassLeave(s, pass.lastEnd ? startOfDay(pass.createdAt) + DAY : s.now, pass.lastEnd || s.now))}><Briefcase size={14} /> Pedir folgas</button>
      </div>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={pass.opts.follow} onChange={(e) => run((s) => setPassOpts(s, pass.id, { follow: e.target.checked }))} /> Se o time cair, seguir até a final como torcedor</label>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={pass.opts.auto} onChange={(e) => run((s) => setPassOpts(s, pass.id, { auto: e.target.checked }))} /> Reservar sozinho as fases definidas</label>
      {pass.log.length > 0 && (<><div className="upper tiny muted">Histórico</div>{pass.log.slice(0, 6).map((l) => <div key={l.t + l.text} className="tiny muted">{fmtDate(l.t)} — {l.text}</div>)}</>)}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn sm" onClick={() => run((s) => endPass(s, pass.id))}>Encerrar pacote</button>
      </div>
      <Tip className="tiny dim">Voos, hotéis e viagens aparecem em Minhas viagens e Meus roteiros. A locomoção diária é cobrada à meia-noite.</Tip>
    </div>
  );
}

// ---------- Galera do Mundial ----------

function useCrewSync(year: number) {
  const act = useGame((s) => s.act);
  useEffect(() => { act((s) => ensureCrew(s, year)); }, [year]);
}

function CrewRow({ m, children }: { m: CrewMember; children?: React.ReactNode }) {
  const g = useGame((s) => s.game)!;
  const p = g.people.find((x) => x.id === m.personId);
  if (!p) return null;
  const st = CREW_STATUS[m.status];
  return (
    <div className="plan-line mundial-crew-row">
      <span className="pl-ic">{p.emoji}</span>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="small bold ellipsis">{shortName(p)} <span className="tiny muted">• {clubById(p.clubId).short}</span></div>
        <div className="tiny muted ellipsis">{m.status === 'recusou' ? m.reason : m.status === 'convidado' ? 'pensando… responde em até 2h do jogo' : m.status === 'proprio' ? 'fechou o próprio pacote: encontra você nas cidades' : m.own ? 'vai por conta' : 'topou ir com você'}</div>
        {children}
      </div>
      <span className={`chip tiny ${st.tone}`}>{st.emoji} {st.label}</span>
    </div>
  );
}

function CrewInvite({ j, start, end, city, quote, hint }: { j: MundialJourney; start: number; end: number; city: string; quote?: (ids: string[]) => number; hint?: string }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [who, setWho] = useState<string[]>([]);
  const crew = g.mundialCrew?.year === j.year ? g.mundialCrew.members : [];
  const asked = new Set(crew.map((m) => m.personId));
  const cands = crewCandidates(g).filter((p) => !asked.has(p.id));
  if (!cands.length) return <div className="tiny muted">{crew.length ? 'Todo mundo já foi chamado.' : 'Você ainda não tem amigos ou família para chamar.'}</div>;
  return (
    <>
      <div className="row wrap" style={{ gap: 6 }}>
        {cands.map((p) => {
          const on = who.includes(p.id);
          return <button key={p.id} className={`chip ${on ? 'on' : ''}`} onClick={() => setWho(on ? who.filter((x) => x !== p.id) : [...who, p.id].slice(0, 5))}>{p.emoji} {shortName(p)}{p.role === 'parceiro' ? ' ❤️' : ''}</button>;
        })}
      </div>
      <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
        <button className="btn sm primary" disabled={!who.length || !start} onClick={() => {
          const q = quote ? quote(who) : 0;
          if (run((s) => inviteCrew(s, j.year, who, { quote: q, start, end, city: cityById(city).name }))) setWho([]);
        }}><Users size={14} /> Chamar para o Mundial{who.length ? ` (${who.length})` : ''}</button>
        <span className="tiny muted">{hint ?? (quote ? `~${brl(quote(who.length ? who : [cands[0].id]))} por pessoa rachando` : '')}</span>
      </div>
    </>
  );
}

function CrewBox({ j, start, end, city, quote, pkg, excluded, gift, onPkg, onGift }: {
  j: MundialJourney; start: number; end: number; city: string; quote?: (ids: string[]) => number;
  pkg: string[]; excluded: string[]; gift: string[]; onPkg: (id: string) => void; onGift: (id: string) => void;
}) {
  const g = useGame((s) => s.game)!;
  useCrewSync(j.year);
  const crew = g.mundialCrew?.year === j.year ? g.mundialCrew.members : [];
  return (
    <div className="card stack mundial-crew">
      <div className="row between"><b className="small">👥 Galera do Mundial</b><span className="tiny muted">até 5 no pacote • racha no Pix</span></div>
      {crew.length > 0 && <div className="plan-lines">{crew.map((m) => (
        <CrewRow key={m.personId} m={m}>
          {m.status === 'topou' && (
            <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
              <button className={`chip tiny ${pkg.includes(m.personId) ? 'on' : ''}`} onClick={() => onPkg(m.personId)}>{pkg.includes(m.personId) ? '✓ no pacote' : excluded.includes(m.personId) ? 'fora do pacote' : 'sem vaga (máx. 5)'}</button>
              {pkg.includes(m.personId) && <button className={`chip tiny ${gift.includes(m.personId) ? '' : 'on'}`} onClick={() => onGift(m.personId)}>{gift.includes(m.personId) ? '🎁 eu banco' : '💸 racha comigo'}</button>}
            </div>
          )}
        </CrewRow>
      ))}</div>}
      <CrewInvite j={j} start={start} end={end} city={city} quote={quote} />
      <Tip as="div" className="tiny dim">Cada um decide sozinho: amizade, grana, visto americano, folga e time contam. Quem topa entra nas passagens, quartos e ingressos; quem racha te paga a parte por Pix (pode atrasar ou dar calote).</Tip>
    </div>
  );
}

function PassCrew({ pass, j }: { pass: MundialPass; j: MundialJourney }) {
  const g = useGame((s) => s.game)!;
  useCrewSync(j.year);
  const crew = g.mundialCrew?.year === j.year ? g.mundialCrew.members : [];
  const inPkg = pass.opts.companions;
  const split = splitters(pass.opts);
  const pend = pendingSplits(g).filter((d) => d.desc.startsWith(`Mundial ${pass.year}`));
  const others = crew.filter((m) => !inPkg.includes(m.personId));
  const start = pass.window?.[0] ?? g.now;
  const end = pass.window?.[1] ?? pass.lastEnd;
  return (
    <div className="card stack mundial-crew">
      <div className="row between"><b className="small">👥 Galera do Mundial</b>{pass.splitTotal ? <span className="tiny muted">racha: {brl(pass.splitTotal)}</span> : null}</div>
      {inPkg.length === 0 && others.length === 0 && <div className="tiny muted">Ninguém no pacote. Chame alguém: quem topar agora fecha o próprio pacote e encontra você nas cidades.</div>}
      {inPkg.length > 0 && <div className="plan-lines">{inPkg.map((id) => {
        const p = g.people.find((x) => x.id === id);
        if (!p) return null;
        const owe = pend.filter((d) => d.personId === id).reduce((a, d) => a + d.amount, 0);
        return (
          <div key={id} className="plan-line">
            <span className="pl-ic">{p.emoji}</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="small bold">{shortName(p)}</div>
              <div className="tiny muted">{split.includes(id) ? (owe ? `deve ${brl(owe)} no Pix` : 'parte paga em dia') : 'você bancou 🎁'}</div>
            </div>
            <span className="chip tiny good">✈️ no pacote</span>
          </div>
        );
      })}</div>}
      {others.length > 0 && <div className="plan-lines">{others.map((m) => <CrewRow key={m.personId} m={m} />)}</div>}
      <CrewInvite j={j} start={start} end={end} city={pass.lastCity ?? 'miami'} hint="vão por conta e encontram você lá" />
    </div>
  );
}
