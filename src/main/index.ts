import { app, BrowserWindow, nativeTheme, shell } from 'electron';
import { join } from 'node:path';
import { refreshCatalog } from './catalog';
import { registerIpc } from './ipc';

// Tests and side-by-side profiles can point the app at a separate data folder.
if (process.env.HARNESS_USER_DATA) app.setPath('userData', process.env.HARNESS_USER_DATA);

const isDev = Boolean(process.env.ELECTRON_RENDERER_URL);

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 760,
    minHeight: 520,
    show: false,
    title: 'Clew',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#181818' : '#f8f8f8',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
      // Automated tests run without a visible window but still need real frames.
      offscreen: Boolean(process.env.HARNESS_HIDE_WINDOW),
      backgroundThrottling: !process.env.HARNESS_HIDE_WINDOW,
    },
  });

  if (!process.env.HARNESS_HIDE_WINDOW) win.once('ready-to-show', () => win.show());

  // Links open in the user's browser; the app window never navigates away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const own = isDev ? url.startsWith(process.env.ELECTRON_RENDERER_URL!) : url.startsWith('file://');
    if (!own) event.preventDefault();
  });

  if (isDev) void win.loadURL(process.env.ELECTRON_RENDERER_URL!);
  else void win.loadFile(join(import.meta.dirname, '../renderer/index.html'));
}

app.whenReady().then(() => {
  registerIpc();
  void refreshCatalog();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Belt and braces: no webview tags, no new windows from any web contents.
app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (event) => event.preventDefault());
});
