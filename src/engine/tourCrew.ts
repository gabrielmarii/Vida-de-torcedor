// Passeios com amigos: convite pelo Resenha, resposta conforme amizade e agenda,
// racha por Pix, conversas, fotos juntos, eventos e memórias durante o passeio.

import { cityById } from '../data/cities';
import type { Spot, SpotKind } from '../data/attractions';
import { isRival } from '../data/clubs';
import { unlock, addXp } from './achievements';
import { charge } from './finance';
import { acceptBonus, addJoke, addLog, bondGain, friendLevel, isFriendly, recordShared, standUp } from './friends';
import { clubHue, recordMemory } from './memories';
import { isFamily, personCity, shortName } from './people';
import { addMoment, chatForPerson, ensurePhone, pushMsg } from './phone';
import { hashSeed } from './rng';
import { DAY, dayKey, hourOf, weekday } from './time';
import type { GameState, Person, PendingEvent, TourTogether, TourismState } from './types';
import { R, brl, clamp, uid } from './util';
import { addSplit } from './voyage';

const fN = (p: Person) => shortName(p) ?? p.name;

export function togetherOf(s: GameState, personId: string): TourTogether {
  const t = (s.tourism ??= { visits: [] }) as TourismState;
  t.together ??= {};
  return (t.together[personId] ??= { n: 0, last: 0, spots: [] });
}

// ---------- Quem pode ir ----------

/** Acompanhantes da viagem atual na cidade (quem veio com você). */
export function tripCompanions(s: GameState, cityId: string): string[] {
  const b = s.bookings
    .filter((x) => x.option.toCity === cityId && (x.status === 'concluida' || x.status === 'em-andamento') && x.companions.length)
    .sort((a, b2) => b2.option.arrive - a.option.arrive)[0];
  if (!b || s.now - b.option.arrive > 5 * DAY) return [];
  return b.companions.filter((id) => s.people.some((p) => p.id === id));
}

export type Taste = 'ama' | 'ok' | 'enjoa';
export const GROUP: Record<SpotKind, string> = {
  comida: 'comida', bar: 'comida', mercado: 'compras',
  mirante: 'vista', praia: 'vista', parque: 'vista', natureza: 'vista', passeio: 'vista', centro: 'vista',
  museu: 'cultura', cultura: 'cultura', religioso: 'cultura',
  futebol: 'futebol', aventura: 'radical', esporte: 'radical', show: 'radical',
};
const GROUP_LABEL: Record<string, string> = { comida: 'comida e bar', compras: 'feiras e mercados', vista: 'passeios ao ar livre', cultura: 'cultura e museus', futebol: 'futebol', radical: 'aventura e shows' };

/** Gosto estável de cada pessoa por tipo de passeio. */
export function taste(p: Person, kind: SpotKind): Taste {
  const v = hashSeed(p.id, 'gosto:' + GROUP[kind]) % 100;
  if (p.role === 'parceiro') return v < 70 ? 'ok' : 'ama';
  return v < 20 ? 'ama' : v > 82 ? 'enjoa' : 'ok';
}
export const tasteLabel = (p: Person, kind: SpotKind) => { const t = taste(p, kind); return t === 'ama' ? `adora ${GROUP_LABEL[GROUP[kind]]}` : t === 'enjoa' ? `não curte ${GROUP_LABEL[GROUP[kind]]}` : ''; };

/** A pessoa está ocupada (trabalho/estudo) nesse horário? Estável por dia. */
export function busy(p: Person, t: number): boolean {
  const wd = weekday(t), h = hourOf(t) - 3; // UTC → horário local aproximado
  if (wd === 0 || wd === 6) return hashSeed(p.id, dayKey(t)) % 100 < 15;
  if (h >= 8 && h < 18) return hashSeed(p.id, dayKey(t)) % 100 < (isFamily(p) ? 35 : 60);
  return false;
}

export interface Candidate { p: Person; chance: number; reason: string; level: number; why: 'mora' | 'viagem'; taste: string }

