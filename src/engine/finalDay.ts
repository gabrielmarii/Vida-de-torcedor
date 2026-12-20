// Semana da final: eventos especiais ANTES e DEPOIS de cada decisão do seu
// time (finais de Estadual, Copa do Brasil, Libertadores, Sul-Americana,
// Intercontinental, Mundial e a rodada decisiva do Brasileirão/Série B).
//
// Antes: clima da semana e folga no trabalho, ingresso disputado (fila virtual
// ou cambista), viagem/caravana, resenha dos amigos e a véspera.
// Depois: festa ou luto, camisa de campeão, desfile no dia seguinte, mídia,
// cartaz na estante e memória. Tudo integrado a ingressos, finanças, trabalho,
// Resenha, viagens e estante. O módulo é "observador": sim.ts chama
// finalDayStep a cada passo; o estado mora em s.finalDay (ensureFinalDay migra).

import { scanWindow } from './scan';
import { cupTheme } from '../data/nations';
import { FINAL_THEMES, FINAL_THEME_FALLBACK, type FinalTheme } from '../data/finalThemes';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { ticketPrice, sectorsFor, salesOpen } from './actions';
import { chargeAny } from './sim';
import { addNews, isFinal, matchWinner, tieWinner } from './league';
import { clubHue, recordMemory } from './memories';
import { addMoment, chatForPerson, ensurePhone, pushMsg } from './phone';
import { BOSS, syncBossChat } from './conversa';
import { freqMult } from './chatSpont';
import { myOrg, torcidaActive, addPresence } from './torcida';
import { requestDayOff, shiftOn } from './work';
import { DAY, HOUR, dayKey, fmtDate, fmtTime, fmtWeekdayDate, hourOf, startOfDay } from './time';
import { venueOf } from './world';
import type { Fixture, GameState, Person } from './types';
import { R, clamp, notify, uid } from './util';

export type FinalOutcome = 'campeao' | 'vice' | 'V' | 'E' | 'D';

export interface FinalRun {
  fixtureId: string;
  themeId: string;
  season: number;
  /** etapas já disparadas (evita repetir eventos) */
  sent: string[];
  spent: number;
  folga?: boolean;
  via?: 'compra' | 'fila' | 'cambista';
  galera?: boolean;
  outcome?: FinalOutcome;
  /** texto do placar, guardado para a estante */
  score?: string;
  /** o que você fez depois do jogo */
  after?: string;
  paradeDone?: boolean;
}

export interface FinalDayState { runs: FinalRun[] }

export function ensureFinalDay(s: GameState): FinalDayState {
  if (!s.finalDay || !Array.isArray(s.finalDay.runs)) s.finalDay = { runs: [] };
  return s.finalDay;
}

// ---------- Qual decisão é? ----------

const isMine = (s: GameState, f: Fixture) => f.home === s.character.clubId || f.away === s.character.clubId;

// maior rodada por campeonato: calculada uma vez por calendário (antes varria todos os jogos a cada consulta)
let maxKey = '';
const maxMemo: Record<string, number> = {};
function maxRound(s: GameState, comp: string): number {
  const fx = s.league.fixtures;
  const key = `${s.league.season}|${fx.length}|${fx[0]?.id}|${fx[fx.length - 1]?.id}`;
  if (key !== maxKey) { maxKey = key; for (const k of Object.keys(maxMemo)) delete maxMemo[k]; }
  if (maxMemo[comp] === undefined) {
    let max = 0;
    for (const x of fx) if (x.comp === comp && !x.stage && x.round > max) max = x.round;
    maxMemo[comp] = max;
  }
  return maxMemo[comp];
}

/** Última rodada do campeonato de pontos corridos (Brasileirão ou Série B). */
function isDecider(s: GameState, f: Fixture): boolean {
  if ((f.comp !== 'brasileirao' && f.comp !== 'serie-b') || f.stage) return false;
  return f.round === maxRound(s, f.comp);
}

