// Estatísticas Gerais: agrega tudo que o jogo já guarda numa só visão (somente leitura, sem estado novo).
import { museumSeenCount } from './museum';
import type { Fixture, GameState, TxCategory } from './types';
import { clubTitles, totalTitles } from './titles';
import { ACHIEVEMENTS } from '../data/progression';
import { DAY } from './time';

export interface StatsRow { label: string; value: string | number; sub?: string }
export interface StatsSection { id: string; title: string; emoji: string; rows: StatsRow[] }
export interface StatsRecord { label: string; value: string; emoji: string }
export interface Streak { cur: number; best: number }
export interface StatsReport {
  sections: StatsSection[];
  records: StatsRecord[];
  form: ('V' | 'E' | 'D')[];
  spendByCat: { cat: string; label: string; total: number }[];
  spendTotal: number;
  incomeTotal: number;
}

const brl = (n: number) => 'R$ ' + Math.round(n).toLocaleString('pt-BR');
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) + '%' : '—');

const CAT_LABEL: Partial<Record<TxCategory, string>> = {
  futebol: 'Futebol (ingressos, camisas)', viagens: 'Viagens', hospedagem: 'Hospedagem', alimentacao: 'Alimentação',
  transporte: 'Transporte', lazer: 'Lazer', compras: 'Compras', moradia: 'Moradia', contas: 'Contas', saude: 'Saúde',
  educacao: 'Educação', presentes: 'Presentes', familia: 'Família', cartao: 'Cartão', emprestimo: 'Empréstimos',
  impostos: 'Impostos', investimento: 'Investimentos', outros: 'Outros',
};

/** Resultado do SEU time numa partida (do ponto de vista do clube do jogador). */
export function myResult(s: GameState, f: Fixture): 'V' | 'E' | 'D' | undefined {
  const me = s.character.clubId;
  if (!f.played || (f.home !== me && f.away !== me)) return undefined;
  const mine = f.home === me ? f.hg : f.ag;
  const their = f.home === me ? f.ag : f.hg;
  if (mine > their) return 'V';
  if (mine < their) return 'D';
  if (f.pens) {
    const [h, a] = f.pens;
    const mp = f.home === me ? h : a;
    const tp = f.home === me ? a : h;
    return mp > tp ? 'V' : 'D';
  }
  return 'E';
}

