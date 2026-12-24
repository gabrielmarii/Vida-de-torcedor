import { TicketStub } from '../components/TicketStub';
import { Tip } from '../tips';
import { useState } from 'react';
import { ShoppingBag, Trophy } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { SHOP } from '../../data/lifestyle';
import { clubById } from '../../data/clubs';
import { shopPrice } from '../../engine/socio';
import { buyItem, roomCapacity, roomScore, toggleDisplay } from '../../engine/actions';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import type { PayMethod } from '../../engine/finance';
import type { OwnedItem } from '../../engine/types';
import { ShirtShop } from './Shirts';
import { Vitrine } from './Vitrine';
import { Card, Empty, Modal, PayPicker, Seg, Stat, Tabs } from '../components/ui';

type Sub = 'loja' | 'camisas' | 'vitrine' | 'colecao' | 'quarto';
const CAT_EMOJI: Record<OwnedItem['category'], string> = { camisa: '👕', cachecol: '🧣', bola: '⚽', autografo: '✍️', foto: '📸', ingresso: '🎟️', oficial: '🏷️', historico: '📜', casa: '🏠', eletronico: '📺', lembranca: '🧲' };

export function ShopScreen() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'loja');
  return (
    <div className="stack">
      <h2 className="page-title">Compras e coleção</h2>
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'loja', label: 'Loja' }, { id: 'camisas', label: '👕 Camisas' }, { id: 'vitrine', label: '🗄️ Vitrine' }, { id: 'colecao', label: 'Coleção' }, { id: 'quarto', label: 'Quarto temático' }]} />
      {sub === 'loja' && <Store />}
      {sub === 'camisas' && <ShirtShop />}
      {sub === 'vitrine' && <Vitrine />}
      {sub === 'colecao' && <Collection />}
      {sub === 'quarto' && <Room />}
    </div>
  );
}

function Store() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [filter, setFilter] = useState<'clube' | 'casa'>('clube');
  const [pick, setPick] = useState<string | null>(null);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const club = clubById(g.character.clubId);
  const items = SHOP.filter((i) => (filter === 'clube' ? i.clubItem : !i.clubItem));
  const it = SHOP.find((x) => x.id === pick);
  return (
    <div className="stack">
      <Seg value={filter} onChange={setFilter} options={[{ id: 'clube', label: `Loja do ${club.short}` }, { id: 'casa', label: 'Casa, eletrônicos e pessoais' }]} />
      <div className="grid auto">
        {items.map((i) => {
          const owned = g.inventory.filter((x) => x.itemId === i.id).length;
          return (
            <div key={i.id} className="card flat">
              <div className="row"><span style={{ fontSize: 32 }}>{i.emoji}</span><div className="grow"><div className="bold small">{i.name}</div><div className="tiny muted">{i.desc}</div></div></div>
              <div className="row between mt"><b className="gold">{brl(shopPrice(g, i.price, i.clubItem))}{shopPrice(g, i.price, i.clubItem) < i.price && <span className="tiny muted" style={{ textDecoration: 'line-through', marginLeft: 6 }}>{brl(i.price)}</span>}</b>{owned > 0 && <span className="chip tiny">tem {owned}</span>}<button className="btn sm primary" onClick={() => setPick(i.id)}>Comprar</button></div>
            </div>
          );
        })}
      </div>
      <Tip className="tiny dim">Produtos e preços simulados. Itens do clube aumentam paixão e reputação e vão para a sua coleção.</Tip>
      {it && (
        <Modal title={`${it.emoji} ${it.name}`} onClose={() => setPick(null)}>
          <p className="small muted">{it.desc}</p>
          {shopPrice(g, it.price, it.clubItem) < it.price && <p className="tiny gold">💳 Desconto de sócio aplicado.</p>}
          <PayPicker value={pay} onChange={setPay} amount={shopPrice(g, it.price, it.clubItem)} />
          <button className="btn primary block mt" onClick={() => { if (run((s) => buyItem(s, it.id, pay))) setPick(null); }}>Pagar {brl(shopPrice(g, it.price, it.clubItem))}</button>
        </Modal>
      )}
    </div>
  );
}

function Collection() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [cat, setCat] = useState<'todos' | OwnedItem['category']>('todos');
  const list = g.inventory.filter((i) => cat === 'todos' || i.category === cat).slice().reverse();
  const cats = Array.from(new Set(g.inventory.map((i) => i.category)));
  return (
    <Card title="Minha coleção" icon={<Trophy size={20} />} aside={`${g.inventory.length} itens`}>
      <div className="row wrap mb">
        <button className={`chip ${cat === 'todos' ? 'on' : ''}`} onClick={() => setCat('todos')}>Todos</button>
        {cats.map((c) => <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{CAT_EMOJI[c]} {c === 'lembranca' ? 'lembranças' : c}</button>)}
      </div>
      {list.length === 0 && <Empty>Compre camisas, vá ao estádio (ingressos, fotos e autógrafos) e conquiste títulos para encher a coleção.</Empty>}
      <div className="list" style={{ gap: 14 }}>
        {list.map((i) => i.stub ? (
          <TicketStub key={i.id} stub={i.stub}>
            <span className="tiny muted grow">Ingresso de lembrança • {fmtDate(i.acquiredAt)}</span>
            <button className={`btn sm ${i.displayed ? 'active' : ''}`} onClick={() => run((s) => toggleDisplay(s, i.id))}>{i.displayed ? 'Exposto' : 'Expor'}</button>
          </TicketStub>
        ) : (
          <div key={i.id} className="list-item">
            <span style={{ fontSize: 24 }}>{CAT_EMOJI[i.category]}</span>
            <div className="grow" style={{ minWidth: 0 }}><div className="small bold ellipsis">{i.name}</div><div className="tiny muted ellipsis">{i.note} • {fmtDate(i.acquiredAt)}</div></div>
            <button className={`btn sm ${i.displayed ? 'active' : ''}`} onClick={() => run((s) => toggleDisplay(s, i.id))}>{i.displayed ? 'Exposto' : 'Expor'}</button>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Room() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const shown = g.inventory.filter((i) => i.displayed);
  const cap = roomCapacity(g);
  const score = roomScore(g);
  const achievements = Object.keys(g.achievements).length;
  return (
    <div className="stack">
      <div className="grid g3">
        <Stat label="Itens expostos" value={`${shown.length}/${cap}`} />
        <Stat label="Pontuação do quarto" value={score} tone="gold" />
        <Stat label="Conquistas" value={achievements} />
      </div>
      <Card title={`Quarto do ${g.character.firstName}`} icon={<ShoppingBag size={20} />}>
        {shown.length === 0 ? <Empty>Seu quarto está vazio. Exponha itens da coleção.</Empty> : (
          <div className="room">
            {shown.slice(0, cap).map((i) => (
              <div key={i.id} className="item" title={i.note}><div><div className="e">{CAT_EMOJI[i.category]}</div><div className="ellipsis" style={{ maxWidth: 80 }}>{i.name.replace(/ — .*/, '')}</div></div></div>
            ))}
          </div>
        )}
        <div className="row wrap mt"><button className="btn sm" onClick={() => go('compras', 'colecao')}>Organizar coleção</button><button className="btn sm" onClick={() => go('perfil')}>Ver conquistas</button></div>
      </Card>
    </div>
  );
}
