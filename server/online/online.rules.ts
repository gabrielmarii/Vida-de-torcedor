import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore/lite';
import { createBackend, newCode, type Backend, type CloudSaveInfo } from '../../src/online/backend';

const cfg = { apiKey: 'teste', authDomain: 'localhost', projectId: 'demo-torcedor', appId: 'teste' };
const open: Backend[] = [];
const client = (name: string) => { const b = createBackend(cfg, { emulator: true, memory: true, name }); open.push(b); return b; };
const info = (over: Partial<CloudSaveInfo> = {}): CloudSaveInfo => ({ name: 'Jogo 1', player: 'Zé', clubId: 'cor', cityId: 'itapetininga', season: 2026, gameNow: 1, balance: 10, device: 'Celular', gameId: 'g1', ...over });
const denied = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: 'permission-denied' });
const uid = (b: Backend) => b.auth.currentUser!.uid;

let dono: Backend, amigo: Backend, fora: Backend, terceiro: Backend;
let codeDono = '', codeAmigo = '';

beforeAll(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-torcedor/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-torcedor/accounts', { method: 'DELETE' });
  [dono, amigo, fora, terceiro] = ['dono', 'amigo', 'fora', 'terceiro'].map(client);
  await Promise.all([dono, amigo, fora, terceiro].map((b, i) => b.signUp(`p${i}@exemplo.com`, 'segredo123')));
});
afterAll(() => Promise.all(open.map((b) => b.close())));

describe('entrada só com convite', () => {
  it('a primeira conta vira dona; a segunda sem convite é recusada', async () => {
    expect(await dono.needsOwner()).toBe(true);
    codeDono = await dono.join('Gabriel', null);
    expect(await dono.needsOwner()).toBe(false);
    expect(await dono.membership()).toBe(codeDono);
    await denied(amigo.join('Espertinho', null));
    expect(await amigo.membership()).toBeNull();
  });
  it('convite errado não entra; convite certo entra e já vira amigo', async () => {
    await expect(amigo.join('Beto', 'AAAA-AAAA')).rejects.toMatchObject({ kind: 'convite' });
    codeAmigo = await amigo.join('Beto', codeDono.toLowerCase());
    expect((await dono.listFriends()).map((f) => f.profile?.name)).toEqual(['Beto']);
    expect((await amigo.listFriends()).map((f) => f.profile?.name)).toEqual(['Gabriel']);
  });
  it('quem não entrou não grava nada nem lista convites', async () => {
    await denied(fora.putSave('0', null, info(), new Uint8Array([1])));
    await denied(fora.publish({ name: 'x', clubId: '', cityId: '', season: 0, gameNow: 0, gameId: '', stats: {} }));
    await denied(setDoc(doc(fora.db, 'members', uid(fora)), { via: 'dono', code: newCode(), at: serverTimestamp() }));
    await denied(setDoc(doc(fora.db, 'members', uid(fora)), { via: newCode(), code: newCode(), at: serverTimestamp() }));
    await denied(getDocs(collection(fora.db, 'invites')));
    await denied(getDocs(collection(fora.db, 'members')));
    await denied(getDocs(collection(fora.db, 'profiles')));
    await denied(getDocs(collection(fora.db, 'friendships')));
  });
});

describe('cada um só vê o que é seu ou dos amigos', () => {
  beforeAll(async () => { await terceiro.join('Caio', codeAmigo); }); // amigo do amigo, não do dono
  it('amigo de amigo não vê o cartão', async () => {
    expect((await amigo.listFriends()).map((f) => f.profile?.name).sort()).toEqual(['Caio', 'Gabriel']);
    await denied(getDoc(doc(terceiro.db, 'profiles', uid(dono))));
    await denied(getDoc(doc(fora.db, 'profiles', uid(dono))));
  });
  it('amigo não lê nem mexe no save, no cadastro ou no cartão do outro', async () => {
    await dono.putSave('0', null, info(), new Uint8Array([1, 2]));
    await denied(getDocs(collection(amigo.db, 'users', uid(dono), 'saves')));
    await denied(getDoc(doc(amigo.db, 'users', uid(dono), 'saves', '0', 'parts', '0')));
    await denied(deleteDoc(doc(amigo.db, 'users', uid(dono), 'saves', '0')));
    await denied(getDoc(doc(amigo.db, 'members', uid(dono))));
    await denied(deleteDoc(doc(amigo.db, 'invites', codeDono)));
    await denied(setDoc(doc(amigo.db, 'profiles', uid(dono)), { name: 'hack', clubId: '', cityId: '', season: 0, gameNow: 0, gameId: '', stats: {}, at: serverTimestamp() }));
  });
  it('não dá para forçar amizade sem o código da outra pessoa', async () => {
    const uids = [uid(terceiro), uid(dono)].sort();
    const make = (via: string) => setDoc(doc(terceiro.db, 'friendships', uids.join('_')), { uids, via, at: serverTimestamp() });
    await denied(make(codeAmigo)); // convite de outra pessoa
    await denied(make((await terceiro.membership())!)); // o próprio convite
  });
  it('cartão com campo estranho ou texto enorme é recusado', async () => {
    const ok = { name: 'Beto', clubId: 'pal', cityId: 'sp', season: 2027, gameNow: 5, gameId: 'g', stats: { jogos: 3 } };
    await amigo.publish(ok);
    expect((await dono.listFriends())[0].profile?.stats.jogos).toBe(3);
    await denied(amigo.publish({ ...ok, name: 'x'.repeat(41) }));
    await denied(setDoc(doc(amigo.db, 'profiles', uid(amigo)), { ...ok, email: 'a@b.c', at: serverTimestamp() }));
    await denied(setDoc(doc(amigo.db, 'profiles', uid(amigo)), { ...ok, stats: { senha: 'x' }, at: serverTimestamp() }));
    await denied(setDoc(doc(amigo.db, 'profiles', uid(amigo)), { ...ok, stats: { jogos: 'x'.repeat(1000) }, at: serverTimestamp() }));
  });
});

