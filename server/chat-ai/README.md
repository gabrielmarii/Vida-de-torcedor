# Respostas por IA no chat (opcional)

O chat livre do Resenha funciona **100% offline**: o motor do jogo (`src/engine/conversa.ts`)
entende a mensagem, decide a reação da pessoa e aplica as consequências.

Se quiser falas mais naturais, dá para ligar uma IA que **só reescreve o texto**:

1. Publique `worker.ts` como Cloudflare Worker (ou adapte para qualquer servidor).
2. Guarde a chave como segredo do servidor: `wrangler secret put ANTHROPIC_API_KEY`.
   Nunca coloque a chave no app, no site ou no repositório.
3. Opcional: `ALLOWED_ORIGIN=https://gabrielmarii.github.io` para aceitar só o site.
4. No jogo: Telefone › Resenha › **Respostas** › cole a URL do Worker › Testar › Salvar.

Custos: cada resposta é uma chamada à API (cobrança por uso na conta da Anthropic).
Sem internet, com erro ou demora (> 9 s), o jogo usa a resposta offline.
