import { useState, useSyncExternalStore } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { getPrefs, setPrefs, subscribe } from '../../audio/soundtrack';
import { Modal } from './ui';

export function useSoundPrefs() { return useSyncExternalStore(subscribe, getPrefs); }

/** Botão da barra superior + painel da trilha sonora (ligar/desligar e volume). */
export function SoundButton({ label }: { label?: boolean } = {}) {
  const p = useSoundPrefs();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={label ? 'btn' : `icon-btn sound-btn ${p.on ? 'on' : ''}`} title={p.on ? 'Trilha sonora ligada' : 'Ligar trilha sonora'} aria-label="Trilha sonora" onClick={() => setOpen(true)}>
        {p.on ? <Volume2 size={16} /> : <VolumeX size={16} />}{label && ' Trilha sonora'}
      </button>
      {open && (
        <Modal title="🎵 Trilha sonora" onClose={() => setOpen(false)}>
          <p className="muted small">Cada campeonato tem o seu som na semana dele (Paulistão, Libertadores, Sul-Americana, Recopa, Intercontinental, Mundial, Champions League e Brasileiro/Copa do Brasil/Supercopa). Os outros estaduais têm 6 trilhas, uma por estado. Fica desligada até você ligar.</p>
          <label className="row" style={{ gap: 8, margin: '12px 0' }}>
            <input type="checkbox" checked={p.on} onChange={(e) => setPrefs({ on: e.target.checked })} /> Tocar trilha sonora
          </label>
          <label className="row" style={{ gap: 8, margin: '0 0 12px' }}>
            <input type="checkbox" checked={p.anthem} onChange={(e) => setPrefs({ anthem: e.target.checked })} /> Hino nacional na entrada dos jogadores (mata-matas, 1 hora antes)
          </label>
          <label className="col" style={{ gap: 4 }}>
            <span className="small">Volume: {Math.round(p.volume * 100)}%</span>
            <input type="range" min={0} max={100} step={5} value={Math.round(p.volume * 100)} onChange={(e) => setPrefs({ volume: Number(e.target.value) / 100 })} aria-label="Volume da trilha sonora" />
          </label>
        </Modal>
      )}
    </>
  );
}
