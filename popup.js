import { sendToTab, validTabId } from "./shared/tabs.js";
import { savePendingOcrImage } from "./shared/crop_store.js";
import { applyI18n, initI18n, t } from "./shared/i18n.js";
import {
  LANGUAGES,
  getConfig,
  getOcrLanguages,
  getSiteRule,
  getSourceLanguages,
  saveConfig,
  setSiteRule,
} from "./shared/protocol.js";

const statusBadge = document.getElementById("statusBadge");
const openOptionsBtn = document.getElementById("openOptionsBtn");

const selectionModeSelect = document.getElementById("selectionModeSelect");
const popupFooter = document.getElementById("popupFooter");
const sourceLangSelect = document.getElementById("sourceLangSelect");
const swapLangBtn = document.getElementById("swapLangBtn");
const targetLangSelect = document.getElementById("targetLangSelect");
const pageTranslateBtn = document.getElementById("pageTranslateBtn");
const pageTranslateReplaceBtn = document.getElementById("pageTranslateReplaceBtn");
const pageTranslateToggleBtn = document.getElementById("pageTranslateToggleBtn");
const pageTranslateStatus = document.getElementById("pageTranslateStatus");
const clearPageTranslateBtn = document.getElementById("clearPageTranslateBtn");

const siteRuleBar = document.getElementById("siteRuleBar");
const siteRuleHost = document.getElementById("siteRuleHost");
const siteDisableSelectionCheck = document.getElementById("siteDisableSelectionCheck");
const siteAutoTranslateSelect = document.getElementById("siteAutoTranslateSelect");

const translateInput = document.getElementById("translateInput");
const translateBtn = document.getElementById("translateBtn");
const copyTranslateBtn = document.getElementById("copyTranslateBtn");
const lineByLineCheck = document.getElementById("lineByLineCheck");
const translateResult = document.getElementById("translateResult");

const ocrLangSelect = document.getElementById("ocrLangSelect");
const ocrTargetLangRow = document.getElementById("ocrTargetLangRow");
const ocrTargetLangSelect = document.getElementById("ocrTargetLangSelect");
const ocrAutoTranslateCheck = document.getElementById("ocrAutoTranslateCheck");
const regionOcrBtn = document.getElementById("regionOcrBtn");
const ocrFileInput = document.getElementById("ocrFileInput");
const ocrFileName = document.getElementById("ocrFileName");
const ocrImageBtn = document.getElementById("ocrImageBtn");
const copyOcrBtn = document.getElementById("copyOcrBtn");
const ocrResult = document.getElementById("ocrResult");
const ocrTableExportRow = document.getElementById("ocrTableExportRow");
const copyOcrTsvBtn = document.getElementById("copyOcrTsvBtn");
const exportOcrCsvBtn = document.getElementById("exportOcrCsvBtn");
const exportOcrTsvBtn = document.getElementById("exportOcrTsvBtn");
const translateOcrBtn = document.getElementById("translateOcrBtn");

const audioFileInput = document.getElementById("audioFileInput");
const audioFileName = document.getElementById("audioFileName");
const pageAudioSelect = document.getElementById("pageAudioSelect");
const refreshAudiosBtn = document.getElementById("refreshAudiosBtn");
const audioExportSrtCheck = document.getElementById("audioExportSrtCheck");
const audioBilingualSrtCheck = document.getElementById("audioBilingualSrtCheck");
const recordAudioBtn = document.getElementById("recordAudioBtn");
const transcribeBtn = document.getElementById("transcribeBtn");
const copyAudioBtn = document.getElementById("copyAudioBtn");
const downloadAudioSrtBtn = document.getElementById("downloadAudioSrtBtn");
const audioResult = document.getElementById("audioResult");
const translateAudioBtn = document.getElementById("translateAudioBtn");

const videoFileInput = document.getElementById("videoFileInput");
const videoFileName = document.getElementById("videoFileName");
const pageVideoSelect = document.getElementById("pageVideoSelect");
const refreshVideosBtn = document.getElementById("refreshVideosBtn");
const videoFormatSelect = document.getElementById("videoFormatSelect");
const videoTranscribeCheck = document.getElementById("videoTranscribeCheck");
const videoExportSrtCheck = document.getElementById("videoExportSrtCheck");
const videoBilingualSrtCheck = document.getElementById("videoBilingualSrtCheck");
const extractVideoBtn = document.getElementById("extractVideoBtn");
const downloadAudioBtn = document.getElementById("downloadAudioBtn");
const downloadVideoSrtBtn = document.getElementById("downloadVideoSrtBtn");
const videoResult = document.getElementById("videoResult");

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_AUDIO_BYTES = 45 * 1024 * 1024;
const MAX_VIDEO_BYTES = 70 * 1024 * 1024;

let currentHostname = "";
let selectedOcrFile = null;
let selectedAudioFile = null;
let selectedVideoFile = null;
let mediaRecorder = null;
let recordedChunks = [];
let lastTranslatedText = "";
let lastOcrText = "";
let lastOcrTable = null;
let lastAudioText = "";
let lastAudioSrt = "";
let lastAudioSrtName = "subtitle.srt";
let lastDetectedSourceLanguage = "";
let lastDownloadUrl = "";
let lastDownloadName = "audio.mp3";
let lastVideoSrt = "";
let lastVideoSrtName = "subtitle.srt";

