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
import { applyTheme, watchSystemTheme } from './ui/theme';
import { applyA11y } from './ui/menuPrefs';
import { initPerf } from './ui/perf';
import { initScenery } from './ui/components/Scenery';
import { initSoundtrack } from './audio/soundtrack';
import { App } from './ui/App';
import { initChunkReload } from './ui/chunkReload';

initChunkReload();
applyTheme();
watchSystemTheme();
applyA11y();
initPerf();
initScenery();
initSoundtrack();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// abertura: some depois que o jogo montou
const splash = document.getElementById('splash');
if (splash) {
  setTimeout(() => {
    splash.classList.add('out');
    setTimeout(() => splash.remove(), 600);
  }, 650);
}
