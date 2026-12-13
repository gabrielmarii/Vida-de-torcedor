// Custos de ter carro: IPVA (alíquota real do estado sobre a tabela do jogo),
// licenciamento pelo final da placa, seguro (seguradoras reais, preço simulado,
// classe de bônus), multas com pontos na CNH, recurso, suspensão e pátio do Detran.

import { COVERAGE, INSURERS, LICENSING_FEE, TOLL_TAGS, LICENSING_MONTH, carModel, infraction, ipvaRate, type Coverage } from '../data/cars';
import { cityById } from '../data/cities';
import { carValue, ensureGarage, fail, homeState, log, ok, plateFinal, clearCarLinks, type CarFine, type CarPolicy } from './car';
import { charge } from './finance';
import { DAY, ageAt, dateParts, fmtDate, mk } from './time';
import type { Bill, GameState } from './types';
import type { PayMethod } from './finance';
import { R, brl, clamp, notify, uid } from './util';

const docKey = (year: number, plate = '') => `${year}:${plate}`;

function addCarBill(s: GameState, name: string, amount: number, due: number): string {
  const id = uid(s, 'b');
  const b: Bill = { id, kind: 'carro', name, amount: Math.round(amount * 100) / 100, due, paid: false, overdueDays: 0, fine: 0 };
  s.finance.bills.push(b);
  return id;
}

const billsOf = (s: GameState, ids: string[] = []) => s.finance.bills.filter((b) => ids.includes(b.id));

// ---------- IPVA ----------

export function ipvaFor(s: GameState, year: number) {
  const c = s.car;
  if (!c) return 0;
  const mdl = carModel(c.modelId);
  const base = carValue(s, c, mk(year, 1, 1));
  return Math.round(base * ipvaRate(homeState(s), mdl?.segment ?? 'hatch') * 100) / 100;
}

/** Lança o IPVA do ano em janeiro (cota única com 3% de desconto ou 3 parcelas). */
export function launchIpva(s: GameState, year: number) {
  const g = ensureGarage(s);
  const c = s.car;
  if (!c?.plate) return;
  const k = docKey(year, c.plate);
  g.docs[k] ??= {};
  if (g.docs[k].ipva) return;
  const total = ipvaFor(s, year);
  if (g.ipvaMode === 'cota-unica') {
    g.docs[k].ipva = [addCarBill(s, `IPVA ${year} — cota única (3% off) • ${c.plate}`, total * 0.97, mk(year, 1, 20, 12))];
  } else {
    g.docs[k].ipva = [1, 2, 3].map((n) => addCarBill(s, `IPVA ${year} — parcela ${n}/3 • ${c.plate}`, total / 3, mk(year, n, 20, 12)));
  }
  notify(s, `IPVA ${year} 🧾`, `${brl(total)} (${(ipvaRate(homeState(s), carModel(c.modelId)?.segment ?? 'hatch') * 100).toLocaleString('pt-BR')}% da tabela de ${brl(carValue(s, c, mk(year, 1, 1)))}). ${g.ipvaMode === 'cota-unica' ? 'Cota única vence 20/01.' : '3 parcelas: 20/01, 20/02 e 20/03.'} Veja em Finanças › Contas.`, 'dinheiro');
}

/** 0 km: IPVA proporcional aos meses que faltam no ano + licenciamento já feito. */
export function newCarTaxes(s: GameState) {
  const g = ensureGarage(s);
  const c = s.car;
  if (!c?.plate) return;
  const { y, m } = dateParts(s.now);
  const k = docKey(y, c.plate);
  const mdl = carModel(c.modelId);
  const value = (c.paid ?? carValue(s)) * ipvaRate(homeState(s), mdl?.segment ?? 'hatch') * ((13 - m) / 12);
  g.docs[k] = { ipva: [addCarBill(s, `IPVA ${y} proporcional (0 km) • ${c.plate}`, value, s.now + 30 * DAY)], licAt: s.now };
}

/** Usado: o IPVA e o licenciamento do ano já vieram pagos pelo vendedor. */
export function usedCarTaxes(s: GameState) {
  const g = ensureGarage(s);
  const c = s.car;
  if (!c?.plate) return;
  const { y } = dateParts(s.now);
  g.docs[docKey(y, c.plate)] = { ipva: [], licAt: s.now };
}

