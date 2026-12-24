import { peek } from '../../engine/peek';
import { Tip } from '../tips';
import { useState } from 'react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { BOTECO, LEVELS, MENU, type MenuKind } from '../../data/boteco';
import {
  activeReservations, botecoLevel, botecoOpenAt, cancelReservation, ensureBoteco, itemPrice, matchPromo, nextLevel,
  payTab, quoteOrder, reservableFixtures, reservationFor, reserveTable, visitBoteco, whyNotNow, type Order,
} from '../../engine/boteco';
import { fmtDateTime, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Card, Modal, Notice, PeoplePicker, Seg } from '../components/ui';

const KIND_LABEL: Record<MenuKind, string> = { bebida: 'Bebidas', petisco: 'Petiscos', refeicao: 'Prato' };

export function BotecoScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const b = ensureBoteco(peek(g));
  const lvl = botecoLevel(g);
  const next = nextLevel(b.rapport);
  const promo = matchPromo(g);
  const [order, setOrder] = useState<Order>({});
  const [ids, setIds] = useState<string[]>([]);
  const [how, setHow] = useState<'agora' | 'fiado'>('agora');
  const [split, setSplit] = useState(false);
  const [reserving, setReserving] = useState<string | null>(null);
  const q = quoteOrder(g, order, ids, split);
  const why = whyNotNow(g);
  const bump = (id: string, d: number) => setOrder((o) => ({ ...o, [id]: Math.max(0, (o[id] ?? 0) + d) }));
  const fixtures = reservableFixtures(g, 5);
  const reservas = activeReservations(g);
  return (
    <div className="stack">
      <Card>
        <div className="bt-head">
          <span className="bt-sign">{BOTECO.emoji}</span>
          <div className="grow">
            <div className="bold">{BOTECO.name}</div>
            <div className="tiny muted">{BOTECO.slogan}</div>
            <div className="small mt">{lvl.emoji} <b>{lvl.name}</b> • {Math.round(b.rapport)}/100{next ? ` (próximo: ${next.name} em ${next.min})` : ' (topo!)'}</div>
            <Bar value={b.rapport} tone="gold" thin />
            <div className="tiny muted mt">{lvl.perk}</div>
          </div>
        </div>
        <div className="tiny muted mt">Aberto das {BOTECO.open}h às {BOTECO.closeNext}h • {botecoOpenAt(g.now) ? '🟢 aberto agora' : '🔴 fechado agora'} • {b.visits} visitas • {b.gamesWatched} jogos vistos aqui • gasto total {brl(b.spent)}</div>
      </Card>

      {promo && <Notice tone="good">🎉 Promoção de dia de jogo: chopp e caipirinha com 20% de desconto até {fmtTime(promo.kickoff + 4 * 60 * 60000)}.</Notice>}

      {b.tab > 0 && (
        <Card title="🧾 Caderno do fiado" aside={<span className="tiny muted">limite {brl(lvl.tabLimit)}</span>}>
          <div className="small">Você deve <b>{brl(b.tab)}</b>{b.tabBlocked ? ' • fiado suspenso por atraso' : ''}. Quanto mais tempo pendurado, pior a conversa com {BOTECO.owner}.</div>
          <div className="row wrap mt" style={{ gap: 8 }}>
            <button className="btn primary" onClick={() => run((s) => payTab(s))}>Pagar tudo ({brl(b.tab)})</button>
            {b.tab > 40 && <button className="btn" onClick={() => run((s) => payTab(s, 40))}>Pagar R$ 40</button>}
          </div>
        </Card>
      )}

      <Card title="Mesa para o jogo" icon="📺" aside={<span className="tiny muted">{reservas.length ? `${reservas.length} reservada(s)` : 'ver com a galera'}</span>}>
        {!fixtures.length && <p className="small muted">Sem jogos do seu time por perto.</p>}
        <div className="list">
          {fixtures.map((f) => {
            const r = reservationFor(g, f.id);
            return (
              <div key={f.id} className="row" style={{ gap: 8, alignItems: 'center' }}>
                <div className="grow">
                  <div className="small bold">{clubById(f.home).short} x {clubById(f.away).short}</div>
                  <div className="tiny muted">{fmtDateTime(f.kickoff)}{f.broadcast[0] ? ` • ${f.broadcast[0]}` : ''}{r ? ` • ${r.status === 'presente' ? 'você está lá' : `reservada com ${r.friendIds.length} ${r.friendIds.length === 1 ? 'pessoa' : 'pessoas'}`}` : ''}</div>
                </div>
                {r?.status === 'ativa' ? <button className="btn" onClick={() => run((s) => cancelReservation(s, r.id))}>Cancelar</button>
                  : !r && <button className="btn primary" onClick={() => setReserving(f.id)}>Reservar</button>}
              </div>
            );
          })}
        </div>
        <Tip className="tiny muted mt">Esteja em casa 45 min antes do apito (fora do trabalho). Furar a mesa custa freguesia.{lvl.min < LEVELS[2].min ? ' Até virar freguês há consumo mínimo de R$ 25 por pessoa.' : ''}</Tip>
      </Card>

      <Card title="Ir agora" icon="🍻" aside={<span className="tiny muted">preços simulados</span>}>
        {why && <Notice tone="warn">{why}</Notice>}
        {(['bebida', 'petisco', 'refeicao'] as MenuKind[]).map((k) => (
          <div key={k} className="mt">
            <div className="tiny muted" style={{ marginBottom: 6 }}>{KIND_LABEL[k]}</div>
            <div className="bt-menu">
              {MENU.filter((m) => m.kind === k).map((m) => {
                const n = order[m.id] ?? 0;
                return (
                  <div key={m.id} className={`bt-item ${n ? 'on' : ''}`}>
                    <span className="bt-emoji">{m.emoji}</span>
                    <div>
                      <div className="bt-name">{m.name}</div>
                      <div className="tiny muted">{brl(itemPrice(g, m.id), true)}{m.units ? ' • álcool' : ''}</div>
                    </div>
                    <div className="bt-qty">
                      {n > 0 && <button onClick={() => bump(m.id, -1)} aria-label={`Menos ${m.name}`}>−</button>}
                      {n > 0 && <b>{n}</b>}
                      <button onClick={() => bump(m.id, 1)} aria-label={`Mais ${m.name}`}>+</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <div className="mt">
          <div className="tiny muted" style={{ marginBottom: 6 }}>Quem vai junto</div>
          <PeoplePicker value={ids} onChange={setIds} />
        </div>
        <div className="row wrap mt" style={{ gap: 10 }}>
          <Seg options={[{ id: 'agora', label: 'Pagar agora' }, { id: 'fiado', label: 'Anotar no fiado' }]} value={how} onChange={setHow} />
          {ids.length > 0 && <Seg options={[{ id: 'eu', label: 'Eu pago tudo' }, { id: 'racha', label: 'Rachar a conta' }]} value={split ? 'racha' : 'eu'} onChange={(v) => setSplit(v === 'racha')} />}
        </div>
        <div className="bt-total mt">
          <div className="small">Mesa {brl(q.total, true)}{q.saideira > 0 ? ` (saideira −${brl(q.saideira, true)})` : ''}{split && q.heads > 1 ? ` • sua parte ${brl(q.mine, true)}` : ''}</div>
          <button className="btn primary" disabled={!!why || q.qty === 0} onClick={() => { if (run((s) => visitBoteco(s, order, ids, how, split))) setOrder({}); }}>Ir ao boteco</button>
        </div>
      </Card>

      <Card title="Histórico do balcão" icon="📒" aside={<span className="tiny muted">{b.roundsWon} rodadas ganhas • {b.roundsPaid} pagas</span>}>
        {!b.log.length ? <p className="small muted">Nada ainda. Sente numa mesa e peça a primeira.</p> : (
          <div className="bt-log">{b.log.slice(0, 8).map((l, i) => <div key={i}>{l.emoji} <span className="muted">{fmtDateTime(l.t)}</span> • {l.text}</div>)}</div>
        )}
      </Card>

      {reserving && <ReserveModal fixtureId={reserving} onClose={() => setReserving(null)} />}
    </div>
  );
}

function ReserveModal({ fixtureId, onClose }: { fixtureId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [ids, setIds] = useState<string[]>([]);
  const f = g.league.fixtures.find((x) => x.id === fixtureId)!;
  return (
    <Modal title={`Mesa no ${BOTECO.short}`} onClose={onClose}>
      <p className="small muted">{clubById(f.home).name} x {clubById(f.away).name} • {fmtDateTime(f.kickoff)}. Sem custo para reservar: o consumo é cobrado no apito final.</p>
      <PeoplePicker value={ids} onChange={setIds} />
      <button className="btn primary block mt" onClick={() => { if (run((s) => reserveTable(s, fixtureId, ids))) onClose(); }}>Reservar mesa</button>
    </Modal>
  );
}
