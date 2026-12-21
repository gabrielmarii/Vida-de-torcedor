// Final do jogo: Lenda do Torcedor. Ao cumprir 100% das metas (engine/goals.ts) o torcedor vira
// lenda: cena final, Salão da Fama (guardado também fora do save, para o Jogo Novo+), Final eterna
// do Mundial na arquibancada, hino com o seu nome, estátua no museu, troféu e camisa dourada,
// Modo Lenda (metas secretas) e herança para o próximo torcedor da família.
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { GOALS, ensureGoals } from './goals';
import { ensureMemories, recordMemory, clubHue } from './memories';
import { clubTitles, totalTitles } from './titles';
import { addXp } from './achievements';
import { earn, netWorth } from './finance';
import { shortName, isFamilyRole } from './people';
import { ageAt, fmtDate } from './time';
import type { GameState } from './types';
import { brl, notify } from './util';

export interface LendaAncestor { name: string; clubId: string; titles: number; games: number; trips: number }
export interface LendaFinal { at: number; companions: string[]; score: number; rating: string; beats: string[] }
export interface LendaState {
  doneAt?: number;
  sceneSeen?: boolean;
  final?: LendaFinal;
  anthem?: number;
  statue?: { at: number; pose: string; plaque: string };
  /** geração: 1 = primeiro torcedor; Jogo Novo+ soma */
  gen: number;
  ancestors: LendaAncestor[];
  /** bônus do Jogo Novo+ já aplicado */
  plus?: boolean;
  legendMode?: boolean;
  secret: Record<string, number>;
  secretClaimed: Record<string, number>;
}

export function ensureLenda(s: GameState): LendaState {
  const l = (s.lenda ??= { gen: 1, ancestors: [], secret: {}, secretClaimed: {} } as LendaState);
  l.gen ||= 1; l.ancestors ??= []; l.secret ??= {}; l.secretClaimed ??= {};
  return l;
}

const clubTitleCount = (s: GameState) => totalTitles(clubTitles(s, s.character.clubId));
export const fullName = (s: GameState) => `${s.character.firstName} ${s.character.lastName}`.trim();

/** Progresso rumo ao final: metas cumpridas / total. */
export function lendaProgress(s: GameState) {
  const g = ensureGoals(s);
  const done = GOALS.filter((d) => g.done[d.id] !== undefined || d.prog(s) >= d.target).length;
  return { done, total: GOALS.length, ready: done >= GOALS.length };
}

// ---------- Salão da Fama (persistente entre saves) ----------
export interface HallEntry { name: string; clubId: string; gen: number; years: number; titles: number; games: number; stadiums: number; trips: number; memories: number; friends: string[]; worth: number; final: boolean; rating?: string; when: string }
const HALL_KEY = 'vmf-hall';
export function readHall(): HallEntry[] {
  try { const raw = globalThis.localStorage?.getItem(HALL_KEY); const a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a : []; } catch { return []; }
}
function writeHall(list: HallEntry[]) { try { globalThis.localStorage?.setItem(HALL_KEY, JSON.stringify(list.slice(-30))); } catch { /* sem armazenamento */ } }

export function hallEntry(s: GameState): HallEntry {
  const l = ensureLenda(s);
  const friends = s.people.filter((p) => p.role === 'amigo').sort((a, b) => b.affinity - a.affinity).slice(0, 5).map((p) => shortName(p));
  return {
    name: fullName(s), clubId: s.character.clubId, gen: l.gen, years: yearsPlayed(s),
    titles: clubTitleCount(s), games: s.fan.gamesAttended, stadiums: s.fan.stadiums.length, trips: s.fan.trips, memories: ensureMemories(s).length,
    friends, worth: Math.round(netWorth(s)), final: !!l.final, rating: l.final?.rating, when: fmtDate(l.doneAt ?? s.now),
  };
}
const yearsPlayed = (s: GameState) => Math.max(1, new Date(s.now).getFullYear() - 2027 + 1);

export function saveToHall(s: GameState) {
  const e = hallEntry(s);
  const list = readHall().filter((h) => !(h.name === e.name && h.gen === e.gen));
  list.push(e);
  writeHall(list);
}

