import { useState } from 'react';
import { Briefcase, Home, Megaphone, Tag } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { GIGS } from '../../data/gigs';
import { MONETIZE_AT, ROOM_RENT, acceptOffer, adEstimate, canRentRoom, cancelListing, declineOffer, declineSponsor, doGigNow, doSponsor, ensureIncome, gigBlocked, gigEstimate, incomeBySource, listItem, marketValue, monetizeNow, quickSell, rentRoom, endRoom, resellTicket, sellableItems, takeOffer, ticketResaleOffer } from '../../engine/income';
import { clubById } from '../../data/clubs';
import { fmtDate, fmtShortDate, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { Card, Empty, Seg, Stat, Tabs } from '../components/ui';
import { FollowerShop } from './FollowerShop';
import { audienceQuality, monetBanned, sponsorBanned } from '../../engine/followers';

type Sub = 'bicos' | 'desapego' | 'imovel' | 'redes';

export function IncomeScreen() {
  const g = useGame((s) => s.game)!;
  const params = useNav((s) => s.params);
  const [sub, setSub] = useState<Sub>((params.income as Sub) ?? 'bicos');
  const inc = g.income ?? { stats: {}, offers: [], listings: [], monetized: false, deals: [], log: [] };
  const total = Object.values(inc.stats).reduce((a, x) => a + x.earned, 0);
  const month = Object.values(incomeBySource(structuredClone(g))).reduce((a, v) => a + v, 0);
  return (
    <div className="stack">
      <div className="grid g3">
        <Stat label="Renda extra (30 dias)" value={brl(month)} tone="gold" />
        <Stat label="Total em bicos" value={brl(total)} />
        <Stat label="Energia" value={`${Math.round(g.needs.energy)}%`} sub="bicos cansam" tone={g.needs.energy < 30 ? 'bad' : undefined} />
      </div>
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'bicos', label: 'Bicos' }, { id: 'desapego', label: 'Desapego' }, { id: 'imovel', label: 'Aluguel de quarto' }, { id: 'redes', label: 'Redes sociais' }]} />
      {sub === 'bicos' && <Gigs />}
      {sub === 'desapego' && <Desapego />}
      {sub === 'imovel' && <Room />}
      {sub === 'redes' && <Social />}
    </div>
  );
}

function Gigs() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const inc = ensureIncomeView(g);
  const [hours, setHours] = useState<Record<string, number>>({});
  const nowGigs = GIGS.filter((x) => x.mode === 'agora');
  const offers = inc.offers.filter((o) => o.status === 'aberta' || o.status === 'aceita').sort((a, b) => a.start - b.start);
  return (
    <div className="stack">
      <Card title="Fazer agora" icon={<Briefcase size={20} />}>
        <div className="list">
          {nowGigs.map((d) => {
            const h = hours[d.id] ?? d.hours[0];
            const [lo, hi] = gigEstimate(g, d, h);
            const st = inc.stats[d.id];
            const block = gigBlocked(g, d);
            return (
              <div key={d.id} className="list-item" style={{ display: 'block' }}>
                <div className="row between"><b>{d.emoji} {d.name}</b><span className="small">{st ? `⭐ ${st.rating.toFixed(1)} • ${st.jobs} bicos` : 'novo'}</span></div>
                <p className="small muted">{d.desc}</p>
                <p className="tiny">Ganho líquido estimado: <b className="gold">{brl(lo)} a {brl(hi)}</b> • risco: {d.risk}</p>
                <div className="row wrap" style={{ gap: 8 }}>
                  <Seg value={h} onChange={(v) => setHours({ ...hours, [d.id]: v })} options={d.hours.map((x) => ({ id: x, label: `${x}h` }))} />
                  <button className="btn primary" disabled={!!block} onClick={() => run((s) => doGigNow(s, d.id, h))}>Começar</button>
                </div>
                {block && <p className="tiny bad">{block}</p>}
              </div>
            );
          })}
        </div>
        <p className="tiny dim">Os bicos respeitam seu expediente e a agenda. Consomem energia e estresse. Ganho entra como renda extra (conta no Imposto de Renda).</p>
      </Card>
      <Card title="Ofertas agendadas" aside={`${offers.filter((o) => o.status === 'aberta').length} abertas`}>
        {offers.length === 0 && <Empty>Sem ofertas agora. Novas aparecem toda semana (e nos jogos em casa do seu time).</Empty>}
        <div className="list">
          {offers.map((o) => {
            const def = GIGS.find((x) => x.id === o.gigId)!;
            return (
              <div key={o.id} className="list-item">
                <div className="grow">
                  <div className="bold small">{def.emoji} {o.title}</div>
                  <div className="tiny muted">{fmtDate(o.start)} • {fmtTime(o.start)}–{fmtTime(o.end)}{o.cost ? ` • estoque ${brl(o.cost)}` : ''}</div>
                  <div className="tiny">{o.cost ? <>Retorno esperado ~{brl(o.pay)} (varia com o público)</> : <>Pagamento ~{brl(o.pay)}{o.tips ? ` + gorjeta até ${brl(o.tips)}` : ''}</>}</div>
                </div>
                {o.status === 'aberta' && <button className="btn sm primary" onClick={() => run((s) => acceptOffer(s, o.id))}>Aceitar</button>}
                <button className="btn sm" onClick={() => run((s) => declineOffer(s, o.id))}>{o.status === 'aceita' ? 'Cancelar' : 'Recusar'}</button>
              </div>
            );
          })}
        </div>
      </Card>
      <Card title="Seu histórico de bicos">
        {Object.keys(inc.stats).length === 0 && <Empty>Nenhum bico ainda.</Empty>}
        {Object.entries(inc.stats).map(([id, st]) => {
          const d = GIGS.find((x) => x.id === id);
          return <div key={id} className="list-item small"><span className="grow">{d?.emoji} {d?.name ?? id}</span><span className="muted">{st.hours}h • ⭐ {st.rating.toFixed(1)}</span><b>{brl(st.earned)}</b></div>;
        })}
      </Card>
    </div>
  );
}

