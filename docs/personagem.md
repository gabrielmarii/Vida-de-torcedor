# Tela de personagem

- Motor: `src/engine/character.ts` (aparência, uniformes por clube, humor, roupa automática, atributos, `ensureAvatar` migra saves antigos).
- Avatar SVG: `src/ui/avatar.tsx` (`CharacterAvatar`). Animação só com CSS em `src/ui/character.css`; `prefers-reduced-motion` desliga tudo.
- Cenário + editor + `SelfAvatar`: `src/ui/components/CharacterKit.tsx`.
- Tela: Perfil › Personagem (`src/ui/screens/CharacterScreen.tsx`): cenário vivo, guarda-roupa, atributos (radar), trajetória.
- Aparece também: criação (passo Aparência), Início (selo), Telefone (perfil) e jogo ao vivo (comemora/lamenta gol).
- Roupa automática: social no expediente, camisa do clube em dia de jogo, pijama ao dormir, look novo à noite (se comprou), casual no resto.
- Boné/cachecol aparecem se comprados na loja (itemId `bone`, `cachecol`).