export type DocStatus = 'pago' | 'pendente' | 'atrasado' | 'sem';

export function ipvaStatus(s: GameState, year = dateParts(s.now).y): DocStatus {
  const c = s.car;
  const d = c?.plate ? s.garage?.docs[docKey(year, c.plate)] : undefined;
  if (!d?.ipva) return 'sem';
  const bills = billsOf(s, d.ipva);
  if (bills.every((b) => b.paid) || !bills.length) return 'pago';
  return bills.some((b) => !b.paid && b.due < s.now) ? 'atrasado' : 'pendente';
}

// ---------- Licenciamento (CRLV-e) ----------

export function licensingDeadline(s: GameState, year = dateParts(s.now).y) {
  const month = LICENSING_MONTH[plateFinal(s.car?.plate)] ?? 12;
  return mk(year, month + 1, 1) - 1; // último instante do mês
}

export function licensed(s: GameState, year = dateParts(s.now).y) {
  const c = s.car;
  return !!(c?.plate && s.garage?.docs[docKey(year, c.plate)]?.licAt);
}

/** Irregular = passou do prazo do ano sem licenciar. */
export function licensingIrregular(s: GameState) {
  if (!s.car) return false;
  const { y } = dateParts(s.now);
  return !licensed(s, y) && s.now > licensingDeadline(s, y);
}

/** O que impede licenciar: IPVA do ano e multas vencidas. */
export function licensingBlockers(s: GameState) {
  const out: string[] = [];
  const st = ipvaStatus(s);
  if (st === 'pendente' || st === 'atrasado') out.push('IPVA do ano em aberto');
  const fines = openFines(s).filter((f) => s.now > f.due);
  if (fines.length) out.push(`${fines.length} multa(s) vencida(s)`);
  return out;
}

export function licenseCar(s: GameState) {
  const g = ensureGarage(s);
  const c = s.car;
  if (!c?.plate) return fail('Sem carro.');
  const { y } = dateParts(s.now);
  if (licensed(s, y)) return fail(`Já licenciado em ${y}.`);
  const block = licensingBlockers(s);
  if (block.length) return fail(`Não dá para licenciar: ${block.join(' e ')}.`);
  const res = charge(s, LICENSING_FEE, 'transporte', `Licenciamento ${y} (CRLV-e) — ${c.plate}`);
  if (!res.ok) return fail(res.error!);
  const k = docKey(y, c.plate);
  g.docs[k] = { ...(g.docs[k] ?? {}), licAt: s.now };
  log(s, `Licenciamento ${y} feito (CRLV-e no celular)`, LICENSING_FEE);
  return ok(`Licenciado! CRLV-e ${y} disponível no celular.`);
}

// ---------- Seguro ----------

export interface InsuranceQuote { insurerId: string; coverage: Coverage; premium: number; franquia: number; monthly: number }

export function insuranceQuote(s: GameState, insurerId: string, coverage: Coverage): InsuranceQuote | null {
  const c = s.car;
  const mdl = carModel(c?.modelId ?? '');
  const ins = INSURERS.find((x) => x.id === insurerId);
  if (!c || !mdl || !ins) return null;
  const value = carValue(s);
  const g = ensureGarage(s);
  const seg = { moto: 0.075, compacto: 0.046, hatch: 0.045, sedan: 0.04, suv: 0.038, picape: 0.04, classico: 0.05, van: 0.04, esportivo: 0.07 }[mdl.segment];
  const age = ageAt(s.character.birth, s.now);
  const ageF = age < 22 ? 1.75 : age < 26 ? 1.4 : age < 36 ? 1.1 : age < 60 ? 1 : 1.12;
  const city = cityById(s.character.homeCityId);
  const cityF = city.metro ? 1.25 : 0.88;
  const bonusF = 1 - 0.045 * clamp(g.bonus, 0, 10);
  const premium = Math.round(value * seg * Math.pow(mdl.theft, 0.6) * ageF * cityF * bonusF * ins.factor * COVERAGE[coverage].mult);
  const franquia = coverage === 'completo' ? Math.round(Math.max(mdl.segment === 'moto' ? 900 : 1800, value * (mdl.segment === 'moto' ? 0.08 : 0.05)) / 10) * 10 : 0;
  return { insurerId, coverage, premium, franquia, monthly: Math.round((premium / 12) * 1.04 * 100) / 100 };
}