// ---------- Créditos ----------
export interface CreditLine { emoji: string; title: string; text: string }
export function lendaCredits(s: GameState): CreditLine[] {
  const club = clubById(s.character.clubId);
  const e = hallEntry(s);
  const partner = s.people.find((p) => p.id === s.relationship.partnerId);
  const kids = s.people.filter((p) => p.role === 'filho');
  const fam = s.people.filter((p) => isFamilyRole(p.role) && p.role !== 'filho').slice(0, 4).map((p) => shortName(p));
  const out: CreditLine[] = [
    { emoji: '🌟', title: 'Estrelando', text: `${e.name}, ${ageAt(s.character.birth, s.now)} anos, de ${cityById(s.character.homeCityId)?.name ?? 'casa'}` },
    { emoji: '❤️', title: 'Pelas cores de', text: `${club.name}, ${e.titles} título(s) vividos de perto` },
    { emoji: '🏟️', title: 'Na arquibancada', text: `${e.games} jogos em ${e.stadiums} estádios` },
    { emoji: '✈️', title: 'Pela estrada', text: `${e.trips} viagens atrás do time` },
    { emoji: '📸', title: 'Guardado na memória', text: `${e.memories} Memórias de Arquibancada` },
  ];
  if (e.friends.length) out.push({ emoji: '🍻', title: 'Com a galera', text: e.friends.join(', ') });
  if (fam.length) out.push({ emoji: '👪', title: 'Família que acreditou', text: fam.join(', ') });
  if (partner) out.push({ emoji: '💞', title: 'Ao lado de', text: shortName(partner) });
  if (kids.length) out.push({ emoji: '👶', title: 'Próxima geração', text: kids.map((k) => shortName(k)).join(', ') });
  out.push({ emoji: '💰', title: 'Patrimônio da paixão', text: brl(e.worth) });
  if (ensureLenda(s).ancestors.length) out.push({ emoji: '🧬', title: 'Herdeiro de', text: ensureLenda(s).ancestors.map((a) => a.name).join(', ') });
  return out;
}

// ---------- Conclusão ----------
/** Chamado todo dia após as metas: quando 100% estão cumpridas, vira Lenda. */
export function checkLenda(s: GameState) {
  const l = ensureLenda(s);
  if (l.doneAt !== undefined) return;
  if (!lendaProgress(s).ready) return;
  l.doneAt = s.now;
  notify(s, 'Você virou uma Lenda do Torcedor! 🏆', 'Todas as metas cumpridas. Veja a cena final em Perfil › Lenda.', 'sucesso');
  recordMemory(s, { key: 'lenda:fim', category: 'conquista', title: 'Lenda do Torcedor', desc: 'Você cumpriu todas as metas e entrou para o Salão da Fama.', place: clubById(s.character.clubId).stadium, art: '🏆', hue: 45, details: [{ label: 'Torcedor', value: fullName(s) }] });
  saveToHall(s);
}

export function seeScene(s: GameState) {
  const l = ensureLenda(s);
  if (l.doneAt === undefined || l.sceneSeen) return { ok: false, msg: '' };
  l.sceneSeen = true;
  earn(s, 25000, 'outros', 'Prêmio: Lenda do Torcedor');
  addXp(s, 5000);
  return { ok: true, msg: `Salão da Fama! ${brl(25000)} e 5.000 XP. Troféu e camisa dourada na Estante. 🏆` };
}

export const hasGold = (s: GameState) => ensureLenda(s).doneAt !== undefined;

