// Bastidores do futebol: o que acontece fora das quatro linhas e que o torcedor vive.
//  - Sorteio dos grupos ao vivo (Libertadores, Sul-Americana e Mundial de Clubes): reação e grupo da morte.
//  - VAR polêmico: o lance (sorteado em varPolemic.ts) vira debate, pressão nas redes e, às vezes, tapetão.
//  - Tapetão: o clube pode entrar com recurso (ou o rival entrar contra o seu); o julgamento pode mudar o placar.
//  - Prêmios do ano: craque, revelação e artilheiro do Brasileirão, com voto popular e cerimônia.
// Você é só torcedor: não decide nada no clube, só pressiona, vota e reage.
// Estado opcional em s.bastidores (ensureBastidores migra saves antigos).

import { clubById, isRival } from '../data/clubs';
import { unlock } from './achievements';
import { divisionsOf, addNews } from './league';
import { recordMemory, clubHue } from './memories';
import { addMoment, chatForPerson, ensurePhone, pushMsg } from './phone';
import { createRng, hashSeed } from './rng';
import { doTimedAction } from './sim';
import { DAY, HOUR, fmtDate, fmtDateTime, startOfDay } from './time';
import { polemicOf, POLEMIC_LABEL, type PolemicKind, type Verdict } from './varPolemic';
import type { Fixture, GameState } from './types';
import { clamp, notify } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Estado ----------

export type DrawComp = 'libertadores' | 'sulamericana' | 'mundial';
export const DRAW_NAME: Record<DrawComp, { name: string; emoji: string }> = {
  libertadores: { name: 'Libertadores', emoji: '🏆' },
  sulamericana: { name: 'Sul-Americana', emoji: '🥈' },
  mundial: { name: 'Mundial de Clubes', emoji: '🌍' },
};
export interface Draw {
  id: string; comp: DrawComp; season: number; at: number; group: string;
  watched?: boolean; live?: boolean; auto?: boolean;
  tag?: 'grupo-da-morte' | 'grupo-facil' | 'equilibrado'; rivalId?: string; avgOpp?: number; avgAll?: number;
}

export type TribunalStatus = 'aberto' | 'arquivado' | 'multa' | 'ganho' | 'perdido' | 'nenhum';
export interface Polemic {
  id: string; fixtureId: string; kind: PolemicKind; minute: number; t: number;
  /** quem foi prejudicado pelo lance */
  hurt: 'meu' | 'rival';
  verdict: Verdict;
  /** o debate já mostrou o veredito */
  known?: boolean;
  /** pressão da torcida (0-100) */
  pressure: number;
  vented?: boolean;
  res: 'V' | 'E' | 'D';
  heat: number;
  tribunal?: TribunalStatus;
  by?: 'meu' | 'rival';
  judgeAt?: number;
  label: string;
}

export interface AwardCand { name: string; clubId: string; pos: string; age: number; overall: number; goals: number; base: number }
export interface AwardCat { id: 'craque' | 'revelacao' | 'artilheiro'; name: string; cands: AwardCand[]; vote?: string; winner?: string }
export interface Award {
  id: string; season: number; at: number; cats: AwardCat[]; revealed?: boolean; watched?: boolean; hits: number;
}

export interface BastidoresState {
  draws: Draw[]; polemics: Polemic[]; awards: Award[]; log: { t: number; emoji: string; text: string }[];
  stats: { polemicas: number; tribunaisGanhos: number; tribunaisPerdidos: number; votosCertos: number; sorteiosAoVivo: number };
}

export function ensureBastidores(s: GameState): BastidoresState {
  if (!s.bastidores) s.bastidores = { draws: [], polemics: [], awards: [], log: [], stats: { polemicas: 0, tribunaisGanhos: 0, tribunaisPerdidos: 0, votosCertos: 0, sorteiosAoVivo: 0 } };
  return s.bastidores;
}
export const peekBastidores = (s: GameState): BastidoresState | null => s.bastidores ?? null;