function sendRuntime(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (res) => {
      if (chrome.runtime.lastError) {
        resolve({
          ok: false,
          error: { message: chrome.runtime.lastError.message || t("errExtensionComm") },
        });
        return;
      }
      resolve(res || { ok: false, error: { message: t("errNoResponse") } });
    });
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(t("errReadFileFailed")));
    reader.readAsDataURL(file);
  });
}

function triggerTextDownload(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyWithFeedback(btn, text, defaultLabelKey) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = t("commonCopied");
  } catch {
    btn.textContent = t("commonCopyFailed");
  }
  setTimeout(() => (btn.textContent = t(defaultLabelKey)), 1200);
}

function setResult(el, text, kind = "normal", action = null) {
  el.textContent = text;
  if (action?.label && (action.openSettings || action.url)) {
    const row = document.createElement("div");
    row.className = "result-action-row";
    const link = document.createElement(action.openSettings ? "button" : "a");
    link.className = "result-action-link";
    if (action.openSettings) {
      link.type = "button";
      link.addEventListener("click", () => chrome.runtime.openOptionsPage());
    } else {
      link.href = action.url;
    }
    link.textContent = action.label;
    row.appendChild(link);
    el.appendChild(row);
  }
  el.className = "result-box";
  if (kind === "muted") el.classList.add("muted");
  if (kind === "error") el.classList.add("error");
}

let isServiceConnected = false;

function syncTranslateBtn() {
  translateBtn.disabled = !isServiceConnected || !translateInput.value.trim();
}

function syncOcrImageBtn() {
  ocrImageBtn.disabled = !isServiceConnected || !selectedOcrFile;
}

function syncTranscribeBtn() {
  transcribeBtn.disabled =
    !isServiceConnected || !(selectedAudioFile || pageAudioSelect.value);
}

function syncExtractVideoBtn() {
  extractVideoBtn.disabled =
    !isServiceConnected || !(selectedVideoFile || pageVideoSelect.value);
}

function syncConnectionUi() {
  const disabled = !isServiceConnected;
  selectionModeSelect.disabled = disabled;
  sourceLangSelect.disabled = disabled;
  swapLangBtn.disabled = disabled;
  targetLangSelect.disabled = disabled;
  pageTranslateBtn.disabled = disabled;
  pageTranslateReplaceBtn.disabled = disabled;
  clearPageTranslateBtn.disabled = disabled;
  pageTranslateToggleBtn.disabled = disabled;
  siteDisableSelectionCheck.disabled = disabled;
  siteAutoTranslateSelect.disabled = disabled;
  ocrLangSelect.disabled = disabled;
  ocrAutoTranslateCheck.disabled = disabled;
  ocrTargetLangSelect.disabled = disabled;
  regionOcrBtn.disabled = disabled;
  ocrFileInput.disabled = disabled;
  audioFileInput.disabled = disabled;
  recordAudioBtn.disabled = disabled;
  pageAudioSelect.disabled = disabled;
  refreshAudiosBtn.disabled = disabled;
  audioExportSrtCheck.disabled = disabled;
  audioBilingualSrtCheck.disabled = disabled;
  videoFileInput.disabled = disabled;
  pageVideoSelect.disabled = disabled;
  refreshVideosBtn.disabled = disabled;
  videoFormatSelect.disabled = disabled;
  videoTranscribeCheck.disabled = disabled;
  videoExportSrtCheck.disabled = disabled;
  videoBilingualSrtCheck.disabled = disabled;
  translateInput.disabled = disabled;
  lineByLineCheck.disabled = disabled;
  syncTranslateBtn();
  syncOcrImageBtn();
  syncTranscribeBtn();
  syncExtractVideoBtn();
}

function resetAudioSrtState() {
  lastAudioSrt = "";
  lastAudioSrtName = "subtitle.srt";
  downloadAudioSrtBtn.disabled = true;
}

function resetVideoDownloadState() {
  lastDownloadUrl = "";
  lastDownloadName = "audio.mp3";
  lastVideoSrt = "";
  lastVideoSrtName = "subtitle.srt";
  downloadAudioBtn.disabled = true;
  downloadVideoSrtBtn.disabled = true;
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
  ocrTargetLangSelect.innerHTML = "";
  for (const lang of LANGUAGES) {
    const opt = document.createElement("option");
    opt.value = lang.code;
    opt.textContent = lang.label;
    if (lang.code === selectedTarget) opt.selected = true;
    targetLangSelect.appendChild(opt);
    ocrTargetLangSelect.appendChild(opt.cloneNode(true));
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

function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `panel-${tabName}`);
  });
  popupFooter.hidden = tabName !== "toolbox";
}

function switchTool(toolName) {
  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tool === toolName);
  });
  document.querySelectorAll(".tool-pane").forEach((pane) => {
    pane.classList.toggle("active", pane.id === `tool-${toolName}`);
  });
}

async function initCurrentSiteRule() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const rawUrl = tab?.url || "";
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      siteRuleBar.hidden = true;
      return;
    }
    currentHostname = u.hostname.toLowerCase();
    siteRuleHost.textContent = currentHostname;
    const rule = await getSiteRule(currentHostname);
    siteAutoTranslateSelect.value = rule.autoPageTranslate || "off";
    siteDisableSelectionCheck.checked = Boolean(rule.disableSelection);
    siteRuleBar.hidden = false;
  } catch {
    siteRuleBar.hidden = true;
  }
}

