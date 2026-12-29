export const SUPPORTED_UI_LOCALES = ["en", "zh_CN", "zh_TW", "ja", "de", "fr"];

export const UI_LANGUAGE_OPTIONS = [
  { code: "auto", labelKey: "langAutoBrowser" },
  { code: "en", label: "English" },
  { code: "zh_CN", label: "简体中文" },
  { code: "zh_TW", label: "繁體中文" },
  { code: "ja", label: "日本語" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
];

const HTML_LANG_MAP = {
  en: "en",
  zh_CN: "zh-CN",
  zh_TW: "zh-TW",
  ja: "ja",
  de: "de",
  fr: "fr",
};

const localeCache = new Map();
let activeLocale = "en";
let activeDict = {};
let englishDict = {};

export function resolveLocale(rawPref) {
  const pref = String(rawPref || "auto").trim();
  if (SUPPORTED_UI_LOCALES.includes(pref)) return pref;

  let browserLang = "en";
  try {
    if (typeof chrome !== "undefined" && chrome?.i18n?.getUILanguage) {
      browserLang = chrome.i18n.getUILanguage() || "en";
    } else if (typeof navigator !== "undefined" && navigator.language) {
      browserLang = navigator.language;
    }
  } catch {
    browserLang = "en";
  }

  const lower = browserLang.toLowerCase().replace(/_/g, "-");
  if (lower.startsWith("zh")) {
    if (
      lower.includes("hant") ||
      lower.includes("-tw") ||
      lower.includes("-hk") ||
      lower.includes("-mo")
    ) {
      return "zh_TW";
    }
    return "zh_CN";
  }
  if (lower.startsWith("ja")) return "ja";
  if (lower.startsWith("de")) return "de";
  if (lower.startsWith("fr")) return "fr";
  return "en";
}

async function loadLocaleDict(locale) {
  if (localeCache.has(locale)) return localeCache.get(locale);
  const url = chrome.runtime.getURL(`_locales/${locale}/messages.json`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load locale ${locale}`);
  const raw = await res.json();
  const flat = {};
  for (const [k, v] of Object.entries(raw || {})) {
    flat[k] = typeof v === "string" ? v : String(v?.message ?? "");
  }
  localeCache.set(locale, flat);
  return flat;
}

export async function initI18n(explicitPref) {
  let pref = explicitPref;
  if (pref === undefined) {
    try {
      const stored = await chrome.storage.local.get(["uiLanguage"]);
      pref = stored?.uiLanguage || "auto";
    } catch {
      pref = "auto";
    }
  }

  const target = resolveLocale(pref);
  try {
    englishDict = await loadLocaleDict("en");
  } catch {
    englishDict = {};
  }

  if (target === "en") {
    activeDict = englishDict;
    activeLocale = "en";
  } else {
    try {
      activeDict = await loadLocaleDict(target);
      activeLocale = target;
    } catch {
      activeDict = englishDict;
      activeLocale = "en";
    }
  }
  return activeLocale;
}

export function getCurrentLocale() {
  return activeLocale;
}

export function getFlatMessages() {
  return { ...englishDict, ...activeDict };
}

export function t(key, ...args) {
  let template = activeDict[key];
  if (template === undefined || template === "") {
    template = englishDict[key];
  }
  if (template === undefined || template === "") {
    try {
      const native = chrome?.i18n?.getMessage?.(key);
      if (native) template = native;
    } catch {
      // ignore
    }
  }
  if (template === undefined || template === "") return key;
  if (!args.length) return template;
  return template.replace(/\{(\d+)\}/g, (_match, idx) => {
    const val = args[Number(idx)];
    return val === undefined || val === null ? "" : String(val);
  });
}

export function applyI18n(root = document) {
  if (root === document && document.documentElement) {
    document.documentElement.lang = HTML_LANG_MAP[activeLocale] || "en";
  }
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const key = el.getAttribute("data-i18n-html");
    if (key) el.innerHTML = t(key);
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (key) el.setAttribute("placeholder", t(key));
  });
  root.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    if (key) el.setAttribute("title", t(key));
  });
}
