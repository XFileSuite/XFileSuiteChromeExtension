import {
  checkHealth,
  extractVideoAudio,
  getConfig,
  normalizeError,
  ocrImage,
  transcribeAudio,
  translateText,
} from "./shared/protocol.js";

const MENU_IDS = {
  TRANSLATE_SELECTION: "xfs-translate-selection",
  OCR_IMAGE: "xfs-ocr-image",
  OCR_REGION: "xfs-ocr-region",
  ASR_AUDIO: "xfs-asr-audio",
  EXTRACT_VIDEO: "xfs-extract-video",
};

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_IDS.TRANSLATE_SELECTION,
      title: "使用 XFileSuite 翻译选中文字",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.OCR_IMAGE,
      title: "使用 XFileSuite OCR 识别图片文字",
      contexts: ["image"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.OCR_REGION,
      title: "使用 XFileSuite 框选截图 OCR",
      contexts: ["page", "frame", "selection", "image"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.ASR_AUDIO,
      title: "使用 XFileSuite 语音识别此音频",
      contexts: ["audio"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.EXTRACT_VIDEO,
      title: "使用 XFileSuite 提取此视频音频",
      contexts: ["video"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  createMenus();
});

async function sendToTab(tabId, message) {
  if (!tabId) return null;
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content.js"],
      });
      return await chrome.tabs.sendMessage(tabId, message);
    } catch {
      return null;
    }
  }
}

async function fetchUrlAsBase64(url) {
  let res;
  try {
    res = await fetch(url);
  } catch {
    throw normalizeError({
      message: "该网站限制直接读取图片，请改用「区域截图 OCR」（Alt+Shift+O）框选识别。",
    });
  }
  if (!res.ok) {
    throw normalizeError({
      message: `拉取图片失败（HTTP ${res.status}），可改用「区域截图 OCR」（Alt+Shift+O）框选识别。`,
    });
  }
  const mimeType = res.headers.get("content-type")?.split(";")[0] || "application/octet-stream";
  const buffer = await res.arrayBuffer();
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
  const tabId = tab?.id;
  if (!tabId) return;

  switch (info.menuItemId) {
    case MENU_IDS.TRANSLATE_SELECTION:
      await sendToTab(tabId, {
        type: "TRANSLATE_TEXT_IN_PAGE",
        text: info.selectionText || "",
      });
      break;
    case MENU_IDS.OCR_REGION:
      await sendToTab(tabId, { type: "START_REGION_OCR" });
      break;
    case MENU_IDS.OCR_IMAGE:
      await sendToTab(tabId, {
        type: "START_OCR_IMAGE_URL",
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
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  if (command === "start-region-ocr") {
    await sendToTab(tab.id, { type: "START_REGION_OCR" });
  } else if (command === "translate-selection") {
    await sendToTab(tab.id, { type: "TRANSLATE_CURRENT_SELECTION" });
  }
});

async function handleMessage(msg, sender) {
  switch (msg?.type) {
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

    case "CAPTURE_VISIBLE_TAB": {
      const windowId = sender?.tab?.windowId ?? chrome.windows.WINDOW_ID_CURRENT;
      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
        format: "png",
      });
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
        }),
      };

    case "ASR_AUDIO_URL": {
      if (isRestrictedMediaUrl(msg.url)) {
        return {
          ok: false,
          error: {
            code: "POLICY_RESTRICTED",
            message: "根据浏览器商店政策，不支持直接提取该站点媒体，请使用本地文件。",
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
        }),
      };

    case "EXTRACT_VIDEO_AUDIO_URL": {
      if (isRestrictedMediaUrl(msg.url)) {
        return {
          ok: false,
          error: {
            code: "POLICY_RESTRICTED",
            message: "根据浏览器商店政策，不支持直接提取该站点媒体，请使用本地文件。",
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
        }),
      };
    }

    default:
      return { ok: false, error: { code: "UNKNOWN", message: "未知消息类型" } };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleMessage(msg, sender)
    .then((res) => sendResponse(res))
    .catch((err) => sendResponse({ ok: false, error: normalizeError(err) }));
  return true;
});
