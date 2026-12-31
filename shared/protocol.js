import { t } from "./i18n.js";

export const DEFAULT_CONFIG = {
  baseUrl: "http://127.0.0.1:47890",
  token: "",
  uiLanguage: "auto", // "auto" | "en" | "zh_CN" | "zh_TW" | "ja" | "de" | "fr"
  sourceLanguage: "auto",
  targetLanguage: "zh-Hans",
  ocrLanguage: "auto",
  ocrAutoTranslate: false,
  selectionMode: "inline", // "inline" | "icon" | "auto" | "off"
  pageTranslateMode: "bilingual", // "bilingual" | "replace"
  siteRules: {}, // { [hostname]: { autoPageTranslate: "off"|"bilingual"|"replace", disableSelection: false } }
};

export const DEFAULT_SITE_RULE = {
  autoPageTranslate: "off",
  disableSelection: false,
};

function normalizeHost(hostname) {
  return String(hostname || "").trim().toLowerCase();
}

export async function getSiteRule(hostname) {
  const host = normalizeHost(hostname);
  if (!host) return { ...DEFAULT_SITE_RULE };
  const cfg = await getConfig();
  const saved = cfg.siteRules?.[host];
  return saved ? { ...DEFAULT_SITE_RULE, ...saved } : { ...DEFAULT_SITE_RULE };
}

export async function setSiteRule(hostname, partialRule) {
  const host = normalizeHost(hostname);
  if (!host) return { ...DEFAULT_SITE_RULE };
  const cfg = await getConfig();
  const siteRules = { ...(cfg.siteRules || {}) };
  const nextRule = { ...DEFAULT_SITE_RULE, ...(siteRules[host] || {}), ...partialRule };
  if (nextRule.autoPageTranslate === "off" && !nextRule.disableSelection) {
    delete siteRules[host];
  } else {
    siteRules[host] = nextRule;
  }
  await saveConfig({ siteRules });
  return nextRule;
}

export async function removeSiteRule(hostname) {
  const host = normalizeHost(hostname);
  if (!host) return;
  const cfg = await getConfig();
  const siteRules = { ...(cfg.siteRules || {}) };
  delete siteRules[host];
  await saveConfig({ siteRules });
}

export const OCR_LANGUAGES = [
  { code: "auto", labelKey: "ocrLangAuto" },
  { code: "cjk", labelKey: "ocrLangCjk" },
  { code: "latin", labelKey: "ocrLangLatin" },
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
  { code: "auto", labelKey: "langAutoDetect" },
  ...LANGUAGES,
];

export function getOcrLanguages() {
  return OCR_LANGUAGES.map((item) => ({
    code: item.code,
    label: item.labelKey ? t(item.labelKey) : item.label,
  }));
}

export function getSourceLanguages() {
  return SOURCE_LANGUAGES.map((item) => ({
    code: item.code,
    label: item.labelKey ? t(item.labelKey) : item.label,
  }));
}

export const ERROR_CODES = {
  APP_UNREACHABLE: "APP_UNREACHABLE",
  UNAUTHORIZED: "UNAUTHORIZED",
  VIP_REQUIRED: "VIP_REQUIRED",
  MODEL_NOT_INSTALLED: "MODEL_NOT_INSTALLED",
  UNKNOWN: "UNKNOWN",
};

export function validateLoopbackBaseUrl(raw) {
  const cleaned = String(raw || "").trim().replace(/\/+$/, "");
  if (!cleaned) return DEFAULT_CONFIG.baseUrl;
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw {
      code: ERROR_CODES.UNKNOWN,
      message: t("errInvalidBaseUrl"),
    };
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "http:" || (host !== "127.0.0.1" && host !== "localhost")) {
    throw {
      code: ERROR_CODES.UNKNOWN,
      message: t("errLoopbackOnly"),
    };
  }
  if (parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errInvalidBaseUrl") };
  }
  return parsed.origin;
}

export async function getConfig() {
  const stored = await chrome.storage.local.get([
    ...Object.keys(DEFAULT_CONFIG),
    "inlineSelectionTranslate",
  ]);
  const hasLegacyInline = Object.prototype.hasOwnProperty.call(
    stored,
    "inlineSelectionTranslate"
  );
  if (
    stored.inlineSelectionTranslate === true &&
    (stored.selectionMode === "icon" || stored.selectionMode === "auto")
  ) {
    stored.selectionMode = "inline";
    await chrome.storage.local.set({ selectionMode: "inline" });
    await chrome.storage.local.remove("inlineSelectionTranslate");
  } else if (hasLegacyInline) {
    await chrome.storage.local.remove("inlineSelectionTranslate");
  }
  delete stored.inlineSelectionTranslate;
  return { ...DEFAULT_CONFIG, ...stored };
}