export function insuranceActive(s: GameState) {
  const p = s.garage?.policy;
  return !!(p && s.car && p.plate === s.car.plate && s.now >= p.start && s.now < p.end);
}

export const covers = (s: GameState, what: 'colisao' | 'roubo' | 'terceiros' | 'guincho') => {
  if (!insuranceActive(s)) return false;
  const cov = s.garage!.policy!.coverage;
  return what === 'colisao' ? cov === 'completo' : what === 'roubo' ? cov !== 'terceiros' : what === 'terceiros' ? cov !== 'roubo' : cov !== 'terceiros';
};

export function buyInsurance(s: GameState, insurerId: string, coverage: Coverage, payMode: 'mensal' | 'avista', pay: PayMethod = { type: 'saldo' }, renewal = false) {
  const g = ensureGarage(s);
  const c = s.car;
  const q = insuranceQuote(s, insurerId, coverage);
  if (!c?.plate || !q) return fail('Sem carro.');
  if (!renewal && insuranceActive(s)) return fail('Você já tem seguro ativo. Cancele antes de trocar.');
  const ins = INSURERS.find((x) => x.id === insurerId)!;
  const start = s.now;
  const end = s.now + 365 * DAY;
  let billIds: string[] = [];
  let premium = q.premium;
  if (payMode === 'avista') {
    premium = Math.round(q.premium * 0.93);
    const res = charge(s, premium, 'transporte', `Seguro ${ins.name} (${COVERAGE[coverage].label}) — à vista • ${c.plate}`, pay);
    if (!res.ok) return fail(res.error!);
  } else {
    const { y, m } = dateParts(s.now);
    billIds = Array.from({ length: 12 }, (_, i) => addCarBill(s, `Seguro ${ins.name} — parcela ${i + 1}/12 • ${c.plate}`, q.monthly, i === 0 ? s.now + 5 * DAY : mk(y, m + i, 15, 12)));
    premium = Math.round(q.monthly * 12);
  }
  const keepClaims = renewal ? 0 : g.policy?.claims ?? 0;
  const policy: CarPolicy = { insurerId, coverage, premium, franquia: q.franquia, start, end, plate: c.plate, payMode, billIds, claims: keepClaims, autoRenew: g.policy?.autoRenew ?? true };
  g.policy = policy;
  log(s, `${renewal ? 'Renovou' : 'Contratou'} seguro ${ins.name} (${COVERAGE[coverage].label})`, premium);
  return ok(`${renewal ? 'Seguro renovado' : 'Seguro contratado'}: ${ins.name}, ${COVERAGE[coverage].label}. ${payMode === 'avista' ? `${brl(premium)} à vista (7% off)` : `12x de ${brl(q.monthly, true)} em Contas`}.${q.franquia ? ` Franquia: ${brl(q.franquia)}.` : ''}`);
}

export function cancelInsurance(s: GameState) {
  const g = ensureGarage(s);
  if (!g.policy) return fail('Sem seguro.');
  const name = INSURERS.find((x) => x.id === g.policy!.insurerId)?.name;
  const loan = g.loan;
  clearCarLinks(s, true);
  g.loan = loan;
  return ok(`Seguro ${name} cancelado. Agora qualquer batida ou roubo sai do seu bolso.`);
}

function insuranceDaily(s: GameState) {
  const g = ensureGarage(s);
  const p = g.policy;
  if (!p) return;
  if (!s.car || s.car.plate !== p.plate) { g.policy = null; return; }
  // parcela atrasada 30 dias = apólice cancelada
  const late = billsOf(s, p.billIds).find((b) => !b.paid && b.overdueDays >= 30);
  if (late) {
    s.finance.bills = s.finance.bills.filter((b) => !(p.billIds.includes(b.id) && !b.paid && b.due > s.now));
    g.policy = null;
    notify(s, 'Seguro cancelado ❌', 'Parcela do seguro atrasada há 30 dias: a seguradora cancelou a apólice. Seu carro está descoberto.', 'perigo');
    return;
  }
  const left = Math.round((p.end - s.now) / DAY);
  if (left === 20) notify(s, 'Seguro vence em 20 dias', `${p.autoRenew ? 'A renovação automática está ligada (com a nova classe de bônus).' : 'Renove na Garagem para não ficar descoberto.'}`, 'alerta');
  if (s.now >= p.end) {
    g.bonus = p.claims === 0 ? Math.min(10, g.bonus + 1) : Math.max(0, g.bonus - 2 * p.claims);
    if (p.autoRenew) {
      const res = buyInsurance(s, p.insurerId, p.coverage, 'mensal', { type: 'saldo' }, true);
      notify(s, 'Seguro renovado 🔁', `${res.msg} Classe de bônus: ${g.bonus}.`, 'dinheiro');
    } else {
      g.policy = null;
      notify(s, 'Seguro venceu', 'Sua apólice acabou e o carro está sem seguro.', 'perigo');
    }
  }
}