/** Id do tema visual da partida ou null se for um jogo comum. */
export function finalThemeId(s: GameState, f: Fixture): string | null {
  if (isFinal(f)) {
    if (f.comp === 'selecoes') return cupTheme(f.cup ?? 'copa-mundo');
    if (f.comp === 'estadual') return f.group === 'SP' ? 'estadual-sp' : 'estadual';
    return FINAL_THEMES[f.comp] ? f.comp : 'estadual';
  }
  if (isDecider(s, f) && isMine(s, f)) return f.comp;
  return null;
}

export function finalThemeFor(s: GameState, f: Fixture): FinalTheme | null {
  const id = finalThemeId(s, f);
  return id ? FINAL_THEMES[id] ?? FINAL_THEME_FALLBACK : null;
}

export const themeById = (id: string): FinalTheme => FINAL_THEMES[id] ?? FINAL_THEME_FALLBACK;

/** O rótulo do cartaz: final ou rodada decisiva. */
export const isDecisiveRound = (s: GameState, f: Fixture) => !isFinal(f) && isDecider(s, f);

/** Decisões do seu time: próximas e as recém-jogadas (para o cartaz do Início/Decisões). */
export function myFinals(s: GameState): Fixture[] {
  return s.league.fixtures
    .filter((f) => isMine(s, f) && finalThemeId(s, f) && (!f.played || s.now - f.kickoff < 4 * DAY))
    .sort((a, b) => a.kickoff - b.kickoff);
}

export function nextMyFinal(s: GameState, withinDays = 400): Fixture | undefined {
  return myFinals(s).find((f) => !f.played && f.kickoff - s.now < withinDays * DAY);
}

// ---------- Preparativos (lista exibida no cartaz) ----------

export interface PrepItem { key: string; emoji: string; label: string; done: boolean; hint?: string }

const ticketOf = (s: GameState, f: Fixture) => s.tickets.find((t) => t.fixtureId === f.id && (t.status === 'valido' || t.status === 'usado'));

export function hasTripTo(s: GameState, f: Fixture): boolean {
  const city = venueOf(f).cityId;
  return s.bookings.some((b) => b.status !== 'cancelada' && b.status !== 'perdida' && (b.tripTag === f.id || (b.option.toCity === city && b.option.arrive <= f.kickoff && b.option.arrive > f.kickoff - 4 * DAY)));
}

export function finalPrep(s: GameState, f: Fixture): PrepItem[] {
  const run = (s.finalDay?.runs ?? []).find((r) => r.fixtureId === f.id);
  const out: PrepItem[] = [{ key: 'ingresso', emoji: '🎟️', label: 'Ingresso', done: !!ticketOf(s, f), hint: ticketOf(s, f) ? undefined : 'Meu Time › Ingressos' }];
  if (venueOf(f).cityId !== s.character.homeCityId) out.push({ key: 'viagem', emoji: '🚌', label: 'Viagem', done: hasTripTo(s, f), hint: 'Viagens › Planejar' });
  if (s.job && shiftOn(s.job, f.kickoff)) out.push({ key: 'folga', emoji: '💼', label: 'Folga', done: !!run?.folga || s.job.dayOffs.includes(dayKey(f.kickoff)), hint: 'Você trabalha nesse dia' });
  out.push({ key: 'galera', emoji: '👥', label: 'Galera', done: !!run?.galera || !!ticketOf(s, f)?.companions.length });
  return out;
}

// ---------- Estado de cada decisão ----------

function runOf(s: GameState, f: Fixture): FinalRun {
  const st = ensureFinalDay(s);
  let r = st.runs.find((x) => x.fixtureId === f.id);
  if (!r) {
    r = { fixtureId: f.id, themeId: finalThemeId(s, f) ?? 'estadual', season: s.league.season, sent: [], spent: 0 };
    st.runs.push(r);
    if (st.runs.length > 60) st.runs.splice(0, st.runs.length - 60);
  }
  return r;
}

const fixtureOf = (s: GameState, id: string) => s.league.fixtures.find((f) => f.id === id);
const mark = (r: FinalRun, k: string) => { if (!r.sent.includes(k)) r.sent.push(k); };

function friendsOf(s: GameState, n = 3): Person[] {
  return s.people.filter((p) => (p.role === 'amigo' || p.role === 'parceiro' || p.role === 'irmao') && p.affinity >= 25).sort((a, b) => b.affinity - a.affinity).slice(0, n);
}

