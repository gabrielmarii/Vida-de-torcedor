import { useEffect, useState, type FormEvent } from 'react';
import { CloudDownload, CloudUpload, Copy, LogOut, RefreshCw, Share2, Swords, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { CLUBS, SERIE_B_CLUBS, clubById } from '../../data/clubs';
import { RANKINGS, type FanStats } from '../../engine/fanCard';
import { fmtDate } from '../../engine/time';
import {
  addFriend, changeCode, deleteAccount, deleteCloudSave, downloadSave, join, linkOf, refresh, removeFriend, setAuto,
  showThisGame, signIn, signOut, signUp, startOnline, uploadSlot, useOnline,
} from '../../online/online';
import type { Friend, Profile } from '../../online/backend';
import { challenge, myClub, useDuel } from '../../online/duels';
import { duelRecord } from '../../engine/duelLife';
import { useGame } from '../../store/gameStore';
import { activeSlotId, listSlots, useSlotsUI } from '../../store/saves';
import { Card, Crest, Tabs } from '../components/ui';
import './online.css';

const APK = 'https://github.com/gabrielmarii/Vida-de-torcedor/releases/latest/download/minha-vida-meu-futebol.apk';
const showCode = (c: string) => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : '…');
const when = (t: number) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Conta, ranking entre amigos e jogos na nuvem. */
export function OnlinePanel() {
  const status = useOnline((s) => s.status);
  const error = useOnline((s) => s.error);
  useEffect(() => { void startOnline(); void refresh(); }, []);
  return (
    <div className="stack online">
      {error && <p className="card warn small" role="alert">{error}</p>}
      {(status === 'fechado' || status === 'abrindo') && <p className="muted">Conectando…</p>}
      {status === 'erro' && <button className="btn primary" onClick={() => void startOnline()}><RefreshCw size={16} /> Tentar de novo</button>}
      {status === 'entrar' && <Login />}
      {status === 'convite' && <Join />}
      {status === 'dentro' && <Inside />}
    </div>
  );
}

const gameName = () => useGame.getState().game?.character.firstName ?? '';
function InviteFields({ name, setName, code, setCode }: { name: string; setName: (v: string) => void; code: string; setCode: (v: string) => void }) {
  return (
    <>
      <div className="field"><label htmlFor="on-code">Código do convite</label><input id="on-code" className="input code-input" required maxLength={12} autoCapitalize="characters" autoComplete="off" placeholder="ABCD-2345" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></div>
      <div className="field"><label htmlFor="on-name">Como os amigos te chamam</label><input id="on-name" className="input" required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></div>
    </>
  );
}

function Login() {
  const busy = useOnline((s) => s.busy);
  const [create, setCreate] = useState(false);
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [name, setName] = useState(gameName);
  const [code, setCode] = useState('');
  const [forgot, setForgot] = useState(false);
  const submit = (e: FormEvent) => { e.preventDefault(); void (create ? signUp(name, email, pass, code) : signIn(email, pass)); };
  return (
    <Card title={create ? 'Criar conta' : 'Entrar'} icon={<span>🌐</span>}>
      <form className="stack" onSubmit={submit}>
        <p className="small muted" style={{ margin: 0 }}>{create ? 'Só entra quem foi convidado. Peça o código a um amigo que já joga.' : 'Guarde seus jogos na nuvem, compare sua vida de torcedor e desafie os amigos ao vivo. É opcional: sem conta, o jogo continua igual.'}</p>
        {create && <InviteFields {...{ name, setName, code, setCode }} />}
        <div className="field"><label htmlFor="on-mail">E-mail</label><input id="on-mail" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="on-pass">Senha</label><input id="on-pass" className="input" type="password" autoComplete={create ? 'new-password' : 'current-password'} minLength={6} required value={pass} onChange={(e) => setPass(e.target.value)} /></div>
        {create && <p className="tiny dim" style={{ margin: 0 }}>Pelo menos 6 caracteres. Anote: ainda não dá para trocar a senha por e-mail. Seu e-mail nunca aparece para os amigos.</p>}
        <button className="btn primary block" type="submit" disabled={busy}>{busy ? 'Aguarde…' : create ? 'Criar conta' : 'Entrar'}</button>
        <button className="btn block" type="button" onClick={() => { setCreate(!create); useOnline.setState({ error: '' }); }}>{create ? 'Já tenho conta' : 'Criar uma conta'}</button>
        {!create && <button className="btn ghost block" type="button" aria-expanded={forgot} onClick={() => setForgot(!forgot)}>Esqueci a senha</button>}
        {!create && forgot && <p className="small muted" style={{ margin: 0 }}>Os jogos deste aparelho continuam em Meus jogos. Para voltar ao Online, peça um convite a um amigo e crie outra conta, com outro e-mail.</p>}
      </form>
    </Card>
  );
}

