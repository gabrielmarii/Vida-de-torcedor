// Conversa com o servidor (Firebase). Carregado só quando o modo online é usado: não pesa na abertura do jogo.
import { deleteApp, initializeApp } from 'firebase/app';
import {
  EmailAuthProvider, browserLocalPersistence, connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, inMemoryPersistence,
  indexedDBLocalPersistence, initializeAuth, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth';
import {
  Bytes, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, query, serverTimestamp, setDoc,
  where, writeBatch, type Timestamp,
} from 'firebase/firestore/lite';
import type { FanStats } from '../engine/fanCard';
import type { OnlineConfig } from './config';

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
export interface CloudSave extends CloudSaveInfo { slot: string; rev: number; parts: number; size: number; at: number }

export const CLOUD_SLOTS = 10;
const PART_SIZE = 900_000; // um documento aceita até 1 MiB
const MAX_PARTS = 4; // sobra muito: um save de ~3,5 MB vira menos de um pedaço
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I

export class OnlineError extends Error {
  constructor(readonly kind: 'convite' | 'proprio' | 'conflito' | 'grande' | 'estragado', msg: string) { super(msg); }
}

const AUTH_MSG: Record<string, string> = {
  'auth/invalid-credential': 'E-mail ou senha errados.',
  'auth/wrong-password': 'E-mail ou senha errados.',
  'auth/user-not-found': 'E-mail ou senha errados.',
  'auth/invalid-email': 'Esse e-mail não parece certo.',
  'auth/missing-password': 'Digite a senha.',
  'auth/email-already-in-use': 'Esse e-mail já tem conta. Use "Entrar".',
  'auth/weak-password': 'Senha fraca: use pelo menos 6 caracteres.',
  'auth/password-does-not-meet-requirements': 'Senha fraca: use uma mais longa.',
  'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
  'auth/network-request-failed': 'Sem internet agora.',
  'auth/requires-recent-login': 'Saia e entre de novo antes de fazer isso.',
  'auth/user-disabled': 'Essa conta foi desativada.',
  'permission-denied': 'O servidor não aceitou. Atualize a tela e tente de novo.',
  'resource-exhausted': 'O servidor gratuito chegou ao limite de hoje. Volta amanhã; seu jogo está salvo no aparelho.',
  unavailable: 'Sem internet agora.',
};
export const codeOf = (e: unknown): string => (e && typeof e === 'object' && 'code' in e ? String(e.code) : '');
export function friendlyError(e: unknown): string {
  if (e instanceof OnlineError) return e.message;
  return AUTH_MSG[codeOf(e)] ?? 'Não deu certo agora. Confira a internet e tente de novo.';
}

export function newCode(): string {
  const r = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(r, (n) => CODE_CHARS[n % CODE_CHARS.length]).join('');
}
/** "abcd-2345 " → "ABCD2345" */
export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const showCode = (c: string): string => `${c.slice(0, 4)}-${c.slice(4)}`;

const millis = (t: unknown): number => (t && typeof t === 'object' && 'toMillis' in t ? (t as Timestamp).toMillis() : 0);

export type Backend = ReturnType<typeof createBackend>;
export function createBackend(cfg: OnlineConfig, opts: { emulator?: boolean; memory?: boolean; name?: string } = {}) {
  const app = initializeApp(cfg, opts.name);
  // sem o login por janela (Google etc.): dispensa carregar scripts de fora
  const auth = initializeAuth(app, { persistence: opts.memory ? inMemoryPersistence : [indexedDBLocalPersistence, browserLocalPersistence] });
  auth.languageCode = 'pt-BR';
  const db = getFirestore(app);
  if (opts.emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const uid = (): string => { if (!auth.currentUser) throw new Error('sem conta'); return auth.currentUser.uid; };
  const pair = (a: string, b: string) => [a, b].sort();
  const saveRef = (slot: string) => doc(db, 'users', uid(), 'saves', slot);
  const partRef = (slot: string, i: number) => doc(db, 'users', uid(), 'saves', slot, 'parts', String(i));

  /** Dono do convite; erro claro se o código não vale. */
  async function inviteOwner(raw: string): Promise<{ code: string; uid: string; name: string }> {
    const code = cleanCode(raw);
    const snap = /^[A-HJ-NP-Z2-9]{8}$/.test(code) ? await getDoc(doc(db, 'invites', code)) : null;
    if (!snap?.exists()) throw new OnlineError('convite', 'Esse código não vale. Confira com quem te convidou.');
    const d = snap.data();
    if (d.uid === uid()) throw new OnlineError('proprio', 'Esse é o seu próprio código. Mande para um amigo.');
    return { code, uid: d.uid as string, name: d.name as string };
  }
  const readProfile = async (id: string): Promise<Profile | null> => {
    const s = await getDoc(doc(db, 'profiles', id));
    return s.exists() ? { ...(s.data() as Profile), at: millis(s.data().at) } : null;
  };
  async function listFriends(): Promise<Friend[]> {
    const me = uid();
    const snap = await getDocs(query(collection(db, 'friendships'), where('uids', 'array-contains', me)));
    const ids = snap.docs.map((d) => (d.data().uids as string[]).find((u) => u !== me)!);
    return Promise.all(ids.map(async (id) => ({ uid: id, profile: await readProfile(id) })));
  }

  return {
    db, auth,
    close: () => deleteApp(app),
    onUser: (f: (u: User | null) => void) => onAuthStateChanged(auth, f),
    signUp: async (email: string, password: string) => { await createUserWithEmailAndPassword(auth, email.trim(), password); },
    signIn: async (email: string, password: string) => { await signInWithEmailAndPassword(auth, email.trim(), password); },
    signOut: () => signOut(auth),
    resetPassword: (email: string) => sendPasswordResetEmail(auth, email.trim()),

    /** Código de convite da pessoa, ou null se ela ainda não entrou no grupo. */
    membership: async (): Promise<string | null> => {
      const s = await getDoc(doc(db, 'members', uid()));
      return s.exists() ? (s.data().code as string) : null;
    },
    /** O servidor ainda não tem dono (primeira conta)? */
    needsOwner: async (): Promise<boolean> => !(await getDoc(doc(db, 'config', 'dono'))).exists(),

    /** Entra no grupo com o convite de um amigo (já ficam amigos) ou, sem convite, como dono do servidor novo. */
    join: async (name: string, invite: string | null): Promise<string> => {
      const me = uid();
      const from = invite ? await inviteOwner(invite) : null;
      const code = newCode();
      const b = writeBatch(db);
      b.set(doc(db, 'members', me), { via: from?.code ?? 'dono', code, at: serverTimestamp() });
      if (!from) b.set(doc(db, 'config', 'dono'), { uid: me });
      b.set(doc(db, 'invites', code), { uid: me, name });
      b.set(doc(db, 'profiles', me), { name, clubId: '', cityId: '', season: 0, gameNow: 0, gameId: '', stats: {}, at: serverTimestamp() });
      if (from) {
        const uids = pair(me, from.uid);
        b.set(doc(db, 'friendships', uids.join('_')), { uids, via: from.code, at: serverTimestamp() });
      }
      await b.commit();
      return code;
    },
    /** Troca o convite: o antigo para de valer. Quem já é amigo continua. */
    changeCode: async (old: string, name: string): Promise<string> => {
      const code = newCode();
      const b = writeBatch(db);
      b.update(doc(db, 'members', uid()), { code });
      b.set(doc(db, 'invites', code), { uid: uid(), name });
      b.delete(doc(db, 'invites', old));
      await b.commit();
      return code;
    },

    addFriend: async (raw: string): Promise<string> => {
      const from = await inviteOwner(raw);
      const uids = pair(uid(), from.uid);
      const already = await getDocs(query(collection(db, 'friendships'), where('uids', 'array-contains', uid())));
      if (!already.docs.some((d) => d.id === uids.join('_'))) {
        await setDoc(doc(db, 'friendships', uids.join('_')), { uids, via: from.code, at: serverTimestamp() });
      }
      return from.name;
    },
    removeFriend: (other: string) => deleteDoc(doc(db, 'friendships', pair(uid(), other).join('_'))),
    listFriends,
    myProfile: () => readProfile(uid()),
    publish: (p: Omit<Profile, 'at'>) => setDoc(doc(db, 'profiles', uid()), { ...p, at: serverTimestamp() }),

    listSaves: async (): Promise<CloudSave[]> => {
      const s = await getDocs(collection(db, 'users', uid(), 'saves'));
      return s.docs.map((d) => ({ ...(d.data() as CloudSave), slot: d.id, at: millis(d.data().at) }));
    },
    /**
     * Grava tudo ou nada. `known`: a versão que este aparelho viu por último (null = lugar vazio). Se outro aparelho
     * gravou depois, o servidor recusa e vira 'conflito'.
     */
    putSave: async (slot: string, known: Pick<CloudSave, 'rev' | 'parts'> | null, info: CloudSaveInfo, data: Uint8Array): Promise<number> => {
      const parts = Math.ceil(data.length / PART_SIZE);
      if (parts > MAX_PARTS) throw new OnlineError('grande', 'Esse jogo ficou grande demais para a nuvem. Use Exportar em Meus jogos.');
      const rev = (known?.rev ?? 0) + 1;
      const b = writeBatch(db);
      b.set(saveRef(slot), { ...info, rev, parts, size: data.length, at: serverTimestamp() });
      for (let i = 0; i < parts; i++) b.set(partRef(slot, i), { rev, d: Bytes.fromUint8Array(data.subarray(i * PART_SIZE, (i + 1) * PART_SIZE)) });
      for (let i = parts; i < (known?.parts ?? 0); i++) b.delete(partRef(slot, i));
      try { await b.commit(); } catch (e) {
        if (codeOf(e) === 'permission-denied') {
          const cur = await getDoc(saveRef(slot));
          if ((cur.exists() ? cur.data().rev : 0) !== (known?.rev ?? 0)) throw new OnlineError('conflito', 'Tem um jogo mais novo na nuvem.');
        }
        throw e;
      }
      return rev;
    },
    getSave: async (save: CloudSave): Promise<Uint8Array> => {
      const docs = await Promise.all(Array.from({ length: save.parts }, (_, i) => getDoc(partRef(save.slot, i))));
      const chunks = docs.map((d) => {
        // outro aparelho gravou no meio da leitura: não mistura versões
        if (!d.exists() || d.data().rev !== save.rev) throw new OnlineError('conflito', 'O jogo mudou na nuvem agora. Tente de novo.');
        return (d.data().d as Bytes).toUint8Array();
      });
      const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
      if (out.length !== save.size) throw new OnlineError('estragado', 'Esse jogo chegou incompleto. Tente de novo.');
      let at = 0;
      for (const c of chunks) { out.set(c, at); at += c.length; }
      return out;
    },
    deleteSave: async (save: Pick<CloudSave, 'slot' | 'parts'>) => {
      const b = writeBatch(db);
      for (let i = 0; i < save.parts; i++) b.delete(partRef(save.slot, i));
      b.delete(saveRef(save.slot));
      await b.commit();
    },

    /** Apaga tudo da pessoa no servidor e a própria conta. Os jogos do aparelho não são tocados. */
    deleteAccount: async (password: string) => {
      const user = auth.currentUser;
      if (!user?.email) throw new Error('sem conta');
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      const me = user.uid;
      const saves = await getDocs(collection(db, 'users', me, 'saves'));
      for (const s of saves.docs) {
        const b = writeBatch(db);
        for (let i = 0; i < (s.data().parts as number); i++) b.delete(partRef(s.id, i));
        b.delete(s.ref);
        await b.commit();
      }
      const friends = await getDocs(query(collection(db, 'friendships'), where('uids', 'array-contains', me)));
      const member = await getDoc(doc(db, 'members', me));
      const b = writeBatch(db);
      for (const f of friends.docs) b.delete(f.ref);
      b.delete(doc(db, 'profiles', me));
      if (member.exists()) { b.delete(doc(db, 'invites', member.data().code as string)); b.delete(member.ref); }
      await b.commit();
      await deleteUser(user);
    },
  };
}
