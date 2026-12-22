// Temporada de verdade para o torcedor: pré-temporada, janela de transferências com boatos que evoluem
// (boato → negociando → confirmado ou caiu), reação da torcida (Resenha) e palpite de meta da temporada.
// Você só acompanha e reage; o clube contrata sozinho. Estado em s.market (ensureMarket migra saves).
// Observadores: sim.ts chama marketDaily (1x/dia) e marketOnSeasonEnd; phone.ts resolve os chips "market:*".
import { clubById } from '../data/clubs';
import { addNews, divisionsOf, makePlayer } from './league';
import { clubHue, recordMemory } from './memories';
import { ensurePhone, pushMsg } from './phone';
import { DAY, dateParts } from './time';
import type { GameState, SquadPlayer } from './types';
import { R, clamp, notify, uid } from './util';

export type RumorStage = 'boato' | 'negociando' | 'confirmado' | 'caiu';
export type GoalId = 'titulo' | 'g4' | 'meio' | 'fugir';

export interface Rumor {
  id: string;
  name: string;
  pos: SquadPlayer['pos'];
  age: number;
  overall: number;
  value: number;
  from: string;
  stage: RumorStage;
  /** chance de dar certo (0-100) */
  conf: number;
  source: string;
  born: number;
  ends: number;
  stance?: 'animado' | 'cetico';
  closed?: number;
}

export interface MarketState {
  rumors: Rumor[];
  /** expectativa da torcida (0-100) */
  mood: number;
  goal?: { year: number; pick: GoalId; done?: boolean };
  log: { t: number; emoji: string; text: string }[];
}

export const GOALS: Record<GoalId, { label: string; emoji: string; hint: string; reward: number }> = {
  titulo: { label: 'Campeão', emoji: '🏆', hint: 'Seu time termina em 1º', reward: 14 },
  g4: { label: 'G4', emoji: '🥈', hint: 'Termina entre os 4 primeiros', reward: 9 },
  meio: { label: 'Meio da tabela', emoji: '😐', hint: 'Termina entre os 12 primeiros', reward: 5 },
  fugir: { label: 'Fugir do rebaixamento', emoji: '🙏', hint: 'Não cai de divisão', reward: 3 },
};

export function ensureMarket(s: GameState): MarketState {
  if (!s.market || !Array.isArray(s.market.rumors)) s.market = { rumors: [], mood: 50, log: [] };
  return s.market;
}

const SOURCES = ['Jornalista de rádio', 'Perfil de notícias no Fotorcida', 'Empresário do jogador', 'Site de esportes', 'Programa de TV', 'Torcedor que "tem contato"'];

export interface WindowInfo { open: boolean; pre: boolean; label: string; daysLeft: number }

/** Janela de transferências (janeiro e julho) e pré-temporada (dezembro ao meio de janeiro). */
export function windowInfo(s: GameState): WindowInfo {
  const { y, m, d } = dateParts(s.now);
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const open = m === 1 || m === 7;
  const pre = (m === 12 && d >= 10) || (m === 1 && d <= 15);
  const early = m === 12 && d >= 15;
  return {
    open: open || early,
    pre,
    label: open ? (m === 1 ? 'Janela de janeiro' : 'Janela de julho') : early ? 'Pré-janela (boatos)' : 'Janela fechada',
    daysLeft: open ? dim - d : early ? 31 - d : 0,
  };
}

function myWeakPos(s: GameState): SquadPlayer['pos'] {
  const squad = s.league.squads[s.character.clubId] ?? [];
  const need: Record<SquadPlayer['pos'], number> = { GOL: 1, ZAG: 2, LAT: 2, VOL: 2, MEI: 2, ATA: 2 };
  let worst: SquadPlayer['pos'] = 'ATA', low = 999;
  for (const pos of Object.keys(need) as SquadPlayer['pos'][]) {
    const best = squad.filter((p) => p.pos === pos).sort((a, b) => b.overall - a.overall).slice(0, need[pos]);
    const avg = best.length ? best.reduce((a, p) => a + p.overall, 0) / best.length : 0;
    if (avg < low) { low = avg; worst = pos; }
  }
  return worst;
}

function mate(s: GameState) {
  const my = s.character.clubId;
  const list = s.people.filter((p) => p.clubId === my && (p.role === 'amigo' || p.role === 'irmao') && p.affinity >= 30);
  return list.length ? R(s).pick(list) : undefined;
}