// ---------- Multas e CNH ----------

export function finePrice(s: GameState, f: CarFine) {
  if (f.status !== 'aberta') return f.value;
  if (s.now > f.due) return f.value;
  return Math.round(f.value * (f.appealDenied ? 0.8 : 0.6) * 100) / 100;
}

export const openFines = (s: GameState) => (s.garage?.fines ?? []).filter((f) => f.status === 'aberta' || f.status === 'recurso');

/** Registra uma infração (a notificação chega 10 a 25 dias depois). */
export function addFine(s: GameState, infractionId: string, cityId: string) {
  const g = ensureGarage(s);
  const inf = infraction(infractionId);
  const r = R(s);
  const notifiedAt = s.now + r.int(10, 25) * DAY;
  const f: CarFine = {
    id: uid(s, 'mt'), infractionId, desc: inf.desc, level: inf.level, value: inf.value, points: inf.points, ...(inf.suspends ? { suspends: true } : {}),
    at: s.now, cityId, plate: s.car?.plate ?? '', notifiedAt, due: notifiedAt + 30 * DAY, status: 'a-caminho',
  };
  g.fines.unshift(f);
  g.fines = g.fines.slice(0, 80);
  return f;
}

export function cnhPoints(s: GameState) {
  const year = 365 * DAY;
  const list = (s.garage?.fines ?? []).filter((f) => (f.status === 'aberta' || f.status === 'paga') && !f.cleared && s.now - f.at < year);
  const points = list.reduce((a, f) => a + f.points, 0);
  const grav = list.filter((f) => f.level === 'gravissima').length;
  const limit = grav >= 2 ? 20 : grav === 1 ? 30 : 40;
  return { points, limit, grav };
}

export const cnhSuspended = (s: GameState) => !!s.garage && (!!(s.garage.suspendedUntil && s.now < s.garage.suspendedUntil) || !!s.garage.needsCourse);

/** Pode dirigir? (CNH ok). Usado por viagens, bicos e trajeto. */
export function driveBlock(s: GameState): string | null {
  const g = s.garage;
  if (!g) return null;
  if (g.suspendedUntil && s.now < g.suspendedUntil) return `CNH suspensa até ${fmtDate(g.suspendedUntil)}: você não pode dirigir.`;
  if (g.needsCourse) return 'CNH bloqueada: faça o curso de reciclagem (Garagem › Documentos) para voltar a dirigir.';
  return null;
}

function suspend(s: GameState, why: string) {
  const g = ensureGarage(s);
  g.suspendedUntil = s.now + 180 * DAY;
  g.needsCourse = true;
  for (const f of g.fines) if (f.status === 'aberta' || f.status === 'paga') f.cleared = true;
  s.needs.stress = clamp(s.needs.stress + 15);
  s.needs.happiness = clamp(s.needs.happiness - 12);
  notify(s, 'CNH suspensa 🚫', `${why} Seis meses sem dirigir (até ${fmtDate(g.suspendedUntil)}) e curso de reciclagem obrigatório. Viagens de carro e corridas de app ficam bloqueadas.`, 'perigo');
  log(s, `CNH suspensa: ${why}`);
}

export function payFine(s: GameState, id: string) {
  const g = ensureGarage(s);
  const f = g.fines.find((x) => x.id === id);
  if (!f || f.status !== 'aberta') return fail('Multa não disponível para pagamento.');
  const v = finePrice(s, f);
  const res = charge(s, v, 'transporte', `Multa: ${f.desc} (${f.plate})`);
  if (!res.ok) return fail(res.error!);
  f.status = 'paga';
  f.paidValue = v;
  return ok(`Multa paga: ${brl(v, true)}${v < f.value ? ` (desconto de ${brl(f.value - v, true)})` : ''}.`);
}

