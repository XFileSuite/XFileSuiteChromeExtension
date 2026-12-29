import {
  LANGUAGES,
  OCR_LANGUAGES,
  SOURCE_LANGUAGES,
  getConfig,
  saveConfig,
} from "./shared/protocol.js";

const statusBadge = document.getElementById("statusBadge");
const openOptionsBtn = document.getElementById("openOptionsBtn");

const selectionModeSelect = document.getElementById("selectionModeSelect");
const sourceLangSelect = document.getElementById("sourceLangSelect");
const swapLangBtn = document.getElementById("swapLangBtn");
const targetLangSelect = document.getElementById("targetLangSelect");
const translateInput = document.getElementById("translateInput");
const translateBtn = document.getElementById("translateBtn");
const copyTranslateBtn = document.getElementById("copyTranslateBtn");
const translateResult = document.getElementById("translateResult");

const ocrLangSelect = document.getElementById("ocrLangSelect");
const regionOcrBtn = document.getElementById("regionOcrBtn");
const ocrFileInput = document.getElementById("ocrFileInput");
const ocrFileName = document.getElementById("ocrFileName");
const ocrImageBtn = document.getElementById("ocrImageBtn");
const copyOcrBtn = document.getElementById("copyOcrBtn");
const ocrResult = document.getElementById("ocrResult");
const translateOcrBtn = document.getElementById("translateOcrBtn");

const audioFileInput = document.getElementById("audioFileInput");
const audioFileName = document.getElementById("audioFileName");
const pageAudioSelect = document.getElementById("pageAudioSelect");
const refreshAudiosBtn = document.getElementById("refreshAudiosBtn");
const recordAudioBtn = document.getElementById("recordAudioBtn");
const transcribeBtn = document.getElementById("transcribeBtn");
const copyAudioBtn = document.getElementById("copyAudioBtn");
const audioResult = document.getElementById("audioResult");
const translateAudioBtn = document.getElementById("translateAudioBtn");

const videoFileInput = document.getElementById("videoFileInput");
const videoFileName = document.getElementById("videoFileName");
const pageVideoSelect = document.getElementById("pageVideoSelect");
const refreshVideosBtn = document.getElementById("refreshVideosBtn");
const videoFormatSelect = document.getElementById("videoFormatSelect");
const videoTranscribeCheck = document.getElementById("videoTranscribeCheck");
const extractVideoBtn = document.getElementById("extractVideoBtn");
const downloadAudioBtn = document.getElementById("downloadAudioBtn");
const videoResult = document.getElementById("videoResult");

let selectedOcrFile = null;
let selectedAudioFile = null;
let selectedVideoFile = null;
let mediaRecorder = null;
let recordedChunks = [];
let lastTranslatedText = "";
let lastOcrText = "";
let lastAudioText = "";
let lastDetectedSourceLanguage = "";
let lastDownloadUrl = "";
let lastDownloadName = "audio.mp3";

function sendRuntime(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (res) => {
      if (chrome.runtime.lastError) {
        resolve({
          ok: false,
          error: { message: chrome.runtime.lastError.message || "扩展通信失败" },
        });
        return;
      }
      resolve(res || { ok: false, error: { message: "无响应" } });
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
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}

function setResult(el, text, kind = "normal") {
  el.textContent = text;
  el.className = "result-box";
  if (kind === "muted") el.classList.add("muted");
  if (kind === "error") el.classList.add("error");
}

function resetDownloadState() {
  lastDownloadUrl = "";
  lastDownloadName = "audio.mp3";
  downloadAudioBtn.disabled = true;
}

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

function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `panel-${tabName}`);
  });
}

async function refreshHealth() {
  const res = await sendRuntime({ type: "CHECK_HEALTH" });
  statusBadge.className = "status-badge";
  if (res.ok && res.data) {
    if (res.data.vip) {
      statusBadge.textContent = "已连接 · VIP";
      statusBadge.classList.add("ok");
    } else {
      statusBadge.textContent = "已连接 · 非 VIP";
      statusBadge.classList.add("warn");
    }
  } else {
    statusBadge.textContent = "未连接 App";
    statusBadge.classList.add("err");
  }
}

