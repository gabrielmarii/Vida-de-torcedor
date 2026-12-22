# Mais campeonatos: feminino, Sub-20, Argentina e Uruguai

Código: `src/engine/mais.ts` (motor), `src/data/mais.ts` (clubes e listas), tela `src/ui/screens/MaisComps.tsx`
(Meu time › Tabelas › 👩‍🦰 Feminino, Sub-20 e Américas) e testes em `src/engine/__tests__/mais.test.ts`.

Participantes, cidades e estádios são reais (os dos clubes menores, aproximados). Força, tabelas, datas e
resultados são SIMULADOS, no calendário aproximado de cada campeonato.

| Competição | `Fixture.comp` | Formato | Quando |
| --- | --- | --- | --- |
| Brasileirão Feminino | `fem-a1` | 16 clubes, turno único (15 rodadas), 8 primeiros em quartas/semi/final ida e volta. Sem rebaixamento. | março a agosto |
| Libertadores Feminina | `fem-lib` | 16 clubes (4 do Brasil = 4 primeiros do Fem. A1 do ano anterior), 4 grupos de 4, quartas/semi/final em jogo único numa sede só (rotativa: Assunção, Santiago, Montevidéu, Lima). | outubro |
| Brasileiro Sub-20 | `sub20` | 20 clubes da Série A, turno único (19 rodadas), 8 primeiros em quartas/semi/final ida e volta. | abril a outubro |
| Liga Argentina | `argentina` | 28 clubes, 2 zonas de 14 (clássicos na mesma zona), turno único; 8 de cada zona vão ao mata-mata em jogo único; semis e final em campo neutro (Madre de Ciudades). Dois torneios: Apertura e Clausura. | fev–mai e ago–nov |
| Campeonato Uruguaio | `uruguai` | 16 clubes, Apertura e Clausura (turno único cada); campeões dos dois turnos decidem no Centenário (se for o mesmo, já é o campeão). Peñarol x Nacional sempre no Centenário. | fev a dez |

## Como funciona

- Equipes femininas: id `<clube>-fem` (mesmo escudo e cidade; capacidade limitada a 20 mil; rivais espelhados). Sub-20: `<clube>-sub20` (já usado na Copinha).
  Elenco feminino gerado na hora (`femSquad`) e sub-20 por `youthSquad`: não vão para o save.
- Força das equipes `-fem` e `-sub20` fica em `L.strength` (`seedMaisStrength`), assim ingresso, TV e probabilidades funcionam sem tratamento especial.
- Clubes novos da Argentina e do Uruguai entram em `ALL_CLUBS` (elencos como os clubes só europeus: não vão no save, `ensureEuroClubs` refaz) e ganharam escudo real em `assets/logos/clubs`.
- Cidades argentinas novas (Rosário, Córdoba, Mendoza, Tucumán, Santa Fé, Santiago del Estero) têm aeroporto e voo com conexão em Buenos Aires (LATAM, GOL, Azul e Aerolíneas).
- Calendário nasce em `seasonFixtures` (via `maisFixtures`); mata-matas nascem em `progressMais` (chamado por `progressCompetitions`).
  Saves antigos ganham o calendário em `ensureMais` (resolve o que já passou sem notificar).
- `closeSeason` chama `closeMais`: registra campeões (`L.mais.history`) e define os 4 clubes brasileiros da próxima Libertadores Feminina.
- Jogos destas competições guardam só os gols (sem cartões) para não pesar no save; ingresso do feminino e do sub-20 é bem mais barato; público é menor.
- As copas continentais (`fitKickoff`) respeitam as 40h dos jogos de liga dos clubes argentinos e uruguaios.
- "Ir ao estádio": os jogos aparecem em Ingressos › Outros jogos (filtros *Feminino e Sub-20* e *Argentina e Uruguai*), na tela nova (próximos jogos do seu clube feminino/sub-20 e "Jogos para viajar": Bombonera, Monumental, Centenário, clássicos) com atalhos para ingresso e viagem.

## Peso (medido com `vitest`, igual em antes e depois no resto)

| | Antes | Depois |
| --- | --- | --- |
| Jogos no calendário | 5051 | 5989 (+938) |
| Save (JSON) | 2,35 MB | 2,55 MB (+8,5%) |
| Passo do relógio (plain / immer, 1 min) | ~0,6 / ~3 ms | ~0,6 a 0,8 / ~3 ms |
| Virada do dia (`progressCompetitions` plain) | ~5 a 8 ms | ~6 a 9 ms |

## Fora desta etapa

Divisões de acesso (Fem. A2, Sub-17), Copa Argentina e Copa do Uruguai, rebaixamento e promedios, Copa Libertadores Sub-20, Sul-Americana Feminina.
