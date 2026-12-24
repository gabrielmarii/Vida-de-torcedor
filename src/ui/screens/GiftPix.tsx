import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { TAG_INFO } from '../../data/gifts';
import { bankById } from '../../data/banks';
import { cardAvailable } from '../../engine/finance';
import {
  PIX_KINDS, TIER_INFO, askIdea, canHandDeliver, comfortGift, comfortPix, deliveryQuote, giftLabel, giftOptions, giftsSummary, isKid, knownTastes, nextBirthdayAt,
  occLabel, occasionsNow, pixAccounts, pixError, pixNotes, pixSuggestions, previewGift, sendGift, sendPixTo, upcomingOccasions, type PayChoice, type PixKind,
} from '../../engine/gifts';
import { giftById } from '../../data/gifts';
import { peekBond } from '../../engine/friends';
import { personCity, shortName } from '../../engine/people';
import { cityById } from '../../data/cities';
import { DAY, fmtDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import { Card, Empty, Modal, Notice, PersonAvatar, Seg } from '../components/ui';
import { BankBadge } from './Banks';

const NOTE_MAX = 140;

/** Opções de pagamento: cada conta com saldo + cartão (à vista ou parcelado). */
function payOptions(g: ReturnType<typeof useGame.getState>['game'] & object, total: number): { id: string; label: string; pay: PayChoice; disabled?: boolean }[] {
  const out: { id: string; label: string; pay: PayChoice; disabled?: boolean }[] = pixAccounts(g).map((a) => ({
    id: `s:${a.id}`, label: `${a.label} • saldo ${brl(a.balance, true)}`, pay: { type: 'saldo', from: a.id }, disabled: a.balance + 0.004 < total,
  }));
  const avail = cardAvailable(g);
  if (avail > 0) {
    out.push({ id: 'c:1', label: `Cartão à vista (livre ${brl(avail)})`, pay: { type: 'credito', installments: 1 }, disabled: avail < total });
    for (const n of [2, 3]) if (total / n >= 30) out.push({ id: `c:${n}`, label: `Cartão ${n}x de ${brl(total / n)}`, pay: { type: 'credito', installments: n }, disabled: avail < total });
  }
  return out;
}

function Header({ id }: { id: string }) {
  const g = useGame((s) => s.game)!;
  const p = g.people.find((x) => x.id === id);
  if (!p) return null;
  return (
    <div className="row">
      <PersonAvatar p={p} size="lg" />
      <div className="grow">
        <div className="bold">{p.nickname ? `${p.name} "${p.nickname}"` : p.name}</div>
        <div className="tiny muted">Afinidade {Math.round(p.affinity)} • mora em {cityById(personCity(p, g.character.homeCityId)).name}</div>
      </div>
    </div>
  );
}

function OccBanner({ id }: { id: string }) {
  const g = useGame((s) => s.game)!;
  const p = g.people.find((x) => x.id === id);
  if (!p) return null;
  const occ = occasionsNow(g, p)[0];
  if (!occ) return null;
  return <Notice tone={occ.expected ? 'warn' : 'good'}>{occ.emoji} {occ.label}{occ.expected ? ': a pessoa espera uma lembrança.' : ': ótima hora para um agrado.'}</Notice>;
}

// ---------- Presentear ----------

export function GiftModal({ id, onClose, onPix }: { id: string; onClose: () => void; onPix?: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const p = g.people.find((x) => x.id === id);
  const [pick, setPick] = useState<string | null>(null);
  const [mode, setMode] = useState<'mao' | 'resenha'>('resenha');
  const [when, setWhen] = useState<'agora' | 'aniversario'>('agora');
  const [note, setNote] = useState('');
  const [payId, setPayId] = useState('s:main');
  const options = useMemo(() => (p ? giftOptions(g, p) : []), [g, p]);
  if (!p) return null;
  const kn = knownTastes(g, p);
  const def = pick ? giftById(pick) : null;
  const q = deliveryQuote(g, p);
  const hand = canHandDeliver(g, p);
  const bdIn = Math.round((nextBirthdayAt(p, g.now) - startOfDay(g.now)) / DAY);
  const fee = mode === 'resenha' ? q.fee : 0;
  const total = (def?.price ?? 0) + fee;
  const pays = payOptions(g, total);
  const payOpt = pays.find((x) => x.id === payId) ?? pays[0];
  const effMode = mode === 'mao' && hand ? 'resenha' : mode;
  const submit = () => {
    if (!def || !payOpt) return;
    const done = run((s) => sendGift(s, id, def.id, { mode: effMode, when: effMode === 'resenha' ? when : 'agora', note, pay: payOpt.pay, realNow: Date.now() }));
    if (done) onClose();
  };
  return (
    <Modal title={`🎁 Presentear ${shortName(p)}`} onClose={onClose} wide>
      <div className="stack" style={{ gap: 10 }}>
        <Header id={id} />
        <OccBanner id={id} />
        <div className="gp-taste small">
          <b>O que você sabe:</b>{' '}
          {kn.loves.length === 0 && kn.hates.length === 0 ? 'ainda nada' : null}
          {kn.loves.map((t) => <span key={t} className="chip good tiny" style={{ marginRight: 4 }}>{TAG_INFO[t].emoji} gosta de {TAG_INFO[t].label}</span>)}
          {kn.hates.map((t) => <span key={t} className="chip bad tiny" style={{ marginRight: 4 }}>🚫 não curte {TAG_INFO[t].label}</span>)}
          {kn.hidden > 0 && <span className="tiny muted"> • {kn.hidden} gosto(s) a descobrir</span>}
          <div className="row wrap mt" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => run((s) => askIdea(s, id, Date.now()))}>💬 Perguntar o que {p.gender === 'f' ? 'ela' : 'ele'} quer</button>
            <span className="tiny muted">Valor que cabe na relação: ~{brl(comfortGift(g, p))}</span>
          </div>
        </div>
        <div className="gp-grid">
          {options.map((o) => {
            const pv = previewGift(g, p, o);
            const on = pick === o.id;
            return (
              <button key={o.id} type="button" className={`gp-card ${on ? 'on' : ''}`} onClick={() => setPick(o.id)} disabled={isKid(g, p) && false}>
                <span className="gp-emoji">{o.emoji}</span>
                <b className="small">{giftLabel(g, p, o)}</b>
                <span className="gold small">{brl(o.price)}</span>
                <span className="tiny muted">{o.desc}</span>
                {pv.chips.slice(0, 2).map((c) => <span key={c.text} className={`chip tiny ${c.tone === 'good' ? 'good' : c.tone === 'warn' ? 'warn' : ''}`}>{c.text}</span>)}
              </button>
            );
          })}
        </div>
        {def && (
          <div className="gp-order">
            <div className="row between"><b>{def.emoji} {giftLabel(g, p, def)}</b><b className="gold">{brl(def.price)}</b></div>
            <div className="field">
              <label>Recado do cartão (opcional)</label>
              <input className="input" value={note} maxLength={NOTE_MAX} placeholder="Escreva com carinho: faz diferença" onChange={(e) => setNote(e.target.value)} />
              <span className="tiny dim">{note.length}/{NOTE_MAX} • quem escreve com carinho ganha pontos</span>
            </div>
            <div className="field">
              <label>Entrega</label>
              <Seg value={effMode} onChange={(v) => setMode(v as 'mao' | 'resenha')} options={[{ id: 'resenha', label: `Mandar (${brl(q.fee)})` }, { id: 'mao', label: 'Em mãos (30 min)' }]} />
              {mode === 'mao' && hand && <span className="tiny warn">{hand}</span>}
              {effMode === 'resenha' && (
                <>
                  <span className="tiny muted">{q.sameCity ? 'Moto-entregador: chega em ~2 horas.' : `Entrega para ${cityById(personCity(p, g.character.homeCityId)).name}: chega em cerca de 1 dia.`}</span>
                  {bdIn >= 1 && bdIn <= 21 && (
                    <div className="row wrap mt" style={{ gap: 6 }}>
                      <button type="button" className={`chip ${when === 'agora' ? 'on' : ''}`} onClick={() => setWhen('agora')}>Agora</button>
                      <button type="button" className={`chip ${when === 'aniversario' ? 'on' : ''}`} onClick={() => setWhen('aniversario')}>🎂 No aniversário ({fmtDate(nextBirthdayAt(p, g.now))})</button>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="field">
              <label>Pagar com</label>
              <select className="input" value={payOpt?.id} onChange={(e) => setPayId(e.target.value)}>
                {pays.map((o) => <option key={o.id} value={o.id} disabled={o.disabled}>{o.label}</option>)}
              </select>
            </div>
            <button className="btn primary" disabled={!payOpt || payOpt.disabled} onClick={submit}>Presentear • {brl(total)}{fee ? ` (com entrega ${brl(fee)})` : ''}</button>
          </div>
        )}
        <div className="row between">
          {onPix && <button className="btn sm ghost" onClick={onPix}>💸 Prefiro mandar Pix</button>}
          <span className="tiny dim">Preços simulados.</span>
        </div>
      </div>
    </Modal>
  );
}

// ---------- Pix ----------

export function PixModal({ id, onClose, kind: kind0, onGift }: { id: string; onClose: () => void; kind?: PixKind; onGift?: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const p = g.people.find((x) => x.id === id);
  const b = p ? peekBond(g, p) : null;
  const crisis = g.friends?.crises?.find((x) => x.personId === id && x.kind === 'grana' && x.status === 'aberta');
  const kinds = PIX_KINDS.filter((k) => (k.id !== 'pagar' || (b && b.iOwe > 0)) && (k.id !== 'emprestimo' || !(p && isKid(g, p))));
  const [kind, setKind] = useState<PixKind>(kind0 && kinds.some((k) => k.id === kind0) ? kind0 : crisis ? 'ajuda' : 'presente');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [from, setFrom] = useState('main');
  const [sure, setSure] = useState(false);
  if (!p || !b) return null;
  const value = Math.round(Number(amount.replace(',', '.')) * 100) / 100 || 0;
  const accs = pixAccounts(g);
  const acc = accs.find((a) => a.id === from) ?? accs[0];
  const err = value > 0 ? pixError(g, { personId: id, amount: value, kind, from: acc.id }) : null;
  const sug = pixSuggestions(g, p, kind);
  const comfort = comfortPix(g, p);
  const occ = occasionsNow(g, p)[0];
  const big = value >= 1000;
  const submit = () => {
    if (big && !sure) { setSure(true); return; }
    const done = run((s) => sendPixTo(s, { personId: id, amount: value, kind, from: acc.id, note, realNow: Date.now() }));
    if (done) onClose();
  };
  return (
    <Modal title={`💸 Pix para ${shortName(p)}`} onClose={onClose} wide>
      <div className="stack" style={{ gap: 10 }}>
        <Header id={id} />
        <OccBanner id={id} />
        {crisis && <Notice tone="warn">🆘 {shortName(p)} pediu {brl(crisis.amount)} emprestado. Um Pix de ajuda responde ao pedido.</Notice>}
        {b.iOwe > 0 && <Notice tone="warn">Você deve {brl(b.iOwe, true)} a {shortName(p)}.</Notice>}
        {b.owesMe > 0 && <Notice>{shortName(p)} te deve {brl(b.owesMe, true)}.</Notice>}
        <Seg value={kind} onChange={(v) => { setKind(v as PixKind); setSure(false); }} options={kinds.map((k) => ({ id: k.id, label: `${k.emoji} ${k.label}` }))} />
        <span className="tiny muted">{PIX_KINDS.find((k) => k.id === kind)!.desc}</span>
        <div className="field">
          <label>Valor (R$)</label>
          <input className="input" inputMode="decimal" value={amount} placeholder="0,00" onChange={(e) => { setAmount(e.target.value.replace(/[^\d,.]/g, '')); setSure(false); }} />
          <div className="row wrap" style={{ gap: 6 }}>{sug.map((x) => <button key={x.label} type="button" className="chip" onClick={() => { setAmount(String(x.value).replace('.', ',')); setSure(false); }}>{x.label}</button>)}</div>
          {kind !== 'pagar' && <span className="tiny dim">Para {shortName(p)}, algo perto de {brl(comfort)} costuma cair bem. Bem acima disso, pode ficar sem graça.</span>}
        </div>
        <div className="field">
          <label>Conta de origem</label>
          <div className="gp-accs">
            {accs.map((a) => (
              <button key={a.id} type="button" className={`gp-acc ${acc.id === a.id ? 'on' : ''}`} onClick={() => { setFrom(a.id); setSure(false); }}>
                <BankBadge id={a.bankId} />
                <span className="grow" style={{ textAlign: 'left' }}>
                  <b className="small">{bankById(a.bankId).name}</b>
                  <span className="tiny muted" style={{ display: 'block' }}>Saldo {brl(a.balance, true)} • limite de hoje: restam {brl(a.left)}{a.night ? ' (noturno)' : ''}</span>
                </span>
              </button>
            ))}
          </div>
          {acc.night && <span className="tiny warn">🌙 De 20h às 6h o limite do Pix cai (nesta conta: {brl(acc.nightCap)} no total).</span>}
        </div>
        <div className="field">
          <label>Recado (opcional)</label>
          <input className="input" value={note} maxLength={NOTE_MAX} placeholder="Ex.: Toma uma por minha conta 🍻" onChange={(e) => setNote(e.target.value)} />
          <div className="row wrap" style={{ gap: 6 }}>
            {pixNotes(kind, occ?.id).map((n) => <button key={n} type="button" className="chip" onClick={() => setNote(n)}>{n}</button>)}
          </div>
        </div>
        {err && <Notice tone="bad">{err}</Notice>}
        {sure && !err && <Notice tone="warn">Confirme: Pix de {brl(value, true)} para {p.name} pelo {acc.label}.</Notice>}
        <button className="btn primary" disabled={!value || !!err} onClick={submit}>{sure ? `Confirmar ${brl(value, true)}` : `Enviar Pix${value ? ` de ${brl(value, true)}` : ''}`}</button>
        {onGift && <button className="btn sm ghost" onClick={onGift}>🎁 Prefiro dar um presente</button>}
      </div>
    </Modal>
  );
}

// ---------- Limites do Pix (Finanças › Bancos) ----------

export function PixLimits() {
  const g = useGame((s) => s.game)!;
  const accs = pixAccounts(g);
  const log = (g.gifts?.log ?? []).filter((l) => l.kind === 'pix').slice(0, 5);
  return (
    <Card title="Pix: limites de hoje" aside={accs[0].night ? '🌙 modo noturno' : undefined}>
      <div className="list">
        {accs.map((a) => (
          <div key={a.id} className="list-item small">
            <BankBadge id={a.bankId} />
            <span className="grow">
              <b>{bankById(a.bankId).short}</b>
              <div className="tiny muted">Usado hoje {brl(a.used)} • restam {brl(a.left)} de {brl(a.night ? Math.min(a.dayCap, a.nightCap) : a.dayCap)}</div>
            </span>
          </div>
        ))}
      </div>
      <Tip className="tiny dim">À noite (20h às 6h) o limite cai, como nos bancos de verdade. Valores simulados.</Tip>
      {log.length > 0 && (
        <>
          <div className="small bold mt">Últimos Pix</div>
          {log.map((l) => <div key={l.id} className="row between tiny"><span>{g.people.find((x) => x.id === l.personId)?.name ?? '—'} • {l.name} • {l.bank}</span><b>{brl(l.amount, true)}</b></div>)}
        </>
      )}
    </Card>
  );
}

// ---------- Social › Mais › Presentes ----------

export function GiftsPanel({ openGift, openPix }: { openGift: (id: string) => void; openPix: (id: string) => void }) {
  const g = useGame((s) => s.game)!;
  const sum = giftsSummary(g);
  const upcoming = upcomingOccasions(g, 30).slice(0, 8);
  const log = (g.gifts?.log ?? []).slice(0, 12);
  const knownList = g.people.map((p) => ({ p, k: knownTastes(g, p) })).filter((x) => x.k.loves.length || x.k.hates.length).slice(0, 8);
  return (
    <div className="stack">
      <div className="grid g3">
        <div className="tile"><div className="tiny muted">Em 12 meses</div><b className="gold">{brl(sum.spent)}</b></div>
        <div className="tile"><div className="tiny muted">Agrados</div><b>{sum.count}</b></div>
        <div className="tile"><div className="tiny muted">Mais presenteado</div><b className="small">{sum.top?.person ? shortName(sum.top.person) : '—'}</b></div>
      </div>
      <Card title="Próximas datas">
        {upcoming.length === 0 && <Empty>Nada importante nos próximos 30 dias.</Empty>}
        <div className="list">
          {upcoming.map((u, i) => {
            const p = g.people.find((x) => x.id === u.personId);
            if (!p) return null;
            return (
              <div key={i} className="list-item small">
                <PersonAvatar p={p} size="sm" />
                <span className="grow">{u.emoji} {u.label} de <b>{shortName(p)}</b><div className="tiny muted">{u.inDays === 0 ? 'hoje' : u.inDays === 1 ? 'amanhã' : `em ${u.inDays} dias`}{u.expected ? ' • esperam uma lembrança' : ''}</div></span>
                <button className="btn sm" onClick={() => openGift(p.id)}>🎁</button>
                <button className="btn sm" onClick={() => openPix(p.id)}>💸</button>
              </div>
            );
          })}
        </div>
      </Card>
      {sum.pending.length > 0 && (
        <Card title="Entregas a caminho" aside={`${sum.pending.length}`}>
          {sum.pending.map((d) => {
            const p = g.people.find((x) => x.id === d.personId);
            return <div key={d.id} className="row between small"><span>{giftById(d.giftId).emoji} {p ? giftLabel(g, p, giftById(d.giftId)) : giftById(d.giftId).name} → {p ? shortName(p) : ''}</span><span className="tiny muted">chega {fmtDate(d.due)}</span></div>;
          })}
        </Card>
      )}
      <Card title="Gostos que você descobriu">
        {knownList.length === 0 && <Empty>Pergunte no Resenha ou dê presentes: a reação revela o que a pessoa curte.</Empty>}
        <div className="list">
          {knownList.map(({ p, k }) => (
            <div key={p.id} className="list-item small clickable" onClick={() => openGift(p.id)}>
              <PersonAvatar p={p} size="sm" />
              <span className="grow"><b>{shortName(p)}</b>
                <div className="row wrap" style={{ gap: 4 }}>
                  {k.loves.map((t) => <span key={t} className="chip good tiny">{TAG_INFO[t].emoji} {TAG_INFO[t].label}</span>)}
                  {k.hates.map((t) => <span key={t} className="chip bad tiny">🚫 {TAG_INFO[t].label}</span>)}
                </div>
              </span>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Histórico de presentes e Pix">
        {log.length === 0 && <Empty>Nada enviado ainda.</Empty>}
        <div className="list">
          {log.map((l) => {
            const p = g.people.find((x) => x.id === l.personId);
            const t = l.tier ? TIER_INFO[l.tier] : null;
            const item = l.kind === 'presente' ? (p ? giftLabel(g, p, giftById(l.name)) : giftById(l.name).name) : `Pix (${l.name})`;
            return (
              <div key={l.id} className="list-item small">
                <span style={{ fontSize: 20 }}>{l.emoji}</span>
                <span className="grow">{item} → <b>{p ? shortName(p) : '—'}</b>
                  <div className="tiny muted">{fmtDate(l.t)}{l.occasion ? ` • ${occLabel(l.occasion)}` : ''}{l.bank ? ` • ${l.bank}` : ''}</div>
                </span>
                {t && <span className={`chip tiny ${t.tone === 'muted' ? '' : t.tone}`}>{t.emoji} {t.label}</span>}
                <b className="small">{brl(l.amount, true)}</b>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