function applyHealthState(res) {
  statusBadge.className = "status-badge";
  if (res?.ok && res.data) {
    isServiceConnected = true;
    if (res.data.vip) {
      statusBadge.textContent = t("popupStatusConnectedVip");
      statusBadge.classList.add("ok");
    } else {
      statusBadge.textContent = t("popupStatusConnectedNoVip");
      statusBadge.classList.add("warn");
    }
  } else {
    isServiceConnected = false;
    statusBadge.textContent = t("popupStatusDisconnected");
    statusBadge.classList.add("err");
  }
  syncConnectionUi();
}

async function refreshHealth() {
  const res = await sendRuntime({ type: "CHECK_HEALTH" });
  applyHealthState(res);
  return res;
}

function showOcrError(error) {
  setResult(ocrResult, error?.message || t("errOcrFailed"), "error", {
    label: error?.actionLabel,
    url: error?.actionUrl,
    openSettings: error?.actionType === "open_options",
  });
}

async function ensureOcrAvailable(file) {
  const health = await refreshHealth();
  if (file !== selectedOcrFile) return false;
  if (!health.ok || !health.data) {
    showOcrError(health.error);
    return false;
  }
  if (!health.data.vip) {
    setResult(ocrResult, t("errVipRequired"), "error", {
      label: t("errUpgradeVip"),
      url: "xfilesuite://vip",
    });
    return false;
  }
  if (health.data.capabilities?.ocr === false) {
    setResult(ocrResult, t("errOcrModelNotInstalled"), "error", {
      label: t("errDownloadModel"),
      url: "xfilesuite://models",
    });
    return false;
  }
  return true;
}

async function probePageAudios() {
  pageAudioSelect.innerHTML = "";
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = t("popupPageAudioDefault");
  pageAudioSelect.appendChild(placeholder);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!validTabId(tab?.id)) return;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: "PROBE_PAGE_AUDIOS" });
    const audios = res?.audios || [];
    for (const a of audios) {
      const opt = document.createElement("option");
      opt.value = a.src;
      const dur = a.duration ? ` (${a.duration}s)` : "";
      opt.textContent = `${a.label}${dur}`;
      pageAudioSelect.appendChild(opt);
    }
  } catch {
    // Protected page
  } finally {
    syncTranscribeBtn();
  }
}

async function probePageVideos() {
  pageVideoSelect.innerHTML = "";
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = t("popupPageVideoDefault");
  pageVideoSelect.appendChild(placeholder);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!validTabId(tab?.id)) return;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: "PROBE_PAGE_VIDEOS" });
    const videos = res?.videos || [];
    for (const v of videos) {
      const opt = document.createElement("option");
      opt.value = v.src;
      const dur = v.duration ? ` (${v.duration}s)` : "";
      opt.textContent = `${v.label}${dur}`;
      pageVideoSelect.appendChild(opt);
    }
  } catch {
    // Protected page
  } finally {
    syncExtractVideoBtn();
  }
}

async function sendPageCommand(type, extra = {}) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!validTabId(tab?.id)) return;
  try {
    await sendToTab(tab.id, { type, ...extra });
    window.close();
  } catch {
    setResult(translateResult, t("errProtectedPageTranslate"), "error");
  }
}

async function doTranslate() {
  const rawText = translateInput.value;
  const text = rawText.trim();
  if (!text) {
    lastTranslatedText = "";
    copyTranslateBtn.disabled = true;
    setResult(translateResult, t("errEnterTextToTranslate"), "error");
    return;
  }
  lastTranslatedText = "";
  copyTranslateBtn.disabled = true;
  const sourceLanguage = sourceLangSelect.value;
  const targetLanguage = targetLangSelect.value;

  if (lineByLineCheck.checked) {
    setResult(translateResult, t("statusTranslatingLineByLine"), "muted");
    const lines = rawText.split(/\r?\n/);
    const res = await sendRuntime({
      type: "TRANSLATE_BATCH",
      texts: lines,
      sourceLanguage: sourceLanguage !== "auto" ? sourceLanguage : undefined,
      targetLanguage,
    });
    if (!res.ok) {
      setResult(translateResult, res.error?.message || t("errLineTranslateFailed"), "error");
      return;
    }
    const translatedLines = Array.isArray(res.data?.translatedTexts)
      ? res.data.translatedTexts
      : [];
    lastDetectedSourceLanguage = res.data?.detectedSourceLanguage || "";
    lastTranslatedText = translatedLines.join("\n");
    copyTranslateBtn.disabled = !lastTranslatedText;
    translateResult.className = "result-box";
    translateResult.innerHTML = "";
    lines.forEach((orig, idx) => {
      if (!orig.trim()) return;
      const item = document.createElement("div");
      item.className = "popup-line-item";
      const oEl = document.createElement("div");
      oEl.className = "popup-line-orig";
      oEl.textContent = orig;
      const tEl = document.createElement("div");
      tEl.className = "popup-line-trans";
      tEl.textContent = translatedLines[idx] ?? "";
      item.append(oEl, tEl);
      translateResult.appendChild(item);
    });
    return;
  }

  setResult(translateResult, t("statusTranslating"), "muted");
  const res = await sendRuntime({
    type: "TRANSLATE_TEXT",
    text,
    sourceLanguage: sourceLanguage !== "auto" ? sourceLanguage : undefined,
    targetLanguage,
  });
  if (!res.ok) {
    setResult(translateResult, res.error?.message || t("errTranslateFailed"), "error");
    return;
  }
  lastDetectedSourceLanguage = res.data?.detectedSourceLanguage || "";
  lastTranslatedText = res.data?.translatedText || "";
  copyTranslateBtn.disabled = !lastTranslatedText;
  setResult(translateResult, lastTranslatedText, "normal");
}