function say(s: GameState, who: Person, text: string) {
  ensurePhone(s);
  pushMsg(s, chatForPerson(s, who.id), who.id, text);
}

const where = (f: Fixture) => `${venueOf(f).stadium}, ${cityById(venueOf(f).cityId).name}`;
const vs = (f: Fixture) => `${clubById(f.home).short} x ${clubById(f.away).short}`;
const nowLabel = (f: Fixture) => (isFinal(f) ? 'final' : 'rodada decisiva');

// ---------- Passo da simulação ----------

function push(s: GameState, f: Fixture, key: string, emoji: string, title: string, body: string, options: { label: string; action: string; hint?: string }[]) {
  const th = finalThemeFor(s, f)!;
  s.pendingEvents.push({ id: `ev-fd-${key}-${f.id}`, t: s.now, title, emoji, body, options, data: { fixtureId: f.id, themeId: th.id } });
}

export function finalDayStep(s: GameState, _t0: number, t1: number) {
  const mine = my(s);
  // filtros baratos na lista original: este passo roda a cada 15 minutos do jogo
  scanWindow(s.league.fixtures, t1 - 4 * DAY, t1 + 8 * DAY, (f) => {
    if (f.home !== mine && f.away !== mine) return;
    const left = f.kickoff - t1;
    if (f.played ? t1 - f.kickoff >= 4 * DAY : left <= 0 || left > 8 * DAY) return;
    if (!finalThemeId(s, f)) return;
    if (!f.played) preFinal(s, f, runOf(s, f), left, t1);
    else postFinal(s, f, runOf(s, f), t1);
  });
}

