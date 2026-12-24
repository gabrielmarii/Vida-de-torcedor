# Design system "Arquibancada à noite"

Tokens em `src/ui/styles.css` (`:root`). Use sempre os tokens, nunca hex solto.

- **Cores**: `--bg`, `--card`, `--text`, `--muted`, `--dim`, `--accent` (ação), `--gold` (conquista), `--good`, `--warn`, `--bad`, `--bad-soft`, `--info`, `--on-accent` (texto sobre botão de ação), `--club` (cor do clube).
- **Texto**: `--fs-xs` 11px (mínimo; nada menor que isso em texto), `--fs-sm` 12.5px, `--fs-md` 14px, `--fs-lg` 16px. Títulos em `--font-display`.
- **Raios**: `--r-sm` 10px, `--r-md` 14px, `--radius` 20px (cards), `--r-pill` 99px.
- **Botões**: `.btn` (padrão), `.primary` (ação principal, 1 por tela), `.ghost`, `.danger`, `.sm`, `.block`. Chips: `.chip` / `.chip.on`.
- Cards: `<Card>`; janelas: `<Modal>` (componentes em `src/ui/components/ui.tsx`).

## Polimento visual (`src/ui/polish.css`)
- Transições: `.content` entra com `screenIn` e filhos com atraso (`itemIn`). Cards têm profundidade e brilho na cor do clube (`--club`).
- Cena do dia: `<DayScene/>` no hero do Início (céu por horário e clima). Ícones do menu: `src/ui/icons.tsx` (traço do logo, `size`).
- `<Empty>` é ilustrado com frase de torcedor. `<Skeleton/>` é o fallback das telas carregadas sob demanda.
- Feedback: `<FxLayer/>` (±R$ flutuando, confete ao ganhar título). `<Bar>` anima ao entrar e pulsa quando baixo (`data-lvl`).
- Números grandes: `.tile .value`, `.money`, placar usam `tabular-nums`. Modo economia e `prefers-reduced-motion` desligam as animações.

## Fundos ilustrados (scenery)
`components/Scenery.tsx` + `ui/scenery.css` + `ui/scenery.ts`: camada fixa (`z-index:-1`, `.app{isolation:isolate}`) com SVG inline por aba (estádio, gramado, escritório, cidade, viagem, finanças, loja, perfil). Cores vêm de `--club`, `--club2`, `--accent` e `--cb1/--cb2` (campeonato). Sem blur; animação só opacity/transform e desligada no Modo economia e em `prefers-reduced-motion`. Liga/desliga em Perfil › Jogo › Aparência e no menu Mais (localStorage `…:fundos`).

## Jogo tranquilo (pouco texto)

- A tela mostra só o que serve para decidir. Texto que explica como algo funciona vai em `<Tip>` (`src/ui/tips.tsx`): fica escondido até tocar no `?` (topo da tela ou cabeçalho da janela).
- Custo, aviso e consequência na hora de decidir **não** são dica: ficam à vista, em uma frase curta.
- O Início abre com um único próximo passo (`nextStep` em `src/engine/today.ts`). Pendência nova que mereça destaque entra ali, por ordem de urgência.
- Abas (`GroupTabs`): grupo com emoji + uma palavra; sub-aba sem emoji. No celular aparecem 3 e o resto abre em "Mais", então as mais usadas vêm primeiro.
- Ação frequente vira ícone com nome curto (`.act` em `src/ui/calm.css`), não frase em botão.
