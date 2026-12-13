# Modo Carreira

Perfil › **Carreira** (abas Resumo, Treino, Clubes, Contrato, Jogos, História) + cartão no Início.

- Motor: `src/engine/career.ts` (estado em `s.career`, `ensureCareer` migra saves antigos) e `src/engine/careerPlay.ts` (jogos, notas, lesões, escolhas). Dados: `src/data/career.ts`.
- Fases: amador (treino, escolinha, várzea) → peneiras → base (até 20 anos) → profissional (contrato, salário, jogos, propostas, empréstimo, transferência) → aposentadoria.
- Atributos por posição, potencial oculto (palpite do olheiro), curva de idade, treino individual (máx. 3/dia).
- Ganchos: `careerDaily` (sim.daily), `careerOnFullTime` (jogos reais do campeonato), `runCareerCommitment` (compromissos `payload.career`), `resolveCareerEvent` (eventos `car-*`).
- Integrações: agenda (treinos Ter–Sex, jogos, concentração), saúde (condicionamento, lesões novas: ligamento e fratura), trabalho (assinar pede demissão), dinheiro (salário líquido dia 5, bicho, multa), Resenha (reações), Memórias, conquistas, Viagens (peneiras em outras cidades), time do coração (rival/coração).

## Automático (padrão: ligado)

`src/engine/careerAuto.ts` + cartão "Automático" no Resumo. Treino por conta própria nos dias sem treino do clube (foco: equilibrado/posição/físico/técnico), propostas (renovação sempre; sem clube aceita a melhor; com clube "aceitar as melhores" só troca na janela por clube de nível igual/melhor e salário ≥ 1,3×), peneiras (inscreve sozinho com ≥ 35% e faz a viagem), faltas por viagem viram dispensa sem multa, balada na véspera é recusada, resumo toda segunda. Lesão grave e empresário duvidoso continuam pedindo decisão. Desligado = comportamento manual de antes.
