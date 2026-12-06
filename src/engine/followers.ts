// Seguidores comprados: atalho para inflar o perfil na Fotorcida, com consequências.
// Os seguidores comprados contam no número do perfil (destravam publi e monetização),
// mas quase não curtem: o engajamento cai, os anúncios pagam pelo público real e as
// marcas desconfiam. Cada compra aumenta a "suspeita"; a plataforma faz limpezas,
// limita o alcance, suspende a conta e, no pior caso, o perfil é desmascarado em público.
// Vendedores e preços são fictícios (simulação).
import { clubById, isRival } from '../data/clubs';
import { charge, type PayMethod } from './finance';
import { addNews } from './league';
import { recordMemory, clubHue } from './memories';
import { isFamily, shortName } from './people';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { doTimedAction } from './sim';
import { DAY, dateParts, fmtDate } from './time';
import type { BoostOrder, BoostState, BoostTier, GameState, Post } from './types';
import { R, brl, clamp, notify, uid } from './util';

type Res = { ok: boolean; msg: string };
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export interface BoostTierDef {
  id: BoostTier;
  name: string;
  seller: string;
  emoji: string;
  /** preço por mil seguidores */
  perMil: number;
  /** quanto cada seguidor comprado vale em engajamento (seguidor real = 1) */
  engage: number;
  /** peso na suspeita */
  heat: number;
  /** fração que some sozinha por dia */
  drop: number;
  /** dias de entrega (0 = na hora) */
  days: number;
  /** chance de o site ser golpe */
  scam: number;
  desc: string;
}

export const BOOST_TIERS: BoostTierDef[] = [
  { id: 'robo', name: 'Seguidores robô', seller: 'RoboFã Express', emoji: '🤖', perMil: 9, engage: 0, heat: 1, drop: 0.012, days: 0, scam: 0.08, desc: 'Baratíssimo e na hora. Perfis sem foto, nomes estranhos, zero curtida. Somem com o tempo.' },
  { id: 'nacional', name: 'Perfis nacionais', seller: 'Torcida Turbo', emoji: '🇧🇷', perMil: 39, engage: 0.12, heat: 0.55, drop: 0.005, days: 1, scam: 0.03, desc: 'Contas brasileiras de "fazenda": parecem reais, curtem pouco. Entrega em 1 dia.' },
  { id: 'premium', name: 'Engajamento premium', seller: 'Engaja+ Pro', emoji: '💎', perMil: 119, engage: 0.35, heat: 0.25, drop: 0.002, days: 5, scam: 0, desc: 'Contas ativas que curtem de vez em quando. Entrega gradual em 5 dias, mais difícil de pegar.' },
];

export const BOOST_SIZES = [500, 1000, 5000, 10000, 50000];

export const tierById = (id: BoostTier) => BOOST_TIERS.find((t) => t.id === id)!;

/** Preço do pacote: desconto progressivo nos maiores. */
export function boostPrice(tier: BoostTier, amount: number) {
  const disc = amount >= 50000 ? 0.75 : amount >= 10000 ? 0.85 : amount >= 5000 ? 0.9 : 1;
  return Math.max(5, Math.round(tierById(tier).perMil * (amount / 1000) * disc * 100) / 100);
}

const emptyBoost = (): BoostState => ({ fake: { robo: 0, nacional: 0, premium: 0 }, orders: [], heat: 0, strikes: 0, spent: 0, bought: 0, exposures: 0 });

/** Garante o estado em saves antigos. */
export function ensureBoost(s: GameState): BoostState {
  const ph = ensurePhone(s);
  if (!ph.boost) ph.boost = emptyBoost();
  return ph.boost;
}

// ---------- Leituras (não mutam; servem para a UI) ----------

const boostOf = (s: GameState): BoostState => s.phone?.boost ?? emptyBoost();

export const fakeTotal = (s: GameState) => {
  const f = boostOf(s).fake;
  return f.robo + f.nacional + f.premium;
};

export const realFollowers = (s: GameState) => Math.max(0, (s.phone?.followers ?? 0) - fakeTotal(s));

