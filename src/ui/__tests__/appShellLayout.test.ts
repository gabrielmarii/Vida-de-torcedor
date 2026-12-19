import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Regressão: a faixa do piloto automático (.auto-bar) é item em fluxo; dentro de .app (flex em linha)
// ela virava uma coluna ao lado do conteúdo e espremia a tela no celular. Deve ficar dentro de .main (coluna).
describe('layout do app', () => {
  it('AutoBar fica dentro de .main, não direto em .app', () => {
    const src = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
    const main = src.slice(src.indexOf('<div className="main">'), src.indexOf('</main>'));
    expect(main).toContain('<AutoBar />');
    expect(src.match(/<AutoBar \/>/g)).toHaveLength(1);
  });
});