export function tourOdds(s: GameState, p: Person, sp: Spot, start: number | null, o: { split: boolean }) {
  let c = 0.3 + p.affinity / 230;
  const reasons: [number, string][] = [];
  if (isFriendly(p)) { c += (friendLevel(s, p) - 1) * 0.07 + acceptBonus(s, p); }
  if (p.role === 'parceiro') c += 0.3;
  const tt = taste(p, sp.kind);
  if (tt === 'ama') c += 0.14;
  if (tt === 'enjoa') { c -= 0.16; reasons.push([0.16, `não curto ${GROUP_LABEL[GROUP[sp.kind]]}`]); }
  if (sp.star === 3) c += 0.05;
  if (p.clubId && isRival(p.clubId, s.character.clubId) && sp.kind === 'futebol') { c -= 0.3; reasons.push([0.3, 'não piso em lugar de time rival 😂']); }
  if (!o.split && sp.price > 0) c += 0.07; // você paga
  if (o.split && sp.price >= 150) { c -= 0.1; reasons.push([0.1, `${brl(sp.price)} pesa no bolso`]); }
  const at = start ?? s.now;
  if (start === null) { c -= 0.12; reasons.push([0.08, 'tô sem aviso, em cima da hora']); }
  if (busy(p, at)) { c -= 0.3; reasons.push([0.3, 'tô no trabalho nesse horário']); }
  const hLocal = (hourOf(at) + 21) % 24;
  if ((p.role === 'mae' || p.role === 'pai' || p.role === 'avo') && (sp.kind === 'bar' || sp.kind === 'show' || hLocal >= 22)) { c -= 0.25; reasons.push([0.25, 'esse horário é tarde demais pra mim']); }
  reasons.sort((a, b) => b[0] - a[0]);
  return { chance: clamp(c, 0.04, 0.95), reason: reasons[0]?.[1] ?? 'não vai dar dessa vez' };
}

/** Quem dá para chamar para esse lugar: mora na cidade ou veio na viagem. */
export function tourCandidates(s: GameState, sp: Spot, start: number | null = null, split = false): Candidate[] {
  const home = s.character.homeCityId;
  const trip = new Set(tripCompanions(s, sp.cityId));
  const out: Candidate[] = [];
  for (const p of s.people) {
    if (p.role === 'filho') continue;
    if (!(isFriendly(p) || isFamily(p) || p.role === 'parceiro') || (p.role as string) === 'rival') continue;
    const here = personCity(p, home) === sp.cityId;
    if (!here && !trip.has(p.id)) continue;
    const odds = tourOdds(s, p, sp, start, { split });
    out.push({ p, chance: trip.has(p.id) ? Math.min(0.97, odds.chance + 0.25) : odds.chance, reason: odds.reason, level: isFriendly(p) ? friendLevel(s, p) : 0, why: trip.has(p.id) ? 'viagem' : 'mora', taste: tasteLabel(p, sp.kind) });
  }
  return out.sort((a, b) => (b.p.role === 'parceiro' ? 1000 : 0) + b.chance * 100 - ((a.p.role === 'parceiro' ? 1000 : 0) + a.chance * 100));
}

// ---------- Convite pelo Resenha ----------

const INVITE_LINE: Record<string, string[]> = {
  comida: ['Bora comer {sp}? Eu convido pra um rango 😋', 'Tô com vontade de {sp}. Vem comigo?'],
  vista: ['Vamos conhecer {sp}? Dá umas fotos lindas 📸', 'Bora passear em {sp}? Vai ser dia de foto 😎'],
  cultura: ['Quer ir a {sp} comigo? Dizem que é bonito demais 🎨', 'Bora fazer cultura em {sp}?'],
  futebol: ['Bora visitar {sp}? Coisa de torcedor ⚽', 'Que tal um passeio de torcedor em {sp}? 🔥'],
  radical: ['Vem comigo em {sp}! Vai ser aventura 🔥', 'Topa uma loucura em {sp}? 🎢'],
  compras: ['Vamos fuçar {sp}? Dá pra comer e comprar coisa legal 🧺', 'Bora dar uma volta em {sp}?'],
};
const YES = ['Bora!! Já tô me arrumando 🙌', 'Fechado, vai ser massa 😄', 'Topo! Me avisa a hora certinha 👊', 'Aê, tava precisando de um passeio assim!'];
const NO_END = ['Fica pra próxima, tá? 🙏', 'Mas me manda foto!', 'Me chama da próxima!'];

export interface InviteResult { yes: string[]; no: string[]; lines: string[] }