/** Público que de fato vê e curte: reais + uma fração dos comprados. */
export function audience(s: GameState) {
  const f = boostOf(s).fake;
  return Math.round(realFollowers(s) + f.nacional * tierById('nacional').engage + f.premium * tierById('premium').engage);
}

/** Qualidade da audiência (0-1): público ativo / seguidores no perfil. */
export function audienceQuality(s: GameState) {
  const total = s.phone?.followers ?? 0;
  return total <= 0 ? 1 : clamp(audience(s) / total, 0, 1);
}

/** Taxa de engajamento média dos últimos posts (curtidas / seguidores, em %). */
export function engagementRate(s: GameState) {
  const posts = (s.phone?.posts ?? []).slice(0, 6);
  const total = s.phone?.followers ?? 0;
  if (!posts.length || total <= 0) return Math.round(audienceQuality(s) * 8 * 10) / 10;
  const avg = posts.reduce((a, p) => a + p.likes, 0) / posts.length;
  return Math.round((avg / total) * 1000) / 10;
}

export const fakeShare = (s: GameState) => {
  const total = s.phone?.followers ?? 0;
  return total <= 0 ? 0 : clamp(fakeTotal(s) / total, 0, 1);
};

export const isShadowbanned = (s: GameState) => (boostOf(s).shadowbanUntil ?? 0) > s.now;
export const isSuspended = (s: GameState) => (boostOf(s).suspendedUntil ?? 0) > s.now;
export const sponsorBanned = (s: GameState) => (boostOf(s).sponsorBanUntil ?? 0) > s.now;
export const monetBanned = (s: GameState) => (boostOf(s).monetBanUntil ?? 0) > s.now;

export function heatLabel(heat: number) {
  if (heat < 15) return { label: 'Tranquilo', tone: 'good' as const };
  if (heat < 40) return { label: 'Desconfiança', tone: undefined };
  if (heat < 70) return { label: 'Na mira', tone: 'bad' as const };
  return { label: 'Prestes a cair', tone: 'bad' as const };
}

/** Suspeita que uma compra geraria (para avisar antes de comprar). */
export function heatFor(s: GameState, tier: BoostTier, amount: number) {
  const base = Math.max(150, realFollowers(s));
  const def = tierById(tier);
  return Math.min(70, Math.round(def.heat * 18 * Math.sqrt(amount / base) * (def.days === 0 ? 1.15 : 1)));
}

// ---------- Compra ----------

function addFake(s: GameState, tier: BoostTier, n: number) {
  const b = ensureBoost(s);
  b.fake[tier] += n;
  s.phone.followers += n;
}

function removeFake(s: GameState, tier: BoostTier, n: number) {
  const b = ensureBoost(s);
  n = Math.min(b.fake[tier], Math.max(0, Math.round(n)));
  b.fake[tier] -= n;
  s.phone.followers = Math.max(0, s.phone.followers - n);
  return n;
}

