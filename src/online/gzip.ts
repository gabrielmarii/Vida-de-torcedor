import LZ from 'lz-string';

/** Comprime o save para a nuvem (gzip, fora da tela principal). WebView antiga sem gzip usa lz-string, com o byte 0 na frente. */
export async function pack(text: string): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    const lz = LZ.compressToUint8Array(text);
    const out = new Uint8Array(lz.length + 1);
    out.set(lz, 1);
    return out;
  }
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Volta ao texto original; lança erro se os dados estiverem estragados. */
export async function unpack(data: Uint8Array): Promise<string> {
  if (data[0] === 0) {
    const t = LZ.decompressFromUint8Array(data.slice(1));
    if (!t) throw new Error('save estragado');
    return t;
  }
  if (typeof DecompressionStream === 'undefined') throw new Error('sem gzip');
  const s = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).text();
}