function preFinal(s: GameState, f: Fixture, run: FinalRun, left: number, t1: number) {
  if (left < 3 * HOUR) return;
  const th = finalThemeFor(s, f)!;
  const hour = hourOf(t1);
  const awake = hour >= 8 && hour <= 21;
  const city = venueOf(f).cityId;
  const t = ticketOf(s, f);
  // semana da final: clima, folga e pressão no trabalho
  if (left <= 7 * DAY && !run.sent.includes('semana') && awake) {
    mark(run, 'semana');
    const works = !!s.job && !!shiftOn(s.job, f.kickoff) && !s.job.dayOffs.includes(dayKey(f.kickoff));
    if (works) { syncBossChat(s); const c = s.phone.chats.find((x) => x.id === BOSS); if (c) pushMsg(s, c, BOSS, `Vi que o seu time tem ${nowLabel(f)} ${fmtWeekdayDate(f.kickoff)}. Se for faltar, me avisa com antecedência, tá? Preciso fechar a escala.`); }
    push(s, f, 'semana', th.emoji, `Semana da ${isFinal(f) ? 'final' : 'rodada decisiva'}: ${th.name}`,
      `${vs(f)} em ${fmtWeekdayDate(f.kickoff)}, ${fmtTime(f.kickoff)}, no ${where(f)}. ${th.anthem}${works ? ` Atenção: você trabalha nesse dia.` : ''}`,
      [{ label: '🎉 Entrar no clima (decorar casa e camisa)', action: 'fd:clima', hint: 'R$ 120' }, ...(works ? [{ label: '💼 Pedir folga ao chefe', action: 'fd:folga', hint: 'pode ser negado' }] : []), { label: '😮‍💨 Manter a calma, é só mais um jogo', action: 'fd:ok' }]);
    return;
  }
  // ingresso disputado
  if (left <= 5 * DAY && !t && salesOpen(s, f) && !run.sent.includes('ingresso') && awake) {
    mark(run, 'ingresso');
    const price = cheapest(s, f);
    push(s, f, 'ingresso', '🎟️', 'Ingressos disputadíssimos',
      `A procura pela ${nowLabel(f)} explodiu e o site do clube está fora do ar de tanta gente. Fila virtual de ${clubById(my(s)).short}: chance depende do seu sócio-torcedor, da organizada e da reputação. Cambista vende por ${price.cambista}.`,
      [{ label: '🖥️ Entrar na fila virtual', action: 'fd:fila', hint: `${brlN(price.value)} se conseguir` }, { label: '🕶️ Comprar do cambista', action: 'fd:cambista', hint: `${brlN(price.cambista)} • risco de golpe` }, { label: '📺 Ver pela TV mesmo', action: 'fd:ok' }]);
    return;
  }
  if (left <= 2 * DAY && !t && run.sent.includes('fila-falhou') && !run.sent.includes('cambista2') && awake) {
    mark(run, 'cambista2');
    const price = cheapest(s, f);
    push(s, f, 'cambista', '🕶️', 'Última chance de ingresso',
      `A fila virtual não deu. Um cambista de confiança de um amigo avisa que ainda tem lugar por ${brlN(price.cambista)}. Vale o risco?`,
      [{ label: `🕶️ Comprar (${brlN(price.cambista)})`, action: 'fd:cambista' }, { label: '📺 Ver pela TV', action: 'fd:ok' }]);
    return;
  }
  // viagem / caravana
  if (left <= 4 * DAY && city !== s.character.homeCityId && !hasTripTo(s, f) && !run.sent.includes('viagem') && awake) {
    mark(run, 'viagem');
    const org = torcidaActive(s) ? myOrg(s) : undefined;
    push(s, f, 'viagem', '🚌', `Rumo a ${cityById(city).name}`,
      `A ${nowLabel(f)} é em ${cityById(city).name} e você ainda não tem passagem.${org ? ` A ${org.short} fretou ônibus: veja a caravana oficial em Viagens.` : ' Veja ônibus, voo ou carro em Viagens › Planejar, e volte cedo para o trabalho.'}`,
      [{ label: '👥 Chamar a galera para ir junto', action: 'fd:galera' }, { label: '🧭 Vou olhar as viagens', action: 'fd:ok', hint: 'Viagens › Planejar' }]);
    return;
  }
  // resenha dos amigos, 3 dias antes
  if (left <= 3 * DAY && !run.sent.includes('resenha3') && awake) {
    mark(run, 'resenha3');
    if (freqMult(s) > 0) {
      for (const p of friendsOf(s, 3)) say(s, p, [`${th.kicker}!! Não dorme essa semana kkk 😂`, `Já separei a camisa pra ${nowLabel(f)}. Tá pronto(a)?`, `Só se fala em ${th.fanTag} aqui no trabalho 🔥`][p.id.length % 3]);
    }
  }
  // véspera
  if (left <= 30 * HOUR && !run.sent.includes('vespera') && (hour >= 14 && hour <= 22)) {
    mark(run, 'vespera');
    if (freqMult(s) > 0) for (const p of friendsOf(s, 2)) say(s, p, `Amanhã é dia! ${th.emoji} Confirma o horário com a gente.`);
    push(s, f, 'vespera', '🌙', `Véspera: ${th.kicker.toLowerCase()}`,
      `Faltam poucas horas para ${vs(f)}. O coração não deixa dormir. Como passar a noite?`,
      [{ label: '🍖 Churrasco com a galera', action: 'fd:churrasco', hint: 'R$ 90' }, { label: '🙏 Vigília e promessa', action: 'fd:vigilia', hint: 'nervos à flor da pele' }, { label: '😴 Dormir cedo', action: 'fd:dormir', hint: 'energia' }]);
  }
}

const my = (s: GameState) => s.character.clubId;
const brlN = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

function cheapest(s: GameState, f: Fixture) {
  const secs = sectorsFor(s, f);
  const sec = secs.reduce((a, b) => (b.price < a.price ? b : a), secs[0]);
  return { sector: sec.id, value: sec.price, cambista: Math.round(ticketPrice(s, f, sec.id) * 2.8) };
}