function formatOcrResultText(data) {
  const lines = Array.isArray(data?.lines) ? data.lines : [];
  if (!lines.length) return data?.text || "";
  const rows = [];
  let current = [lines[0]];
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1];
    const curr = lines[i];
    const pTop = Number(prev.top) || 0;
    const pBottom = Number(prev.bottom) || 0;
    const pLeft = Number(prev.left) || 0;
    const cTop = Number(curr.top) || 0;
    const cBottom = Number(curr.bottom) || 0;
    const cLeft = Number(curr.left) || 0;
    const pH = pBottom - pTop;
    const cH = cBottom - cTop;
    const minH = Math.min(pH, cH);
    const maxH = Math.max(pH, cH);
    const overlap = Math.min(pBottom, cBottom) - Math.max(pTop, cTop);
    const centerDelta = Math.abs((cTop + cBottom) / 2 - (pTop + pBottom) / 2);
    const sameRow =
      minH > 0 &&
      cLeft >= pLeft - 0.02 &&
      (overlap >= minH * 0.25 || centerDelta <= maxH * 0.6);
    if (sameRow) {
      current.push(curr);
    } else {
      rows.push(current);
      current = [curr];
    }
  }
  rows.push(current);
  const out = [];
  for (const row of rows) {
    let bucket = [];
    for (const line of row) {
      const parts = String(line?.text ?? "").split("\n");
      for (let i = 0; i < parts.length; i++) {
        if (i > 0 && bucket.length) {
          out.push(bucket.join(" "));
          bucket = [];
        }
        const trimmed = parts[i].trim();
        if (trimmed) bucket.push(trimmed);
      }
    }
    if (bucket.length) out.push(bucket.join(" "));
  }
  return out.length ? out.join("\n") : data?.text || "";
}

async function doOcrImage() {
  if (!selectedOcrFile) {
    lastOcrText = "";
    lastOcrTable = null;
    copyOcrBtn.disabled = true;
    ocrTableExportRow.hidden = true;
    translateOcrBtn.hidden = true;
    setResult(ocrResult, t("errSelectImageFirst"), "error");
    return;
  }
  if (selectedOcrFile.size > MAX_IMAGE_BYTES) {
    lastOcrText = "";
    lastOcrTable = null;
    copyOcrBtn.disabled = true;
    ocrTableExportRow.hidden = true;
    translateOcrBtn.hidden = true;
    setResult(ocrResult, t("errImageOver20MB"), "error");
    return;
  }
  lastOcrText = "";
  lastOcrTable = null;
  copyOcrBtn.disabled = true;
  ocrTableExportRow.hidden = true;
  translateOcrBtn.hidden = true;
  const file = selectedOcrFile;
  if (!(await ensureOcrAvailable(file))) return;
  setResult(ocrResult, t("statusRecognizingImage"), "muted");
  try {
    const base64 = await fileToBase64(file);
    if (file !== selectedOcrFile) return;
    const res = await sendRuntime({
      type: "OCR_IMAGE_DATA",
      imageBase64: base64,
      mimeType: file.type || "image/png",
      language: ocrLangSelect.value || "auto",
    });
    if (file !== selectedOcrFile) return;
    if (!res.ok) {
      showOcrError(res.error);
      return;
    }
    lastOcrText = formatOcrResultText(res.data).trim();
    lastOcrTable = res.data?.isTable && res.data?.table ? res.data.table : null;
    copyOcrBtn.disabled = !lastOcrText;
    ocrTableExportRow.hidden = !lastOcrTable;
    translateOcrBtn.hidden = !lastOcrText;
    setResult(ocrResult, lastOcrText || t("msgNoTextRecognized"), "normal");
  } catch (err) {
    setResult(ocrResult, err.message || t("errReadImageFailed"), "error");
  }
}