const blog = (b: BastidoresState, t: number, emoji: string, text: string) => {
  b.log.unshift({ t, emoji, text });
  if (b.log.length > 25) b.log.length = 25;
};
const busy = (s: GameState) => !!s.location.transit || !!(s.activity && s.activity.until > s.now);
const friendMsg = (s: GameState, text: string) => {
  const p = s.people.find((x) => x.role === 'amigo');
  if (!p) return;
  ensurePhone(s);
  pushMsg(s, chatForPerson(s, p.id), p.id, text);
};

// ---------- Sorteio dos grupos ----------

export function drawGroups(s: GameState, comp: DrawComp): Record<string, string[]> | null {
  const L = s.league;
  return (comp === 'mundial' ? L.mundial?.groups : L.continental?.[comp]?.groups) ?? null;
}

/** Cria os sorteios que aparecem na agenda (a partir de 10 dias antes). */
function scheduleDraws(s: GameState) {
  const b = ensureBastidores(s);
  const my = s.character.clubId;
  const L = s.league;
  for (const comp of ['libertadores', 'sulamericana', 'mundial'] as DrawComp[]) {
    const groups = drawGroups(s, comp);
    if (!groups) continue;
    const g = Object.keys(groups).find((k) => groups[k].includes(my));
    if (!g) continue;
    const id = `draw-${comp}-${L.season}`;
    if (b.draws.some((d) => d.id === id)) continue;
    const first = L.fixtures.filter((f) => f.comp === comp && f.group === g && (f.home === my || f.away === my)).reduce((m, f) => Math.min(m, f.kickoff), Infinity);
    if (!isFinite(first)) continue;
    const at = startOfDay(first) - 8 * DAY + 19 * HOUR;
    if (s.now < at - 10 * DAY || s.now > first) continue;
    b.draws.unshift({ id, comp, season: L.season, at, group: g });
    notify(s, `Sorteio da ${DRAW_NAME[comp].name} 🎲`, `${fmtDateTime(at)}: o sorteio dos grupos vai ao vivo. Veja em Perfil › Vida › Bastidores.`, 'jogo');
  }
  if (b.draws.length > 12) b.draws.length = 12;
}

export function drawInfo(s: GameState, d: Draw) {
  const groups = drawGroups(s, d.comp);
  const my = s.character.clubId;
  const strOf = (id: string) => s.league.strength[id] ?? clubById(id)?.strength ?? 65;
  const mine = groups?.[d.group] ?? [];
  const opps = mine.filter((c) => c !== my);
  const all = groups ? Object.values(groups).flat() : [];
  const avgOpp = opps.length ? opps.reduce((a, c) => a + strOf(c), 0) / opps.length : 0;
  const avgAll = all.length ? all.reduce((a, c) => a + strOf(c), 0) / all.length : 0;
  const tag: Draw['tag'] = avgOpp > avgAll + 3 ? 'grupo-da-morte' : avgOpp < avgAll - 3 ? 'grupo-facil' : 'equilibrado';
  const rivalId = opps.find((c) => isRival(c, my));
  return { groups, opps, avgOpp, avgAll, tag, rivalId };
}

