import {
  UI_LANGUAGE_OPTIONS,
  applyI18n,
  initI18n,
  t,
} from "./shared/i18n.js";
import {
  LANGUAGES,
  checkHealth,
  getConfig,
  getOcrLanguages,
  getSourceLanguages,
  removeSiteRule,
  saveConfig,
  validateLoopbackBaseUrl,
} from "./shared/protocol.js";

const headerStatusBadge = document.getElementById("headerStatusBadge");
const uiLanguageSelect = document.getElementById("uiLanguageSelect");
const baseUrlInput = document.getElementById("baseUrlInput");
const tokenInput = document.getElementById("tokenInput");
const sourceLangSelect = document.getElementById("sourceLangSelect");
const targetLangSelect = document.getElementById("targetLangSelect");
const ocrLangSelect = document.getElementById("ocrLangSelect");
const selectionModeSelect = document.getElementById("selectionModeSelect");
const saveBtn = document.getElementById("saveBtn");
const testBtn = document.getElementById("testBtn");
const saveHint = document.getElementById("saveHint");
const healthResult = document.getElementById("healthResult");
const siteRulesList = document.getElementById("siteRulesList");
const clearAllSiteRulesBtn = document.getElementById("clearAllSiteRulesBtn");

let cachedSiteRules = {};
let healthState = "idle"; // "idle" | "custom"
let lastHealthStatus = "checking"; // "checking" | "ok" | "warn" | "err"

function renderHeaderStatus(status) {
  lastHealthStatus = status;
  headerStatusBadge.className = "status-badge";
  if (status === "ok") {
    headerStatusBadge.textContent = t("popupStatusConnectedVip");
    headerStatusBadge.classList.add("ok");
  } else if (status === "warn") {
    headerStatusBadge.textContent = t("popupStatusConnectedNoVip");
    headerStatusBadge.classList.add("warn");
  } else if (status === "err") {
    headerStatusBadge.textContent = t("popupStatusDisconnected");
    headerStatusBadge.classList.add("err");
  } else {
    headerStatusBadge.textContent = t("popupStatusChecking");
  }
}

async function refreshHeaderStatus(overrideCfg) {
  renderHeaderStatus("checking");
  try {
    const data = await checkHealth(overrideCfg);
    renderHeaderStatus(data?.vip ? "ok" : "warn");
  } catch {
    renderHeaderStatus("err");
  }
}

function renderSiteRules(siteRules = {}) {
  cachedSiteRules = siteRules || {};
  const entries = Object.entries(cachedSiteRules);
  if (!entries.length) {
    siteRulesList.className = "site-rules-list muted";
    siteRulesList.textContent = t("optionsSiteRulesEmpty");
    clearAllSiteRulesBtn.disabled = true;
    return;
  }
  clearAllSiteRulesBtn.disabled = false;
  siteRulesList.className = "site-rules-list";
  siteRulesList.innerHTML = "";
  const autoLabels = {
    off: t("optionsSiteRuleOff"),
    bilingual: t("optionsSiteRuleBilingual"),
    replace: t("optionsSiteRuleReplace"),
  };
  for (const [host, rule] of entries) {
    const row = document.createElement("div");
    row.className = "site-rule-item";
    const info = document.createElement("div");
    info.className = "site-rule-info";
    const title = document.createElement("strong");
    title.textContent = host;
    const desc = document.createElement("span");
    const parts = [autoLabels[rule?.autoPageTranslate] || autoLabels.off];
    if (rule?.disableSelection) parts.push(t("optionsSiteRuleDisableSel"));
    desc.textContent = parts.join(" · ");
    info.append(title, desc);

    const delBtn = document.createElement("button");
    delBtn.className = "ghost-btn small";
    delBtn.type = "button";
    delBtn.textContent = t("commonDelete");
    delBtn.addEventListener("click", async () => {
      try {
        await removeSiteRule(host);
        const next = await getConfig();
        renderSiteRules(next.siteRules);
      } catch (err) {
        healthState = "custom";
        healthResult.className = "health-box err";
        healthResult.textContent = err?.message || t("optionsSiteRuleDeleteErr");
      }
    });
    row.append(info, delBtn);
    siteRulesList.appendChild(row);
  }
}

clearAllSiteRulesBtn.addEventListener("click", async () => {
  try {
    await saveConfig({ siteRules: {} });
    renderSiteRules({});
  } catch (err) {
    healthState = "custom";
    healthResult.className = "health-box err";
    healthResult.textContent = err?.message || t("optionsSiteRuleClearErr");
  }
});

function populateUiLanguages(selected) {
  uiLanguageSelect.innerHTML = "";
  for (const item of UI_LANGUAGE_OPTIONS) {
    const opt = document.createElement("option");
    opt.value = item.code;
    opt.textContent = item.labelKey ? t(item.labelKey) : item.label;
    if (item.code === selected) opt.selected = true;
    uiLanguageSelect.appendChild(opt);
  }
}