export function buyFollowers(s: GameState, tier: BoostTier, amount: number, method: PayMethod = { type: 'saldo' }): Res {
  const b = ensureBoost(s);
  const def = tierById(tier);
  if (!BOOST_SIZES.includes(amount)) return fail('Pacote inválido.');
  if (isSuspended(s)) return fail(`Sua conta está suspensa até ${fmtDate(b.suspendedUntil!)}. Não dá para receber seguidores.`);
  const price = boostPrice(tier, amount);
  const pay = charge(s, price, 'outros', `${def.seller.toUpperCase()} — ${amount.toLocaleString('pt-BR')} seguidores`, method);
  if (!pay.ok) return fail(pay.error ?? 'Pagamento recusado.');
  const r = R(s);
  b.spent += price;
  const order: BoostOrder = { id: uid(s, 'bo'), t: s.now, tier, seller: def.seller, amount, price, delivered: 0, until: s.now + def.days * DAY, status: 'entregando' };
  b.orders.unshift(order);
  if (b.orders.length > 25) b.orders.length = 25;
  // golpe: o site some com o dinheiro (ou entrega só uma parte)
  if (r.chance(def.scam)) {
    s.needs.stress = clamp(s.needs.stress + 6);
    s.needs.happiness = clamp(s.needs.happiness - 4);
    if (r.chance(0.5)) {
      order.status = 'golpe';
      notify(s, 'Caiu no golpe 🚩', `O site da ${def.seller} saiu do ar com seus ${brl(price)}. Não dá para reclamar: comprar seguidor é contra as regras da Fotorcida.`, 'perigo');
      return ok(`Pagamento feito... e o site sumiu. Golpe de ${brl(price)}.`);
    }
    const part = Math.round(amount * (0.2 + r.next() * 0.2));
    order.status = 'parcial';
    order.delivered = part;
    addFake(s, tier, part);
    b.bought += part;
    b.heat = clamp(b.heat + heatFor(s, tier, part));
    notify(s, 'Entrega incompleta 🚩', `A ${def.seller} entregou só ${part.toLocaleString('pt-BR')} de ${amount.toLocaleString('pt-BR')} seguidores e parou de responder.`, 'alerta');
    return ok(`Só chegaram ${part.toLocaleString('pt-BR')} seguidores. O vendedor sumiu.`);
  }
  if (def.days === 0) {
    b.heat = clamp(b.heat + heatFor(s, tier, amount));
    deliver(s, order, amount);
    return ok(`+${amount.toLocaleString('pt-BR')} seguidores em minutos (${brl(price)}). O engajamento não acompanha...`);
  }
  return ok(`Pedido feito (${brl(price)}). ${amount.toLocaleString('pt-BR')} seguidores chegam ${def.days === 1 ? 'até amanhã' : `aos poucos em ${def.days} dias`}.`);
}

function deliver(s: GameState, o: BoostOrder, n: number) {
  const b = ensureBoost(s);
  n = Math.min(n, o.amount - o.delivered);
  if (n <= 0) return;
  addFake(s, o.tier, n);
  o.delivered += n;
  b.bought += n;
  if (o.delivered >= o.amount) o.status = 'entregue';
}

/** Faxina: remove os perfis falsos que dá para identificar. Leva 1 hora e derruba a suspeita. */
export function cleanFakeFollowers(s: GameState): Res {
  const b = ensureBoost(s);
  if (fakeTotal(s) === 0) return fail('Não há seguidores comprados no seu perfil.');
  const gone = removeFake(s, 'robo', b.fake.robo) + removeFake(s, 'nacional', b.fake.nacional * 0.85) + removeFake(s, 'premium', b.fake.premium * 0.4);
  for (const o of b.orders) if (o.status === 'entregando') o.status = 'parcial';
  b.heat = clamp(b.heat - 35);
  doTimedAction(s, 'redes', '🧹 Faxina nos seguidores', 60);
  s.needs.happiness = clamp(s.needs.happiness - 2);
  return ok(`Faxina feita: ${gone.toLocaleString('pt-BR')} perfis falsos removidos. Agora o engajamento é mais honesto.`);
}

// ---------- Efeitos nos posts ----------

const BOT_COMMENTS = ['Nice pic 🔥🔥🔥', 'Follow back? 💯', 'Top demais amigo, chama no direct 💸', '😍😍😍😍', 'Wow amazing!!', 'Ganhe 10 mil seguidores, link na bio 🚀', '👍'];

/** Ajusta curtidas e seguidores ganhos de um post conforme os comprados, a limitação de alcance e a desconfiança. */
export function boostOnPost(s: GameState, post: Pick<Post, 'likes' | 'followersGained' | 'comments'>) {
  const b = s.phone.boost;
  if (!b) return;
  const r = R(s);
  if (isShadowbanned(s)) {
    post.likes = Math.max(1, Math.round(post.likes * 0.3));
    post.followersGained = Math.min(post.followersGained, Math.round(post.followersGained * 0.2));
  }
  const share = fakeShare(s);
  if (b.fake.robo > 0 && r.chance(clamp(b.fake.robo / Math.max(1, s.phone.followers) * 1.5, 0.1, 0.9))) {
    post.comments.push({ who: `@${r.pick(['fan', 'br', 'user', 'top', 'gol'])}_${r.int(1000, 99999)}`, text: r.pick(BOT_COMMENTS) });
  }
  if (share > 0.3) {
    const friend = s.people.find((p) => (p.role === 'amigo' || isRival(p.clubId, s.character.clubId)) && p.affinity >= 30);
    if (friend && r.chance(0.35)) {
      post.comments.push({ who: shortName(friend), text: r.pick(['De onde saiu esse tanto de seguidor? 👀', 'Kkkk 20 mil seguidores e 40 curtidas 🤖', 'Virou influencer da noite pro dia, hein 🤔']), personId: friend.id });
      b.heat = clamp(b.heat + 3);
    } else if (r.chance(share * 0.4)) {
      post.comments.push({ who: `@fiscal_de_engajamento`, text: `Engajamento de ${((post.likes / Math.max(1, s.phone.followers)) * 100).toFixed(1).replace('.', ',')}%... 🤖🤖` });
      b.heat = clamp(b.heat + 4);
    }
  }
}