function postFinal(s: GameState, f: Fixture, run: FinalRun, t1: number) {
  const th = finalThemeFor(s, f)!;
  const mine = my(s);
  if (!run.outcome) {
    if (t1 < f.kickoff + 118 * 60_000) return;
    if (s.pendingEvents.some((e) => e.id.startsWith('ev-md-'))) return;
    const final = isFinal(f);
    const winner = final ? tieWinner(s.league, f) : matchWinner(f);
    const result: 'V' | 'E' | 'D' = matchWinner(f) === mine ? 'V' : matchWinner(f) === null ? 'E' : 'D';
    run.outcome = final ? (winner === mine ? 'campeao' : 'vice') : result;
    run.score = `${vs(f)} ${f.hg} x ${f.ag}${f.pens ? ` (pên. ${f.pens[0]}x${f.pens[1]})` : ''}`;
    const camp = run.outcome === 'campeao';
    const lost = run.outcome === 'vice' || run.outcome === 'D';
    const opp = clubById(f.home === mine ? f.away : f.home);
    // mídia
    addNews(s, mine, camp ? `${clubById(mine).name} conquista a ${th.trophy}!` : lost ? `${clubById(mine).name} fica pelo caminho: ${th.name}` : `${th.name}: ${vs(f)}`, `${run.score}. ${camp ? 'Festa, taça levantada e a torcida na rua.' : 'A imprensa repercute a decisão.'}`, camp ? 'titulo' : 'resultado');
    // cartaz guardado
    s.inventory.push({ id: uid(s, 'i'), itemId: 'poster-final', name: `Cartaz: ${th.finalName} ${s.league.season}`, category: 'historico', acquiredAt: s.now, note: `${run.score} • ${camp ? 'CAMPEÃO' : lost ? 'derrota' : 'jogo disputado'}`, displayed: camp, value: 0 });
    recordMemory(s, {
      key: `final-${f.id}`, category: camp ? 'titulo' : 'estadio', art: camp ? '🏆' : th.emoji, hue: clubHue(s), place: venueOf(f).stadium,
      title: camp ? `Campeão: ${th.name} ${s.league.season}` : `${th.finalName} ${s.league.season}`,
      desc: camp ? `${run.score}. A taça veio e a cidade parou.` : `${run.score}. ${lost ? 'A decisão escapou, mas a história fica.' : 'Uma tarde para nunca esquecer.'}`,
      details: [{ label: 'Adversário', value: opp.name }, { label: 'Placar', value: run.score }, ...(run.spent ? [{ label: 'Gasto com a final', value: brlN(run.spent) }] : [])],
    });
    // Resenha
    for (const p of friendsOf(s, 3)) {
      const m = camp ? [`CAMPEÃO!!! 🏆🏆🏆 Não acredito!`, `É NOSSO!!! ${th.trophy}!! 😭`, `Me liga!! Tô gritando até agora 😂`] : lost ? [`Poxa… foi por pouco. Vem desabafar comigo.`, `Dói demais. Mas a gente volta.`, `Sem palavras… 💔`] : [`Que jogo, hein!`, `Agora é aguardar o resto da rodada…`, `Que nervoso, meu Deus.`];
      say(s, p, m[p.id.length % 3]);
    }
    const mae = s.people.find((p) => p.role === 'mae');
    if (mae && camp) say(s, mae, `Parabéns, meu filho${s.character.gender === 'f' ? 'a' : ''}! Vi tudo pela TV 🏆❤️`);
    if (s.job && camp) { syncBossChat(s); const c = s.phone.chats.find((x) => x.id === BOSS); if (c) pushMsg(s, c, BOSS, `Parabéns pelo título! Mas amanhã a gente trabalha, hein? 😅`); }
    const ev = camp
      ? { title: `CAMPEÃO! ${th.trophy} 🏆`, emoji: '🏆', body: `${run.score}. A cidade vai virar festa. Como comemorar?`, opts: [{ label: '🥳 Festa com a galera', action: 'fd:festa', hint: 'R$ 180' }, { label: '📣 Buzinaço e bandeira na rua', action: 'fd:rua', hint: 'de graça' }, { label: '👕 Camisa de campeão', action: 'fd:camisa', hint: 'R$ 349' }, { label: '🏠 Curtir em casa, em silêncio', action: 'fd:ok' }] }
      : lost
        ? { title: `Luto: ${th.name} 💔`, emoji: '💔', body: `${run.score}. A taça escapou. A torcida está calada. Como passar a noite?`, opts: [{ label: '🍺 Ficar com a galera', action: 'fd:galera-luto', hint: 'R$ 70' }, { label: '🤐 Ficar sozinho', action: 'fd:silencio' }, { label: '👏 Ir cobrar o time na saída', action: 'fd:cobrar' }, { label: '🏠 Ir dormir', action: 'fd:ok' }] }
        : { title: `${th.name}: fim da rodada`, emoji: th.emoji, body: `${run.score}. A rodada foi decisiva. Como encerrar o dia?`, opts: [{ label: '🍻 Resenha com a galera', action: 'fd:galera-luto', hint: 'R$ 70' }, { label: '📣 Comemorar na rua', action: 'fd:rua' }, { label: '🏠 Ir para casa', action: 'fd:ok' }] };
    s.pendingEvents.push({ id: `ev-fd-pos-${f.id}`, t: s.now, title: ev.title, emoji: ev.emoji, body: ev.body, options: ev.opts, data: { fixtureId: f.id, themeId: th.id } });
    if (venueOf(f).cityId !== s.character.homeCityId) notify(s, 'Hora de voltar para casa 🚌', `A decisão foi em ${cityById(venueOf(f).cityId).name}. Planeje a volta em Viagens (de preferência chegando 9h antes do trabalho).`, 'info');
    return;
  }
  // desfile no dia seguinte, 10h
  if (run.outcome === 'campeao' && !run.sent.includes('desfile') && t1 >= startOfDay(f.kickoff) + DAY + 10 * HOUR) {
    mark(run, 'desfile');
    const works = !!s.job && !!shiftOn(s.job, t1) && !s.job.dayOffs.includes(dayKey(t1));
    const canGo = s.location.cityId === s.character.homeCityId && !s.location.transit;
    push(s, f, 'desfile', '🎺', th.parade,
      `A cidade recebe os campeões da ${th.trophy}: carro aberto, taça na mão e ruas lotadas.${works ? ' Você tem expediente hoje.' : ''}${canGo ? '' : ' Você está fora da cidade e não chega a tempo.'}`,
      [...(canGo ? [{ label: works ? '🙋 Pedir folga e ir ao desfile' : '🎺 Ir ao desfile', action: works ? 'fd:desfile-folga' : 'fd:desfile', hint: works ? 'pode ser negado' : '2h30' }] : []), { label: '📺 Ver pela TV', action: 'fd:tv' }]);
  }
}

