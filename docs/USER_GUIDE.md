# XFileSuite Chrome Extension User Guide

> [简体中文版](./USER_GUIDE.zh-CN.md) | [Back to README](../README.md)

The XFileSuite Chrome extension connects strictly over loopback (`127.0.0.1`) to your local **XFileSuite macOS desktop app**. All translation, OCR, speech recognition, and media extraction run locally on your machine with no third-party cloud uploads.

---

## 1. Prerequisites & Pairing

### 1.1 Requirements
- **XFileSuite for macOS** installed and running ([download from xfilesuite.com](https://xfilesuite.com)) with an active VIP entitlement.
- A Chromium-based browser supporting Manifest V3 (Chrome, Edge, Arc, Brave).

### 1.2 Install the Extension
1. Download the latest package: [`xfilesuite-helper-latest.zip`](https://github.com/XFileSuite/XFileSuiteChromeExtension/releases/latest/download/xfilesuite-helper-latest.zip) (or pick a release from [GitHub Releases](https://github.com/XFileSuite/XFileSuiteChromeExtension/releases)).
2. **Unzip** it to a permanent folder (do not delete or move the folder after loading).
3. Open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and choose the unzipped folder.

### 1.3 Pair with XFileSuite
1. Open **XFileSuite** on macOS → **Settings → Browser Extension** and click the **Start** (play) button until the status shows running.
2. Copy the **Service URL** (default `http://127.0.0.1:47890`) and **Pairing Token**.
3. Click the **XFileSuite** icon in Chrome → `⚙` to open **Settings**, paste both values, click **Save Settings**, and click **Test Connection**.
4. *(Optional)* Copy the extension ID from `chrome://extensions/` and paste it into XFileSuite's **Allowed Extension ID** field to restrict access strictly to this extension.

---

## 2. Webpage Translation & Site Rules

Open the popup to the default **Translate** tab:

1. **Languages**: Pick the source language (default `Auto-detect`) and target language; click `⇄` to swap.
2. **Bilingual / Replace switch**: Click either mode to run progressive batch translation (visible viewport first, then the rest of the page). Your last selected mode is remembered.
3. **Restore (`↺`)**: Click the reset icon button on the right to remove page translations and restore all inline selection replacements.
4. **Current Site Rules** (bottom card on the Translate tab):
   - **Disable selection**: Turn off automatic selection translation on specific hosts (e.g., docs or code editors).
   - **Auto-translate on visit**: Automatically translate the current hostname in `Bilingual` or `Replace` mode when opened. Manage or clear all saved rules in **Settings**.

---

## 3. Selection & Input Translation

### 3.1 Four Selection Modes (Mutually Exclusive)
Choose your mode in **Translate → Selection Translation** (2×2 radio cards) or in **Settings**. **Inline replace** is the default:

| Mode | Behavior |
| --- | --- |
| **Inline replace** *(default)* | Replaces selected text directly in-place while preserving DOM structure (lists, links, layout). Shows a floating `Translating...` indicator while running, adds a dashed blue underline, and displays the **Original** text on hover with a **Restore** button. Falls back to a popup card for unsafe nodes (inputs, code blocks, etc.). |
| **Floating icon** | Shows a compact `T` icon near your selection; click to open the translation card. |
| **Auto popup** | Immediately opens a floating translation card after selecting text. |
| **Off** | Disables automatic selection triggers (context menu and `Alt + Shift + T` remain available). |

> The content script injects at `document_end` so selection translation works immediately after DOM parsing completes, without waiting for slow images or third-party scripts.

### 3.2 Input Field Translation
Focus any text input or editable element and press **`Alt + Shift + E`** (or use the context menu) to translate its content in-place with an **Undo** toast.

---

## 4. Screenshot OCR & Local Large Crop Window

Switch to the **Screenshot OCR** tab:

### 4.1 Region Screenshot OCR
1. Choose the recognition language (default `Auto-detect`). Check **Auto-translate capture** if you want to translate immediately and select a target language.
2. Click **Capture Region OCR (`Alt + Shift + O`)**, drag across any area on the page, and release to capture and recognize (press `Esc` to cancel).
3. Same-row text boxes are automatically merged horizontally with spaces to match the desktop app's layout.
4. When a table is detected, **Copy TSV**, **Export CSV**, and **Export TSV** buttons appear automatically.

### 4.2 Image Context Menu
Right-click any webpage image to:
- **OCR This Image**: Recognize text directly (if a site blocks cross-origin fetch, use Region Screenshot OCR instead).
- **Open in XFileSuite**: Send the image straight to the desktop app.

### 4.3 Standalone Local Image Crop Window
Choose or drop a local image to open a **large standalone crop window**:
1. Drag to select the region to recognize and confirm.
2. Inspect and select results in **Block / Word / Character** granularity using click or drag selection (matching the desktop app's explode view).
3. When auto-translation is checked, choose your target language directly inside the window.
4. Copy or export detected tables as **CSV** or **TSV**.

---

## 5. Toolbox (Audio, Video & Text)

Open the **Toolbox** tab to switch between three sub-tabs:

1. **Audio Transcribe**
   - Upload/drop local audio, click `↻` to probe `<audio>` elements and links on the current page, or click **Record** (opens a dedicated tab on first use to grant microphone permission under MV3).
   - Enable **Generate SRT subtitle** and **Bilingual subtitle** to export subtitles.
   - Click **Translate result →** to send transcripts directly to the **Text Translation** sub-tab.
2. **Video to Audio**
   - Pick a local video file or probe `<video>` elements on the current page.
   - Choose output format: `MP3`, `WAV`, or `M4A`.
   - Optionally enable **Auto transcribe**, **Generate SRT subtitle**, and **Bilingual subtitle**.
   - Download the extracted audio or generated SRT file once finished.
3. **Text Translation**
   - Paste or type text for manual translation, with optional **Line by line** comparison mode.

---

## 6. Interface Language, Shortcuts & Troubleshooting

### 6.1 Switch UI Language
Change the extension language anytime in **Settings (`⚙`)**: **English**, **简体中文**, **繁體中文**, **日本語**, **Deutsch**, or **Français**. The popup, options page, and context menus update immediately.

### 6.2 Default Shortcuts
| Action | Default Shortcut |
| --- | --- |
| Translate selected text | `Alt + Shift + T` |
| Start region screenshot OCR | `Alt + Shift + O` |
| Translate active input field | `Alt + Shift + E` |

Customize at `chrome://extensions/shortcuts`.

### 6.3 Troubleshooting
- **Cannot connect / Not connected**: Make sure XFileSuite for macOS is open, the browser extension service is running, and the URL and pairing token match.
- **VIP required (`402`)**: Entitlement checks run in the desktop app; confirm your XFileSuite account has an active VIP plan.
- **Model not installed (`400`)**: Download the required offline OCR or ASR model inside XFileSuite.
- **No response after updating the extension**: Reload the extension in `chrome://extensions/`, then **refresh the target webpage (F5)** so the updated content script injects.
- **Image right-click OCR fails**: Some websites block cross-origin image fetches. Use **Region Screenshot OCR (`Alt + Shift + O`)** instead.
- **Microphone access blocked**: Chrome MV3 popups cannot display mic permission prompts directly; allow access in the dedicated `mic-permission` tab when opened.
- **Restricted pages**: Chrome blocks extensions from running on `chrome://`, Chrome Web Store, and similar system pages.

For more information, visit [xfilesuite.com](https://xfilesuite.com) or review the [Privacy Policy](https://xfilesuite.com/privacy.html).
