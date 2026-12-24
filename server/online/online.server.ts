import { execFileSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { createBackend, type Backend, type CloudSaveInfo } from '../../src/online/backend';

const cfg = { url: 'http://127.0.0.1:54321', key: process.env.ONLINE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH' };
const sql = (q: string) => execFileSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-qAtc', q], { encoding: 'utf8' }).trim();
const client = (name: string) => createBackend(cfg, { memory: true, name });
const info = (over: Partial<CloudSaveInfo> = {}): CloudSaveInfo => ({ name: 'Jogo 1', player: 'Zé', clubId: 'cor', cityId: 'itapetininga', season: 2026, gameNow: 1, balance: 10, device: 'Celular', gameId: 'g1', ...over });
const card = { name: 'Beto', clubId: 'pal', cityId: 'sp', season: 2027, gameNow: 5, gameId: 'g', stats: { jogos: 3 } };
const denied = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: '42501' });
const refused = (p: Promise<unknown>, kind: string) => expect(p).rejects.toMatchObject({ kind });
const id = (n: number) => sql(`select id from auth.users where email = 'p${n}@exemplo.com'`);
const names = async (b: Backend) => (await b.listFriends()).map((f) => f.profile?.name).sort();

const FIRST = 'ABCD2345';
const PASS = 'segredo123';
const [dono, amigo, terceiro, fora, anonimo] = ['dono', 'amigo', 'terceiro', 'fora', 'anonimo'].map(client);
let codeDono = '', codeAmigo = '';

beforeAll(() => { sql(`delete from auth.users; delete from jogo.convite_inicial; insert into jogo.convite_inicial values ('${FIRST}')`); });

describe('entrada só com convite', () => {
  it('sem convite que vale, nem a conta é criada', async () => {
    await refused(fora.signUp('p3@exemplo.com', PASS, 'AAAA-AAAA'), 'convite');
    expect(id(3)).toBe('');
  });
  it('o convite inicial vale uma vez só e abre o grupo', async () => {
    await dono.signUp('p0@exemplo.com', PASS, 'abcd-2345');
    await fora.signUp('p3@exemplo.com', PASS, FIRST); // os dois correram; só um entra
    expect(await dono.membership()).toBeNull();
    codeDono = await dono.join('Gabriel', FIRST);
    expect(codeDono).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(await dono.membership()).toBe(codeDono);
    await refused(fora.join('Espertinho', FIRST), 'convite');
    expect(await fora.membership()).toBeNull();
  });
  it('convite de amigo entra, já vira amizade, e repetir não quebra', async () => {
    await amigo.signUp(' p1@exemplo.com ', PASS, codeDono);
    codeAmigo = await amigo.join('Beto', codeDono.toLowerCase());
    expect(await amigo.join('Beto', codeDono)).toBe(codeAmigo);
    expect([await names(dono), await names(amigo)]).toEqual([['Beto'], ['Gabriel']]);
  });
  it('e-mail repetido, senha fraca e senha errada têm erro próprio', async () => {
    await expect(client('x').signUp('p1@exemplo.com', PASS, codeDono)).rejects.toMatchObject({ code: 'email_exists' });
    await expect(client('x').signUp('p9@exemplo.com', '123', codeDono)).rejects.toMatchObject({ code: 'weak_password' });
    await expect(client('x').signIn('p1@exemplo.com', 'errada')).rejects.toMatchObject({ code: 'invalid_credentials' });
  });
  it('conta criada direto na API, sem passar pelo convite, não consegue entrar', async () => {
    const h = { apikey: cfg.key, 'Content-Type': 'application/json' };
    await fetch(`${cfg.url}/auth/v1/signup`, { method: 'POST', headers: h, body: JSON.stringify({ email: 'p8@exemplo.com', password: PASS }) });
    await expect(client('x').signIn('p8@exemplo.com', PASS)).rejects.toBeTruthy();
  });
  it('quem não entrou no grupo, ou nem tem conta, não faz nada', async () => {
    for (const b of [fora, anonimo]) {
      await denied(b.putSave('0', null, info(), new Uint8Array([1])));
      await denied(b.publish(card));
      await denied(b.listFriends());
      await denied(b.addFriend(codeDono));
      await denied(b.myDuels());
      await denied(b.call('convite_vale', { codigo: codeDono }));
    }
    await denied(anonimo.membership());
  });
  it('as tabelas não aparecem na API e os ajudantes internos não são chamáveis', async () => {
    const h = (schema: string) => ({ apikey: cfg.key, 'Accept-Profile': schema });
    for (const [t, s] of [['membros', 'public'], ['membros', 'jogo'], ['saves', 'jogo']]) expect((await fetch(`${cfg.url}/rest/v1/${t}`, { headers: h(s) })).status).toBeGreaterThanOrEqual(400);
    await expect(dono.call('cartao', { quem: id(1) })).rejects.toBeTruthy();
    expect(sql(`select count(*) from information_schema.role_table_grants where table_schema = 'jogo' and grantee in ('anon', 'authenticated')`)).toBe('0');
    expect(sql(`select string_agg(p.proname, ',') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'jogo'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')`)).toBe('');
  });
});