describe('jogos na nuvem', () => {
  it('jogo grande vai em pedaços e volta igual; ao encolher, os pedaços velhos somem', async () => {
    const big = new Uint8Array(2_000_000).map((_, i) => (i * 31) % 251);
    const rev = await dono.putSave('1', null, info({ gameId: 'g2' }), big);
    let save = (await dono.listSaves()).find((s) => s.slot === '1')!;
    expect([rev, save.rev, save.parts]).toEqual([1, 1, 3]);
    expect(Buffer.compare(await dono.getSave(save), big)).toBe(0);
    await dono.putSave('1', save, info({ gameId: 'g2' }), new Uint8Array([7]));
    expect((await getDocs(collection(dono.db, 'users', uid(dono), 'saves', '1', 'parts'))).size).toBe(1);
    save = (await dono.listSaves()).find((s) => s.slot === '1')!;
    expect(await dono.getSave(save)).toEqual(new Uint8Array([7]));
  });
  it('aparelho atrasado não apaga o jogo mais novo', async () => {
    const old = (await dono.listSaves()).find((s) => s.slot === '0')!;
    await dono.putSave('0', old, info(), new Uint8Array([9]));
    await expect(dono.putSave('0', old, info(), new Uint8Array([3]))).rejects.toMatchObject({ kind: 'conflito' });
    await expect(dono.putSave('0', null, info(), new Uint8Array([3]))).rejects.toMatchObject({ kind: 'conflito' });
    await denied(setDoc(doc(dono.db, 'users', uid(dono), 'saves', '0', 'parts', '0'), { rev: 1, d: Bytes.fromUint8Array(new Uint8Array([3])) }));
    const cur = (await dono.listSaves()).find((s) => s.slot === '0')!;
    expect(await dono.getSave(cur)).toEqual(new Uint8Array([9]));
    await expect(dono.getSave(old)).rejects.toMatchObject({ kind: 'conflito' });
  });
  it('no máximo 10 lugares por pessoa e 4 pedaços por jogo', async () => {
    await denied(dono.putSave('10', null, info(), new Uint8Array([1])));
    await expect(dono.putSave('2', null, info(), new Uint8Array(3_600_001))).rejects.toMatchObject({ kind: 'grande' });
    await dono.putSave('2', null, info(), new Uint8Array(3_600_000).map((_, i) => i % 256));
  });
});

describe('convite, amizade e conta', () => {
  it('trocar o código mata o antigo e mantém os amigos', async () => {
    const novo = await dono.changeCode(codeDono, 'Gabriel');
    await expect(terceiro.addFriend(codeDono)).rejects.toMatchObject({ kind: 'convite' });
    await expect(dono.addFriend(novo)).rejects.toMatchObject({ kind: 'proprio' });
    expect(await dono.listFriends()).toHaveLength(1);
    expect(await terceiro.addFriend(novo)).toBe('Gabriel');
    expect(await terceiro.addFriend(novo)).toBe('Gabriel'); // repetir não quebra
    codeDono = novo;
    const b = writeBatch(dono.db); // convite extra sem ser o do cadastro
    b.set(doc(dono.db, 'invites', newCode()), { uid: uid(dono), name: 'x' });
    await denied(b.commit());
    await denied(updateDoc(doc(dono.db, 'members', uid(dono)), { via: 'x' }));
  });
  it('desfazer amizade esconde o cartão dos dois', async () => {
    await terceiro.removeFriend(uid(dono));
    await denied(getDoc(doc(dono.db, 'profiles', uid(terceiro))));
    await denied(getDoc(doc(terceiro.db, 'profiles', uid(dono))));
  });
  it('apagar a conta apaga tudo da pessoa', async () => {
    await amigo.putSave('0', null, info(), new Uint8Array([1]));
    const id = uid(amigo);
    await expect(amigo.deleteAccount('errada')).rejects.toBeTruthy();
    await amigo.deleteAccount('segredo123');
    expect(await dono.listFriends()).toHaveLength(0);
    const admin = (path: string) => fetch(`http://127.0.0.1:8080/v1/projects/demo-torcedor/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } }).then((r) => r.status);
    expect(await Promise.all([admin(`members/${id}`), admin(`profiles/${id}`), admin(`invites/${codeAmigo}`), admin(`users/${id}/saves/0`), admin(`users/${id}/saves/0/parts/0`)])).toEqual([404, 404, 404, 404, 404]);
    await expect(amigo.signIn('p1@exemplo.com', 'segredo123')).rejects.toBeTruthy();
  });
});
