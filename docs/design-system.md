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
