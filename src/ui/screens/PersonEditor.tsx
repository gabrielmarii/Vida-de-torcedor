import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { Trash2 } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { CLUBS, SERIE_B_CLUBS } from '../../data/clubs';
import { CITIES } from '../../data/cities';
import { TRAITS } from '../../data/names';
import { AVATAR_EMOJIS, EDITABLE_ROLES, genderForRole, roleLabel } from '../../engine/people';
import { addPerson, blankForm, editPerson, personForm, removePerson, type PersonForm } from '../../engine/social';
import { ageAt, dateParts, mk } from '../../engine/time';
import type { PersonRole } from '../../engine/types';
import { Modal, Notice, PersonAvatar } from '../components/ui';

const pad = (n: number) => String(n).padStart(2, '0');
const toInput = (t: number) => { const { y, m, d } = dateParts(t); return `${y}-${pad(m)}-${pad(d)}`; };

/**
 * Formulário para criar ou editar um amigo/parente: nome, apelido, relação,
 * time do coração, cidade, aniversário, "foto" (emoji) e jeito.
 * Sem `id` cria uma pessoa nova.
 */
export function PersonEditor({ id, initialRole, onClose, onSaved }: { id?: string; initialRole?: PersonRole; onClose: () => void; onSaved?: (id: string | null) => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const current = id ? g.people.find((p) => p.id === id) : undefined;
  const [f, setF] = useState<PersonForm>(() => (current ? personForm(g, current) : blankForm(g, initialRole)));
  const [confirmDel, setConfirmDel] = useState(false);
  const set = <K extends keyof PersonForm>(k: K, v: PersonForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const locked = current?.role === 'parceiro' || current?.role === 'filho';
  const roles: PersonRole[] = locked ? [current!.role] : EDITABLE_ROLES;
  const cities = useMemo(() => [...CITIES].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), []);
  const clubs = useMemo(() => [...CLUBS, ...SERIE_B_CLUBS].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), []);
  const traits = TRAITS.includes(f.trait) ? TRAITS : [f.trait, ...TRAITS];
  const gender = genderForRole(f.role, f.gender);
  const age = ageAt(f.birth, g.now);

  const save = () => {
    if (current) {
      if (run((s) => editPerson(s, current.id, f))) { onSaved?.(current.id); onClose(); }
      return;
    }
    let newId: string | undefined;
    if (run((s) => { const r = addPerson(s, f); newId = r.id; return r; })) { onSaved?.(newId ?? null); onClose(); }
  };
  const remove = () => {
    if (!current) return;
    if (run((s) => removePerson(s, current.id))) { onSaved?.(null); onClose(); }
  };

  return (
    <Modal title={current ? `Editar ${current.name}` : 'Adicionar amigo ou parente'} onClose={onClose}>
      <div className="stack">
        <div className="row">
          <PersonAvatar p={{ emoji: f.emoji, clubId: f.clubId }} size="lg" />
          <div className="grow tiny muted">
            {f.name.trim() || 'Nome'}{f.nickname.trim() ? ` • "${f.nickname.trim()}"` : ''}<br />
            {roleLabel(f.role, gender)} • {age} anos
          </div>
        </div>

        <div className="field">
          <label>Nome</label>
          <input className="input" value={f.name} maxLength={40} placeholder="Ex.: Ana Souza" onChange={(e) => set('name', e.target.value)} />
        </div>
        <div className="field">
          <label>Apelido (opcional)</label>
          <input className="input" value={f.nickname} maxLength={20} placeholder="Ex.: Tia Cida, Juninho, Vô" onChange={(e) => set('nickname', e.target.value)} />
          <Tip as="span" className="tiny dim">É assim que aparece no celular e nas conversas.</Tip>
        </div>

        <div className="grid g2">
          <div className="field">
            <label>Relação</label>
            <select className="input" value={f.role} disabled={locked} onChange={(e) => { const r = e.target.value as PersonRole; setF((x) => ({ ...x, role: r, gender: genderForRole(r, x.gender) })); }}>
              {roles.map((r) => <option key={r} value={r}>{roleLabel(r, gender)}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Gênero</label>
            <select className="input" value={gender} disabled={f.role === 'mae' || f.role === 'pai'} onChange={(e) => set('gender', e.target.value as 'm' | 'f')}>
              <option value="m">Masculino</option>
              <option value="f">Feminino</option>
            </select>
          </div>
        </div>
        {locked && <Tip as="span" className="tiny dim">Namoro, casamento e filhos mudam pelo próprio jogo, na aba Relacionamento.</Tip>}

        <div className="grid g2">
          <div className="field">
            <label>Time do coração</label>
            <select className="input" value={f.clubId} onChange={(e) => set('clubId', e.target.value)}>
              {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}{c.id === g.character.clubId ? ' (seu time)' : ''}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Mora em</label>
            <select className="input" value={f.cityId} onChange={(e) => set('cityId', e.target.value)}>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name} - {c.state}{c.id === g.character.homeCityId ? ' (sua cidade)' : ''}</option>)}
            </select>
          </div>
        </div>
        {f.cityId !== g.character.homeCityId && <Tip as="span" className="tiny dim">Para sair com quem mora em outra cidade, você precisa estar lá (aproveite as viagens de jogo!). Mensagens e ligações funcionam de qualquer lugar.</Tip>}

        <div className="grid g2">
          <div className="field">
            <label>Aniversário</label>
            <input className="input" type="date" value={toInput(f.birth)} min="1920-01-01" max={toInput(g.now)} onChange={(e) => {
              const [y, m, d] = e.target.value.split('-').map(Number);
              if (y && m && d) set('birth', mk(y, m, d));
            }} />
          </div>
          <div className="field">
            <label>Jeito</label>
            <select className="input" value={f.trait} onChange={(e) => set('trait', e.target.value)}>
              {traits.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>

        <div className="field">
          <label>Foto</label>
          <div className="emoji-pick">
            {AVATAR_EMOJIS.map((e) => (
              <button key={e} type="button" className={`chip ${f.emoji === e ? 'on' : ''}`} onClick={() => set('emoji', e)} aria-label={`Foto ${e}`}>{e}</button>
            ))}
          </div>
        </div>

        <label className="row small" style={{ gap: 8 }}>
          <input type="checkbox" checked={f.inTorcida} onChange={(e) => set('inTorcida', e.target.checked)} />
          Faz parte da torcida organizada
        </label>

        <div className="field">
          <label>Anotação (opcional)</label>
          <textarea className="input" rows={2} maxLength={200} value={f.note} placeholder="Ex.: me deve uma cerveja desde o clássico" onChange={(e) => set('note', e.target.value)} />
        </div>

        <div className="row wrap">
          <button className="btn primary grow" onClick={save}>{current ? 'Salvar' : 'Adicionar'}</button>
          <button className="btn" onClick={onClose}>Cancelar</button>
        </div>

        {current && current.role !== 'filho' && (
          confirmDel ? (
            <Notice tone="warn">
              <div className="stack">
                <span className="small">Remover {current.name}? Ele(a) sai dos grupos, dos programas marcados, dos ingressos e passagens como acompanhante, e a conversa no celular é apagada.{current.role === 'parceiro' ? ' O relacionamento termina.' : ''} Não dá para desfazer.</span>
                <div className="row wrap">
                  <button className="btn danger" onClick={remove}><Trash2 size={14} /> Remover de vez</button>
                  <button className="btn" onClick={() => setConfirmDel(false)}>Voltar</button>
                </div>
              </div>
            </Notice>
          ) : (
            <button className="btn danger sm" onClick={() => setConfirmDel(true)}><Trash2 size={14} /> Remover da minha vida</button>
          )
        )}
      </div>
    </Modal>
  );
}