export async function saveConfig(partial) {
  const current = await getConfig();
  const next = { ...current, ...partial };
  if (Object.prototype.hasOwnProperty.call(partial || {}, "baseUrl")) {
    next.baseUrl = validateLoopbackBaseUrl(next.baseUrl);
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
  const message = err?.message || err?.body?.message || t("errRequestFailed");

  if (status === 429 || status === 503) {
    return { code: ERROR_CODES.UNKNOWN, message: t(status === 429 ? "errServiceBusy" : "errVerifyLater") };
  }
  if (status === 401) {
    return {
      code: ERROR_CODES.UNAUTHORIZED,
      message: t("errUnauthorized"),
      actionLabel: t("errOpenSettings"),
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
      message: err?.body?.message || message || t("errVipRequired"),
      actionLabel: t("errUpgradeVip"),
      actionUrl: "xfilesuite://vip",
    };
  }
  if (serverCode === "model_not_installed") {
    return {
      code: ERROR_CODES.MODEL_NOT_INSTALLED,
      message: err?.body?.message || message || t("errModelNotInstalled"),
      actionLabel: t("errDownloadModel"),
      actionUrl: "xfilesuite://models",
    };
  }
  if (err?.isNetworkError || err instanceof TypeError) {
    return {
      code: ERROR_CODES.APP_UNREACHABLE,
      message: t("errAppUnreachable"),
      actionLabel: t("errLaunchApp"),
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
  const baseUrl = validateLoopbackBaseUrl(config?.baseUrl);
  const url = `${baseUrl}${path}`;
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 0; ; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw normalizeError({ message: t("errRequestTimeout") });
    try {
      return await sendJson(config, url, options, remaining);
    } catch (err) {
      // Only retry explicit admission failures. A transport error may follow a successful write.
      if (attempt >= 2 || err.retryMs == null || Date.now() + err.retryMs >= deadline) throw err;
      await new Promise((resolve) => setTimeout(resolve, err.retryMs));
    }
  }
}

async function sendJson(config, url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: { ...buildHeaders(config), ...(options.headers || {}) },
      signal: controller.signal,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    });
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { message: text };
    }
    if (!res.ok) {
      const failure = normalizeError(
        {
          status: res.status,
          serverCode: body?.code,
          message: body?.message || body?.error || `HTTP ${res.status}`,
          body,
        },
        res.status
      );
      if (res.status === 429 || (res.status === 503 && body?.code === "verification_unavailable")) {
        const seconds = res.headers.get("Retry-After")?.trim();
        failure.retryMs = /^\d+$/.test(seconds) ? Math.max(250, Number(seconds) * 1000) : 5000;
      }
      throw failure;
    }
    return body;
  } catch (err) {
    if (err?.name === "AbortError") {
      throw normalizeError({ message: t("errRequestTimeout") });
    }
    if (err && err.code) throw err;
    throw normalizeError({ isNetworkError: true, message: err?.message });
  } finally {
    clearTimeout(timer);
  }
}

async function pollJobIfNeeded(config, data, timeoutMs = 120000, features = {}) {
  if (!data || !data.jobId) return data;
  const seconds = features.timeoutSeconds;
  if (Number.isInteger(seconds) && seconds > 0) timeoutMs = Math.min(seconds, 1800) * 1000;
  const deadline = Date.now() + timeoutMs;
  const path = `/ext/v1/jobs/${encodeURIComponent(data.jobId)}`;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, Math.min(1200, deadline - Date.now())));
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    let job;
    try {
      job = await requestJson(config, path, { method: "GET" }, Math.min(20000, remaining));
    } catch (err) {
      if (Date.now() >= deadline) break;
      throw err;
    }
    if (job.status === "completed" || job.status === "succeeded" || job.done) {
      return job.result ?? job;
    }
    if (job.status === "failed" || job.error) {
      throw normalizeError({
        serverCode: job.code,
        message: job.message || job.error || t("errJobFailed"),
        body: job,
      });
    }
  }
  if (features.cancel === true) {
    // The task may already have expired, or the key may have changed.
    await requestJson(config, path, { method: "DELETE" }, 5000).catch(() => {});
  }
  throw normalizeError({ message: t("errJobTimeout") });
}

export async function checkHealth(overrideConfig) {
  const config = overrideConfig || (await getConfig());
  const data = await requestJson(config, "/ext/v1/health", { method: "GET" }, 20000);
  const versions = data?.supportedApiVersions ?? [data?.apiVersion ?? "1"];
  if (!Array.isArray(versions) || !versions.some((v) => String(v).split(".")[0] === "1")) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errApiVersion") };
  }
  return data;
}

