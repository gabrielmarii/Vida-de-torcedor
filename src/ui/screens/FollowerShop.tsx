// Turbinar seguidores: compra de pacotes (simulado), riscos e faxina.
import { useState } from 'react';
import { Rocket } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import type { PayMethod } from '../../engine/finance';
import {
  BOOST_SIZES, BOOST_TIERS, audienceQuality, boostPrice, buyFollowers, cleanFakeFollowers, engagementRate, fakeShare, fakeTotal, heatFor, heatLabel,
  isShadowbanned, isSuspended, monetBanned, realFollowers, sponsorBanned, tierById,
} from '../../engine/followers';
import { fmtDate, fmtShortDate } from '../../engine/time';
import type { BoostOrder, BoostTier } from '../../engine/types';
import { brl } from '../../engine/util';
import { Bar, Card, Notice, PayPicker, SimTag, Stat } from '../components/ui';

const pct = (v: number) => `${v.toFixed(1).replace('.', ',')}%`;
const num = (v: number) => v.toLocaleString('pt-BR');
const ORDER_STATUS: Record<BoostOrder['status'], { label: string; cls: string }> = {
  entregando: { label: 'Entregando', cls: 'warn' }, entregue: { label: 'Entregue', cls: 'good' }, golpe: { label: 'Golpe', cls: 'bad' }, parcial: { label: 'Parcial', cls: 'bad' },
};

/** Painel da reputação do perfil (seguidores reais × comprados, engajamento, suspeita e punições). */
export function ProfileHealth() {
  const g = useGame((s) => s.game)!;
  const b = g.phone?.boost;
  const heat = b?.heat ?? 0;
  const hl = heatLabel(heat);
  const share = fakeShare(g);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="grid g3">
        <Stat label="Seguidores reais" value={num(realFollowers(g))} sub={fakeTotal(g) > 0 ? `${num(fakeTotal(g))} comprados (${Math.round(share * 100)}%)` : 'nenhum comprado'} />
        <Stat label="Engajamento" value={pct(engagementRate(g))} sub={`audiência ativa ${Math.round(audienceQuality(g) * 100)}%`} tone={engagementRate(g) < 2 ? 'bad' : engagementRate(g) >= 5 ? 'good' : undefined} />
        <Stat label="Suspeita" value={hl.label} sub={`${Math.round(heat)}/100`} tone={hl.tone} />
      </div>
      <Bar value={heat} tone="inverse" thin />
      {isSuspended(g) && <Notice tone="bad">🚫 Conta suspensa até {fmtDate(b!.suspendedUntil!)}: não dá para postar.</Notice>}
      {!isSuspended(g) && isShadowbanned(g) && <Notice tone="warn">🔇 Alcance limitado até {fmtDate(b!.shadowbanUntil!)}: posts rendem bem menos.</Notice>}
      {sponsorBanned(g) && <Notice tone="warn">🤝 Marcas sem publi com você até {fmtDate(b!.sponsorBanUntil!)}.</Notice>}
      {monetBanned(g) && <Notice tone="warn">💸 Monetização bloqueada até {fmtDate(b!.monetBanUntil!)}.</Notice>}
      {(b?.strikes ?? 0) > 0 && <div className="tiny muted">Advertências da Fotorcida: {b!.strikes} de 3{b!.exposures ? ` • desmascarado ${b!.exposures}x` : ''}</div>}
    </div>
  );
}

