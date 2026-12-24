import { useState, useSyncExternalStore } from 'react';
import { Tip } from '../tips';
import { Volume2, VolumeX } from 'lucide-react';
import { getPrefs, setPrefs, subscribe } from '../../audio/soundtrack';
import { Modal } from './ui';
import { buzz, getTouchPrefs, setTouchPrefs, subscribeTouch } from '../../audio/haptics';
import { getStadiumPrefs, setStadiumPrefs, subscribeStadium } from '../../audio/stadium';

export function useSoundPrefs() { return useSyncExternalStore(subscribe, getPrefs); }

/** Botão da barra superior + painel da trilha sonora (ligar/desligar e volume). */
export function SoundButton() {
  const p = useSoundPrefs();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={`icon-btn ${p.on ? 'on' : ''}`} title={p.on ? 'Trilha sonora ligada' : 'Ligar trilha sonora'} aria-label="Trilha sonora" onClick={() => setOpen(true)}>
        {p.on ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
      {open && (
        <Modal title="🎵 Trilha sonora" onClose={() => setOpen(false)}>
          <Tip className="muted small">Cada campeonato tem o seu som na semana dele (Paulistão, Libertadores, Sul-Americana, Recopa, Intercontinental, Mundial, Champions League e Brasileiro/Copa do Brasil/Supercopa). Os outros estaduais têm 6 trilhas, uma por estado. Fica desligada até você ligar.</Tip>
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
          <h3 style={{ margin: '14px 0 4px' }}>Sons do jogo e vibração</h3>
          <StadiumSoundOptions />
        </Modal>
      )}
    </>
  );
}

/** Sons de estádio (apito, gol, torcida) e vibração, com opção de desligar. */
export function StadiumSoundOptions() {
  const s = useSyncExternalStore(subscribeStadium, getStadiumPrefs);
  const t = useSyncExternalStore(subscribeTouch, getTouchPrefs);
  return (
    <div className="touch-opts">
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={s.on} onChange={(e) => setStadiumPrefs({ on: e.target.checked })} /> Sons de estádio (apito, gol, torcida)</label>
      <label className="col" style={{ gap: 4 }}>
        <span className="small">Volume do estádio: {Math.round(s.volume * 100)}%</span>
        <input type="range" min={0} max={100} step={10} value={Math.round(s.volume * 100)} onChange={(e) => setStadiumPrefs({ volume: Number(e.target.value) / 100 })} aria-label="Volume do estádio" />
      </label>
      <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={t.vibrate} onChange={(e) => { setTouchPrefs({ vibrate: e.target.checked }); if (e.target.checked) buzz('gol'); }} /> Vibração (gol, apito, toques)</label>
    </div>
  );
}

/** Opções de toque no Menu: gestos, cartões recolhíveis, sons e vibração. */
export function TouchOptions() {
  const t = useSyncExternalStore(subscribeTouch, getTouchPrefs);
  return (
    <details className="more-opts">
      <summary>👆 Toque, sons e vibração</summary>
      <StadiumSoundOptions />
      <div className="touch-opts">
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={t.swipe} onChange={(e) => setTouchPrefs({ swipe: e.target.checked })} /> Deslizar para os lados troca de aba</label>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={t.fold} onChange={(e) => setTouchPrefs({ fold: e.target.checked })} /> Cartões longos abrem e fecham (valem na próxima tela)</label>
      </div>
    </details>
  );
}