/** Chama pessoas para um passeio. Cada um responde na hora, pelo Resenha. */
export function inviteToTour(s: GameState, sp: Spot, start: number | null, ids: string[], split: boolean): InviteResult {
  ensurePhone(s);
  const r = R(s);
  const res: InviteResult = { yes: [], no: [], lines: [] };
  const when = start === null ? 'agora' : '';
  const city = cityById(sp.cityId).name;
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const chat = chatForPerson(s, id);
    p.lastContact = s.now;
    pushMsg(s, chat, 'me', r.pick(INVITE_LINE[GROUP[sp.kind]] ?? INVITE_LINE.vista).replace('{sp}', sp.name.split(' (')[0]) + (when ? ' (é agora!)' : '') + (split ? ' A gente racha o Pix?' : ' Eu pago!'));
    const odds = tourOdds(s, p, sp, start, { split });
    const trip = tripCompanions(s, sp.cityId).includes(id);
    if (r.chance(trip ? Math.min(0.97, odds.chance + 0.25) : odds.chance)) {
      res.yes.push(id);
      pushMsg(s, chat, id, r.pick(YES));
    } else {
      res.no.push(id);
      pushMsg(s, chat, id, `Queria muito, mas ${odds.reason} 😕 ${r.pick(NO_END)}`);
      res.lines.push(`${fN(p)}: ${odds.reason}`);
    }
  }
  if (res.yes.length) addLog(s, '🗺️', `Combinou passeio em ${city} (${sp.name.split(' (')[0]}) com ${res.yes.map((i) => fN(s.people.find((x) => x.id === i)!)).join(', ')}.`, res.yes[0]);
  return res;
}

/** Na hora H, quem aceitou pode furar. Devolve quem apareceu. */
export function showUp(s: GameState, ids: string[]): string[] {
  const r = R(s);
  const out: string[] = [];
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const lv = isFriendly(p) ? friendLevel(s, p) : 4;
    const flake = lv >= 4 ? 0.02 : lv === 3 ? 0.04 : 0.1;
    if (r.chance(flake)) {
      pushMsg(s, chatForPerson(s, id), id, r.pick(['Cara, apareceu um B.O. aqui e não vou conseguir 😩 Desculpa!', 'Furei, né? Me perdoa, remarca comigo!']));
      if (isFriendly(p)) bondGain(s, p, -0.5, { trust: -1 });
    } else out.push(id);
  }
  return out;
}

/** Você desmarcou ou não apareceu. */
export function dropGuests(s: GameState, ids: string[], noShow: boolean) {
  if (!ids.length) return;
  if (noShow) { standUp(s, ids); }
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    pushMsg(s, chatForPerson(s, id), id, noShow ? 'Fiquei te esperando... tudo bem, acontece 😕' : 'Beleza, desmarcou, né? Fica pra próxima 👍');
    if (!noShow && isFriendly(p)) bondGain(s, p, -0.3);
  }
}

// ---------- Racha ----------

/** Quem paga o quê: você paga tudo ou racha por Pix (as parcelas chegam depois). */
export function payForGuests(s: GameState, sp: Spot, guests: string[], ride: number, split: boolean, desc: string) {
  if (!guests.length) return { ok: true as const, extra: 0 };
  const entries = sp.price * guests.length;
  if (entries > 0) {
    const r = charge(s, entries, GROUP[sp.kind] === 'comida' ? 'alimentacao' : 'lazer', `Ingresso/consumo dos amigos: ${desc}`);
    if (!r.ok && !charge(s, entries, 'lazer', `Dos amigos: ${desc}`, { type: 'credito', installments: 1 }).ok) return { ok: false as const, extra: 0 };
  }
  if (split) addSplit(s, guests, sp.price * (guests.length + 1) + ride, desc);
  return { ok: true as const, extra: entries };
}

// ---------- Durante o passeio ----------

const AFTER: Record<string, string[]> = {
  comida: ['Que comida boa!! Já quero voltar 😋', 'Comi demais, mas valeu cada garfada 🤤'],
  vista: ['Que dia lindo! Valeu por me chamar 😄', 'Essas fotos ficaram incríveis 📸'],
  cultura: ['Aprendi tanta coisa hoje! Valeu 🎨', 'Adorei! Me lembra de te chamar pro próximo museu.'],
  futebol: ['Coisa de torcedor raiz! Foi demais ⚽🔥', 'Arrepiei vendo aquilo. Valeu, parceiro(a)!'],
  radical: ['Que loucura!! Ainda tô com o coração na boca 🎢', 'Melhor rolê dos últimos tempos!'],
  compras: ['Gastei mais do que devia 😂 mas foi ótimo!', 'Vamos repetir esse rolê!'],
};