export function FollowerShop() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [tier, setTier] = useState<BoostTier>('nacional');
  const [size, setSize] = useState(1000);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const def = tierById(tier);
  const price = boostPrice(tier, size);
  const heatGain = heatFor(g, tier, size);
  const b = g.phone?.boost;
  const orders = b?.orders ?? [];
  return (
    <Card title="Turbinar seguidores" icon={<Rocket size={20} />} aside={<SimTag />}>
      <div className="stack" style={{ gap: 12 }}>
        <ProfileHealth />
        <Notice tone="warn">Comprar seguidor é contra as regras da Fotorcida. Eles aumentam o número do perfil (publi e monetização), mas quase não curtem: o engajamento despenca, os anúncios pagam pelo público real e, se pegarem, vem limpeza, alcance limitado, suspensão e até notícia.</Notice>
        <div className="stack" style={{ gap: 8 }}>
          {BOOST_TIERS.map((t) => (
            <button key={t.id} className={`list-item clickable ${tier === t.id ? 'sel-tier' : ''}`} style={{ textAlign: 'left', borderRadius: 12, padding: '10px 12px', border: `1px solid ${tier === t.id ? 'var(--accent)' : 'var(--line)'}`, background: tier === t.id ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'transparent' }} onClick={() => setTier(t.id)}>
              <span style={{ fontSize: 24 }}>{t.emoji}</span>
              <div className="grow small" style={{ minWidth: 0 }}>
                <b>{t.name}</b> <span className="tiny muted">• {t.seller}</span>
                <div className="tiny muted">{t.desc}</div>
                <div className="tiny" style={{ marginTop: 3 }}>
                  <span className="chip">{brl(t.perMil)}/mil</span>{' '}
                  <span className={`chip ${t.engage === 0 ? 'bad' : t.engage < 0.2 ? 'warn' : 'good'}`}>curtem {Math.round(t.engage * 100)}%</span>{' '}
                  <span className={`chip ${t.heat >= 0.8 ? 'bad' : t.heat >= 0.5 ? 'warn' : 'good'}`}>risco {t.heat >= 0.8 ? 'alto' : t.heat >= 0.5 ? 'médio' : 'baixo'}</span>
                  {t.scam > 0 && <> <span className="chip bad">golpe {Math.round(t.scam * 100)}%</span></>}
                </div>
              </div>
            </button>
          ))}
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          {BOOST_SIZES.map((n) => <button key={n} className={`chip ${size === n ? 'on' : ''}`} onClick={() => setSize(n)}>+{num(n)}</button>)}
        </div>
        <div className="grid g3">
          <Stat label="Preço" value={brl(price)} tone="gold" sub={def.days === 0 ? 'entrega na hora' : `entrega em ${def.days} dia${def.days > 1 ? 's' : ''}`} />
          <Stat label="Perfil depois" value={num((g.phone?.followers ?? 0) + size)} sub={`engajamento cai para ~${pct(Math.max(0.1, engagementRate(g) * ((g.phone?.followers ?? 0) + size * def.engage) / Math.max(1, (g.phone?.followers ?? 0) + size)))}`} />
          <Stat label="Suspeita" value={`+${heatGain}`} tone={heatGain >= 30 ? 'bad' : undefined} sub={heatGain >= 30 ? 'salto muito grande' : 'quanto maior o salto, pior'} />
        </div>
        <PayPicker value={pay} onChange={setPay} amount={price} />
        <button className="btn primary block" disabled={isSuspended(g)} onClick={() => run((s) => buyFollowers(s, tier, size, pay))}>Comprar {num(size)} seguidores por {brl(price)}</button>
        {fakeTotal(g) > 0 && (
          <button className="btn block" onClick={() => run((s) => cleanFakeFollowers(s))}>🧹 Fazer faxina (remove os falsos, 1h, suspeita −35)</button>
        )}
        {orders.length > 0 && (
          <div>
            <div className="upper tiny muted" style={{ marginBottom: 4 }}>Pedidos</div>
            {orders.slice(0, 8).map((o) => (
              <div key={o.id} className="list-item">
                <span>{tierById(o.tier).emoji}</span>
                <div className="grow small"><b>{num(o.amount)}</b> <span className="tiny muted">• {o.seller} • {fmtShortDate(o.t)}{o.status === 'entregando' ? ` • ${num(o.delivered)} chegaram` : ''}</span></div>
                <span className="small">{brl(o.price)}</span>
                <span className={`chip ${ORDER_STATUS[o.status].cls}`}>{ORDER_STATUS[o.status].label}</span>
              </div>
            ))}
            <div className="tiny dim">Total gasto: {brl(b?.spent ?? 0)} • recebidos: {num(b?.bought ?? 0)}</div>
          </div>
        )}
      </div>
    </Card>
  );
}