// ---------- Final eterna do Mundial ----------
export interface FinalBeat { id: string; emoji: string; title: string; text: string; options: { label: string; pts: number; line: string }[] }
export const FINAL_BEATS: FinalBeat[] = [
  { id: 'entrada', emoji: '🚶', title: 'A entrada', text: 'O estádio lotado, o túnel das arquibancadas e o coração na boca.', options: [
    { label: 'Entrar de mãos dadas com a família', pts: 3, line: 'Entraram juntos, de mãos dadas.' },
    { label: 'Entrar cantando com a galera', pts: 2, line: 'Entraram cantando, a galera na frente.' },
    { label: 'Entrar em silêncio, absorvendo tudo', pts: 1, line: 'Entraram em silêncio, olhos marejados.' }] },
  { id: 'hino', emoji: '🎶', title: 'O hino', text: 'A torcida começa a cantar. Dá para ouvir o seu nome no meio da multidão.', options: [
    { label: 'Cantar a plenos pulmões', pts: 3, line: 'Cantou o hino até falhar a voz.' },
    { label: 'Erguer a bandeira da família', pts: 2, line: 'Ergueu a bandeira da família no ar.' },
    { label: 'Abraçar quem está ao lado', pts: 2, line: 'Abraçou quem estava ao lado, sem dizer nada.' }] },
  { id: 'jogo', emoji: '⚽', title: 'A decisão', text: 'Prorrogação. Pênalti decisivo para o seu time.', options: [
    { label: 'Fechar os olhos e rezar', pts: 1, line: 'Fechou os olhos e rezou.' },
    { label: 'Gritar para empurrar o batedor', pts: 3, line: 'Gritou tanto que o estádio gritou junto.' },
    { label: 'Segurar a mão do pai (ou de quem estiver mais perto)', pts: 3, line: 'Segurou a mão de quem estava ao lado.' }] },
  { id: 'gol', emoji: '🥅', title: 'O gol', text: 'A bola balança a rede. O estádio inteiro vem abaixo.', options: [
    { label: 'Pular na arquibancada com todo mundo', pts: 3, line: 'Pulou até a arquibancada tremer.' },
    { label: 'Chorar abraçado com a família', pts: 3, line: 'Chorou abraçado com a família.' },
    { label: 'Filmar para a posteridade', pts: 1, line: 'Filmou, e depois nem lembrou de ter filmado.' }] },
  { id: 'taca', emoji: '🏆', title: 'A taça', text: 'A taça sobe no gramado. Os jogadores olham para a sua direção.', options: [
    { label: 'Ficar até o último torcedor sair', pts: 2, line: 'Ficou até o último torcedor sair.' },
    { label: 'Pintar o nome na faixa e pendurar', pts: 3, line: 'Pendurou uma faixa com o próprio nome na grade.' },
    { label: 'Ligar para quem não pôde vir', pts: 2, line: 'Ligou chorando para quem não pôde vir.' }] },
];

export function finalCandidates(s: GameState) {
  return s.people.filter((p) => isFamilyRole(p.role) || p.role === 'amigo' || p.id === s.relationship.partnerId).sort((a, b) => b.affinity - a.affinity).slice(0, 14);
}

export function finishFinal(s: GameState, companionIds: string[], picks: number[]): { ok: boolean; msg: string } {
  const l = ensureLenda(s);
  if (l.doneAt === undefined) return { ok: false, msg: 'Cumpra todas as metas primeiro.' };
  if (l.final) return { ok: false, msg: 'Você já viveu a final eterna.' };
  const comps = s.people.filter((p) => companionIds.includes(p.id));
  const beats: string[] = [];
  let pts = 0;
  FINAL_BEATS.forEach((b, i) => { const o = b.options[picks[i] ?? 0] ?? b.options[0]; pts += o.pts; beats.push(o.line); });
  const score = pts + Math.min(6, comps.length * 2);
  const rating = score >= 20 ? 'Lendária' : score >= 15 ? 'Inesquecível' : 'Emocionante';
  l.final = { at: s.now, companions: comps.map((p) => shortName(p)), score, rating, beats };
  for (const p of comps) p.affinity = Math.min(100, p.affinity + 8);
  s.needs.happiness = 100;
  recordMemory(s, { key: 'lenda:final', category: 'titulo', title: 'Final do Mundial na arquibancada', desc: `${clubById(s.character.clubId).name} campeão do mundo, com ${comps.map((p) => shortName(p)).join(', ') || 'o coração cheio'}. Final ${rating.toLowerCase()}.`, place: 'Final do Mundial', art: '🌍', hue: 45, details: [{ label: 'Companhia', value: comps.length ? comps.map((p) => shortName(p)).join(', ') : 'Sozinho' }, { label: 'Final', value: rating }] });
  saveToHall(s);
  return { ok: true, msg: `Campeão do mundo para sempre! Final ${rating.toLowerCase()}. 🌍🏆` };
}