// ---------- Ciclo diário ----------

export function followersDaily(s: GameState) {
  const b = ensureBoost(s);
  const r = R(s);
  // entregas graduais
  for (const o of b.orders) {
    if (o.status !== 'entregando') continue;
    const def = tierById(o.tier);
    const days = Math.max(1, def.days);
    const n = s.now >= o.until ? o.amount - o.delivered : Math.ceil(o.amount / days);
    b.heat = clamp(b.heat + heatFor(s, o.tier, n));
    deliver(s, o, n);
    if ((o.status as BoostOrder['status']) === 'entregue') notify(s, 'Seguidores entregues 📈', `${o.amount.toLocaleString('pt-BR')} seguidores da ${o.seller} já estão no seu perfil.`, 'social');
  }
  // comprados somem aos poucos (contas desativadas)
  for (const t of BOOST_TIERS) if (b.fake[t.id] > 0) removeFake(s, t.id, Math.max(1, b.fake[t.id] * t.drop * (0.6 + r.next() * 0.8)));
  // suspeita: esfria com o tempo, mas um perfil muito inflado chama atenção
  const share = fakeShare(s);
  b.heat = clamp(b.heat - 1.5 + (share > 0.5 ? 1 : share > 0.3 ? 0.5 : 0));
  // limpeza geral da plataforma (dia 15)
  const { d } = dateParts(s.now);
  if (d === 15 && b.fake.robo > 0 && r.chance(0.35)) {
    const gone = removeFake(s, 'robo', b.fake.robo * (0.3 + r.next() * 0.3)) + removeFake(s, 'nacional', b.fake.nacional * 0.1);
    notify(s, 'Limpeza na Fotorcida 🧹', `A plataforma apagou contas falsas: você perdeu ${gone.toLocaleString('pt-BR')} seguidores.`, 'alerta');
  }
  // detecção pela plataforma (durante a punição ela só observa)
  if (fakeTotal(s) > 0 && !isShadowbanned(s) && !isSuspended(s)) {
    const p = Math.pow(b.heat / 100, 1.5) * 0.12 * (0.4 + share * 0.6);
    if (r.chance(p)) strike(s);
    else if (share > 0.5 && s.phone.followers >= 2000 && r.chance(0.012) && (!b.exposedAt || s.now - b.exposedAt > 90 * DAY)) expose(s, 'fiscal');
  }
  // marcos do perfil
  const f = s.phone.followers;
  for (const [n, label] of [[1000, '1 mil'], [10000, '10 mil'], [100000, '100 mil']] as const) {
    if (f < n) continue;
    const pct = Math.round(fakeShare(s) * 100);
    recordMemory(s, {
      key: `seguidores-${n}`, category: 'redes', title: `${label} seguidores na Fotorcida`, desc: pct >= 30 ? `Chegou a ${label}, mas boa parte não era gente de verdade.` : `Seu perfil de torcedor chegou a ${label} seguidores.`,
      place: '', art: pct >= 30 ? '🤖' : '📈', hue: clubHue(s),
      details: [{ label: 'Seguidores', value: f.toLocaleString('pt-BR') }, { label: 'Comprados', value: `${pct}%` }, { label: 'Engajamento', value: `${engagementRate(s).toFixed(1).replace('.', ',')}%` }],
    });
  }
}

