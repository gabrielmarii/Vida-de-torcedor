// Nostalgia: relembrar as finais que o seu time ganhou, com narração lance a lance,
// as fotos do dia (Álbum do estádio) e as memórias ligadas ao jogo. Somente lê o que o
// jogo já gravou (f.events); relembrar só mexe no humor e pode virar um post "#tbt".
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { goalContext, goalText, toneOf, AMARELO, VERMELHO, pick } from './narrator';
import { hashSeed } from './rng';
import { compName } from './league';
import { venueOf } from './world';
import { fmtDate, HOUR } from './time';
import { clamp, notify } from './util';
import { ensureAlbum, postPhoto, type AlbumPhoto } from './album';
import type { Fixture, GameState } from './types';

export interface Beat { minute: number; text: string; side?: 'home' | 'away'; kind: 'inicio' | 'gol' | 'cartao' | 'fim'; hg: number; ag: number }
export interface Nostalgia {
  fixtureId: string;
  title: string;
  date: string;
  stadium: string;
  beats: Beat[];
  photos: AlbumPhoto[];
  times: number;
}

const DAY = 24 * HOUR;

export function nostalgiaOf(s: GameState, f: Fixture): Nostalgia {
  const my = s.character.clubId;
  const tone = toneOf(f.comp, f.stage);
  const v = venueOf(f);
  const stadium = `${v.stadium}, ${cityById(v.cityId).name}`;
  const evs = (f.events ?? []).slice().sort((a, b) => a.minute - b.minute);
  let hg = 0, ag = 0;
  const trailed = { home: false, away: false };
  const beats: Beat[] = [{
    minute: 0, kind: 'inicio', hg: 0, ag: 0,
    text: `Bola rolando no ${v.stadium}! ${clubById(f.home).name} x ${clubById(f.away).name}, ${compName(f)}${f.stage ? ` (${f.stage})` : ''}. ${f.attendance ? `${f.attendance.toLocaleString('pt-BR')} pessoas na arquibancada.` : ''}`.trim(),
  }];
  evs.forEach((e, i) => {
    const seed = hashSeed(f.id, i);
    if (e.type === 'gol' || e.type === 'penalti') {
      const mine = e.side === 'home' ? hg : ag;
      const theirs = e.side === 'home' ? ag : hg;
      if (mine < theirs) trailed[e.side] = true;
      const ctx = goalContext(e.minute, mine, theirs, trailed[e.side]);
      if (e.side === 'home') hg++; else ag++;
      beats.push({ minute: e.minute, kind: 'gol', side: e.side, hg, ag, text: goalText(clubById(e.side === 'home' ? f.home : f.away).name, e.player, tone, ctx, seed, e.type === 'penalti') });
    } else {
      const tpl = pick(e.type === 'vermelho' ? VERMELHO : AMARELO, seed);
      beats.push({ minute: e.minute, kind: 'cartao', side: e.side, hg, ag, text: tpl.replaceAll('{p}', e.player).replaceAll('{c}', clubById(e.side === 'home' ? f.home : f.away).name).replaceAll('{o}', 'o adversário') });
    }
  });
  const pens = f.pens ? ` Nos pênaltis, ${f.pens[0]} x ${f.pens[1]}.` : '';
  beats.push({ minute: 90, kind: 'fim', hg: f.hg, ag: f.ag, text: `Fim de jogo! ${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}.${pens} É CAMPEÃO! ${clubById(my).name} levanta a taça!` });
  const photos = ensureAlbum(s).filter((p) => p.fixtureId === f.id || (p.t >= f.kickoff - DAY && p.t <= f.kickoff + 2 * DAY && p.kind !== 'social' && p.place === v.stadium));
  return { fixtureId: f.id, title: `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`, date: fmtDate(f.kickoff), stadium, beats, photos, times: s.nostalgia?.[f.id]?.n ?? 0 };
}

/** Relembrar de verdade: o coração aquece (uma vez por semana por jogo). */
export function relive(s: GameState, fixtureId: string): { ok: boolean; msg: string } {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f) return { ok: false, msg: 'Jogo não encontrado.' };
  s.nostalgia ??= {};
  const st = s.nostalgia[fixtureId] ?? { n: 0, last: 0 };
  const fresh = s.now - st.last >= 7 * DAY;
  s.nostalgia[fixtureId] = { n: st.n + 1, last: fresh ? s.now : st.last };
  if (!fresh) return { ok: true, msg: 'Você já relembrou essa semana. Ainda arrepia!' };
  s.needs.happiness = clamp(s.needs.happiness + 4);
  s.needs.stress = clamp(s.needs.stress - 3);
  notify(s, 'Nostalgia 💛', `Relembrar ${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short} aqueceu o coração. +humor`, 'sucesso');
  return { ok: true, msg: 'Que saudade! +humor, -estresse.' };
}

/** Posta a primeira foto do dia da final (se houver) como #tbt. */
export function postTbt(s: GameState, fixtureId: string): { ok: boolean; msg: string } {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f) return { ok: false, msg: 'Jogo não encontrado.' };
  const p = nostalgiaOf(s, f).photos.find((x) => !x.posted);
  if (!p) return { ok: false, msg: 'Sem foto desse dia para postar.' };
  if (!p.caption) p.caption = `${p.title} #tbt ${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`;
  return postPhoto(s, p.id);
}
