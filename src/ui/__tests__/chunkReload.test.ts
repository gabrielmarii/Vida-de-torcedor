import { describe, expect, it } from 'vitest';
import { isChunkError } from '../chunkReload';

describe('isChunkError', () => {
  it('reconhece falha de import dinâmico', () => {
    expect(isChunkError(new TypeError('Failed to fetch dynamically imported module: x/TravelScreen-D3YQo3Kw.js'))).toBe(true);
    expect(isChunkError(new Error('Importing a module script failed.'))).toBe(true);
  });
  it('ignora outros erros', () => {
    expect(isChunkError(new Error('undefined is not a function'))).toBe(false);
  });
});