function note(m: MarketState, s: GameState, emoji: string, text: string) {
  m.log.unshift({ t: s.now, emoji, text });
  if (m.log.length > 30) m.log.length = 30;
}

const resenhaOf = (s: GameState) => { ensurePhone(s); return s.phone.chats.find((c) => c.id === 'resenha'); };

function newRumor(s: GameState, m: MarketState) {
  const r = R(s);
  const my = s.character.clubId;
  const L = s.league;
  const d = divisionsOf(L);
  const pool = [...d.a, ...d.b].filter((c) => c !== my);
  if (!pool.length) return;
  const pos = r.chance(0.6) ? myWeakPos(s) : r.pick(['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'] as SquadPlayer['pos'][]);
  const base = L.strength[my] + r.int(0, 7);
  const pl = makePlayer(r, pos, base, 0, uid(s, 'pl'));
  const ru: Rumor = {
    id: uid(s, 'rum'), name: pl.name, pos, age: pl.age, overall: pl.overall, value: pl.value, from: r.pick(pool),
    stage: 'boato', conf: r.int(25, 65), source: r.pick(SOURCES), born: s.now, ends: s.now + r.int(4, 8) * DAY,
  };
  m.rumors.unshift(ru);
  note(m, s, '🗞️', `Boato: ${ru.name} (${ru.pos}, ${ru.age}) do ${clubById(ru.from).short} pode vir.`);
  addNews(s, my, `${ru.source}: ${clubById(my).short} monitora ${ru.name}`, `Segundo ${ru.source.toLowerCase()}, o ${clubById(my).name} acompanha o ${ru.pos} ${ru.name} (${ru.age} anos, overall ${ru.overall}) do ${clubById(ru.from).name}. Nada oficial.`, 'geral');
  const chat = resenhaOf(s);
  const who = mate(s);
  if (chat && who) {
    pushMsg(s, chat, who.id, `🗞️ ${ru.source} disse que o ${clubById(my).short} quer ${ru.name}, ${ru.pos} do ${clubById(ru.from).short}! Tá acreditando?`, {
      replies: [{ label: '🤩 Tô animado!', action: `market:animado:${ru.id}` }, { label: '🤨 Só acredito oficial', action: `market:cetico:${ru.id}` }],
    });
  }
  notify(s, 'Boato de reforço 🗞️', `${ru.name} (${ru.pos}) pode chegar. Acompanhe em Meu Time › Clube › Torcida.`, 'info');
}

function sign(s: GameState, ru: Rumor) {
  const my = s.character.clubId;
  const squad = s.league.squads[my];
  if (!squad) return;
  const r = R(s);
  const worst = squad.filter((p) => p.pos === ru.pos).sort((a, b) => a.overall - b.overall)[0];
  const free = new Set(squad.map((p) => p.number));
  let num = r.int(2, 40);
  while (free.has(num)) num++;
  const pl: SquadPlayer = { id: uid(s, 'pl'), name: ru.name, pos: ru.pos, age: ru.age, overall: ru.overall, value: ru.value, goals: 0, number: num };
  if (worst && squad.length >= 26) {
    squad.splice(squad.indexOf(worst), 1);
    addNews(s, my, `${clubById(my).name} negocia ${worst.name}`, `${worst.name} (${worst.pos}, ${worst.age} anos) deixa o clube.`, 'saida');
  }
  squad.push(pl);
  s.league.strength[my] = clamp(s.league.strength[my] + (pl.overall - (worst?.overall ?? 60)) / 25, 50, 95);
  addNews(s, my, `${clubById(my).name} anuncia ${pl.name}`, `Contratação de ${pl.name} (${pl.pos}, ${pl.age} anos, overall ${pl.overall}) junto ao ${clubById(ru.from).name} por R$ ${pl.value.toFixed(1)} mi.`, 'contratacao');
}

