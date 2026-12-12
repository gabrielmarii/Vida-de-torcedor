# Modo Carreira

Perfil › **Carreira** (abas Resumo, Treino, Clubes, Contrato, Jogos, História) + cartão no Início.

- Motor: `src/engine/career.ts` (estado em `s.career`, `ensureCareer` migra saves antigos) e `src/engine/careerPlay.ts` (jogos, notas, lesões, escolhas). Dados: `src/data/career.ts`.
- Fases: amador (treino, escolinha, várzea) → peneiras → base (até 20 anos) → profissional (contrato, salário, jogos, propostas, empréstimo, transferência) → aposentadoria.
- Atributos por posição, potencial oculto (palpite do olheiro), curva de idade, treino individual (máx. 3/dia).
- Ganchos: `careerDaily` (sim.daily), `careerOnFullTime` (jogos reais do campeonato), `runCareerCommitment` (compromissos `payload.career`), `resolveCareerEvent` (eventos `car-*`).
- Integrações: agenda (treinos Ter–Sex, jogos, concentração), saúde (condicionamento, lesões novas: ligamento e fratura), trabalho (assinar pede demissão), dinheiro (salário líquido dia 5, bicho, multa), Resenha (reações), Memórias, conquistas, Viagens (peneiras em outras cidades), time do coração (rival/coração).
