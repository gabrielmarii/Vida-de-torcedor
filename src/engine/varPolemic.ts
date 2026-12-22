// Lance polêmico do VAR: função pura (só semente), usada pela narração ao vivo (live.ts)
// e pelos Bastidores no apito final. Não muda o placar do jogo: só conta o que aconteceu.
// Tapetão e pressão ficam em engine/bastidores.ts.
import { createRng, hashSeed } from './rng';

export type PolemicKind = 'gol-anulado' | 'penalti-ignorado' | 'mao-na-area' | 'vermelho-perdoado' | 'gol-irregular';
/** Veredito do ex-árbitro no debate: o que realmente era. */
export type Verdict = 'erro-claro' | 'discutivel' | 'certo';

export interface PolemicPick {
  kind: PolemicKind;
  minute: number;
  /** lado prejudicado pela decisão */
  hurt: 'home' | 'away';
  verdict: Verdict;
  /** frase curta para o ao vivo */
  text: string;
}

export const POLEMIC_LABEL: Record<PolemicKind, { emoji: string; name: string }> = {
  'gol-anulado': { emoji: '🚩', name: 'Gol anulado no limite' },
  'penalti-ignorado': { emoji: '🦶', name: 'Pênalti não marcado' },
  'mao-na-area': { emoji: '✋', name: 'Mão na bola na área' },
  'vermelho-perdoado': { emoji: '🟥', name: 'Expulsão que não saiu' },
  'gol-irregular': { emoji: '🥊', name: 'Gol com falta no lance' },
};

const LINES: Record<PolemicKind, string[]> = {
  'gol-anulado': [
    '🚨 POLÊMICA! O VAR traça as linhas e anula o gol do {h} por centímetros. Ninguém entendeu nada!',
    '🚨 POLÊMICA! Gol do {h} cancelado depois de três minutos de espera. A linha parece torta!',
  ],
  'penalti-ignorado': [
    '🚨 POLÊMICA! Pisão na área contra o {h}, o VAR chama e o árbitro mantém o jogo. Reclamação geral!',
    '🚨 POLÊMICA! O {h} pede pênalti, o árbitro nem vai ao monitor. A arquibancada explode!',
  ],
  'mao-na-area': [
    '🚨 POLÊMICA! Bola na mão do zagueiro na área e o árbitro manda seguir. O {h} está revoltado!',
    '🚨 POLÊMICA! Mão clara na área contra o {h}. O VAR fica calado e a torcida enlouquece!',
  ],
  'vermelho-perdoado': [
    '🚨 POLÊMICA! Entrada dura em cima do jogador do {h} e só cartão amarelo. Era para expulsar!',
    '🚨 POLÊMICA! O VAR revisa a solada e mantém o amarelo. O banco do {h} quer a cabeça do árbitro!',
  ],
  'gol-irregular': [
    '🚨 POLÊMICA! O gol do {o} sai com empurrão no zagueiro do {h}, e o VAR valida. Que absurdo!',
    '🚨 POLÊMICA! Bola na rede para o {o} depois de falta clara. O VAR confirma e o {h} fica furioso!',
  ],
};

const KINDS: PolemicKind[] = ['gol-anulado', 'penalti-ignorado', 'mao-na-area', 'vermelho-perdoado', 'gol-irregular'];

/** Chance de um jogo ter lance polêmico. */
export const POLEMIC_CHANCE = 0.3;

/**
 * Sorteia (de forma determinística pelo id do jogo) se houve lance polêmico.
 * `goalMinutes` ajuda o 'gol irregular' a cair em cima de um gol que existiu.
 */
export function polemicOf(fixtureId: string, home: string, away: string, goals: { minute: number; side: 'home' | 'away' }[]): PolemicPick | null {
  const r = createRng(hashSeed('var-polemica', fixtureId));
  if (!r.chance(POLEMIC_CHANCE)) return null;
  let kind = r.pick(KINDS);
  if (kind === 'gol-irregular' && goals.length === 0) kind = 'penalti-ignorado';
  const hurtSide: 'home' | 'away' = r.chance(0.5) ? 'home' : 'away';
  let minute = r.int(8, 88);
  let hurt = hurtSide;
  if (kind === 'gol-irregular') {
    // o gol irregular prejudica quem sofreu
    const g = r.pick(goals);
    minute = Math.min(93, g.minute + 1);
    hurt = g.side === 'home' ? 'away' : 'home';
  }
  const v = r.next();
  const verdict: Verdict = v < 0.45 ? 'erro-claro' : v < 0.8 ? 'discutivel' : 'certo';
  const hurtName = hurt === 'home' ? home : away;
  const otherName = hurt === 'home' ? away : home;
  const text = r.pick(LINES[kind]).replaceAll('{h}', hurtName).replaceAll('{o}', otherName);
  return { kind, minute, hurt, verdict, text };
}
