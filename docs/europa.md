# Europa (ligas, UEFA e supercopas)

Tudo da temporada 2026/27 é REAL (fonte: Transfermarkt, dez/2026): participantes, calendário, horários, resultados já
jogados, estádios, elencos e escudos. O que ainda não aconteceu é simulado; as temporadas seguintes repetem o calendário
real deslocado em semanas inteiras.

- `src/data/euro.ts` — definições (nomes, emojis, emissoras, vagas UEFA por liga, rebaixados) e sedes das finais de 2027
  (Champions: Metropolitano, 5/jun; Europa League: Waldstadion, 26/mai; Conference: Beşiktaş Park, 2/jun).
- `src/data/euroSeason.ts` (gerado) — índice de clubes, participantes por competição, jogos reais, datas do mata-mata, 2ª divisão (`EU_POOL`).
- `src/data/euroClubs.ts` (gerado) — `ClubDef` dos clubes novos (força pelo valor de elenco), cidades-sede e aeroportos.
- `src/data/rostersEuro.ts` (gerado) — elencos reais; escudos em `assets/logos/clubs`, logos das competições em `assets/logos/comp`.
- `src/engine/euro.ts` — montagem da temporada, mata-mata da UEFA, supercopas, virada de temporada (rebaixa/sobe pela 2ª
  divisão, vagas da UEFA por liga, trocas entre Champions/Europa/Conference).
- Os elencos de clubes só europeus não vão no save (`serializeGame`): `ensureEuroClubs` refaz ao carregar.
- Tela: Time › Tabelas › 🌍 Europa. Entram em "Outros jogos", Eurotrip, pacote de viagem e TV como os demais.
- Fora desta etapa: copas nacionais (FA Cup, Copa del Rey, Coppa Italia, DFB-Pokal, Coupe de France, Taça) e Supercopa da Espanha.
