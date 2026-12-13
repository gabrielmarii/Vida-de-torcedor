// Modo Carreira: treinos do clube, jogos como jogador (oficiais, da base e de várzea),
// notas, gols, cartões, lesões e as escolhas que aparecem pelo caminho.
// Os jogos oficiais saem dos mesmos jogos já simulados do campeonato (s.league.fixtures):
// o resultado do time não muda, mas o que VOCÊ fez dentro dele (minutos, nota, gols) é seu.

import { autoOn } from './careerAuto';
import { drillById, posDef, venueById, type AttrId, type Pos } from '../data/career';
import { clubById, CLUBS, SERIE_B_CLUBS } from '../data/clubs';
import { condDef } from '../data/health';
import { cityById } from '../data/cities';
import { earn } from './finance';
import { unlock } from './achievements';
import { recordMemory, clubHue } from './memories';
import { active as activeConds, ensureHealth, getSick } from './health';
import { chargeAny, startActivity } from './sim';
import { compName, isClassic, isFinal, matchWinner } from './league';
import { pushEvent } from './events';
import {
  ageOf, applyDrill, clog, clubLevel, careerActive, ensureCareer, injure, leaveClub, overallOf, reactPeople, requestTransfer, retire, roleOf,
  specificDrill, tierOf, agentOf, type CareerState, type MatchRow, type SeasonLine,
} from './career';
import { DAY, HOUR, MIN } from './time';
import type { Commitment, Fixture, GameState } from './types';
import { R, brl, clamp, notify } from './util';

const injuredNow = (s: GameState) => activeConds(s).some((x) => condDef(x.defId).kind === 'lesao' && condDef(x.defId).noExercise);
const blockedNow = (s: GameState) => activeConds(s).some((x) => condDef(x.defId).noExercise);

export function lineFor(c: CareerState, season: number, clubId: string): SeasonLine {
  let l = c.stats.find((x) => x.season === season && x.clubId === clubId);
  if (!l) {
    l = { season, clubId, apps: 0, starts: 0, min: 0, goals: 0, assists: 0, ratingSum: 0, rated: 0, yellows: 0, reds: 0, cleanSheets: 0 };
    c.stats.push(l);
  }
  return l;
}

function poisson(r: { next(): number }, lambda: number) {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do { k++; p *= r.next(); } while (p > L);
  return k - 1;
}

// ---------- Treinos e jogos marcados na agenda ----------

export function careerPlayCommitment(s: GameState, cm: Commitment, kind: string) {
  const c = ensureCareer(s);
  const k = c.contract;
  if (!k) return;
  if (kind === 'treino') return clubTraining(s, cm);
  if (kind === 'jogo-base') return youthMatch(s, cm);
  if (kind === 'jogo') {
    const away = s.location.transit || s.location.cityId !== cm.cityId;
    if (blockedNow(s)) {
      startActivity(s, 'dm', 'Departamento médico (jogo)', Math.max(60, (cm.end - cm.start) / MIN - 60));
      return;
    }
    if (away && autoOn(s) && !(c.leaveUntil && s.now < c.leaveUntil)) return; // dispensa automática
    if (away && !(c.leaveUntil && s.now < c.leaveUntil)) {
      c.trust = clamp(c.trust - 14);
      c.fame = clamp(c.fame - 2);
      c.missed += 2;
      notify(s, 'Você faltou ao jogo! 😡', 'O clube contava com você na concentração. O treinador ficou furioso (confiança −14) e a diretoria vai multar.', 'perigo');
      clog(s, '😡', 'Faltou à concentração de um jogo.');
      if (k.salary > 0) { const fine = Math.round(k.salary * 0.15); chargeAny(s, fine, 'futebol', `Multa disciplinar: ${clubById(k.clubId).name}`); }
      return;
    }
    startActivity(s, 'jogo', cm.title, (cm.end - cm.start) / MIN);
    return;
  }
}

