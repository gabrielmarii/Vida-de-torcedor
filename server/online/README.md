# Modo online (só entre amigos)

Opcional: sem ele o jogo funciona inteiro no aparelho. Usa o Supabase (plano grátis):

- **Banco:** `supabase/migrations`. As tabelas ficam no esquema `jogo`, fora da API; o app só chama as funções, e cada uma confere quem pede.
- **Criar conta:** `supabase/functions/criar-conta`. Só abre conta para quem tem convite que vale, já confirmada (o plano grátis não manda e-mail para fora da equipe).
- **App:** `src/online/` (`config.ts` = endereço, `backend.ts` = servidor, `online.ts` = conta, nuvem e amigos, `duels.ts` = duelo ao vivo) e as telas `src/ui/screens/Online.tsx` e `src/ui/components/DuelHost.tsx`.

## Duelo ao vivo

A partida sai inteira de uma semente (`src/engine/duel.ts`), então os dois aparelhos veem o mesmo jogo. Pelo servidor passam só o convite, a hora do início e as respostas. O aparelho pergunta por novidades a cada 1,5 s durante o duelo e a cada 20 s no resto do tempo. `confere` barra partidas entre versões do jogo que montariam jogos diferentes.

## Criar o servidor

1. Projeto novo no Supabase, na região `sa-east-1`.
2. Aplicar as migrações e publicar a função `criar-conta` **sem** verificação de JWT (ela confere o convite).
3. Criar o convite do primeiro jogador (vale uma vez): `insert into jogo.convite_inicial select jogo.codigo_novo() returning codigo;`
4. Colocar o endereço e a chave **pública** (`sb_publishable_…`) em `REAL`, em `src/online/config.ts`.

A chave pública pode ficar no código. A chave secreta (`service_role`) nunca.

## Testar

Precisa do Docker. Nesta pasta:

```
npx supabase start -x realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,logflare,vector,supavisor
```

Na raiz do projeto, em outro terminal:

```
npx vitest run --config server/online/vitest.config.ts   # segurança e regras do servidor (apaga as contas locais)
VITE_ONLINE_LOCAL=<PUBLISHABLE_KEY> npm run dev           # jogo ligado ao servidor local
```

## Limites

- 10 jogos por pessoa na nuvem; um save de ~2,7 MB vai com ~300 KB. O banco grátis tem 500 MB.
- O Supabase grátis pausa o projeto depois de 7 dias quase sem uso; dá para religar no painel, sem perder nada.
- Não há "esqueci a senha" por e-mail.
- Os números do ranking e as respostas do duelo vêm do aparelho de cada um: quem quiser trapacear consegue. Entre amigos, tudo bem.