export function watchDraw(s: GameState, id: string): Res {
  const b = ensureBastidores(s);
  const d = b.draws.find((x) => x.id === id);
  if (!d) return fail('Sorteio não encontrado.');
  if (s.now < d.at) return fail(`O sorteio começa ${fmtDateTime(d.at)}.`);
  if (d.watched) return fail('Você já viu esse sorteio. Dá para rever o resultado abaixo.');
  if (busy(s)) return fail('Termine o que está fazendo (ou chegue ao destino) para ver o sorteio.');
  const info = drawInfo(s, d);
  const live = s.now <= d.at + 3 * HOUR;
  d.watched = true; d.live = live;
  d.tag = info.tag; d.rivalId = info.rivalId; d.avgOpp = info.avgOpp; d.avgAll = info.avgAll;
  doTimedAction(s, 'social', `Sorteio da ${DRAW_NAME[d.comp].name} ${live ? 'ao vivo' : '(reprise)'}`, 50);
  s.fan.passion = clamp(s.fan.passion + (live ? 2 : 1));
  s.needs.happiness = clamp(s.needs.happiness + (live ? 3 : 1));
  if (info.tag === 'grupo-da-morte') s.needs.stress = clamp(s.needs.stress + 3);
  if (live) b.stats.sorteiosAoVivo += 1;
  const my = clubById(s.character.clubId);
  const rivalNote = info.rivalId ? ` e ${clubById(info.rivalId).name} no meio, clássico fora de casa!` : '';
  friendMsg(s, info.tag === 'grupo-da-morte' ? `Que grupo, hein?! ${my.short} vai ter que suar${rivalNote} 😬` : info.tag === 'grupo-facil' ? `Tá tranquilo, esse grupo é nosso! 😎${rivalNote}` : `Grupo equilibrado. Vai ser de jogo a jogo 💪${rivalNote}`);
  blog(b, s.now, '🎲', `${DRAW_NAME[d.comp].name} ${d.season}: grupo ${d.group}, ${info.tag === 'grupo-da-morte' ? 'grupo da morte' : info.tag === 'grupo-facil' ? 'grupo fácil' : 'grupo equilibrado'}`);
  if (live) recordMemory(s, { key: `sorteio-${d.id}`, category: 'vida', title: `O sorteio da ${DRAW_NAME[d.comp].name} ${d.season}`, desc: `Você acompanhou o sorteio ao vivo e viu o ${my.name} cair no grupo ${d.group}.`, place: 'Em casa, na TV', art: '🎲', hue: clubHue(s), details: [{ label: 'Grupo', value: d.group }, { label: 'Adversários', value: info.opps.map((c) => clubById(c)?.short ?? c).join(', ') }] });
  return ok(`Sorteio visto: grupo ${d.group}. ${info.tag === 'grupo-da-morte' ? 'Grupo da morte!' : info.tag === 'grupo-facil' ? 'Grupo mais leve.' : 'Grupo equilibrado.'}`);
}

// ---------- VAR polêmico e tapetão ----------

const LEAGUE_COMPS: Fixture['comp'][] = ['brasileirao', 'serie-b', 'serie-c', 'serie-d'];
const canTapetao = (f: Fixture) => f.played && !f.tapetao && !f.stage && (LEAGUE_COMPS.includes(f.comp) || f.comp === 'estadual');

/** Gancho do apito final dos jogos do seu time: registra o lance polêmico, se houve. */
export function bastidoresOnFullTime(s: GameState, f: Fixture, res: 'V' | 'E' | 'D') {
  const b = ensureBastidores(s);
  const id = `pol-${f.id}`;
  if (b.polemics.some((p) => p.id === id)) return;
  const home = clubById(f.home).name, away = clubById(f.away).name;
  const pick = polemicOf(f.id, home, away, f.events.filter((e) => e.type === 'gol' || e.type === 'penalti').map((e) => ({ minute: e.minute, side: e.side })));
  if (!pick) return;
  const mySide: 'home' | 'away' = f.home === s.character.clubId ? 'home' : 'away';
  const hurt = pick.hurt === mySide ? 'meu' : 'rival';
  const lbl = POLEMIC_LABEL[pick.kind];
  const heat = clamp(30 + (hurt === 'meu' && res !== 'V' ? 35 : 0) + (f.stage ? 10 : 0) + (pick.verdict === 'erro-claro' ? 15 : 0) + (res === 'D' && hurt === 'meu' ? 10 : 0));
  b.polemics.unshift({ id, fixtureId: f.id, kind: pick.kind, minute: pick.minute, t: s.now, hurt, verdict: pick.verdict, pressure: 0, res, heat, label: `${lbl.emoji} ${lbl.name} (${pick.minute}')` });
  if (b.polemics.length > 30) b.polemics.length = 30;
  b.stats.polemicas += 1;
  notify(s, `Polêmica do VAR ${lbl.emoji}`, `${lbl.name} aos ${pick.minute}' em ${home} x ${away}. ${hurt === 'meu' ? 'Seu time foi prejudicado.' : 'Dessa vez a decisão ajudou o seu time.'} Veja em Bastidores.`, 'jogo');
}

