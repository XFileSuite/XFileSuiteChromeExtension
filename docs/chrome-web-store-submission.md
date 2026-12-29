# Chrome Web Store Submission Kit

本文档提供 **XFileSuite Helper** 提交 Chrome Web Store 审核时可直接复制使用的中英文文案、权限理由与隐私合规说明。

---

## 1. Store Listing（商店列表）

### English
- **Name**: `XFileSuite Helper`
- **Summary (≤ 132 chars)**: `Local companion for XFileSuite macOS app: on-device selection translation, region OCR, audio transcription & audio track extraction.`
- **Description**:
```text
XFileSuite Helper is the official local companion extension for the XFileSuite macOS desktop application (https://xfilesuite.com).

All processing runs locally on your Mac through XFileSuite's loopback server (127.0.0.1). Your selected text, screenshots, audio, and media files are never uploaded to third-party cloud servers.

Requirements:
- XFileSuite for macOS desktop app with an active VIP entitlement.
- Local browser extension service enabled in XFileSuite → Settings → Browser Extension.

Key Features:
- Selection Translation: Select text on any webpage to translate locally with auto language detection, source/target language switching, and one-click swap (Alt+Shift+T).
- Region Screenshot OCR: Drag to select any area on the current tab to recognize text locally (Alt+Shift+O), then copy or translate the result in one click.
- Image Context-Menu OCR: Right-click images on standard webpages to extract text locally.
- Audio Speech Recognition: Select or drop local audio files, detect direct HTML5 <audio> elements/links on standard pages, or record via microphone for local transcription.
- Video Audio Extraction: Extract audio tracks (MP3 / WAV / M4A) locally from user-selected video files or direct HTML5 <video> sources, with optional automatic transcription.

Note: In compliance with Chrome Web Store policies, media extraction from YouTube is not supported.
```

### 中文
- **名称**：`XFileSuite Helper`
- **简短说明**：`配合 XFileSuite macOS 桌面端使用，在浏览器内本地完成划词翻译、区域截图 OCR、音频识别与音轨提取。`
- **详细说明**：参考 `README.md` 功能说明（**不要**宣传“下载网页视频”，统一表述为“提取音频与离线语音识别”）。

---

## 2. Single Purpose Description（单一用途声明）

> Copy into **Privacy → Single purpose**:

```text
This extension acts as a local browser companion for the XFileSuite macOS desktop application, allowing users to send user-selected webpage text, screenshot regions, images, and audio/video files strictly to their local XFileSuite loopback server (127.0.0.1) for on-device translation, OCR, speech recognition, and audio extraction.
```

---

## 3. Permission Justifications（权限理由）

| Permission | Justification (copy to Chrome Web Store dashboard) |
| --- | --- |
| `storage` | Stores user preferences locally in Chrome (local server URL, pairing token, default source/target languages, and selection translation mode). |
| `activeTab` | Captures the visible tab area only when the user explicitly triggers Region Screenshot OCR (`Alt+Shift+O` or popup button), and communicates with the active tab for translation and direct HTML5 media probing. |
| `contextMenus` | Adds right-click context menu items for translating selected text, running OCR on images/regions, transcribing audio, and extracting audio tracks from direct HTML5 media elements. |
| `scripting` | Injects `content.js` on demand into already-open standard tabs when the user triggers a command right after installing or reloading the extension. |
| `host_permissions` (`http://127.0.0.1/*`, `http://localhost/*`) | Allows the background service worker to communicate exclusively with the user's locally running XFileSuite macOS desktop server (`127.0.0.1`). |
| `content_scripts` (`<all_urls>`) | Renders the Shadow DOM selection translation icon/popover, region OCR cropping overlay, and responds to user-triggered probing on standard web pages. |

---

## 4. Privacy Practices & Privacy Policy Addendum

### Chrome Web Store Dashboard Declarations
- **Data collected**: None sent to the developer or any third party. All data stays strictly between the browser and the user's local `127.0.0.1` XFileSuite desktop process.
- **No remote code**: All scripts are bundled inside the extension package.
- **Do not sell/transfer user data**: Checked / Certified.

### Suggested Addendum for `https://xfilesuite.com/privacy.html`

**English:**
> **XFileSuite Helper (Chrome Extension):** The extension communicates solely with your locally running XFileSuite macOS desktop application over loopback (`127.0.0.1`) using a user-configured pairing token. Webpage text, screenshots, audio, and media you explicitly choose to process are never transmitted to external servers, analytics services, or third parties.

**中文：**
> **XFileSuite Helper（Chrome 扩展）：** 本扩展仅通过本机回环地址（`127.0.0.1`）与用户本地运行的 XFileSuite macOS 桌面端应用通信，并使用用户配置的配对 Token 进行鉴权。你主动发起处理的网页文本、截图区域、音频与媒体文件不会上传至任何外部服务器、统计服务或第三方。

---

## 5. Reviewer Test Instructions（审核员测试说明）

> Paste into **Test instructions** in the Chrome Web Store Developer Dashboard (and attach a 30–60s screen recording demonstrating pairing, selection translation, and region OCR):

```text
XFileSuite Helper is a companion extension for the XFileSuite macOS desktop application (https://xfilesuite.com). It has no standalone cloud backend and requires the macOS app to perform on-device processing.

To test with the macOS app:
1. Install and launch XFileSuite on macOS (macOS 15+ recommended for Apple on-device Translation).
2. Open XFileSuite -> Settings -> Browser Extension, enable the local service (requires VIP/trial access).
3. Copy the Service URL (default http://127.0.0.1:47890) and Pairing Token.
4. Click the extension icon -> Options (gear icon), paste both values, save, and click "Test Connection".
5. On any standard https:// webpage, select text to test translation or press Alt+Shift+O for region screenshot OCR.

Note: Without the local XFileSuite macOS app running, the extension intentionally displays a "not connected" status with pairing instructions in the Options page.
```

---

## 6. Packaging Command

Run from the repository root:

```bash
bash scripts/package_store_zip.sh
```

The store-ready archive will be created at `dist/xfilesuite-helper-v1.0.0.zip`.
