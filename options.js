import {
  LANGUAGES,
  OCR_LANGUAGES,
  SOURCE_LANGUAGES,
  checkHealth,
  getConfig,
  saveConfig,
} from "./shared/protocol.js";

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

function populateLanguages(selectedSource, selectedTarget, selectedOcr) {
  sourceLangSelect.innerHTML = "";
  for (const lang of SOURCE_LANGUAGES) {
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
  for (const lang of OCR_LANGUAGES) {
    const opt = document.createElement("option");
    opt.value = lang.code;
    opt.textContent = lang.label;
    if (lang.code === selectedOcr) opt.selected = true;
    ocrLangSelect.appendChild(opt);
  }
}

function readForm() {
  return {
    baseUrl: baseUrlInput.value.trim().replace(/\/+$/, ""),
    token: tokenInput.value.trim(),
    sourceLanguage: sourceLangSelect.value,
    targetLanguage: targetLangSelect.value,
    ocrLanguage: ocrLangSelect.value,
    selectionMode: selectionModeSelect.value,
  };
}

saveBtn.addEventListener("click", async () => {
  await saveConfig(readForm());
  saveHint.textContent = "已保存";
  setTimeout(() => (saveHint.textContent = ""), 1600);
});

testBtn.addEventListener("click", async () => {
  healthResult.className = "health-box muted";
  healthResult.textContent = "正在连接...";
  try {
    const data = await checkHealth(readForm());
    const caps = data.capabilities || {};
    const capList = Object.entries(caps)
      .filter(([, v]) => Boolean(v))
      .map(([k]) => k)
      .join(", ");
    healthResult.className = "health-box ok";
    healthResult.textContent = [
      "连接成功",
      `服务版本：${data.version || "未知"}`,
      `VIP 状态：${data.vip ? "已开通" : "未开通"}`,
      `可用能力：${capList || "未返回"}`,
    ].join("\n");
  } catch (err) {
    healthResult.className = "health-box err";
    healthResult.textContent = err?.message || "连接失败";
  }
});

(async () => {
  const cfg = await getConfig();
  baseUrlInput.value = cfg.baseUrl;
  tokenInput.value = cfg.token;
  populateLanguages(
    cfg.sourceLanguage || "auto",
    cfg.targetLanguage,
    cfg.ocrLanguage || "auto"
  );
  selectionModeSelect.value = cfg.selectionMode;
})();