describe('cada um só vê o que é seu ou dos amigos', () => {
  beforeAll(async () => { await terceiro.signUp('p2@exemplo.com', PASS, codeAmigo); await terceiro.join('Caio', codeAmigo); }); // amigo do amigo
  it('amigo de amigo não aparece', async () => {
    expect([await names(dono), await names(amigo), await names(terceiro)]).toEqual([['Beto'], ['Caio', 'Gabriel'], ['Beto']]);
  });
  it('cada um só enxerga os próprios jogos', async () => {
    await dono.putSave('0', null, info(), new Uint8Array([1, 2]));
    expect(await amigo.listSaves()).toEqual([]);
    await refused(amigo.getSave({ slot: '0', rev: 1, size: 2 }), 'conflito');
    await amigo.deleteSave({ slot: '0' });
    expect(await dono.listSaves()).toHaveLength(1);
  });
  it('cartão: guarda só números conhecidos e recusa texto enorme', async () => {
    await amigo.publish({ ...card, stats: { jogos: 3, xp: 'x' as unknown as number, ...({ senha: 5 }) } });
    const [p] = (await dono.listFriends()).map((f) => f.profile!);
    expect(p).toMatchObject({ name: 'Beto', clubId: 'pal', season: 2027, stats: { jogos: 3 } });
    expect(Object.keys(p.stats)).toEqual(['jogos']);
    expect(Math.abs(p.at - Date.now())).toBeLessThan(60_000);
    await expect(amigo.publish({ ...card, clubId: 'x'.repeat(41) })).rejects.toBeTruthy();
  });
});

describe('jogos na nuvem', () => {
  it('jogo grande volta igual', async () => {
    const big = new Uint8Array(2_000_000).map((_, i) => (i * 31) % 251);
    expect(await dono.putSave('1', null, info({ gameId: 'g2' }), big)).toBe(1);
    const save = (await dono.listSaves()).find((s) => s.slot === '1')!;
    expect(save).toMatchObject({ rev: 1, size: big.length, gameId: 'g2', player: 'Zé' });
    expect(Buffer.compare(await dono.getSave(save), big)).toBe(0);
  });
  it('aparelho atrasado não apaga o jogo mais novo', async () => {
    const old = (await dono.listSaves()).find((s) => s.slot === '0')!;
    expect(await dono.putSave('0', old, info(), new Uint8Array([9]))).toBe(2);
    await refused(dono.putSave('0', old, info(), new Uint8Array([3])), 'conflito');
    await refused(dono.putSave('0', null, info(), new Uint8Array([3])), 'conflito');
    await refused(dono.getSave(old), 'conflito');
    const cur = (await dono.listSaves()).find((s) => s.slot === '0')!;
    expect(await dono.getSave(cur)).toEqual(new Uint8Array([9]));
  });
  it('no máximo 10 lugares por pessoa e 3,6 MB por jogo', async () => {
    await expect(dono.putSave('10', null, info(), new Uint8Array([1]))).rejects.toBeTruthy();
    await refused(dono.putSave('2', null, info(), new Uint8Array(3_600_001)), 'grande');
  });
});

