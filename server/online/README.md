# Modo online (só entre amigos)

Opcional: sem ele o jogo funciona inteiro no aparelho. Usa o Firebase (plano grátis), sem servidor próprio:

- **Conta:** e-mail e senha (Firebase Authentication).
- **Dados:** Firestore, protegido por `firestore.rules`. A primeira conta vira a dona; as outras só entram com convite.
- **App:** `src/online/` (`config.ts` = projeto, `backend.ts` = servidor, `online.ts` = regras do jogo) e `src/ui/screens/Online.tsx`.

## Criar o servidor

1. Em https://console.firebase.google.com crie um projeto (plano Spark, sem cartão).
2. Security > Authentication > Sign-in method: ative **E-mail/senha**.
3. Databases & Storage > Firestore: crie o banco (Standard, `southamerica-east1`, modo de produção).
4. Firestore > Regras: cole `firestore.rules` e publique. **Ao mudar o arquivo, publique de novo.**
5. Configurações do projeto > Seus apps > `</>`: copie o `firebaseConfig` para `REAL` em `src/online/config.ts`.
6. Crie a sua conta no jogo logo em seguida: a primeira é a dona.

O `firebaseConfig` só identifica o projeto e pode ficar no código. Nunca coloque aqui uma chave de conta de serviço.

## Testar

Precisa de Java 21 e do `firebase-tools` 14 (o 16 pede Java 25). Nesta pasta:

```
npx firebase-tools@14 emulators:start --project demo-torcedor
```

Na raiz do projeto, em outro terminal:

```
npx vitest run --config server/online/vitest.config.ts   # regras de segurança
VITE_ONLINE_EMULATOR=1 npm run dev                        # jogo ligado ao emulador
```

## Limites

- 10 jogos por pessoa na nuvem; um save de ~2,7 MB vai com ~300 KB.
- Os números do ranking vêm do aparelho de cada um: quem quiser trapacear consegue. Entre amigos, tudo bem.
- Grátis por dia: 50 mil leituras e 20 mil gravações. Se passar, o online para até o dia seguinte e o jogo segue no aparelho.
