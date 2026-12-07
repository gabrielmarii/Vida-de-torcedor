// Viagens ao exterior: documentos (RG/passaporte), câmbio simulado, IOF e
// efeitos da altitude. Regras baseadas nas orientações oficiais para
// brasileiros na América do Sul; prazos e cotações são do jogo.

import { cityById, crossesBorder } from '../data/cities';
import { COUNTRIES, IOF_CARD, PASSPORT_DAYS, PASSPORT_FEE, PASSPORT_YEARS, RG_DAYS, RG_FEE, RG_TRAVEL_YEARS, US_VISA_DAYS, US_VISA_FEE_USD, US_VISA_YEARS, countryOf } from '../data/international';
import { charge } from './finance';
import { createRng, hashSeed } from './rng';
import { DAY, fmtDate, startOfDay } from './time';
import type { GameState, TransportOption, TravelDocs } from './types';
import { brl, clamp, notify } from './util';

const YEAR = 365.25 * DAY;

// ---------- Documentos ----------

/** Saves antigos e jogos novos: RG com data de emissão sorteada (pode estar velho). */
export function ensureDocs(s: GameState): TravelDocs {
  if (s.docs) return s.docs;
  const rng = createRng(hashSeed('docs', s.createdAt));
  const adult = s.character.birth + 18 * YEAR;
  const issued = Math.max(adult, startOfDay(s.now) - Math.round(rng.int(1, 14) * YEAR + rng.int(0, 300) * DAY));
  s.docs = { rgIssued: issued, passport: null };
  return s.docs;
}

export const rgValidAt = (d: TravelDocs, t: number) => t < d.rgIssued + RG_TRAVEL_YEARS * YEAR || (d.rgReadyAt != null && d.rgReadyAt <= t);
export const passportValidAt = (d: TravelDocs, t: number) => (!!d.passport && d.passport.expires > t) || (d.passportReadyAt != null && d.passportReadyAt <= t);

export interface DocCheck { ok: boolean; doc: 'RG' | 'Passaporte' | null; msg: string }

export const usVisaValidAt = (d: TravelDocs, t: number) => (!!d.usVisa && d.usVisa.expires > t) || (d.usVisaReadyAt != null && d.usVisaReadyAt <= t);

/** Que documento vale para entrar no país num instante (sem país: América do Sul). */
export function docCheck(s: GameState, t: number, country?: string): DocCheck {
  const d = ensureDocs(s);
  const info = country ? countryOf(country) : null;
  if (info?.passportOnly) {
    if (!passportValidAt(d, t)) return { ok: false, doc: null, msg: `Para entrar ${info.prep ?? (info.name === 'Estados Unidos' ? 'nos Estados Unidos' : `no ${info.name}`)} o RG não vale: só com passaporte. ${d.passportReadyAt ? `O seu fica pronto em ${fmtDate(d.passportReadyAt)}: tarde demais para essa data.` : 'Peça o seu em Viagens › Exterior.'}` };
    if (info.visa === 'EUA' && !usVisaValidAt(d, t)) return { ok: false, doc: null, msg: `Brasileiro precisa de visto americano (B1/B2). ${d.usVisaReadyAt ? `O seu sai em ${fmtDate(d.usVisaReadyAt)}: tarde demais para essa data.` : 'Agende a entrevista em Viagens › Exterior.'}` };
    return { ok: true, doc: 'Passaporte', msg: info.visa ? 'Passaporte e visto americano válidos.' : 'Passaporte válido.' };
  }
  if (passportValidAt(d, t)) return { ok: true, doc: 'Passaporte', msg: 'Passaporte válido.' };
  if (rgValidAt(d, t)) return { ok: true, doc: 'RG', msg: 'RG emitido há menos de 10 anos: vale nos países da América do Sul.' };
  const pending = [d.rgReadyAt && `RG novo fica pronto em ${fmtDate(d.rgReadyAt)}`, d.passportReadyAt && `passaporte fica pronto em ${fmtDate(d.passportReadyAt)}`].filter(Boolean).join(' e ');
  return { ok: false, doc: null, msg: `Seu RG tem mais de 10 anos e não vale para sair do Brasil. ${pending ? `O ${pending}: tarde demais para essa data.` : 'Tire um RG novo (CIN) ou o passaporte em Viagens › Exterior.'}` };
}

