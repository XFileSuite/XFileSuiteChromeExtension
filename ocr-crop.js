import { clearPendingOcrImage, loadPendingOcrImage } from "./shared/crop_store.js";
import { applyI18n, initI18n, t } from "./shared/i18n.js";
import { LANGUAGES, getConfig, getOcrLanguages, saveConfig } from "./shared/protocol.js";

const cropFileName = document.getElementById("cropFileName");
const cropSizeBadge = document.getElementById("cropSizeBadge");
const ocrLangSelect = document.getElementById("ocrLangSelect");
const pickImageInput = document.getElementById("pickImageInput");
const clearCropBtn = document.getElementById("clearCropBtn");
const fullOcrBtn = document.getElementById("fullOcrBtn");
const confirmOcrBtn = document.getElementById("confirmOcrBtn");

const cropStage = document.getElementById("cropStage");
const emptyState = document.getElementById("emptyState");
const cropImg = document.getElementById("cropImg");
const cropBox = document.getElementById("cropBox");

const resultPanel = document.getElementById("resultPanel");
const targetLangSelect = document.getElementById("targetLangSelect");
const copyOcrBtn = document.getElementById("copyOcrBtn");
const translateOcrBtn = document.getElementById("translateOcrBtn");
const explodeToolbar = document.getElementById("explodeToolbar");
const explodeCount = document.getElementById("explodeCount");
const selectAllChipsBtn = document.getElementById("selectAllChipsBtn");
const clearChipsBtn = document.getElementById("clearChipsBtn");
const ocrResultBox = document.getElementById("ocrResultBox");
const ocrChipGrid = document.getElementById("ocrChipGrid");
const ocrTableExportRow = document.getElementById("ocrTableExportRow");
const copyOcrTsvBtn = document.getElementById("copyOcrTsvBtn");
const exportOcrCsvBtn = document.getElementById("exportOcrCsvBtn");
const exportOcrTsvBtn = document.getElementById("exportOcrTsvBtn");

const translationSection = document.getElementById("translationSection");
const copyTransBtn = document.getElementById("copyTransBtn");
const transResultBox = document.getElementById("transResultBox");

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

let currentFile = null;
let currentFileName = "";
let currentMimeType = "image/png";
let currentImageUrl = "";
let currentAutoTranslate = false;
let cropRect = null; // normalized { x, y, w, h } 0..1
let dragging = false;
let startX = 0;
let startY = 0;

let lastOcrText = "";
let lastOcrLines = [];
let lastOcrTable = null;
let lastTranslatedText = "";
let transRunId = 0;

let splitMode = "block"; // "block" | "word" | "character"
let ocrTokens = [];
let ocrTokenLines = [];
let ocrVisualRows = [];
const selectedChipIndices = new Set();
let chipDragAnchor = null;
let chipDragBase = null;
let chipDragSelecting = true;

const SPECIAL_WORD_RE =
  /https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.-]+|\d+(?:[.,:/-]\d+)*%?|[A-Za-z\u00C0-\u024F\u0400-\u04FF\uAC00-\uD7AF]+(?:['’-][A-Za-z\u00C0-\u024F\u0400-\u04FF]+)*/g;
const WHITESPACE_RE = /\s+/g;

const wordSegmenter =
  typeof Intl !== "undefined" && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: "word" })
    : null;
const graphemeSegmenter =
  typeof Intl !== "undefined" && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function pushGraphemes(text, baseOffset, out) {
  if (graphemeSegmenter) {
    for (const seg of graphemeSegmenter.segment(text)) {
      if (seg.segment.trim()) {
        out.push({
          index: out.length,
          text: seg.segment,
          start: baseOffset + seg.index,
          end: baseOffset + seg.index + seg.segment.length,
        });
      }
    }
    return;
  }
  let offset = baseOffset;
  for (const ch of text) {
    if (ch.trim()) {
      out.push({ index: out.length, text: ch, start: offset, end: offset + ch.length });
    }
    offset += ch.length;
  }
}