describe('duelo ao vivo', () => {
  const duel = (guest: string, seed = 7) => ({ guest, home: 'corinthians', away: 'palmeiras', seed, check: 4_000_000_000, ms: 240_000 });
  it('só entre amigos; o convite chega e aceitar marca a mesma hora para os dois', async () => {
    await denied(dono.createDuel(duel(id(2)))); // Caio é amigo do Beto, não do Gabriel
    const row = await dono.createDuel(duel(id(1)));
    expect(row).toMatchObject({ host: id(0), guest: id(1), hostName: 'Gabriel', guestName: 'Beto', home: 'corinthians', seed: 7, check: 4_000_000_000, status: 'convite', startAt: null });
    expect((await amigo.myDuels()).map((d) => d.id)).toEqual([row.id]);
    expect(await terceiro.myDuels()).toEqual([]);
    await refused(dono.replyDuel(row.id, true), 'passou'); // quem chama não aceita por si
    await refused(terceiro.replyDuel(row.id, true), 'passou');
    await refused(amigo.sendAnswer(row.id, 'placar', { pick: 1, ms: 10 }), 'passou'); // ainda não começou
    await amigo.replyDuel(row.id, true);
    const now = await dono.serverNow();
    const [a] = await dono.myDuels(), [b] = await amigo.myDuels();
    expect(a).toEqual(b);
    expect(a.status).toBe('marcado');
    expect(a.startAt! - now).toBeGreaterThan(5_000);
    expect(a.startAt! - now).toBeLessThanOrEqual(8_000);
  });
  it('a primeira resposta vale, cada um só grava a sua e estranhos não veem', async () => {
    const [d] = await dono.myDuels();
    sql(`update jogo.duelos set inicio = now() - interval '5 seconds'`);
    await dono.sendAnswer(d.id, 'placar', { pick: 6, ms: 900 });
    await dono.sendAnswer(d.id, 'placar', { pick: 1, ms: 100 });
    await amigo.sendAnswer(d.id, 'placar', { pick: 2, ms: 50 });
    expect(await amigo.duelAnswers(d.id)).toEqual({ [id(0)]: { placar: { pick: 6, ms: 900 } }, [id(1)]: { placar: { pick: 2, ms: 50 } } });
    await denied(terceiro.duelAnswers(d.id));
    await refused(terceiro.sendAnswer(d.id, 'placar', { pick: 2, ms: 50 }), 'passou');
    sql(`update jogo.duelos set inicio = now() - interval '243 seconds'`);
    await refused(dono.sendAnswer(d.id, 'q1', { pick: 0, ms: 1 }), 'passou');
  });
  it('recusar, cancelar e vencer o prazo', async () => {
    const a = await dono.createDuel(duel(id(1), 8));
    await amigo.replyDuel(a.id, false);
    expect((await dono.myDuels())[0].status).toBe('recusado');
    const b = await dono.createDuel(duel(id(1), 9));
    await dono.cancelDuel(b.id);
    await refused(amigo.replyDuel(b.id, true), 'passou');
    const c = await dono.createDuel(duel(id(1), 10));
    sql(`update jogo.duelos set criado = now() - interval '3 minutes' where id = '${c.id}'`);
    await refused(amigo.replyDuel(c.id, true), 'passou');
  });
  it('se os dois se chamam na mesma hora, vira uma partida só', async () => {
    sql('delete from jogo.duelos');
    const [a, b] = await Promise.all([dono.createDuel(duel(id(1), 11)), amigo.createDuel({ ...duel(id(0), 12) })]);
    expect(a.id).toBe(b.id);
    expect((await dono.myDuels()).map((d) => d.status)).toEqual(['marcado']);
  });
});

describe('convite, amizade e conta', () => {
  it('trocar o código mata o antigo e mantém os amigos', async () => {
    const novo = await dono.changeCode();
    await refused(terceiro.addFriend(codeDono), 'convite');
    await refused(dono.addFriend(novo), 'proprio');
    expect(await names(dono)).toEqual(['Beto']);
    expect(await terceiro.addFriend(novo)).toBe('Gabriel');
    expect(await terceiro.addFriend(novo)).toBe('Gabriel'); // repetir não quebra
    codeDono = novo;
  });
  it('desfazer amizade vale para os dois e troca o código', async () => {
    const novo = await dono.removeFriend(id(2));
    expect([await names(dono), await names(terceiro)]).toEqual([['Beto'], ['Beto']]);
    await refused(terceiro.addFriend(codeDono), 'convite');
    expect(await dono.membership()).toBe(novo);
  });
  it('apagar a conta apaga tudo da pessoa', async () => {
    await amigo.putSave('0', null, info(), new Uint8Array([1]));
    const who = id(1);
    await expect(amigo.deleteAccount('errada')).rejects.toBeTruthy();
    expect(id(1)).toBe(who);
    await amigo.deleteAccount(PASS);
    expect(await names(dono)).toEqual([]);
    expect(sql(`select (select count(*) from auth.users where id = '${who}') + (select count(*) from jogo.membros where id = '${who}') + (select count(*) from jogo.cartoes where id = '${who}')
      + (select count(*) from jogo.saves where dono = '${who}') + (select count(*) from jogo.duelos where '${who}' in (de, para)) + (select count(*) from jogo.respostas where quem = '${who}')`)).toBe('0');
    await expect(amigo.signIn('p1@exemplo.com', PASS)).rejects.toMatchObject({ code: 'invalid_credentials' });
  });
});