async function probePageAudios() {
  pageAudioSelect.innerHTML = `<option value="">或选择当前网页探测到的音频</option>`;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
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
    // Page may not allow content script injection (e.g. chrome://)
  }
}

async function probePageVideos() {
  pageVideoSelect.innerHTML = `<option value="">或选择当前网页探测到的视频</option>`;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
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
    // Page may not allow content script injection (e.g. chrome://)
  }
}

async function doTranslate() {
  const text = translateInput.value.trim();
  if (!text) {
    lastTranslatedText = "";
    copyTranslateBtn.disabled = true;
    setResult(translateResult, "请先输入要翻译的文字。", "error");
    return;
  }
  lastTranslatedText = "";
  copyTranslateBtn.disabled = true;
  setResult(translateResult, "正在翻译...", "muted");
  const sourceLanguage = sourceLangSelect.value;
  const res = await sendRuntime({
    type: "TRANSLATE_TEXT",
    text,
    sourceLanguage: sourceLanguage !== "auto" ? sourceLanguage : undefined,
    targetLanguage: targetLangSelect.value,
  });
  if (!res.ok) {
    setResult(translateResult, res.error?.message || "翻译失败", "error");
    return;
  }
  lastDetectedSourceLanguage = res.data?.detectedSourceLanguage || "";
  lastTranslatedText = res.data?.translatedText || "";
  copyTranslateBtn.disabled = !lastTranslatedText;
  setResult(translateResult, lastTranslatedText, "normal");
}

async function doOcrImage() {
  if (!selectedOcrFile) {
    lastOcrText = "";
    copyOcrBtn.disabled = true;
    translateOcrBtn.hidden = true;
    setResult(ocrResult, "请先选择或拖拽一张图片，或点击上方框选网页截图。", "error");
    return;
  }
  lastOcrText = "";
  copyOcrBtn.disabled = true;
  translateOcrBtn.hidden = true;
  setResult(ocrResult, "正在识别图片文字...", "muted");
  try {
    const base64 = await fileToBase64(selectedOcrFile);
    const res = await sendRuntime({
      type: "OCR_IMAGE_DATA",
      imageBase64: base64,
      mimeType: selectedOcrFile.type || "image/png",
      language: ocrLangSelect.value || "auto",
    });
    if (!res.ok) {
      setResult(ocrResult, res.error?.message || "OCR 识别失败", "error");
      return;
    }
    lastOcrText = res.data?.text || "";
    copyOcrBtn.disabled = !lastOcrText;
    translateOcrBtn.hidden = !lastOcrText;
    setResult(ocrResult, lastOcrText || "未识别到文本内容。", "normal");
  } catch (err) {
    setResult(ocrResult, err.message || "读取图片失败", "error");
  }
}

async function doTranscribeAudio() {
  const pageAudioUrl = pageAudioSelect.value;
  if (!selectedAudioFile && !pageAudioUrl) {
    lastAudioText = "";
    copyAudioBtn.disabled = true;
    translateAudioBtn.hidden = true;
    setResult(audioResult, "请先选择音频文件、网页音频或录制一段语音。", "error");
    return;
  }
  lastAudioText = "";
  copyAudioBtn.disabled = true;
  translateAudioBtn.hidden = true;
  setResult(audioResult, "正在提交音频并识别...", "muted");
  try {
    let res;
    if (selectedAudioFile) {
      const base64 = await fileToBase64(selectedAudioFile);
      res = await sendRuntime({
        type: "ASR_AUDIO_DATA",
        audioBase64: base64,
        mimeType: selectedAudioFile.type || "audio/webm",
        fileName: selectedAudioFile.name || "audio.webm",
      });
    } else {
      res = await sendRuntime({
        type: "ASR_AUDIO_URL",
        url: pageAudioUrl,
      });
    }
    if (!res.ok) {
      setResult(audioResult, res.error?.message || "语音识别失败", "error");
      return;
    }
    lastAudioText = res.data?.text || "";
    copyAudioBtn.disabled = !lastAudioText;
    translateAudioBtn.hidden = !lastAudioText;
    setResult(audioResult, lastAudioText || "未识别到文本内容。", "normal");
  } catch (err) {
    setResult(audioResult, err.message || "读取音频失败", "error");
  }
}