function tokenizeOcrText(text, mode) {
  if (!text || !text.trim()) return [];
  const tokens = [];

  if (mode === "block") {
    let cursor = 0;
    while (cursor < text.length) {
      const nl = text.indexOf("\n", cursor);
      const end = nl === -1 ? text.length : nl;
      const raw = text.slice(cursor, end);
      const leadingTrim = raw.length - raw.trimStart().length;
      const trimmed = raw.trim();
      if (trimmed) {
        const start = cursor + leadingTrim;
        tokens.push({
          index: tokens.length,
          text: trimmed,
          start,
          end: start + trimmed.length,
        });
      }
      if (nl === -1) break;
      cursor = nl + 1;
    }
    return tokens;
  }

  if (mode === "character") {
    pushGraphemes(text, 0, tokens);
    return tokens;
  }

  let cursor = 0;
  SPECIAL_WORD_RE.lastIndex = 0;
  let match;
  const emitSegment = (start, end) => {
    const slice = text.slice(start, end);
    if (!slice.trim()) return;
    if (wordSegmenter) {
      for (const seg of wordSegmenter.segment(slice)) {
        if (seg.segment.trim()) {
          tokens.push({
            index: tokens.length,
            text: seg.segment,
            start: start + seg.index,
            end: start + seg.index + seg.segment.length,
          });
        }
      }
    } else {
      pushGraphemes(slice, start, tokens);
    }
  };
  while ((match = SPECIAL_WORD_RE.exec(text)) !== null) {
    if (match.index > cursor) emitSegment(cursor, match.index);
    const piece = match[0];
    if (piece.trim()) {
      tokens.push({
        index: tokens.length,
        text: piece,
        start: match.index,
        end: match.index + piece.length,
      });
    }
    cursor = match.index + piece.length;
  }
  if (cursor < text.length) emitSegment(cursor, text.length);
  return tokens;
}

function joinGroupedRows(rows, selectedSet, mode) {
  if (!rows.length || !selectedSet.size) return "";
  if (mode === "character") {
    let out = "";
    for (const row of rows) {
      for (const token of row) {
        if (selectedSet.has(token.index)) out += token.text;
      }
    }
    return out;
  }
  const sep = mode === "block" ? " " : "";
  const outRows = [];
  for (const row of rows) {
    const picked = [];
    for (const token of row) {
      if (selectedSet.has(token.index)) picked.push(token.text);
    }
    if (picked.length) outRows.push(picked.join(sep));
  }
  return outRows.join("\n");
}

function formatAllForCopy(rows, mode) {
  if (!rows.length) return lastOcrText;
  if (mode === "block") {
    return rows.map((row) => row.map((tok) => tok.text).join(" ")).join("\n");
  }
  if (mode === "word") {
    return rows
      .map((row) => row.map((tok) => tok.text.replace(WHITESPACE_RE, "")).join(""))
      .filter((line) => line.length > 0)
      .join("\n");
  }
  // character: concatenate all characters directly without spaces or newlines
  return rows
    .flat()
    .map((tok) => tok.text.replace(WHITESPACE_RE, ""))
    .join("");
}

function getEffectiveOcrText() {
  if (selectedChipIndices.size > 0) {
    return joinGroupedRows(ocrVisualRows, selectedChipIndices, splitMode);
  }
  return formatAllForCopy(ocrVisualRows, splitMode);
}

function getTextForTranslate() {
  if (selectedChipIndices.size > 0) {
    return joinGroupedRows(ocrVisualRows, selectedChipIndices, splitMode);
  }
  return formatAllForCopy(ocrVisualRows, "block");
}

function updateChipSelectionUI() {
  const chips = ocrChipGrid.querySelectorAll(".ocr-chip");
  chips.forEach((chip, idx) => {
    chip.classList.toggle("selected", selectedChipIndices.has(idx));
  });
  if (selectedChipIndices.size > 0) {
    explodeCount.textContent = t("cropSelectedCount", selectedChipIndices.size);
  } else {
    explodeCount.textContent = `${ocrTokens.length}`;
  }
}

