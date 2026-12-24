import { useState } from 'react';
import { Tip } from '../tips';
import { BadgeCheck, Gift } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { CHECKIN_PTS, SOCIO_PLANS, SOCIO_REWARDS, SUSPEND_AFTER, TICKET_OFF_CAP, cancelSocio, changeSocioPlan, joinSocio, planPrice, redeemReward as redeem, socioStatus } from '../../engine/socio';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import type { PayMethod } from '../../engine/finance';
import type { SocioPlanId } from '../../engine/types';
import { Card, Modal, Notice, PayPicker, SimTag, Stat } from '../components/ui';
import { SocioCard } from '../components/SocioCard';

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function SocioScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [join, setJoin] = useState<SocioPlanId | null>(null);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [confirmCancel, setConfirmCancel] = useState(false);
  const club = clubById(g.character.clubId);
  const m = g.socio;
  const status = socioStatus(g);
  const lateBill = g.finance.bills.find((b) => b.kind === 'socio' && !b.paid && b.overdueDays > 0);
  const inCity = !g.location.transit && g.location.cityId === club.cityId;
  return (
    <div className="stack">
      {m ? (
        <>
          <div className="row wrap" style={{ gap: 16, alignItems: 'flex-start' }}>
            <SocioCard g={g} />
            <div className="grid g2 grow" style={{ minWidth: 220 }}>
              <Stat label="Pontos" value={m.points} tone="gold" />
              <Stat label="Check-ins" value={m.checkins} sub={`+${CHECKIN_PTS} pts por jogo em casa`} />
              <Stat label="Mensalidade" value={brl(planPrice(g, m.plan))} sub="conta todo dia 10" />
              <Stat label="Sócio desde" value={fmtDate(m.since)} />
            </div>
          </div>
          {status === 'suspenso' && <Notice tone="bad">Benefícios suspensos: mensalidade atrasada há {SUSPEND_AFTER}+ dias. Pague em Finanças › Contas.</Notice>}
          {status === 'ativo' && lateBill && <Notice tone="warn">Mensalidade atrasada. Com {SUSPEND_AFTER} dias de atraso os benefícios são suspensos.</Notice>}
          <Card title="Resgatar com pontos" icon={<Gift size={20} />} aside={`${m.points} pts`}>
            {!inCity && <p className="tiny muted">As experiências acontecem em {cityById(club.cityId).name}. Viaje até lá para resgatar.</p>}
            <div className="grid auto-sm">
              {SOCIO_REWARDS.map((r) => (
                <div key={r.id} className="tile">
                  <div style={{ fontSize: 28 }}>{r.emoji}</div>
                  <div className="bold small">{r.name}</div>
                  <div className="tiny muted">{r.desc} • {r.minutes >= 60 ? `${r.minutes / 60}h` : `${r.minutes} min`}</div>
                  <button className="btn sm primary mt" disabled={m.points < r.cost || !inCity || status !== 'ativo'} onClick={() => run((s) => redeem(s, r.id))}>{r.cost} pontos</button>
                </div>
              ))}
            </div>
            {m.redeemed.length > 0 && <p className="tiny dim">Já resgatado: {m.redeemed.map((x) => `${SOCIO_REWARDS.find((r) => r.id === x.id)?.emoji} ${fmtDate(x.t)}`).join(' • ')}</p>}
          </Card>
        </>
      ) : (
        <Card title={`Sócio-torcedor ${club.name}`} icon={<BadgeCheck size={20} />} aside={<SimTag>planos simulados</SimTag>}>
          <Tip className="small muted" style={{ marginTop: 0 }}>Apoie o clube todo mês e ganhe desconto no ingresso, pré-venda, desconto na loja e nas viagens para jogos, pontos e experiências exclusivas.</Tip>
        </Card>
      )}
      <Card title={m ? 'Trocar de plano' : 'Escolha seu plano'}>
        <div className="grid g3 collapse">
          {SOCIO_PLANS.map((p) => (
            <div key={p.id} className={`plan-card ${m?.plan === p.id ? 'on' : ''}`} style={{ ['--plan' as string]: p.color }}>
              <div className="row between"><b style={{ color: p.color }}>{p.name}</b><b className="gold">{brl(planPrice(g, p.id))}<span className="tiny muted">/mês</span></b></div>
              <ul>
                <li>{p.ticketOff >= 1 ? 'Seu ingresso grátis' : `${pct(p.ticketOff)} off no seu ingresso`} em casa (até {brl(TICKET_OFF_CAP)})</li>
                <li>Pré-venda {p.presaleDays} dias antes do público</li>
                <li>{pct(p.shopOff)} off na loja do clube</li>
                <li>{p.travelOff ? `${pct(p.travelOff)} off em passagens, caravanas e hospedagem para jogos (+20% de milhas)` : 'Sem desconto em viagens'}</li>
                <li>{p.monthPts} pontos por mês</li>
              </ul>
              {m ? (
                m.plan === p.id ? <span className="chip good">plano atual</span> : <button className="btn sm" onClick={() => run((s) => changeSocioPlan(s, p.id))}>Mudar para {p.name}</button>
              ) : <button className="btn sm primary" onClick={() => setJoin(p.id)}>Quero ser {p.name}</button>}
            </div>
          ))}
        </div>
        {m && (confirmCancel ? (
          <div className="row wrap mt"><span className="small">Cancelar perde os {m.points} pontos.</span><button className="btn danger sm" onClick={() => { run((s) => cancelSocio(s)); setConfirmCancel(false); }}>Cancelar plano</button><button className="btn sm" onClick={() => setConfirmCancel(false)}>Voltar</button></div>
        ) : <button className="btn sm danger mt" onClick={() => setConfirmCancel(true)}>Cancelar sócio</button>)}
        <Tip className="tiny dim">O desconto vale para o ingresso do titular nos jogos em casa; acompanhantes pagam o preço normal. Valores e benefícios simulados.</Tip>
      </Card>
      {join && (
        <Modal title={`Plano ${SOCIO_PLANS.find((p) => p.id === join)!.name}`} onClose={() => setJoin(null)}>
          <p className="small muted">A adesão cobra a 1ª mensalidade agora. As próximas chegam como conta no dia 1º, com vencimento no dia 10.</p>
          <PayPicker value={pay} onChange={setPay} amount={planPrice(g, join)} />
          <button className="btn primary block mt" onClick={() => { if (run((s) => joinSocio(s, join, pay))) setJoin(null); }}>Assinar por {brl(planPrice(g, join))}/mês</button>
        </Modal>
      )}
    </div>
  );
}