export const GUEST_LINES = (n: string) => [
  `${n} pede para tirar uma foto de vocês.`, `${n} conta uma história engraçada do tempo de escola.`, `${n} comenta: "Isso aqui é a sua cara!"`,
  `Você e ${n} riem de uma piada interna.`, `${n} para para comprar uma lembrancinha.`, `${n} puxa conversa sobre o último jogo do time.`,
];

/** Depois de o passeio acontecer: amizade sobe, foto juntos, conversa, memória e evento. */
export function afterTour(s: GameState, sp: Spot, guests: string[], first: boolean, away: boolean) {
  if (!guests.length) return;
  const r = R(s);
  const city = cityById(sp.cityId).name;
  const ppl = guests.map((id) => s.people.find((p) => p.id === id)).filter((p): p is Person => !!p);
  if (!ppl.length) return;
  recordShared(s, guests, away ? 'viagem' : 'role', 2 + sp.star * 0.8 + (first ? 1.5 : 0));
  for (const p of ppl) {
    const t = togetherOf(s, p.id);
    t.n += 1; t.last = s.now;
    if (!t.spots.includes(sp.id)) t.spots.push(sp.id);
    if (p.role === 'parceiro') p.romance = clamp(p.romance + 3);
    const tt = taste(p, sp.kind);
    if (tt === 'ama') p.affinity = clamp(p.affinity + 1);
    if (tt === 'enjoa') p.affinity = clamp(p.affinity - 1);
  }
  const who = r.pick(ppl);
  const group = GROUP[sp.kind];
  ensurePhone(s);
  pushMsg(s, chatForPerson(s, who.id), who.id, r.pick(AFTER[group] ?? AFTER.vista));
  pushMsg(s, chatForPerson(s, who.id), who.id, `📸 Foto de vocês em ${sp.name.split(' (')[0]}, ${city}`);
  addMoment(s, 'turismo', `${fN(who)}${ppl.length > 1 ? ` e +${ppl.length - 1}` : ''} em ${sp.name.split(' (')[0]}`, city, '🤳', clubHue(s), 1.1 + ppl.length * 0.1);
  if (isFriendly(who) && r.chance(0.18)) addJoke(s, who, `o passeio em ${sp.name.split(' (')[0]}`);
  // memória de arquibancada para os passeios especiais
  const key = `tour:${sp.id}:${who.id}`;
  if ((sp.star === 3 && first) || togetherOf(s, who.id).n === 5) {
    recordMemory(s, {
      key, category: 'viagem', title: `${sp.name.split(' (')[0]} com ${fN(who)}`, desc: `Um passeio que vocês não esquecem, em ${city}.`, place: city, art: sp.emoji, hue: clubHue(s),
      details: [{ label: 'Quem foi', value: ppl.map(fN).join(', ') }, { label: 'Onde', value: sp.name }], silent: true,
    });
  }
  // conquistas
  unlock(s, 'passeio-com-amigo');
  const tg = (s.tourism?.together ?? {});
  if (Object.values(tg).filter((x) => x.n > 0).length >= 5) unlock(s, 'guia-da-galera');
  addXp(s, 4 * ppl.length);
  // um acontecimento por dia
  const day = Math.floor(s.now / DAY);
  if (s.counters['tour-ev-day'] !== day && r.chance(0.65)) {
    s.counters['tour-ev-day'] = day;
    s.pendingEvents.push({ ...eventFor(s, sp, who, city), id: uid(s, 'ev'), t: s.now });
  }
}

type Draft = Omit<PendingEvent, 'id' | 't'>;