export const polemicFixture = (s: GameState, p: Polemic) => s.league.fixtures.find((f) => f.id === p.fixtureId);

export function reactPolemic(s: GameState, id: string, how: 'desabafar' | 'debate' | 'pressionar'): Res {
  const b = ensureBastidores(s);
  const p = b.polemics.find((x) => x.id === id);
  if (!p) return fail('Lance não encontrado.');
  if (how === 'desabafar') {
    if (p.vented) return fail('Você já desabafou sobre esse lance.');
    p.vented = true;
    s.needs.stress = clamp(s.needs.stress - (p.hurt === 'meu' ? 6 : 2));
    s.fan.passion = clamp(s.fan.passion + 1);
    friendMsg(s, p.hurt === 'meu' ? 'Roubaram a gente de novo! Vou fazer um textão 😤' : 'O VAR ajudou dessa vez, vão falar mal 😅');
    return ok(p.hurt === 'meu' ? 'Você mandou o textão no grupo. Aliviou.' : 'Você admitiu no grupo que o lance foi no limite. Ganhou respeito dos rivais.');
  }
  if (how === 'debate') {
    if (p.known) return fail('Você já viu o debate desse lance.');
    if (busy(s)) return fail('Termine o que está fazendo primeiro.');
    p.known = true;
    doTimedAction(s, 'social', 'Debate de arbitragem na TV', 35);
    const txt = p.verdict === 'erro-claro' ? 'O ex-árbitro foi direto: erro claro, o VAR deveria ter chamado.' : p.verdict === 'discutivel' ? 'O comentarista dividiu: lance interpretativo, dá para defender dos dois lados.' : 'O ex-árbitro explicou o protocolo: a decisão estava certa, pelo regulamento.';
    s.needs.stress = clamp(s.needs.stress + (p.verdict === 'certo' && p.hurt === 'meu' ? 3 : -1));
    return ok(txt);
  }
  // pressionar: só vale para quem foi prejudicado e antes do clube decidir
  if (p.hurt !== 'meu') return fail('Seu time não foi prejudicado nesse lance.');
  if (p.tribunal) return fail('O clube já decidiu o que fazer nesse caso.');
  if (p.pressure >= 100) return fail('A pressão já está no máximo.');
  p.pressure = Math.min(100, p.pressure + 20);
  s.needs.stress = clamp(s.needs.stress - 2);
  return ok(`Você assinou o abaixo-assinado e subiu a hashtag. Pressão da torcida: ${p.pressure}/100.`);
}

const pf = (p: Polemic) => (p.verdict === 'erro-claro' ? 1 : p.verdict === 'discutivel' ? 0.4 : 0);

function tribunalDaily(s: GameState) {
  const b = ensureBastidores(s);
  const my = s.character.clubId;
  for (const p of b.polemics) {
    const f = polemicFixture(s, p);
    if (!p.tribunal && s.now - p.t >= 2 * DAY) {
      p.tribunal = 'nenhum';
      if (f && canTapetao(f)) {
        const r = createRng(hashSeed('tapetao-abre', p.id));
        if (p.hurt === 'meu' && p.res !== 'V') {
          if (r.chance(clamp(0.1 + p.pressure / 300 + pf(p) * 0.25, 0, 0.7))) {
            p.tribunal = 'aberto'; p.by = 'meu'; p.judgeAt = s.now + 4 * DAY;
            notify(s, 'Seu clube entrou com recurso ⚖️', `O ${clubById(my).short} protocolou recurso no tribunal por causa do lance (${p.label}). Julgamento em ${fmtDate(p.judgeAt)}.`, 'jogo');
            blog(b, s.now, '⚖️', `Clube recorreu: ${p.label}`);
          }
        } else if (p.hurt === 'rival' && p.res !== 'D' && pf(p) > 0) {
          if (r.chance(0.12 * pf(p) + 0.03)) {
            p.tribunal = 'aberto'; p.by = 'rival'; p.judgeAt = s.now + 4 * DAY;
            notify(s, 'O rival foi ao tribunal ⚖️', `O adversário recorreu do resultado por causa do lance (${p.label}). Julgamento em ${fmtDate(p.judgeAt)}. Torça!`, 'jogo');
            blog(b, s.now, '⚖️', `Rival recorreu: ${p.label}`);
          }
        }
      }
    }
    if (p.tribunal === 'aberto' && p.judgeAt && s.now >= p.judgeAt && f) judge(s, p, f);
  }
}