async function doTranscribeAudio() {
  const pageAudioUrl = pageAudioSelect.value;
  if (!selectedAudioFile && !pageAudioUrl) {
    lastAudioText = "";
    copyAudioBtn.disabled = true;
    resetAudioSrtState();
    translateAudioBtn.hidden = true;
    setResult(audioResult, t("errSelectAudioFirst"), "error");
    return;
  }
  if (selectedAudioFile && selectedAudioFile.size > MAX_AUDIO_BYTES) {
    lastAudioText = "";
    copyAudioBtn.disabled = true;
    resetAudioSrtState();
    translateAudioBtn.hidden = true;
    setResult(audioResult, t("errAudioOver45MB"), "error");
    return;
  }
  lastAudioText = "";
  copyAudioBtn.disabled = true;
  resetAudioSrtState();
  translateAudioBtn.hidden = true;
  setResult(audioResult, t("statusTranscribing"), "muted");
  const exportSrt = audioExportSrtCheck.checked || audioBilingualSrtCheck.checked;
  const bilingualTargetLanguage = audioBilingualSrtCheck.checked
    ? targetLangSelect.value
    : undefined;
  try {
    let res;
    if (selectedAudioFile) {
      const base64 = await fileToBase64(selectedAudioFile);
      res = await sendRuntime({
        type: "ASR_AUDIO_DATA",
        audioBase64: base64,
        mimeType: selectedAudioFile.type || "audio/webm",
        fileName: selectedAudioFile.name || "audio.webm",
        exportSrt,
        bilingualTargetLanguage,
      });
    } else {
      res = await sendRuntime({
        type: "ASR_AUDIO_URL",
        url: pageAudioUrl,
        exportSrt,
        bilingualTargetLanguage,
      });
    }
    if (!res.ok) {
      setResult(audioResult, res.error?.message || t("errAsrFailed"), "error");
      return;
    }
    lastAudioText = res.data?.text || "";
    copyAudioBtn.disabled = !lastAudioText;
    translateAudioBtn.hidden = !lastAudioText;
    if (res.data?.srtContent) {
      lastAudioSrt = res.data.srtContent;
      lastAudioSrtName = res.data.srtFileName || "subtitle.srt";
      downloadAudioSrtBtn.disabled = false;
    }
    setResult(audioResult, lastAudioText || t("msgNoTextRecognized"), "normal");
  } catch (err) {
    setResult(audioResult, err.message || t("errReadAudioFailed"), "error");
  }
}

async function openMicPermissionPage() {
  setResult(audioResult, t("msgMicPermissionOpened"), "muted");
  await chrome.tabs.create({ url: chrome.runtime.getURL("mic-permission.html") });
}

async function toggleRecording() {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    recordAudioBtn.textContent = t("popupBtnStartRecord");
    recordAudioBtn.classList.remove("recording");
    return;
  }
  if (navigator.permissions?.query) {
    try {
      const perm = await navigator.permissions.query({ name: "microphone" });
      if (perm.state !== "granted") {
        await openMicPermissionPage();
        return;
      }
    } catch {
      // Fallback
    }
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recordedChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach((tTrack) => tTrack.stop());
      const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      selectedAudioFile = new File([blob], `recording-${Date.now()}.webm`, {
        type: blob.type,
      });
      pageAudioSelect.value = "";
      audioFileName.textContent = t("msgRecordedFile", selectedAudioFile.name);
      syncTranscribeBtn();
    };
    mediaRecorder.start();
    recordAudioBtn.textContent = t("popupBtnStopRecord");
    recordAudioBtn.classList.add("recording");
  } catch (err) {
    if (err?.name === "NotFoundError") {
      setResult(audioResult, t("errNoMicDevice"), "error");
      return;
    }
    await openMicPermissionPage();
  }
}

async function doExtractVideo() {
  const pageUrl = pageVideoSelect.value;
  if (!selectedVideoFile && !pageUrl) {
    resetVideoDownloadState();
    setResult(videoResult, t("errSelectVideoFirst"), "error");
    return;
  }
  if (selectedVideoFile && selectedVideoFile.size > MAX_VIDEO_BYTES) {
    resetVideoDownloadState();
    setResult(videoResult, t("errVideoOver70MB"), "error");
    return;
  }
  resetVideoDownloadState();
  setResult(videoResult, t("statusExtractingVideo"), "muted");
  const outputFormat = videoFormatSelect.value;
  const exportSrt = videoExportSrtCheck.checked || videoBilingualSrtCheck.checked;
  const transcribe = videoTranscribeCheck.checked || exportSrt;
  const bilingualTargetLanguage = videoBilingualSrtCheck.checked
    ? targetLangSelect.value
    : undefined;

  let res;
  try {
    if (selectedVideoFile) {
      const base64 = await fileToBase64(selectedVideoFile);
      res = await sendRuntime({
        type: "EXTRACT_VIDEO_AUDIO_DATA",
        videoBase64: base64,
        fileName: selectedVideoFile.name,
        outputFormat,
        transcribe,
        exportSrt,
        bilingualTargetLanguage,
      });
    } else {
      res = await sendRuntime({
        type: "EXTRACT_VIDEO_AUDIO_URL",
        url: pageUrl,
        outputFormat,
        transcribe,
        exportSrt,
        bilingualTargetLanguage,
      });
    }
  } catch (err) {
    setResult(videoResult, err.message || t("errReadVideoFailed"), "error");
    return;
  }

  if (!res.ok) {
    setResult(videoResult, res.error?.message || t("errExtractAudioFailed"), "error");
    return;
  }
  const d = res.data || {};
  const lines = [t("msgExtractedFile", d.fileName || `audio.${outputFormat}`)];
  if (d.durationSeconds) lines.push(t("msgDurationSec", d.durationSeconds));
  if (d.transcript) lines.push("", d.transcript);
  setResult(videoResult, lines.join("\n"), "normal");

  if (d.downloadUrl) {
    lastDownloadUrl = d.downloadUrl;
    lastDownloadName = d.fileName || `audio.${outputFormat}`;
    downloadAudioBtn.disabled = false;
  }
  if (d.srtContent) {
    lastVideoSrt = d.srtContent;
    lastVideoSrtName = d.srtFileName || "subtitle.srt";
    downloadVideoSrtBtn.disabled = false;
  }
}