// ---------- Hino ----------
export function lendaAnthem(s: GameState): string[] {
  const club = clubById(s.character.clubId);
  const first = s.character.firstName;
  const e = hallEntry(s);
  const city = cityById(s.character.homeCityId)?.name ?? 'minha terra';
  const friends = e.friends.slice(0, 2);
  const lines = [
    `Ô, ${first}, ${first}, o ${club.name} é o seu lugar!`,
    `Saiu de ${city} com a bandeira no peito, pra nunca mais parar.`,
    `${e.games} jogos na arquibancada, ${e.stadiums} estádios no mapa,`,
    `${e.trips} viagens na estrada, mas o coração sempre em casa.`,
  ];
  if (e.titles) lines.push(`${e.titles} taça${e.titles > 1 ? 's' : ''} no armário, e a próxima já vai chegar!`);
  if (friends.length) lines.push(`${friends.join(' e ')} cantam junto, a galera inteira vem!`);
  lines.push(`Vai, ${first}! Vai, ${club.name}! A lenda não vai parar!`);
  return lines;
}
export const singAnthem = (s: GameState) => {
  const l = ensureLenda(s);
  if (l.doneAt === undefined) return { ok: false, msg: 'O hino só nasce quando você vira lenda.' };
  l.anthem ??= s.now;
  recordMemory(s, { key: 'lenda:hino', category: 'clube', title: 'A torcida cantou seu nome', desc: lendaAnthem(s)[0], place: clubById(s.character.clubId).stadium, art: '🎶', hue: clubHue(s), details: [] });
  s.needs.happiness = Math.min(100, s.needs.happiness + 10);
  return { ok: true, msg: 'A torcida canta a música da sua história! 🎶' };
};
/** Verso do canto "Hino do clube" no estádio, com o nome do torcedor lenda. */
export function anthemVerse(s: GameState): string | null {
  const l = s.lenda;
  if (!l?.anthem) return null;
  return `🎶 “Ô, ${s.character.firstName}, ${s.character.firstName}…” — a torcida canta a música da sua história.`;
}

// ---------- Estátua ----------
export const STATUE_POSES = [
  { id: 'bandeira', label: 'Erguendo a bandeira', emoji: '🚩' },
  { id: 'braco', label: 'De braços abertos', emoji: '🙌' },
  { id: 'cachecol', label: 'Com o cachecol esticado', emoji: '🧣' },
  { id: 'bola', label: 'Com a bola debaixo do braço', emoji: '⚽' },
];
export function buildStatue(s: GameState, pose: string): { ok: boolean; msg: string } {
  const l = ensureLenda(s);
  if (l.doneAt === undefined) return { ok: false, msg: 'Só lendas ganham estátua.' };
  if (l.statue) { l.statue.pose = pose; return { ok: true, msg: 'Pose da estátua atualizada.' }; }
  const club = clubById(s.character.clubId);
  l.statue = { at: s.now, pose, plaque: `${fullName(s)} — torcedor do ${club.name}, ${hallEntry(s).games} jogos na arquibancada.` };
  recordMemory(s, { key: 'lenda:estatua', category: 'clube', title: 'Estátua no museu do clube', desc: l.statue.plaque, place: club.stadium, art: '🗿', hue: clubHue(s), details: [] });
  return { ok: true, msg: 'Estátua inaugurada no museu do clube! 🗿' };
}

