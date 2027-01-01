const path = require('path');
const https = require('https');
const { execFile } = require('child_process');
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
  session,
  shell
} = require('electron');
const { loadSettings, saveSettings, resetSettings } = require('./store');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

if (process.platform === 'win32') {
  app.commandLine.appendSwitch('no-sandbox');
}

const GITHUB_OWNER = 'Hikomahiki';
const GITHUB_REPO = 'Paimon';

let mainWindow = null;
let tray = null;
let settings = null;
let isQuitting = false;
let dragOffset = null;
let updaterInitialized = false;

let updateState = {
  state: 'idle', // 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'
  currentVersion: app.getVersion(),
  version: null,
  percent: 0,
  downloadUrl: null,
  message: ''
};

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

function canUseNativeAutoUpdater() {
  return (
    Boolean(autoUpdater) &&
    app.isPackaged &&
    process.platform === 'win32' &&
    !process.env.PORTABLE_EXECUTABLE_DIR
  );
}

function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function broadcastUpdateState(patch) {
  updateState = { ...updateState, currentVersion: app.getVersion(), ...patch };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update:status', updateState);
  }
  refreshTrayMenu();
}

function fetchLatestReleaseFromGitHub() {
  return new Promise((resolve, reject) => {
    const req = https.get(
      {
        hostname: 'api.github.com',
        path: `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
        headers: {
          'User-Agent': `Paimon/${app.getVersion()}`,
          Accept: 'application/vnd.github+json'
        },
        timeout: 10000
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(raw));
            } catch (e) {
              reject(e);
            }
          } else {
            reject(new Error(`GitHub API ${res.statusCode}`));
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Timeout'));
    });
  });
}

function pickDownloadUrlForCurrentPlatform(release) {
  const assets = Array.isArray(release.assets) ? release.assets : [];
  if (process.platform === 'darwin') {
    const archTag = process.arch === 'arm64' ? 'arm64' : 'x64';
    const dmg = assets.find((a) => a.name && a.name.endsWith(`${archTag}.dmg`));
    if (dmg?.browser_download_url) return dmg.browser_download_url;
  } else if (process.platform === 'win32') {
    const wantPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
    const exe = assets.find((a) =>
      a.name && a.name.endsWith('.exe') && (wantPortable ? a.name.includes('Portable') : a.name.includes('Setup'))
    );
    if (exe?.browser_download_url) return exe.browser_download_url;
  }
  return release.html_url || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
}

async function checkViaGitHubApi(manual = false) {
  try {
    const release = await fetchLatestReleaseFromGitHub();
    const latestTag = String(release.tag_name || '').replace(/^v/i, '');
    if (latestTag && compareSemver(latestTag, app.getVersion()) > 0) {
      broadcastUpdateState({
        state: 'available',
        version: latestTag,
        downloadUrl: pickDownloadUrlForCurrentPlatform(release),
        message: `Đã có Paimon v${latestTag}`
      });
    } else if (manual) {
      broadcastUpdateState({
        state: 'up-to-date',
        version: app.getVersion(),
        message: `Bạn đang dùng bản mới nhất (v${app.getVersion()}).`
      });
    } else {
      broadcastUpdateState({ state: 'idle', message: '' });
    }
  } catch (err) {
    if (manual) {
      broadcastUpdateState({
        state: 'error',
        message: 'Không kiểm tra được cập nhật lúc này.'
      });
    } else {
      broadcastUpdateState({ state: 'idle', message: '' });
    }
  }
}

function initAutoUpdater() {
  if (updaterInitialized || !canUseNativeAutoUpdater()) return;
  updaterInitialized = true;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    broadcastUpdateState({ state: 'checking', message: 'Đang kiểm tra cập nhật...' });
  });

  autoUpdater.on('update-available', (info) => {
    broadcastUpdateState({
      state: 'downloading',
      version: info?.version || '',
      percent: 0,
      message: `Đang tải Paimon v${info?.version || ''}...`
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    const pct = Math.max(0, Math.min(100, Math.round(progress?.percent || 0)));
    broadcastUpdateState({
      state: 'downloading',
      percent: pct,
      message: `Đang tải cập nhật (${pct}%)...`
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    broadcastUpdateState({
      state: 'downloaded',
      version: info?.version || updateState.version,
      percent: 100,
      message: `Sẵn sàng cài Paimon v${info?.version || updateState.version}`
    });
  });

  autoUpdater.on('update-not-available', () => {
    broadcastUpdateState({
      state: 'up-to-date',
      version: app.getVersion(),
      message: `Bạn đang dùng bản mới nhất (v${app.getVersion()}).`
    });
  });

  autoUpdater.on('error', () => {
    // Fallback quietly to GitHub Releases API check
    checkViaGitHubApi(false);
  });
}

async function checkForUpdates(manual = false) {
  if (updateState.state === 'downloading' || updateState.state === 'downloaded') {
    return updateState;
  }
  if (manual) {
    broadcastUpdateState({ state: 'checking', message: 'Đang kiểm tra cập nhật...' });
  }
  if (canUseNativeAutoUpdater()) {
    initAutoUpdater();
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      await checkViaGitHubApi(manual);
    }
  } else {
    await checkViaGitHubApi(manual);
  }
  return updateState;
}

function installOrOpenUpdate() {
  if (updateState.state === 'downloaded' && canUseNativeAutoUpdater()) {
    isQuitting = true;
    autoUpdater.quitAndInstall(false, true);
    return { ok: true, mode: 'install' };
  }
  if (updateState.downloadUrl) {
    shell.openExternal(updateState.downloadUrl);
    return { ok: true, mode: 'download' };
  }
  return { ok: false };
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
    if (process.platform === 'darwin') {
      app.focus({ steal: true });
    }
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
  const updateMenuItem =
    updateState.state === 'downloaded'
      ? {
          label: `Cài đặt cập nhật v${updateState.version} & Khởi động lại`,
          click: () => installOrOpenUpdate()
        }
      : updateState.state === 'available'
        ? {
            label: `Tải Paimon v${updateState.version}`,
            click: () => installOrOpenUpdate()
          }
        : {
            label: `Kiểm tra cập nhật (v${app.getVersion()})`,
            click: () => {
              showPaimon(true);
              checkForUpdates(true);
            }
          };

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
    updateMenuItem,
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
    maximizable: false,
    fullscreenable: false,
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

  mainWindow.once('ready-to-show', () => {
    showPaimon(true);
  });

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

function runMacNativeCapture() {
  return new Promise((resolve) => {
    clipboard.clear();
    execFile('/usr/sbin/screencapture', ['-x', '-c'], { timeout: 8000 }, (err) => {
      if (err) {
        resolve({ ok: false, error: err.message });
        return;
      }
      const img = clipboard.readImage();
      if (!img || img.isEmpty()) {
        resolve({
          ok: false,
          error: 'Chưa có quyền Ghi màn hình (System Settings → Privacy & Security → Screen Recording → bật Paimon rồi mở lại).'
        });
        return;
      }
      resolve({ ok: true });
    });
  });
}

async function captureScreenToClipboard() {
  const wasVisible = mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible();
  const needTempHide = wasVisible && (process.platform === 'darwin' || !settings.contentProtection);

  if (needTempHide) {
    mainWindow.hide();
    await new Promise((r) => setTimeout(r, 160));
  }

  try {
    if (process.platform === 'darwin') {
      const macRes = await runMacNativeCapture();
      if (macRes.ok) {
        return { ok: true };
      }
      try {
        const primary = screen.getPrimaryDisplay();
        const scale = primary.scaleFactor || 1;
        const sources = await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: {
            width: Math.round(primary.size.width * scale),
            height: Math.round(primary.size.height * scale)
          }
        });
        if (sources.length && sources[0].thumbnail && !sources[0].thumbnail.isEmpty()) {
          clipboard.writeImage(sources[0].thumbnail);
          return { ok: true };
        }
      } catch {}
      return macRes;
    }

    const primary = screen.getPrimaryDisplay();
    const scale = primary.scaleFactor || 1;
    const width = Math.round(primary.size.width * scale);
    const height = Math.round(primary.size.height * scale);

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width, height }
    });

    if (!sources.length || !sources[0].thumbnail || sources[0].thumbnail.isEmpty()) {
      return { ok: false, error: 'Không chụp được màn hình.' };
    }

    clipboard.writeImage(sources[0].thumbnail);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    if (needTempHide && mainWindow && !mainWindow.isDestroyed()) {
      showPaimon(true);
      await new Promise((r) => setTimeout(r, 120));
    }
  }
}

async function triggerSnapFlow() {
  const res = await captureScreenToClipboard();
  if (res.ok && mainWindow && !mainWindow.isDestroyed()) {
    if (!mainWindow.isVisible()) {
      showPaimon(true);
      await new Promise((r) => setTimeout(r, 120));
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
  if (process.platform === 'darwin') {
    if (app.dock) app.dock.hide();
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'appMenu' },
        { role: 'editMenu' }
      ])
    );
  }

  settings = loadSettings();

  const webSession = session.fromPartition('persist:astra-web');
  webSession.setUserAgent(CHROME_UA);

  createWindow();
  createTray();
  registerShortcuts();

  app.on('activate', () => {
    showPaimon(true);
  });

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

  // Custom JS drag bypasses Windows DWM native drag -> prevents Windows Snap Layouts / Aero Snap.
  // Lock initial width/height via setBounds() to avoid Electron's Windows DPI-scaling size-growth bug on setPosition().
  ipcMain.on('window:drag-start', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint();
    const b = mainWindow.getBounds();
    dragOffset = {
      dx: cursor.x - b.x,
      dy: cursor.y - b.y,
      width: b.width,
      height: b.height
    };
  });
  ipcMain.on('window:drag-move', () => {
    if (!dragOffset || !mainWindow || mainWindow.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint();
    mainWindow.setBounds({
      x: Math.round(cursor.x - dragOffset.dx),
      y: Math.round(cursor.y - dragOffset.dy),
      width: dragOffset.width,
      height: dragOffset.height
    });
  });
  ipcMain.on('window:drag-end', () => {
    if (!dragOffset) return;
    const lockedW = dragOffset.width;
    const lockedH = dragOffset.height;
    dragOffset = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      const b = mainWindow.getBounds();
      settings.bounds = { x: b.x, y: b.y, width: lockedW, height: lockedH };
      saveSettings(settings);
    }
  });

  ipcMain.handle('screen:snap', async () => captureScreenToClipboard());
  ipcMain.handle('update:get-status', () => updateState);
  ipcMain.handle('update:check', async () => checkForUpdates(true));
  ipcMain.handle('update:install', () => installOrOpenUpdate());

  // Quietly check for updates 5 seconds after launch
  setTimeout(() => {
    checkForUpdates(false);
  }, 5000);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (isQuitting) app.quit();
});