function clubTraining(s: GameState, cm: Commitment) {
  const c = ensureCareer(s);
  const k = c.contract!;
  const away = s.location.transit || s.location.cityId !== cm.cityId;
  const mins = (cm.end - cm.start) / MIN;
  if (c.leaveUntil && s.now < c.leaveUntil) return;
  if (blockedNow(s)) {
    // departamento médico: a fisioterapia acelera a volta
    const les = activeConds(s).find((x) => condDef(x.defId).kind === 'lesao');
    if (les) les.until = s.now + Math.round((les.until - s.now) * 0.97);
    startActivity(s, 'dm', 'Departamento médico', Math.min(mins, 90));
    return;
  }
  if (away && autoOn(s)) return; // dispensa automática
  if (away) {
    c.missed += 1;
    c.trust = clamp(c.trust - 5);
    notify(s, 'Faltou ao treino 😬', `Você não estava em ${cityById(cm.cityId).name} para "${cm.title}". Confiança do treinador −5. Peça dispensa antes de viajar (Perfil › Carreira).`, 'alerta');
    if (c.missed === 3 && k.salary > 0) {
      const fine = Math.round(k.salary * 0.1);
      chargeAny(s, fine, 'futebol', 'Multa por faltas nos treinos');
      notify(s, 'Multa por faltas', `Terceira falta no mês: multa de ${brl(fine)} e advertência.`, 'perigo');
    }
    if (c.missed >= 7) {
      leaveClub(s, 'Dispensado por indisciplina');
      c.fame = clamp(c.fame - 8);
      notify(s, 'Dispensado! 📄', `${clubById(k.clubId).name} rescindiu seu contrato por faltas e indisciplina.`, 'perigo');
      clog(s, '📄', 'Dispensado por faltas nos treinos.');
    }
    return;
  }
  let drill = String(cm.payload?.drill);
  const d = drillById(drill);
  if (!d || (d.gk && c.pos !== 'GOL')) drill = c.pos === 'GOL' ? 'goleiro' : specificDrill(c.pos);
  const tier = tierOf(s, k.clubId);
  const youth = k.kind === 'base' ? 0.1 : 0;
  const quality = (tier === 1 ? 1.5 : tier === 2 ? 1.2 : 0.95) + youth + (c.trust > 70 ? 0.05 : 0);
  const mult = c.hangoverUntil && c.hangoverUntil > s.now ? 0.5 : 1;
  const res = applyDrill(s, drill, quality, mult, { club: true });
  c.trust = clamp(c.trust + 0.5);
  startActivity(s, 'treino', cm.title, mins);
  if (res.injured) notify(s, 'Lesão no treino 🩼', 'Você se machucou no treino. O departamento médico já cuida de você (Perfil › Saúde).', 'alerta');
}

// ---------- Desempenho em jogo ----------

interface Ctx {
  clubId: string;
  oppId: string;
  home: boolean;
  tg: number;
  cg: number;
  comp: string;
  kind: 'oficial' | 'base' | 'varzea';
  t: number;
  fixtureId?: string;
  level?: number;
  big?: boolean;
}

const START: Record<string, [number, number]> = { titular: [0.9, 0.06], rotacao: [0.5, 0.35], reserva: [0.12, 0.4], fora: [0, 0.05] };

