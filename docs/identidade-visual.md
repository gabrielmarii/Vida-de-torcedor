# Identidade visual — "Arquibancada à noite"

## Marca
- **Símbolo "Bola-batimento"**: bola de futebol atravessada por um batimento cardíaco (vida + futebol). Componente `Logo` em `src/ui/brand.tsx`; arquivo `public/favicon.svg`.
- **Assinatura escrita**: "MINHA VIDA," pequeno e espaçado + "MEU FUTEBOL" condensado, itálico, com traço brasa→taça (`Wordmark`, `Brand`).
- **Faixa de cachecol**: listras diagonais sutis (`--scarf`) no topo do Início, faixa do clube, cartão do torcedor, abertura e ícone.

## Paleta (tokens em `src/ui/styles.css`)
| Token | Cor | Uso |
|---|---|---|
| `--bg` noite | `#100509` | fundo |
| `--wine` vinho | `#7d1534` | marca, profundidade |
| `--accent` brasa | `#ff5f57` | ações, destaque |
| `--accent2` | `#ff9277` | ícones, textos de destaque |
| `--gold` taça | `#ffc94d` | dinheiro, conquistas, foco do teclado |
| `--good` gramado | `#36d399` | positivo |
| `--info` refletor | `#6aa6ff` | trabalho, informação |
| `--club` / `--club2` | cor do clube | brilhos, faixas e bordas (vinho quando a cor do clube é escura) |

## Tipografia (empacotada, funciona offline)
- **Barlow Condensed** (`--font-display`): títulos, placar, números grandes. Títulos de página em maiúsculas e itálico (`.page-title`).
- **Inter Variable** (`--font-body`): textos e botões.

## Componentes
- Cards com brilho superior e ícone em selo (`.card-ico`), títulos em maiúsculas.
- Botão principal em gradiente brasa com sombra; altura mínima 40 px (toque).
- Menu do celular: 5 atalhos (Início, Meu Time, Viagens, Telefone, Perfil) + **Mais** (grade com todas as áreas).
- Estados vazios com selo do batimento.
- Movimento: entrada em cascata, folhas que sobem, indicador de aba animado; respeita `prefers-reduced-motion`.
- Foco visível dourado para teclado.

## App Android
- Ícone adaptativo: fundo noite + bola-batimento (gerado em todas as densidades).
- Abertura (splash) com símbolo e assinatura; abertura igual no site enquanto o JavaScript carrega.