function mapTokensToOcrLines(text, tokens, lines) {
  if (!tokens.length || !Array.isArray(lines) || !lines.length) return [];
  const spans = [];
  let searchFrom = 0;
  for (const line of lines) {
    const lineText = String(line?.text || "");
    if (!lineText) continue;
    const start = text.indexOf(lineText, searchFrom);
    if (start === -1) continue;
    const end = start + lineText.length;
    spans.push({ start, end, line });
    searchFrom = end;
  }
  if (!spans.length) return [];
  const mapped = new Array(tokens.length).fill(null);
  let spanIdx = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tokenStart = tokens[i].start;
    while (spanIdx < spans.length && spans[spanIdx].end <= tokenStart) {
      spanIdx++;
    }
    if (
      spanIdx < spans.length &&
      tokenStart >= spans[spanIdx].start &&
      tokenStart < spans[spanIdx].end
    ) {
      mapped[i] = spans[spanIdx].line;
    }
  }
  return mapped;
}

function tokenizeFromOcrLines(text, lines) {
  const tokens = [];
  const tokenLines = [];
  let searchFrom = 0;
  for (const line of lines) {
    const lineText = String(line?.text || "");
    let partCursor = 0;
    while (partCursor < lineText.length) {
      const nl = lineText.indexOf("\n", partCursor);
      const end = nl === -1 ? lineText.length : nl;
      const trimmed = lineText.slice(partCursor, end).trim();
      if (trimmed) {
        let start = text.indexOf(trimmed, searchFrom);
        if (start === -1) start = Math.max(0, Math.min(searchFrom, text.length));
        const tokenEnd = Math.min(start + trimmed.length, text.length);
        tokens.push({ index: tokens.length, text: trimmed, start, end: tokenEnd });
        tokenLines.push(line);
        searchFrom = tokenEnd;
      }
      if (nl === -1) break;
      partCursor = nl + 1;
    }
  }
  if (!tokens.length) {
    const fallback = tokenizeOcrText(text, "block");
    return { tokens: fallback, tokenLines: new Array(fallback.length).fill(null) };
  }
  return { tokens, tokenLines };
}

function groupTokensByVisualRow(text, tokens, tokenLines) {
  if (!tokens.length) return [];
  const useGeom = tokenLines.length === tokens.length;
  const rows = [];
  let current = [tokens[0]];
  for (let i = 1; i < tokens.length; i++) {
    const prev = tokens[i - 1];
    const token = tokens[i];
    const prevLine = useGeom ? tokenLines[i - 1] : null;
    const currLine = useGeom ? tokenLines[i] : null;

    let sameRow = false;
    if (prevLine && currLine && prevLine !== currLine) {
      const pH = prevLine.bottom - prevLine.top;
      const cH = currLine.bottom - currLine.top;
      const overlap = Math.min(prevLine.bottom, currLine.bottom) - Math.max(prevLine.top, currLine.top);
      const minH = Math.min(pH, cH);
      const maxH = Math.max(pH, cH);
      const centerDelta = Math.abs(
        (currLine.top + currLine.bottom) / 2 - (prevLine.top + prevLine.bottom) / 2
      );
      sameRow =
        minH > 0 &&
        currLine.left >= prevLine.left - 0.02 &&
        (overlap >= minH * 0.25 || centerDelta <= maxH * 0.6);
    }

    if (sameRow) {
      current.push(token);
      continue;
    }
    const gapStart = Math.max(0, Math.min(prev.end, text.length));
    const gapEnd = Math.max(gapStart, Math.min(token.start, text.length));
    if (text.slice(gapStart, gapEnd).includes("\n")) {
      rows.push(current);
      current = [token];
    } else {
      current.push(token);
    }
  }
  rows.push(current);
  return rows;
}

