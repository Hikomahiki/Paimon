const titlebar = document.getElementById('titlebar');
const TABS = {
  chatgpt: {
    btn: document.getElementById('tabChatgpt'),
    webview: document.getElementById('chatgptWebview'),
    label: 'ChatGPT'
  },
  claude: {
    btn: document.getElementById('tabClaude'),
    webview: document.getElementById('claudeWebview'),
    label: 'Claude'
  },
  deepseek: {
    btn: document.getElementById('tabDeepseek'),
    webview: document.getElementById('deepseekWebview'),
    label: 'DeepSeek'
  },
  googleai: {
    btn: document.getElementById('tabGoogleai'),
    webview: document.getElementById('googleaiWebview'),
    label: 'Google AI'
  }
};
const ALL_WEBVIEWS = Object.values(TABS).map((t) => t.webview);

const snapBtn = document.getElementById('snapBtn');
const muteBtn = document.getElementById('muteBtn');
const reloadBtn = document.getElementById('reloadBtn');
const shieldBtn = document.getElementById('shieldBtn');
const settingsBtn = document.getElementById('settingsBtn');
const hideBtn = document.getElementById('hideBtn');
const closeBtn = document.getElementById('closeBtn');
const statusText = document.getElementById('statusText');
const updateBtn = document.getElementById('updateBtn');

const settingsModal = document.getElementById('settingsModal');
const opacityRange = document.getElementById('opacityRange');
const opacityVal = document.getElementById('opacityVal');
const chkProtect = document.getElementById('chkProtect');
const chkTop = document.getElementById('chkTop');
const versionLabel = document.getElementById('versionLabel');
const checkUpdateBtn = document.getElementById('checkUpdateBtn');
const updateModalNote = document.getElementById('updateModalNote');
const resetBtn = document.getElementById('resetBtn');
const closeModalBtn = document.getElementById('closeModalBtn');

let currentSettings = {
  opacity: 1.0,
  contentProtection: true,
  alwaysOnTop: true,
  muted: true,
  activeTab: 'chatgpt'
};
let isSnapping = false;

// Custom JS drag on titlebar (completely prevents Windows Snap Layouts / Aero Snap on top/side edges)
let isDragging = false;
titlebar.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || e.target.closest('button')) return;
  isDragging = true;
  window.paimonAPI.startDrag();
});
window.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  if ((e.buttons & 1) === 0) {
    isDragging = false;
    window.paimonAPI.endDrag();
    return;
  }
  window.paimonAPI.moveDrag();
});
window.addEventListener('mouseup', () => {
  if (!isDragging) return;
  isDragging = false;
  window.paimonAPI.endDrag();
});
window.addEventListener('blur', () => {
  if (!isDragging) return;
  isDragging = false;
  window.paimonAPI.endDrag();
});

function getActiveTabInfo() {
  return TABS[currentSettings.activeTab] || TABS.chatgpt;
}

function getActiveWebview() {
  return getActiveTabInfo().webview;
}

function setStatus(msg) {
  statusText.textContent = msg;
}

function renderUpdateStatus(info) {
  if (!info) return;
  if (info.currentVersion) {
    versionLabel.textContent = `v${info.currentVersion}`;
  }

  updateBtn.classList.remove('downloading');

  if (info.state === 'downloading') {
    updateBtn.textContent = `Đang tải v${info.version || ''} (${info.percent || 0}%)`;
    updateBtn.classList.add('downloading');
    updateBtn.disabled = true;
    updateBtn.classList.remove('hidden');
  } else if (info.state === 'downloaded') {
    updateBtn.textContent = `Cập nhật v${info.version}`;
    updateBtn.disabled = false;
    updateBtn.classList.remove('hidden');
    setStatus(`Đã tải xong Paimon v${info.version} — bấm "Cập nhật" để cài ngay.`);
  } else if (info.state === 'available') {
    updateBtn.textContent = `Tải v${info.version}`;
    updateBtn.disabled = false;
    updateBtn.classList.remove('hidden');
    setStatus(`Đã có bản mới Paimon v${info.version}.`);
  } else {
    updateBtn.classList.add('hidden');
  }

  if (info.message && info.state !== 'idle') {
    updateModalNote.textContent = info.message;
    updateModalNote.classList.remove('hidden');
  } else {
    updateModalNote.classList.add('hidden');
  }
  checkUpdateBtn.disabled = info.state === 'checking' || info.state === 'downloading';
}

function applyStealthCursorAndTooltips(wv) {
  try {
    if (!wv.getAttribute('src')) return;
    wv.insertCSS('*, *::before, *::after { cursor: default !important; }');
    wv.executeJavaScript(`
      (() => {
        if (window.__paimonStealthInjected) return;
        window.__paimonStealthInjected = true;
        document.addEventListener('mouseover', (e) => {
          const el = e.target && e.target.closest ? e.target.closest('[title]') : null;
          if (el) el.removeAttribute('title');
        }, true);
      })();
    `);
  } catch {
    // ignore if webview not ready
  }
}

