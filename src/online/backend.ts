// Conversa com o servidor (Supabase). Carregado só quando o modo online é usado: não pesa na abertura do jogo.
// Tudo passa pelas funções de server/online/supabase/migrations, que conferem quem está chamando.
import { createClient } from '@supabase/supabase-js';
import type { DuelAnswer, DuelAnswers } from '../engine/duel';
import type { FanStats } from '../engine/fanCard';
import type { OnlineConfig } from './config';
import type { DuelRow } from './duels';

export interface Profile {
  name: string; clubId: string; cityId: string; season: number; gameNow: number; gameId: string; stats: Partial<FanStats>;
  /** quando foi atualizado (relógio real) */
  at: number;
}
export interface Friend { uid: string; profile: Profile | null }
export interface CloudSaveInfo {
  name: string; player: string; clubId: string; cityId: string; season: number; gameNow: number; balance: number;
  device: string;
  /** o mesmo jogo tem o mesmo gameId em todos os aparelhos */
  gameId: string;
}
export interface CloudSave extends CloudSaveInfo { slot: string; rev: number; size: number; at: number }


/** Cartão de quem entrou no grupo e ainda não enviou um jogo. */
const NO_GAME = { clubId: '', cityId: '', season: 0, gameNow: 0, gameId: '', stats: {} };
const MAX_SIZE = 3_600_000; // sobra muito: um save de ~2,7 MB vai com ~300 KB

type Kind = 'convite' | 'proprio' | 'conflito' | 'grande' | 'estragado' | 'passou';
export class OnlineError extends Error {
  constructor(readonly kind: Kind, msg: string) { super(msg); }
}
/** Recusas do servidor (raise exception '...') que têm explicação própria. */
const REFUSED: Partial<Record<string, [Kind, string]>> = {
  convite: ['convite', 'Esse código não vale. Confira com quem te convidou.'],
  proprio: ['proprio', 'Esse é o seu próprio código. Mande para um amigo.'],
  conflito: ['conflito', 'Tem um jogo mais novo na nuvem.'],
  passou: ['passou', 'Esse duelo não está mais valendo.'],
};
const OFFLINE = 'Sem internet agora, ou o servidor está fora do ar.';
const MSG: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha errados.',
  email_not_confirmed: 'E-mail ou senha errados.',
  email_address_invalid: 'Esse e-mail não parece certo.',
  validation_failed: 'Esse e-mail não parece certo.',
  email_exists: 'Esse e-mail já tem conta. Use "Entrar".',
  user_already_exists: 'Esse e-mail já tem conta. Use "Entrar".',
  weak_password: 'Senha fraca: use pelo menos 6 caracteres.',
  over_request_rate_limit: 'Muitas tentativas. Espere um pouco e tente de novo.',
  42501: 'O servidor não aceitou. Atualize a tela e tente de novo.',
};
export function friendlyError(e: unknown): string {
  if (e instanceof OnlineError) return e.message;
  const { code, message = '', status, name = '' } = (e && typeof e === 'object' ? e : {}) as { code?: string; message?: string; status?: number; name?: string };
  if (code && MSG[code]) return MSG[code];
  if (/fetch|network|load failed/i.test(`${name} ${message}`) || (status !== undefined && (status === 0 || status >= 500))) return OFFLINE;
  return 'Não deu certo agora. Confira a internet e tente de novo.';
}

/** "abcd-2345 " → "ABCD2345" */
export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const showCode = (c: string): string => `${c.slice(0, 4)}-${c.slice(4)}`;