function Desapego() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const inc = ensureIncomeView(g);
  const items = sellableItems(structuredClone(g));
  const [pick, setPick] = useState<string | null>(null);
  const [ask, setAsk] = useState(0);
  const tickets = g.tickets.map((t) => ({ t, v: ticketResaleOffer(structuredClone(g), t.id) })).filter((x) => x.v);
  return (
    <div className="stack">
      <Card title="Meus anúncios" icon={<Tag size={20} />}>
        {inc.listings.length === 0 && <Empty>Nada anunciado. Escolha um item abaixo.</Empty>}
        <div className="list">
          {inc.listings.map((l) => (
            <div key={l.id} className="list-item" style={{ display: 'block' }}>
              <div className="row between"><b className="small">{l.name}</b><span className="small">pede {brl(l.ask)} <span className="muted">(mercado ~{brl(l.market)})</span></span></div>
              <div className="tiny muted">{l.views} visualizações • no ar desde {fmtShortDate(l.listedAt)}</div>
              {l.offer && (
                <div className="row wrap mt" style={{ gap: 6 }}>
                  <span className="small">🏷️ {l.offer.who} oferece <b className="gold">{brl(l.offer.value)}</b></span>
                  <button className="btn sm primary" onClick={() => run((s) => takeOffer(s, l.id, true))}>Aceitar</button>
                  <button className="btn sm" onClick={() => run((s) => takeOffer(s, l.id, false))}>Recusar</button>
                </div>
              )}
              <button className="btn sm mt" onClick={() => run((s) => cancelListing(s, l.id))}>Remover anúncio</button>
            </div>
          ))}
        </div>
        <p className="tiny dim">Preço perto do mercado vende rápido; caro demais encalha. Anúncio vale 30 dias.</p>
      </Card>
      <Card title="Itens para vender">
        {items.length === 0 && <Empty>Sua coleção está vazia ou tudo já está anunciado.</Empty>}
        <div className="list">
          {items.map((it) => (
            <div key={it.id} className="list-item" style={{ display: 'block' }}>
              <div className="row between"><span className="small">{it.name}</span><span className="tiny muted">pago ~{brl(it.value)} • mercado ~{brl(marketValue(it))}</span></div>
              {pick === it.id ? (
                <div className="row wrap mt" style={{ gap: 6 }}>
                  <input className="input" type="number" style={{ width: 120 }} min={1} value={ask} onChange={(e) => setAsk(Number(e.target.value))} />
                  <button className="btn sm primary" onClick={() => { run((s) => listItem(s, it.id, ask)); setPick(null); }}>Anunciar</button>
                  <button className="btn sm" onClick={() => setPick(null)}>Voltar</button>
                </div>
              ) : (
                <div className="row wrap mt" style={{ gap: 6 }}>
                  <button className="btn sm primary" onClick={() => { setPick(it.id); setAsk(Math.round(marketValue(it) * 1.1)); }}>Anunciar</button>
                  <button className="btn sm" onClick={() => run((s) => quickSell(s, it.id))}>Vender ao brechó ({brl(Math.round(it.value * 0.4))})</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
      <Card title="Repassar ingresso">
        {tickets.length === 0 && <Empty>Nenhum ingresso válido para repassar (precisa faltar 3h ou mais para o jogo).</Empty>}
        {tickets.map(({ t, v }) => {
          const f = g.league.fixtures.find((x) => x.id === t.fixtureId)!;
          return (
            <div key={t.id} className="list-item">
              <div className="grow small"><b>{clubById(f.home).short} x {clubById(f.away).short}</b><div className="tiny muted">{fmtDate(f.kickoff)} • pagou {brl(t.price)}</div></div>
              <b className={v! > t.price ? 'good' : ''}>{brl(v!)}</b>
              <button className="btn sm" onClick={() => run((s) => resellTicket(s, t.id))}>Repassar</button>
            </div>
          );
        })}
        <p className="tiny dim">Repasse oficial pelo app do clube, com taxa de 8%. Se o jogo estiver valorizado, dá lucro (conta como renda extra).</p>
      </Card>
    </div>
  );
}

function Room() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const room = ensureIncomeView(g).room;
  return (
    <Card title="Aluguel de quarto vago" icon={<Home size={20} />}>
      {room ? (
        <>
          <div className="grid g3">
            <Stat label="Inquilino" value={room.tenant} />
            <Stat label="Aluguel" value={brl(room.rent)} sub="cai no dia 5" tone="gold" />
            <Stat label="Desde" value={fmtShortDate(room.since)} sub={room.late ? `${room.late} mês atrasado` : 'em dia'} />
          </div>
          <p className="small muted">Ter alguém em casa gera um pouco de estresse todo mês. O inquilino pode atrasar ou sair.</p>
          <button className="btn danger" onClick={() => run((s) => endRoom(s))}>Encerrar contrato</button>
        </>
      ) : canRentRoom(g) ? (
        <>
          <p className="small">Seu {g.housingId === 'casa' ? 'sobrado' : 'apartamento'} tem um quarto sobrando: dá para renda de cerca de <b className="gold">{brl(ROOM_RENT[g.housingId])}/mês</b>.</p>
          <button className="btn primary" onClick={() => run((s) => rentRoom(s))}>Anunciar quarto</button>
        </>
      ) : (
        <>
          <Empty>Só dá para alugar quarto em apartamento ou casa. Seu lugar atual não tem espaço.</Empty>
          <button className="btn" onClick={() => nav.go('perfil')}>Ver moradias no Perfil</button>
        </>
      )}
      <p className="tiny dim">Aluguel recebido entra como renda extra no Imposto de Renda.</p>
    </Card>
  );
}

function Social() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const inc = ensureIncomeView(g);
  const fol = g.phone?.followers ?? 0;
  const deals = inc.deals.filter((d) => d.status === 'oferta' && d.expires > g.now);
  return (
    <div className="stack">
      <Card title="Monetização" icon={<Megaphone size={20} />}>
        <div className="grid g3">
          <Stat label="Seguidores" value={fol.toLocaleString('pt-BR')} />
          <Stat label="Anúncios (estim./mês)" value={brl(adEstimate(structuredClone(g)))} sub="posta mais = ganha mais" />
          <Stat label="Status" value={inc.monetized ? 'Ativa' : 'Desligada'} tone={inc.monetized ? 'good' : undefined} />
        </div>
        {!inc.monetized && <button className="btn primary" disabled={fol < MONETIZE_AT || monetBanned(g)} onClick={() => run((s) => monetizeNow(s))}>Ativar monetização ({MONETIZE_AT} seguidores)</button>}
        <button className="btn" onClick={() => nav.go('telefone', 'fotorcida')}>Postar na Fotorcida</button>
      </Card>
      <Card title="Propostas de publi">
        {deals.length === 0 && <Empty>{sponsorBanned(g) ? 'Marcas suspenderam as publis com você depois da história dos seguidores comprados.' : fol < 400 ? 'Chegue a 400 seguidores para receber propostas de marcas.' : 'Sem propostas agora. Elas chegam duas vezes por mês.'}</Empty>}
        {deals.length > 0 && audienceQuality(g) < 0.6 && <div className="tiny bad">⚠️ Seu engajamento está baixo: a marca pode conferir e pagar só metade.</div>}
        {deals.map((d) => (
          <div key={d.id} className="list-item">
            <div className="grow small"><b>{d.brand}</b><div className="tiny muted">vale até {fmtShortDate(d.expires)} • 15% de chance de a torcida estranhar</div></div>
            <b className="gold">{brl(d.pay)}</b>
            <button className="btn sm primary" onClick={() => run((s) => doSponsor(s, d.id))}>Fazer</button>
            <button className="btn sm" onClick={() => run((s) => { declineSponsor(s, d.id); return { ok: true, msg: 'Proposta recusada.' }; })}>Recusar</button>
          </div>
        ))}
      </Card>
      <FollowerShop />
    </div>
  );
}

function ensureIncomeView(g: ReturnType<typeof useGame.getState>['game'] & object) {
  return g.income ?? ensureIncome(structuredClone(g));
}
