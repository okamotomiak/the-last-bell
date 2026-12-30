// The Last Bell in a window of its own. It gets the newest game when it opens, and quietly while it is open. See docs/mac-app.md.
import { app, BrowserWindow, dialog, ipcMain, Menu, Notification, protocol, safeStorage, session, shell } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logins } from './logins.mjs';
import * as saves from './saves.gen.mjs';
import { serve } from './serve.mjs';
import { REPO, SignIn, TAG, Updates } from './updates.mjs';

const here = n => fileURLToPath(new URL(n, import.meta.url)), AGAIN = 15 * 60_000, PAGE = 'bell://game/';
app.setName('The Last Bell'); if (process.env.BELL_DATA) app.setPath('userData', process.env.BELL_DATA);
protocol.registerSchemesAsPrivileged([{ scheme: 'bell', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); app.commandLine.appendSwitch('force_high_performance_gpu');
if (!app.requestSingleInstanceLock()) app.quit();

const data = n => join(app.getPath('userData'), n), read = n => { try { return readFileSync(data(n)); } catch { return null; } };
const typed = () => { try { return safeStorage.decryptString(read('login')); } catch { return ''; } };
const updates = new Updates(data('game'), process.env.BELL_LOGIN ? async function* () { yield process.env.BELL_LOGIN; } : () => logins(typed), process.env.BELL_API);
let win, game = null, server = null, ready = null, old = false, working = null, leaving = false;

// ---- the game's window ----
function open() {
  let box = {}; try { box = JSON.parse(read('window.json')); } catch { /* the first time */ }
  win = new BrowserWindow({ width: 1440, height: 900, ...box, minWidth: 960, minHeight: 600, backgroundColor: '#1b1d21', title: 'The Last Bell', webPreferences: { preload: here('preload.cjs'), sandbox: true, contextIsolation: true } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => { if (!e.url.startsWith(PAGE)) { e.preventDefault(); if (/^https:/.test(e.url)) void shell.openExternal(e.url); } });
  // a trap that is not saved yet asks before it is lost
  win.webContents.on('will-prevent-unload', e => { if (dialog.showMessageBoxSync(win, { type: 'warning', message: 'Leave without saving this design?', detail: 'What you changed since the last save will be lost.', buttons: ['Keep working', 'Leave'], defaultId: 0, cancelId: 0 }) === 1) e.preventDefault(); else { leaving = false; again = false; } });
  win.on('close', e => { if (leaving || !game) return; e.preventDefault(); void leave(); });
  win.on('closed', () => { win = null; });
  void win.loadFile(here('start.html'));
}
/** The game saves when its page is put out of sight. It is told so, and the window waits until the files are written. */
async function leave() {
  leaving = true; const box = win.isFullScreen() || win.isMaximized() ? win.getNormalBounds() : win.getBounds(); try { writeFileSync(data('window.json'), JSON.stringify(box)); } catch { /* only its place */ }
  await Promise.race([win.webContents.executeJavaScript(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; new Promise(f => setTimeout(f, 600))` /* in the Long Siege a worker writes it all down first */), new Promise(f => setTimeout(f, 3000))]).catch(() => {});
  for (const end = Date.now() + 4000; Date.now() < end && (server.busy.n || Date.now() - server.busy.last < 200);) await new Promise(f => setTimeout(f, 50));
  win?.close();
}
let again = false;
const restart = () => { again = true; win?.close(); };

function play(manifest) {
  if (game) return; game = manifest; server = serve(manifest, updates.packs(), saves); session.defaultSession.protocol.handle('bell', server.answer);
  menu(); void win.loadURL(PAGE + (process.env.BELL_QUERY ?? '')); setInterval(() => void look(), AGAIN);
}

// ---- getting the newest ----
const tell = s => { if (!game && win) win.webContents.send('state', s); };
const mb = n => Math.max(1, Math.round(n / 1e6));
/** Looks for a newer game and brings it. True when there was one. */
const look = () => working ??= (async () => {
  const next = await updates.newer(); if (!next) return false; const have = await updates.installed(); old ||= newerApp(next.app);
  ready = await updates.fetch(next, (got, all) => tell({ text: `${have ? 'Getting the newest version' : 'Getting the game'}: ${mb(got)} of ${mb(all)} MB`, part: all ? got / all : 1, play: !!have }));
  if (game) { menu(); if (Notification.isSupported()) new Notification({ title: 'A new version is ready', body: 'You get it the next time you open The Last Bell.', silent: true }).show(); } return true;
})().catch(e => { if (!game) throw e; console.error(e); return e; }).finally(() => { working = null; });
const newerApp = v => { const a = String(v ?? '0').split('.').map(Number), b = app.getVersion().split('.').map(Number); for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); return false; };
async function start() {
  await mkdir(data('game'), { recursive: true }); await updates.tidy().catch(() => {}); const have = await updates.installed(); tell({ text: 'Looking for a new version…', play: !!have });
  try { await look(); const now = await updates.installed(); if (now) play(now); else tell({ text: 'There is no game on GitHub yet.', again: true }); }
  catch (e) {
    if (have && !(e instanceof SignIn)) return play(have); // no network: the game that is here
    console.error(e); tell(e instanceof SignIn ? { text: 'The game is in a private place on GitHub. This Mac needs a key to it, once.', sign: true, play: !!have } : { text: `The game could not be fetched. ${e.message}`, again: true });
  }
}
ipcMain.on('say', async (e, what, value) => {
  if (game || e.senderFrame?.url !== win?.webContents.getURL() || !e.senderFrame.url.startsWith('file:')) return; // the game itself has nothing to say here
  if (what === 'ready' || what === 'again') void start();
  else if (what === 'play') { const m = await updates.installed(); if (m) play(m); }
  else if (what === 'make') void shell.openExternal('https://github.com/settings/personal-access-tokens/new?name=The+Last+Bell&description=Lets+the+Mac+app+download+the+game&contents=read&expires_in=none');
  else if (what === 'key') { writeFileSync(data('login'), safeStorage.encryptString(String(value)), { mode: 0o600 }); void start(); }
});

// ---- the menu ----
async function ask() {
  const r = ready ? true : await look(), say = r === true ? ['A new version is ready', 'Restart to play it. Your castle is saved first.'] : r ? ['No answer from GitHub', r.message] : ['You have the newest version', about()];
  const { response } = await dialog.showMessageBox(win, { message: say[0], detail: say[1], buttons: r === true ? ['Restart now', 'Later'] : ['OK'], cancelId: 1 }); if (r === true && response === 0) restart();
}
const about = () => game ? `Build ${game.build}, ${new Date(game.date).toLocaleString()}\n${game.subject}` : '';
function menu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'The Last Bell', submenu: [
      { label: 'About The Last Bell', click: () => void dialog.showMessageBox(win, { message: 'The Last Bell', detail: about() }) },
      { label: ready ? 'Restart to Update' : 'Check for Updates…', enabled: !!game, click: () => ready ? restart() : void ask() },
      ...(old ? [{ label: 'Get the New App…', click: () => void shell.openExternal(`https://github.com/${REPO}/releases/tag/${TAG}`) }] : []),
      { label: 'Show Saves in Finder', click: async () => { const d = process.env.BELL_SAVES || join(homedir(), 'The Last Bell Saves'); await mkdir(d, { recursive: true }); void shell.openPath(d); } },
      { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'Window', submenu: [{ role: 'togglefullscreen' }, { role: 'minimize' }, { role: 'close' }] },
  ]));
}
app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
app.on('window-all-closed', () => { if (again) app.relaunch(); app.quit(); });
void app.whenReady().then(() => { menu(); open(); });
