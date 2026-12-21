const tabChatgpt = document.getElementById('tabChatgpt');
const tabClaude = document.getElementById('tabClaude');
const chatgptWebview = document.getElementById('chatgptWebview');
const claudeWebview = document.getElementById('claudeWebview');

const snapBtn = document.getElementById('snapBtn');
const muteBtn = document.getElementById('muteBtn');
const reloadBtn = document.getElementById('reloadBtn');
const shieldBtn = document.getElementById('shieldBtn');
const settingsBtn = document.getElementById('settingsBtn');
const hideBtn = document.getElementById('hideBtn');
const closeBtn = document.getElementById('closeBtn');
const statusText = document.getElementById('statusText');

const settingsModal = document.getElementById('settingsModal');
const opacityRange = document.getElementById('opacityRange');
const opacityVal = document.getElementById('opacityVal');
const chkProtect = document.getElementById('chkProtect');
const chkTop = document.getElementById('chkTop');
const resetBtn = document.getElementById('resetBtn');
const closeModalBtn = document.getElementById('closeModalBtn');

let currentSettings = {
  opacity: 1.0,
  contentProtection: true,
  alwaysOnTop: true,
  muted: true,
  activeTab: 'chatgpt'
};

function getActiveWebview() {
  return currentSettings.activeTab === 'claude' ? claudeWebview : chatgptWebview;
}

function setStatus(msg) {
  statusText.textContent = msg;
}

function applyMuteToAll() {
  const muted = Boolean(currentSettings.muted);
  [chatgptWebview, claudeWebview].forEach((wv) => {
    try {
      wv.setAudioMuted(muted);
    } catch {
      // webview not ready yet
    }
  });
  muteBtn.textContent = muted ? 'Im lặng' : 'Đang bật loa';
  muteBtn.classList.toggle('btn-warn', muted);
}

function applyShieldUI() {
  const protectedOn = Boolean(currentSettings.contentProtection);
  shieldBtn.textContent = protectedOn ? 'Ẩn Share' : 'Đang lộ Share';
  shieldBtn.classList.toggle('btn-safe', protectedOn);
  shieldBtn.classList.toggle('btn-warn', !protectedOn);
}

function switchTab(tab, persist = true) {
  currentSettings.activeTab = tab === 'claude' ? 'claude' : 'chatgpt';
  const isClaude = currentSettings.activeTab === 'claude';

  tabChatgpt.classList.toggle('active', !isClaude);
  tabClaude.classList.toggle('active', isClaude);
  chatgptWebview.classList.toggle('hidden', isClaude);
  claudeWebview.classList.toggle('hidden', !isClaude);

  if (persist) {
    window.paimonAPI.updateSettings({ activeTab: currentSettings.activeTab });
  }
}

async function pasteIntoActiveWebview() {
  const wv = getActiveWebview();
  try {
    wv.focus();
    await wv.executeJavaScript(`
      (() => {
        const el = document.querySelector('#prompt-textarea, div[contenteditable="true"], textarea');
        if (el) el.focus();
      })();
    `);
    wv.paste();
    setStatus('Đã chụp màn hình và dán ảnh vào khung chat.');
  } catch {
    setStatus('Đã chụp màn hình vào clipboard — bấm Ctrl+V để dán.');
  }
}

async function handleSnap() {
  setStatus('Đang chụp màn hình...');
  const res = await window.paimonAPI.snapToClipboard();
  if (!res || !res.ok) {
    setStatus('Chụp màn hình thất bại: ' + (res?.error || 'không rõ nguyên nhân'));
    return;
  }
  await pasteIntoActiveWebview();
}

[chatgptWebview, claudeWebview].forEach((wv) => {
  wv.addEventListener('dom-ready', () => {
    applyMuteToAll();
  });
});

tabChatgpt.addEventListener('click', () => switchTab('chatgpt'));
tabClaude.addEventListener('click', () => switchTab('claude'));
snapBtn.addEventListener('click', handleSnap);

muteBtn.addEventListener('click', async () => {
  currentSettings = await window.paimonAPI.updateSettings({ muted: !currentSettings.muted });
  applyMuteToAll();
});

shieldBtn.addEventListener('click', async () => {
  currentSettings = await window.paimonAPI.updateSettings({
    contentProtection: !currentSettings.contentProtection
  });
  chkProtect.checked = Boolean(currentSettings.contentProtection);
  applyShieldUI();
});

reloadBtn.addEventListener('click', () => {
  try {
    getActiveWebview().reload();
  } catch {}
});

hideBtn.addEventListener('click', () => window.paimonAPI.hideWindow());
closeBtn.addEventListener('click', () => window.paimonAPI.hideWindow());

settingsBtn.addEventListener('click', () => {
  opacityRange.value = Math.round((currentSettings.opacity || 1) * 100);
  opacityVal.textContent = opacityRange.value + '%';
  chkProtect.checked = Boolean(currentSettings.contentProtection);
  chkTop.checked = Boolean(currentSettings.alwaysOnTop);
  settingsModal.classList.remove('hidden');
});

closeModalBtn.addEventListener('click', () => settingsModal.classList.add('hidden'));

opacityRange.addEventListener('input', async () => {
  const val = Number(opacityRange.value);
  opacityVal.textContent = val + '%';
  currentSettings = await window.paimonAPI.updateSettings({ opacity: val / 100 });
});

chkProtect.addEventListener('change', async () => {
  currentSettings = await window.paimonAPI.updateSettings({ contentProtection: chkProtect.checked });
  applyShieldUI();
});

chkTop.addEventListener('change', async () => {
  currentSettings = await window.paimonAPI.updateSettings({ alwaysOnTop: chkTop.checked });
});

resetBtn.addEventListener('click', async () => {
  currentSettings = await window.paimonAPI.resetSettings();
  opacityRange.value = Math.round((currentSettings.opacity || 1) * 100);
  opacityVal.textContent = opacityRange.value + '%';
  chkProtect.checked = Boolean(currentSettings.contentProtection);
  chkTop.checked = Boolean(currentSettings.alwaysOnTop);
  applyShieldUI();
  applyMuteToAll();
  switchTab(currentSettings.activeTab, false);
});

window.paimonAPI.onTriggerSnap(() => {
  pasteIntoActiveWebview();
});

(async () => {
  currentSettings = await window.paimonAPI.getSettings();
  const mod = window.paimonAPI.platform === 'darwin' ? 'Cmd' : 'Ctrl';
  setStatus(`Sẵn sàng — ${mod}+Shift+J để Ẩn/Hiện, ${mod}+Shift+Space để Chụp & Dán.`);
  switchTab(currentSettings.activeTab || 'chatgpt', false);
  applyShieldUI();
  applyMuteToAll();
})();