function jobHeaders(features) {
  return features.idempotency === true ? { "Idempotency-Key": crypto.randomUUID() } : {};
}

function validateDownload(config, result) {
  if (!result?.downloadUrl) return result;
  const url = new URL(result.downloadUrl);
  const base = new URL(validateLoopbackBaseUrl(config.baseUrl));
  // The app returns 127.0.0.1 even when the configured host is localhost.
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.port !== base.port || url.username || url.password ||
      !/^\/ext\/v1\/downloads\/[a-zA-Z0-9_-]+$/.test(url.pathname) || !url.searchParams.get("token")) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errInvalidBaseUrl") };
  }
  return result;
}

export async function translateText({ text, targetLanguage, sourceLanguage } = {}) {
  const config = await getConfig();
  const target = targetLanguage || config.targetLanguage || "zh-Hans";
  const rawSource = sourceLanguage ?? config.sourceLanguage ?? "auto";
  const normalizedSource = rawSource && rawSource !== "auto" ? rawSource : undefined;
  const clean = (text || "").trim();
  if (!clean) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errNoTextToTranslate") };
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

export async function translateBatch({ texts, targetLanguage, sourceLanguage } = {}) {
  const config = await getConfig();
  const target = targetLanguage || config.targetLanguage || "zh-Hans";
  const rawSource = sourceLanguage ?? config.sourceLanguage ?? "auto";
  const normalizedSource = rawSource && rawSource !== "auto" ? rawSource : undefined;
  const list = Array.isArray(texts) ? texts.map((tItem) => String(tItem ?? "")) : [];
  if (!list.length) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errNoContentToTranslate") };
  }
  return requestJson(
    config,
    "/ext/v1/translate",
    {
      method: "POST",
      body: JSON.stringify({
        texts: list,
        targetLanguage: target,
        ...(normalizedSource ? { sourceLanguage: normalizedSource } : {}),
      }),
    },
    60000
  );
}

export async function ocrImage({ imageBase64, mimeType = "image/png", language } = {}) {
  const config = await getConfig();
  if (!imageBase64) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errNoImageData") };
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
  exportSrt = false,
  bilingualTargetLanguage,
} = {}) {
  const config = await getConfig();
  if (!audioBase64 && !audioUrl) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errNoAudioSource") };
  }
  const features = (await checkHealth(config))?.jobOptions ?? {};
  const data = await requestJson(
    config,
    "/ext/v1/asr",
    {
      method: "POST",
      headers: jobHeaders(features),
      body: JSON.stringify({
        ...(audioBase64 ? { audioBase64 } : {}),
        ...(audioUrl ? { audioUrl } : {}),
        mimeType,
        fileName,
        language,
        exportSrt: Boolean(exportSrt),
        ...(bilingualTargetLanguage ? { bilingualTargetLanguage } : {}),
      }),
    },
    90000
  );
  return pollJobIfNeeded(config, data, 180000, features);
}

export async function extractVideoAudio({
  videoBase64,
  videoUrl,
  fileName = "video.mp4",
  outputFormat = "mp3",
  transcribe = false,
  exportSrt = false,
  bilingualTargetLanguage,
} = {}) {
  const config = await getConfig();
  if (!videoBase64 && !videoUrl) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errNoVideoSource") };
  }
  const features = (await checkHealth(config))?.jobOptions ?? {};
  const data = await requestJson(
    config,
    "/ext/v1/video/extract-audio",
    {
      method: "POST",
      headers: jobHeaders(features),
      body: JSON.stringify({
        ...(videoBase64 ? { videoBase64 } : {}),
        ...(videoUrl ? { videoUrl } : {}),
        fileName,
        outputFormat,
        transcribe,
        exportSrt: Boolean(exportSrt),
        ...(bilingualTargetLanguage ? { bilingualTargetLanguage } : {}),
      }),
    },
    90000
  );
  return validateDownload(config, await pollJobIfNeeded(config, data, 240000, features));
}

export async function openFileInApp({
  fileBase64,
  fileName = "image.png",
  mimeType = "image/png",
} = {}) {
  const config = await getConfig();
  if (!fileBase64) {
    throw { code: ERROR_CODES.UNKNOWN, message: t("errNoFileData") };
  }
  return requestJson(
    config,
    "/ext/v1/open-file",
    {
      method: "POST",
      body: JSON.stringify({ fileBase64, fileName, mimeType }),
    },
    60000
  );
}
