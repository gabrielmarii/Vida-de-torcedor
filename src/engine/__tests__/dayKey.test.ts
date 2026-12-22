import { expect, it } from 'vitest';
import { dayKey, mk } from '../time';

it('dayKey memoizado dá a mesma data e vira o dia à meia-noite UTC', () => {
  const t = mk(2027, 3, 9, 23, 59);
  expect(dayKey(t)).toBe('2027-03-09');
  expect(dayKey(t)).toBe('2027-03-09');
  expect(dayKey(t + 60_000)).toBe('2027-03-10');
  for (let i = 0; i < 5000; i++) expect(dayKey(mk(2030, 1, 1) + i * 86_400_000)).toBe(new Date(mk(2030, 1, 1) + i * 86_400_000).toISOString().slice(0, 10));
});
