# Copas nacionais da Europa

FA Cup, Copa do Rei, Coppa Italia, DFB-Pokal, Copa da França e Taça de Portugal, mais a Supercopa da Espanha 2027.

- `src/data/copas.ts` — regulamento 2026/27 por copa: fases, datas oficiais, horários, fuso, ida e volta, sede das finais
  (FA Cup: Wembley 22/mai; Copa do Rei: La Cartuja 24/abr; Coppa: Olímpico de Roma 19/mai; DFB-Pokal: Olympiastadion Berlim 29/mai;
  Copa da França: Stade de France 15/mai; Taça: Jamor 30/mai, semifinais em jogo único e campo neutro 22 e 23/mai).
  A Supercopa da Espanha 2027 é em Istambul (2 e 3/fev semifinais, 6/fev final; Saracoğlu, Beşiktaş Park e RAMS Park).
- `src/data/copasSeason.ts` (gerado) — cruzamentos reais já sorteados e resultados já jogados (Transfermarkt, dez/2026).
  Disputas de pênaltis: o placar do tempo normal não é publicado e fica 1 x 1.
- `src/data/copasClubs.ts` (gerado) — 92 clubes convidados (divisões inferiores presentes nos cruzamentos reais), com
  estádio, capacidade, escudo, cidade e aeroporto próximo; força pelo valor de elenco. Cidades novas só para as sedes.
- `src/engine/copas.ts` — monta a primeira fase (real em 2026/27; nas seguintes, todos os clubes da liga + divisão de acesso +
  convidados), sorteia cada fase quando a anterior termina (Coppa Italia tem chave fixa) e cuida da Supercopa da Espanha.
- Vaga na Europa League: o campeão da copa joga a Europa League; se já estava na Champions, a vaga desce para o próximo da liga
  (engine/euro.ts, `nextSeason`). Community Shield, Supertaça, DFL-Supercup e Troféu dos Campeões passam a ser campeão da liga x
  campeão da copa (se for o mesmo clube, o vice).
- Tela: Time › Tabelas › 🌍 Europa › 🏆 Copas (Jogos, Chave, Campeões). Entra em Outros jogos (grupo "Copas nacionais da Europa"),
  Decisões, Eurotrip, TV, ingresso e viagem como o resto da Europa.
- Scripts em `scripts/copas/` (Python): `stage1` baixa as páginas dos clubes, `stage2` monta os cruzamentos, `stage3` gera os `.ts`
  (geocodifica estádios, baixa escudos). Dependem do Transfermarkt e do Nominatim; rodar só para atualizar os dados.
- Simulado: horários de TV, emissoras, sorteios das fases ainda não realizadas, sede da semifinal da Taça (FPF não definiu) e todos os
  resultados futuros. Elencos dos convidados são gerados (sem nomes reais).
