import { describe, expect, it } from 'vitest';
import { fmtCompact } from '../util';
describe('fmtCompact', () => {
  it('abrevia', () => {
    expect(fmtCompact(950)).toBe('950');
    expect(fmtCompact(1161849523)).toBe('1,2 bi');
    expect(fmtCompact(153415724)).toBe('153,4 mi');
    expect(fmtCompact(45300)).toBe('45,3 mil');
  });
});