function bindDropZone(inputEl, onFile) {
  const zone = inputEl.closest(".file-picker");
  if (!zone) return;
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("dragover");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0] || null;
    if (file) onFile(file);
  });
}

async function openLargeCropWindow(file) {
  await savePendingOcrImage({
    file,
    fileName: file.name || "image.png",
    mimeType: file.type || "image/png",
    language: ocrLangSelect.value || "auto",
    autoTranslate: ocrAutoTranslateCheck.checked,
  });

  const availW = window.screen?.availWidth || 1280;
  const availH = window.screen?.availHeight || 800;
  let winW = availW;
  let winH = availH;
  let winLeft = 0;
  let winTop = 0;
  try {
    const win = await chrome.windows.getCurrent();
    if (win?.width) winW = win.width;
    if (win?.height) winH = win.height;
    if (typeof win?.left === "number") winLeft = win.left;
    if (typeof win?.top === "number") winTop = win.top;
  } catch {
    // Fallback to screen dimensions
  }

  const width = Math.min(availW, Math.max(780, Math.round(winW * 0.88)));
  const height = Math.min(availH, Math.max(600, Math.round(winH * 0.88)));
  const left = Math.max(0, Math.round(winLeft + (winW - width) / 2));
  const top = Math.max(0, Math.round(winTop + (winH - height) / 2));

  const cropUrl = chrome.runtime.getURL("ocr-crop.html");
  try {
    await chrome.windows.create({
      url: cropUrl,
      type: "popup",
      width,
      height,
      left,
      top,
    });
  } catch {
    await chrome.tabs.create({ url: cropUrl });
  }
  window.close();
}

async function setOcrFile(file) {
  ocrFileInput.value = "";
  if (!file) {
    selectedOcrFile = null;
    ocrFileName.textContent = t("popupOcrFileDefault");
    syncOcrImageBtn();
    return;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    selectedOcrFile = null;
    ocrFileName.textContent = t("popupOcrFileDefault");
    syncOcrImageBtn();
    setResult(ocrResult, t("errImageOver20MB"), "error");
    return;
  }
  selectedOcrFile = file;
  ocrFileName.textContent = file.name;
  syncOcrImageBtn();
  if (!(await ensureOcrAvailable(file))) return;
  try {
    await openLargeCropWindow(file);
  } catch (err) {
    setResult(ocrResult, err?.message || t("errReadImageFailed"), "error");
  }
}

function setAudioFile(file) {
  selectedAudioFile = file;
  resetAudioSrtState();
  if (selectedAudioFile) {
    audioFileName.textContent = selectedAudioFile.name;
    pageAudioSelect.value = "";
  } else {
    audioFileName.textContent = t("popupAudioFileDefault");
  }
  syncTranscribeBtn();
}

function setVideoFile(file) {
  selectedVideoFile = file;
  if (selectedVideoFile && selectedVideoFile.size > MAX_VIDEO_BYTES) {
    selectedVideoFile = null;
    resetVideoDownloadState();
    syncExtractVideoBtn();
    setResult(videoResult, t("errVideoOver70MB"), "error");
    return;
  }
  resetVideoDownloadState();
  if (selectedVideoFile) {
    videoFileName.textContent = selectedVideoFile.name;
    pageVideoSelect.value = "";
  } else {
    videoFileName.textContent = t("popupVideoFileDefault");
  }
  syncExtractVideoBtn();
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});
document.querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTool(btn.dataset.tool));
});

openOptionsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());
statusBadge.addEventListener("click", () => chrome.runtime.openOptionsPage());

selectionModeSelect.addEventListener("change", () =>
  saveConfig({ selectionMode: selectionModeSelect.value })
);
sourceLangSelect.addEventListener("change", () =>
  saveConfig({ sourceLanguage: sourceLangSelect.value })
);
targetLangSelect.addEventListener("change", () => {
  ocrTargetLangSelect.value = targetLangSelect.value;
  saveConfig({ targetLanguage: targetLangSelect.value });
});
ocrLangSelect.addEventListener("change", () =>
  saveConfig({ ocrLanguage: ocrLangSelect.value })
);
ocrTargetLangSelect.addEventListener("change", () => {
  targetLangSelect.value = ocrTargetLangSelect.value;
  saveConfig({ targetLanguage: ocrTargetLangSelect.value });
});
ocrAutoTranslateCheck.addEventListener("change", () => {
  ocrTargetLangRow.hidden = !ocrAutoTranslateCheck.checked;
  saveConfig({ ocrAutoTranslate: ocrAutoTranslateCheck.checked });
});

siteAutoTranslateSelect.addEventListener("change", () => {
  if (!currentHostname) return;
  setSiteRule(currentHostname, {
    autoPageTranslate: siteAutoTranslateSelect.value,
  });
});
siteDisableSelectionCheck.addEventListener("change", () => {
  if (!currentHostname) return;
  setSiteRule(currentHostname, {
    disableSelection: siteDisableSelectionCheck.checked,
  });
});