/** Conta criada que ainda não entrou no grupo. */
function Join() {
  const { busy, email } = useOnline();
  const [name, setName] = useState(gameName);
  const [code, setCode] = useState('');
  return (
    <Card title="Falta o convite" icon={<span>🎟️</span>}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void join(name, code); }}>
        <InviteFields {...{ name, setName, code, setCode }} />
        <button className="btn primary block" type="submit" disabled={busy || !name.trim()}>{busy ? 'Aguarde…' : 'Entrar'}</button>
        <button className="btn ghost block" type="button" disabled={busy} onClick={() => void signOut()}>Sair de {email}</button>
      </form>
    </Card>
  );
}

type Tab = 'ranking' | 'amigos' | 'nuvem' | 'conta';
function Inside() {
  const [tab, setTab] = useState<Tab>(useGame.getState().game ? 'ranking' : 'nuvem');
  return (
    <>
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: 'ranking', label: 'Ranking' }, { id: 'amigos', label: 'Amigos' }, { id: 'nuvem', label: 'Nuvem' }, { id: 'conta', label: 'Conta' }]} />
      {tab === 'ranking' && <Ranking onInvite={() => setTab('amigos')} />}
      {tab === 'amigos' && <Friends />}
      {tab === 'nuvem' && <CloudSaves />}
      {tab === 'conta' && <Account />}
    </>
  );
}

function Ranking({ onInvite }: { onInvite: () => void }) {
  const { friends, profile, busy } = useOnline();
  const inGame = useGame((s) => !!s.game);
  const [by, setBy] = useState<keyof FanStats>('jogos');
  const [perSeason, setPerSeason] = useState(false);
  if (!friends) return <p className="muted">Carregando o ranking…</p>;
  const rank = RANKINGS.find((r) => r.id === by)!;
  // quem está há mais tempo no jogo acumula mais: "por temporada" deixa a comparação justa
  const score = (p: Profile) => (p.stats[by] ?? 0) / (perSeason ? Math.max(1, p.stats.temporadas ?? 0) : 1);
  const rows = [...(profile ? [{ uid: 'eu', p: profile }] : []), ...friends.flatMap((f) => (f.profile ? [{ uid: f.uid, p: f.profile }] : []))]
    .filter((r) => r.p.gameId).sort((a, b) => score(b.p) - score(a.p));
  const id = activeSlotId();
  const gameId = id ? linkOf(id)?.gameId ?? id : null;
  return (
    <div className="stack">
      <div className="card online-pick">
      <div className="online-chips" role="group" aria-label="O que comparar">
        {RANKINGS.map((r) => <button key={r.id} className={`chip ${by === r.id ? 'on' : ''}`} aria-pressed={by === r.id} onClick={() => setBy(r.id)}>{r.label}</button>)}
      </div>
      <label className="row small"><input type="checkbox" checked={perSeason} onChange={(e) => setPerSeason(e.target.checked)} /> Média por temporada (mais justo para quem começou agora)</label>
      </div>
      <ol className="online-rank">
        {rows.map((r) => {
          const place = rows.findIndex((x) => score(x.p) === score(r.p)) + 1;
          return (
            <li key={r.uid} className={r.uid === 'eu' ? 'me' : ''}>
              <b className="place">{place}º</b>
              <Crest clubId={r.p.clubId} size={34} />
              <div className="who"><b>{r.p.name}{r.uid === 'eu' && ' (você)'}</b><span className="tiny dim">Temporada {r.p.season} · {(r.p.stats.temporadas ?? 0) === 1 ? '1 completa' : `${r.p.stats.temporadas ?? 0} completas`}</span></div>
              <div className="val"><b>{score(r.p).toLocaleString('pt-BR', { maximumFractionDigits: perSeason ? 1 : 0 })}</b><span className="tiny dim">{rank.unit}</span></div>
            </li>
          );
        })}
      </ol>
      {!rows.length && <p className="muted small">Ninguém enviou um jogo ainda. Abra um jogo e ele aparece aqui.</p>}
      {!friends.length && <button className="btn primary" onClick={onInvite}><UserPlus size={16} /> Chamar amigos</button>}
      {inGame && profile?.gameId && profile.gameId !== gameId && (
        <div className="card flat small">Seus amigos estão vendo outro jogo seu. <button className="btn sm" disabled={busy} onClick={() => void showThisGame()}>Mostrar o jogo aberto</button></div>
      )}
      <button className="btn" onClick={() => void refresh()}><RefreshCw size={16} /> Atualizar</button>
    </div>
  );
}

