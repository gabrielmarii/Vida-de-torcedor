# Campeonatos do Brasil (PR "Ampliar campeonatos do Brasil")

Participantes reais; tabelas, datas e resultados SIMULADOS. Dados de clubes menores (estádios e capacidades) são aproximados e podem ser revisados em `src/data/brasilClubs.ts`.

## O que existe
| Competição | Formato no jogo | Quando |
|---|---|---|
| 27 estaduais | fase única (até 8 rodadas) + mata-mata; 6 a 16 clubes por estado | jan a abr |
| Série C | 20 clubes, 19 rodadas; top 8 em quartas, semi e final (ida e volta); 4 semifinalistas sobem; 4 últimos caem | abr a out |
| Série D | 64 clubes, 8 grupos de 8 (turno único); 4 por grupo no mata-mata de 32; 4 semifinalistas sobem | abr a out |
| Copa do Nordeste | 16 clubes do NE (mais fortes), 2 grupos de 8 (cada um enfrenta os 8 do outro); quartas jogo único, semi e final ida e volta | jan a mai |
| Copa Verde | 16 clubes de N/CO/ES, mata-mata ida e volta | fev a jun |
| Copinha | 64 equipes sub-20 (id `<clube>-sub20`), 16 grupos de 4; mata-mata jogo único; semi/final no Pacaembu; final em 25/01 | jan |

Não incluído: Brasileiro Sub-20, Copa do Brasil com 92 clubes, estaduais de divisões inferiores.

## Arquivos
- `src/data/brasilClubs.ts`: cidades extras (só cadastro, com o aeroporto mais próximo) e ~186 clubes (`REGIONAL_CLUBS`).
- `src/data/competitions.ts`: `ESTADUAIS` (27 UFs).
- `src/engine/brasil.ts`: calendário, mata-mata genérico (`SPECS`), promoção/rebaixamento (usado em `closeSeason`), `ensureBrasil` (saves antigos), `divisionInfo`.
- `src/ui/screens/BrasilComps.tsx`: Meu time > Tabelas > Séries C/D e copas.
- `LeagueState.divisions` ganhou `c` e `d`. Copinha usa `clubById('<id>-sub20')` (não entra em `ALL_CLUBS`, elenco gerado na hora por `youthSquad`).
- Escudos reais: 34 clubes regionais (repositório público de logos); os demais usam o escudo estilizado. Logos de competição novas ainda não existem (cai no estilizado).