function perform(s: GameState, x: Ctx): MatchRow {
  const c = ensureCareer(s);
  const r = R(s);
  const h = ensureHealth(s);
  const pd = posDef(c.pos);
  const ovr = overallOf(c.attrs, c.pos);
  const row: MatchRow = { t: x.t, clubId: x.clubId, opp: x.oppId, home: x.home, hg: x.home ? x.tg : x.cg, ag: x.home ? x.cg : x.tg, comp: x.comp, kind: x.kind, role: 'nao-jogou', min: 0, rating: 0, goals: 0, assists: 0, yellow: 0, red: 0, fixtureId: x.fixtureId };
  if (injuredNow(s)) { row.role = 'dm'; return row; }
  if (c.suspended > 0 && x.kind !== 'varzea') { c.suspended -= 1; row.role = 'suspenso'; return row; }
  const role = x.kind === 'varzea' ? 'titular' : roleOf(s);
  let [pStart, pSub] = START[role];
  pStart = clamp(pStart + (c.trust - 50) / 400 + (c.forma - 50) / 600, 0, 0.97);
  let min = 0;
  const x1 = r.next();
  if (x.kind === 'varzea') { min = 90; row.role = 'titular'; }
  else if (x1 < pStart) { row.role = 'titular'; min = r.chance(0.4) ? r.int(58, 88) : 90; }
  else if (x1 < pStart + pSub) { row.role = 'banco'; min = r.int(8, 35); }
  else { row.role = 'nao-jogou'; return row; }
  const frac = min / 90;
  row.min = min;
  // lesão em jogo
  const age = ageOf(s);
  const injRisk = 0.032 * frac * (1.7 - h.fitness / 100) * (s.needs.energy < 35 ? 1.5 : 1) * (age > 30 ? 1.25 : 1) * (x.kind === 'varzea' ? 1.5 : 1);
  let hurt: string | null = null;
  if (r.chance(injRisk)) {
    hurt = injure(s, 0.12, 'em jogo');
    row.min = Math.max(3, Math.min(row.min, r.int(5, 80)));
    row.note = 'Saiu lesionado';
  }
  const m2 = row.min / 90;
  // nível do adversário e contexto
  const lvl = x.level ?? clubLevel(s, x.oppId);
  const myLvl = x.kind === 'varzea' ? lvl : clubLevel(s, x.clubId);
  const ref = x.kind === 'base' ? lvl * 0.66 - 2 : x.kind === 'varzea' ? 45 : lvl * 0.92;
  // gols e assistências: saem dos gols do time
  const skill = clamp(0.62 + (ovr - (x.kind === 'base' ? myLvl * 0.66 : myLvl * 0.93)) / 55, 0.25, 1.9) * (1 + (c.forma - 50) / 250);
  for (let i = 0; i < x.tg; i++) {
    if (r.chance(clamp(pd.goalShare * m2 * skill, 0, 0.8))) row.goals += 1;
    else if (r.chance(clamp(pd.assistShare * m2 * skill, 0, 0.7))) row.assists += 1;
  }
  const cs = x.cg === 0;
  const resBonus = x.tg > x.cg ? 0.45 : x.tg < x.cg ? -0.45 : 0;
  let rating = 6.0 + (ovr - ref) / 24 + resBonus + (c.forma - 50) / 130 + (h.fitness - 50) / 160 + r.normal(0, 0.62)
    + row.goals * 0.95 + row.assists * 0.6;
  if (pd.id === 'GOL') rating += (cs ? 0.55 : -0.12 * x.cg);
  else if (pd.id === 'ZAG' || pd.id === 'LAT' || pd.id === 'VOL') rating += (cs ? 0.3 : -0.06 * x.cg);
  if (c.hangoverUntil && c.hangoverUntil > x.t) rating -= 0.7;
  if (s.needs.sleep < 35) rating -= 0.3;
  if (row.min < 25) rating = 6 + (rating - 6) * 0.5;
  rating = clamp(rating, 3, 10);
  row.rating = Math.round(rating * 10) / 10;
  // cartões
  const disc = (50 - c.trust) / 150;
  if (r.chance(clamp(0.1 * pd.cards * m2 * (1 + disc), 0, 0.6))) row.yellow = 1;
  if (r.chance(0.013 * pd.cards * m2 * (1 + disc))) { row.red = 1; row.yellow = 0; }
  if (row.yellow) { c.yellowAcc += 1; if (c.yellowAcc >= 3 && x.kind !== 'varzea') { c.yellowAcc = 0; c.suspended += 1; notify(s, 'Terceiro amarelo 🟨', 'Você está suspenso do próximo jogo.', 'alerta'); } }
  if (row.red) { c.suspended += r.int(1, 3); notify(s, 'Expulso! 🟥', `Você foi expulso e pega ${c.suspended} jogo(s) de suspensão.`, 'perigo'); c.trust = clamp(c.trust - 6); }
  // efeitos no corpo e na cabeça
  const n = s.needs;
  n.energy = clamp(n.energy - 30 * m2);
  n.stress = clamp(n.stress + (x.tg < x.cg ? 5 : -2) * m2 + (x.big ? 3 : 0));
  n.happiness = clamp(n.happiness + ((rating - 6.2) * 3 + (x.tg > x.cg ? 4 : x.tg < x.cg ? -4 : 0)) * Math.max(0.3, m2));
  c.forma = clamp(c.forma + 6 * m2);
  c.trust = clamp(c.trust + (row.min >= 20 ? (rating - 6.3) * 1.5 : 0));
  c.visibility = clamp(c.visibility + (x.kind === 'varzea' ? 3 : 0.5));
  if (hurt) c.trust = clamp(c.trust + 0);
  return row;
}

function pushRow(s: GameState, row: MatchRow) {
  const c = ensureCareer(s);
  c.matches.unshift(row);
  if (c.matches.length > 80) c.matches.length = 80;
}

const rowText = (_s: GameState, row: MatchRow) => `${clubById(row.clubId).short} ${row.hg} x ${row.ag} ${clubById(row.opp).short}`;

