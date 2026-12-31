import { sendToTab, validTabId } from "./shared/tabs.js";
import { getCurrentLocale, getFlatMessages, initI18n, t } from "./shared/i18n.js";
import {
  checkHealth,
  extractVideoAudio,
  getConfig,
  normalizeError,
  ocrImage,
  openFileInApp,
  transcribeAudio,
  translateBatch,
  translateText,
} from "./shared/protocol.js";

const MENU_IDS = {
  TRANSLATE_SELECTION: "xfs-translate-selection",
  TRANSLATE_INPUT: "xfs-translate-input",
  TRANSLATE_PAGE: "xfs-translate-page",
  TRANSLATE_PAGE_REPLACE: "xfs-translate-page-replace",
  OCR_IMAGE: "xfs-ocr-image",
  OCR_REGION: "xfs-ocr-region",
  OCR_REGION_TRANSLATE: "xfs-ocr-region-translate",
  OPEN_IMAGE_IN_APP: "xfs-open-image-in-app",
  ASR_AUDIO: "xfs-asr-audio",
  EXTRACT_VIDEO: "xfs-extract-video",
};

async function createMenus() {
  await initI18n();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_IDS.TRANSLATE_SELECTION,
      title: t("menuTranslateSelection"),
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.TRANSLATE_INPUT,
      title: t("menuTranslateInput"),
      contexts: ["editable"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.TRANSLATE_PAGE,
      title: t("menuTranslatePageBilingual"),
      contexts: ["page", "frame"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.TRANSLATE_PAGE_REPLACE,
      title: t("menuTranslatePageReplace"),
      contexts: ["page", "frame"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.OCR_IMAGE,
      title: t("menuOcrImage"),
      contexts: ["image"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.OPEN_IMAGE_IN_APP,
      title: t("menuOpenImageInApp"),
      contexts: ["image"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.OCR_REGION,
      title: t("menuOcrRegion"),
      contexts: ["page", "frame", "selection", "image"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.OCR_REGION_TRANSLATE,
      title: t("menuOcrRegionTranslate"),
      contexts: ["page", "frame", "image"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.ASR_AUDIO,
      title: t("menuAsrAudio"),
      contexts: ["audio"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.EXTRACT_VIDEO,
      title: t("menuExtractVideo"),
      contexts: ["video"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  createMenus();
});

chrome.runtime.onStartup.addListener(() => {
  createMenus();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.uiLanguage) {
    createMenus();
  }
});

async function fetchUrlAsBase64(url, maxBytes = 20 * 1024 * 1024) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw normalizeError({ message: t("errInvalidImageUrl") });
  }
  if (!["http:", "https:", "data:"].includes(parsed.protocol)) {
    throw normalizeError({ message: t("errUnsupportedImageProtocol") });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let res;
  try {
    res = await fetch(url, { signal: controller.signal });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw normalizeError({ message: t("errImageFetchTimeout") });
    }
    throw normalizeError({ message: t("errImageFetchBlocked") });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw normalizeError({ message: t("errImageFetchHttp", res.status) });
  }
  const declaredLen = Number(res.headers.get("content-length") || "0");
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    throw normalizeError({
      message: t("errImageTooLargeMax", Math.round(maxBytes / 1024 / 1024)),
    });
  }
  const mimeType = res.headers.get("content-type")?.split(";")[0] || "application/octet-stream";
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > maxBytes) {
    throw normalizeError({
      message: t("errImageTooLargeMax", Math.round(maxBytes / 1024 / 1024)),
    });
  }
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return {
    base64: btoa(binary),
    mimeType,
    size: bytes.length,
  };
}

function isRestrictedMediaUrl(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
  } catch {
    return false;
  }
}

function guessFileName(url, fallback) {
  try {
    const u = new URL(url);
    const name = u.pathname.split("/").filter(Boolean).pop();
    if (name && name.includes(".")) return decodeURIComponent(name);
  } catch {
    // ignore
  }
  return fallback;
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  let tabId = validTabId(tab?.id) ? tab.id : null;
  if (tabId === null) {
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (validTabId(activeTab?.id) && info.pageUrl && activeTab.url === info.pageUrl) {
        tabId = activeTab.id;
      }
    } catch {
      // ignore
    }
  }
  if (tabId === null) return;
  try {
    switch (info.menuItemId) {
      case MENU_IDS.TRANSLATE_SELECTION:
        await sendToTab(tabId, {
          type: "TRANSLATE_TEXT_IN_PAGE",
          text: info.selectionText || "",
        });
        break;
      case MENU_IDS.TRANSLATE_INPUT:
        await sendToTab(tabId, { type: "TRANSLATE_ACTIVE_INPUT" });
        break;
      case MENU_IDS.TRANSLATE_PAGE:
        await sendToTab(tabId, {
          type: "START_PAGE_TRANSLATION",
          mode: "bilingual",
          showFeedback: true,
        });
        break;
      case MENU_IDS.TRANSLATE_PAGE_REPLACE:
        await sendToTab(tabId, {
          type: "START_PAGE_TRANSLATION",
          mode: "replace",
          showFeedback: true,
        });
        break;
      case MENU_IDS.OCR_REGION:
        await sendToTab(tabId, { type: "START_REGION_OCR", autoTranslate: false });
        break;
      case MENU_IDS.OCR_REGION_TRANSLATE:
        await sendToTab(tabId, { type: "START_REGION_OCR", autoTranslate: true });
        break;
      case MENU_IDS.OCR_IMAGE:
        await sendToTab(tabId, {
          type: "START_OCR_IMAGE_URL",
          url: info.srcUrl || "",
        });
        break;
      case MENU_IDS.OPEN_IMAGE_IN_APP:
        await sendToTab(tabId, {
          type: "START_OPEN_IMAGE_IN_APP",
          url: info.srcUrl || "",
        });
        break;
      case MENU_IDS.ASR_AUDIO:
        await sendToTab(tabId, {
          type: "START_ASR_AUDIO_URL",
          url: info.srcUrl || "",
        });
        break;
      case MENU_IDS.EXTRACT_VIDEO:
        await sendToTab(tabId, {
          type: "START_EXTRACT_VIDEO_URL",
          url: info.srcUrl || "",
        });
        break;
      default:
        break;
    }
  } catch {
    // Ignore errors when tab closes or is a restricted system page.
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!validTabId(tab?.id)) return;
    if (command === "start-region-ocr") {
      await sendToTab(tab.id, { type: "START_REGION_OCR" });
    } else if (command === "translate-selection") {
      await sendToTab(tab.id, { type: "TRANSLATE_CURRENT_SELECTION" });
    } else if (command === "translate-input") {
      await sendToTab(tab.id, { type: "TRANSLATE_ACTIVE_INPUT" });
    }
  } catch {
    // Ignore command dispatch errors on protected pages.
  }
});

