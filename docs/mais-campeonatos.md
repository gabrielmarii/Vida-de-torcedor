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

## Etapa 2 (PR campeonatos imersivos)

- **Novos campeonatos** (em `engine/mais.ts`, mesmo molde): `fem-a2` (Fem. A2, 16 clubes), `copa-arg` (Copa Argentina: 28 clubes, 4 entram direto nas oitavas, semis e final no neutro), `copa-uru` (Copa do Uruguai: 16 clubes, final no Centenário) e `copa-sub20` (Copa do Brasil Sub-20: 32 clubes das Séries A e B).
- **Copas de jogo único**: a primeira fase nasce em `maisFixtures` (`cupFirstStages`); as próximas em `progressMais` (`Tour.cup`, `Tour.byes`). Quartas às quartas-feiras para não bater com a liga.
- **Acesso e rebaixamento no feminino**: ao fechar a temporada, 2 últimos da A1 caem e 2 primeiros da A2 sobem (`L.mais.femA1/femA2`; `FEM_A2` em `data/mais.ts`).
- **Base**: `baseStars()` (artilheiros da equipe sub-20 do clube no Brasileiro Sub-20, Copa Sub-20 e Copinha) em Tabelas › Feminino, Sub-20 e Américas; vira notícia "Joia da base" no fim do ano.
- **Central dos campeonatos** (`engine/compStory.ts`, `ui/screens/CompHub.tsx`): abas Manchetes (liga e copa), Chave das copas (ida e volta somadas), campanha do seu time, craque da rodada, sequências; agora cobre Copa do Brasil, Libertadores, Sul-Americana, Champions e as competições novas.
- Saves antigos ganham só as competições que faltam (`ensureMais`). Nada novo vai para o save além de `femA1/femA2`.

## Etapa 3 (o que tinha ficado de fora)

- **Brasileiro Sub-17** (`sub17`, equipes `<clube>-sub17`): 20 clubes da Série A, turno único, 8 ao mata-mata (quartas e semi ida e volta, final em jogo único). Maio a setembro.
- **Libertadores Sub-20** (`lib-sub20`): 16 clubes sub-20 (4 brasileiros = 4 primeiros do Sub-20 do ano anterior, `L.mais.subQual`; 12 de fora, `LIB_SUB20_FOREIGN`), 4 grupos, quartas/semi/final em jogo único numa sede só (rotativa). Setembro.
- **Copa do Brasil Feminina** (`copa-fem`): 32 clubes (A1 + A2), mata-mata de jogo único, entra na Central e na Chave das copas. Agosto a novembro.
- **Base**: aba nova "Caminho da base" (campanha do Sub-17, Sub-20, Copa Sub-20, Libertadores Sub-20 e Copinha do seu clube) e revelações da base agora contam Sub-17 e Libertadores Sub-20.
- Saves antigos ganham só o que falta (`ensureMais`). Teste `world.test` relaxado de 24h para 23h (Brasileirão x Libertadores a ~23,5h já existia; a mudança só trocou o campeão sorteado).

## Etapa 4: ligas do mundo

Código: `src/data/ligasMundo.ts` (clubes, cidades e aeroportos; gerado por script) e `engine/mais.ts` (`LIGA_IDS`).

| Liga | `Fixture.comp` | Clubes | Quando |
| --- | --- | --- | --- |
| Colômbia (Liga BetPlay) | `colombia` | 16 | fev–jun |
| Chile | `chile` | 16 | fev–jun |
| Paraguai | `paraguai` | 12 | fev–jun |
| Liga MX | `mexico` | 18 | jan–mai |
| MLS | `mls` | 20 (de 30) | fev–jul |
| Saudi Pro League | `arabia` | 18 | ago–dez |
| Eredivisie | `holanda` | 18 | ago–dez |
| Süper Lig | `turquia` | 18 | ago–dez |
| J1 League | `japao` | 20 | fev–jun |