function award(s: GameState, f: Fixture, winnerSide: 'meu' | 'rival', by: 'meu' | 'rival') {
  const mineHome = f.home === s.character.clubId;
  const myGoalsKey = mineHome ? 'hg' : 'ag', otherKey = mineHome ? 'ag' : 'hg';
  f[myGoalsKey] = winnerSide === 'meu' ? 3 : 0;
  f[otherKey] = winnerSide === 'meu' ? 0 : 3;
  f.tapetao = by;
  const e = s.matchLog.find((x) => x.fixtureId === f.id);
  if (e) e.result = winnerSide === 'meu' ? 'V' : 'D';
}

function judge(s: GameState, p: Polemic, f: Fixture) {
  const b = ensureBastidores(s);
  const my = clubById(s.character.clubId);
  const opp = clubById(f.home === my.id ? f.away : f.home);
  const r = createRng(hashSeed('tapetao-julga', p.id));
  if (p.by === 'meu') {
    const chance = clamp(0.05 + pf(p) * 0.14 + p.pressure / 500, 0, 0.35);
    if (r.chance(chance)) {
      award(s, f, 'meu', 'meu');
      p.tribunal = 'ganho'; b.stats.tribunaisGanhos += 1;
      notify(s, 'TAPETÃO: seu clube ganhou os pontos! ⚖️🎉', `O tribunal deu 3 x 0 ao ${my.short} no jogo contra o ${opp.short}. A tabela mudou.`, 'sucesso');
      addNews(s, my.id, 'Tribunal dá os pontos', `${my.name} vence no tribunal e fica com os 3 pontos do jogo contra o ${opp.name}.`, 'resultado');
      s.fan.passion = clamp(s.fan.passion + 2);
      unlock(s, 'bastidores-tapetao');
      friendMsg(s, 'GANHAMOS NO TAPETÃO! Hoje o escritório vai ouvir 😂⚖️');
    } else {
      const multa = r.chance(0.25);
      p.tribunal = multa ? 'multa' : 'arquivado';
      notify(s, multa ? 'Recurso negado e clube multado' : 'Recurso arquivado', `O tribunal manteve o resultado do jogo contra o ${opp.short}.${multa ? ' O clube ainda levou multa.' : ''}`, 'jogo');
    }
  } else {
    const chance = clamp(0.04 + pf(p) * 0.1, 0, 0.14);
    if (r.chance(chance) && p.res !== 'D') {
      award(s, f, 'rival', 'rival');
      p.tribunal = 'perdido'; b.stats.tribunaisPerdidos += 1;
      notify(s, 'TAPETÃO: o rival levou os pontos 😱', `O tribunal deu 3 x 0 ao ${opp.short} no jogo contra o ${my.short}. Sua tabela mudou.`, 'jogo');
      addNews(s, my.id, 'Tribunal tira os pontos', `${opp.name} vence no tribunal e fica com os 3 pontos do jogo contra o ${my.name}.`, 'resultado');
      s.needs.stress = clamp(s.needs.stress + 6);
    } else {
      p.tribunal = 'arquivado';
      notify(s, 'Recurso do rival arquivado 😮‍💨', `O tribunal manteve o resultado do jogo contra o ${opp.short}. Ufa!`, 'sucesso');
    }
  }
  blog(b, s.now, p.tribunal === 'ganho' ? '🎉' : p.tribunal === 'perdido' ? '😱' : '📁', `Julgamento: ${p.tribunal}`);
}