interface Rival { uid: string; name: string; clubId: string }
/** Com que time ir para o duelo: o do coração já vem marcado. O amigo joga com o dele. */
function PickTeam({ rival, onBack, onSent }: { rival: Rival; onBack: () => void; onSent: () => void }) {
  const heart = myClub();
  const [club, setClub] = useState(heart);
  const busy = useDuel((s) => s.busy);
  const error = useDuel((s) => s.error);
  const own = [...CLUBS, ...SERIE_B_CLUBS].some((c) => c.id === heart) || !heart ? [] : [clubById(heart)];
  const groups = [{ title: 'Seu time', clubs: own }, { title: 'Série A', clubs: CLUBS }, { title: 'Série B', clubs: SERIE_B_CLUBS }];
  return (
    <Card title="Escolha seu time" icon={<Swords size={20} />}>
      <div className="stack">
        <p className="small muted" style={{ margin: 0 }}>{rival.name} joga com o {clubById(rival.clubId).name}.</p>
        {groups.map((g) => g.clubs.length > 0 && (
          <div key={g.title} role="group" aria-label={g.title}>
            <div className="tiny muted bold">{g.title}</div>
            <div className="club-pick">
              {g.clubs.map((c) => <button key={c.id} className={club === c.id ? 'on' : ''} aria-pressed={club === c.id} onClick={() => setClub(c.id)}><Crest clubId={c.id} size={44} />{c.name}</button>)}
            </div>
          </div>
        ))}
        {error && <p className="small warn" role="alert" style={{ margin: 0 }}>{error}</p>}
        <div className="online-pick-go">
          <button className="btn" onClick={onBack}>Voltar</button>
          <button className="btn primary grow" disabled={busy || !club} onClick={async () => { if (await challenge(rival.uid, rival.clubId, club)) onSent(); }}>{club && <Crest clubId={club} size={22} />} Chamar {rival.name}</button>
        </div>
      </div>
    </Card>
  );
}

