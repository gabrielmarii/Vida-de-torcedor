import { describe, expect, it } from 'vitest';
import { PTS, buildDuel, duelCheck, duelClubs, duelPoints, duelResult, duelView, optionScore, scoreOption, stepPoints, type DuelAnswers } from '../duel';

const make = (seed: number) => buildDuel({ seed, home: 'corinthians', away: 'palmeiras' });
const many = Array.from({ length: 300 }, (_, i) => make(i + 1));

describe('duelo ao vivo', () => {
  it('a mesma semente monta a mesma partida nos dois aparelhos; outra semente, outra partida', () => {
    expect(make(7)).toEqual(make(7));
    expect(duelCheck(make(7))).toBe(duelCheck(make(7)));
    expect(duelCheck(make(7))).not.toBe(duelCheck(make(8)));
  });

  it('a linha do tempo não tem buraco nem sobreposição e dura de 3 a 5 minutos', () => {
    for (const d of many) {
      const parts = [...d.steps.map((s) => [s.at, s.end]), ...d.runs.map((r) => [r.at, r.end])].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let t = 0;
      for (const [a, b] of parts) { expect(a).toBe(t); t = b; }
      expect(t).toBe(d.end);
      expect(d.end).toBeGreaterThan(180_000);
      expect(d.end).toBeLessThan(300_000);
      expect(d.steps.map((s) => s.kind).join()).toBe('placar,lance,lance,lance,quiz,quiz,quiz,quiz,quiz,lance,lance,lance');
    }
  });

  it('o placar mostrado termina igual ao final e só anda para a frente', () => {
    for (const d of many.slice(0, 60)) {
      let last = [0, 0];
      for (let t = 0; t <= d.end; t += 500) {
        const { score } = duelView(d, t);
        expect(score[0] >= last[0] && score[1] >= last[1]).toBe(true);
        last = score;
      }
      expect(last).toEqual(d.final);
    }
  });

  it('não entrega o resultado do lance antes de a resposta fechar', () => {
    for (const d of many.slice(0, 60)) for (const s of d.steps.filter((x) => x.kind === 'lance' && x.correct === 0)) {
      const before = duelView(d, s.close - 1);
      const after = duelView(d, s.close);
      expect(after.score[0] + after.score[1]).toBe(before.score[0] + before.score[1] + 1);
      expect(before.feed.some((f) => f.text === s.reveal && f.minute === s.minute)).toBe(false);
    }
  });

  it('os resultados são de futebol e nenhuma opção vence sempre', () => {
    const goals = many.map((d) => d.final[0] + d.final[1]);
    const avg = goals.reduce((a, b) => a + b, 0) / goals.length;
    expect(avg).toBeGreaterThan(1.8);
    expect(avg).toBeLessThan(3.6);
    const ends = many.flatMap((d) => d.steps.filter((s) => s.kind === 'lance').map((s) => s.correct));
    // o que cada opção rende em média: apostar sempre na mesma não pode ser muito melhor
    const worth = [0, 1, 2].map((o) => (ends.filter((c) => c === o).length / ends.length) * (o === 0 ? PTS.goal : PTS.lance));
    expect(Math.max(...worth) / Math.min(...worth)).toBeLessThan(2.6);
    for (const d of many) for (const s of d.steps) if (s.kind === 'quiz') { expect(new Set(s.options).size).toBe(4); expect(s.correct).toBeGreaterThanOrEqual(0); }
  });

  it('pontos: acerto, rapidez e placar exato; sem resposta vale zero', () => {
    const d = many.find((x) => x.final[0] === 2 && x.final[1] === 1)!;
    const placar = d.steps[0];
    expect(stepPoints(d, placar, { pick: scoreOption(2, 1), ms: 0 })).toBe(PTS.exact);
    expect(stepPoints(d, placar, { pick: scoreOption(3, 0), ms: 0 })).toBe(PTS.winner);
    expect(stepPoints(d, placar, { pick: scoreOption(1, 1), ms: 0 })).toBe(0);
    const q = d.steps.find((s) => s.kind === 'quiz')!;
    expect(stepPoints(d, q, { pick: q.correct, ms: 0 })).toBe(PTS.quiz + PTS.speed);
    expect(stepPoints(d, q, { pick: q.correct, ms: 99_999 })).toBe(PTS.quiz);
    expect(stepPoints(d, q, { pick: q.correct, ms: -5000 })).toBe(PTS.quiz + PTS.speed);
    expect(stepPoints(d, q, { pick: (q.correct + 1) % 4, ms: 0 })).toBe(0);
    expect(stepPoints(d, q, undefined)).toBe(0);
    const all: DuelAnswers = Object.fromEntries(d.steps.map((s) => [s.id, { pick: s.correct, ms: 0 }]));
    expect(duelPoints(d, all, placar.close)).toBe(0); // o palpite só fecha no fim
    expect(duelPoints(d, all)).toBeGreaterThan(duelPoints(d, all, d.end - 1));
    expect([duelResult(3, 1), duelResult(1, 3), duelResult(2, 2)]).toEqual(['V', 'D', 'E']);
    expect(optionScore(scoreOption(6, 2))).toEqual([4, 2]);
  });

  it('cada um com seu time; torcendo para o mesmo, entra um rival', () => {
    expect(duelClubs('corinthians', 'palmeiras', 1)).toEqual(['corinthians', 'palmeiras']);
    const [a, b] = duelClubs('corinthians', 'corinthians', 5);
    expect(a).toBe('corinthians');
    expect(['palmeiras', 'sao-paulo', 'santos']).toContain(b);
    expect(duelClubs('mirassol', 'mirassol', 5)[1]).not.toBe('mirassol'); // sem rival cadastrado
  });
});