audioBilingualSrtCheck.addEventListener("change", () => {
  if (audioBilingualSrtCheck.checked) audioExportSrtCheck.checked = true;
});
videoBilingualSrtCheck.addEventListener("change", () => {
  if (videoBilingualSrtCheck.checked) {
    videoExportSrtCheck.checked = true;
    videoTranscribeCheck.checked = true;
  }
});

swapLangBtn.addEventListener("click", () => {
  const curSource = sourceLangSelect.value;
  const curTarget = targetLangSelect.value;
  const nextTarget =
    curSource !== "auto" ? curSource : lastDetectedSourceLanguage || curTarget;
  sourceLangSelect.value = curTarget;
  targetLangSelect.value = nextTarget;
  ocrTargetLangSelect.value = nextTarget;
  saveConfig({ sourceLanguage: curTarget, targetLanguage: nextTarget });
});

translateInput.addEventListener("input", syncTranslateBtn);
translateBtn.addEventListener("click", doTranslate);
copyTranslateBtn.addEventListener("click", () =>
  copyWithFeedback(copyTranslateBtn, lastTranslatedText, "popupBtnCopyTranslation")
);

let currentPageTranslateMode = "bilingual";
let isPageTranslating = false;

function setPageTranslateModeUi(mode) {
  currentPageTranslateMode = mode === "replace" ? "replace" : "bilingual";
  const isReplace = currentPageTranslateMode === "replace";
  pageTranslateBtn.classList.toggle("active", !isReplace);
  pageTranslateReplaceBtn.classList.toggle("active", isReplace);
}

function setPageTranslateError(message) {
  const clean = String(message || "").trim();
  pageTranslateStatus.textContent = clean;
  pageTranslateStatus.hidden = !clean;
}

function setPageTranslateActiveUi(active) {
  isPageTranslating = Boolean(active);
  pageTranslateToggleBtn.disabled = !isServiceConnected;
  pageTranslateToggleBtn.textContent = isPageTranslating
    ? t("popupBtnStopPageTranslate")
    : t("popupBtnStartPageTranslate");
  pageTranslateToggleBtn.classList.toggle("danger", isPageTranslating);
}

async function syncPageTranslationState() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!validTabId(tab?.id)) {
      setPageTranslateActiveUi(false);
      return;
    }
    const res = await chrome.tabs.sendMessage(tab.id, {
      type: "GET_PAGE_TRANSLATION_STATE",
    });
    if (res?.ok && res.active) {
      setPageTranslateActiveUi(true);
      if (res.mode) setPageTranslateModeUi(res.mode);
    } else {
      setPageTranslateActiveUi(false);
    }
  } catch {
    setPageTranslateActiveUi(false);
  }
}

async function switchActivePageMode(mode) {
  setPageTranslateModeUi(mode);
  saveConfig({ pageTranslateMode: mode });
  if (!isPageTranslating) return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!validTabId(tab?.id)) return;
    await chrome.tabs.sendMessage(tab.id, {
      type: "SET_PAGE_TRANSLATION_MODE",
      mode,
    });
  } catch {
    // ignore if tab is restricted or closed
  }
}

pageTranslateBtn.addEventListener("click", () => switchActivePageMode("bilingual"));
pageTranslateReplaceBtn.addEventListener("click", () => switchActivePageMode("replace"));
pageTranslateToggleBtn.addEventListener("click", async () => {
  if (isPageTranslating) {
    setPageTranslateError("");
    sendPageCommand("CLEAR_PAGE_TRANSLATION");
    return;
  }
  setPageTranslateError("");
  pageTranslateToggleBtn.disabled = true;
  pageTranslateToggleBtn.textContent = t("statusTranslating", "Translating...");
  try {
    const health = await sendRuntime({ type: "CHECK_HEALTH" });
    if (!health.ok) {
      setPageTranslateError(health.error?.message || t("errAppUnreachable"));
      setPageTranslateActiveUi(false);
      return;
    }
    if (!health.data?.vip) {
      setPageTranslateError(t("errVipRequired"));
      setPageTranslateActiveUi(false);
      return;
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!validTabId(tab?.id)) {
      setPageTranslateError(t("errProtectedPageTranslate"));
      setPageTranslateActiveUi(false);
      return;
    }

    const res = await sendToTab(tab.id, {
      type: "START_PAGE_TRANSLATION",
      mode: currentPageTranslateMode,
      showFeedback: false,
    });
    if (!res?.ok) {
      if (res?.error) setPageTranslateError(res.error);
      setPageTranslateActiveUi(false);
      return;
    }
    window.close();
  } catch (err) {
    setPageTranslateError(err?.message || t("errProtectedPageTranslate"));
    setPageTranslateActiveUi(false);
  }
});
clearPageTranslateBtn.addEventListener("click", () =>
  sendPageCommand("CLEAR_PAGE_TRANSLATION")
);

regionOcrBtn.addEventListener("click", async () => {
  regionOcrBtn.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!validTabId(tab?.id)) {
      setResult(ocrResult, t("errProtectedPageOcr"), "error");
      return;
    }
    // The content script checks health once for popup, menu and keyboard entry.
    const res = await sendToTab(tab.id, {
      type: "START_REGION_OCR",
      autoTranslate: ocrAutoTranslateCheck.checked,
      showFeedback: false,
    });
    if (!res?.ok) {
      if (!res?.cancelled) showOcrError(res?.error || { message: t("errNoResponse") });
      return;
    }
    window.close();
  } catch {
    setResult(ocrResult, t("errProtectedPageOcr"), "error");
  } finally {
    regionOcrBtn.disabled = !isServiceConnected;
  }
});