function renderOcrChips() {
  selectedChipIndices.clear();
  if (splitMode === "block" && Array.isArray(lastOcrLines) && lastOcrLines.length) {
    const res = tokenizeFromOcrLines(lastOcrText, lastOcrLines);
    ocrTokens = res.tokens;
    ocrTokenLines = res.tokenLines;
  } else {
    ocrTokens = tokenizeOcrText(lastOcrText, splitMode);
    ocrTokenLines = mapTokensToOcrLines(lastOcrText, ocrTokens, lastOcrLines);
  }
  if (!ocrTokens.length) {
    explodeToolbar.hidden = true;
    ocrChipGrid.hidden = true;
    ocrChipGrid.innerHTML = "";
    ocrResultBox.hidden = false;
    setBoxResult(ocrResultBox, t("msgNoTextRecognized"), "normal");
    return;
  }
  ocrResultBox.hidden = true;
  explodeToolbar.hidden = false;
  ocrChipGrid.hidden = false;
  ocrChipGrid.innerHTML = "";

  const rows = groupTokensByVisualRow(lastOcrText, ocrTokens, ocrTokenLines);
  ocrVisualRows = rows;
  const frag = document.createDocumentFragment();
  rows.forEach((rowTokens) => {
    const rowEl = document.createElement("div");
    rowEl.className = "ocr-chip-row";
    rowTokens.forEach((tok) => {
      const idx = tok.index;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ocr-chip";
      btn.dataset.index = String(idx);
      btn.textContent = tok.text;
      btn.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        chipDragAnchor = idx;
        chipDragBase = new Set(selectedChipIndices);
        chipDragSelecting = !selectedChipIndices.has(idx);
        applyChipDragRange(idx);
      });
      btn.addEventListener("mouseenter", () => {
        if (chipDragAnchor === null) return;
        applyChipDragRange(idx);
      });
      rowEl.appendChild(btn);
    });
    frag.appendChild(rowEl);
  });
  ocrChipGrid.appendChild(frag);
  updateChipSelectionUI();
}

function applyChipDragRange(curIdx) {
  if (chipDragAnchor === null || !chipDragBase) return;
  const start = Math.min(chipDragAnchor, curIdx);
  const end = Math.max(chipDragAnchor, curIdx);
  selectedChipIndices.clear();
  for (const v of chipDragBase) selectedChipIndices.add(v);
  for (let i = start; i <= end; i++) {
    if (chipDragSelecting) selectedChipIndices.add(i);
    else selectedChipIndices.delete(i);
  }
  updateChipSelectionUI();
}

window.addEventListener("mouseup", () => {
  chipDragAnchor = null;
  chipDragBase = null;
});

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
    reader.onerror = () => reject(new Error(t("errReadImageFailed")));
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

function setBoxResult(el, text, kind = "normal") {
  el.textContent = text;
  el.className = "result-box";
  if (kind === "muted") el.classList.add("muted");
  if (kind === "error") el.classList.add("error");
}

function revokeImageUrl() {
  if (currentImageUrl) {
    URL.revokeObjectURL(currentImageUrl);
    currentImageUrl = "";
  }
}

function populateOcrLanguages(selected) {
  ocrLangSelect.innerHTML = "";
  for (const lang of getOcrLanguages()) {
    const opt = document.createElement("option");
    opt.value = lang.code;
    opt.textContent = lang.label;
    if (lang.code === selected) opt.selected = true;
    ocrLangSelect.appendChild(opt);
  }
}

function populateTargetLanguages(selected) {
  targetLangSelect.innerHTML = "";
  for (const lang of LANGUAGES) {
    const opt = document.createElement("option");
    opt.value = lang.code;
    opt.textContent = lang.label;
    if (lang.code === selected) opt.selected = true;
    targetLangSelect.appendChild(opt);
  }
}

function getMetrics() {
  return {
    stageRect: cropStage.getBoundingClientRect(),
    imgRect: cropImg.getBoundingClientRect(),
  };
}

