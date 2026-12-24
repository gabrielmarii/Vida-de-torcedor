/**
 * Projeto do Firebase usado pelo modo online. Estes valores só identificam o projeto (não são senha nem segredo):
 * quem protege os dados são as regras em server/online/firestore.rules. Sem eles, o jogo fica só offline.
 */
export interface OnlineConfig { apiKey: string; authDomain: string; projectId: string; appId: string }

const REAL: OnlineConfig | null = null;

/** Só para testar no computador contra o emulador do Firebase (`VITE_ONLINE_EMULATOR=1 npm run dev`). */
export const ONLINE_EMULATOR = import.meta.env.VITE_ONLINE_EMULATOR === '1';
export const ONLINE_CONFIG: OnlineConfig | null = ONLINE_EMULATOR
  ? { apiKey: 'teste', authDomain: 'localhost', projectId: 'demo-torcedor', appId: 'teste' }
  : REAL;
/** O modo online aparece no jogo? */
export const onlineAvailable = (): boolean => ONLINE_CONFIG !== null;