function eventFor(s: GameState, sp: Spot, p: Person, city: string): Draft {
  const r = R(s);
  const n = fN(p);
  const place = sp.name.split(' (')[0];
  const data = { personId: p.id, city, spot: sp.id } as Record<string, string | number>;
  const g = GROUP[sp.kind];
  const k = r.chance(0.3) ? 'foto' : g;
  if (k === 'foto') return {
    emoji: '🤳', title: `Foto juntos em ${place}`, body: `${n} sacou o celular: "Faz uma pose!" A foto ficou ótima (ou hilária). O que você faz com ela?`, data,
    options: [
      { label: 'Postar na Fotorcida', action: 'fr:selfie:postar', hint: 'Seguidores e memória.' },
      { label: 'Guardar na galeria', action: 'fr:selfie:guardar', hint: 'Só de vocês dois.' },
    ],
  };
  if (g === 'comida') return {
    emoji: '🍰', title: `Sobremesa em ${place}`, body: `${n} olhou o cardápio com cara de quem quer a sobremesa, mas disse que "tá de dieta". A conta já veio salgada.`, data,
    options: [
      { label: 'Pagar a sobremesa (R$ 35)', action: 'fr:tour:sobremesa', hint: 'Gesto bonito. Confiança sobe.' },
      { label: 'Pedir uma para dividir', action: 'fr:tour:dividir', hint: 'Divertido e barato.' },
      { label: 'Pedir a conta', action: 'fr:tour:conta', hint: 'Sem climão, sem graça.' },
    ],
  };
  if (g === 'vista') return {
    emoji: '💬', title: `Papo sério em ${place}`, body: `Com a vista de fundo, ${n} ficou quieto(a) e soltou: "Posso te falar uma coisa? Tô passando por uma fase estranha..."`, data,
    options: [
      { label: 'Ouvir de verdade', action: 'fr:tour:ouvir', hint: 'Cria vínculo de verdade.' },
      { label: 'Animar com uma piada', action: 'fr:tour:piada', hint: 'Alivia, mas pode soar leve.' },
      { label: 'Mudar de assunto', action: 'fr:tour:mudar', hint: 'Foge do clima pesado.' },
    ],
  };
  if (g === 'cultura') return {
    emoji: '🧠', title: `Curiosidade em ${place}`, body: `O guia perguntou algo sobre o lugar e ${n} apostou com você: "Quem errar paga o lanche."`, data,
    options: [
      { label: 'Arriscar um palpite', action: 'fr:tour:palpite', hint: '50% de acertar.' },
      { label: 'Ler a placa antes', action: 'fr:tour:placa', hint: 'Garantido, mas sem graça.' },
      { label: 'Zoar o palpite do(a) amigo(a)', action: 'fr:tour:zoar', hint: 'Pode virar piada interna.' },
    ],
  };
  if (g === 'futebol') return {
    emoji: '🎶', title: `Coisa de torcedor em ${place}`, body: `Num cantinho do ${place}, ${n} começou a cantar o hino baixinho. A galera em volta olhou. Você?`, data,
    options: [
      { label: 'Cantar junto bem alto', action: 'fr:tour:hino', hint: 'Vira lenda do passeio.' },
      { label: 'Comprar uma lembrança para ' + n + ' (R$ 90)', action: 'fr:tour:lembranca', hint: 'Presente que fica.' },
      { label: 'Ficar na sua', action: 'fr:tour:quieto', hint: 'Sem emoção.' },
    ],
  };
  if (g === 'compras') return {
    emoji: '🛍️', title: `Achado em ${place}`, body: `${n} se apaixonou por uma coisa que custa mais do que devia e ficou olhando.`, data,
    options: [
      { label: 'Dar de presente (R$ 80)', action: 'fr:tour:presente', hint: 'Surpresa que cria vínculo.' },
      { label: 'Negociar o preço', action: 'fr:tour:negociar', hint: 'Divertido, pode dar certo.' },
      { label: 'Deixar para lá', action: 'fr:tour:deixar', hint: 'Sem gasto.' },
    ],
  };
  return {
    emoji: '🎢', title: `Loucura em ${place}`, body: `${n} te desafia: "Duvido você fazer a parte mais radical!" Todo mundo olhando.`, data,
    options: [
      { label: 'Topar o desafio', action: 'fr:tour:topar', hint: 'Adrenalina e risco.' },
      { label: 'Filmar e torcer', action: 'fr:tour:filmar', hint: 'Seguro e divertido.' },
      { label: 'Recusar com educação', action: 'fr:tour:recusar', hint: 'Sem graça.' },
    ],
  };
}