/** A plataforma pegou a compra: punição escalonada. */
export function strike(s: GameState) {
  const b = ensureBoost(s);
  b.strikes += 1;
  const n = b.strikes;
  if (n === 1) {
    const gone = removeFake(s, 'robo', b.fake.robo * 0.85) + removeFake(s, 'nacional', b.fake.nacional * 0.4) + removeFake(s, 'premium', b.fake.premium * 0.1);
    b.shadowbanUntil = s.now + 7 * DAY;
    b.heat = clamp(b.heat - 25);
    s.needs.stress = clamp(s.needs.stress + 8);
    notify(s, 'Fotorcida: atividade suspeita ⚠️', `Detectamos seguidores falsos. ${gone.toLocaleString('pt-BR')} contas removidas e seu alcance fica limitado por 7 dias.`, 'perigo');
    return;
  }
  if (n === 2) {
    const gone = removeFake(s, 'robo', b.fake.robo) + removeFake(s, 'nacional', b.fake.nacional * 0.7) + removeFake(s, 'premium', b.fake.premium * 0.3);
    b.shadowbanUntil = s.now + 15 * DAY;
    b.heat = clamp(b.heat - 30);
    notify(s, 'Fotorcida: segunda advertência ⛔', `Mais ${gone.toLocaleString('pt-BR')} contas falsas removidas e alcance limitado por 15 dias. Na próxima, a conta é suspensa.`, 'perigo');
    if (!b.exposedAt || s.now - b.exposedAt > 60 * DAY) expose(s, 'plataforma');
    return;
  }
  const gone = removeFake(s, 'robo', b.fake.robo) + removeFake(s, 'nacional', b.fake.nacional) + removeFake(s, 'premium', b.fake.premium);
  b.suspendedUntil = s.now + 10 * DAY;
  b.shadowbanUntil = s.now + 30 * DAY;
  b.heat = 10;
  for (const o of b.orders) if (o.status === 'entregando') o.status = 'parcial';
  if (s.income) s.income.monetized = false;
  b.monetBanUntil = Math.max(b.monetBanUntil ?? 0, s.now + 60 * DAY);
  notify(s, 'Conta suspensa 🚫', `A Fotorcida suspendeu seu perfil por 10 dias e apagou ${gone.toLocaleString('pt-BR')} seguidores falsos. Monetização bloqueada por 60 dias.`, 'perigo');
  if (!b.exposedAt || s.now - b.exposedAt > 60 * DAY) expose(s, 'plataforma');
}

