export const DEFAULT_CONFIG = {
  baseUrl: "http://127.0.0.1:47890",
  token: "",
  sourceLanguage: "auto",
  targetLanguage: "zh-Hans",
  ocrLanguage: "auto",
  selectionMode: "icon", // "icon" | "auto" | "off"
};

export const OCR_LANGUAGES = [
  { code: "auto", label: "自动识别" },
  { code: "cjk", label: "中文 / 日文 / 英文（CJK）" },
  { code: "latin", label: "拉丁语系（英/法/德/西）" },
];

export const LANGUAGES = [
  { code: "zh-Hans", label: "简体中文" },
  { code: "zh-Hant", label: "繁體中文" },
  { code: "en", label: "English" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "es", label: "Español" },
];

export const SOURCE_LANGUAGES = [
  { code: "auto", label: "自动检测" },
  ...LANGUAGES,
];

export const ERROR_CODES = {
  APP_UNREACHABLE: "APP_UNREACHABLE",
  UNAUTHORIZED: "UNAUTHORIZED",
  VIP_REQUIRED: "VIP_REQUIRED",
  MODEL_NOT_INSTALLED: "MODEL_NOT_INSTALLED",
  UNKNOWN: "UNKNOWN",
};

export async function getConfig() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_CONFIG));
  return { ...DEFAULT_CONFIG, ...stored };
}

export async function saveConfig(partial) {
  const current = await getConfig();
  const next = { ...current, ...partial };
  if (typeof next.baseUrl === "string") {
    next.baseUrl = next.baseUrl.trim().replace(/\/+$/, "") || DEFAULT_CONFIG.baseUrl;
  }
  await chrome.storage.local.set(next);
  return next;
}

export function normalizeError(err, fallbackStatus) {
  if (err && err.code && Object.values(ERROR_CODES).includes(err.code)) {
    return err;
  }
  const status = err?.status ?? fallbackStatus;
  const serverCode = err?.serverCode || err?.body?.code || "";
  const message = err?.message || err?.body?.message || "请求失败";

  if (status === 401) {
    return {
      code: ERROR_CODES.UNAUTHORIZED,
      message: "Token 无效或已过期，请在设置中重新配对。",
      actionLabel: "打开设置",
      actionType: "open_options",
    };
  }
  if (
    status === 402 ||
    (status === 403 && serverCode === "vip_required") ||
    serverCode === "vip_required"
  ) {
    return {
      code: ERROR_CODES.VIP_REQUIRED,
      message: message || "此功能需要 XFileSuite VIP 权限。",
      actionLabel: "前往开通 VIP",
      actionUrl: "xfilesuite://vip",
    };
  }
  if (serverCode === "model_not_installed") {
    return {
      code: ERROR_CODES.MODEL_NOT_INSTALLED,
      message: message || "本地 AI 模型尚未下载，请先在 XFileSuite 中下载。",
      actionLabel: "前往下载模型",
      actionUrl: "xfilesuite://models",
    };
  }
  if (err?.isNetworkError || err instanceof TypeError) {
    return {
      code: ERROR_CODES.APP_UNREACHABLE,
      message: "无法连接到 XFileSuite 本地服务，请确认 App 已启动并开启扩展服务。",
      actionLabel: "启动 XFileSuite",
      actionUrl: "xfilesuite://open",
    };
  }
  return {
    code: ERROR_CODES.UNKNOWN,
    message,
  };
}

function buildHeaders(config) {
  const headers = { "Content-Type": "application/json" };
  if (config.token && config.token.trim()) {
    headers.Authorization = `Bearer ${config.token.trim()}`;
  }
  return headers;
}

