import { expect, it } from 'vitest';
import { brlCompact } from '../util';
it('brlCompact', () => {
  expect(brlCompact(5575252.37)).toBe('R$ 5,58 mi');
  expect(brlCompact(250000)).toBe('R$ 250 mil');
  expect(brlCompact(12345)).toMatch(/12\.345/);
  expect(brlCompact(2.5e9)).toBe('R$ 2,5 bi');
});