/** País estrangeiro da viagem (destino, ou origem na volta para o Brasil). */
export const tripCountry = (o: TransportOption) => {
  const to = cityById(o.toCity).country;
  return to !== 'Brasil' ? to : cityById(o.fromCity).country;
};

/** Visto americano: paga a taxa MRV (convertida do dólar) e espera a entrevista no consulado. */
export function requestUsVisa(s: GameState): { ok: boolean; msg: string } {
  const d = ensureDocs(s);
  if (d.usVisaReadyAt) return { ok: false, msg: `Seu visto sai em ${fmtDate(d.usVisaReadyAt)}.` };
  if (d.usVisa && d.usVisa.expires - s.now > YEAR) return { ok: false, msg: `Seu visto vale até ${fmtDate(d.usVisa.expires)}.` };
  if (!d.passport && !d.passportReadyAt) return { ok: false, msg: 'Primeiro tire o passaporte: o visto é colado nele.' };
  const fee = Math.round((US_VISA_FEE_USD / fxRate('USD', s.now)) * 100) / 100;
  const r = charge(s, fee, 'outros', `Taxa do visto americano (MRV, US$ ${US_VISA_FEE_USD})`);
  if (!r.ok) return { ok: false, msg: r.error! };
  const rng = createRng(hashSeed('visa', s.createdAt, Math.floor(s.now / DAY)));
  if (rng.chance(0.08)) return { ok: true, msg: `Taxa paga (${brl(fee, true)}), mas o consulado negou o visto (seção 214b). Dá para tentar de novo, pagando outra taxa.` };
  d.usVisaReadyAt = Math.max(startOfDay(s.now) + US_VISA_DAYS * DAY, d.passportReadyAt ?? 0) + 10 * 3600_000;
  return { ok: true, msg: `Taxa paga (${brl(fee, true)}). Entrevista no consulado agendada; o passaporte com o visto volta em ${fmtDate(d.usVisaReadyAt)}.` };
}

export const isIntlTrip = (o: TransportOption) => crossesBorder(o.fromCity, o.toCity);

/** Pede o passaporte na Polícia Federal: paga a taxa e fica pronto em alguns dias. */
export function requestPassport(s: GameState): { ok: boolean; msg: string } {
  const d = ensureDocs(s);
  if (d.passportReadyAt) return { ok: false, msg: `Seu passaporte já está a caminho (pronto em ${fmtDate(d.passportReadyAt)}).` };
  if (d.passport && d.passport.expires - s.now > YEAR) return { ok: false, msg: `Seu passaporte vale até ${fmtDate(d.passport.expires)}.` };
  const r = charge(s, PASSPORT_FEE, 'outros', 'Taxa do passaporte (GRU da Polícia Federal)');
  if (!r.ok) return { ok: false, msg: r.error! };
  d.passportReadyAt = startOfDay(s.now) + PASSPORT_DAYS * DAY + 10 * 3600_000;
  return { ok: true, msg: `Taxa paga (${brl(PASSPORT_FEE, true)}). Atendimento agendado na PF; o passaporte fica pronto em ${fmtDate(d.passportReadyAt)}.` };
}

/** Pede a Carteira de Identidade Nacional (RG novo). */
export function requestRg(s: GameState): { ok: boolean; msg: string } {
  const d = ensureDocs(s);
  if (d.rgReadyAt) return { ok: false, msg: `Seu RG novo fica pronto em ${fmtDate(d.rgReadyAt)}.` };
  if (s.now - d.rgIssued < YEAR) return { ok: false, msg: 'Seu RG é novinho: não precisa de outro.' };
  if (RG_FEE) {
    const r = charge(s, RG_FEE, 'outros', 'Carteira de Identidade Nacional');
    if (!r.ok) return { ok: false, msg: r.error! };
  }
  d.rgReadyAt = startOfDay(s.now) + RG_DAYS * DAY + 10 * 3600_000;
  return { ok: true, msg: `Pedido feito no posto de identificação (1ª via da CIN é gratuita). Fica pronto em ${fmtDate(d.rgReadyAt)}.` };
}