// ---------- Escolhas ----------

function takeTicket(s: GameState, f: Fixture, price: number, via: 'fila' | 'cambista') {
  const c = cheapest(s, f);
  s.tickets.push({ id: uid(s, 'tk'), fixtureId: f.id, sector: c.sector, qty: 1, companions: [], price, boughtAt: s.now, urbanMode: 'uber', status: 'valido' });
  runOf(s, f).via = via;
}

function pay(s: GameState, run: FinalRun, amount: number, cat: 'lazer' | 'compras' | 'futebol', desc: string): boolean {
  if (!chargeAny(s, amount, cat, desc)) return false;
  run.spent += amount;
  return true;
}

const FAIL = 'Saldo insuficiente.';

/** Resolve as escolhas da semana da final (events.ts). Devolve null se não for deste módulo. */
export function resolveFinalEvent(s: GameState, action: string, data: Record<string, string | number> | undefined, start: (kind: string, label: string, minutes: number) => void): string | null {
  if (!action.startsWith('fd:')) return null;
  const f = data?.fixtureId ? fixtureOf(s, String(data.fixtureId)) : undefined;
  if (!f) return 'Ok.';
  const run = runOf(s, f);
  const th = finalThemeFor(s, f) ?? FINAL_THEME_FALLBACK;
  const n = s.needs;
  const r = R(s);
  const crew = friendsOf(s, 3);
  switch (action) {
    case 'fd:clima':
      if (!pay(s, run, 120, 'lazer', `Clima da ${nowLabel(f)}: bandeiras e enfeites`)) return FAIL;
      n.happiness = clamp(n.happiness + 4); n.stress = clamp(n.stress + 2); s.fan.passion = clamp(s.fan.passion + 1);
      return 'Casa decorada e camisa no varal. A semana já está diferente! 🎉';
    case 'fd:folga': {
      const res = requestDayOff(s, f.kickoff);
      run.folga = res.ok;
      return res.msg;
    }
    case 'fd:fila': {
      const c = cheapest(s, f);
      const p = clamp(0.3 + (s.socio ? 0.25 : 0) + (torcidaActive(s) ? 0.15 : 0) + s.fan.reputation / 400, 0.1, 0.85);
      if (r.chance(p)) {
        if (!pay(s, run, c.value, 'futebol', `Ingresso ${vs(f)} (fila virtual)`)) return FAIL;
        takeTicket(s, f, c.value, 'fila');
        n.happiness = clamp(n.happiness + 5);
        return `Conseguiu! Ingresso garantido por ${brlN(c.value)}. Veja em Meu Time › Ingressos.`;
      }
      mark(run, 'fila-falhou');
      n.stress = clamp(n.stress + 4);
      return 'Esgotou na sua frente. Mais perto do jogo pode aparecer outra chance.';
    }
    case 'fd:cambista': {
      const c = cheapest(s, f);
      if (!pay(s, run, c.cambista, 'futebol', `Ingresso de cambista ${vs(f)}`)) return FAIL;
      if (r.chance(0.82)) { takeTicket(s, f, c.cambista, 'cambista'); return `Ingresso na mão por ${brlN(c.cambista)}. Caro, mas está valendo!`; }
      n.stress = clamp(n.stress + 8); n.happiness = clamp(n.happiness - 5);
      return `Era golpe! Você perdeu ${brlN(c.cambista)} e continua sem ingresso. 😡`;
    }
    case 'fd:galera': {
      run.galera = true;
      for (const p of crew) { say(s, p, `Bora pra ${cityById(venueOf(f).cityId).name}?? ${th.emoji} Eu topo!`); p.affinity = clamp(p.affinity + 2); }
      return crew.length ? 'Você chamou a galera. Agora é combinar ônibus ou carro em Viagens.' : 'Sem amigos por perto para chamar. Veja Viagens.';
    }
    case 'fd:churrasco': {
      if (!pay(s, run, 90, 'lazer', 'Churrasco da véspera da final')) return FAIL;
      for (const p of crew) { p.affinity = clamp(p.affinity + 6); p.lastContact = s.now; }
      n.happiness = clamp(n.happiness + 6); n.energy = clamp(n.energy - 6); n.stress = clamp(n.stress - 3);
      start('social', 'Churrasco da véspera', 150);
      return 'Carne, samba e ansiedade dividida. Boa véspera! 🍖';
    }
    case 'fd:vigilia':
      s.fan.passion = clamp(s.fan.passion + 2); n.stress = clamp(n.stress + 4); n.energy = clamp(n.energy - 8);
      return 'Vela acesa, camisa dobrada e olho no teto. Que a sorte ajude. 🙏';
    case 'fd:dormir':
      n.energy = clamp(n.energy + 10); n.stress = clamp(n.stress - 5);
      return 'Dormiu cedo (quase). Amanhã o corpo agradece. 😴';
    case 'fd:festa': {
      if (!pay(s, run, 180, 'lazer', `Festa do título: ${th.name}`)) return FAIL;
      run.after = 'festa';
      for (const p of crew) { p.affinity = clamp(p.affinity + 8); p.lastContact = s.now; }
      n.happiness = clamp(n.happiness + 12); n.stress = clamp(n.stress - 8); n.energy = clamp(n.energy - 10);
      s.fan.passion = clamp(s.fan.passion + 2);
      addMoment(s, 'resenha', `Festa do título: ${th.name}`, cityById(s.location.cityId).name, '🥳', clubHue(s), 2);
      start('social', 'Festa do título', 180);
      return 'Festa até o sol nascer. Campeão a gente nunca esquece! 🥳';
    }
    case 'fd:rua':
      run.after = 'rua';
      n.happiness = clamp(n.happiness + 8); s.fan.passion = clamp(s.fan.passion + 2); s.fan.reputation = clamp(s.fan.reputation + 1);
      start('social', 'Buzinaço e bandeira na rua', 60);
      return 'Rua tomada, buzina e cantoria. Que noite! 📣';
    case 'fd:camisa': {
      if (!pay(s, run, 349, 'compras', `Camisa de campeão ${th.short} ${s.league.season}`)) return FAIL;
      s.inventory.push({ id: uid(s, 'i'), itemId: 'camisa-campea', name: `Camisa de campeão: ${th.short} ${s.league.season}`, category: 'camisa', acquiredAt: s.now, note: run.score ?? '', displayed: true, value: 349 });
      n.happiness = clamp(n.happiness + 5);
      return 'Camisa de campeão guardada com estrela no peito. 👕';
    }
    case 'fd:galera-luto': {
      if (!pay(s, run, 70, 'lazer', 'Resenha depois da decisão')) return FAIL;
      run.after = 'galera';
      for (const p of crew) { p.affinity = clamp(p.affinity + 5); p.lastContact = s.now; }
      n.stress = clamp(n.stress - 8); n.happiness = clamp(n.happiness + 3);
      start('social', 'Resenha depois da decisão', 120);
      return 'Ombro amigo e cerveja gelada. A dor divide melhor em grupo. 🍺';
    }
    case 'fd:silencio':
      run.after = 'silencio';
      n.stress = clamp(n.stress + 3); n.happiness = clamp(n.happiness - 3); s.fan.passion = clamp(s.fan.passion + 1);
      return 'Você ficou na sua, olhando o teto. Amanhã é outro dia.';
    case 'fd:cobrar':
      run.after = 'cobrar';
      s.fan.reputation = clamp(s.fan.reputation + 1); n.stress = clamp(n.stress - 4); n.happiness = clamp(n.happiness - 1);
      start('social', 'Cobrando o time na saída', 40);
      return 'Você ficou e cantou até o fim, mesmo com a derrota. A torcida respeita. 👏';
    case 'fd:desfile-folga': {
      const res = requestDayOff(s, s.now);
      if (!res.ok) { n.happiness = clamp(n.happiness + 3); return `${res.msg} Você vê o desfile pela TV, no intervalo.`; }
      return parade(s, f, run, th, start, res.msg);
    }
    case 'fd:desfile':
      return parade(s, f, run, th, start, '');
    case 'fd:tv':
      n.happiness = clamp(n.happiness + 4);
      return 'Desfile pela TV, com o coração lá na rua.';
    default:
      return 'Ok.';
  }
}