function Friends() {
  const { friends, code, busy } = useOnline();
  const toast = useGame((s) => s.toast);
  const [other, setOther] = useState('');
  const [drop, setDrop] = useState<Friend | null>(null);
  const [view, setView] = useState<string | null>(null);
  const game = useGame((s) => s.game);
  const duelBusy = useDuel((s) => s.busy);
  const close = useOnline((s) => s.setOpen);
  const [rival, setRival] = useState<Rival | null>(null);
  const text = `Joga comigo no Minha Vida, Meu Futebol!\n1. Baixe: ${APK}\n2. Crie seu torcedor e abra Perfil > Jogo > Online\n3. Toque em Criar uma conta e use meu código: ${showCode(code)}`;
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast('Convite copiado. Cole na conversa com seu amigo.'); } catch { toast(`Não consegui copiar. Seu código é ${showCode(code)}.`, false); } };
  const share = async () => { try { await navigator.share({ text }); } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) await copy(); } };
  if (rival) return <PickTeam rival={rival} onBack={() => setRival(null)} onSent={() => { setRival(null); close(false); }} />;
  return (
    <div className="stack">
      <Card title="Seu convite" icon={<span>🎟️</span>}>
        <p className="online-code">{showCode(code)}</p>
        <p className="small muted">Mande só para quem você conhece. Quem usa entra no grupo e já vira seu amigo.</p>
        <div className="row wrap">
          {'share' in navigator && <button className="btn primary" onClick={() => void share()}><Share2 size={16} /> Enviar convite</button>}
          <button className={`btn ${'share' in navigator ? '' : 'primary'}`} onClick={() => void copy()}><Copy size={16} /> Copiar convite</button>
          <button className="btn" disabled={busy} onClick={async () => { if (await changeCode()) toast('Código novo criado. O antigo não vale mais.'); }}><RefreshCw size={16} /> Trocar código</button>
        </div>
      </Card>
      <Card title="Adicionar amigo" icon={<UserPlus size={20} />}>
        <form className="row wrap" onSubmit={async (e) => { e.preventDefault(); if (await addFriend(other)) setOther(''); }}>
          <input className="input code-input grow" aria-label="Código do amigo" placeholder="Código do amigo" required maxLength={12} autoCapitalize="characters" autoComplete="off" value={other} onChange={(e) => setOther(e.target.value.toUpperCase())} />
          <button className="btn primary" type="submit" disabled={busy}>Adicionar</button>
        </form>
      </Card>
      {friends?.map((f) => {
        const p = f.profile;
        const rec = game ? duelRecord(game, f.uid) : null;
        return (
          <div key={f.uid} className="card">
            <div className="row">
              {p?.clubId ? <Crest clubId={p.clubId} size={40} /> : <span aria-hidden>🙂</span>}
              <div className="grow">
                <b>{p?.name ?? 'Amigo'}</b>
                <div className="tiny dim">{p?.gameId ? `${clubById(p.clubId).name} · está em ${fmtDate(p.gameNow)} · atualizado em ${when(p.at)}` : 'Ainda não enviou um jogo'}</div>
                {rec && rec.V + rec.E + rec.D > 0 && <div className="tiny">⚔️ Duelos: {rec.V}V {rec.E}E {rec.D}D</div>}
              </div>
            </div>
            {view === f.uid && p && (
              <dl className="online-stats">{RANKINGS.map((r) => <div key={r.id}><dt>{r.label}</dt><dd>{(p.stats[r.id] ?? 0).toLocaleString('pt-BR')}</dd></div>)}</dl>
            )}
            {drop?.uid === f.uid ? (
              <div className="row wrap mt">
                <span className="small">Desfazer a amizade? Vocês param de se ver no ranking, e seu código muda.</span>
                <button className="btn danger" disabled={busy} onClick={async () => { if (await removeFriend(f.uid)) setDrop(null); }}>Desfazer</button>
                <button className="btn" onClick={() => setDrop(null)}>Cancelar</button>
              </div>
            ) : (
              <div className="row wrap mt">
                {p?.clubId && <button className="btn primary" disabled={busy || duelBusy} onClick={() => setRival({ uid: f.uid, name: p.name, clubId: p.clubId })}><Swords size={16} /> Duelo ao vivo</button>}
                {p?.gameId && <button className="btn" aria-expanded={view === f.uid} onClick={() => setView(view === f.uid ? null : f.uid)}>{view === f.uid ? 'Fechar' : 'Ver números'}</button>}
                <button className="btn" onClick={() => setDrop(f)}><UserMinus size={16} /> Desfazer amizade</button>
              </div>
            )}
          </div>
        );
      })}
      {friends && !friends.length && <p className="muted small">Você ainda não tem amigos aqui. Mande seu convite.</p>}
    </div>
  );
}