async function requestJson(config, path, options = {}, timeoutMs = 30000) {
  const url = `${config.baseUrl}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: { ...buildHeaders(config), ...(options.headers || {}) },
      signal: controller.signal,
    });
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { message: text };
    }
    if (!res.ok) {
      throw normalizeError(
        {
          status: res.status,
          serverCode: body?.code,
          message: body?.message || body?.error || `HTTP ${res.status}`,
          body,
        },
        res.status
      );
    }
    return body;
  } catch (err) {
    if (err && err.code) throw err;
    if (err?.name === "AbortError") {
      throw normalizeError({ message: "请求超时，请稍后重试。" });
    }
    throw normalizeError({ isNetworkError: true, message: err?.message });
  } finally {
    clearTimeout(timer);
  }
}

async function pollJobIfNeeded(config, data, timeoutMs = 120000) {
  if (!data || !data.jobId) return data;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 1200));
    const job = await requestJson(
      config,
      `/ext/v1/jobs/${encodeURIComponent(data.jobId)}`,
      { method: "GET" },
      15000
    );
    if (job.status === "completed" || job.status === "succeeded" || job.done) {
      return job.result ?? job;
    }
    if (job.status === "failed" || job.error) {
      throw normalizeError({
        serverCode: job.code,
        message: job.message || job.error || "后台任务执行失败。",
        body: job,
      });
    }
  }
  throw normalizeError({ message: "任务处理超时，请稍后在 XFileSuite 中查看。" });
}

export async function checkHealth(overrideConfig) {
  const config = overrideConfig || (await getConfig());
  return requestJson(config, "/ext/v1/health", { method: "GET" }, 5000);
}

export async function translateText({ text, targetLanguage, sourceLanguage } = {}) {
  const config = await getConfig();
  const target = targetLanguage || config.targetLanguage || "zh-Hans";
  const rawSource = sourceLanguage ?? config.sourceLanguage ?? "auto";
  const normalizedSource = rawSource && rawSource !== "auto" ? rawSource : undefined;
  const clean = (text || "").trim();
  if (!clean) {
    throw { code: ERROR_CODES.UNKNOWN, message: "没有可翻译的文本。" };
  }
  return requestJson(
    config,
    "/ext/v1/translate",
    {
      method: "POST",
      body: JSON.stringify({
        text: clean,
        targetLanguage: target,
        ...(normalizedSource ? { sourceLanguage: normalizedSource } : {}),
      }),
    },
    30000
  );
}

export async function ocrImage({ imageBase64, mimeType = "image/png", language } = {}) {
  const config = await getConfig();
  if (!imageBase64) {
    throw { code: ERROR_CODES.UNKNOWN, message: "未获取到图片数据。" };
  }
  const lang = language || config.ocrLanguage || "auto";
  const data = await requestJson(
    config,
    "/ext/v1/ocr",
    {
      method: "POST",
      body: JSON.stringify({ imageBase64, mimeType, language: lang }),
    },
    60000
  );
  return pollJobIfNeeded(config, data, 120000);
}

export async function transcribeAudio({
  audioBase64,
  audioUrl,
  mimeType = "audio/webm",
  fileName = "audio.webm",
  language = "auto",
} = {}) {
  const config = await getConfig();
  if (!audioBase64 && !audioUrl) {
    throw { code: ERROR_CODES.UNKNOWN, message: "请先选择音频文件或录制语音。" };
  }
  const data = await requestJson(
    config,
    "/ext/v1/asr",
    {
      method: "POST",
      body: JSON.stringify({
        ...(audioBase64 ? { audioBase64 } : {}),
        ...(audioUrl ? { audioUrl } : {}),
        mimeType,
        fileName,
        language,
      }),
    },
    90000
  );
  return pollJobIfNeeded(config, data, 180000);
}

export async function extractVideoAudio({
  videoBase64,
  videoUrl,
  fileName = "video.mp4",
  outputFormat = "mp3",
  transcribe = false,
} = {}) {
  const config = await getConfig();
  if (!videoBase64 && !videoUrl) {
    throw { code: ERROR_CODES.UNKNOWN, message: "请先选择视频文件或网页视频。" };
  }
  const data = await requestJson(
    config,
    "/ext/v1/video/extract-audio",
    {
      method: "POST",
      body: JSON.stringify({
        ...(videoBase64 ? { videoBase64 } : {}),
        ...(videoUrl ? { videoUrl } : {}),
        fileName,
        outputFormat,
        transcribe,
      }),
    },
    90000
  );
  return pollJobIfNeeded(config, data, 240000);
}
