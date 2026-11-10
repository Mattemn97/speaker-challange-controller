// App desktop: stessa interfaccia della versione web, servita dal protocollo app://
// (così regia e display condividono impostazioni, brani e canale), più l'accesso
// alle cartelle di brani sul disco e un display su un secondo schermo.
import { app, BrowserWindow, dialog, ipcMain, net, protocol, screen, shell } from 'electron';
import { readdir } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const DIST = join(__dirname, '..', 'dist');
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.opus', '.webm']);

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: 'media', privileges: { secure: true, supportFetchAPI: true, stream: true, bypassCSP: true } },
]);

let regia: BrowserWindow | null = null;
let display: BrowserWindow | null = null;
/** cartelle scelte dall'utente: solo da qui si possono leggere file audio */
const allowedDirs = new Set<string>();

function createWindow(page: string, opts: Electron.BrowserWindowConstructorOptions): BrowserWindow {
  const win = new BrowserWindow({
    backgroundColor: '#0b0d1a',
    autoHideMenuBar: true,
    ...opts,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      additionalArguments: [`--app-version=${app.getVersion()}`],
    },
  });
  void win.loadURL(`app://bundle/${page}`);
  // i link esterni (GitHub, sito) si aprono nel browser di sistema
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  return win;
}

function openDisplay(): void {
  if (display && !display.isDestroyed()) { display.focus(); return; }
  const others = screen.getAllDisplays().filter((d) => d.id !== screen.getPrimaryDisplay().id);
  const target = others[0];
  display = createWindow('display.html', target
    ? { x: target.bounds.x, y: target.bounds.y, width: target.bounds.width, height: target.bounds.height, fullscreen: true, title: 'Speaker Challenge · Display' }
    : { width: 1280, height: 760, title: 'Speaker Challenge · Display' });
  display.on('closed', () => { display = null; });
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    const file = normalize(join(DIST, decodeURIComponent(pathname)));
    if (!file.startsWith(DIST)) return new Response('Vietato', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  protocol.handle('media', (req) => {
    const file = resolve(decodeURIComponent(new URL(req.url).searchParams.get('p') ?? ''));
    const ok = [...allowedDirs].some((d) => file.startsWith(d.endsWith(sep) ? d : d + sep)) && AUDIO_EXT.has(extname(file).toLowerCase());
    if (!ok) return new Response('Vietato', { status: 403 });
    return net.fetch(pathToFileURL(file).toString(), { headers: req.headers });
  });

  ipcMain.handle('pick-folder', async () => {
    const r = await dialog.showOpenDialog(regia!, { title: 'Scegli la cartella dei brani', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    allowedDirs.add(resolve(r.filePaths[0]));
    return r.filePaths[0];
  });
  ipcMain.handle('list-audio', async (_e, folder: string) => {
    const dir = resolve(folder);
    allowedDirs.add(dir); // cartella già scelta in passato dall'utente e salvata nelle impostazioni
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && AUDIO_EXT.has(extname(e.name).toLowerCase()))
      .map((e) => ({ name: e.name, path: join(dir, e.name) }));
  });
  ipcMain.handle('open-display', () => openDisplay());

  regia = createWindow('index.html', { width: 1360, height: 900, title: 'Speaker Challenge · Regia' });
  regia.on('closed', () => { regia = null; display?.close(); });
});

app.on('window-all-closed', () => app.quit());