async function handleMessage(msg, sender) {
  await initI18n();
  switch (msg?.type) {
    case "GET_I18N_MESSAGES":
      return {
        ok: true,
        data: { locale: getCurrentLocale(), messages: getFlatMessages() },
      };

    case "GET_CONFIG":
      return { ok: true, data: await getConfig() };

    case "CHECK_HEALTH":
      return { ok: true, data: await checkHealth(msg.config) };

    case "OPEN_OPTIONS":
      await chrome.runtime.openOptionsPage();
      return { ok: true };

    case "TRANSLATE_TEXT":
      return {
        ok: true,
        data: await translateText({
          text: msg.text,
          targetLanguage: msg.targetLanguage,
          sourceLanguage: msg.sourceLanguage,
        }),
      };

    case "TRANSLATE_BATCH":
      return {
        ok: true,
        data: await translateBatch({
          texts: msg.texts,
          targetLanguage: msg.targetLanguage,
          sourceLanguage: msg.sourceLanguage,
        }),
      };

    case "CAPTURE_VISIBLE_TAB": {
      const windowId = sender.tab?.windowId;
      const isCurrentTab = async () => {
        if (!validTabId(sender.tab?.id) || !Number.isInteger(windowId)) return false;
        const [active] = await chrome.tabs.query({ active: true, windowId });
        return active?.id === sender.tab.id;
      };
      if (!await isCurrentTab()) throw new Error(t("errProtectedPageOcr"));
      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
        format: "png",
      });
      if (!await isCurrentTab()) throw new Error(t("errProtectedPageOcr"));
      return { ok: true, data: { dataUrl } };
    }

    case "OCR_IMAGE_DATA":
      return {
        ok: true,
        data: await ocrImage({
          imageBase64: msg.imageBase64,
          mimeType: msg.mimeType || "image/png",
          language: msg.language || "auto",
        }),
      };

    case "OPEN_IMAGE_URL_IN_APP": {
      const { base64, mimeType } = await fetchUrlAsBase64(msg.url);
      const extFromMime = mimeType.includes("/") ? mimeType.split("/")[1].replace("jpeg", "jpg") : "png";
      const fileName = guessFileName(msg.url, `web-image.${extFromMime}`);
      return {
        ok: true,
        data: await openFileInApp({
          fileBase64: base64,
          fileName,
          mimeType,
        }),
      };
    }

    case "OCR_IMAGE_URL": {
      const { base64, mimeType } = await fetchUrlAsBase64(msg.url);
      return {
        ok: true,
        data: await ocrImage({
          imageBase64: base64,
          mimeType,
          language: msg.language || "auto",
        }),
      };
    }

    case "ASR_AUDIO_DATA":
      return {
        ok: true,
        data: await transcribeAudio({
          audioBase64: msg.audioBase64,
          mimeType: msg.mimeType || "audio/webm",
          fileName: msg.fileName || "audio.webm",
          language: msg.language || "auto",
          exportSrt: Boolean(msg.exportSrt),
          bilingualTargetLanguage: msg.bilingualTargetLanguage,
        }),
      };

    case "ASR_AUDIO_URL": {
      if (isRestrictedMediaUrl(msg.url)) {
        return {
          ok: false,
          error: {
            code: "POLICY_RESTRICTED",
            message: t("errPolicyRestricted"),
          },
        };
      }
      const fileName = guessFileName(msg.url, "audio.mp3");
      return {
        ok: true,
        data: await transcribeAudio({
          audioUrl: msg.url,
          fileName,
          language: msg.language || "auto",
          exportSrt: Boolean(msg.exportSrt),
          bilingualTargetLanguage: msg.bilingualTargetLanguage,
        }),
      };
    }

    case "EXTRACT_VIDEO_AUDIO_DATA":
      return {
        ok: true,
        data: await extractVideoAudio({
          videoBase64: msg.videoBase64,
          fileName: msg.fileName || "video.mp4",
          outputFormat: msg.outputFormat || "mp3",
          transcribe: Boolean(msg.transcribe),
          exportSrt: Boolean(msg.exportSrt),
          bilingualTargetLanguage: msg.bilingualTargetLanguage,
        }),
      };

    case "EXTRACT_VIDEO_AUDIO_URL": {
      if (isRestrictedMediaUrl(msg.url)) {
        return {
          ok: false,
          error: {
            code: "POLICY_RESTRICTED",
            message: t("errPolicyRestricted"),
          },
        };
      }
      const fileName = guessFileName(msg.url, "video.mp4");
      return {
        ok: true,
        data: await extractVideoAudio({
          videoUrl: msg.url,
          fileName,
          outputFormat: msg.outputFormat || "mp3",
          transcribe: Boolean(msg.transcribe),
          exportSrt: Boolean(msg.exportSrt),
          bilingualTargetLanguage: msg.bilingualTargetLanguage,
        }),
      };
    }

    default:
      return { ok: false, error: { code: "UNKNOWN", message: t("errUnknownMessage") } };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender?.id && sender.id !== chrome.runtime.id) return false;
  handleMessage(msg, sender)
    .then((res) => sendResponse(res))
    .catch((err) => sendResponse({ ok: false, error: normalizeError(err) }));
  return true;
});