function renderCropBox(normRect) {
  if (!normRect) {
    cropBox.hidden = true;
    cropSizeBadge.textContent = t("popupCropFullBadge");
    clearCropBtn.disabled = true;
    return;
  }
  const { stageRect, imgRect } = getMetrics();
  if (!imgRect.width || !imgRect.height) return;
  const offsetLeft = imgRect.left - stageRect.left;
  const offsetTop = imgRect.top - stageRect.top;
  cropBox.style.left = `${offsetLeft + normRect.x * imgRect.width}px`;
  cropBox.style.top = `${offsetTop + normRect.y * imgRect.height}px`;
  cropBox.style.width = `${normRect.w * imgRect.width}px`;
  cropBox.style.height = `${normRect.h * imgRect.height}px`;
  cropBox.hidden = false;
  clearCropBtn.disabled = false;

  const pxW = Math.max(1, Math.round(normRect.w * (cropImg.naturalWidth || imgRect.width)));
  const pxH = Math.max(1, Math.round(normRect.h * (cropImg.naturalHeight || imgRect.height)));
  cropSizeBadge.textContent = `${pxW} × ${pxH}`;
}

function cropImageToBase64(imgEl, normRect) {
  const natW = imgEl.naturalWidth;
  const natH = imgEl.naturalHeight;
  const sx = Math.max(0, Math.min(natW - 1, Math.round(normRect.x * natW)));
  const sy = Math.max(0, Math.min(natH - 1, Math.round(normRect.y * natH)));
  const sw = Math.max(1, Math.min(natW - sx, Math.round(normRect.w * natW)));
  const sh = Math.max(1, Math.min(natH - sy, Math.round(normRect.h * natH)));
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, sw, sh);
  const outUrl = canvas.toDataURL("image/png");
  return outUrl.split(",")[1];
}

function showImage(blob, fileName, mimeType) {
  if (!blob) {
    currentFile = null;
    cropImg.hidden = true;
    emptyState.hidden = false;
    cropFileName.textContent = "";
    fullOcrBtn.disabled = true;
    confirmOcrBtn.disabled = true;
    renderCropBox(null);
    return;
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    resultPanel.hidden = false;
    setBoxResult(ocrResultBox, t("errImageOver20MB"), "error");
    return;
  }
  revokeImageUrl();
  currentFile = blob;
  currentFileName = fileName || blob.name || "image.png";
  currentMimeType = mimeType || blob.type || "image/png";
  currentImageUrl = URL.createObjectURL(blob);
  cropRect = null;
  cropFileName.textContent = currentFileName;
  emptyState.hidden = true;
  cropImg.hidden = false;
  fullOcrBtn.disabled = false;
  confirmOcrBtn.disabled = false;
  renderCropBox(null);
  cropImg.onload = () => requestAnimationFrame(() => renderCropBox(cropRect));
  cropImg.src = currentImageUrl;
}

async function runTranslate(text) {
  if (!text) return;
  const runId = ++transRunId;
  translationSection.hidden = false;
  lastTranslatedText = "";
  copyTransBtn.disabled = true;
  setBoxResult(transResultBox, t("statusTranslating"), "muted");
  const cfg = await getConfig();
  if (runId !== transRunId) return;
  const res = await sendRuntime({
    type: "TRANSLATE_TEXT",
    text,
    sourceLanguage:
      cfg.sourceLanguage && cfg.sourceLanguage !== "auto" ? cfg.sourceLanguage : undefined,
    targetLanguage: targetLangSelect.value || cfg.targetLanguage || "zh-Hans",
  });
  if (runId !== transRunId) return;
  if (!res.ok) {
    setBoxResult(transResultBox, res.error?.message || t("errTranslateFailed"), "error");
    return;
  }
  lastTranslatedText = res.data?.translatedText || "";
  copyTransBtn.disabled = !lastTranslatedText;
  setBoxResult(transResultBox, lastTranslatedText, "normal");
}