/** Todo dia: documentos que ficaram prontos. */
export function docsDaily(s: GameState) {
  const d = ensureDocs(s);
  if (d.passportReadyAt && d.passportReadyAt <= s.now + DAY) {
    const at = d.passportReadyAt;
    d.passport = { number: `G${String(Math.abs(hashSeed('pass', s.createdAt, at)) % 10_000_000).padStart(7, '0')}`, issued: at, expires: at + PASSPORT_YEARS * YEAR };
    delete d.passportReadyAt;
    notify(s, 'Passaporte pronto 🛂', `Passaporte nº ${d.passport.number} retirado, válido até ${fmtDate(d.passport.expires)}. A América do Sul te espera!`, 'sucesso');
  }
  if (d.usVisaReadyAt && d.usVisaReadyAt <= s.now + DAY) {
    d.usVisa = { issued: d.usVisaReadyAt, expires: d.usVisaReadyAt + US_VISA_YEARS * YEAR };
    delete d.usVisaReadyAt;
    notify(s, 'Visto americano aprovado 🇺🇸', `O passaporte voltou do consulado com o visto B1/B2, válido até ${fmtDate(d.usVisa.expires)}.`, 'sucesso');
  }
  if (d.rgReadyAt && d.rgReadyAt <= s.now + DAY) {
    d.rgIssued = d.rgReadyAt;
    delete d.rgReadyAt;
    notify(s, 'RG novo pronto 🪪', 'Carteira de Identidade Nacional retirada: vale para viajar pela América do Sul por 10 anos.', 'sucesso');
  }
}

// ---------- Câmbio ----------

/** Cotação do dia (unidades da moeda por R$ 1), com variação simulada. */
export function fxRate(currency: string, t: number) {
  const c = Object.values(COUNTRIES).find((x) => x.currency === currency);
  if (!c || currency === 'BRL') return 1;
  const day = Math.floor(t / DAY);
  const noise = createRng(hashSeed('fx', currency, day)).next() - 0.5;
  const wave = Math.sin(day / 29 + currency.charCodeAt(0)) * 0.04 + Math.sin(day / 7 + currency.charCodeAt(1)) * 0.012;
  return c.perBrl * (1 + wave + noise * 0.01);
}

/** Variação em relação a 7 dias antes (positivo = o real vale mais). */
export function fxTrend(currency: string, t: number) {
  const now = fxRate(currency, t);
  const before = fxRate(currency, t - 7 * DAY);
  return (now - before) / before;
}

export function fmtLocal(amount: number, currency: string) {
  const c = Object.values(COUNTRIES).find((x) => x.currency === currency)!;
  const digits = amount >= 1000 ? 0 : 2;
  return `${c.symbol} ${amount.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} (${currency})`;
}

/** Valor em reais convertido para a moeda da cidade (texto), ou null no Brasil. */
export function localPrice(cityId: string, brlValue: number, t: number) {
  const c = countryOf(cityById(cityId).country);
  if (c.currency === 'BRL') return null;
  return fmtLocal(brlValue * fxRate(c.currency, t), c.currency);
}

/**
 * Gasto feito no exterior: converte para a moeda local na descrição e soma o IOF
 * do cartão. No Brasil, cobra normal.
 */
export function abroadCost(cityId: string, brlValue: number, t: number) {
  const city = cityById(cityId);
  if (city.country === 'Brasil') return { total: Math.round(brlValue * 100) / 100, note: '' };
  const total = Math.round(brlValue * (1 + IOF_CARD) * 100) / 100;
  return { total, note: ` • ${localPrice(cityId, brlValue, t)} + IOF ${(IOF_CARD * 100).toFixed(1).replace('.', ',')}%` };
}

// ---------- Altitude ----------

/** Chegada a cidade alta: cansaço, falta de ar e dor de cabeça (soroche). */
export function altitudeOnArrive(s: GameState, cityId: string) {
  const alt = cityById(cityId).altitude ?? 0;
  if (alt < 2500) return;
  const hit = alt > 3500 ? 25 : 15;
  s.needs.energy = clamp(s.needs.energy - hit);
  s.needs.health = clamp(s.needs.health - hit / 3);
  notify(s, `Altitude: ${alt.toLocaleString('pt-BR')} m ⛰️`, `${cityById(cityId).name} cansa: falta de ar e dor de cabeça (soroche). Beba água, coma leve e evite correr. Chá de coca/muña ajuda os locais.`, 'alerta');
}

/** Anos completos entre duas datas. */
export const yearsSince = (t0: number, t1: number) => Math.floor((t1 - t0) / YEAR);