function afterRow(s: GameState, row: MatchRow, who: 'oficial' | 'base') {
  const c = ensureCareer(s);
  const k = c.contract;
  const line = lineFor(c, s.league.season, row.clubId);
  if (who === 'oficial' && (row.role === 'titular' || row.role === 'banco')) {
    line.apps += 1;
    if (row.role === 'titular') line.starts += 1;
    line.min += row.min;
    line.goals += row.goals;
    line.assists += row.assists;
    line.ratingSum += row.rating;
    line.rated += 1;
    line.yellows += row.yellow;
    line.reds += row.red;
    if (row.min >= 60 && (row.home ? row.ag : row.hg) === 0) line.cleanSheets += 1;
  }
  if (row.role === 'nao-jogou' || row.role === 'titular' && row.min === 0) c.benchRun += 1; else if (row.min > 0) c.benchRun = 0;
  if (!k) return;
  // premiações
  const won = (row.home ? row.hg > row.ag : row.ag > row.hg);
  if (who === 'oficial' && row.min > 0) {
    let bonus = 0;
    if (won) bonus += k.winBonus;
    bonus += k.goalBonus * row.goals;
    if (bonus > 0) { earn(s, bonus, 'salario', `Bicho: ${rowText(s, row)}`); c.earned += bonus; }
  }
  if (row.min > 0) {
    const tier = tierOf(s, row.clubId);
    c.fame = clamp(c.fame + (who === 'oficial' ? (0.12 + (tier === 1 ? 0.3 : tier === 2 ? 0.1 : 0)) * (row.min / 90) : 0.05) + (row.rating >= 8 ? 0.7 : 0) + row.goals * (tier === 1 ? 0.8 : 0.4));
    if (who === 'oficial') {
      s.fan.reputation = clamp(s.fan.reputation + 0.1);
      unlock(s, 'carreira-estreia');
    }
  }
  if (row.goals > 0) {
    unlock(s, 'carreira-primeiro-gol');
    if (!c.marks['gol-react'] || s.now - c.marks['gol-react'] > 10 * DAY) { c.marks['gol-react'] = s.now; reactPeople(s, 'gol'); }
    recordMemory(s, { key: `carreira-gol-${row.fixtureId ?? row.t}`, category: 'vida', title: row.goals > 1 ? `${row.goals} gols pelo ${clubById(row.clubId).name}` : `Gol pelo ${clubById(row.clubId).name}`, desc: `${rowText(s, row)} • nota ${row.rating.toFixed(1)}`, place: cityById(clubById(row.clubId).cityId).name, art: '⚽', hue: clubHue(s, row.clubId), details: [{ label: 'Placar', value: rowText(s, row) }, { label: 'Gols', value: String(row.goals) }], silent: row.goals < 2 && who !== 'oficial' || (c.matches.filter((m) => m.goals > 0).length > 3 && row.goals < 2) });
  }
  if (row.rating >= 8.5 && row.min >= 45) unlock(s, 'carreira-craque');
  if (row.min >= 60 || row.goals) {
    notify(s, who === 'oficial' ? 'Seu jogo ⚽' : 'Jogo da base ⚽', `${rowText(s, row)} • ${row.role === 'banco' ? `entrou aos ${90 - row.min}'` : `${row.min}'`} • nota ${row.rating.toFixed(1)}${row.goals ? ` • ${row.goals} gol(s)` : ''}${row.assists ? ` • ${row.assists} assist.` : ''}`, 'jogo');
  }
}

// ---------- Jogo oficial do clube ----------