function populateLanguages(selectedSource, selectedTarget, selectedOcr) {
  sourceLangSelect.innerHTML = "";
  for (const lang of getSourceLanguages()) {
    const opt = document.createElement("option");
    opt.value = lang.code;
    opt.textContent = lang.label;
    if (lang.code === selectedSource) opt.selected = true;
    sourceLangSelect.appendChild(opt);
  }
  targetLangSelect.innerHTML = "";
  for (const lang of LANGUAGES) {
    const opt = document.createElement("option");
    opt.value = lang.code;
    opt.textContent = lang.label;
    if (lang.code === selectedTarget) opt.selected = true;
    targetLangSelect.appendChild(opt);
  }
  ocrLangSelect.innerHTML = "";
  for (const lang of getOcrLanguages()) {
    const opt = document.createElement("option");
    opt.value = lang.code;
    opt.textContent = lang.label;
    if (lang.code === selectedOcr) opt.selected = true;
    ocrLangSelect.appendChild(opt);
  }
}

function readForm() {
  return {
    uiLanguage: uiLanguageSelect.value || "auto",
    baseUrl: validateLoopbackBaseUrl(baseUrlInput.value),
    token: tokenInput.value.trim(),
    sourceLanguage: sourceLangSelect.value,
    targetLanguage: targetLangSelect.value,
    ocrLanguage: ocrLangSelect.value,
    selectionMode: selectionModeSelect.value,
  };
}

uiLanguageSelect.addEventListener("change", async () => {
  const nextUiLang = uiLanguageSelect.value || "auto";
  const curSource = sourceLangSelect.value;
  const curTarget = targetLangSelect.value;
  const curOcr = ocrLangSelect.value;
  const curSelMode = selectionModeSelect.value;
  try {
    await saveConfig({ uiLanguage: nextUiLang });
    await initI18n(nextUiLang);
    applyI18n(document);
    populateUiLanguages(nextUiLang);
    populateLanguages(curSource, curTarget, curOcr);
    selectionModeSelect.value = curSelMode;
    renderSiteRules(cachedSiteRules);
    renderHeaderStatus(lastHealthStatus);
    if (healthState === "idle") {
      healthResult.className = "health-box muted";
      healthResult.textContent = t("optionsHealthIdle");
    }
    saveHint.textContent = t("optionsSavedHint");
    setTimeout(() => (saveHint.textContent = ""), 1600);
  } catch (err) {
    healthState = "custom";
    healthResult.className = "health-box err";
    healthResult.textContent = err?.message || t("optionsSaveFailed");
  }
});

saveBtn.addEventListener("click", async () => {
  try {
    const form = readForm();
    baseUrlInput.value = form.baseUrl;
    await saveConfig(form);
    saveHint.textContent = t("optionsSavedHint");
    setTimeout(() => (saveHint.textContent = ""), 1600);
  } catch (err) {
    saveHint.textContent = "";
    healthState = "custom";
    healthResult.className = "health-box err";
    healthResult.textContent = err?.message || t("optionsSaveFailed");
  }
});

testBtn.addEventListener("click", async () => {
  healthState = "custom";
  healthResult.className = "health-box muted";
  healthResult.textContent = t("optionsHealthConnecting");
  try {
    const data = await checkHealth(readForm());
    renderHeaderStatus(data?.vip ? "ok" : "warn");
    const caps = data.capabilities || {};
    const capList = Object.entries(caps)
      .filter(([, v]) => Boolean(v))
      .map(([k]) => k)
      .join(", ");
    healthResult.className = "health-box ok";
    healthResult.textContent = [
      t("optionsHealthSuccess"),
      t("optionsHealthVersion", data.version || t("commonUnknown")),
      t("optionsHealthVip", data.vip ? t("optionsHealthVipYes") : t("optionsHealthVipNo")),
      t("optionsHealthCaps", capList || t("optionsHealthCapsNone")),
    ].join("\n");
  } catch (err) {
    renderHeaderStatus("err");
    healthResult.className = "health-box err";
    healthResult.textContent = err?.message || t("optionsHealthFailed");
  }
});

(async () => {
  try {
    const cfg = await getConfig();
    await initI18n(cfg.uiLanguage || "auto");
    applyI18n(document);
    populateUiLanguages(cfg.uiLanguage || "auto");
    baseUrlInput.value = cfg.baseUrl;
    tokenInput.value = cfg.token;
    populateLanguages(
      cfg.sourceLanguage || "auto",
      cfg.targetLanguage,
      cfg.ocrLanguage || "auto"
    );
    selectionModeSelect.value = cfg.selectionMode || "inline";
    renderSiteRules(cfg.siteRules);
    refreshHeaderStatus();
  } catch (err) {
    renderHeaderStatus("err");
    healthState = "custom";
    healthResult.className = "health-box err";
    healthResult.textContent = err?.message || t("optionsHealthLoadFailed");
  }
})();