function resolve(s: GameState, m: MarketState, ru: Rumor) {
  const r = R(s);
  const my = s.character.clubId;
  const club = clubById(my);
  const chat = resenhaOf(s);
  const strong = ru.overall >= s.league.strength[my] + 2;
  const hit = ru.stage === 'negociando' && r.chance(ru.conf / 100);
  ru.closed = s.now;
  if (hit) {
    ru.stage = 'confirmado';
    sign(s, ru);
    m.mood = clamp(m.mood + (strong ? 8 : 3));
    s.fan.passion = clamp(s.fan.passion + (strong ? 3 : 1));
    s.needs.happiness = clamp(s.needs.happiness + (ru.stance === 'animado' ? 4 : 2));
    note(m, s, '✍️', `Confirmado: ${ru.name} é do ${club.short}!${strong ? ' Reforço de peso.' : ''}`);
    notify(s, 'Reforço confirmado ✍️', `${ru.name} (${ru.pos}, overall ${ru.overall}) é anunciado pelo ${club.short}.`, 'sucesso');
    const w = mate(s);
    if (chat && w) pushMsg(s, chat, w.id, strong ? `CHEGOUUU! ${ru.name} é nosso! 🔥🔥 Esse aí muda o time!` : `Saiu o ${ru.name}. Não é estrela, mas ajuda no elenco 👍`);
    const rv = s.people.find((p) => p.clubId !== my && clubById(my).rivals.includes(p.clubId));
    if (chat && rv && !strong && r.chance(0.5)) pushMsg(s, chat, rv.id, `${ru.name}? Isso é reforço pro ${club.short}? 😂`);
  } else {
    ru.stage = 'caiu';
    m.mood = clamp(m.mood - 3);
    if (ru.stance === 'animado') s.needs.happiness = clamp(s.needs.happiness - 3);
    note(m, s, '💔', `${ru.name} não vem: negócio caiu.`);
    const w = mate(s);
    if (chat && w) pushMsg(s, chat, w.id, ru.stance === 'animado' ? `Era só boato mesmo... ${ru.name} foi pra outro lugar 😞` : `Eu avisei, só acredito em anúncio oficial 😅 ${ru.name} não vem.`);
    if (ru.stance === 'animado') {
      const rv = s.people.find((p) => p.clubId !== my && club.rivals.includes(p.clubId));
      if (chat && rv) pushMsg(s, chat, rv.id, `Vi que o ${ru.name} nem veio, hein ${s.character.firstName}? 🤡`);
    }
  }
}

/** Palpite do torcedor: sobe a expectativa (pré-temporada ou janela). */
export function marketChoose(s: GameState, stance: string, id: string): string {
  const m = ensureMarket(s);
  if (stance === 'live') { s.needs.happiness = clamp(s.needs.happiness + 3); m.mood = clamp(m.mood + 2); return 'Você viu a apresentação do elenco: humor +3, torcida mais animada.'; }
  if (stance === 'skip') return 'Deixou pra ver os melhores momentos depois.';
  const ru = m.rumors.find((x) => x.id === id);
  if (!ru || ru.closed) return 'Esse boato já foi resolvido.';
  if (stance === 'animado') { ru.stance = 'animado'; ru.conf = clamp(ru.conf + 4); return `Você apostou em ${ru.name}: se vier, alegria dobrada; se cair, dói.`; }
  ru.stance = 'cetico';
  return 'Postura cética: sem frustração se o negócio cair.';
}

export function setSeasonGoal(s: GameState, pick: GoalId): { ok: boolean; msg: string } {
  const m = ensureMarket(s);
  const year = dateParts(s.now).y;
  const g = s.league.season;
  const yr = Number.isFinite(g) ? g : year;
  if (m.goal && m.goal.year === yr && !m.goal.done) return { ok: false, msg: 'Você já fez seu palpite desta temporada.' };
  m.goal = { year: yr, pick };
  return { ok: true, msg: `Palpite: ${GOALS[pick].label}. A resposta vem no fim da temporada.` };
}