export function careerOnFullTime(s: GameState, f: Fixture) {
  const c = s.career;
  if (!c || c.stage !== 'pro' || !c.contract || c.contract.kind === 'base') return;
  const k = c.contract;
  if (f.home !== k.clubId && f.away !== k.clubId) return;
  if (c.done.includes(f.id)) return;
  c.done.push(f.id);
  if (c.done.length > 120) c.done.shift();
  const home = f.home === k.clubId;
  const opp = home ? f.away : f.home;
  const tg = home ? f.hg : f.ag;
  const cg = home ? f.ag : f.hg;
  const final = isFinal(f);
  const r = R(s);
  const row = perform(s, { clubId: k.clubId, oppId: opp, home, tg, cg, comp: compName(f), kind: 'oficial', t: f.kickoff, fixtureId: f.id, big: final || isClassic(f) });
  // o gol é seu: troca o artilheiro no lance
  if (row.goals > 0) {
    let left = row.goals;
    const name = `${s.character.firstName} ${s.character.lastName}`;
    for (const ev of f.events) {
      if (left <= 0) break;
      if ((ev.type === 'gol' || ev.type === 'penalti') && ev.side === (home ? 'home' : 'away') && ev.player !== name) {
        const sq = s.league.squads[k.clubId]?.find((p) => p.name === ev.player);
        if (sq && sq.goals > 0) sq.goals -= 1;
        ev.player = name;
        left--;
      }
    }
  }
  pushRow(s, row);
  afterRow(s, row, 'oficial');
  const winner = matchWinner(f);
  if (row.min > 0 && winner === k.clubId && final) {
    c.fame = clamp(c.fame + 3);
  }
  // consequências de longo prazo
  if (c.marks['fix'] && r.chance(0.025) && !c.marks['banido']) {
    c.marks['banido'] = s.now;
    leaveClub(s, 'Banido por manipulação de resultado');
    c.fame = 0;
    retire(s, 'Banido do futebol por manipulação de resultado');
    notify(s, 'Banido do futebol! ⚖️', 'A investigação sobre apostas descobriu o esquema do jogo combinado. Sua carreira acabou.', 'perigo');
    return;
  }
  if (opp === s.character.clubId && row.min > 0 && !s.pendingEvents.length) {
    pushEvent(s, {
      title: 'Contra o time do coração ❤️', emoji: '⚽',
      body: row.goals > 0 ? `Você marcou contra o ${clubById(opp).name}, o time que sempre torceu. Como reage?` : `Você enfrentou o ${clubById(opp).name}, o time que sempre torceu. Como foi o clima?`,
      options: [
        { label: row.goals > 0 ? 'Comemorar o gol' : 'Jogar sério e competir', action: 'car-coracao:comemorar', hint: 'Profissionalismo: fama sobe, parte da torcida se irrita' },
        { label: row.goals > 0 ? 'Respeitar e não comemorar' : 'Cumprimentar a torcida', action: 'car-coracao:respeitar', hint: 'A torcida do coração aplaude' },
      ],
      data: { goals: row.goals },
    });
  }
  // lesão aparece no jogo
  if (c.benchRun >= 5 && c.trust < 50 && roleOf(s) !== 'titular' && !s.pendingEvents.length && (!c.marks['briga'] || s.now - c.marks['briga'] > 60 * DAY)) {
    c.marks['briga'] = s.now;
    pushEvent(s, {
      title: 'Clima pesado com o treinador 😤', emoji: '😤',
      body: 'Você está há várias rodadas fora da lista. Os repórteres perguntam se há problema com o treinador. O que você faz?',
      options: [
        { label: 'Conversar e pedir desculpa pela fase', action: 'car-briga:desculpa', hint: 'Recupera a confiança aos poucos' },
        { label: 'Reclamar na imprensa', action: 'car-briga:imprensa', hint: 'Ganha fama, mas o treinador não perdoa' },
        { label: 'Pedir para sair do clube', action: 'car-briga:sair', hint: 'Entra na lista de transferências' },
      ],
    });
  }
  if (!c.marks['aposta-ano'] || s.now - c.marks['aposta-ano'] > 365 * DAY) {
    if (tierOf(s, k.clubId) >= 2 && ageOf(s) >= 19 && r.chance(0.012) && !s.pendingEvents.length) {
      c.marks['aposta-ano'] = s.now;
      pushEvent(s, {
        title: 'Proposta suspeita 🕶️', emoji: '🕶️',
        body: 'Um desconhecido, ligado a casas de apostas, oferece dinheiro vivo para você "facilitar" o resultado de um jogo. Ninguém vai saber...',
        options: [
          { label: 'Recusar e ir embora', action: 'car-aposta:recusar', hint: 'Mantém a consciência limpa' },
          { label: 'Aceitar o dinheiro', action: 'car-aposta:aceitar', hint: 'Dinheiro rápido, risco enorme de banimento' },
          { label: 'Denunciar ao clube e à polícia', action: 'car-aposta:denunciar', hint: 'Ganha respeito, mas vem ameaça' },
        ],
      });
    }
  }
  // convocação
  const age = ageOf(s);
  const ovr = overallOf(c.attrs, c.pos);
  if (row.min > 0 && r.chance(0.03)) {
    const kind = ovr >= 76 && c.fame >= 55 ? 'principal' : age <= 20 && ovr >= 64 && c.fame >= 22 ? 'sub20' : null;
    if (kind) {
      c.caps[kind] += 1;
      c.fame = clamp(c.fame + (kind === 'principal' ? 8 : 4));
      earn(s, kind === 'principal' ? 25000 : 6000, 'salario', `Convocação: ${kind === 'principal' ? 'Seleção principal' : 'Seleção sub-20'}`);
      unlock(s, 'carreira-selecao');
      notify(s, 'CONVOCADO! 🇧🇷', `Você foi chamado para a ${kind === 'principal' ? 'Seleção Brasileira principal' : 'Seleção sub-20'}. Dois dias de concentração.`, 'sucesso');
      reactPeople(s, 'assinou', 'CONVOCADO PRA SELEÇÃO?!! 🇧🇷😭😭 vou chorar aqui');
      recordMemory(s, { key: `carreira-selecao-${kind}-${c.caps[kind]}`, category: 'vida', title: kind === 'principal' ? 'Convocação para a Seleção' : 'Convocação para a sub-20', desc: 'Vestir a camisa do Brasil: o sonho de todo moleque.', place: cityById(s.location.cityId).name, art: '🇧🇷', hue: 140, details: [{ label: 'Categoria', value: kind }] });
      startActivity(s, 'selecao', 'Concentração da Seleção', 48 * 60);
    }
  }
  // contrato em risco
  if (row.min > 0 && !c.marks['aviso-contrato'] && tierOf(s, k.clubId) === 3 && c.trust < 15) {
    c.marks['aviso-contrato'] = s.now;
    notify(s, 'Diretoria ameaça dispensar 📄', 'A confiança do treinador no seu trabalho está muito baixa. Reaja nos treinos.', 'alerta');
  }
}

