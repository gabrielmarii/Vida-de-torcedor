import { useState } from 'react';
import { ArrowLeft, Copy, Download, FolderOpen, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useGame, importSave, startNewSlot, switchSlot } from '../../store/gameStore';
import { MAX_SLOTS, activeSlotId, deleteSlot, duplicateSlot, listSlots, readSlot, renameSlot, useSlotsUI, type SlotMeta } from '../../store/saves';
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
  const [text, setText] = useState('');
  const full = slots.length >= MAX_SLOTS;

  const open = (id: string) => {
    if (id === active) { setOpen(false); return; }
    if (switchSlot(id)) setOpen(false); else toast('Esse save está inválido ou de versão antiga.', false);
  };
  const create = () => { startNewSlot(); setCreating(true); setOpen(false); };
  const remove = (id: string) => {
    const wasActive = id === activeSlotId();
    deleteSlot(id);
    setDel(null);
    if (wasActive) { useGame.getState().setGame(null); setCreating(false); setOpen(false); }
  };
  const download = (s: SlotMeta) => {
    const raw = readSlot(s.id);
    if (!raw) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    a.download = `minha-vida-meu-futebol-${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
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
              ) : (
                <div className="row wrap mt">
                  <button className="btn primary" onClick={() => open(s.id)}><FolderOpen size={16} /> {isActive ? 'Continuar' : 'Abrir'}</button>
                  <button className="btn" onClick={() => { setRenaming(s.id); setName(s.name); }}><Pencil size={16} /> Renomear</button>
                  <button className="btn" disabled={full} onClick={() => { if (!duplicateSlot(s.id)) toast('Não deu pra duplicar (limite ou armazenamento cheio).', false); }}><Copy size={16} /> Duplicar</button>
                  <button className="btn" onClick={() => download(s)}><Download size={16} /> Exportar</button>
                  <button className="btn danger" onClick={() => setDel(s.id)}><Trash2 size={16} /></button>
                </div>
              )}
            </div>
          );
        })}
        <button className="btn primary" disabled={full} onClick={create}><Plus size={16} /> Novo jogo</button>
        {full && <p className="tiny warn">Limite de {MAX_SLOTS} saves: exclua um para criar outro.</p>}
        <details className="card flat">
          <summary className="small muted" style={{ cursor: 'pointer' }}>Importar save exportado</summary>
          <textarea className="input mt" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Cole aqui o texto do save" />
          <button className="btn mt" onClick={() => { if (importSave(text)) { setText(''); setOpen(false); toast('Save importado em novo slot!'); } else toast('Save inválido ou sem espaço.', false); }}><Upload size={16} /> Importar</button>
        </details>
      </div>
    </div>
  );
}
