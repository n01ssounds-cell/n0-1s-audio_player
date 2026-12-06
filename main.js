const { app, BrowserWindow, Menu, shell, ipcMain, session } = require('electron');
const fs = require('fs'), path = require('path');
const EXT = /\.(mp3|m4a|wav|ogg|oga|opus|flac|aac)$/i;
const LINKS = new Set(['www.instagram.com', 'www.mixcloud.com']); // únicos sitios que se pueden abrir
const allowed = new Set(); // rutas que el sistema operativo nos ha pasado: las únicas que el reproductor puede leer
let win, pending = [];

function stat(p) {
  try {
    const real = fs.realpathSync(p); // resuelve enlaces simbólicos y junctions: se comprueba el archivo REAL
    const s = fs.statSync(real);
    if (!s.isFile() || !EXT.test(real) || !EXT.test(p)) return null;
    allowed.add(real);
    return { path: real, name: path.basename(p), mtime: s.mtimeMs };
  } catch (e) { return null; }
}
function files(argv, cwd) {
  return argv.slice(1).filter(a => !a.startsWith('-') && EXT.test(a))
    .map(a => stat(path.resolve(cwd || process.cwd(), a))).filter(Boolean);
}
function create() {
  Menu.setApplicationMenu(null);
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(false)); // sin cámara, micro, ubicación, etc.
  ses.setPermissionCheckHandler(() => false);
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => cb({ cancel: true })); // la app no usa internet
  win = new BrowserWindow({
    width: 1100, height: 700, backgroundColor: '#000000',
    autoHideMenuBar: true, icon: path.join(__dirname, 'icon.ico'), title: 'N0-1S Player',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), autoplayPolicy: 'no-user-gesture-required',
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true,
      allowRunningInsecureContent: false, spellcheck: false, devTools: !app.isPackaged
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    try { const u = new URL(url); if (u.protocol === 'https:' && LINKS.has(u.hostname)) shell.openExternal(u.href); } catch (e) {}
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-attach-webview', e => e.preventDefault());
  win.loadFile('index.html');
  win.on('page-title-updated', e => e.preventDefault());
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  pending = files(process.argv);
  app.on('second-instance', (e, argv, cwd) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const l = files(argv, cwd);
    if (l.length) win.webContents.send('open', l);
  });
  app.on('open-file', (e, p) => { // macOS
    e.preventDefault();
    const f = stat(p);
    if (!f) return;
    if (win && !win.webContents.isLoading()) win.webContents.send('open', [f]); else pending.push(f);
  });
  const fromUI = e => win && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame;
  ipcMain.handle('initial', e => { if (!fromUI(e)) return []; const l = pending; pending = []; return l; });
  ipcMain.handle('read', async (e, p) => {
    if (!fromUI(e) || typeof p !== 'string') throw new Error('origen no permitido');
    const real = await fs.promises.realpath(p);
    if (!allowed.has(real) || !EXT.test(real)) throw new Error('archivo no permitido');
    return fs.promises.readFile(real);
  });
  app.whenReady().then(create);
  app.on('window-all-closed', () => app.quit());
}