// ---------- Modo Lenda: metas secretas ----------
export interface SecretGoal { id: string; emoji: string; name: string; desc: string; hint: string; target: number; money: number; xp: number; prog: (s: GameState) => number }
export const SECRET_GOALS: SecretGoal[] = [
  { id: 's-500', emoji: '🔥', name: 'Meio milhar de noites', desc: 'Assista a 500 jogos no estádio.', hint: 'Uma vida inteira na cadeira.', target: 500, money: 20000, xp: 3000, prog: (s) => s.fan.gamesAttended },
  { id: 's-50est', emoji: '🗺️', name: 'Cartógrafo da bola', desc: 'Conheça 50 estádios.', hint: 'O mapa nunca está cheio.', target: 50, money: 15000, xp: 2500, prog: (s) => s.fan.stadiums.length },
  { id: 's-titulos', emoji: '🏆', name: 'Estante de museu', desc: 'Veja o seu time ganhar 10 títulos na sua era.', hint: 'Taças nunca são demais.', target: 10, money: 25000, xp: 3500, prog: (s) => clubTitleCount(s) },
  { id: 's-viagens', emoji: '🌐', name: 'Torcedor sem fronteiras', desc: 'Faça 80 viagens.', hint: 'Passaporte cheio de carimbos.', target: 80, money: 15000, xp: 2500, prog: (s) => s.fan.trips },
  { id: 's-mem', emoji: '📚', name: 'Biblioteca de memórias', desc: 'Registre 100 Memórias de Arquibancada.', hint: 'Cada jogo vira história.', target: 100, money: 12000, xp: 2000, prog: (s) => ensureMemories(s).length },
  { id: 's-amigos', emoji: '🫂', name: 'Time do coração, galera do coração', desc: 'Tenha 20 amigos com afinidade 70+.', hint: 'A arquibancada é uma família.', target: 20, money: 12000, xp: 2000, prog: (s) => s.people.filter((p) => p.role === 'amigo' && p.affinity >= 70).length },
  { id: 's-milhao', emoji: '💎', name: 'Torcedor milionário', desc: 'Chegue a R$ 1.000.000 de patrimônio.', hint: 'Dinheiro também é torcida.', target: 1000000, money: 30000, xp: 3000, prog: (s) => Math.round(netWorth(s)) },
  { id: 's-geracao', emoji: '🧬', name: 'A paixão passa de pai pra filho', desc: 'Tenha um filho torcedor do seu time.', hint: 'A tradição continua.', target: 1, money: 10000, xp: 2000, prog: (s) => s.people.filter((p) => p.role === 'filho' && p.clubId === s.character.clubId).length },
];
export const secretValue = (s: GameState, d: SecretGoal) => Math.min(d.target, Math.max(0, Math.round(d.prog(s))));
export function enterLegendMode(s: GameState) {
  const l = ensureLenda(s);
  if (l.doneAt === undefined && !l.plus) return { ok: false, msg: 'Modo Lenda abre quando você completa todas as metas.' };
  l.legendMode = true;
  return { ok: true, msg: 'Modo Lenda ativado: metas secretas à vista. 🕶️' };
}
export function checkSecret(s: GameState) {
  const l = ensureLenda(s);
  if (!l.legendMode) return;
  for (const d of SECRET_GOALS) {
    if (l.secret[d.id] === undefined && d.prog(s) >= d.target) {
      l.secret[d.id] = s.now;
      notify(s, `Meta secreta revelada: ${d.name} ${d.emoji}`, `${d.desc} Resgate em Perfil › Lenda.`, 'sucesso');
    }
  }
}
export function claimSecret(s: GameState, id: string) {
  const d = SECRET_GOALS.find((x) => x.id === id);
  const l = ensureLenda(s);
  if (!d || l.secret[id] === undefined) return { ok: false, msg: 'Meta secreta ainda não cumprida.' };
  if (l.secretClaimed[id] !== undefined) return { ok: false, msg: 'Já resgatada.' };
  l.secretClaimed[id] = d.money;
  earn(s, d.money, 'outros', `Meta secreta: ${d.name}`);
  addXp(s, d.xp);
  return { ok: true, msg: `Meta secreta resgatada: ${brl(d.money)} e ${d.xp} XP. 🕶️` };
}

// ---------- Jogo Novo+ ----------
export interface PlusBonus { money: number; xp: number; passion: number; rep: number; label: string }
export function plusBonus(entry: HallEntry): PlusBonus {
  const money = Math.min(100000, 5000 + entry.titles * 2000 + entry.gen * 3000 + (entry.final ? 10000 : 0));
  return { money, xp: 500 + entry.titles * 100, passion: 10, rep: 10 + (entry.final ? 10 : 0), label: `${brl(money)} de herança, +${500 + entry.titles * 100} XP e torcida já te conhece` };
}
/** Aplica a herança de uma lenda do Salão da Fama em um jogo recém-criado. */
export function applyPlus(s: GameState, entry: HallEntry) {
  const l = ensureLenda(s);
  const b = plusBonus(entry);
  l.gen = entry.gen + 1;
  l.plus = true;
  l.ancestors = [{ name: entry.name, clubId: entry.clubId, titles: entry.titles, games: entry.games, trips: entry.trips }];
  s.fan.xp += b.xp;
  s.fan.passion = Math.min(100, s.fan.passion + b.passion);
  s.fan.reputation = Math.min(100, s.fan.reputation + b.rep);
  earn(s, b.money, 'outros', `Herança de ${entry.name}`);
  l.legendMode = true;
}
