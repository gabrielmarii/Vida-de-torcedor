import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// fontes empacotadas no app (funcionam offline no APK)
import '@fontsource-variable/inter/wght.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import './ui/styles.css';
import './ui/identity.css';
import './ui/match.css';
import './ui/globo.css';
import './ui/climate.css';
import './ui/tvscores.css';
import './ui/banks.css';
import './ui/lifeup.css';
import './ui/giftpix.css';
import './ui/soft.css';
import './ui/light.css';
import './ui/compBackdrop.css';
import './ui/caravan.css';
import './ui/boteco.css';
import './ui/othergames.css';
import './ui/laptop.css';
import './ui/landscape.css';
import './ui/polish.css';
import './ui/scenery.css';
import './ui/perf.css';
import './ui/menus.css';
import './ui/touch.css';
import './ui/motion.css';
import { initMotion } from './ui/motion';
import { applyTheme, watchSystemTheme } from './ui/theme';
import { applyA11y } from './ui/menuPrefs';
import { initPerf } from './ui/perf';
import { initNativeReminders } from './native/reminders';
import { initScenery } from './ui/components/Scenery';
import { initSoundtrack } from './audio/soundtrack';
import { initStadiumAudio } from './audio/stadium';
import { App } from './ui/App';
import { initChunkReload } from './ui/chunkReload';
import { bootGame } from './store/gameStore';
import { initOnline } from './online/online';
import { initDuels } from './online/duels';
import { installErrorLog, logError } from './store/errorLog';

installErrorLog();
initMotion();
initChunkReload();
applyTheme();
watchSystemTheme();
applyA11y();
initPerf();
/** O jogo é lido do banco do aparelho antes da primeira tela; até lá fica a tela de abertura. */
async function start() {
  await bootGame().catch((e: unknown) => logError('abertura', e));
  initNativeReminders();
  initScenery();
  initSoundtrack();
  initStadiumAudio();
  initOnline();
  initDuels();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

  // abertura: a tela de abertura some assim que o jogo pintou o primeiro quadro (sem espera fixa)
  const splash = document.getElementById('splash');
  if (splash) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      splash.classList.add('out');
      setTimeout(() => splash.remove(), 500);
    }));
  }
}
void start();

// instalável no PC (Chrome/Edge: ícone "Instalar" na barra) e abre sem internet; fora do app Android
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
