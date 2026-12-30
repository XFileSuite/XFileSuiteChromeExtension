# XFileSuite (Chrome Extension)

Official Manifest V3 Chrome extension for **[XFileSuite](https://xfilesuite.com)** — an all-in-one local file workbench for images, PDFs, documents, audio, video, and subtitles.

This extension connects exclusively to your local XFileSuite macOS desktop app over `127.0.0.1` so you can use on-device translation, OCR, speech recognition, and video-to-audio extraction directly in the browser without uploading your content to third-party cloud services.

- **User Guide**: [English](./docs/USER_GUIDE.md) | [简体中文](./docs/USER_GUIDE.zh-CN.md)
- **Website**: <https://xfilesuite.com>
- **Privacy Policy**: <https://xfilesuite.com/privacy.html>
- **Terms of Service**: <https://xfilesuite.com/terms.html>
- **Support**: <mailto:support@xfilesuite.com>
- **License**: [MIT](./LICENSE)

---

## Features

- **Webpage & Site-Rule Translation**
  - Viewport-priority progressive batch translation (`6 → 10 → 15`) so visible content translates first.
  - Segmented **Bilingual / Replace** switch with a one-click **Restore (`↺`)** button.
  - Per-site rules for automatic translation on visit and disabling selection translation on specific hosts.
- **Selection & Input Translation**
  - 4 mutually exclusive selection modes: **Inline replace** *(default)*, **Floating icon**, **Auto popup**, and **Off** (2×2 radio selector in the popup, unified dropdown in Options).
  - **Inline replace** performs structure-preserving in-place DOM replacement (retaining lists, links, and layout), displays a floating `Translating...` indicator while running, adds a dashed underline, and shows the original text on hover with a one-click **Restore** button.
  - Supports **source language** (defaults to `Auto-detect`) and **target language** with one-click swap (`⇄`).
  - Translate the currently focused input box or editable field with `Alt + Shift + E` (with quick Undo toast).
  - Content scripts inject at `document_end` so selection translation works as soon as DOM parsing finishes.
- **Screenshot OCR & Standalone Large Crop Window**
  - Drag to capture any region on the current tab (`Alt + Shift + O`), automatically scaled to screenshot resolution and recognized locally via XFileSuite (with same-row horizontal text merging matching the desktop app).
  - Right-click any webpage image to run **Image OCR** or **Open in XFileSuite**.
  - Drop or select a local image to open the **standalone large crop window** (`ocr-crop.html`) featuring interactive **Block / Word / Character** chip selection, optional auto-translation with target language picker, and automatic **table detection** (`Copy TSV`, `Export CSV`, `Export TSV`).
- **Toolbox (Audio, Video & Text)**
  - **Audio Transcribe**: upload/drop local audio, probe `<audio>` elements/links on the current page, or record via microphone (using a dedicated MV3 permission tab); export **SRT** or **bilingual SRT** subtitles.
  - **Video to Audio**: select local video files or probe `<video>` elements on the current page, extract `MP3` / `WAV` / `M4A` locally, with optional auto-transcription and SRT / bilingual SRT export.
  - **Text Translation**: standalone manual translator tab with **Line by line** comparison mode.
- **6-Language Interface**
  - English (default), 简体中文, 繁體中文, 日本語, Deutsch, and Français, switchable at runtime inside **Settings**.

---

## Requirements

> **Important:** This extension is a local companion client and **requires the XFileSuite macOS desktop app** with an active VIP entitlement. It does not bundle cloud APIs or standalone models.

1. **XFileSuite for macOS** running locally ([download from xfilesuite.com](https://xfilesuite.com)).
2. Local browser extension service enabled inside **XFileSuite → Settings → Browser Extension**.
3. A Chromium-based browser (Chrome, Edge, Arc, Brave) supporting Manifest V3.

---

## Installation & Pairing

### Option A: Download Release ZIP (Recommended)

1. Download **[`xfilesuite-helper-latest.zip`](https://github.com/XFileSuite/XFileSuiteChromeExtension/releases/latest/download/xfilesuite-helper-latest.zip)** (or browse all versions on [GitHub Releases](https://github.com/XFileSuite/XFileSuiteChromeExtension/releases)).
2. **Unzip** it to a permanent folder (do not delete the folder after loading).
3. Open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select the unzipped folder.

### Option B: Clone from Source

1. Clone this repository:
   ```bash
   git clone https://github.com/XFileSuite/XFileSuiteChromeExtension.git
   ```
2. Open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select the cloned directory.

### Pairing with XFileSuite

1. Open **XFileSuite** on macOS → **Settings → Browser Extension** → click **Start** to enable the local service.
2. Copy the **Service URL** (default `http://127.0.0.1:47890`) and **Pairing Token**.
3. Click the **XFileSuite** icon in Chrome → `⚙` (**Settings**), paste both values, click **Save Settings**, then **Test Connection**.

*(Optional)* Paste the extension ID shown in `chrome://extensions/` into XFileSuite's **Allowed Extension ID** field to restrict access solely to this extension.

For detailed walkthroughs and troubleshooting, see the **[User Guide](./docs/USER_GUIDE.md)** or **[简体中文使用说明](./docs/USER_GUIDE.zh-CN.md)**.

---

## Default Shortcuts

| Action | Default Shortcut |
| --- | --- |
| Translate selected text | `Alt + Shift + T` |
| Start region screenshot OCR | `Alt + Shift + O` |
| Translate active input field | `Alt + Shift + E` |

Customize shortcuts at `chrome://extensions/shortcuts`.

---

## Privacy & Security

- **Local-only communication**: All requests go strictly to `http://127.0.0.1:<port>`. No third-party servers, telemetry, or external analytics are used by this extension.
- **Token authentication**: Every API call requires the Bearer pairing token generated by your local XFileSuite app.
- **Server-side entitlement checks**: All VIP gating and credential validation happen inside the XFileSuite desktop app. Modifying or customizing this extension is fully welcome under the MIT License.

---

## Project Structure

Zero build step required — load directly in Chrome and reload after edits.

```text
.
├── manifest.json                 # Manifest V3 configuration, permissions, shortcuts (document_end)
├── background.js                 # Service worker: context menus, commands, capture & API proxy
├── content.js                    # Shadow DOM overlays: inline/popup translation, page trans, region OCR
├── popup.{html,css,js}           # Compact toolbar popup: Translate, Screenshot OCR, Toolbox
├── options.{html,css,js}         # Settings, site rules, language switcher & built-in FAQ
├── ocr-crop.{html,css,js}        # Standalone large OCR crop & interactive chip/table export window
├── mic-permission.{html,js}      # Dedicated tab for Chrome MV3 microphone permission grant
├── shared/
│   ├── protocol.js               # Storage config, migrations, error normalization, /ext/v1/* client
│   ├── i18n.js                   # Runtime 6-language i18n helper
│   └── crop_store.js             # IndexedDB handoff store for local OCR crop images
├── _locales/                     # en, zh_CN, zh_TW, ja, de, fr translation catalogs
├── icons/                        # Extension icons (16 / 48 / 128)
├── scripts/
│   └── package_store_zip.sh      # Build Chrome Web Store / Release runtime zip
├── docs/
│   ├── USER_GUIDE.md             # End-user guide (English)
│   ├── USER_GUIDE.zh-CN.md       # End-user guide (Simplified Chinese)
│   └── chrome-web-store-submission.md
├── LICENSE                       # MIT License
└── README.md
```

---

## Local API Reference (`/ext/v1/*`)

For custom integrations, alternative browsers, or community forks, XFileSuite exposes the following loopback endpoints (requiring `Authorization: Bearer <token>` and an allowed `chrome-extension://` `Origin` when sent from a browser extension):

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/ext/v1/health` | Returns `{ ok, version, vip, capabilities }` |
| `POST` | `/ext/v1/translate` | Single `{ text, targetLanguage, sourceLanguage? }` or batch `{ texts, targetLanguage, sourceLanguage? }` → `{ translatedText \| translatedTexts, detectedSourceLanguage, targetLanguage, engineId }` |
| `POST` | `/ext/v1/ocr` | Body `{ imageBase64, mimeType?, language? }` → `{ text, language, lines, isTable, table? }` |
| `POST` | `/ext/v1/asr` | Body `{ audioBase64?, audioUrl?, fileName?, language?, exportSrt?, bilingualSrt?, targetLanguage? }` → `{ jobId }` |
| `POST` | `/ext/v1/video/extract-audio` | Body `{ videoBase64?, videoUrl?, fileName?, outputFormat?, transcribe?, exportSrt?, bilingualSrt?, targetLanguage? }` → `{ jobId }` |
| `POST` | `/ext/v1/open-file` | Body `{ fileBase64, fileName?, mimeType? }` → opens the file directly in XFileSuite |
| `GET` | `/ext/v1/jobs/:id` | Poll async job status: `{ status, result?, code?, message? }` |
| `GET` | `/ext/v1/downloads/:id?token=...` | Download extracted audio artifact |

### Common Error Codes

- `401 unauthorized` — Missing or invalid pairing token.
- `402 vip_required` — XFileSuite VIP entitlement is required.
- `400 model_not_installed` — Required offline OCR or ASR model has not been downloaded in XFileSuite yet.
- `403 forbidden_origin` — Request origin is not allowed by XFileSuite's configured extension ID filter.

---

## Packaging

```bash
bash scripts/package_store_zip.sh
```

Generates `dist/xfilesuite-helper-v1.0.0.zip` containing only the runtime files required for Chrome Web Store upload or GitHub Releases (documentation and dev scripts are excluded).

---

## Contributing & License

Contributions, forks, and custom extensions are welcome! Feel free to open issues or pull requests on GitHub.

Released under the [MIT License](./LICENSE).