async function runOcr({ useCrop }) {
  if (!currentFile) return;
  resultPanel.hidden = false;
  requestAnimationFrame(() => {
    if (cropRect) renderCropBox(cropRect);
  });
  lastOcrText = "";
  lastOcrLines = [];
  lastOcrTable = null;
  ocrTokens = [];
  ocrTokenLines = [];
  ocrVisualRows = [];
  selectedChipIndices.clear();
  copyOcrBtn.disabled = true;
  translateOcrBtn.hidden = true;
  ocrTableExportRow.hidden = true;
  translationSection.hidden = true;
  explodeToolbar.hidden = true;
  ocrChipGrid.hidden = true;
  ocrChipGrid.innerHTML = "";
  ocrResultBox.hidden = false;
  setBoxResult(ocrResultBox, t("statusRecognizingImage"), "muted");

  confirmOcrBtn.disabled = true;
  fullOcrBtn.disabled = true;
  try {
    let base64;
    let mimeType = currentMimeType || "image/png";
    if (useCrop && cropRect && cropImg.naturalWidth > 0 && cropImg.naturalHeight > 0) {
      base64 = cropImageToBase64(cropImg, cropRect);
      mimeType = "image/png";
    } else {
      base64 = await fileToBase64(currentFile);
    }
    const res = await sendRuntime({
      type: "OCR_IMAGE_DATA",
      imageBase64: base64,
      mimeType,
      language: ocrLangSelect.value || "auto",
    });
    if (!res.ok) {
      setBoxResult(ocrResultBox, res.error?.message || t("errOcrFailed"), "error");
      return;
    }
    lastOcrText = res.data?.text || "";
    lastOcrLines = Array.isArray(res.data?.lines) ? res.data.lines : [];
    lastOcrTable = res.data?.isTable && res.data?.table ? res.data.table : null;
    copyOcrBtn.disabled = !lastOcrText;
    translateOcrBtn.hidden = !lastOcrText;
    ocrTableExportRow.hidden = !lastOcrTable;
    renderOcrChips();

    if (currentAutoTranslate && lastOcrText) {
      await runTranslate(lastOcrText);
    }
  } catch (err) {
    explodeToolbar.hidden = true;
    ocrChipGrid.hidden = true;
    ocrResultBox.hidden = false;
    setBoxResult(ocrResultBox, err?.message || t("errReadImageFailed"), "error");
  } finally {
    confirmOcrBtn.disabled = !currentFile;
    fullOcrBtn.disabled = !currentFile;
    requestAnimationFrame(() => {
      if (cropRect) renderCropBox(cropRect);
    });
  }
}

cropStage.addEventListener("mousedown", (e) => {
  if (!currentFile || cropImg.hidden) return;
  const { imgRect } = getMetrics();
  if (!imgRect.width || !imgRect.height) return;
  if (
    e.clientX < imgRect.left ||
    e.clientX > imgRect.right ||
    e.clientY < imgRect.top ||
    e.clientY > imgRect.bottom
  ) {
    return;
  }
  e.preventDefault();
  dragging = true;
  startX = e.clientX;
  startY = e.clientY;
  cropBox.hidden = true;
});

window.addEventListener("mousemove", (e) => {
  if (!dragging) return;
  const { imgRect } = getMetrics();
  if (!imgRect.width || !imgRect.height) return;
  const curX = Math.max(imgRect.left, Math.min(e.clientX, imgRect.right));
  const curY = Math.max(imgRect.top, Math.min(e.clientY, imgRect.bottom));
  const left = Math.min(startX, curX);
  const top = Math.min(startY, curY);
  const width = Math.abs(curX - startX);
  const height = Math.abs(curY - startY);
  if (width < 6 || height < 6) {
    renderCropBox(null);
    return;
  }
  renderCropBox({
    x: (left - imgRect.left) / imgRect.width,
    y: (top - imgRect.top) / imgRect.height,
    w: width / imgRect.width,
    h: height / imgRect.height,
  });
});

window.addEventListener("mouseup", (e) => {
  if (!dragging) return;
  dragging = false;
  const { imgRect } = getMetrics();
  if (!imgRect.width || !imgRect.height) return;
  const curX = Math.max(imgRect.left, Math.min(e.clientX, imgRect.right));
  const curY = Math.max(imgRect.top, Math.min(e.clientY, imgRect.bottom));
  const left = Math.min(startX, curX);
  const top = Math.min(startY, curY);
  const width = Math.abs(curX - startX);
  const height = Math.abs(curY - startY);
  if (width < 6 || height < 6) {
    cropRect = null;
    renderCropBox(null);
    return;
  }
  cropRect = {
    x: (left - imgRect.left) / imgRect.width,
    y: (top - imgRect.top) / imgRect.height,
    w: width / imgRect.width,
    h: height / imgRect.height,
  };
  renderCropBox(cropRect);
});