async function openMicPermissionPage() {
  setResult(
    audioResult,
    "Chrome 不允许在弹窗内直接授权麦克风，已打开授权页面。请在该页点击“允许”后回到此处重试。",
    "muted"
  );
  await chrome.tabs.create({ url: chrome.runtime.getURL("mic-permission.html") });
}

async function toggleRecording() {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    recordAudioBtn.textContent = "开始录音";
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
      // Fallback to getUserMedia below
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
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      selectedAudioFile = new File([blob], `recording-${Date.now()}.webm`, {
        type: blob.type,
      });
      pageAudioSelect.value = "";
      audioFileName.textContent = `已录制：${selectedAudioFile.name}`;
    };
    mediaRecorder.start();
    recordAudioBtn.textContent = "停止录音";
    recordAudioBtn.classList.add("recording");
  } catch (err) {
    if (err?.name === "NotFoundError") {
      setResult(audioResult, "未检测到可用麦克风设备。", "error");
      return;
    }
    await openMicPermissionPage();
  }
}

async function doExtractVideo() {
  const pageUrl = pageVideoSelect.value;
  if (!selectedVideoFile && !pageUrl) {
    resetDownloadState();
    setResult(videoResult, "请先选择本地视频文件或网页视频。", "error");
    return;
  }
  resetDownloadState();
  setResult(videoResult, "正在提交视频并提取音轨...", "muted");
  const outputFormat = videoFormatSelect.value;
  const transcribe = videoTranscribeCheck.checked;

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
      });
    } else {
      res = await sendRuntime({
        type: "EXTRACT_VIDEO_AUDIO_URL",
        url: pageUrl,
        outputFormat,
        transcribe,
      });
    }
  } catch (err) {
    setResult(videoResult, err.message || "读取视频失败", "error");
    return;
  }

  if (!res.ok) {
    setResult(videoResult, res.error?.message || "提取音频失败", "error");
    return;
  }
  const d = res.data || {};
  const lines = [`已提取：${d.fileName || `audio.${outputFormat}`}`];
  if (d.durationSeconds) lines.push(`时长：${d.durationSeconds}s`);
  if (d.transcript) lines.push("", d.transcript);
  setResult(videoResult, lines.join("\n"), "normal");

  if (d.downloadUrl) {
    lastDownloadUrl = d.downloadUrl;
    lastDownloadName = d.fileName || `audio.${outputFormat}`;
    downloadAudioBtn.disabled = false;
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

function setOcrFile(file) {
  selectedOcrFile = file;
  ocrFileName.textContent = file ? file.name : "或选择 / 拖拽本地图片识别";
}

function setAudioFile(file) {
  selectedAudioFile = file;
  if (selectedAudioFile) {
    audioFileName.textContent = selectedAudioFile.name;
    pageAudioSelect.value = "";
  } else {
    audioFileName.textContent = "选择或拖拽音频文件";
  }
}

function setVideoFile(file) {
  selectedVideoFile = file;
  resetDownloadState();
  if (selectedVideoFile) {
    videoFileName.textContent = selectedVideoFile.name;
    pageVideoSelect.value = "";
  } else {
    videoFileName.textContent = "选择或拖拽本地视频文件";
  }
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

openOptionsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());
statusBadge.addEventListener("click", () => chrome.runtime.openOptionsPage());

selectionModeSelect.addEventListener("change", () =>
  saveConfig({ selectionMode: selectionModeSelect.value })
);

sourceLangSelect.addEventListener("change", () =>
  saveConfig({ sourceLanguage: sourceLangSelect.value })
);

targetLangSelect.addEventListener("change", () =>
  saveConfig({ targetLanguage: targetLangSelect.value })
);

ocrLangSelect.addEventListener("change", () =>
  saveConfig({ ocrLanguage: ocrLangSelect.value })
);

swapLangBtn.addEventListener("click", () => {
  const curSource = sourceLangSelect.value;
  const curTarget = targetLangSelect.value;
  const nextTarget =
    curSource !== "auto" ? curSource : lastDetectedSourceLanguage || curTarget;
  sourceLangSelect.value = curTarget;
  targetLangSelect.value = nextTarget;
  saveConfig({ sourceLanguage: curTarget, targetLanguage: nextTarget });
});

translateBtn.addEventListener("click", doTranslate);
copyTranslateBtn.addEventListener("click", async () => {
  if (!lastTranslatedText) return;
  await navigator.clipboard.writeText(lastTranslatedText);
  copyTranslateBtn.textContent = "已复制";
  setTimeout(() => (copyTranslateBtn.textContent = "复制译文"), 1200);
});

regionOcrBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "START_REGION_OCR" });
    } catch {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"],
      });
      await chrome.tabs.sendMessage(tab.id, { type: "START_REGION_OCR" });
    }
    window.close();
  } catch {
    setResult(
      ocrResult,
      "当前页面为浏览器系统页或受保护页面，无法截图识别，请在普通网页中使用。",
      "error"
    );
  }
});