export function appealFine(s: GameState, id: string) {
  const g = ensureGarage(s);
  const f = g.fines.find((x) => x.id === id);
  if (!f || f.status !== 'aberta') return fail('Só dá para recorrer de multa aberta.');
  if (f.appealDenied) return fail('Você já recorreu dessa multa.');
  if (s.now > f.due) return fail('Prazo de recurso encerrado.');
  f.status = 'recurso';
  f.appealUntil = s.now + R(s).int(20, 40) * DAY;
  return ok(`Recurso enviado à JARI. Resposta até ${fmtDate(f.appealUntil)}. Recorrendo, você perde o desconto de 40% (se negar, fica 20%).`);
}

export function recycleCourse(s: GameState) {
  const g = ensureGarage(s);
  if (!g.needsCourse) return fail('Você não precisa do curso.');
  if (g.suspendedUntil && s.now < g.suspendedUntil) return fail(`Só depois do fim da suspensão (${fmtDate(g.suspendedUntil)}).`);
  const res = charge(s, 480, 'educacao', 'Curso de reciclagem para condutores infratores');
  if (!res.ok) return fail(res.error!);
  g.needsCourse = false;
  g.suspendedUntil = undefined;
  log(s, 'Curso de reciclagem concluído: CNH liberada', 480);
  return ok('Curso de reciclagem concluído e prova aprovada: CNH liberada. Dirija com calma!');
}

function finesDaily(s: GameState) {
  const g = ensureGarage(s);
  for (const f of g.fines) {
    if (f.status === 'a-caminho' && s.now >= f.notifiedAt) {
      f.status = 'aberta';
      f.due = s.now + 30 * DAY;
      notify(s, 'Multa chegou 📬', `${f.desc} em ${cityById(f.cityId).name} (${fmtDate(f.at)}). ${brl(f.value, true)} e ${f.points} pontos. Pagando pelo app até ${fmtDate(f.due)}: ${brl(f.value * 0.6, true)}.`, 'perigo');
      if (f.suspends) suspend(s, `Infração gravíssima com suspensão direta (${f.desc.toLowerCase()}).`);
      else {
        const c = cnhPoints(s);
        if (c.points >= c.limit && !cnhSuspended(s)) suspend(s, `Você chegou a ${c.points} pontos (limite ${c.limit}).`);
        else if (c.points >= c.limit - 8) notify(s, 'CNH no limite ⚠️', `${c.points} de ${c.limit} pontos em 12 meses. Mais uma multa e a carteira é suspensa.`, 'alerta');
      }
    } else if (f.status === 'recurso' && f.appealUntil && s.now >= f.appealUntil) {
      if (R(s).chance(0.25)) {
        f.status = 'cancelada';
        notify(s, 'Recurso aceito ✅', `A multa "${f.desc}" foi cancelada. Sem pagar e sem pontos.`, 'sucesso');
      } else {
        f.status = 'aberta';
        f.appealDenied = true;
        f.due = s.now + 15 * DAY;
        notify(s, 'Recurso negado', `"${f.desc}": pague até ${fmtDate(f.due)} com 20% de desconto (${brl(f.value * 0.8, true)}).`, 'alerta');
        const c = cnhPoints(s);
        if (c.points >= c.limit && !cnhSuspended(s)) suspend(s, `Você chegou a ${c.points} pontos (limite ${c.limit}).`);
      }
    } else if (f.status === 'aberta' && Math.round((f.due - s.now) / DAY) === 3) {
      notify(s, 'Multa vence em 3 dias', `"${f.desc}": ${brl(finePrice(s, f), true)} com desconto até ${fmtDate(f.due)}.`, 'alerta');
    }
  }
  if (g.suspendedUntil && Math.abs(g.suspendedUntil - s.now) < DAY / 2 && g.needsCourse) notify(s, 'Suspensão acabou', 'Falta só o curso de reciclagem para voltar a dirigir (Garagem › Documentos).', 'info');
}

// ---------- Pátio do Detran ----------

export const TOW_FEE = 250;
export const YARD_DAY = 65;

export function impound(s: GameState, why: string) {
  if (!s.car || s.car.impoundedAt) return;
  s.car.impoundedAt = s.now;
  s.needs.stress = clamp(s.needs.stress + 12);
  notify(s, 'Carro guinchado para o pátio 🚛', `${why} Para retirar: licenciamento em dia, guincho (${brl(TOW_FEE)}) e ${brl(YARD_DAY)} por dia de pátio.`, 'perigo');
  log(s, `Carro removido ao pátio: ${why}`);
}