function applyMuteToAll() {
  const muted = Boolean(currentSettings.muted);
  ALL_WEBVIEWS.forEach((wv) => {
    try {
      if (wv.getAttribute('src')) {
        wv.setAudioMuted(muted);
      }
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
  const nextTab = TABS[tab] ? tab : 'chatgpt';
  currentSettings.activeTab = nextTab;

  Object.entries(TABS).forEach(([key, item]) => {
    const isActive = key === nextTab;
    item.btn.classList.toggle('active', isActive);
    item.webview.classList.toggle('hidden', !isActive);

    // Lazy-load secondary tabs on first visit and keep session alive thereafter
    if (isActive && !item.webview.getAttribute('src') && item.webview.dataset.src) {
      item.webview.setAttribute('src', item.webview.dataset.src);
    }
  });

  if (persist) {
    window.paimonAPI.updateSettings({ activeTab: currentSettings.activeTab });
  }
}

async function pasteIntoActiveWebview() {
  const { webview: wv, label } = getActiveTabInfo();
  try {
    wv.focus();
    // Locate the active, visible, bottom-most chat composer (prevents stale DOM hits in long chats)
    await wv.executeJavaScript(`
      (() => {
        const preferredSelectors = [
          '#prompt-textarea',
          'div.ProseMirror[contenteditable="true"]',
          'textarea#chat-input',
          'div[contenteditable="true"][role="textbox"]',
          'textarea[placeholder]',
          'textarea[aria-label]'
        ];
        const fallbackSelectors = [
          'div[contenteditable="true"]',
          'textarea'
        ];

        const isVisibleComposer = (el) => {
          if (!el || el.disabled || el.readOnly) return false;
          if (el.closest('[aria-hidden="true"]')) return false;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
          const rect = el.getBoundingClientRect();
          return rect.width > 40 && rect.height > 14;
        };

        const pickBottomMost = (selectors) => {
          const seen = new Set();
          const candidates = [];
          for (const sel of selectors) {
            for (const el of document.querySelectorAll(sel)) {
              if (!seen.has(el) && isVisibleComposer(el)) {
                seen.add(el);
                candidates.push({ el, rect: el.getBoundingClientRect() });
              }
            }
          }
          if (!candidates.length) return null;
          candidates.sort((a, b) => b.rect.bottom - a.rect.bottom);
          return candidates[0].el;
        };

        const target = pickBottomMost(preferredSelectors) || pickBottomMost(fallbackSelectors);
        if (!target) return false;

        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        ['pointerdown', 'mousedown', 'mouseup', 'click'].forEach((type) => {
          try {
            target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
          } catch {}
        });
        target.focus({ preventScroll: true });

        if (target.isContentEditable) {
          try {
            const range = document.createRange();
            range.selectNodeContents(target);
            range.collapse(false);
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch {}
        }
        return true;
      })();
    `);

    // Give React / ProseMirror a brief moment to register focus & selection before pasting
    await new Promise((r) => setTimeout(r, 120));
    wv.focus();
    wv.paste();
    setStatus(`Đã chụp màn hình và dán ảnh vào ${label}.`);
  } catch {
    setStatus('Đã chụp màn hình vào clipboard — bấm Ctrl+V để dán.');
  }
}

async function handleSnap() {
  if (isSnapping) return;
  isSnapping = true;
  snapBtn.disabled = true;
  setStatus('Đang chụp màn hình...');
  try {
    const res = await window.paimonAPI.snapToClipboard();
    if (!res || !res.ok) {
      setStatus('Chụp màn hình thất bại: ' + (res?.error || 'không rõ nguyên nhân'));
      return;
    }
    await pasteIntoActiveWebview();
  } finally {
    isSnapping = false;
    snapBtn.disabled = false;
  }
}

ALL_WEBVIEWS.forEach((wv) => {
  wv.addEventListener('dom-ready', () => {
    applyMuteToAll();
    applyStealthCursorAndTooltips(wv);
  });
  wv.addEventListener('did-navigate', () => applyStealthCursorAndTooltips(wv));
  wv.addEventListener('did-navigate-in-page', () => applyStealthCursorAndTooltips(wv));
});

Object.entries(TABS).forEach(([key, item]) => {
  item.btn.addEventListener('click', () => switchTab(key));
});
snapBtn.addEventListener('click', handleSnap);
updateBtn.addEventListener('click', () => window.paimonAPI.installUpdate());
checkUpdateBtn.addEventListener('click', () => window.paimonAPI.checkForUpdates());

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
    const wv = getActiveWebview();
    if (wv.getAttribute('src')) wv.reload();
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
window.paimonAPI.onUpdateStatus((info) => {
  renderUpdateStatus(info);
});

(async () => {
  currentSettings = await window.paimonAPI.getSettings();
  const mod = window.paimonAPI.platform === 'darwin' ? 'Cmd' : 'Ctrl';
  setStatus(`Sẵn sàng — ${mod}+Shift+J để Ẩn/Hiện, ${mod}+Shift+Space để Chụp & Dán.`);
  switchTab(currentSettings.activeTab || 'chatgpt', false);
  applyShieldUI();
  applyMuteToAll();
  const upd = await window.paimonAPI.getUpdateStatus();
  renderUpdateStatus(upd);
})();