function CloudSaves() {
  const { saves, busy, auto } = useOnline();
  useSlotsUI((s) => s.version);
  const close = useOnline((s) => s.setOpen);
  const [del, setDel] = useState<string | null>(null);
  const slots = listSlots();
  const active = useGame((s) => !!s.game) ? activeSlotId() : null;
  const here = new Map(slots.flatMap((s) => { const l = linkOf(s.id); return l && !l.off ? [[l.gameId, { slot: s, link: l }] as const] : []; }));
  const pending = slots.filter((s) => !saves?.some((c) => here.get(c.gameId)?.slot.id === s.id));
  return (
    <div className="stack">
      <label className="card row small"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Enviar o jogo aberto sozinho (a cada 10 minutos e ao sair)</label>
      {!saves && <p className="muted">Carregando…</p>}
      {saves?.map((c) => {
        const mine = here.get(c.gameId);
        const newer = mine && c.rev > mine.link.rev;
        const changed = mine && !newer && (mine.slot.seq ?? 0) !== mine.link.seq;
        return (
          <div key={c.slot} className="card">
            <div className="row">
              <Crest clubId={c.clubId} size={40} />
              <div className="grow">
                <b>{c.name}</b>
                <div className="small muted">{c.player} · Temporada {c.season}</div>
                <div className="tiny dim">Está em {fmtDate(c.gameNow)} · enviado em {when(c.at)} ({c.device})</div>
                <div className={`tiny ${newer ? 'warn' : 'dim'}`}>{newer ? 'A nuvem está mais nova que este aparelho' : changed ? 'Este aparelho tem mudanças para enviar' : mine ? 'Igual neste aparelho' : 'Só na nuvem'}</div>
              </div>
            </div>
            {del === c.slot ? (
              <div className="row wrap mt">
                <span className="small">Apagar da nuvem? {mine ? 'O jogo deste aparelho continua.' : 'Ele não está neste aparelho e vai sumir para sempre.'}</span>
                <button className="btn danger" disabled={busy} onClick={async () => { if (await deleteCloudSave(c)) setDel(null); }}>Apagar</button>
                <button className="btn" onClick={() => setDel(null)}>Cancelar</button>
              </div>
            ) : (
              <div className="row wrap mt">
                {changed && <button className="btn primary" disabled={busy} onClick={() => void uploadSlot(mine.slot.id)}><CloudUpload size={16} /> Enviar agora</button>}
                {(!mine || newer) && <button className="btn primary" disabled={busy} onClick={async () => { if (await downloadSave(c)) { close(false); useSlotsUI.getState().setOpen(false); } }}><CloudDownload size={16} /> Baixar e abrir</button>}
                <button className="btn danger" disabled={busy} aria-label={`Apagar ${c.name} da nuvem`} onClick={() => setDel(c.slot)}><Trash2 size={16} /></button>
              </div>
            )}
          </div>
        );
      })}
      {saves && pending.length > 0 && (
        <Card title="Só neste aparelho" icon={<span>📱</span>}>
          <div className="stack">
            {pending.map((s) => (
              <div key={s.id} className="row">
                <Crest clubId={s.clubId} size={30} />
                <div className="grow small"><b>{s.name}</b>{s.id === active && ' (aberto)'}<div className="tiny dim">{s.player} · Temporada {s.season}</div></div>
                <button className="btn sm" disabled={busy} onClick={() => void uploadSlot(s.id)}><CloudUpload size={14} /> Enviar</button>
              </div>
            ))}
          </div>
        </Card>
      )}
      {saves && !saves.length && !pending.length && <p className="muted small">Nenhum jogo na nuvem ainda.</p>}
    </div>
  );
}

function Account() {
  const { email, profile, busy } = useOnline();
  const toast = useGame((s) => s.toast);
  const [del, setDel] = useState(false);
  const [pass, setPass] = useState('');
  return (
    <Card title={profile?.name ?? 'Sua conta'} icon={<span>🙂</span>}>
      <div className="stack">
        <p className="small muted" style={{ margin: 0 }}>{email}</p>
        <p className="small" style={{ margin: 0 }}>Seus amigos veem: seu apelido, clube, cidade e data do jogo, e os números do ranking. Não veem seu e-mail nem seus jogos salvos.</p>
        <button className="btn" disabled={busy} onClick={() => void signOut()}><LogOut size={16} /> Sair da conta</button>
        {del ? (
          <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await deleteAccount(pass)) toast('Conta apagada. Os jogos deste aparelho continuam aqui.'); }}>
            <p className="small warn" style={{ margin: 0 }}>Apaga para sempre sua conta, seus jogos na nuvem e suas amizades. Os jogos deste aparelho continuam. Para voltar, você precisa de um convite.</p>
            <input className="input" type="password" aria-label="Sua senha" placeholder="Sua senha" autoComplete="current-password" required value={pass} onChange={(e) => setPass(e.target.value)} />
            <div className="row wrap"><button className="btn danger" type="submit" disabled={busy}>Apagar minha conta</button><button className="btn" type="button" onClick={() => setDel(false)}>Cancelar</button></div>
          </form>
        ) : <button className="btn danger" onClick={() => setDel(true)}><Trash2 size={16} /> Apagar conta</button>}
      </div>
    </Card>
  );
}
