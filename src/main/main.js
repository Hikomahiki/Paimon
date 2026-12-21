const path = require('path');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  globalShortcut,
  ipcMain,
  desktopCapturer,
  clipboard,
  screen,
  session
} = require('electron');
const { loadSettings, saveSettings, resetSettings } = require('./store');

let mainWindow = null;
let tray = null;
let settings = null;
let isQuitting = false;

const CHROME_UA =
  process.platform === 'darwin'
    ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
    : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showPaimon(true);
  });
}

function getAssetPath(filename) {
  return path.join(__dirname, '..', '..', 'assets', filename);
}

function applyWindowSettings() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setOpacity(Math.min(1, Math.max(0.35, Number(settings.opacity) || 1.0)));
  mainWindow.setContentProtection(Boolean(settings.contentProtection));
  mainWindow.setAlwaysOnTop(Boolean(settings.alwaysOnTop), 'screen-saver');
  if (process.platform === 'darwin') {
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
}

function showPaimon(focus = true) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (focus) {
    mainWindow.show();
    mainWindow.focus();
  } else {
    mainWindow.showInactive();
  }
}

function togglePaimon() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    showPaimon(false);
  }
}

function buildTrayMenu() {
  const isMac = process.platform === 'darwin';
  const mod = isMac ? 'Cmd' : 'Ctrl';
  return Menu.buildFromTemplate([
    {
      label: mainWindow && mainWindow.isVisible() ? `Ẩn Paimon (${mod}+Shift+J)` : `Hiện Paimon (${mod}+Shift+J)`,
      click: () => togglePaimon()
    },
    {
      label: `Chụp & Dán màn hình (${mod}+Shift+Space)`,
      click: () => triggerSnapFlow()
    },
    { type: 'separator' },
    {
      label: 'Ẩn khỏi chia sẻ màn hình / OBS',
      type: 'checkbox',
      checked: Boolean(settings.contentProtection),
      click: (item) => {
        settings.contentProtection = item.checked;
        saveSettings(settings);
        applyWindowSettings();
        refreshTrayMenu();
      }
    },
    {
      label: 'Luôn nổi trên cùng',
      type: 'checkbox',
      checked: Boolean(settings.alwaysOnTop),
      click: (item) => {
        settings.alwaysOnTop = item.checked;
        saveSettings(settings);
        applyWindowSettings();
        refreshTrayMenu();
      }
    },
    { type: 'separator' },
    {
      label: 'Thoát Paimon',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
}

function refreshTrayMenu() {
  if (tray) {
    tray.setContextMenu(buildTrayMenu());
  }
}

function createTray() {
  const trayIconPath = getAssetPath('tray.png');
  let icon = nativeImage.createFromPath(trayIconPath);
  if (process.platform === 'darwin') {
    icon = icon.resize({ width: 18, height: 18 });
  }
  tray = new Tray(icon);
  tray.setToolTip('Paimon — Bấm để Hiện / Ẩn');
  tray.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      showPaimon(true);
    }
    refreshTrayMenu();
  });
  refreshTrayMenu();
}

function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: sw, height: sh } = primaryDisplay.workAreaSize;
  const w = settings.bounds?.width || 520;
  const h = settings.bounds?.height || 680;
  const x = typeof settings.bounds?.x === 'number' ? settings.bounds.x : Math.max(20, sw - w - 24);
  const y = typeof settings.bounds?.y === 'number' ? settings.bounds.y : Math.max(20, Math.round((sh - h) / 2));

  mainWindow = new BrowserWindow({
    width: w,
    height: h,
    x,
    y,
    minWidth: 380,
    minHeight: 460,
    frame: false,
    transparent: false,
    backgroundColor: '#080b10',
    icon: getAssetPath(process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    skipTaskbar: true,
    type: process.platform === 'win32' ? 'toolbar' : undefined,
    alwaysOnTop: Boolean(settings.alwaysOnTop),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true
    }
  });

  applyWindowSettings();
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('show', refreshTrayMenu);
  mainWindow.on('hide', refreshTrayMenu);

  const saveBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    settings.bounds = mainWindow.getBounds();
    saveSettings(settings);
  };
  mainWindow.on('moved', saveBounds);
  mainWindow.on('resized', saveBounds);

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
      refreshTrayMenu();
    }
  });
}

async function captureScreenToClipboard() {
  const wasVisible = mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible();
  const needTempHide = wasVisible && !settings.contentProtection;
  if (needTempHide) {
    mainWindow.hide();
    await new Promise((r) => setTimeout(r, 140));
  }

  try {
    const primary = screen.getPrimaryDisplay();
    const scale = primary.scaleFactor || 1;
    const width = Math.round(primary.size.width * scale);
    const height = Math.round(primary.size.height * scale);

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width, height }
    });

    if (!sources.length) {
      return { ok: false, error: 'Không chụp được màn hình.' };
    }

    clipboard.writeImage(sources[0].thumbnail);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    if (needTempHide && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.showInactive();
    }
  }
}

async function triggerSnapFlow() {
  const res = await captureScreenToClipboard();
  if (res.ok && mainWindow && !mainWindow.isDestroyed()) {
    if (!mainWindow.isVisible()) {
      showPaimon(true);
    }
    mainWindow.webContents.send('shortcut:snap');
  }
}

function registerShortcuts() {
  globalShortcut.register('CommandOrControl+Shift+J', () => {
    togglePaimon();
  });
  globalShortcut.register('CommandOrControl+Shift+Space', () => {
    triggerSnapFlow();
  });
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.hide();
  }

  settings = loadSettings();

  // Keep persist:astra-web partition so existing ChatGPT/Claude logins stay intact
  const webSession = session.fromPartition('persist:astra-web');
  webSession.setUserAgent(CHROME_UA);

  createWindow();
  createTray();
  registerShortcuts();

  ipcMain.handle('settings:get', () => settings);
  ipcMain.handle('settings:update', (_e, patch) => {
    settings = { ...settings, ...patch };
    saveSettings(settings);
    applyWindowSettings();
    refreshTrayMenu();
    return settings;
  });
  ipcMain.handle('settings:reset', () => {
    settings = resetSettings();
    applyWindowSettings();
    refreshTrayMenu();
    return settings;
  });
  ipcMain.handle('window:hide', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
      refreshTrayMenu();
    }
  });
  ipcMain.handle('app:quit', () => {
    isQuitting = true;
    app.quit();
  });
  ipcMain.handle('screen:snap', async () => captureScreenToClipboard());
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (isQuitting) app.quit();
});