// ---------- Jogo da base ----------

function youthMatch(s: GameState, cm: Commitment) {
  const c = ensureCareer(s);
  const k = c.contract!;
  const away = s.location.transit || s.location.cityId !== cm.cityId;
  if (blockedNow(s)) { startActivity(s, 'dm', 'Departamento médico', 120); return; }
  if (away && !(c.leaveUntil && s.now < c.leaveUntil)) {
    c.trust = clamp(c.trust - 10);
    c.missed += 1;
    notify(s, 'Faltou ao jogo da base 😡', 'O clube contava com você. Confiança do treinador −10.', 'perigo');
    return;
  }
  const r = R(s);
  const pool = [...CLUBS, ...SERIE_B_CLUBS].filter((x) => x.id !== k.clubId);
  const oppDef = r.pick(pool);
  const myL = clubLevel(s, k.clubId) * 0.66;
  const opL = clubLevel(s, oppDef.id) * 0.66;
  const tg = poisson(r, Math.exp(0.15 + (myL - opL) / 28));
  const cg = poisson(r, Math.exp(0.05 - (myL - opL) / 28));
  const home = r.chance(0.5);
  const row = perform(s, { clubId: k.clubId, oppId: oppDef.id, home, tg: Math.min(tg, 6), cg: Math.min(cg, 6), comp: 'Campeonato de base', kind: 'base', t: s.now, level: clubLevel(s, oppDef.id) });
  pushRow(s, row);
  afterRow(s, row, 'base');
  startActivity(s, 'jogo', cm.title, (cm.end - cm.start) / MIN);
  if (row.min > 0 && row.rating >= 7.5) c.visibility = clamp(c.visibility + 2);
}

// ---------- Várzea ----------

export function playVarzea(s: GameState): { ok: boolean; msg: string } {
  const c = ensureCareer(s);
  if (!careerActive(s)) return { ok: false, msg: 'Comece a carreira primeiro.' };
  if (c.contract) return { ok: false, msg: 'Com contrato, você não pode jogar várzea (o clube proíbe).' };
  if (s.location.transit) return { ok: false, msg: 'Você está em trânsito.' };
  if (s.location.cityId !== s.character.homeCityId) return { ok: false, msg: 'A várzea que você conhece fica na sua cidade.' };
  if (blockedNow(s)) return { ok: false, msg: 'Lesionado ou doente: nada de bola agora.' };
  if (s.needs.energy < 30) return { ok: false, msg: 'Sem energia para jogar 90 minutos.' };
  const hr = s.now % DAY / HOUR;
  if (hr < 7 || hr >= 21) return { ok: false, msg: 'Jogo de várzea só entre 7h e 21h.' };
  if (c.matches.filter((m) => m.kind === 'varzea' && s.now - m.t < 7 * DAY).length >= 3) return { ok: false, msg: 'Três jogos por semana já bastam. O joelho agradece.' };
  const r = R(s);
  const ovr = overallOf(c.attrs, c.pos);
  const level = 38 + r.int(0, 14);
  const diff = (ovr - level) / 18;
  const tg = Math.min(8, poisson(r, Math.exp(0.35 + diff)));
  const cg = Math.min(8, poisson(r, Math.exp(0.15 - diff * 0.5)));
  const names = ['Real Várzea', 'Unidos do Bairro', 'Sociedade Esportiva Vila Nova', 'Estrela FC', 'Boca do Campinho', 'Amigos da Bola', 'Ajax do Jardim'];
  const row = perform(s, { clubId: '', oppId: '', home: true, tg, cg, comp: 'Várzea', kind: 'varzea', t: s.now, level });
  row.note = `vs ${r.pick(names)}`;
  pushRow(s, row);
  startActivity(s, 'jogo', `Jogo de várzea (${row.note})`, 130);
  const win = tg > cg;
  let pay = 0;
  if (win) { pay = r.pick([30, 50, 80, 120]); earn(s, pay, 'renda_extra', 'Bicho da várzea'); }
  if (row.goals > 0 || row.rating >= 8) c.fame = clamp(c.fame + 0.3);
  c.fame = clamp(c.fame + 0.05);
  // olheiro na arquibancada
  let scout = '';
  if (row.rating >= 7.5 && r.chance(0.18)) { c.visibility = clamp(c.visibility + 8); scout = ' Tinha um olheiro na beira do campo anotando seu nome.'; }
  return { ok: true, msg: `⚽ ${row.note}: ${tg} x ${cg}${win ? ' (vitória)' : tg === cg ? ' (empate)' : ' (derrota)'} • nota ${row.rating.toFixed(1)}${row.goals ? ` • ${row.goals} gol(s)` : ''}${pay ? ` • bicho ${brl(pay)}` : ''}.${scout}` };
}

