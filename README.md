<p align="center">
  <img src="assets/paimon-banner.png" alt="Paimon" width="160" />
</p>

<h1 align="center">Paimon</h1>

<p align="center">
  <strong>Silent floating AI assistant pop-up (ChatGPT & Claude) for Windows and macOS.</strong><br/>
  One click from your Desktop or System Tray — always ready, zero API keys required.
</p>

---

## ✨ Features

- **ChatGPT & Claude Side-by-Side**: Switch seamlessly between [ChatGPT](https://chatgpt.com) and [Claude](https://claude.ai) without reloading either conversation. Uses your existing web accounts — **no API keys needed**.
- **One-Click Pop-up Icon**: Launch from your Desktop / Start Menu / Applications, then click the **Paimon icon** in your System Tray (Windows) or Menu Bar (macOS) anytime to pop up or hide the window.
- **Hidden from Screen Sharing & Switchers**: Uses native OS content protection (`WDA_EXCLUDEFROMCAPTURE` on Windows, `NSWindow.sharingType = .none` on macOS) to stay hidden from Zoom, Google Meet, Microsoft Teams, and OBS, as well as the Taskbar / `Alt + Tab` / Dock.
- **Strictly Silent by Default**: Embedded webviews start muted so Paimon never plays unexpected audio during calls.
- **1-Click Screen Capture & Paste**: Press `Ctrl + Shift + Space` (`Cmd + Shift + Space` on macOS) to capture your screen (excluding Paimon) and paste it straight into your active chat.
- **High-Contrast Solid Dark UI**: Crisp white text on a solid dark background with adjustable opacity.

## 📥 Download & Install (No Coding Required)

1. Go to the **[Releases](https://github.com/Hikomahiki/Paimon/releases)** page on the right side of this repository.
2. Download the installer for your system:
   - **Windows**: `Paimon-Setup-x.x.x.exe` (standard installer — creates a **Paimon** icon on your Desktop) or `Paimon-Portable-x.x.x.exe` (run directly without installing).
   - **macOS**: `Paimon-x.x.x-arm64.dmg` (Apple Silicon M1/M2/M3/M4) or `Paimon-x.x.x-x64.dmg` (Intel Mac) — open and drag **Paimon** to **Applications**.
3. Double-click the **Paimon** icon to open, sign in to ChatGPT and/or Claude, and you're ready to go!

> **Note for first launch**: Because this is a free community build without a paid code-signing certificate, Windows SmartScreen may show *"Windows protected your PC"* (click **More info → Run anyway**), and macOS may ask you to right-click **Paimon → Open** on the first launch.

## ⌨️ Keyboard Shortcuts

| Action | Windows | macOS |
| :--- | :--- | :--- |
| **Show / Hide Paimon** | `Ctrl + Shift + J` *(or click Tray icon)* | `Cmd + Shift + J` *(or click Menu Bar icon)* |
| **Capture Screen & Paste** | `Ctrl + Shift + Space` | `Cmd + Shift + Space` |

## 🛠️ Run from Source (Developers)

```bash
git clone https://github.com/Hikomahiki/Paimon.git
cd Paimon
npm install
npm start
```

---

## 🇻🇳 Hướng dẫn nhanh (Tiếng Việt)

**Paimon** là trợ lý AI dạng cửa sổ pop-up nổi (tích hợp sẵn **ChatGPT** và **Claude** bản web, không cần API Key), tự ẩn khỏi chia sẻ màn hình (Zoom, Meet, Teams, OBS) và ẩn khỏi Taskbar / `Alt + Tab`.

1. Vào mục **[Releases](https://github.com/Hikomahiki/Paimon/releases)** tải file cài đặt:
   - **Windows**: Tải `Paimon-Setup-x.x.x.exe` (hoặc bản chạy ngay `Paimon-Portable-x.x.x.exe`).
   - **macOS**: Tải file `.dmg` phù hợp rồi kéo vào **Applications**.
2. Bấm đúp icon **Paimon** để mở. Khi ẩn xuống, chỉ cần bấm vào **icon Paimon nhỏ ở góc khay hệ thống** (hoặc nhấn `Ctrl + Shift + J` / `Cmd + Shift + J`) để bật lại ngay lập tức.
3. Nhấn `Ctrl + Shift + Space` (`Cmd + Shift + Space` trên Mac) để chụp màn hình và tự dán thẳng vào khung chat ChatGPT hoặc Claude.