// ---------- Prêmios do ano ----------

const CAT_NAME: Record<AwardCat['id'], string> = { craque: 'Craque do Brasileirão', revelacao: 'Revelação do ano', artilheiro: 'Artilheiro do campeonato' };

/** Antes de fechar a temporada: monta os candidatos (os gols ainda estão nos elencos). */
export function bastidoresPreClose(s: GameState) {
  const b = ensureBastidores(s);
  const L = s.league;
  if (b.awards.some((a) => a.season === L.season)) return;
  const clubs = divisionsOf(L).a;
  const pos: Record<string, number> = {};
  [...clubs].map((c) => {
    let pts = 0;
    for (const f of L.fixtures) if (f.comp === 'brasileirao' && f.played && (f.home === c || f.away === c)) pts += f.home === c ? (f.hg > f.ag ? 3 : f.hg === f.ag ? 1 : 0) : (f.ag > f.hg ? 3 : f.hg === f.ag ? 1 : 0);
    return { c, pts };
  }).sort((a, b2) => b2.pts - a.pts).forEach((x, i) => { pos[x.c] = i; });
  const all: AwardCand[] = [];
  for (const c of clubs) for (const p of L.squads[c] ?? []) {
    all.push({ name: p.name, clubId: c, pos: p.pos, age: p.age, overall: p.overall, goals: p.goals, base: p.overall * 0.55 + p.goals * 1.7 + (clubs.length - (pos[c] ?? 10)) * 0.4 });
  }
  if (!all.length) return;
  const byBase = [...all].sort((a, b2) => b2.base - a.base);
  const young = byBase.filter((p) => p.age <= 21);
  const topScorer = [...all].sort((a, b2) => b2.goals - a.goals)[0];
  const cats: AwardCat[] = [
    { id: 'craque', name: CAT_NAME.craque, cands: byBase.slice(0, 5) },
    ...(young.length >= 3 ? [{ id: 'revelacao' as const, name: CAT_NAME.revelacao, cands: young.slice(0, 4) }] : []),
    { id: 'artilheiro', name: CAT_NAME.artilheiro, cands: [topScorer], winner: topScorer.name },
  ];
  b.awards.unshift({ id: `award-${L.season}`, season: L.season, at: startOfDay(s.now) + 5 * DAY + 20 * HOUR, cats, hits: 0 });
  if (b.awards.length > 6) b.awards.length = 6;
  notify(s, 'Prêmios do ano 🏅', `A cerimônia de premiação da temporada ${L.season} será em ${fmtDateTime(b.awards[0].at)}. Vote no craque em Bastidores.`, 'jogo');
}

export function voteAward(s: GameState, awardId: string, catId: AwardCat['id'], name: string): Res {
  const a = ensureBastidores(s).awards.find((x) => x.id === awardId);
  const c = a?.cats.find((x) => x.id === catId);
  if (!a || !c) return fail('Prêmio não encontrado.');
  if (a.revealed) return fail('A cerimônia já aconteceu.');
  if (c.id === 'artilheiro') return fail('O artilheiro é decidido pelos gols.');
  if (!c.cands.some((p) => p.name === name)) return fail('Candidato inválido.');
  c.vote = name;
  return ok(`Voto registrado: ${name}.`);
}