// ---------- Escolhas (eventos) ----------

export function resolveCareerEvent(s: GameState, action: string, data: Record<string, string | number> | undefined): string | null {
  const [ns, opt] = action.split(':');
  if (!ns.startsWith('car-')) return null;
  const c = ensureCareer(s);
  const r = R(s);
  switch (ns) {
    case 'car-balada': {
      const p = s.people.find((x) => x.id === data?.personId);
      if (opt === 'ir') {
        if (p) { p.affinity = clamp(p.affinity + 8); p.lastContact = s.now; }
        s.needs.happiness = clamp(s.needs.happiness + 10);
        s.needs.stress = clamp(s.needs.stress - 6);
        s.needs.sleep = clamp(s.needs.sleep - 15);
        c.hangoverUntil = Number(data?.kickoff ?? s.now) + 3 * HOUR;
        getSick(s, 'ressaca', { quiet: true });
        if (r.chance(0.4)) {
          c.trust = clamp(c.trust - 12);
          c.fame = clamp(c.fame - 2);
          notify(s, 'Foto vazou nas redes 📸', 'Alguém flagrou você na balada na véspera do jogo. O clube não gostou (confiança −12).', 'perigo');
          return 'Você se divertiu, mas a foto vazou e a diretoria ficou sabendo.';
        }
        return 'Noitada boa, mas o corpo vai cobrar amanhã no jogo.';
      }
      if (p) p.affinity = clamp(p.affinity - 4);
      c.trust = clamp(c.trust + 3);
      s.needs.sleep = clamp(s.needs.sleep + 6);
      return 'Casa cedo e foco no jogo. O amigo reclamou, mas entendeu.';
    }
    case 'car-cirurgia': {
      const cond = ensureHealth(s).conditions.find((x) => x.id === data?.condId);
      const particular = opt === 'particular';
      if (particular && !chargeAny(s, 38000, 'saude', 'Cirurgia do ligamento (especialista)')) return 'Sem saldo nem limite para o cirurgião. Foi pelo clube.';
      const ok2 = particular && s.finance.balance >= -1e9;
      if (cond) cond.until = s.now + Math.round((cond.until - s.now) * (ok2 ? 0.8 : 1));
      const loss = r.chance(particular ? 0.25 : 0.55);
      if (loss) {
        c.attrs.ritmo = Math.max(15, c.attrs.ritmo - r.int(2, 4));
        c.attrs.fisico = Math.max(15, c.attrs.fisico - r.int(1, 3));
      }
      c.forma = clamp(c.forma - 25);
      clog(s, '🏥', `Cirurgia no joelho${particular ? ' (especialista)' : ' (clube)'}${loss ? ' com sequelas' : ' sem sequelas'}.`);
      return loss ? 'A cirurgia foi bem, mas o joelho nunca mais será o mesmo: perdeu explosão e físico.' : 'Cirurgia perfeita! A recuperação vai ser longa, mas sem sequelas.';
    }
    case 'car-salario': {
      const owed = c.owed;
      if (opt === 'esperar') { c.trust = clamp(c.trust + 2); s.needs.stress = clamp(s.needs.stress + 6); return 'Você decidiu esperar e manter o grupo unido. O dinheiro aperta.'; }
      if (opt === 'cobrar') {
        if (r.chance(0.5)) { earn(s, Math.round(owed * 0.9), 'salario', 'Salários atrasados (cobrança)'); c.earned += owed; c.owed = 0; c.owedSince = undefined; return 'A cobrança funcionou: o presidente pagou quase tudo.'; }
        c.trust = clamp(c.trust - 10); s.needs.happiness = clamp(s.needs.happiness - 6);
        return 'O presidente fez cara feia e nada de dinheiro. O clima azedou.';
      }
      leaveClub(s, 'Rescisão indireta (salários atrasados)');
      c.pendingPay = { t: s.now + 25 * DAY, amount: Math.round(owed * 0.7), why: 'Acordo trabalhista (rescisão indireta)' };
      c.owed = 0; c.owedSince = undefined;
      c.fame = clamp(c.fame - 2);
      return 'Você entrou na Justiça e saiu livre. O acordo (70% do que era devido) cai em cerca de 25 dias.';
    }
    case 'car-coracao': {
      const heart = s.character.clubId;
      const fans = s.people.filter((p) => p.clubId === heart);
      if (opt === 'comemorar') {
        c.fame = clamp(c.fame + 3);
        s.fan.reputation = clamp(s.fan.reputation - 6);
        for (const p of fans) p.affinity = clamp(p.affinity - 4);
        s.needs.happiness = clamp(s.needs.happiness + 8);
        return 'Profissional! Você comemorou, a imprensa elogiou e parte da torcida do coração te chamou de ingrato.';
      }
      s.fan.reputation = clamp(s.fan.reputation + 4);
      for (const p of fans) p.affinity = clamp(p.affinity + 3);
      c.trust = clamp(c.trust - 1);
      return 'A arquibancada do seu time do coração aplaudiu o respeito. O seu clube atual entendeu... mais ou menos.';
    }
    case 'car-briga': {
      if (opt === 'desculpa') { c.trust = clamp(c.trust + 10); return 'Conversa franca com o treinador: ele gostou da humildade.'; }
      if (opt === 'imprensa') { c.fame = clamp(c.fame + 4); c.trust = clamp(c.trust - 25); s.needs.stress = clamp(s.needs.stress + 8); return 'Declaração polêmica: virou manchete, mas o treinador não te perdoou.'; }
      return requestTransfer(s).msg;
    }
    case 'car-aposta': {
      if (opt === 'recusar') { c.fame = clamp(c.fame + 0.5); return 'Você recusou e foi embora. Consciência limpa.'; }
      if (opt === 'denunciar') { c.trust = clamp(c.trust + 6); c.fame = clamp(c.fame + 6); s.needs.stress = clamp(s.needs.stress + 15); clog(s, '⚖️', 'Denunciou uma tentativa de manipulação de resultado.'); return 'Você denunciou o esquema. O clube e a federação te elogiaram, mas chegaram ameaças.'; }
      const v = r.int(12, 35) * 1000;
      earn(s, v, 'outros', 'Dinheiro "por fora"');
      c.marks['fix'] = s.now;
      s.needs.stress = clamp(s.needs.stress + 12);
      return `Você aceitou ${brl(v)}. Agora vive com medo de uma investigação.`;
    }
    case 'car-agente': {
      if (opt === 'recusar') return 'Você dispensou o "empresário".';
      if (!chargeAny(s, 3500, 'futebol', 'Taxa do empresário')) return 'Sem dinheiro para a taxa. O empresário foi embora.';
      if (r.chance(0.7)) { c.marks['picareta'] = s.now; s.needs.happiness = clamp(s.needs.happiness - 8); return 'Era golpe: o empresário sumiu com o dinheiro e o número não atende mais.'; }
      c.visibility = clamp(c.visibility + 15);
      return 'Era de verdade! Ele mostrou seus vídeos para alguns clubes e sua visibilidade subiu.';
    }
    default:
      return null;
  }
}

/** Agente picareta: aparece para amador sem clube. */
export function maybeShadyAgent(s: GameState) {
  const c = ensureCareer(s);
  if (c.stage !== 'amador' || ageOf(s) < 16 || c.marks['picareta'] || s.pendingEvents.length) return;
  if (!R(s).chance(0.012)) return;
  c.marks['picareta'] = s.now;
  pushEvent(s, {
    title: 'Empresário promete clube grande 🤝', emoji: '🤝',
    body: 'Um homem de terno abordou você depois do jogo: "Garoto, tenho contatos em clubes da Série A e até na Europa. Só preciso de uma taxa de R$ 3.500 para montar seu vídeo."',
    options: [
      { label: 'Pagar a taxa (R$ 3.500)', action: 'car-agente:pagar', hint: 'Pode ser a chance... ou um golpe' },
      { label: 'Recusar', action: 'car-agente:recusar', hint: 'Desconfiança é boa conselheira' },
    ],
  });
}

export { agentOf, venueById };
export type { Pos, AttrId };