function parade(s: GameState, f: Fixture, run: FinalRun, th: FinalTheme, start: (kind: string, label: string, minutes: number) => void, extra: string): string {
  run.paradeDone = true;
  s.needs.happiness = clamp(s.needs.happiness + 10);
  s.fan.passion = clamp(s.fan.passion + 2); s.fan.reputation = clamp(s.fan.reputation + 3);
  addPresence(s, 15, 'bateria');
  recordMemory(s, { key: `desfile-${f.id}`, category: 'titulo', art: '🎺', hue: clubHue(s), place: cityById(s.character.homeCityId).name, title: th.parade, desc: 'Taça no carro aberto, ruas lotadas e a cidade pintada nas cores do clube.', details: [{ label: 'Título', value: `${th.trophy} ${s.league.season}` }] });
  addMoment(s, 'selfie', th.parade, cityById(s.location.cityId).name, '🎺', clubHue(s), 3);
  start('social', th.parade, 150);
  return `${extra ? extra + ' ' : ''}Você viu a taça passar de pertinho. Memória guardada! 🎺`;
}

// ---------- Para a UI ----------

/** Texto do tempo que falta (ou do resultado) para o cartaz. */
export function finalCountdown(s: GameState, f: Fixture): string {
  if (f.played) return 'Encerrada';
  return countdownTo(s, f.kickoff);
}

export function countdownTo(s: GameState, t: number): string {
  const left = t - s.now;
  if (left <= 0) return '';
  const d = Math.floor(left / DAY);
  const h = Math.floor((left % DAY) / HOUR);
  return d > 0 ? `Faltam ${d}d ${h}h` : `Faltam ${h}h`;
}

export const finalWhen = (f: Fixture) => `${fmtDate(f.kickoff)} • ${fmtTime(f.kickoff)}`;
