# Save de um campeonato só

Ao criar o jogo, a etapa **Modo de jogo** oferece "Vida completa" (o jogo de sempre) ou **"Só um campeonato"**: a pessoa escolhe qualquer campeonato, a edição e o time (inclusive estrangeiro, feminino, de base ou seleção) e vive como torcedor da estreia ao título. São 99 campeonatos em 7 categorias.

## Regras
- O calendário tem só os jogos daquele campeonato. Nada já vem jogado: na Europa vale a tabela real de 2026/27, com resultados simulados desde a primeira rodada.
- O relógio começa uma semana antes do primeiro jogo da edição.
- Quando sai o campeão: histórico, título na Estante, festa (se for o seu time) e aviso. A edição seguinte sai no botão "Montar a próxima edição" ou sozinha 10 dias depois.
- Acesso e rebaixamento mudam o campeonato do save nas Séries A a D e no Feminino A1/A2. Nas ligas europeias, o rebaixado passa um ano fora (simulado) e volta.
- Copas e torneios com vaga por classificação: o seu time tem vaga garantida; os outros se classificam pela força.
- Fora do modo: amistosos e torneios de verão. O modo online não foi tocado.

## Arquivos
- `engine/focusCatalog.ts`: lista de campeonatos (chave, regras, edições, participantes).
- `engine/focus.ts`: monta a edição, acha o campeão, fecha e cria a próxima (`GameState.focus`).
- `ui/components/ChampPicker.tsx` (criação) e `ui/screens/FocusHub.tsx` (Meu Time › Meu campeonato).
- Saves antigos não têm `focus` e seguem pelo caminho de sempre (`migrateGame`). `SAVE_VERSION` não mudou.

## Campeonato novo
Entrou em `CUPS`, `MAIS_DEFS`, `REG_DEFS` ou `EURO_DEFS`: o catálogo pega sozinho. Conferir `build`, `focusTables` e `focusChampion`; `focus.test.ts` joga duas edições de cada campeonato.