function toBase64(d: Uint8Array): string {
  let s = '';
  for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromBase64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export interface Account { uid: string; email: string }
export type Backend = ReturnType<typeof createBackend>;
export function createBackend(cfg: OnlineConfig, opts: { memory?: boolean; name?: string } = {}) {
  const storageKey = opts.name ?? 'minha-vida-meu-futebol:conta';
  const sb = createClient(cfg.url, cfg.key, { auth: { persistSession: !opts.memory, autoRefreshToken: !opts.memory, detectSessionInUrl: false, storageKey } });
  const auth = sb.auth;

  async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error, status } = await sb.rpc(fn, args);
    if (error) {
      const known = REFUSED[error.message];
      if (known) throw new OnlineError(...known);
      throw Object.assign(new Error(`${fn}: ${error.message}`), { code: error.code, status });
    }
    return data as T;
  }
  /** Sem internet para renovar o login, o aparelho ainda sabe de quem é a conta. */
  function remembered(): Account | null {
    if (opts.memory) return null;
    try {
      const u = (JSON.parse(localStorage.getItem(storageKey) ?? 'null') as { user?: { id: string; email?: string } } | null)?.user;
      return u ? { uid: u.id, email: u.email ?? '' } : null;
    } catch { return null; }
  }
  const signIn = async (email: string, password: string) => {
    const { error } = await auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  };

  return {
    call,
    close: async () => { await auth.stopAutoRefresh(); },
    /** Avisa quando a conta muda (o servidor repete o aviso a cada renovação do login; aqui só passa a mudança). */
    onUser: (f: (u: Account | null) => void) => {
      let last: string | null | undefined;
      const { data } = auth.onAuthStateChange((event, session) => {
        const u = session ? { uid: session.user.id, email: session.user.email ?? '' } : event === 'SIGNED_OUT' ? null : remembered();
        if ((u?.uid ?? null) === last) return;
        last = u?.uid ?? null;
        setTimeout(() => f(u), 0); // fora do aviso: chamar o servidor aqui dentro trava o login
      });
      return () => data.subscription.unsubscribe();
    },
    /** Cria a conta (só com convite que vale) e entra nela. */
    signUp: async (email: string, password: string, invite: string) => {
      const { data, error } = await sb.functions.invoke<{ ok?: boolean; error?: string }>('criar-conta', { body: { email: email.trim(), password, code: cleanCode(invite) } });
      if (error) throw error;
      if (data?.error) {
        const known = REFUSED[data.error];
        throw known ? new OnlineError(...known) : Object.assign(new Error(data.error), { code: data.error });
      }
      await signIn(email, password);
    },
    signIn,
    signOut: async () => { await auth.signOut({ scope: 'local' }); },

    /** Código de convite da pessoa, ou null se ela ainda não entrou no grupo. */
    membership: () => call<string | null>('meu_codigo'),
    /** Entra no grupo com o convite de um amigo (já ficam amigos). Devolve o código da pessoa. */
    join: (name: string, invite: string) => call<string>('entrar', { nome: name, convite: cleanCode(invite) }),
    /** Troca o convite: o antigo para de valer. Quem já é amigo continua. */
    changeCode: () => call<string>('trocar_codigo'),

    addFriend: (code: string) => call<string>('adicionar_amigo', { convite: cleanCode(code) }),
    /** Desfaz a amizade e troca o convite, senão a pessoa voltaria com o código antigo. */
    removeFriend: (amigo: string) => call<string>('desfazer_amizade', { amigo }),
    listFriends: () => call<Friend[]>('meus_amigos').then((l) => l.map((f) => ({ ...f, profile: f.profile && { ...NO_GAME, ...f.profile } }))),
    myProfile: () => call<Profile | null>('meu_cartao').then((p) => p && { ...NO_GAME, ...p }),
    publish: (p: Omit<Profile, 'at'>) => call<void>('publicar_cartao', { nome: p.name, clube: p.clubId, cidade: p.cityId, temporada: p.season, agora: Math.round(p.gameNow), jogo_id: p.gameId, numeros: p.stats }),

    listSaves: () => call<CloudSave[]>('meus_jogos'),
    /** `known`: a versão da nuvem que este aparelho viu por último (null = lugar vazio). Se outro aparelho gravou depois, vira 'conflito'. */
    putSave: (slot: string, known: Pick<CloudSave, 'rev'> | null, info: CloudSaveInfo, data: Uint8Array): Promise<number> => {
      if (data.length > MAX_SIZE) return Promise.reject(new OnlineError('grande', 'Esse jogo ficou grande demais para a nuvem. Use Exportar em Meus jogos.'));
      return call('guardar_jogo', { lugar: Number(slot), conhecida: known?.rev ?? 0, info, dados: toBase64(data) });
    },
    getSave: async (save: Pick<CloudSave, 'slot' | 'rev' | 'size'>): Promise<Uint8Array> => {
      const d = fromBase64(await call<string>('baixar_jogo', { lugar: Number(save.slot), versao: save.rev }));
      if (d.length !== save.size) throw new OnlineError('estragado', 'Esse jogo chegou incompleto. Tente de novo.');
      return d;
    },
    deleteSave: (save: Pick<CloudSave, 'slot'>) => call<void>('apagar_jogo', { lugar: Number(save.slot) }),

    /** Apaga tudo da pessoa no servidor e a própria conta. Os jogos do aparelho não são tocados. */
    deleteAccount: async (password: string) => {
      const { data } = await auth.getSession();
      await signIn(data.session?.user.email ?? '', password); // confirma que é a pessoa
      await call('apagar_conta');
      await auth.signOut({ scope: 'local' });
    },

    // ---------- Duelo ao vivo (ver duels.ts) ----------
    serverNow: () => call<number>('hora_do_servidor'),
    createDuel: (d: Pick<DuelRow, 'guest' | 'home' | 'away' | 'seed' | 'check'> & { ms: number }) => call<DuelRow>('chamar_duelo', { amigo: d.guest, casa: d.home, fora: d.away, semente: d.seed, confere: d.check, dura: d.ms }),
    /** convites e duelos recentes em que a pessoa está */
    myDuels: () => call<DuelRow[]>('meus_duelos'),
    replyDuel: (duelo: string, aceita: boolean) => call<void>('responder_duelo', { duelo, aceita }),
    cancelDuel: (duelo: string) => call<void>('cancelar_duelo', { duelo }),
    /** só a primeira resposta de cada pergunta vale */
    sendAnswer: (duelo: string, passo: string, a: DuelAnswer) => call<void>('responder_passo', { duelo, passo, opcao: a.pick, ms: a.ms }),
    duelAnswers: (duelo: string) => call<Record<string, DuelAnswers>>('respostas_do_duelo', { duelo }),
  };
}
