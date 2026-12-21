import { ACHIEVEMENTS, fanLevel } from '../data/progression';
import type { GameState } from './types';
import { notify } from './util';
import { memoryFromAchievement } from './memories';
import { checkGoals } from './goals';
import { checkLenda, checkSecret } from './lenda';

export function unlock(s: GameState, id: string) {
  if (s.achievements[id]) return;
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a) return;
  s.achievements[id] = s.now;
  memoryFromAchievement(s, id);
  addXp(s, a.xp);
  notify(s, `Conquista: ${a.name} ${a.emoji}`, `${a.desc} (+${a.xp} XP)`, 'sucesso');
}

export function addXp(s: GameState, xp: number) {
  const before = fanLevel(s.fan.xp).level;
  s.fan.xp += xp;
  const after = fanLevel(s.fan.xp);
  if (after.level > before) notify(s, 'Subiu de nível! ⭐', `Agora você é: ${after.name}.`, 'sucesso');
}

export function checkAchievements(s: GameState) {
  const f = s.fan;
  if (f.gamesAttended >= 1) unlock(s, 'primeiro-jogo');
  if (f.gamesAttended >= 10) unlock(s, '10-jogos');
  if (f.gamesAttended >= 100) unlock(s, '100-jogos');
  if (f.trips >= 1) unlock(s, 'primeira-viagem');
  if (f.classicsAttended >= 1) unlock(s, 'primeiro-classico');
  if (f.finalsAttended >= 1) unlock(s, 'primeira-final');
  if (f.caravans >= 1) unlock(s, 'primeira-caravana');
  if (f.awayGames >= 1) unlock(s, 'jogo-fora');
  if (f.stadiums.length >= 5) unlock(s, '5-estadios');
  if (f.stadiums.length >= 10) unlock(s, '10-estadios');
  if (f.torcidaMember) unlock(s, 'torcida');
  if (s.inventory.some((i) => i.category === 'camisa')) unlock(s, 'primeira-camisa');
  if (s.inventory.length >= 10) unlock(s, 'colecionador');
  if (s.job || s.jobHistory.length) unlock(s, 'primeiro-emprego');
  if (s.people.some((p) => p.role === 'amigo' && p.affinity >= 70)) unlock(s, 'primeiro-amigo');
  if (s.relationship.status === 'casado') unlock(s, 'casamento');
  if (s.finance.savings >= 10000) unlock(s, 'reserva');
  if (s.business) unlock(s, 'empreendedor');
  const stats = Object.values(s.income?.stats ?? {});
  if (stats.some((x) => x.jobs > 0)) unlock(s, 'primeiro-bico');
  if (stats.reduce((a, x) => a + x.earned, 0) >= 1000) unlock(s, 'bicos-1000');
  if ((s.finance.goals ?? []).some((g) => g.done)) unlock(s, 'meta-batida');
  const inv = s.finance.investments;
  if ([s.finance.savings, inv.cdb, inv.acoes, inv.cripto, inv.tesouro ?? 0, inv.fii ?? 0].filter((v) => v > 0).length >= 3) unlock(s, 'carteira-diversa');
  if (Object.values(s.finance.tax ?? {}).some((x) => x.filedAt && !x.fined)) unlock(s, 'declarou-ir');
  checkGoals(s);
  checkLenda(s);
  checkSecret(s);
}