export function buildStats(s: GameState): StatsReport {
  const me = s.character.clubId;
  const fx = new Map<string, Fixture>();
  for (const f of s.league?.fixtures ?? []) fx.set(f.id, f);
  const log = s.matchLog ?? [];
  const watched = log.filter((m) => m.how !== 'perdeu');

  // ---- jogos vistos ----
  const resOf = (arr: typeof log) => arr.map((m) => m.result ?? (fx.get(m.fixtureId) ? myResult(s, fx.get(m.fixtureId)!) : undefined)).filter(Boolean) as ('V' | 'E' | 'D')[];
  const seen = resOf(watched);
  const v = seen.filter((r) => r === 'V').length;
  const e = seen.filter((r) => r === 'E').length;
  const d = seen.filter((r) => r === 'D').length;
  const byHow = (h: string) => log.filter((m) => m.how === h).length;
  const missed = byHow('perdeu');

  // sequências (jogos vistos em ordem de data)
  const ordered = [...watched].sort((a, b) => a.t - b.t);
  let curNo = 0, bestNo = 0, curWin = 0, bestWin = 0;
  for (const m of ordered) {
    const r = m.result ?? (fx.get(m.fixtureId) ? myResult(s, fx.get(m.fixtureId)!) : undefined);
    if (r === 'D') curNo = 0; else if (r) curNo++;
    bestNo = Math.max(bestNo, curNo);
    curWin = r === 'V' ? curWin + 1 : r ? 0 : curWin;
    bestWin = Math.max(bestWin, curWin);
  }
  const form = resOf([...watched].sort((a, b) => b.t - a.t).slice(0, 10)).reverse();

  // gols, clássicos, finais nos jogos vistos
  let goalsFor = 0, goalsAg = 0, bestWinMargin = 0, bestWinTxt = '', thrill = 0, thrillTxt = '';
  const scorers: Record<string, number> = {};
  const byComp: Record<string, { j: number; v: number }> = {};
  const rivals: Record<string, number> = {};
  let bigCrowd = 0, bigCrowdTxt = '';
  for (const m of watched) {
    const f = fx.get(m.fixtureId);
    if (!f || !f.played) continue;
    const meHome = f.home === me;
    const gf = meHome ? f.hg : f.ag;
    const ga = meHome ? f.ag : f.hg;
    goalsFor += gf; goalsAg += ga;
    const c = (byComp[f.comp] ??= { j: 0, v: 0 });
    c.j++; if (myResult(s, f) === 'V') c.v++;
    const opp = meHome ? f.away : f.home;
    rivals[opp] = (rivals[opp] ?? 0) + 1;
    if (gf - ga > bestWinMargin) { bestWinMargin = gf - ga; bestWinTxt = `${f.home} ${f.hg} x ${f.ag} ${f.away}`; }
    if (gf + ga > thrill) { thrill = gf + ga; thrillTxt = `${f.home} ${f.hg} x ${f.ag} ${f.away}`; }
    if ((f.attendance ?? 0) > bigCrowd && m.how === 'estadio') { bigCrowd = f.attendance ?? 0; bigCrowdTxt = `${f.home} x ${f.away}`; }
    for (const ev of f.events ?? []) {
      if (ev.type !== 'gol' && ev.type !== 'penalti') continue;
      if ((ev.side === 'home') === meHome) scorers[ev.player] = (scorers[ev.player] ?? 0) + 1;
    }
  }
  const topScorer = Object.entries(scorers).sort((a, b) => b[1] - a[1])[0];
  const topComp = Object.entries(byComp).sort((a, b) => b[1].j - a[1].j)[0];
  const topOpp = Object.entries(rivals).sort((a, b) => b[1] - a[1])[0];
  const late = log.filter((m) => m.late).length;

  // ---- ingressos ----
  const tix = s.tickets ?? [];
  const tixPaid = tix.filter((t) => !t.gift);
  const tixTotal = sum(tixPaid.map((t) => t.price));
  const priciest = [...tixPaid].sort((a, b) => b.price / Math.max(1, b.qty) - a.price / Math.max(1, a.qty))[0];
  const sectors: Record<string, number> = {};
  for (const t of tix) sectors[t.sector] = (sectors[t.sector] ?? 0) + 1;
  const favSector = Object.entries(sectors).sort((a, b) => b[1] - a[1])[0];

  // ---- viagens ----
  const bk = (s.bookings ?? []).filter((b) => b.status === 'concluida');
    const kmTotal = sum(bk.map((b) => b.option.distanceKm));
  const flights = bk.filter((b) => b.option.mode === 'aviao').length;
  const buses = bk.filter((b) => b.option.mode === 'onibus' || b.option.mode === 'caravana').length;
  const cars = bk.filter((b) => b.option.mode === 'carro').length;
  const travelSpent = sum(bk.map((b) => b.price));
  const delays = sum(bk.map((b) => b.delayMin > 0 ? 1 : 0));
  const stays = (s.stays ?? []).filter((x) => x.status === 'concluida' || x.status === 'ativa');
  const nights = sum(stays.map((x) => Math.max(1, Math.round((x.checkOut - x.checkIn) / DAY))));
  const staySpent = sum(stays.map((x) => x.total));
  const cities = Object.keys(s.voyage?.cities ?? {});
  const stadiums = Object.values(s.voyage?.stadiums ?? {});
  const stadiumNames = new Set([...(s.fan.stadiums ?? []), ...stadiums.map((x) => x.stadium)]);
  const favStadium = [...stadiums].sort((a, b) => b.visits - a.visits)[0];
  const miles = sum((s.voyage?.accounts ?? []).map((a) => a.totalEarned));
  const longest = [...bk].sort((a, b) => b.option.distanceKm - a.option.distanceKm)[0];
  const around = kmTotal / 40075;

  // ---- passeios ----
  const tour = s.tourism?.visits ?? [];
  const tourSpots = new Set(tour.map((t) => t.spotId));

  // ---- dinheiro ----
  const tx = s.finance?.transactions ?? [];
  const spendMap: Record<string, number> = {};
  let income = 0;
  for (const t of tx) {
    if (t.amount < 0) spendMap[t.category] = (spendMap[t.category] ?? 0) - t.amount;
    else income += t.amount;
  }
  const spendByCat = Object.entries(spendMap)
    .filter(([c]) => c !== 'cartao' && c !== 'investimento')
    .map(([cat, total]) => ({ cat, label: CAT_LABEL[cat as TxCategory] ?? cat, total }))
    .sort((a, b) => b.total - a.total);
  const spendTotal = sum(spendByCat.map((x) => x.total));
  const fut = spendMap['futebol'] ?? 0;
  const net = s.finance.balance + s.finance.savings + sum(Object.values(s.finance.investments ?? {}));
  const lot = s.lottery;

  // ---- títulos / temporadas ----
  const titles = clubTitles(s, me);
  const nTitles = totalTitles(titles);
  const seasons = s.league?.history ?? [];
  const champs = seasons.filter((x) => x.champion === me).length;

  // ---- social ----
  const people = s.people ?? [];
  const friends = people.filter((p) => p.role === 'amigo');
  const rivalsP = people.filter((p) => p.role === 'rival');
  const bonds = Object.values(s.friends?.bonds ?? {});
  const hangouts = sum(bonds.map((b) => b.hangouts));
  const gamesWithFriends = sum(bonds.map((b) => b.games));
  const phone = s.phone;
  const kids = Object.keys(s.life?.kids ?? {}).length;
  const ach = Object.keys(s.achievements ?? {}).length;
  const mem = (s.memories ?? []).length;

  const days = Math.max(1, Math.floor((s.now - s.createdAt) / DAY));

  const sections: StatsSection[] = [
    { id: 'jogos', title: 'Jogos do meu time', emoji: '🏟️', rows: [
      { label: 'Jogos no estádio', value: s.fan.gamesAttended, sub: `${s.fan.awayGames} fora de casa` },
      { label: 'Jogos na TV/bar/rádio', value: s.fan.gamesTV, sub: `${byHow('tv')} TV · ${byHow('bar')} bar · ${byHow('radio')} rádio` },
      { label: 'Jogos que perdi', value: missed, sub: late ? `${late} cheguei atrasado` : undefined },
      { label: 'Clássicos no estádio', value: s.fan.classicsAttended },
      { label: 'Finais no estádio', value: s.fan.finalsAttended },
      { label: 'Aproveitamento (jogos que vi)', value: pct(v * 3 + e, seen.length * 3), sub: `${v}V ${e}E ${d}D` },
      { label: 'Gols do meu time que vi', value: goalsFor, sub: `${goalsAg} sofridos` },
      { label: 'Sequência sem ver derrota', value: curNo, sub: `recorde ${bestNo}` },
      { label: 'Sequência de vitórias vistas', value: curWin, sub: `recorde ${bestWin}` },
      ...(topScorer ? [{ label: 'Artilheiro que vi', value: topScorer[0], sub: `${topScorer[1]} gols` }] : []),
      ...(topComp ? [{ label: 'Competição que mais vi', value: topComp[0], sub: `${topComp[1].j} jogos · ${topComp[1].v} vitórias` }] : []),
      ...(topOpp ? [{ label: 'Adversário que mais vi', value: topOpp[0], sub: `${topOpp[1]} jogos` }] : []),
      { label: 'Temporadas acompanhadas', value: s.fan.seasonsFollowed },
    ] },
    { id: 'titulos', title: 'Títulos e temporadas', emoji: '🏆', rows: [
      { label: 'Títulos do meu time (Estante)', value: nTitles },
      { label: 'Títulos de Brasileirão', value: champs },
      { label: 'Temporadas encerradas', value: seasons.length },
      { label: 'Melhor posição final', value: seasons.length ? Math.min(...seasons.map((x) => x.myClubPos)) + 'º' : '—' },
      ...titles.slice(0, 6).map((t) => ({ label: t.label ?? String(t.key), value: t.total })),
    ] },
    { id: 'viagens', title: 'Viagens', emoji: '✈️', rows: [
      { label: 'Viagens concluídas', value: bk.length, sub: `${flights} avião · ${buses} ônibus · ${cars} carro` },
      { label: 'Quilômetros rodados', value: Math.round(kmTotal).toLocaleString('pt-BR') + ' km', sub: kmTotal ? `${around.toFixed(2)}x a volta ao mundo` : undefined },
      { label: 'Gasto em passagens', value: brl(travelSpent) },
      { label: 'Noites hospedado', value: nights, sub: brl(staySpent) },
      { label: 'Cidades visitadas', value: cities.length },
      { label: 'Países visitados', value: (s.fan.countries ?? []).length },
      { label: 'Estádios visitados', value: stadiumNames.size },
      ...(favStadium ? [{ label: 'Estádio que mais visitei', value: favStadium.stadium, sub: `${favStadium.visits} visitas` }] : []),
      { label: 'Atrasos que peguei', value: delays },
      { label: 'Milhas ganhas', value: miles.toLocaleString('pt-BR') },
      ...(longest ? [{ label: 'Maior viagem', value: `${longest.option.fromCity} → ${longest.option.toCity}`, sub: `${Math.round(longest.option.distanceKm)} km` }] : []),
      { label: 'Caravanas', value: s.fan.caravans },
      { label: 'Passeios feitos', value: tour.length, sub: `${tourSpots.size} lugares diferentes` },
    ] },
    { id: 'dinheiro', title: 'Dinheiro', emoji: '💰', rows: [
      { label: 'Patrimônio (conta + poupança + invest.)', value: brl(net) },
      { label: 'Total gasto', value: brl(spendTotal) },
      { label: 'Total recebido', value: brl(income) },
      { label: 'Gasto com futebol', value: brl(fut), sub: spendTotal ? pct(fut, spendTotal) + ' de tudo' : undefined },
      { label: 'Ingressos comprados', value: tix.length, sub: brl(tixTotal) },
      ...(priciest ? [{ label: 'Ingresso mais caro', value: brl(priciest.price / Math.max(1, priciest.qty)), sub: priciest.sector }] : []),
      ...(favSector ? [{ label: 'Setor favorito', value: favSector[0], sub: `${favSector[1]} ingressos` }] : []),
      { label: 'Loteria: gasto / prêmios', value: lot ? `${brl(lot.spent)} / ${brl(lot.won)}` : '—' },
      { label: 'Presentes dados', value: s.gifts?.log?.length ?? 0, sub: s.gifts ? brl(s.gifts.total) : undefined },
      { label: 'Score de crédito', value: s.finance.creditScore },
    ] },
    { id: 'social', title: 'Vida social', emoji: '🫂', rows: [
      { label: 'Pessoas na minha vida', value: people.length, sub: `${friends.length} amigos · ${rivalsP.length} rivais` },
      { label: 'Rolês com amigos', value: hangouts },
      { label: 'Jogos com amigos', value: gamesWithFriends },
      { label: 'Seguidores na Fotorcida', value: (phone?.followers ?? 0).toLocaleString('pt-BR') },
      { label: 'Posts publicados', value: phone?.posts?.filter((p) => (p as { mine?: boolean }).mine !== false).length ?? 0 },
      { label: 'Fotos na galeria', value: phone?.gallery?.length ?? 0 },
      { label: 'Filhos', value: kids },
      { label: 'Torcida organizada', value: s.torcida ? 'Sim' : 'Não' },
      { label: 'Sócio-torcedor', value: s.socio ? 'Sim' : 'Não' },
    ] },
    { id: 'vida', title: 'Minha jornada', emoji: '⭐', rows: [
      { label: 'Dias de jogo', value: days },
      { label: 'Conquistas', value: `${ach}/${ACHIEVEMENTS.length}` },
      { label: 'Memórias de arquibancada', value: mem },
      { label: 'Partidas revistas no Museu', value: museumSeenCount(s) },
      { label: 'Nível de torcedor (XP)', value: s.fan.xp },
      { label: 'Paixão', value: s.fan.passion + '%' },
      { label: 'Reputação', value: s.fan.reputation + '%' },
      { label: 'Empregos que tive', value: (s.jobHistory?.length ?? 0) + (s.job ? 1 : 0) },
    ] },
  ];

  const records: StatsRecord[] = [];
  if (bestWinMargin > 0) records.push({ emoji: '💥', label: 'Maior vitória que vi', value: `${bestWinTxt} (+${bestWinMargin})` });
  if (thrill > 0) records.push({ emoji: '🎢', label: 'Jogo com mais gols', value: `${thrillTxt} (${thrill} gols)` });
  if (bigCrowd > 0) records.push({ emoji: '📣', label: 'Maior público em que estive', value: `${bigCrowd.toLocaleString('pt-BR')} em ${bigCrowdTxt}` });
  if (longest) records.push({ emoji: '🧭', label: 'Maior viagem', value: `${longest.option.fromCity} → ${longest.option.toCity} (${Math.round(longest.option.distanceKm)} km)` });
  if (priciest) records.push({ emoji: '🎫', label: 'Ingresso mais caro', value: brl(priciest.price / Math.max(1, priciest.qty)) });
  if (bestWin > 1) records.push({ emoji: '🔥', label: 'Maior sequência de vitórias vistas', value: String(bestWin) });
  if (topScorer) records.push({ emoji: '⚽', label: 'Artilheiro que vi', value: `${topScorer[0]} (${topScorer[1]})` });

  return { sections, records, form, spendByCat, spendTotal, incomeTotal: income };
}