/** Resolve as escolhas dos acontecimentos de passeio. null = ação não é daqui. */
export function resolveTourEvent(s: GameState, action: string, p: Person): string | null {
  if (!action.startsWith('fr:tour:')) return null;
  const r = R(s);
  const n = fN(p);
  const nd = s.needs;
  switch (action) {
    case 'fr:tour:sobremesa': { const res = charge(s, 35, 'alimentacao', `Sobremesa de ${n}`); if (!res.ok) return res.error!; bondGain(s, p, 3, { trust: 3 }); return `${n} ficou tocado(a) com a sobremesa. 🍰`; }
    case 'fr:tour:dividir': { charge(s, 20, 'alimentacao', 'Sobremesa dividida'); bondGain(s, p, 2); addJoke(s, p, 'a sobremesa dividida com duas colheres'); return 'A sobremesa acabou em 2 minutos. Mais uma piada interna. 😂'; }
    case 'fr:tour:conta': bondGain(s, p, 0.5); return 'Conta paga, sem climão.';
    case 'fr:tour:ouvir': nd.stress = clamp(nd.stress - 3); bondGain(s, p, 4, { trust: 5 }); addLog(s, '💬', `Você ouviu ${n} de verdade num passeio.`, p.id); return `${n} desabafou e se sentiu acolhido(a). A confiança entre vocês cresceu. 💬`;
    case 'fr:tour:piada': nd.happiness = clamp(nd.happiness + 2); bondGain(s, p, 1.5); if (r.chance(0.4)) addJoke(s, p, 'a piada que salvou o papo sério'); return `${n} deu risada e relaxou, mas o assunto ficou pela metade.`;
    case 'fr:tour:mudar': bondGain(s, p, -0.5, { trust: -1 }); return `${n} percebeu que você fugiu do assunto. Ficou um clima.`;
    case 'fr:tour:palpite':
      if (r.chance(0.5)) { s.fan.reputation = clamp(s.fan.reputation + 1); bondGain(s, p, 2); return 'Você acertou! O lanche é por conta de quem errou. 🏆'; }
      charge(s, 25, 'alimentacao', `Lanche da aposta com ${n}`); bondGain(s, p, 2); addJoke(s, p, 'o palpite errado que custou um lanche'); return 'Errou feio e pagou o lanche. Boa risada. 😅';
    case 'fr:tour:placa': bondGain(s, p, 0.8); return 'Você leu a placa e acertou. Sem graça, mas sem gastar.';
    case 'fr:tour:zoar': bondGain(s, p, 2); addJoke(s, p, 'a zoeira do palpite no passeio'); return `Você zoou o palpite de ${n} e a galera em volta riu junto. 😂`;
    case 'fr:tour:hino': s.fan.reputation = clamp(s.fan.reputation + 2); nd.happiness = clamp(nd.happiness + 4); bondGain(s, p, 4); addJoke(s, p, 'o hino cantado no meio do passeio'); return 'Vocês cantaram o hino e uns turistas filmaram. Virou lenda! 🎶';
    case 'fr:tour:lembranca': { const res = charge(s, 90, 'lazer', `Lembrança para ${n}`); if (!res.ok) return res.error!; bondGain(s, p, 3.5, { trust: 2 }); return `${n} amou a lembrança e vai guardar para sempre. 🎁`; }
    case 'fr:tour:quieto': bondGain(s, p, 0.3); return 'Você ficou na sua. O passeio seguiu normal.';
    case 'fr:tour:presente': { const res = charge(s, 80, 'lazer', `Presente para ${n}`); if (!res.ok) return res.error!; bondGain(s, p, 3.5, { trust: 3 }); if (p.role === 'parceiro') p.romance = clamp(p.romance + 4); return `${n} ficou sem palavras com o presente. 🎁`; }
    case 'fr:tour:negociar': if (r.chance(0.55)) { charge(s, 40, 'lazer', 'Achado negociado'); bondGain(s, p, 2.5); return 'Você negociou pela metade do preço e comprou para ' + n + '! 🤝'; } bondGain(s, p, 0.5); return 'O vendedor não cedeu. Vocês foram embora rindo.';
    case 'fr:tour:deixar': bondGain(s, p, 0.3); return 'Vocês deixaram para lá.';
    case 'fr:tour:topar': nd.energy = clamp(nd.energy - 6); nd.happiness = clamp(nd.happiness + 6); nd.stress = clamp(nd.stress - 3); bondGain(s, p, 3.5); addJoke(s, p, 'o desafio radical que você topou'); if (r.chance(0.12)) { nd.health = clamp(nd.health - 4); return 'Você topou, deu tudo certo... menos o tombo no final. Dói, mas valeu! 🤕'; } return 'Você encarou o desafio e a galera aplaudiu! 🔥';
    case 'fr:tour:filmar': bondGain(s, p, 1.5); nd.happiness = clamp(nd.happiness + 2); return `Você filmou ${n} e o vídeo vai render muito assunto. 🎥`;
    case 'fr:tour:recusar': bondGain(s, p, -0.3); return 'Você recusou com jeito. Sem drama.';
    default: return null;
  }
}

