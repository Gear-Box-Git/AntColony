// Desktop shell: one window, offline, nothing but the built game.
const { app, BrowserWindow, ipcMain, Menu, protocol, net, shell } = require('electron');
const path = require('node:path'), { pathToFileURL } = require('node:url');
const DIST = path.join(__dirname, '..', 'dist');
app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); app.commandLine.appendSwitch('force_high_performance_gpu');
// a real origin (rather than file://) keeps saves and module loading reliable
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
let win = null;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('game', (req) => {
      const p = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname))); if (p !== DIST && !p.startsWith(DIST + path.sep)) return new Response('', { status: 403 });
      return net.fetch(pathToFileURL(p).toString());
    });
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({ width: 1440, height: 810, minWidth: 960, minHeight: 600, backgroundColor: '#4c163a', show: false, title: 'Ant Colony', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: true } });
    win.once('ready-to-show', () => { win.maximize(); win.show(); });
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.loadURL('game://app/index.html');
    if (process.argv.includes('--smoke')) {   // automated check that the packaged game starts
      const say = (m) => { console.log(m); }; win.webContents.on('console-message', (e) => say('[page] ' + e.message));
      setTimeout(async () => { try { say('SMOKE ' + await win.webContents.executeJavaScript('JSON.stringify({ready:window.__ready,state:window.game&&game.state,ants:game.demo&&game.demo.workers})')); } catch (e) { say('SMOKE FAIL ' + e); } app.quit(); }, 25000);
    }
  });
  ipcMain.on('quit', () => app.quit()); ipcMain.on('fullscreen', () => win && win.setFullScreen(!win.isFullScreen()));
  app.on('window-all-closed', () => app.quit());
}