/** O perfil é desmascarado em público: notícia, vergonha e prejuízo com as marcas. */
export function expose(s: GameState, by: 'fiscal' | 'plataforma') {
  const b = ensureBoost(s);
  const r = R(s);
  const club = clubById(s.character.clubId);
  const name = `${s.character.firstName} ${s.character.lastName}`;
  const fem = s.character.gender === 'f';
  // a mesma história não vira notícia de novo em poucos dias
  if (b.exposedAt && s.now - b.exposedAt < 30 * DAY) return;
  b.exposedAt = s.now;
  b.exposures += 1;
  b.heat = clamp(b.heat - 20);
  b.sponsorBanUntil = Math.max(b.sponsorBanUntil ?? 0, s.now + 60 * DAY);
  b.monetBanUntil = Math.max(b.monetBanUntil ?? 0, s.now + 30 * DAY);
  if (s.income) s.income.monetized = false;
  s.fan.reputation = clamp(s.fan.reputation - 12);
  s.needs.happiness = clamp(s.needs.happiness - 10);
  s.needs.stress = clamp(s.needs.stress + 15);
  const pct = Math.round(Math.max(fakeShare(s), 0.3) * 100);
  addNews(
    s, null,
    `Torcedor${fem ? 'a' : ''} do ${club.short} é flagrad${fem ? 'a' : 'o'} com seguidores comprados`,
    by === 'fiscal'
      ? `Um perfil que caça contas infladas apontou que cerca de ${pct}% dos seguidores de ${name} são robôs. Os prints viralizaram entre a torcida.`
      : `A Fotorcida puniu o perfil de ${name} por seguidores falsos. Marcas suspenderam parcerias.`,
    'geral',
  );
  s.league.news[0].personal = true;
  // marcas: propostas canceladas e devolução de publi recente
  const inc = s.income;
  if (inc) {
    for (const d of inc.deals) if (d.status === 'oferta') d.status = 'perdida';
    const last = inc.log.find((e) => e.source === 'redes' && e.desc.startsWith('Publi') && s.now - e.t < 30 * DAY);
    if (last) {
      const fine = Math.round(last.value * 0.5);
      const paid = charge(s, fine, 'outros', `Multa contratual — ${last.desc}`).ok || charge(s, fine, 'outros', `Multa contratual — ${last.desc}`, { type: 'credito', installments: 1 }).ok;
      if (paid) notify(s, 'Multa da marca 💸', `${last.desc.replace('Publi ', '')} cobrou ${brl(fine)} de volta pela quebra de contrato (audiência falsa).`, 'dinheiro');
      else s.fan.reputation = clamp(s.fan.reputation - 3);
    }
  }
  notify(s, 'Você foi desmascarad' + (fem ? 'a' : 'o') + ' 😳', 'A história dos seguidores comprados está no Notícias. Marcas suspenderam publis por 60 dias e a monetização foi pausada.', 'perigo');
  // reações das pessoas
  const resenha = s.phone.chats.find((c) => c.id === 'resenha');
  const friends = s.people.filter((p) => p.role === 'amigo');
  if (resenha && friends.length) pushMsg(s, resenha, r.pick(friends).id, r.pick(['KKKKKKKK o influencer de robô 🤖🤖', 'Vi a notícia... sério que você comprou seguidor? 😂', 'Mandaram o print aqui, tá todo mundo rindo 🤡']), { replies: [{ label: '😅 Assumir', action: 'say:Tá bom, tá bom, comprei... nunca mais 😅:2' }, { label: '😤 Negar', action: 'say:Fake news! Me hackearam:-2' }] });
  for (const p of friends) p.affinity = clamp(p.affinity - 2);
  const partner = s.people.find((p) => p.role === 'parceiro');
  if (partner) {
    partner.affinity = clamp(partner.affinity - 6);
    pushMsg(s, chatForPerson(s, partner.id), partner.id, r.pick(['Minhas amigas me mandaram aquela notícia... que vergonha 🙄', 'Você pagou por seguidor? Sério?', 'Precisava disso? Tô passando vergonha junto 😒']), { replies: [{ label: '🙏 Pedir desculpa', action: 'say:Foi besteira minha, desculpa ❤️:3' }] });
  }
  const mom = s.people.find((p) => p.role === 'mae') ?? s.people.find(isFamily);
  if (mom) pushMsg(s, chatForPerson(s, mom.id), mom.id, `${s.character.firstName}, que história é essa de comprar seguidor que a vizinha me mostrou? 🤦`);
  for (const p of s.people.filter((x) => isRival(x.clubId, s.character.clubId)).slice(0, 2)) pushMsg(s, chatForPerson(s, p.id), p.id, r.pick(['Até seguidor tem que comprar, igual teu time compra jogo 😂', 'Robô também torce pro seu time? 🤖🤡']));
  if (s.job) {
    s.job.performance = clamp(s.job.performance - 2);
    const trampo = s.phone.chats.find((c) => c.id === 'trampo');
    const colleague = s.people.find((p) => p.role === 'colega');
    if (trampo && colleague) pushMsg(s, trampo, colleague.id, r.pick(['O chefe mostrou a notícia na reunião kkkk 👀', 'Aí influencer, autografa meu crachá 🤖']));
  }
  recordMemory(s, {
    key: `exposto-${b.exposures}`, category: 'redes', title: 'Desmascarad' + (fem ? 'a' : 'o') + ' nas redes', desc: 'Os seguidores comprados viraram notícia e piada na torcida.', place: '', art: '🤖', hue: 0,
    details: [{ label: 'Quem descobriu', value: by === 'fiscal' ? 'Perfil caçador de robôs' : 'A própria Fotorcida' }, { label: 'Gasto com seguidores', value: brl(b.spent) }, { label: 'Comprados (total)', value: b.bought.toLocaleString('pt-BR') }],
  });
}
