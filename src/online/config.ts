/**
 * Servidor do modo online (Supabase). O endereço e a chave pública só identificam o projeto (não são senha nem segredo):
 * quem protege os dados são as funções em server/online/supabase/migrations. Sem eles, o jogo fica só offline.
 */
export interface OnlineConfig { url: string; key: string }

const REAL: OnlineConfig | null = null;

/** Só para testar no computador contra o servidor local (`VITE_ONLINE_LOCAL=<chave pública> npm run dev`). */
const LOCAL = import.meta.env.VITE_ONLINE_LOCAL as string | undefined;
export const ONLINE_CONFIG: OnlineConfig | null = LOCAL ? { url: 'http://127.0.0.1:54321', key: LOCAL } : REAL;
/** O modo online aparece no jogo? */
export const onlineAvailable = (): boolean => ONLINE_CONFIG !== null;