export function yardCost(s: GameState) {
  const t = s.car?.impoundedAt;
  if (!t) return 0;
  return TOW_FEE + YARD_DAY * Math.max(1, Math.ceil((s.now - t) / DAY));
}

export function retrieveCar(s: GameState) {
  const c = s.car;
  if (!c?.impoundedAt) return fail('O carro não está no pátio.');
  const { y } = dateParts(s.now);
  if (!licensed(s, y)) return fail('Licencie o carro antes de retirar do pátio (Garagem › Documentos).');
  const cost = yardCost(s);
  const res = charge(s, cost, 'transporte', `Guincho e diárias do pátio — ${c.plate}`);
  if (!res.ok) return fail(res.error!);
  c.impoundedAt = undefined;
  log(s, 'Retirou o carro do pátio', cost);
  return ok(`Carro liberado do pátio por ${brl(cost)}.`);
}

// ---------- Diário ----------

export function carCostsDaily(s: GameState) {
  const g = ensureGarage(s);
  finesDaily(s);
  insuranceDaily(s);
  const c = s.car;
  if (!c) return;
  const { y, m, d } = dateParts(s.now);
  if (m === 1 && d >= 2) launchIpva(s, y);
  // licenciamento: aviso no mês do final da placa e no vencimento
  const month = LICENSING_MONTH[plateFinal(c.plate)] ?? 12;
  if (!licensed(s, y) && m === month && d === 1) {
    const block = licensingBlockers(s);
    notify(s, `Licenciamento ${y} 📄`, `Placa final ${plateFinal(c.plate)}: licencie até o fim do mês (${brl(LICENSING_FEE)}).${block.length ? ` Antes, quite: ${block.join(' e ')}.` : ''}`, 'alerta');
  }
  if (!licensed(s, y) && Math.round((licensingDeadline(s, y) - s.now) / DAY) === 0) {
    notify(s, 'Licenciamento vence hoje!', 'Sem o CRLV em dia, uma blitz leva o carro para o pátio.', 'perigo');
  }
  // dívida antiga de IPVA: dívida ativa derruba o score
  for (const k of Object.keys(g.docs)) {
    for (const b of billsOf(s, g.docs[k].ipva)) if (!b.paid && b.overdueDays === 60) {
      s.finance.creditScore = clamp(s.finance.creditScore - 60, 0, 1000);
      notify(s, 'IPVA na dívida ativa', `${b.name} está atrasado há 60 dias e foi inscrito na dívida ativa (score caiu).`, 'perigo');
    }
  }
}

// ---------- Resumo mensal (para a tela) ----------

/** Custo mensal médio de ter o carro (sem combustível). */
export function monthlyCarCost(s: GameState) {
  const c = s.car;
  if (!c) return { ipva: 0, seguro: 0, parcela: 0, licenca: 0, tag: 0, total: 0 };
  const { y } = dateParts(s.now);
  const g = ensureGarage(s);
  const ipva = ipvaFor(s, y) / 12;
  const seguro = insuranceActive(s) ? g.policy!.premium / 12 : 0;
  const parcela = g.loan?.monthly ?? 0;
  const licenca = LICENSING_FEE / 12;
  const tag = TOLL_TAGS.find((x) => x.id === g.tag)?.monthly ?? 0;
  return { ipva, seguro, parcela, licenca, tag, total: ipva + seguro + parcela + licenca + tag };
}


/** Custo mensal aproximado dos veículos parados na garagem (sem trocar o ativo). */
export function fleetMonthlyCost(s: GameState) {
  const g = ensureGarage(s);
  const { y } = dateParts(s.now);
  let total = 0;
  for (const v of g.stash ?? []) {
    const mdl = carModel(v.car.modelId);
    const ipva = carValue(s, v.car, mk(y, 1, 1)) * ipvaRate(homeState(s), mdl?.segment ?? 'hatch') / 12;
    total += ipva + (v.policy && v.policy.end > s.now ? v.policy.premium / 12 : 0) + (v.loan?.monthly ?? 0) + LICENSING_FEE / 12;
  }
  return total + (g.extraSpots ?? 0) * 250;
}
