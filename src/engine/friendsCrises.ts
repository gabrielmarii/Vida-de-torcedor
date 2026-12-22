// Crises de amigos: eles pedem ajuda (dinheiro, carona, mudança, desabafo) e o
// que você faz muda a amizade. Chegam como mensagem no Resenha com respostas
// rápidas e também aparecem na aba Social › Hoje. Sem resposta em 48h,
// vira "você sumiu".

import { rememberChoice } from './arcs';
import { charge } from './finance';
import { hangoutNow } from './actions';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { isFamily, personCity, shortName } from './people';
import { doTimedAction } from './sim';
import { DAY } from './time';
import type { GameState, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';
import {
  addJoke, addLog, addOwesMe, bondGain, ensureFriends, fail, friendLevel, isFriendly, ok, payDebt, recordShared,
  type Crisis, type CrisisKind, type Res,
} from './friends';

export interface CrisisDef {
  emoji: string;
  title: string;
  minLevel: number;
  text: (p: Person, c: Crisis) => string;
  opts: { id: string; label: string; hint: string }[];
}

export const CRISIS: Record<CrisisKind, CrisisDef> = {
  grana: {
    emoji: '💸', title: 'Está no sufoco', minLevel: 2,
    text: (_p, c) => `Mano, tô num aperto feio. Consegue me emprestar ${brl(c.amount)}? Te devolvo com juros de cerveja 🍻`,
    opts: [
      { id: 'emprestar', label: 'Emprestar', hint: 'Ele(a) fica devendo. Confiança sobe; calote é possível.' },
      { id: 'presente', label: 'Dar de presente', hint: 'Sem cobrança. Amizade sobe bastante.' },
      { id: 'recusar', label: 'Dizer que não dá', hint: 'Esfria um pouco.' },
    ],
  },
  coracao: {
    emoji: '💔', title: 'Coração partido', minLevel: 2,
    text: () => 'Terminei com a pessoa... tô destruído(a) 😭 Não queria ficar sozinho(a) hoje.',
    opts: [
      { id: 'sair', label: 'Sair para o bar (R$ 80)', hint: '3 horas de resenha. Aproxima muito.' },
      { id: 'msg', label: 'Mandar apoio', hint: 'De graça, ajuda um pouco.' },
      { id: 'ignorar', label: 'Deixar para depois', hint: 'Pode ser lido como descaso.' },
    ],
  },
  carona: {
    emoji: '🚗', title: 'Precisa de carona', minLevel: 2,
    text: () => 'Tô na rua, perdi a carona e o celular tá com 3%... consegue me buscar? 🥴',
    opts: [
      { id: 'buscar', label: 'Ir buscar', hint: 'Perde sono e gasta combustível, mas ele(a) nunca esquece.' },
      { id: 'taxi', label: 'Pagar um carro de app (R$ 60)', hint: 'Resolve sem sair de casa.' },
      { id: 'ignorar', label: 'Fingir que dormiu', hint: 'Ele(a) se vira. A mágoa fica.' },
    ],
  },
  mudanca: {
    emoji: '📦', title: 'Mudança', minLevel: 2,
    text: () => 'Sábado vou me mudar e tá faltando gente pra carregar caixa 📦 Você me ajuda? Pizza por minha conta!',
    opts: [
      { id: 'ajudar', label: 'Ajudar (4h)', hint: 'Cansa, mas vira história e aproxima.' },
      { id: 'frete', label: 'Pagar o frete (R$ 150)', hint: 'Ajuda sem suar.' },
      { id: 'recusar', label: 'Não posso', hint: 'Esfria um pouco.' },
    ],
  },
  desabafo: {
    emoji: '🫂', title: 'Precisa desabafar', minLevel: 2,
    text: () => 'Cara, o trabalho/vida tá pesada demais... posso desabafar com você um pouco?',
    opts: [
      { id: 'ouvir', label: 'Ouvir com calma (1h)', hint: 'Você se sente útil. Confiança sobe muito.' },
      { id: 'conselho', label: 'Mandar um conselho', hint: 'Rápido e simpático.' },
      { id: 'ignorar', label: 'Responder depois', hint: 'Pode parecer descaso.' },
    ],
  },
};

const kindsFor = (s: GameState, p: Person): CrisisKind[] => {
  const ks: CrisisKind[] = ['grana', 'coracao', 'mudanca', 'desabafo'];
  if (personCity(p, s.character.homeCityId) === s.location.cityId) ks.push('carona');
  return ks;
};

/** Sorteia uma crise nova de um amigo próximo, com intervalo mínimo entre elas. */
export function crisisDaily(s: GameState) {
  const f = ensureFriends(s);
  // expira o que ficou sem resposta
  for (const c of f.crises) {
    if (c.status !== 'aberta' || c.expires > s.now) continue;
    c.status = 'ignorada';
    const p = s.people.find((x) => x.id === c.personId);
    if (!p) continue;
    const lv = friendLevel(s, p);
    bondGain(s, p, lv >= 3 ? -4 : -2, { trust: -6, grudge: 6 });
    const chat = s.phone?.chats.find((x) => x.id === c.chatId);
    const msg = chat?.messages.find((m) => m.id === c.msgId);
    if (msg) msg.answered = true;
    if (chat) pushMsg(s, chat, p.id, 'Deixa quieto, me virei aqui... 😒');
    addLog(s, '😒', `Você ignorou o pedido de ${shortName(p)}.`, p.id);
    notify(s, 'Você deixou um amigo na mão 😒', `${shortName(p)} pediu ajuda e ficou sem resposta.`, 'alerta');
  }
  if (f.crises.length > 30) f.crises.splice(0, f.crises.length - 30);
  if (f.crises.some((c) => c.status === 'aberta')) return;
  if (s.now - f.lastCrisis < 5 * DAY) return;
  const r = R(s);
  if (!r.chance(0.12)) return;
  const pool = s.people.filter((p) => isFriendly(p) && !isFamily(p) && friendLevel(s, p) >= 2 && p.role !== 'rival' && !!f.bonds[p.id]);
  if (!pool.length) return;
  // quanto mais próximo, mais chance de pedir ajuda
  const w = pool.map((p) => 1 + friendLevel(s, p));
  let x = r.next() * w.reduce((a, b) => a + b, 0);
  let who = pool[0];
  for (let i = 0; i < pool.length; i++) { x -= w[i]; if (x <= 0) { who = pool[i]; break; } }
  openCrisis(s, who, r.pick(kindsFor(s, who)));
}

export function openCrisis(s: GameState, p: Person, kind: CrisisKind): Crisis {
  const f = ensureFriends(s);
  ensurePhone(s);
  const def = CRISIS[kind];
  const lv = friendLevel(s, p);
  const c: Crisis = {
    id: uid(s, 'cr'), personId: p.id, kind, t: s.now, expires: s.now + 2 * DAY, status: 'aberta',
    amount: kind === 'grana' ? Math.min(Math.round((R(s).int(80, 120) + lv * 70) / 10) * 10, 600) : 0,
  };
  const chat = chatForPerson(s, p.id);
  const msg = pushMsg(s, chat, p.id, def.text(p, c), {
    replies: [
      ...def.opts.map((o) => ({ label: o.label, action: `fr:c:${c.id}:${o.id}` })),
    ],
  });
  c.chatId = chat.id;
  c.msgId = msg.id;
  f.crises.push(c);
  f.lastCrisis = s.now;
  notify(s, `${def.emoji} ${shortName(p)}: ${def.title}`, 'Responda no Resenha ou em Social › Hoje. Some em 48h.', 'social');
  return c;
}

/** Responde a uma crise (pelo chat ou pela aba Amizades). */
/** Como cada crise entra na história da pessoa: [ajudou, recusou]. */
const CRISIS_MARK: Record<CrisisKind, [string, string]> = {
  grana: ['ajudou com dinheiro na hora do aperto', 'disse não na hora do aperto'],
  coracao: ['deu apoio depois de um término', 'sumiu depois de um término'],
  carona: ['resolveu a volta para casa de madrugada', 'ignorou um pedido de carona de madrugada'],
  mudanca: ['deu uma força na mudança', 'não ajudou na mudança'],
  desabafo: ['parou tudo para ouvir um desabafo', 'não quis ouvir um desabafo'],
};

export function answerCrisis(s: GameState, crisisId: string, opt: string): Res {
  const f = ensureFriends(s);
  const c = f.crises.find((x) => x.id === crisisId);
  if (!c) return fail('Pedido não encontrado.');
  if (c.status !== 'aberta') return fail('Esse pedido já foi resolvido.');
  const p = s.people.find((x) => x.id === c.personId);
  if (!p) { c.status = 'ignorada'; return fail('Pessoa não está mais na sua vida.'); }
  const def = CRISIS[c.kind];
  if (!def.opts.some((o) => o.id === opt)) return fail('Opção inválida.');
  if (s.location.transit && (opt === 'buscar' || opt === 'ajudar' || opt === 'sair')) return fail('Você está viajando agora.');
  ensurePhone(s);
  const chat = chatForPerson(s, p.id);
  const r = R(s);
  const name = shortName(p);
  const done = (status: Crisis['status'], msg: Res) => {
    c.status = status;
    const m = s.phone.chats.find((x) => x.id === c.chatId)?.messages.find((x) => x.id === c.msgId);
    if (m) m.answered = true;
    return msg;
  };
  const decline = (lineMe: string, lineHim: string, d = -2) => {
    pushMsg(s, chat, 'me', lineMe);
    pushMsg(s, chat, p.id, lineHim);
    bondGain(s, p, friendLevel(s, p) >= 3 ? d * 2 : d, { trust: -3 });
    rememberChoice(s, p.id, '🚪', CRISIS_MARK[c.kind][1], 'ruim');
    return done('recusou', ok(`${name} entendeu, mas ficou meio frio(a).`));
  };
  const good = (me: string, him: string, depth: number, trust: number, note: string, emoji: string) => {
    pushMsg(s, chat, 'me', me);
    pushMsg(s, chat, p.id, him);
    recordShared(s, [p.id], 'ajuda', depth);
    bondGain(s, p, 0, { trust, grudge: -8 });
    s.fan.reputation = clamp(s.fan.reputation + 0.5);
    addLog(s, emoji, note, p.id);
    rememberChoice(s, p.id, emoji, CRISIS_MARK[c.kind][0], 'bom');
    return done('ajudou', ok(note));
  };

  switch (`${c.kind}:${opt}`) {
    case 'grana:emprestar': {
      const res = charge(s, c.amount, 'outros', `Pix para ${name} (empréstimo)`);
      if (!res.ok) return fail(res.error ?? 'Sem saldo.');
      addOwesMe(s, p, c.amount);
      return good(`Mandei ${brl(c.amount)} no Pix. Depois a gente acerta 🤝`, r.pick(['Salvou minha vida!! Te devolvo logo 🙏', 'Você é demais, juro que devolvo!']), 3, 6, `Você emprestou ${brl(c.amount)} a ${name}.`, '💸');
    }
    case 'grana:presente': {
      const res = charge(s, c.amount, 'outros', `Pix para ${name} (ajuda)`);
      if (!res.ok) return fail(res.error ?? 'Sem saldo.');
      return good(`Toma ${brl(c.amount)}, não precisa devolver. Amigo é pra isso 🤜🤛`, 'Cara... eu nem sei o que dizer. Valeu mesmo ❤️', 7, 10, `Você ajudou ${name} com ${brl(c.amount)} sem cobrar.`, '🤜');
    }
    case 'grana:recusar': return decline('Mano, agora tá osso aqui também, não consigo 😕', 'Entendo, relaxa. Vou ver outra saída.');
    case 'coracao:sair': {
      const res = hangoutNow(s, 'bar', [p.id]);
      if (!res.ok) return fail(res.msg);
      s.needs.stress = clamp(s.needs.stress - 3);
      return good('Bora pro bar agora, eu tô saindo. Hoje você não fica sozinho(a)!', 'Valeu, de coração. Precisava disso 😭🍻', 7, 8, `Você levou ${name} para espairecer depois do término.`, '🍻');
    }
    case 'coracao:msg':
      return good('Tô contigo, tá? Qualquer coisa me liga, a hora que for ❤️', 'Obrigado(a) por estar aqui... melhorou um pouco 🥺', 2.5, 4, `Você mandou apoio a ${name}.`, '💬');
    case 'carona:buscar': {
      charge(s, 30, 'transporte', `Combustível: buscar ${name}`);
      s.needs.energy = clamp(s.needs.energy - 12);
      s.needs.sleep = clamp(s.needs.sleep - 8);
      s.needs.stress = clamp(s.needs.stress + 2);
      addJoke(s, p, 'o dia em que você buscou ele(a) de madrugada');
      return good('Mandei a localização, tô indo!', 'Você é um irmão. Nunca vou esquecer isso 🥴🙏', 6.5, 9, `Você foi buscar ${name} de madrugada.`, '🚗');
    }
    case 'carona:taxi': {
      const res = charge(s, 60, 'transporte', `Carro de app para ${name}`);
      if (!res.ok) return fail(res.error ?? 'Sem saldo.');
      return good('Pedi um carro de app pra você, já tá a caminho 🚗', 'Salvou! Chego em casa de boa 🙏', 3, 4, `Você pagou o carro de app de ${name}.`, '🚖');
    }
    case 'carona:ignorar': return decline('(visualizou e dormiu)', 'Deixa, chamei outro carro... 😒', -4);
    case 'mudanca:ajudar': {
      s.needs.energy = clamp(s.needs.energy - 15);
      s.needs.satiety = clamp(s.needs.satiety + 25);
      doTimedAction(s, 'social', `Ajudando ${name} na mudança`, 240);
      addJoke(s, p, 'o sofá que não passou na porta');
      return good('Tô chegando com luva e cerveja 📦', 'Mandou bem! Pizza garantida e você é o MVP 🍕', 7, 6, `Você ajudou ${name} na mudança.`, '📦');
    }
    case 'mudanca:frete': {
      const res = charge(s, 150, 'outros', `Frete da mudança de ${name}`);
      if (!res.ok) return fail(res.error ?? 'Sem saldo.');
      return good('Contratei um frete pra você, fica tranquilo 🚚', 'Sério?! Valeu demais 🙏', 3.5, 4, `Você pagou o frete da mudança de ${name}.`, '🚚');
    }
    case 'mudanca:recusar': return decline('Não vou conseguir sábado, foi mal 😕', 'De boa, vou chamar o pessoal da firma.');
    case 'desabafo:ouvir':
      doTimedAction(s, 'social', `Ouvindo ${name}`, 60);
      s.needs.stress = clamp(s.needs.stress + 1);
      return good('Fala tudo, tô aqui. Sem pressa.', 'Falar contigo ajudou mais que terapia kkk ❤️', 5.5, 10, `Você ouviu o desabafo de ${name}.`, '🫂');
    case 'desabafo:conselho':
      return good('Respira. Amanhã a gente conversa melhor, mas saiba que tô contigo!', 'Valeu, amigo. Já ajudou 🙏', 2.5, 3, `Você deu um conselho a ${name}.`, '💬');
    case 'coracao:ignorar': return decline('Depois a gente se fala, tá?', 'Ah... tá bom. 😔');
    case 'desabafo:ignorar': return decline('Tô na correria, depois te respondo!', 'Beleza... 🙁');
    default: return fail('Opção inválida.');
  }
}

/** Respostas rápidas do Resenha que começam com "fr:". */
export function friendReply(s: GameState, action: string): Res {
  const parts = action.split(':');
  if (parts[1] === 'c') return answerCrisis(s, parts[2], parts[3]);
  if (parts[1] === 'pagar') return payDebt(s, parts[2]);
  if (parts[1] === 'adiar') {
    const p = s.people.find((x) => x.id === parts[2]);
    return ok(p ? `Você pediu mais um tempo a ${shortName(p)}.` : 'Ok.');
  }
  return ok('');
}

export const openCrises = (s: GameState) => (s.friends?.crises ?? []).filter((c) => c.status === 'aberta');