export function marketDaily(s: GameState) {
  const m = ensureMarket(s);
  const r = R(s);
  const { y, m: mo, d } = dateParts(s.now);
  const w = windowInfo(s);
  m.mood = clamp(m.mood + (m.mood > 50 ? -0.4 : m.mood < 50 ? 0.4 : 0));
  // boatos em andamento
  for (const ru of m.rumors) {
    if (ru.closed) continue;
    ru.conf = clamp(ru.conf + r.int(-7, 10) + (ru.stance === 'animado' ? 1 : 0));
    if (ru.stage === 'boato' && ru.conf >= 60) {
      ru.stage = 'negociando';
      note(m, s, '🤝', `${ru.name}: conversas avançaram.`);
      const chat = resenhaOf(s), who = mate(s);
      if (chat && who) pushMsg(s, chat, who.id, `Parece que ${ru.name} tá perto de fechar com o ${clubById(s.character.clubId).short}! 🤝`);
    } else if (ru.stage === 'negociando' && ru.conf < 40) {
      ru.stage = 'boato';
    }
    if (s.now >= ru.ends) resolve(s, m, ru);
  }
  if (m.rumors.length > 14) m.rumors.length = 14;
  // novos boatos
  if (w.open && m.rumors.filter((x) => !x.closed).length < 2 && r.chance(mo === 12 ? 0.18 : 0.3)) newRumor(s, m);
  // pré-temporada: apresentação do elenco (uma vez por ano)
  if (w.pre && ((mo === 12 && d >= 12) || (mo === 1 && d >= 2))) {
    const yr = mo === 12 ? y + 1 : y;
    const k = `mk:pre:${yr}`;
    if (!s.counters[k]) {
      s.counters[k] = 1;
      const chat = resenhaOf(s), who = mate(s);
      const club = clubById(s.character.clubId);
      addNews(s, s.character.clubId, `${club.name} se apresenta para ${yr}`, 'Elenco volta aos trabalhos: avaliações físicas, treinos e os primeiros amistosos da pré-temporada.', 'geral');
      if (chat && who) pushMsg(s, chat, who.id, `Pré-temporada do ${club.short} começou! O elenco se apresenta hoje 😍 Vai ver a live?`, {
        replies: [{ label: '📺 Ver a apresentação', action: 'market:live:x' }, { label: '🙅 Depois vejo', action: 'market:skip:x' }],
      });
      notify(s, 'Pré-temporada começou 🏋️', `Faça seu palpite de meta para ${yr} em Meu Time › Clube › Torcida.`, 'jogo');
    }
  }
}

/** Fim da temporada: confere o palpite do torcedor. */
export function marketOnSeasonEnd(s: GameState, info: { season: number; pos: number; champion: boolean; promoted: boolean; relegated: boolean; division: string }) {
  const m = ensureMarket(s);
  const g = m.goal;
  if (!g || g.done || g.year !== info.season) return;
  g.done = true;
  const top = info.division === 'A' ? info.pos : info.promoted ? 1 : 99;
  const hit = g.pick === 'titulo' ? info.champion : g.pick === 'g4' ? info.champion || top <= 4 : g.pick === 'meio' ? info.champion || top <= 12 : !info.relegated;
  const def = GOALS[g.pick];
  const club = clubById(s.character.clubId);
  if (hit) {
    s.needs.happiness = clamp(s.needs.happiness + def.reward);
    s.fan.reputation = clamp(s.fan.reputation + (g.pick === 'titulo' || g.pick === 'g4' ? 2 : 1));
    m.mood = clamp(m.mood + 6);
    note(m, s, def.emoji, `Palpite certo em ${info.season}: ${def.label}.`);
    recordMemory(s, { key: `palpite-${info.season}`, category: 'clube', art: def.emoji, hue: clubHue(s), title: `Palpite certo: ${def.label}`, desc: `Você cravou "${def.label}" para o ${club.short} em ${info.season} e acertou. Humor +${def.reward}.`, place: '', details: [{ label: 'Palpite', value: def.label }, { label: 'Posição final', value: `${info.pos}º` }], silent: true });
    notify(s, 'Palpite certo! 🎯', `Você acertou a meta de ${info.season}: ${def.label}. Humor +${def.reward}.`, 'sucesso');
  } else {
    const hurt = g.pick === 'titulo' ? 4 : g.pick === 'g4' ? 2 : 0;
    s.needs.happiness = clamp(s.needs.happiness - hurt);
    m.mood = clamp(m.mood - 4);
    note(m, s, '😬', `Palpite errado em ${info.season}: ${def.label}.`);
    notify(s, 'Palpite errado 😬', `Você apostou em "${def.label}" e o ${club.short} ficou em ${info.pos}º. Ano que vem tem mais.`, 'info');
  }
}

export function marketView(s: GameState) {
  const m = ensureMarket(s);
  return { m, w: windowInfo(s), open: m.rumors.filter((x) => !x.closed), past: m.rumors.filter((x) => x.closed).slice(0, 6) };
}