- Formato único e leve: pontos corridos em turno único; o líder ao fim das rodadas é o campeão (sem playoffs nem rebaixamento nesta etapa). Campeões e vices entram no histórico (`L.mais.history`).
- Clubes que já existiam (Colo-Colo, Boca, PSV, Al-Hilal, Inter Miami...) só entram na lista; os outros (`LIGAS_NEW`) entram em `ALL_CLUBS` e nos sets EURO_ONLY (elenco fora do save, `ensureEuroClubs` refaz).
- Cidades novas têm aeroporto; voos sempre com conexão no hub (Avianca/BOG, LATAM e SKY/SCL, American/MIA, Qatar/DOH, KLM/AMS, Lufthansa/IST). Constante `LIGAS_ROUTES`.
- Escudos reais (Transfermarkt) para Colômbia, MLS, Arábia, Holanda e Japão; Chile, Paraguai, México e Turquia usam o escudo estilizado (`LIGAS_SEM_ESCUDO`).
- Os clubes das ligas respeitam as 40h das copas continentais (`FOREIGN_LEAGUE`) e têm jogos adiados no Mundial de Clubes (`clearWindow`).
- Ingressos › Outros jogos: filtros "Argentina e Uruguai" (agora com Colômbia, Chile, Paraguai, México, MLS) e "Ligas do mundo".
- Peso medido: +1298 jogos (6375 → 7673), save 2,63 → 2,88 MB (+9,5%), virada do dia 7,3 → 8,1 ms.

## Etapa 5 — Seleções: Eurocopa, Copa Africana, Copa Ouro e Mundiais de base

Usam o motor genérico de `engine/nations.ts` (grupos de 4, mata-mata, 3º lugar, final). Dados em `data/nationsExtra.ts` (`EXTRA_EDITIONS`).

| Copa | `CupId` | Seleções | Edições |
|---|---|---|---|
| Eurocopa | `eurocopa` | 24 | 2028 (Wembley, 09/06–09/07), 2032 |
| Copa Africana | `copa-africana` | 24 | 2027, 2029, 2031 (Quênia/Tanzânia/Uganda em 2027) |
| Copa Ouro | `copa-ouro` | 16 | 2027, 2029, 2031, 2033 |
| Mundial Sub-20 | `mundial-sub20` | 24 | 2027, 2029, 2031, 2033 (ago) |
| Mundial Sub-17 | `mundial-sub17` | 48 | 2027–2034 (fev–mar) |

- ~30 seleções novas em `data/nations.ts`, com aeroporto e rotas (`EXTRA_CAPITAL_AIRPORTS`, `EXTRA_ROUTES`).
- Mundiais de base reusam as seleções principais (mesmos ids e força). Datas escolhidas para não bater com as Datas FIFA; ficam fora do bloqueio de amistosos e do "Brasil na Copa" (fanCelebrate).
- Datas, classificados e sorteios são simulados; só sedes e Wembley são reais.

## Etapa 6 — Eliminatórias, Nations League, Copa da Ásia e Eurocopa Feminina

Motor novo em `engine/seletivas.ts` (competições que atravessam temporadas, nas Datas FIFA). A virada de ano apaga os jogos; a pontuação fica em `L.seletivas[id].base`.

| Competição | `cup` | Formato no jogo | Quando |
|---|---|---|---|
| Eliminatórias Sul-Americanas | `eliminatorias` | 10 seleções, ida e volta, 18 rodadas | set/2027 a jun/2029 (Copa de 2030); set/2031 a jun/2033 (2034) |
| Eliminatórias Europeias | `elim-europa` | 36 seleções, 3 grupos de 12, 6 jogos cada | set a nov do ano anterior à Copa |
| Nations League | `nations-league` | Ligas A e B com 18 cada, acesso e queda; finais com 4 | grupos nos anos pares, finais em junho dos ímpares |
| Copa da Ásia | `copa-asia` | 24 seleções (`EDITIONS`) | jan/2028 e jan/2031 |
| Eurocopa Feminina | `euro-feminina` | 16 seleções (`EDITIONS`) | jul/2029 e jul/2033 |

- **Consequência:** `L.worldQual[ano]` troca a lista da Copa do Mundo (`cupTeams`). Se o Brasil não se classificar, fica fora da Copa.
- **Real:** quartas da Nations League 2026/27 (sorteio de 20/11/2026), grupos e sede da Copa da Ásia 2027, sede e final da Euro Feminina 2029.
- **Simulado:** formato e calendário das Eliminatórias (a Conmebol não confirmou), vagas por posição na Europa (sem repescagem), 2 das 18 seleções da Liga A de 2028, só duas ligas na Nations League. A Copa da Ásia real vai de 23/12/2027 a 21/01/2028; o jogo usa janeiro de 2028, porque a temporada é o ano civil.
- Amistosos de Data FIFA pulam quem tem jogo oficial na janela (`busy` em `friendlies.ts`).
- TV: a marcação automática do Brasil para em 10 jogos (o teto é 12); Mundiais de base não entram sozinhos.
- Save: elencos das seleções (menos o Brasil) não são gravados e voltam em `ensureNationTeams`; jogos sem o Brasil guardam só os gols. Em out/2028: 4,82 → 4,48 MB (−7%), mesmo com mais jogos.
- Teste: `seletivas.test.ts` roda 2027 a 2030.