window.addEventListener("resize", () => {
  if (cropRect) renderCropBox(cropRect);
});

if (typeof ResizeObserver !== "undefined") {
  const ro = new ResizeObserver(() => {
    if (cropRect) renderCropBox(cropRect);
  });
  ro.observe(cropStage);
  ro.observe(cropImg);
}

document.querySelectorAll(".split-seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.split || "block";
    if (next === splitMode) return;
    splitMode = next;
    document.querySelectorAll(".split-seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.split === splitMode);
    });
    if (lastOcrText) renderOcrChips();
  });
});

selectAllChipsBtn.addEventListener("click", () => {
  selectedChipIndices.clear();
  for (let i = 0; i < ocrTokens.length; i++) selectedChipIndices.add(i);
  updateChipSelectionUI();
});

clearChipsBtn.addEventListener("click", () => {
  selectedChipIndices.clear();
  updateChipSelectionUI();
});

window.addEventListener("keydown", (e) => {
  const tag = e.target?.tagName;
  if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
  if (e.key === "Escape") {
    e.preventDefault();
    if (cropRect) {
      cropRect = null;
      renderCropBox(null);
    } else {
      window.close();
    }
  } else if (e.key === "Enter" && currentFile) {
    e.preventDefault();
    runOcr({ useCrop: Boolean(cropRect) });
  }
});

cropStage.addEventListener("dragover", (e) => {
  e.preventDefault();
  cropStage.classList.add("dragover");
});
cropStage.addEventListener("dragleave", () => cropStage.classList.remove("dragover"));
cropStage.addEventListener("drop", (e) => {
  e.preventDefault();
  cropStage.classList.remove("dragover");
  const file = e.dataTransfer?.files?.[0];
  if (file && file.type.startsWith("image/")) {
    showImage(file, file.name, file.type);
  }
});

pickImageInput.addEventListener("change", () => {
  const file = pickImageInput.files?.[0];
  pickImageInput.value = "";
  if (file) showImage(file, file.name, file.type);
});

ocrLangSelect.addEventListener("change", () => {
  saveConfig({ ocrLanguage: ocrLangSelect.value });
});

targetLangSelect.addEventListener("change", () => {
  saveConfig({ targetLanguage: targetLangSelect.value });
  if (!translationSection.hidden && lastOcrText) {
    runTranslate(getTextForTranslate());
  }
});

clearCropBtn.addEventListener("click", () => {
  cropRect = null;
  renderCropBox(null);
});
fullOcrBtn.addEventListener("click", () => runOcr({ useCrop: false }));
confirmOcrBtn.addEventListener("click", () => runOcr({ useCrop: Boolean(cropRect) }));

copyOcrBtn.addEventListener("click", () =>
  copyWithFeedback(copyOcrBtn, getEffectiveOcrText(), "commonCopy")
);
translateOcrBtn.addEventListener("click", () => runTranslate(getTextForTranslate()));
copyTransBtn.addEventListener("click", () =>
  copyWithFeedback(copyTransBtn, lastTranslatedText, "commonCopy")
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

window.addEventListener("pagehide", () => revokeImageUrl());

(async () => {
  const cfg = await getConfig();
  await initI18n(cfg.uiLanguage || "auto");
  applyI18n(document);
  populateOcrLanguages(cfg.ocrLanguage || "auto");
  populateTargetLanguages(cfg.targetLanguage || "zh-Hans");
  currentAutoTranslate = Boolean(cfg.ocrAutoTranslate);

  try {
    const pending = await loadPendingOcrImage();
    if (pending?.file) {
      if (pending.language) ocrLangSelect.value = pending.language;
      currentAutoTranslate = Boolean(pending.autoTranslate ?? cfg.ocrAutoTranslate);
      showImage(pending.file, pending.fileName, pending.mimeType);
      clearPendingOcrImage().catch(() => {});
    } else {
      showImage(null);
    }
  } catch {
    showImage(null);
  }
})();