function resolveAward(s: GameState, a: Award) {
  const b = ensureBastidores(s);
  const my = s.character.clubId;
  for (const c of a.cats) {
    if (!c.winner) {
      const r = createRng(hashSeed('premio', a.id, c.id));
      const scored = c.cands.map((p) => ({ p, v: p.base + r.normal(0, 2.5) + (c.vote === p.name ? 4 : 0) }));
      scored.sort((x, y) => y.v - x.v);
      c.winner = scored[0].p.name;
      if (c.vote && c.vote === c.winner) { a.hits += 1; b.stats.votosCertos += 1; }
    }
  }
  a.revealed = true;
  const craque = a.cats.find((c) => c.id === 'craque');
  const cw = craque?.cands.find((p) => p.name === craque.winner);
  if (cw) addNews(s, cw.clubId, `${cw.name} é o craque do Brasileirão ${a.season}`, `${cw.name} (${clubById(cw.clubId).name}) levou o prêmio de melhor jogador, com ${cw.goals} gols na temporada.`, 'geral');
  const mine = a.cats.map((c) => c.cands.find((p) => p.name === c.winner)).filter((p): p is AwardCand => !!p && p.clubId === my);
  if (mine.length) {
    s.fan.passion = clamp(s.fan.passion + 3);
    s.needs.happiness = clamp(s.needs.happiness + 6);
    unlock(s, 'bastidores-premio');
  }
  blog(b, s.now, '🏅', `Prêmios ${a.season}: ${cw?.name ?? '?'} é o craque`);
}

export function watchCeremony(s: GameState, id: string): Res {
  const b = ensureBastidores(s);
  const a = b.awards.find((x) => x.id === id);
  if (!a) return fail('Cerimônia não encontrada.');
  if (s.now < a.at) return fail(`A cerimônia é em ${fmtDateTime(a.at)}.`);
  if (a.watched) return fail('Você já assistiu a essa cerimônia.');
  if (busy(s)) return fail('Termine o que está fazendo para assistir.');
  a.watched = true;
  if (!a.revealed) resolveAward(s, a);
  doTimedAction(s, 'social', `Cerimônia dos prêmios ${a.season}`, 60);
  const mine = a.cats.map((c) => ({ c, p: c.cands.find((x) => x.name === c.winner) })).filter((x) => x.p?.clubId === s.character.clubId);
  ensurePhone(s);
  if (mine.length) {
    addMoment(s, 'social', `${mine[0].p!.name} premiado!`, 'Cerimônia', '🏅', clubHue(s), 1.1);
    recordMemory(s, { key: `premio-${a.id}`, category: 'vida', title: `Craque do seu time premiado em ${a.season}`, desc: `${mine[0].p!.name} subiu ao palco como ${mine[0].c.name}. Você assistiu de casa, de camisa.`, place: 'Em casa, na TV', art: '🏅', hue: clubHue(s), details: [{ label: 'Prêmio', value: mine[0].c.name }] });
    friendMsg(s, `${mine[0].p!.name} levou o prêmio! Orgulho do nosso time! 🏅`);
  }
  return ok(a.hits ? `Cerimônia assistida. Você acertou ${a.hits} voto(s)!` : 'Cerimônia assistida.');
}

// ---------- Diário ----------

export function bastidoresDaily(s: GameState) {
  const b = ensureBastidores(s);
  scheduleDraws(s);
  tribunalDaily(s);
  // sorteio que passou sem você ver: o resumo chega sozinho
  for (const d of b.draws) {
    if (!d.watched && !d.auto && s.now > d.at + DAY) {
      const info = drawInfo(s, d);
      d.auto = true; d.tag = info.tag; d.rivalId = info.rivalId; d.avgOpp = info.avgOpp; d.avgAll = info.avgAll;
      notify(s, `Grupo definido: ${DRAW_NAME[d.comp].name}`, `${clubById(s.character.clubId).short} caiu no grupo ${d.group} com ${info.opps.map((c) => clubById(c)?.short ?? c).join(', ')}.`, 'jogo');
    }
  }
  for (const a of b.awards) if (!a.revealed && s.now > a.at + 2 * DAY) { resolveAward(s, a); notify(s, 'Prêmios do ano', `Veja quem levou os prêmios da temporada ${a.season} em Bastidores.`, 'jogo'); }
}
