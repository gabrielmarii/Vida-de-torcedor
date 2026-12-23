# ⚽ Minha Vida, Meu Futebol

Simulador de vida de um torcedor de futebol. Você trabalha, paga contas, cuida da saúde, faz amigos, namora, compra ingressos, viaja de avião, ônibus, carro ou caravana e acompanha seu time do coração por várias temporadas.

## Jogar no navegador

O jogo é publicado automaticamente no GitHub Pages a cada mudança na `main` (workflow `site.yml`):

**https://gabrielmarii.github.io/Vida-de-torcedor/**

O save fica no banco de dados de cada aparelho (IndexedDB); para levar o progresso de um aparelho para outro, use exportar/importar save em Perfil > Jogo.

## Como rodar

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # testes do motor de simulação
npm run build    # build de produção em dist/
```

O progresso é salvo automaticamente no aparelho (IndexedDB; veja `src/store/vault.ts`). Dá para exportar/importar o save na aba Perfil > Jogo.

## Stack e arquitetura

- React 19 + TypeScript + Vite, Zustand + Immer para estado, lucide-react para ícones.
- `src/engine/` — motor puro (sem React), testável:
  - `sim.ts`: relógio em passos de 15 min; interliga necessidades, trabalho, viagens, partidas, refeições e rotina diária.
  - `finance.ts`, `work.ts`, `league.ts`, `travel.ts`, `lodging.ts`, `social.ts`, `events.ts`, `calendar.ts`, `achievements.ts`, `actions.ts`.
  - RNG determinístico salvo no estado (`rng.ts`).
- `src/data/` — clubes, cidades/aeroportos/rodoviárias, empresas de transporte, profissões, cursos, loja, conquistas.
- `src/services/providers.ts` — interfaces para futuras APIs (futebol, transporte, hospedagem, mapas), hoje com implementações simuladas.
- `src/store/gameStore.ts` — estado global, ticks do relógio e salvamento automático.
- `src/ui/` — telas (mobile-first, menu inferior no celular e lateral no desktop) e componentes reutilizáveis.

## Dados reais x simulados

Reais: nomes de clubes (base Série A 2026), estádios, cidades, aeroportos, rodoviárias, companhias aéreas (LATAM, GOL, Azul) e empresas de ônibus (Viação Cometa, Viação 1001, Águia Branca, Gontijo, Catarinense).

Simulados: escudos (estilizados), elencos, treinadores, diretoria, resultados, preços, horários, rotas, assentos, incidentes, hotéis, vagas de emprego e eventos. Não há nenhuma integração com serviços externos.
