// Ponte com o Android (Capacitor): notificações locais e widget. Na web/PC não faz nada.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useGame } from '../store/gameStore';
import { DEFAULT_PACE, PACES, buildReminders, nextGameWidget } from '../engine/nativeReminders';

const KEY = 'mvmf-native-reminders';
const ASKED = 'mvmf-native-asked';
export interface NativePrefs { on: boolean; pace: number }
export const isNative = () => Capacitor.isNativePlatform();

export function readPrefs(): NativePrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { on: p.on !== false, pace: PACES.some((x) => x.realMinPerGameHour === p.pace) ? p.pace : DEFAULT_PACE };
  } catch { return { on: true, pace: DEFAULT_PACE }; }
}
export function writePrefs(p: NativePrefs) { localStorage.setItem(KEY, JSON.stringify(p)); }

interface WidgetPlugin { update(d: { title: string; when: string; detail: string }): Promise<void> }
const Widget = registerPlugin<WidgetPlugin>('NextGameWidget');

async function notif() { return (await import('@capacitor/local-notifications')).LocalNotifications; }

export async function ensurePermission(ask: boolean): Promise<boolean> {
  if (!isNative()) return false;
  const ln = await notif();
  let p = await ln.checkPermissions();
  if (p.display === 'prompt' || p.display === 'prompt-with-rationale') { if (ask) p = await ln.requestPermissions(); }
  return p.display === 'granted';
}

async function cancelAll() {
  const ln = await notif();
  const pend = await ln.getPending();
  if (pend.notifications.length) await ln.cancel({ notifications: pend.notifications.map((n) => ({ id: n.id })) });
}

// Uma operação por vez: sair e voltar rápido não pode deixar aviso agendado com o app aberto.
let queue: Promise<void> = Promise.resolve();
const enqueue = (job: () => Promise<void>) => { queue = queue.then(job).catch(() => { /* nunca quebra o jogo */ }); return queue; };

async function updateWidget() {
  const g = useGame.getState().game;
  if (g) await Widget.update(nextGameWidget(g));
}

/** App na tela: cancela os avisos agendados (o jogo mostra os dele). */
const onForeground = () => enqueue(cancelAll);

/** App em segundo plano: agenda os avisos e atualiza o widget. */
function onBackground() {
  void enqueue(updateWidget);
  void enqueue(async () => {
    await cancelAll();
    const g = useGame.getState().game;
    const prefs = readPrefs();
    if (!g || !prefs.on || !(await ensurePermission(false))) return;
    const list = buildReminders(g, Date.now(), prefs.pace);
    if (!list.length) return;
    const ln = await notif();
    // horário aproximado: não exige a permissão especial de alarme exato do Android
    await ln.schedule({ notifications: list.map((r) => ({ id: r.id, title: r.title, body: r.body, isExactNotification: false, schedule: { at: new Date(r.at), allowWhileIdle: true } })) });
  });
}

/** Pede a permissão uma única vez, quando já existe uma vida em andamento. */
function askOnce() {
  if (!useGame.getState().game || localStorage.getItem(ASKED)) return;
  localStorage.setItem(ASKED, '1');
  if (readPrefs().on) void ensurePermission(true).catch(() => false);
}

export function initNativeReminders() {
  if (!isNative()) return;
  document.addEventListener('visibilitychange', () => { if (document.hidden) onBackground(); else void onForeground(); });
  void onForeground();
  let had = !!useGame.getState().game;
  if (had) { askOnce(); void enqueue(updateWidget); }
  useGame.subscribe((st) => {
    if (!!st.game === had) return;
    had = !!st.game;
    if (had) { askOnce(); void enqueue(updateWidget); }
  });
}
