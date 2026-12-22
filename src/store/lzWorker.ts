/// <reference lib="webworker" />
import LZ from 'lz-string';
// Comprime o backup fora da tela principal (levava ~1 s no PC e vários segundos no celular, travando o jogo).
self.onmessage = (e: MessageEvent<{ id: string; text: string }>) => {
  (self as unknown as Worker).postMessage({ id: e.data.id, packed: 'lz1:' + LZ.compressToUTF16(e.data.text) });
};