ocrFileInput.addEventListener("change", () => setOcrFile(ocrFileInput.files?.[0] || null));
bindDropZone(ocrFileInput, setOcrFile);
ocrImageBtn.addEventListener("click", doOcrImage);
copyOcrBtn.addEventListener("click", async () => {
  if (!lastOcrText) return;
  await navigator.clipboard.writeText(lastOcrText);
  copyOcrBtn.textContent = "已复制";
  setTimeout(() => (copyOcrBtn.textContent = "复制"), 1200);
});
translateOcrBtn.addEventListener("click", () => {
  if (!lastOcrText) return;
  translateInput.value = lastOcrText;
  switchTab("translate");
  doTranslate();
});

audioFileInput.addEventListener("change", () => setAudioFile(audioFileInput.files?.[0] || null));
bindDropZone(audioFileInput, setAudioFile);
pageAudioSelect.addEventListener("change", () => {
  if (pageAudioSelect.value) {
    selectedAudioFile = null;
    audioFileInput.value = "";
    audioFileName.textContent = "选择或拖拽音频文件";
  }
});
refreshAudiosBtn.addEventListener("click", probePageAudios);
recordAudioBtn.addEventListener("click", toggleRecording);
transcribeBtn.addEventListener("click", doTranscribeAudio);
copyAudioBtn.addEventListener("click", async () => {
  if (!lastAudioText) return;
  await navigator.clipboard.writeText(lastAudioText);
  copyAudioBtn.textContent = "已复制";
  setTimeout(() => (copyAudioBtn.textContent = "复制"), 1200);
});
translateAudioBtn.addEventListener("click", () => {
  if (!lastAudioText) return;
  translateInput.value = lastAudioText;
  switchTab("translate");
  doTranslate();
});

videoFileInput.addEventListener("change", () => setVideoFile(videoFileInput.files?.[0] || null));
bindDropZone(videoFileInput, setVideoFile);
pageVideoSelect.addEventListener("change", () => {
  resetDownloadState();
  if (pageVideoSelect.value) {
    selectedVideoFile = null;
    videoFileInput.value = "";
    videoFileName.textContent = "选择或拖拽本地视频文件";
  }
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

(async () => {
  const cfg = await getConfig();
  selectionModeSelect.value = cfg.selectionMode;
  populateLanguages(
    cfg.sourceLanguage || "auto",
    cfg.targetLanguage,
    cfg.ocrLanguage || "auto"
  );
  await Promise.all([refreshHealth(), probePageAudios(), probePageVideos()]);
})();
