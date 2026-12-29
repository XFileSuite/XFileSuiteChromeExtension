(() => {
  if (window.__xfsHelperInjected) return;
  window.__xfsHelperInjected = true;

  const LANGUAGES = [
    { code: "zh-Hans", label: "简体中文" },
    { code: "zh-Hant", label: "繁體中文" },
    { code: "en", label: "English" },
    { code: "ja", label: "日本語" },
    { code: "ko", label: "한국어" },
    { code: "fr", label: "Français" },
    { code: "de", label: "Deutsch" },
    { code: "es", label: "Español" },
  ];
  const SOURCE_LANGUAGES = [
    { code: "auto", label: "自动检测" },
    ...LANGUAGES,
  ];

  const HOST_ID = "xfs-helper-shadow-host";
  let config = {
    sourceLanguage: "auto",
    targetLanguage: "zh-Hans",
    ocrLanguage: "auto",
    selectionMode: "icon",
  };

  let host = null;
  let shadow = null;
  let iconEl = null;
  let cardEl = null;
  let regionOverlayEl = null;
  let lastSelectionText = "";
  let lastSelectionRect = null;
  let currentCardSourceText = "";
  let lastDetectedSourceLanguage = "";

  function ensureShadow() {
    if (shadow && host && document.documentElement.contains(host)) return shadow;
    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText =
      "all: initial; position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647;";
    shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = `
      :host {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", sans-serif;
        color: #18181b;
      }
      * {
        box-sizing: border-box;
      }
      .xfs-icon {
        position: fixed;
        z-index: 2147483647;
        width: 28px;
        height: 28px;
        border-radius: 8px;
        border: 1px solid rgba(37, 99, 235, 0.25);
        background: #ffffff;
        color: #2563eb;
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.16);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        font-weight: 700;
        user-select: none;
        transition: transform 0.12s ease, background 0.12s ease;
      }
      .xfs-icon:hover {
        transform: scale(1.06);
        background: #eff6ff;
      }
      .xfs-card {
        position: fixed;
        z-index: 2147483647;
        width: 340px;
        max-width: calc(100vw - 24px);
        max-height: min(460px, calc(100vh - 24px));
        display: flex;
        flex-direction: column;
        background: rgba(255, 255, 255, 0.98);
        backdrop-filter: blur(12px);
        border: 1px solid rgba(15, 23, 42, 0.12);
        border-radius: 12px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.2);
        overflow: hidden;
        font-size: 13px;
        line-height: 1.5;
      }
      .xfs-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 10px;
        background: #f8fafc;
        border-bottom: 1px solid #e2e8f0;
      }
      .xfs-title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
        font-size: 12px;
        color: #0f172a;
      }
      .xfs-badge {
        font-size: 10px;
        font-weight: 600;
        padding: 1px 6px;
        border-radius: 999px;
        background: #e0f2fe;
        color: #0369a1;
      }
      .xfs-close {
        border: none;
        background: transparent;
        color: #64748b;
        cursor: pointer;
        font-size: 16px;
        line-height: 1;
        padding: 2px 5px;
        border-radius: 6px;
      }
      .xfs-close:hover {
        background: #e2e8f0;
        color: #0f172a;
      }
      .xfs-toolbar {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 10px 0;
      }
      .xfs-select {
        flex: 1;
        min-width: 0;
        font-size: 12px;
        padding: 4px 6px;
        border-radius: 6px;
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #0f172a;
      }
      .xfs-swap {
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #334155;
        border-radius: 6px;
        padding: 3px 6px;
        font-size: 12px;
        cursor: pointer;
        flex-shrink: 0;
      }
      .xfs-swap:hover {
        background: #f1f5f9;
      }
      .xfs-body {
        padding: 10px;
        overflow-y: auto;
        white-space: pre-wrap;
        word-break: break-word;
        color: #18181b;
        min-height: 44px;
      }
      .xfs-source {
        font-size: 11px;
        color: #64748b;
        margin-bottom: 6px;
        padding-bottom: 6px;
        border-bottom: 1px dashed #e2e8f0;
        max-height: 76px;
        overflow-y: auto;
      }
      .xfs-muted {
        color: #64748b;
      }
      .xfs-error {
        color: #b91c1c;
        background: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 8px;
        padding: 8px;
        font-size: 12px;
      }
      .xfs-footer {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
        padding: 8px 10px;
        border-top: 1px solid #f1f5f9;
        background: #f8fafc;
      }
      .xfs-btn {
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #0f172a;
        border-radius: 6px;
        padding: 4px 9px;
        font-size: 12px;
        cursor: pointer;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .xfs-btn:hover {
        background: #f1f5f9;
      }
      .xfs-btn.primary {
        background: #2563eb;
        border-color: #2563eb;
        color: #fff;
      }
      .xfs-btn.primary:hover {
        background: #1d4ed8;
      }
      .xfs-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        background: rgba(15, 23, 42, 0.28);
        cursor: crosshair;
        user-select: none;
      }
      .xfs-overlay-tip {
        position: fixed;
        top: 18px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(15, 23, 42, 0.88);
        color: #fff;
        font-size: 12px;
        padding: 6px 12px;
        border-radius: 999px;
        pointer-events: none;
      }
      .xfs-selection-box {
        position: fixed;
        border: 2px solid #2563eb;
        background: rgba(37, 99, 235, 0.14);
        pointer-events: none;
      }
      .xfs-size-tag {
        position: fixed;
        background: #2563eb;
        color: #fff;
        font-size: 11px;
        padding: 2px 6px;
        border-radius: 4px;
        pointer-events: none;
      }
    `;
    shadow.appendChild(style);
    (document.documentElement || document.body).appendChild(host);
    return shadow;
  }

  function isContextValid() {
    try {
      return Boolean(chrome?.runtime?.id);
    } catch {
      return false;
    }
  }

  function loadConfig() {
    if (!isContextValid() || !chrome.storage?.local) return;
    try {
      chrome.storage.local.get(
        ["sourceLanguage", "targetLanguage", "ocrLanguage", "selectionMode"],
        (items) => {
          if (!isContextValid() || chrome.runtime?.lastError) return;
          if (items) config = { ...config, ...items };
        }
      );
    } catch {
      // Extension context was invalidated after reload.
    }
  }
  loadConfig();

  if (isContextValid()) {
    try {
      chrome.storage?.onChanged?.addListener((changes, area) => {
        if (!isContextValid() || area !== "local") return;
        for (const key of ["sourceLanguage", "targetLanguage", "ocrLanguage", "selectionMode"]) {
          if (changes[key]) config[key] = changes[key].newValue;
        }
      });
    } catch {
      // Ignore invalidated context.
    }
  }

  function sendRuntime(msg) {
    if (!isContextValid()) {
      return Promise.resolve({
        ok: false,
        error: {
          code: "CONTEXT_INVALIDATED",
          message: "扩展已更新或重新加载，请刷新当前网页后再试。",
        },
      });
    }
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (response) => {
          if (!isContextValid() || chrome.runtime?.lastError) {
            resolve({
              ok: false,
              error: {
                code: "CONTEXT_INVALIDATED",
                message:
                  chrome.runtime?.lastError?.message ||
                  "扩展已更新或重新加载，请刷新当前网页后再试。",
              },
            });
            return;
          }
          resolve(response || { ok: false, error: { code: "UNKNOWN", message: "无响应" } });
        });
      } catch {
        resolve({
          ok: false,
          error: {
            code: "CONTEXT_INVALIDATED",
            message: "扩展已更新或重新加载，请刷新当前网页后再试。",
          },
        });
      }
    });
  }

  function hideIcon() {
    if (iconEl) {
      iconEl.remove();
      iconEl = null;
    }
  }

  function hideCard() {
    if (cardEl) {
      cardEl.remove();
      cardEl = null;
    }
  }

  function clampPosition(left, top, width, height) {
    const pad = 12;
    const maxLeft = Math.max(pad, window.innerWidth - width - pad);
    const maxTop = Math.max(pad, window.innerHeight - height - pad);
    return {
      left: Math.min(Math.max(pad, left), maxLeft),
      top: Math.min(Math.max(pad, top), maxTop),
    };
  }

  function isPasswordOrOwnTarget(target) {
    if (!target) return false;
    if (target === host || (host && host.contains(target))) return true;
    if (target.tagName === "INPUT" && target.type === "password") return true;
    return false;
  }

  function getSelectionInfo() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return null;
    const text = sel.toString().trim();
    if (!text) return null;
    let rect = null;
    try {
      const range = sel.getRangeAt(0);
      const r = range.getBoundingClientRect();
      if (r && (r.width > 0 || r.height > 0)) rect = r;
    } catch {
      rect = null;
    }
    return { text, rect };
  }

  function showSelectionIcon(text, rect) {
    hideIcon();
    lastSelectionText = text;
    lastSelectionRect = rect;
    const root = ensureShadow();
    const btn = document.createElement("button");
    btn.className = "xfs-icon";
    btn.type = "button";
    btn.title = "使用 XFileSuite 翻译";
    btn.textContent = "译";

    const rawLeft = rect ? rect.right + 6 : window.innerWidth - 60;
    const rawTop = rect ? rect.bottom + 6 : 80;
    const pos = clampPosition(rawLeft, rawTop, 28, 28);
    btn.style.left = `${pos.left}px`;
    btn.style.top = `${pos.top}px`;

    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideIcon();
      openTranslateCard(lastSelectionText, lastSelectionRect);
    });

    iconEl = btn;
    root.appendChild(btn);
  }

  function createCardShell({ title, badge, rect, withLangSelect = false, onLangChange, onSwap }) {
    hideCard();
    const root = ensureShadow();
    const card = document.createElement("div");
    card.className = "xfs-card";

    const header = document.createElement("div");
    header.className = "xfs-header";
    const titleWrap = document.createElement("div");
    titleWrap.className = "xfs-title";
    titleWrap.textContent = title;
    if (badge) {
      const b = document.createElement("span");
      b.className = "xfs-badge";
      b.textContent = badge.text;
      titleWrap.appendChild(b);
    }
    const closeBtn = document.createElement("button");
    closeBtn.className = "xfs-close";
    closeBtn.type = "button";
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", hideCard);
    header.append(titleWrap, closeBtn);
    card.appendChild(header);

    let sourceLangSelect = null;
    let langSelect = null;
    if (withLangSelect) {
      const toolbar = document.createElement("div");
      toolbar.className = "xfs-toolbar";
      sourceLangSelect = document.createElement("select");
      sourceLangSelect.className = "xfs-select";
      for (const l of SOURCE_LANGUAGES) {
        const opt = document.createElement("option");
        opt.value = l.code;
        opt.textContent = l.label;
        if (l.code === (config.sourceLanguage || "auto")) opt.selected = true;
        sourceLangSelect.appendChild(opt);
      }

      const swapBtn = document.createElement("button");
      swapBtn.className = "xfs-swap";
      swapBtn.type = "button";
      swapBtn.title = "互换源语言与目标语言";
      swapBtn.textContent = "⇄";

      langSelect = document.createElement("select");
      langSelect.className = "xfs-select";
      for (const l of LANGUAGES) {
        const opt = document.createElement("option");
        opt.value = l.code;
        opt.textContent = l.label;
        if (l.code === config.targetLanguage) opt.selected = true;
        langSelect.appendChild(opt);
      }

      const notify = () => {
        if (onLangChange) onLangChange(sourceLangSelect.value, langSelect.value);
      };
      sourceLangSelect.addEventListener("change", notify);
      langSelect.addEventListener("change", notify);
      swapBtn.addEventListener("click", () => {
        if (onSwap) onSwap(sourceLangSelect.value, langSelect.value);
      });

      toolbar.append(sourceLangSelect, swapBtn, langSelect);
      card.appendChild(toolbar);
    }

    const body = document.createElement("div");
    body.className = "xfs-body";
    const footer = document.createElement("div");
    footer.className = "xfs-footer";
    card.append(body, footer);

    if (rect) {
      const pos = clampPosition(rect.left, rect.bottom + 8, 340, 220);
      card.style.left = `${pos.left}px`;
      card.style.top = `${pos.top}px`;
    } else {
      card.style.right = "18px";
      card.style.top = "18px";
    }

    card.addEventListener("mousedown", (e) => e.stopPropagation());
    card.addEventListener("mouseup", (e) => e.stopPropagation());

    cardEl = card;
    root.appendChild(card);
    return { card, header, titleWrap, body, footer, sourceLangSelect, langSelect };
  }

  function renderError(body, footer, error, retryFn) {
    body.innerHTML = "";
    footer.innerHTML = "";
    const box = document.createElement("div");
    box.className = "xfs-error";
    box.textContent = error?.message || "操作失败";
    body.appendChild(box);

    if (error?.actionType === "open_options") {
      const btn = document.createElement("button");
      btn.className = "xfs-btn primary";
      btn.type = "button";
      btn.textContent = error.actionLabel || "打开设置";
      btn.addEventListener("click", () => sendRuntime({ type: "OPEN_OPTIONS" }));
      footer.appendChild(btn);
    } else if (error?.actionUrl) {
      const link = document.createElement("a");
      link.className = "xfs-btn primary";
      link.href = error.actionUrl;
      link.textContent = error.actionLabel || "打开 XFileSuite";
      footer.appendChild(link);
    }

    if (retryFn) {
      const retry = document.createElement("button");
      retry.className = "xfs-btn";
      retry.type = "button";
      retry.textContent = "重试";
      retry.addEventListener("click", retryFn);
      footer.appendChild(retry);
    }
  }

  function addCopyButton(footer, textToCopy) {
    const copyBtn = document.createElement("button");
    copyBtn.className = "xfs-btn";
    copyBtn.type = "button";
    copyBtn.textContent = "复制";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(textToCopy);
        copyBtn.textContent = "已复制";
        setTimeout(() => (copyBtn.textContent = "复制"), 1200);
      } catch {
        copyBtn.textContent = "复制失败";
      }
    });
    footer.appendChild(copyBtn);
  }

  async function openTranslateCard(text, rect, targetLanguage, sourceLanguage) {
    const sourceText = (text || "").trim();
    if (!sourceText) return;
    currentCardSourceText = sourceText;
    const source = sourceLanguage ?? config.sourceLanguage ?? "auto";
    const target = targetLanguage || config.targetLanguage || "zh-Hans";

    const shell = createCardShell({
      title: "XFileSuite 翻译",
      rect,
      withLangSelect: true,
      onLangChange: (newSource, newTarget) =>
        openTranslateCard(currentCardSourceText, rect, newTarget, newSource),
      onSwap: (curSource, curTarget) => {
        const nextTarget =
          curSource !== "auto"
            ? curSource
            : lastDetectedSourceLanguage || curTarget;
        openTranslateCard(currentCardSourceText, rect, nextTarget, curTarget);
      },
    });
    if (shell.sourceLangSelect) shell.sourceLangSelect.value = source;
    if (shell.langSelect) shell.langSelect.value = target;

    shell.body.innerHTML = "";
    const loading = document.createElement("div");
    loading.className = "xfs-muted";
    loading.textContent = "正在翻译...";
    shell.body.appendChild(loading);

    const res = await sendRuntime({
      type: "TRANSLATE_TEXT",
      text: sourceText,
      sourceLanguage: source !== "auto" ? source : undefined,
      targetLanguage: target,
    });
    if (!cardEl || shell.card !== cardEl) return;

    if (!res.ok) {
      renderError(shell.body, shell.footer, res.error, () =>
        openTranslateCard(sourceText, rect, target, source)
      );
      return;
    }

    const data = res.data || {};
    const translated = data.translatedText || "";
    lastDetectedSourceLanguage = data.detectedSourceLanguage || "";
    if (data.detectedSourceLanguage) {
      const b = document.createElement("span");
      b.className = "xfs-badge";
      b.textContent = data.detectedSourceLanguage;
      shell.titleWrap.appendChild(b);
    }

    shell.body.innerHTML = "";
    const srcEl = document.createElement("div");
    srcEl.className = "xfs-source";
    srcEl.textContent = sourceText;
    const outEl = document.createElement("div");
    outEl.textContent = translated;
    shell.body.append(srcEl, outEl);

    shell.footer.innerHTML = "";
    addCopyButton(shell.footer, translated);
    const retryBtn = document.createElement("button");
    retryBtn.className = "xfs-btn";
    retryBtn.type = "button";
    retryBtn.textContent = "重新翻译";
    retryBtn.addEventListener("click", () =>
      openTranslateCard(
        sourceText,
        rect,
        shell.langSelect?.value || target,
        shell.sourceLangSelect?.value || source
      )
    );
    shell.footer.appendChild(retryBtn);
  }

  function showTextResultCard({ title, text, downloadUrl, downloadName, retryFn }) {
    const shell = createCardShell({
      title,
      rect: null,
    });
    shell.body.textContent = text || "未识别到文本内容。";
    shell.footer.innerHTML = "";
    if (text) {
      addCopyButton(shell.footer, text);
      const transBtn = document.createElement("button");
      transBtn.className = "xfs-btn primary";
      transBtn.type = "button";
      transBtn.textContent = "翻译结果";
      transBtn.addEventListener("click", () => openTranslateCard(text, null));
      shell.footer.appendChild(transBtn);
    }
    if (downloadUrl) {
      const dl = document.createElement("a");
      dl.className = "xfs-btn";
      dl.href = downloadUrl;
      dl.download = downloadName || "audio.mp3";
      dl.textContent = "下载音频";
      shell.footer.appendChild(dl);
    }
    if (retryFn && !text && !downloadUrl) {
      const retry = document.createElement("button");
      retry.className = "xfs-btn";
      retry.type = "button";
      retry.textContent = "重试";
      retry.addEventListener("click", retryFn);
      shell.footer.appendChild(retry);
    }
  }

  function showLoadingCard(title, message) {
    const shell = createCardShell({
      title,
      rect: null,
    });
    const el = document.createElement("div");
    el.className = "xfs-muted";
    el.textContent = message;
    shell.body.appendChild(el);
    return shell;
  }

  function cleanupRegionOverlay() {
    if (regionOverlayEl) {
      regionOverlayEl.remove();
      regionOverlayEl = null;
    }
    window.removeEventListener("keydown", onRegionEsc, true);
  }

  function onRegionEsc(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      cleanupRegionOverlay();
    }
  }

  async function cropDataUrlToBase64(dataUrl, rect) {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("无法加载截图"));
      img.src = dataUrl;
    });
    const dpr = window.devicePixelRatio || 1;
    const sx = Math.max(0, Math.round(rect.left * dpr));
    const sy = Math.max(0, Math.round(rect.top * dpr));
    const sw = Math.min(img.width - sx, Math.round(rect.width * dpr));
    const sh = Math.min(img.height - sy, Math.round(rect.height * dpr));
    if (sw <= 1 || sh <= 1) {
      throw new Error("选区过小，请重新框选。");
    }
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const outUrl = canvas.toDataURL("image/png");
    return outUrl.split(",")[1];
  }

  function startRegionOcr() {
    hideIcon();
    hideCard();
    cleanupRegionOverlay();
    const root = ensureShadow();

    const overlay = document.createElement("div");
    overlay.className = "xfs-overlay";
    const tip = document.createElement("div");
    tip.className = "xfs-overlay-tip";
    tip.textContent = "拖拽框选要识别文字的区域，按 Esc 取消";
    overlay.appendChild(tip);

    let startX = 0;
    let startY = 0;
    let box = null;
    let sizeTag = null;
    let dragging = false;

    const updateBox = (x1, y1, x2, y2) => {
      const left = Math.min(x1, x2);
      const top = Math.min(y1, y2);
      const width = Math.abs(x2 - x1);
      const height = Math.abs(y2 - y1);
      box.style.left = `${left}px`;
      box.style.top = `${top}px`;
      box.style.width = `${width}px`;
      box.style.height = `${height}px`;
      sizeTag.style.left = `${left}px`;
      sizeTag.style.top = `${Math.max(4, top - 22)}px`;
      sizeTag.textContent = `${Math.round(width)} × ${Math.round(height)}`;
      return { left, top, width, height };
    };

    overlay.addEventListener("mousedown", (e) => {
      e.preventDefault();
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      box = document.createElement("div");
      box.className = "xfs-selection-box";
      sizeTag = document.createElement("div");
      sizeTag.className = "xfs-size-tag";
      overlay.append(box, sizeTag);
      updateBox(startX, startY, startX, startY);
    });

    overlay.addEventListener("mousemove", (e) => {
      if (!dragging || !box) return;
      updateBox(startX, startY, e.clientX, e.clientY);
    });

    overlay.addEventListener("mouseup", async (e) => {
      if (!dragging) return;
      dragging = false;
      const rect = updateBox(startX, startY, e.clientX, e.clientY);
      cleanupRegionOverlay();
      if (rect.width < 6 || rect.height < 6) return;

      // Wait a frame so the overlay is completely cleared before capturing.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const shell = showLoadingCard("区域截图 OCR", "正在截取并识别文字...");

      const cap = await sendRuntime({ type: "CAPTURE_VISIBLE_TAB" });
      if (!cap.ok || !cap.data?.dataUrl) {
        renderError(shell.body, shell.footer, cap.error || { message: "截图失败" }, startRegionOcr);
        return;
      }

      let base64;
      try {
        base64 = await cropDataUrlToBase64(cap.data.dataUrl, rect);
      } catch (err) {
        renderError(shell.body, shell.footer, { message: err.message }, startRegionOcr);
        return;
      }

      const ocrRes = await sendRuntime({
        type: "OCR_IMAGE_DATA",
        imageBase64: base64,
        mimeType: "image/png",
        language: config.ocrLanguage || "auto",
      });
      if (!ocrRes.ok) {
        renderError(shell.body, shell.footer, ocrRes.error, startRegionOcr);
        return;
      }
      showTextResultCard({
        title: "区域截图 OCR",
        text: ocrRes.data?.text || "",
        retryFn: startRegionOcr,
      });
    });

    window.addEventListener("keydown", onRegionEsc, true);
    regionOverlayEl = overlay;
    root.appendChild(overlay);
  }

  async function runOcrImageUrl(url) {
    const shell = showLoadingCard("图片 OCR 识别", "正在识别图片文字...");
    const res = await sendRuntime({
      type: "OCR_IMAGE_URL",
      url,
      language: config.ocrLanguage || "auto",
    });
    if (!res.ok) {
      renderError(shell.body, shell.footer, res.error, () => runOcrImageUrl(url));
      return;
    }
    showTextResultCard({ title: "图片 OCR 识别", text: res.data?.text || "" });
  }

  async function runAsrAudioUrl(url) {
    const shell = showLoadingCard("音频语音识别", "正在提交音频并转写...");
    const res = await sendRuntime({ type: "ASR_AUDIO_URL", url });
    if (!res.ok) {
      renderError(shell.body, shell.footer, res.error, () => runAsrAudioUrl(url));
      return;
    }
    showTextResultCard({ title: "音频语音识别", text: res.data?.text || "" });
  }

  async function runExtractVideoUrl(url) {
    const shell = showLoadingCard("视频提取音频", "正在提取音轨...");
    const res = await sendRuntime({
      type: "EXTRACT_VIDEO_AUDIO_URL",
      url,
      outputFormat: "mp3",
      transcribe: true,
    });
    if (!res.ok) {
      renderError(shell.body, shell.footer, res.error, () => runExtractVideoUrl(url));
      return;
    }
    const d = res.data || {};
    const summary = d.transcript
      ? d.transcript
      : `已提取音频文件：${d.fileName || "audio.mp3"}`;
    showTextResultCard({
      title: "视频提取音频",
      text: summary,
      downloadUrl: d.downloadUrl || "",
      downloadName: d.fileName || "audio.mp3",
    });
  }

  document.addEventListener("mouseup", (e) => {
    if (isPasswordOrOwnTarget(e.target)) return;
    if (regionOverlayEl) return;
    if (config.selectionMode === "off") return;

    setTimeout(() => {
      const info = getSelectionInfo();
      if (!info) {
        hideIcon();
        return;
      }
      if (config.selectionMode === "auto") {
        hideIcon();
        openTranslateCard(info.text, info.rect);
      } else {
        showSelectionIcon(info.text, info.rect);
      }
    }, 10);
  });

  document.addEventListener("mousedown", (e) => {
    if (isPasswordOrOwnTarget(e.target)) return;
    hideIcon();
  });

  document.addEventListener("keyup", (e) => {
    if (e.key === "Escape") {
      hideIcon();
      hideCard();
      return;
    }
    if (isPasswordOrOwnTarget(e.target)) return;
    if (e.shiftKey && config.selectionMode === "icon") {
      const info = getSelectionInfo();
      if (info) showSelectionIcon(info.text, info.rect);
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    switch (msg?.type) {
      case "TRANSLATE_TEXT_IN_PAGE":
        if (msg.text) openTranslateCard(msg.text, null);
        sendResponse({ ok: true });
        break;
      case "TRANSLATE_CURRENT_SELECTION": {
        const info = getSelectionInfo();
        if (info) {
          hideIcon();
          openTranslateCard(info.text, info.rect);
        }
        sendResponse({ ok: true });
        break;
      }
      case "START_REGION_OCR":
        startRegionOcr();
        sendResponse({ ok: true });
        break;
      case "START_OCR_IMAGE_URL":
        if (msg.url) runOcrImageUrl(msg.url);
        sendResponse({ ok: true });
        break;
      case "START_ASR_AUDIO_URL":
        if (msg.url) runAsrAudioUrl(msg.url);
        sendResponse({ ok: true });
        break;
      case "START_EXTRACT_VIDEO_URL":
        if (msg.url) runExtractVideoUrl(msg.url);
        sendResponse({ ok: true });
        break;
      case "PROBE_PAGE_AUDIOS": {
        const host = (window.location.hostname || "").toLowerCase();
        if (host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com")) {
          sendResponse({ ok: true, audios: [] });
          break;
        }
        const seen = new Set();
        const audios = [];
        const addAudio = (rawUrl, label, duration = null) => {
          if (!rawUrl || rawUrl.startsWith("blob:") || seen.has(rawUrl)) return;
          seen.add(rawUrl);
          audios.push({
            index: audios.length,
            src: rawUrl,
            duration,
            label: label || `网页音频 #${audios.length + 1}`,
          });
        };
        document.querySelectorAll("audio").forEach((a, idx) => {
          const src = a.currentSrc || a.src || a.querySelector("source")?.src || "";
          const dur = Number.isFinite(a.duration) ? Math.round(a.duration) : null;
          addAudio(src, a.getAttribute("title") || `网页音频 #${idx + 1}`, dur);
        });
        const audioExtRe = /\.(mp3|wav|m4a|ogg|flac|aac)(?:[?#].*)?$/i;
        document.querySelectorAll("a[href]").forEach((link) => {
          const href = link.href || "";
          if (!audioExtRe.test(href)) return;
          const text = (link.textContent || "").trim();
          let fallback = "音频链接";
          try {
            const name = new URL(href).pathname.split("/").filter(Boolean).pop();
            if (name) fallback = decodeURIComponent(name);
          } catch {
            // ignore
          }
          addAudio(href, text || fallback, null);
        });
        sendResponse({ ok: true, audios });
        break;
      }
      case "PROBE_PAGE_VIDEOS": {
        const host = (window.location.hostname || "").toLowerCase();
        if (host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com")) {
          sendResponse({ ok: true, videos: [] });
          break;
        }
        const videos = Array.from(document.querySelectorAll("video")).map(
          (v, idx) => ({
            index: idx,
            src: v.currentSrc || v.src || v.querySelector("source")?.src || "",
            duration: Number.isFinite(v.duration) ? Math.round(v.duration) : null,
            label: v.getAttribute("title") || `网页视频 #${idx + 1}`,
          })
        );
        sendResponse({
          ok: true,
          videos: videos.filter((v) => v.src && !v.src.startsWith("blob:")),
        });
        break;
      }
      default:
        break;
    }
  });
})();
