import { isDraft, original } from 'immer';

/**
 * Varre uma lista grande (ex.: calendário com milhares de jogos) sem criar um proxy do immer por item.
 * O filtro `pre` roda na lista ORIGINAL (barato) e só pode usar campos que não mudam durante o avanço
 * do relógio; os itens que passam chegam a `fn` já como rascunho (podem ser alterados).
 * Se o tamanho da lista mudou dentro do mesmo rascunho, volta ao caminho completo e seguro.
 */
export function scanList<T extends object>(list: T[], pre: (x: T) => boolean, fn: (x: T, i: number) => void): void {
  const raw = isDraft(list) ? original(list) : list;
  if (!raw || raw.length !== list.length) {
    for (let i = 0; i < list.length; i++) fn(list[i], i);
    return;
  }
  for (let i = 0; i < raw.length; i++) if (pre(raw[i])) fn(list[i], i);
}

/** Primeiro item que passa em `pre` (lista original) e em `test` (rascunho). */
export function scanFind<T extends object>(list: T[], pre: (x: T) => boolean, test: (x: T) => boolean): T | undefined {
  const raw = isDraft(list) ? original(list) : list;
  if (!raw || raw.length !== list.length) return list.find(test);
  for (let i = 0; i < raw.length; i++) if (pre(raw[i])) { const x = list[i]; if (test(x)) return x; }
  return undefined;
}

/** Itens que passam em `pre` (lista original) e em `test` (rascunho), na ordem original. */
export function scanFilter<T extends object>(list: T[], pre: (x: T) => boolean, test: (x: T) => boolean): T[] {
  const raw = isDraft(list) ? original(list) : list;
  if (!raw || raw.length !== list.length) return list.filter(test);
  const out: T[] = [];
  for (let i = 0; i < raw.length; i++) if (pre(raw[i])) { const x = list[i]; if (test(x)) out.push(x); }
  return out;
}

// ---------- Janela de horário (índice por dia) ----------

const DAY_MS = 86_400_000;
const dayIndexCache = new WeakMap<object, Map<number, number[]>>();

function dayIndex(raw: { kickoff: number }[]): Map<number, number[]> {
  let ix = dayIndexCache.get(raw);
  if (!ix) {
    ix = new Map();
    for (let i = 0; i < raw.length; i++) {
      const d = Math.floor(raw[i].kickoff / DAY_MS);
      const a = ix.get(d);
      if (a) a.push(i); else ix.set(d, [i]);
    }
    dayIndexCache.set(raw, ix);
  }
  return ix;
}

/**
 * Jogos com apito entre lo e hi (inclusive), na ordem do calendário. Dentro de um rascunho do immer usa um
 * índice por dia da lista ORIGINAL (imutável), então não varre milhares de jogos a cada passo do relógio.
 * Fora de rascunho (cópia mutável do pulo de tempo) ou se a lista mudou de tamanho, varre tudo.
 */
export function scanWindow<T extends { kickoff: number }>(list: T[], lo: number, hi: number, fn: (x: T, i: number) => void): void {
  const raw = isDraft(list) ? original(list) : null;
  if (!raw || raw.length !== list.length) {
    for (let i = 0; i < list.length; i++) { const k = list[i].kickoff; if (k >= lo && k <= hi) fn(list[i], i); }
    return;
  }
  const ix = dayIndex(raw);
  const hits: number[] = [];
  for (let d = Math.floor(lo / DAY_MS); d <= Math.floor(hi / DAY_MS); d++) {
    const a = ix.get(d);
    if (a) for (const i of a) { const k = raw[i].kickoff; if (k >= lo && k <= hi) hits.push(i); }
  }
  hits.sort((a, b) => a - b);
  for (const i of hits) fn(list[i], i);
}
