const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULT_SETTINGS = {
  opacity: 1.0,
  contentProtection: true,
  alwaysOnTop: true,
  muted: true,
  activeTab: 'chatgpt',
  bounds: { width: 520, height: 680 }
};

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'paimon-settings.json');
}

function loadSettings() {
  try {
    const raw = fs.readFileSync(getSettingsPath(), 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      bounds: { ...DEFAULT_SETTINGS.bounds, ...(parsed.bounds || {}) }
    };
  } catch {
    return { ...DEFAULT_SETTINGS, bounds: { ...DEFAULT_SETTINGS.bounds } };
  }
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
}

function resetSettings() {
  const fresh = { ...DEFAULT_SETTINGS, bounds: { ...DEFAULT_SETTINGS.bounds } };
  saveSettings(fresh);
  return fresh;
}

module.exports = { DEFAULT_SETTINGS, loadSettings, saveSettings, resetSettings };