ocrFileInput.addEventListener("change", () => setOcrFile(ocrFileInput.files?.[0] || null));
bindDropZone(ocrFileInput, setOcrFile);
ocrImageBtn.addEventListener("click", doOcrImage);
copyOcrBtn.addEventListener("click", () =>
  copyWithFeedback(copyOcrBtn, lastOcrText, "commonCopy")
);
copyOcrTsvBtn.addEventListener("click", () =>
  copyWithFeedback(copyOcrTsvBtn, lastOcrTable?.tsv || "", "popupBtnCopyTsv")
);
exportOcrCsvBtn.addEventListener("click", () => {
  if (!lastOcrTable?.csv) return;
  triggerTextDownload(
    `\uFEFF${lastOcrTable.csv}`,
    `ocr-table-${Date.now()}.csv`,
    "text/csv;charset=utf-8"
  );
});
exportOcrTsvBtn.addEventListener("click", () => {
  if (!lastOcrTable?.tsv) return;
  triggerTextDownload(
    lastOcrTable.tsv,
    `ocr-table-${Date.now()}.tsv`,
    "text/tab-separated-values;charset=utf-8"
  );
});
translateOcrBtn.addEventListener("click", () => {
  if (!lastOcrText) return;
  translateInput.value = lastOcrText;
  syncTranslateBtn();
  switchTab("toolbox");
  switchTool("text");
  doTranslate();
});

audioFileInput.addEventListener("change", () => setAudioFile(audioFileInput.files?.[0] || null));
bindDropZone(audioFileInput, setAudioFile);
pageAudioSelect.addEventListener("change", () => {
  resetAudioSrtState();
  if (pageAudioSelect.value) {
    selectedAudioFile = null;
    audioFileInput.value = "";
    audioFileName.textContent = t("popupAudioFileDefault");
  }
  syncTranscribeBtn();
});
refreshAudiosBtn.addEventListener("click", probePageAudios);
recordAudioBtn.addEventListener("click", toggleRecording);
transcribeBtn.addEventListener("click", doTranscribeAudio);
copyAudioBtn.addEventListener("click", () =>
  copyWithFeedback(copyAudioBtn, lastAudioText, "commonCopy")
);
downloadAudioSrtBtn.addEventListener("click", () => {
  if (!lastAudioSrt) return;
  triggerTextDownload(lastAudioSrt, lastAudioSrtName, "application/x-subrip;charset=utf-8");
});
translateAudioBtn.addEventListener("click", () => {
  if (!lastAudioText) return;
  translateInput.value = lastAudioText;
  syncTranslateBtn();
  switchTab("toolbox");
  switchTool("text");
  doTranslate();
});

videoFileInput.addEventListener("change", () => setVideoFile(videoFileInput.files?.[0] || null));
bindDropZone(videoFileInput, setVideoFile);
pageVideoSelect.addEventListener("change", () => {
  resetVideoDownloadState();
  if (pageVideoSelect.value) {
    selectedVideoFile = null;
    videoFileInput.value = "";
    videoFileName.textContent = t("popupVideoFileDefault");
  }
  syncExtractVideoBtn();
});
refreshVideosBtn.addEventListener("click", probePageVideos);
extractVideoBtn.addEventListener("click", doExtractVideo);
downloadAudioBtn.addEventListener("click", () => {
  if (!lastDownloadUrl) return;
  const a = document.createElement("a");
  a.href = lastDownloadUrl;
  a.download = lastDownloadName || "audio.mp3";
  a.click();
});
downloadVideoSrtBtn.addEventListener("click", () => {
  if (!lastVideoSrt) return;
  triggerTextDownload(lastVideoSrt, lastVideoSrtName, "application/x-subrip;charset=utf-8");
});

window.addEventListener("pagehide", () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    try {
      mediaRecorder.stop();
    } catch {
      // ignore
    }
  }
});

(async () => {
  try {
    const cfg = await getConfig();
    await initI18n(cfg.uiLanguage || "auto");
    applyI18n(document);
    selectionModeSelect.value = ["inline", "icon", "auto", "off"].includes(
      cfg.selectionMode
    )
      ? cfg.selectionMode
      : "inline";
    setPageTranslateModeUi(cfg.pageTranslateMode || "bilingual");
    popupFooter.hidden = true;
    ocrAutoTranslateCheck.checked = Boolean(cfg.ocrAutoTranslate);
    ocrTargetLangRow.hidden = !ocrAutoTranslateCheck.checked;
    populateLanguages(
      cfg.sourceLanguage || "auto",
      cfg.targetLanguage,
      cfg.ocrLanguage || "auto"
    );
    syncConnectionUi();
    await Promise.all([
      refreshHealth(),
      initCurrentSiteRule(),
      syncPageTranslationState(),
      probePageAudios(),
      probePageVideos(),
    ]);
  } catch (err) {
    setResult(translateResult, err?.message || t("errInitFailed"), "error");
  }
})();
