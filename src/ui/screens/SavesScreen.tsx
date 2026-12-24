import { useState } from 'react';
import { ArrowLeft, Copy, History, Download, FolderOpen, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useGame, importSave, restoreSlot, startNewSlot, switchSlot, BLOCKED_MSG } from '../../store/gameStore';
import { MAX_SLOTS, activeSlotId, deleteSlot, duplicateSlot, hasBackup, listSlots, packText, readSlot, renameSlot, restoreBackup, savesBlocked, storageUsage, useSlotsUI, type SlotMeta } from '../../store/saves';
import { OnlineButton } from '../components/OnlineHost';
import { DeviceHealthButton } from '../components/DeviceHealth';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Crest } from '../components/ui';
import { Logo, Wordmark } from '../brand';

/** Tela "Meus jogos": vários saves separados (continuar, novo, renomear, duplicar, excluir, exportar/importar). */
export function SavesScreen() {
  useSlotsUI((s) => s.version);
  const setOpen = useSlotsUI((s) => s.setOpen);
  const setCreating = useSlotsUI((s) => s.setCreating);
  const inGame = useGame((s) => !!s.game);
  const toast = useGame((s) => s.toast);
  const slots = listSlots();
  const active = inGame ? activeSlotId() : null;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [del, setDel] = useState<string | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const usage = storageUsage();
  const [text, setText] = useState('');
  const full = slots.length >= MAX_SLOTS;

  const open = async (id: string) => {
    if (id === active) { setOpen(false); return; }
    if (await switchSlot(id)) setOpen(false); else toast(savesBlocked() ? BLOCKED_MSG : 'Esse save está inválido ou de versão antiga.', false);
  };
  const create = () => { startNewSlot(); setCreating(true); setOpen(false); };
  const remove = (id: string) => {
    const wasActive = id === activeSlotId();
    deleteSlot(id);
    setDel(null);
    if (wasActive) { useGame.getState().setGame(null); setCreating(false); setOpen(false); }
  };
  const download = async (s: SlotMeta) => {
    const raw = await readSlot(s.id);
    if (!raw) { toast(savesBlocked() ? BLOCKED_MSG : 'Não consegui ler esse save.', false); return; }
    const a = document.createElement('a');
    // arquivo comprimido (~10x menor); a importação aceita este formato e o JSON antigo
    a.href = URL.createObjectURL(new Blob([packText(raw)], { type: 'text/plain' }));
    a.download = `minha-vida-meu-futebol-${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vmf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const restore = async (s: SlotMeta) => {
    const wasActive = s.id === active;
    if (!await (wasActive ? restoreSlot(s.id) : restoreBackup(s.id))) { toast('Não deu pra restaurar o backup.', false); return; }
    setRestoring(null);
    toast(wasActive ? 'Backup restaurado.' : 'Backup restaurado. Abra o save para continuar.');
  };
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const txt = await file.text();
      if (await importSave(txt)) { setOpen(false); toast('Save importado em novo slot!'); } else toast('Arquivo inválido, de versão antiga ou sem espaço.', false);
    } catch { toast('Não consegui ler o arquivo.', false); }
  };

  return (
    <div className="creation saves">
      <header className="creation-head">
        <Logo size={64} />
        <Wordmark size="lg" />
        <h1 style={{ margin: 0, fontSize: 20 }}>Meus jogos</h1>
        <p className="muted small" style={{ margin: 0 }}>{slots.length}/{MAX_SLOTS} saves. O jogo salva sozinho no save aberto.</p>
      </header>
      <div className="stack">
        {savesBlocked() && <p className="card warn" role="alert">{BLOCKED_MSG}</p>}
        {inGame && <button className="btn" onClick={() => setOpen(false)}><ArrowLeft size={16} /> Voltar ao jogo</button>}
        {slots.map((s) => {
          const club = clubById(s.clubId);
          const isActive = s.id === active;
          return (
            <div key={s.id} className={`card save-slot${isActive ? ' on' : ''}`}>
              <div className="row" style={{ gap: 12 }}>
                <Crest clubId={s.clubId} size={44} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  {renaming === s.id ? (
                    <form className="row" onSubmit={(e) => { e.preventDefault(); renameSlot(s.id, name); setRenaming(null); }}>
                      <input className="input" autoFocus maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
                      <button className="btn primary" type="submit">OK</button>
                    </form>
                  ) : (
                    <b className="save-name">{s.name}{isActive && <span className="tag" style={{ marginLeft: 8 }}>aberto</span>}</b>
                  )}
                  <div className="small muted">{s.player} • {club.name}</div>
                  <div className="tiny dim">
                    {fmtDate(s.now)} • {cityById(s.cityId)?.name ?? '—'} • {brl(s.balance)} • Temporada {s.season}
                  </div>
                  <div className="tiny dim">Jogado em {new Date(s.updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
                </div>
              </div>
              {del === s.id ? (
                <div className="row wrap mt">
                  <span className="small">Excluir "{s.name}" para sempre?</span>
                  <button className="btn danger" onClick={() => remove(s.id)}><Trash2 size={16} /> Excluir</button>
                  <button className="btn" onClick={() => setDel(null)}>Cancelar</button>
                </div>
              ) : restoring === s.id ? (
                <div className="row wrap mt">
                  <span className="small">Voltar ao backup de {s.backupAt ? new Date(s.backupAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}? O save atual vira o novo backup.</span>
                  <button className="btn primary" onClick={() => restore(s)}>Restaurar</button>
                  <button className="btn" onClick={() => setRestoring(null)}>Cancelar</button>
                </div>
              ) : (
                <div className="row wrap mt">
                  <button className="btn primary" onClick={() => open(s.id)}><FolderOpen size={16} /> {isActive ? 'Continuar' : 'Abrir'}</button>
                  <button className="btn" onClick={() => { setRenaming(s.id); setName(s.name); }}><Pencil size={16} /> Renomear</button>
                  <button className="btn" disabled={full} onClick={async () => { if (!await duplicateSlot(s.id)) toast('Não deu pra duplicar (limite ou armazenamento cheio).', false); }}><Copy size={16} /> Duplicar</button>
                  <button className="btn" onClick={() => download(s)}><Download size={16} /> Exportar</button>
                  {hasBackup(s.id) && <button className="btn" onClick={() => setRestoring(s.id)}><History size={16} /> Backup</button>}
                  <button className="btn danger" onClick={() => setDel(s.id)}><Trash2 size={16} /></button>
                </div>
              )}
            </div>
          );
        })}
        <button className="btn primary" disabled={full} onClick={create}><Plus size={16} /> Novo jogo</button>
        <OnlineButton label="Online: amigos e jogos na nuvem" />
        {usage.pct >= 80 && <p className="tiny warn">💾 Armazenamento em {usage.pct}%: exporte e apague saves antigos.</p>}
        <DeviceHealthButton />
        {full && <p className="tiny warn">Limite de {MAX_SLOTS} saves: exclua um para criar outro.</p>}
        <details className="card flat">
          <summary className="small muted" style={{ cursor: 'pointer' }}>Importar save exportado</summary>
          <label className="btn mt" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <Upload size={16} /> Escolher arquivo (.vmf ou .json)
            <input type="file" accept=".vmf,.json,.txt,text/plain,application/json" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <p className="tiny dim">Ou cole o texto:</p>
          <textarea className="input mt" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Cole aqui o texto do save" />
          <button className="btn mt" onClick={async () => { if (await importSave(text)) { setText(''); setOpen(false); toast('Save importado em novo slot!'); } else toast('Save inválido ou sem espaço.', false); }}><Upload size={16} /> Importar</button>
        </details>
      </div>
    </div>
  );
}
