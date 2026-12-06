# Saúde e rotina

Perfil › **Saúde** (abas Resumo, Treino, Sono, Médico, Farmácia, Hábitos).

- Motor: `src/engine/health.ts` (estado em `s.health`, criado por `ensureHealth`; saves antigos migram sozinhos, sem trocar `SAVE_VERSION`). Dados: `src/data/health.ts`.
- Ganchos no núcleo: `healthNeeds` (a cada passo em `sim.updateNeeds`), `healthDaily` (virada do dia, antes de `workDaily`) e `runHealthVisit` (consultas marcadas, `payload.healthVisit`).
- Condicionamento (0-100) sobe com treino e cai sem treino; afeta energia, estresse, sono e risco de lesão.
- Sono: cada noite é registrada (horas e qualidade). Qualidade depende de cama/hotel/ônibus, estresse, doenças, álcool, cigarro, treino, melatonina.
- Doenças/lesões/mentais/crônica (19 condições) com sintomas antes do diagnóstico, remédios (alívio, cura, contraindicação), atestado (folga paga; INSS a partir do 16º dia).
- SUS (fila), plano básico/completo (carência 30 dias, preço por faixa etária ANS), plano da empresa (salário ≥ R$ 2.800), particular, UPA/PS e teleconsulta.
- Hábitos: bebida (bar, churrasco, estádio, em casa), ressaca, mês sem álcool; cigarro opcional com custo diário, abstinência e recaída.
- Dia de jogo: ir doente/lesionado ao estádio atrasa a recuperação; pressão alta sem remédio em clássico/mata-mata; flagra no estádio em dia de atestado.
