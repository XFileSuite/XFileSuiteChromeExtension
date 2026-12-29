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

  let i18nDict = {};
  function t(key, fallback, ...args) {
    let tpl = i18nDict[key];
    if (tpl === undefined || tpl === "") tpl = fallback ?? key;
    if (!args.length) return tpl;
    return String(tpl).replace(/\{(\d+)\}/g, (_m, i) => {
      const val = args[Number(i)];
      return val === undefined || val === null ? "" : String(val);
    });
  }

  function getSourceLanguages() {
    return [
      { code: "auto", label: t("langAutoDetect", "Auto detect") },
      ...LANGUAGES,
    ];
  }

  const HOST_ID = "xfs-helper-shadow-host";
  let config = {
    uiLanguage: "auto",
    sourceLanguage: "auto",
    targetLanguage: "zh-Hans",
    ocrLanguage: "auto",
    ocrAutoTranslate: false,
    selectionMode: "icon",
    siteRules: {},
  };
  let didAutoTranslateForPage = false;

  function getCurrentSiteRule() {
    const host = (window.location.hostname || "").toLowerCase();
    const rule = host && config.siteRules ? config.siteRules[host] : null;
    return {
      autoPageTranslate: rule?.autoPageTranslate || "off",
      disableSelection: Boolean(rule?.disableSelection),
    };
  }

  let host = null;
  let shadow = null;
  let iconEl = null;
  let cardEl = null;
  let regionOverlayEl = null;
  let lastSelectionText = "";
  let lastSelectionRect = null;
  let currentCardSourceText = "";
  let lastDetectedSourceLanguage = "";
  let translateCardRunId = 0;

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
      .xfs-mode-bar {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 6px 10px 0;
      }
      .xfs-mode-btn {
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #475569;
        border-radius: 6px;
        padding: 2px 8px;
        font-size: 11px;
        cursor: pointer;
      }
      .xfs-mode-btn.active {
        background: #eff6ff;
        border-color: #2563eb;
        color: #1d4ed8;
        font-weight: 600;
      }
      .xfs-line-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .xfs-line-item {
        padding-bottom: 6px;
        border-bottom: 1px dashed #e2e8f0;
      }
      .xfs-line-item:last-child {
        padding-bottom: 0;
        border-bottom: none;
      }
      .xfs-line-orig {
        font-size: 11px;
        color: #64748b;
        margin-bottom: 2px;
      }
      .xfs-line-trans {
        font-size: 13px;
        color: #0f172a;
      }
      .xfs-page-bar {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 2147483647;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 7px 10px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.92);
        color: #f8fafc;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.28);
        font-size: 12px;
        backdrop-filter: blur(8px);
      }
      .xfs-page-bar button {
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.1);
        color: #fff;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11px;
        cursor: pointer;
      }
      .xfs-page-bar button:hover {
        background: rgba(255, 255, 255, 0.22);
      }
      .xfs-page-bar button.active {
        background: #2563eb;
        border-color: #2563eb;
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

  async function loadI18n() {
    if (!isContextValid()) return;
    try {
      const res = await sendRuntime({ type: "GET_I18N_MESSAGES" });
      if (res?.ok && res.data?.messages) {
        i18nDict = res.data.messages;
      }
    } catch {
      // Ignore context invalidated errors.
    }
  }

  function loadConfig() {
    if (!isContextValid() || !chrome.storage?.local) return;
    try {
      chrome.storage.local.get(
        ["uiLanguage", "sourceLanguage", "targetLanguage", "ocrLanguage", "ocrAutoTranslate", "selectionMode", "siteRules"],
        (items) => {
          if (!isContextValid() || chrome.runtime?.lastError) return;
          if (items) config = { ...config, ...items };
          loadI18n().then(() => {
            if (!didAutoTranslateForPage) {
              const rule = getCurrentSiteRule();
              if (rule.autoPageTranslate === "bilingual" || rule.autoPageTranslate === "replace") {
                didAutoTranslateForPage = true;
                setTimeout(() => startPageTranslation(rule.autoPageTranslate), 300);
              }
            }
          });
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
        for (const key of ["uiLanguage", "sourceLanguage", "targetLanguage", "ocrLanguage", "ocrAutoTranslate", "selectionMode", "siteRules"]) {
          if (changes[key]) config[key] = changes[key].newValue;
        }
        if (changes.uiLanguage) {
          loadI18n();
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
          message: t("errContextInvalidated", "Extension was updated or reloaded. Please refresh this page and try again."),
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
                  t("errContextInvalidated", "Extension was updated or reloaded. Please refresh this page and try again."),
              },
            });
            return;
          }
          resolve(response || { ok: false, error: { code: "UNKNOWN", message: t("errNoResponse", "No response") } });
        });
      } catch {
        resolve({
          ok: false,
          error: {
            code: "CONTEXT_INVALIDATED",
            message: t("errContextInvalidated", "Extension was updated or reloaded. Please refresh this page and try again."),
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
    btn.title = t("contentIconTitle", "Translate with XFileSuite");
    btn.textContent = t("contentIconLabel", "T");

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
      for (const l of getSourceLanguages()) {
        const opt = document.createElement("option");
        opt.value = l.code;
        opt.textContent = l.label;
        if (l.code === (config.sourceLanguage || "auto")) opt.selected = true;
        sourceLangSelect.appendChild(opt);
      }

      const swapBtn = document.createElement("button");
      swapBtn.className = "xfs-swap";
      swapBtn.type = "button";
      swapBtn.title = t("commonSwapLanguages", "Swap source and target languages");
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
    box.textContent = error?.message || t("contentActionFailed", "Action failed");
    body.appendChild(box);

    if (error?.actionType === "open_options") {
      const btn = document.createElement("button");
      btn.className = "xfs-btn primary";
      btn.type = "button";
      btn.textContent = error.actionLabel || t("errOpenSettings", "Open Settings");
      btn.addEventListener("click", () => sendRuntime({ type: "OPEN_OPTIONS" }));
      footer.appendChild(btn);
    } else if (error?.actionUrl) {
      const link = document.createElement("a");
      link.className = "xfs-btn primary";
      link.href = error.actionUrl;
      link.textContent = error.actionLabel || t("contentOpenApp", "Open XFileSuite");
      footer.appendChild(link);
    }

    if (retryFn) {
      const retry = document.createElement("button");
      retry.className = "xfs-btn";
      retry.type = "button";
      retry.textContent = t("commonRetry", "Retry");
      retry.addEventListener("click", retryFn);
      footer.appendChild(retry);
    }
  }

  function addCopyButton(footer, textToCopy) {
    const copyBtn = document.createElement("button");
    copyBtn.className = "xfs-btn";
    copyBtn.type = "button";
    copyBtn.textContent = t("commonCopy", "Copy");
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(textToCopy);
        copyBtn.textContent = t("commonCopied", "Copied");
        setTimeout(() => (copyBtn.textContent = t("commonCopy", "Copy")), 1200);
      } catch {
        copyBtn.textContent = t("commonCopyFailed", "Copy failed");
      }
    });
    footer.appendChild(copyBtn);
  }

  async function openTranslateCard(text, rect, targetLanguage, sourceLanguage, mode = "paragraph") {
    const sourceText = (text || "").trim();
    if (!sourceText) return;
    const runId = ++translateCardRunId;
    currentCardSourceText = sourceText;
    const source = sourceLanguage ?? config.sourceLanguage ?? "auto";
    const target = targetLanguage || config.targetLanguage || "zh-Hans";

    const shell = createCardShell({
      title: t("contentCardTitleTranslate", "XFileSuite Translate"),
      rect,
      withLangSelect: true,
      onLangChange: (newSource, newTarget) =>
        openTranslateCard(currentCardSourceText, rect, newTarget, newSource, mode),
      onSwap: (curSource, curTarget) => {
        const nextTarget =
          curSource !== "auto"
            ? curSource
            : lastDetectedSourceLanguage || curTarget;
        openTranslateCard(currentCardSourceText, rect, nextTarget, curTarget, mode);
      },
    });
    if (shell.sourceLangSelect) shell.sourceLangSelect.value = source;
    if (shell.langSelect) shell.langSelect.value = target;

    const modeBar = document.createElement("div");
    modeBar.className = "xfs-mode-bar";
    const paraBtn = document.createElement("button");
    paraBtn.type = "button";
    paraBtn.className = mode === "paragraph" ? "xfs-mode-btn active" : "xfs-mode-btn";
    paraBtn.textContent = t("contentModeParagraph", "Paragraph");
    paraBtn.addEventListener("click", () => {
      if (mode !== "paragraph") {
        openTranslateCard(
          sourceText,
          rect,
          shell.langSelect?.value || target,
          shell.sourceLangSelect?.value || source,
          "paragraph"
        );
      }
    });
    const lineBtn = document.createElement("button");
    lineBtn.type = "button";
    lineBtn.className = mode === "line" ? "xfs-mode-btn active" : "xfs-mode-btn";
    lineBtn.textContent = t("contentModeLine", "Line by line");
    lineBtn.addEventListener("click", () => {
      if (mode !== "line") {
        openTranslateCard(
          sourceText,
          rect,
          shell.langSelect?.value || target,
          shell.sourceLangSelect?.value || source,
          "line"
        );
      }
    });
    modeBar.append(paraBtn, lineBtn);
    shell.card.insertBefore(modeBar, shell.body);

    shell.body.innerHTML = "";
    const loading = document.createElement("div");
    loading.className = "xfs-muted";
    loading.textContent =
      mode === "line"
        ? t("statusTranslatingLineByLine", "Translating line by line...")
        : t("statusTranslating", "Translating...");
    shell.body.appendChild(loading);

    if (mode === "line") {
      const lines = sourceText.split(/\r?\n/);
      const res = await sendRuntime({
        type: "TRANSLATE_BATCH",
        texts: lines,
        sourceLanguage: source !== "auto" ? source : undefined,
        targetLanguage: target,
      });
      if (runId !== translateCardRunId || !cardEl || shell.card !== cardEl) return;
      if (!res.ok) {
        renderError(shell.body, shell.footer, res.error, () =>
          openTranslateCard(sourceText, rect, target, source, "line")
        );
        return;
      }
      const data = res.data || {};
      const translatedLines = Array.isArray(data.translatedTexts)
        ? data.translatedTexts
        : [];
      lastDetectedSourceLanguage = data.detectedSourceLanguage || "";
      if (data.detectedSourceLanguage) {
        const b = document.createElement("span");
        b.className = "xfs-badge";
        b.textContent = data.detectedSourceLanguage;
        shell.titleWrap.appendChild(b);
      }
      shell.body.innerHTML = "";
      const list = document.createElement("div");
      list.className = "xfs-line-list";
      lines.forEach((orig, idx) => {
        if (!orig.trim()) return;
        const item = document.createElement("div");
        item.className = "xfs-line-item";
        const oEl = document.createElement("div");
        oEl.className = "xfs-line-orig";
        oEl.textContent = orig;
        const tEl = document.createElement("div");
        tEl.className = "xfs-line-trans";
        tEl.textContent = translatedLines[idx] ?? "";
        item.append(oEl, tEl);
        list.appendChild(item);
      });
      shell.body.appendChild(list);

      const copyText = translatedLines.join("\n");
      shell.footer.innerHTML = "";
      addCopyButton(shell.footer, copyText);
      const retryBtn = document.createElement("button");
      retryBtn.className = "xfs-btn";
      retryBtn.type = "button";
      retryBtn.textContent = t("contentRetranslate", "Retranslate");
      retryBtn.addEventListener("click", () =>
        openTranslateCard(
          sourceText,
          rect,
          shell.langSelect?.value || target,
          shell.sourceLangSelect?.value || source,
          "line"
        )
      );
      shell.footer.appendChild(retryBtn);
      return;
    }

    const res = await sendRuntime({
      type: "TRANSLATE_TEXT",
      text: sourceText,
      sourceLanguage: source !== "auto" ? source : undefined,
      targetLanguage: target,
    });
    if (runId !== translateCardRunId || !cardEl || shell.card !== cardEl) return;

    if (!res.ok) {
      renderError(shell.body, shell.footer, res.error, () =>
        openTranslateCard(sourceText, rect, target, source, "paragraph")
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
    retryBtn.textContent = t("contentRetranslate", "Retranslate");
    retryBtn.addEventListener("click", () =>
      openTranslateCard(
        sourceText,
        rect,
        shell.langSelect?.value || target,
        shell.sourceLangSelect?.value || source,
        "paragraph"
      )
    );
    shell.footer.appendChild(retryBtn);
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

  function showToastBar(message, undoLabel, onUndo) {
    const root = ensureShadow();
    const existing = root.querySelector(".xfs-toast-bar");
    if (existing) existing.remove();
    const bar = document.createElement("div");
    bar.className = "xfs-page-bar xfs-toast-bar";
    bar.addEventListener("mousedown", (e) => e.stopPropagation());
    const textEl = document.createElement("span");
    textEl.textContent = message;
    bar.appendChild(textEl);
    if (undoLabel && onUndo) {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.textContent = undoLabel;
      undoBtn.addEventListener("click", () => {
        onUndo();
        bar.remove();
      });
      bar.appendChild(undoBtn);
    }
    root.appendChild(bar);
    setTimeout(() => {
      if (bar.isConnected) bar.remove();
    }, 5000);
  }

  function showTextResultCard({ title, text, sourceText, tableData, downloadUrl, downloadName, retryFn }) {
    const shell = createCardShell({
      title,
      rect: null,
    });
    shell.body.innerHTML = "";
    if (sourceText) {
      const srcEl = document.createElement("div");
      srcEl.className = "xfs-source";
      srcEl.textContent = sourceText;
      shell.body.appendChild(srcEl);
    }
    const outEl = document.createElement("div");
    outEl.textContent = text || t("msgNoTextRecognized", "No text detected.");
    shell.body.appendChild(outEl);

    shell.footer.innerHTML = "";
    shell.footer.style.flexWrap = "wrap";
    if (tableData && tableData.csv && tableData.tsv) {
      const copyTsvBtn = document.createElement("button");
      copyTsvBtn.className = "xfs-btn";
      copyTsvBtn.type = "button";
      copyTsvBtn.textContent = t("popupBtnCopyTsv", "Copy TSV");
      copyTsvBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(tableData.tsv);
          copyTsvBtn.textContent = t("commonCopied", "Copied");
          setTimeout(() => (copyTsvBtn.textContent = t("popupBtnCopyTsv", "Copy TSV")), 1200);
        } catch {
          copyTsvBtn.textContent = t("commonFailed", "Failed");
        }
      });
      const csvBtn = document.createElement("button");
      csvBtn.className = "xfs-btn";
      csvBtn.type = "button";
      csvBtn.textContent = t("popupBtnExportCsv", "Export CSV");
      csvBtn.addEventListener("click", () => {
        triggerTextDownload(
          `\uFEFF${tableData.csv}`,
          `ocr-table-${Date.now()}.csv`,
          "text/csv;charset=utf-8"
        );
      });
      const tsvBtn = document.createElement("button");
      tsvBtn.className = "xfs-btn";
      tsvBtn.type = "button";
      tsvBtn.textContent = t("popupBtnExportTsv", "Export TSV");
      tsvBtn.addEventListener("click", () => {
        triggerTextDownload(
          tableData.tsv,
          `ocr-table-${Date.now()}.tsv`,
          "text/tab-separated-values;charset=utf-8"
        );
      });
      shell.footer.append(copyTsvBtn, csvBtn, tsvBtn);
    }
    if (text) {
      addCopyButton(shell.footer, text);
      if (!sourceText) {
        const transBtn = document.createElement("button");
        transBtn.className = "xfs-btn primary";
        transBtn.type = "button";
        transBtn.textContent = t("contentTranslateResult", "Translate");
        transBtn.addEventListener("click", () => openTranslateCard(text, null));
        shell.footer.appendChild(transBtn);
      }
    }
    if (downloadUrl) {
      const dl = document.createElement("a");
      dl.className = "xfs-btn";
      dl.href = downloadUrl;
      dl.download = downloadName || "audio.mp3";
      dl.textContent = t("popupBtnDownloadAudio", "Download Audio");
      shell.footer.appendChild(dl);
    }
    if (retryFn && !text && !downloadUrl) {
      const retry = document.createElement("button");
      retry.className = "xfs-btn";
      retry.type = "button";
      retry.textContent = t("commonRetry", "Retry");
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
      img.onerror = () => reject(new Error(t("contentErrLoadScreenshot", "Failed to load screenshot")));
      img.src = dataUrl;
    });
    const dpr = window.devicePixelRatio || 1;
    const sx = Math.max(0, Math.round(rect.left * dpr));
    const sy = Math.max(0, Math.round(rect.top * dpr));
    const sw = Math.min(img.width - sx, Math.round(rect.width * dpr));
    const sh = Math.min(img.height - sy, Math.round(rect.height * dpr));
    if (sw <= 1 || sh <= 1) {
      throw new Error(t("contentErrSelectionTooSmall", "Selection is too small. Please drag again."));
    }
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const outUrl = canvas.toDataURL("image/png");
    return outUrl.split(",")[1];
  }

  function startRegionOcr(options = {}) {
    const autoTranslate = Boolean(options.autoTranslate ?? config.ocrAutoTranslate);
    hideIcon();
    hideCard();
    cleanupRegionOverlay();
    const root = ensureShadow();

    const overlay = document.createElement("div");
    overlay.className = "xfs-overlay";
    const tip = document.createElement("div");
    tip.className = "xfs-overlay-tip";
    tip.textContent = autoTranslate
      ? t("contentOverlayTipTranslate", "Drag to select a region to OCR & translate (Esc to cancel)")
      : t("contentOverlayTipOcr", "Drag to select a region for OCR (Esc to cancel)");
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
      const shell = showLoadingCard(
        autoTranslate
          ? t("contentTitleCaptureTranslate", "Capture & Translate")
          : t("contentTitleRegionOcr", "Region Screenshot OCR"),
        autoTranslate
          ? t("contentStatusCapturingTranslate", "Capturing, recognizing, and translating...")
          : t("contentStatusCapturingOcr", "Capturing and recognizing text...")
      );
      const retryThis = () => startRegionOcr({ autoTranslate });

      const cap = await sendRuntime({ type: "CAPTURE_VISIBLE_TAB" });
      if (!cap.ok || !cap.data?.dataUrl) {
        renderError(
          shell.body,
          shell.footer,
          cap.error || { message: t("contentErrCaptureFailed", "Screenshot capture failed") },
          retryThis
        );
        return;
      }

      let base64;
      try {
        base64 = await cropDataUrlToBase64(cap.data.dataUrl, rect);
      } catch (err) {
        renderError(shell.body, shell.footer, { message: err.message }, retryThis);
        return;
      }

      const ocrRes = await sendRuntime({
        type: "OCR_IMAGE_DATA",
        imageBase64: base64,
        mimeType: "image/png",
        language: config.ocrLanguage || "auto",
      });
      if (!ocrRes.ok) {
        renderError(shell.body, shell.footer, ocrRes.error, retryThis);
        return;
      }
      const ocrText = (ocrRes.data?.text || "").trim();
      const tableData =
        ocrRes.data?.isTable && ocrRes.data?.table ? ocrRes.data.table : null;

      if (autoTranslate && ocrText) {
        const transRes = await sendRuntime({
          type: "TRANSLATE_TEXT",
          text: ocrText,
          sourceLanguage:
            config.sourceLanguage && config.sourceLanguage !== "auto"
              ? config.sourceLanguage
              : undefined,
          targetLanguage: config.targetLanguage || "zh-Hans",
        });
        if (!transRes.ok) {
          showTextResultCard({
            title: t("contentTitleRegionOcrTransFailed", "Region Screenshot OCR (Translation failed)"),
            text: ocrText,
            tableData,
            retryFn: retryThis,
          });
          return;
        }
        showTextResultCard({
          title: t("contentTitleCaptureTranslate", "Capture & Translate"),
          text: transRes.data?.translatedText || "",
          sourceText: ocrText,
          tableData,
          retryFn: retryThis,
        });
        return;
      }

      showTextResultCard({
        title: t("contentTitleRegionOcr", "Region Screenshot OCR"),
        text: ocrText,
        tableData,
        retryFn: retryThis,
      });
    });

    window.addEventListener("keydown", onRegionEsc, true);
    regionOverlayEl = overlay;
    root.appendChild(overlay);
  }

  async function runOcrImageUrl(url) {
    const shell = showLoadingCard(
      t("contentTitleImageOcr", "Image OCR"),
      t("statusRecognizingImage", "Recognizing text in image...")
    );
    const res = await sendRuntime({
      type: "OCR_IMAGE_URL",
      url,
      language: config.ocrLanguage || "auto",
    });
    if (!res.ok) {
      renderError(shell.body, shell.footer, res.error, () => runOcrImageUrl(url));
      return;
    }
    const tableData = res.data?.isTable && res.data?.table ? res.data.table : null;
    showTextResultCard({
      title: t("contentTitleImageOcr", "Image OCR"),
      text: res.data?.text || "",
      tableData,
    });
  }

  async function runOpenImageInApp(url) {
    showToastBar(t("contentToastSendingApp", "Sending to XFileSuite..."));
    const res = await sendRuntime({ type: "OPEN_IMAGE_URL_IN_APP", url });
    if (!res.ok) {
      showToastBar(res.error?.message || t("contentToastSendFailed", "Failed to send to XFileSuite"));
      return;
    }
    showToastBar(
      t("contentToastOpenedInApp", "Opened in XFileSuite: {0}", res.data?.fileName || t("contentImageFallback", "image"))
    );
  }

  async function translateActiveInput() {
    const el = document.activeElement;
    if (!el) {
      showToastBar(t("contentToastClickInput", "Click an input field first"));
      return;
    }
    const isTextField =
      el.tagName === "TEXTAREA" ||
      (el.tagName === "INPUT" &&
        ["text", "search", "url", "email", ""].includes((el.type || "").toLowerCase()));
    const isContentEditable = Boolean(el.isContentEditable);
    if (!isTextField && !isContentEditable) {
      showToastBar(t("contentToastNotEditable", "The focused element is not editable"));
      return;
    }

    let sourceText = "";
    let origValue = "";
    let selStart = 0;
    let selEnd = 0;
    if (isTextField) {
      origValue = el.value || "";
      selStart = el.selectionStart ?? 0;
      selEnd = el.selectionEnd ?? 0;
      sourceText = (selEnd > selStart ? origValue.slice(selStart, selEnd) : origValue).trim();
    } else {
      origValue = el.innerText || "";
      const sel = window.getSelection();
      const selected = sel && !sel.isCollapsed ? sel.toString().trim() : "";
      sourceText = selected || origValue.trim();
    }
    if (!sourceText) {
      showToastBar(t("contentToastInputEmpty", "The input field is empty"));
      return;
    }

    showToastBar(t("contentToastTranslatingInput", "Translating input field..."));
    const res = await sendRuntime({
      type: "TRANSLATE_TEXT",
      text: sourceText,
      sourceLanguage:
        config.sourceLanguage && config.sourceLanguage !== "auto"
          ? config.sourceLanguage
          : undefined,
      targetLanguage: config.targetLanguage || "zh-Hans",
    });
    if (!res.ok) {
      showToastBar(res.error?.message || t("contentToastInputFailed", "Failed to translate input field"));
      return;
    }
    const translated = (res.data?.translatedText || "").trim();
    if (!translated) return;

    if (isTextField) {
      if (selEnd > selStart) {
        el.value = origValue.slice(0, selStart) + translated + origValue.slice(selEnd);
      } else {
        el.value = translated;
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      showToastBar(
        t("contentToastInputReplaced", "Replaced with translation"),
        t("commonUndo", "Undo"),
        () => {
          el.value = origValue;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }
      );
    } else {
      const origHtml = el.innerHTML;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) {
        document.execCommand("insertText", false, translated);
      } else {
        el.innerText = translated;
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      showToastBar(
        t("contentToastInputReplaced", "Replaced with translation"),
        t("commonUndo", "Undo"),
        () => {
          el.innerHTML = origHtml;
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
      );
    }
  }

  async function runAsrAudioUrl(url) {
    const shell = showLoadingCard(
      t("contentTitleAudioAsr", "Audio Transcription"),
      t("statusTranscribing", "Submitting audio for transcription...")
    );
    const res = await sendRuntime({ type: "ASR_AUDIO_URL", url });
    if (!res.ok) {
      renderError(shell.body, shell.footer, res.error, () => runAsrAudioUrl(url));
      return;
    }
    showTextResultCard({
      title: t("contentTitleAudioAsr", "Audio Transcription"),
      text: res.data?.text || "",
    });
  }

  async function runExtractVideoUrl(url) {
    const shell = showLoadingCard(
      t("contentTitleVideoExtract", "Video Audio Extraction"),
      t("contentStatusExtractingAudio", "Extracting audio track...")
    );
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
      : t("contentMsgExtractedAudioFile", "Extracted audio file: {0}", d.fileName || "audio.mp3");
    showTextResultCard({
      title: t("contentTitleVideoExtract", "Video Audio Extraction"),
      text: summary,
      downloadUrl: d.downloadUrl || "",
      downloadName: d.fileName || "audio.mp3",
    });
  }

  document.addEventListener("mouseup", (e) => {
    if (isPasswordOrOwnTarget(e.target)) return;
    if (regionOverlayEl) return;
    if (config.selectionMode === "off") return;
    if (getCurrentSiteRule().disableSelection) return;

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

  let pageBarEl = null;
  let pageTransRunId = 0;
  let pageTransMode = "bilingual";
  const pageTransItems = [];

  function removePageBar() {
    if (pageBarEl) {
      pageBarEl.remove();
      pageBarEl = null;
    }
  }

  const SKIP_TEXT_PARENT_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "CODE",
    "PRE",
    "SVG",
    "TEXTAREA",
    "INPUT",
    "SELECT",
    "OPTION",
    "KBD",
    "SAMP",
    "CANVAS",
    "VIDEO",
    "AUDIO",
  ]);
  const SKIP_CLOSEST_SELECTOR = `#${HOST_ID}, [data-xfs-page-trans='1'], pre, code, kbd, samp, svg, [contenteditable='true'], [translate='no'], .notranslate`;
  const LONG_BLOCK_TAGS = new Set([
    "P",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "LI",
    "BLOCKQUOTE",
    "DD",
    "DT",
    "FIGCAPTION",
  ]);

  function applyPageItemMode(item, mode) {
    if (!item.node || !item.node.isConnected) return;
    if (mode === "replace") {
      if (item.transNode && item.transNode.isConnected) {
        item.transNode.remove();
      }
      item.node.nodeValue = `${item.leading}${item.translated}${item.trailing}`;
    } else {
      item.node.nodeValue = item.origValue;
      if (!item.transNode) {
        const span = document.createElement("span");
        span.setAttribute("data-xfs-page-trans", "1");
        if (item.isBlock) {
          span.style.cssText =
            "display:block;margin-top:4px;padding:2px 0 2px 8px;border-left:2px solid #2563eb;color:inherit;opacity:0.86;font-size:0.95em;line-height:1.55;";
          span.textContent = item.translated;
        } else {
          span.style.cssText =
            "margin-left:4px;color:inherit;opacity:0.78;font-size:0.9em;";
          span.textContent = `(${item.translated})`;
        }
        item.transNode = span;
      }
      if (!item.transNode.isConnected && item.node.parentNode) {
        item.node.parentNode.insertBefore(item.transNode, item.node.nextSibling);
      }
    }
  }

  function clearPageTranslation() {
    pageTransRunId++;
    document.querySelectorAll("[data-xfs-page-trans='1']").forEach((n) => n.remove());
    pageTransItems.forEach((item) => {
      if (item.node && item.node.isConnected) {
        item.node.nodeValue = item.origValue;
      }
    });
    pageTransItems.length = 0;
    removePageBar();
  }

  function renderPageBar(text) {
    const root = ensureShadow();
    if (!pageBarEl) {
      pageBarEl = document.createElement("div");
      pageBarEl.className = "xfs-page-bar";
      pageBarEl.addEventListener("mousedown", (e) => e.stopPropagation());
      pageBarEl.addEventListener("mouseup", (e) => e.stopPropagation());
      root.appendChild(pageBarEl);
    }
    pageBarEl.innerHTML = "";
    const status = document.createElement("span");
    status.textContent = text;
    const biBtn = document.createElement("button");
    biBtn.type = "button";
    biBtn.className = pageTransMode === "bilingual" ? "active" : "";
    biBtn.textContent = t("contentBarBilingual", "Bilingual");
    biBtn.addEventListener("click", () => {
      pageTransMode = "bilingual";
      pageTransItems.forEach((it) => applyPageItemMode(it, pageTransMode));
      renderPageBar(text);
    });
    const repBtn = document.createElement("button");
    repBtn.type = "button";
    repBtn.className = pageTransMode === "replace" ? "active" : "";
    repBtn.textContent = t("contentBarReplace", "Translation only");
    repBtn.addEventListener("click", () => {
      pageTransMode = "replace";
      pageTransItems.forEach((it) => applyPageItemMode(it, pageTransMode));
      renderPageBar(text);
    });
    const restoreBtn = document.createElement("button");
    restoreBtn.type = "button";
    restoreBtn.textContent = t("contentBarRestore", "Restore");
    restoreBtn.addEventListener("click", clearPageTranslation);
    pageBarEl.append(status, biBtn, repBtn, restoreBtn);
  }

  function isElementVisible(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.opacity === "0"
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isTranslatableText(trimmed) {
    if (trimmed.length < 2) return false;
    if (/^[\d\s\p{P}\p{S}]+$/u.test(trimmed)) return false;
    if (/^https?:\/\/\S+$/i.test(trimmed)) return false;
    if (/^[\w.+-]+@[\w.-]+\.\w+$/i.test(trimmed)) return false;
    return true;
  }

  function collectTranslatableTextNodes() {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (SKIP_TEXT_PARENT_TAGS.has(parent.tagName)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest(SKIP_CLOSEST_SELECTOR)) {
            return NodeFilter.FILTER_REJECT;
          }
          const raw = node.nodeValue || "";
          const trimmed = raw.trim();
          if (!isTranslatableText(trimmed)) return NodeFilter.FILTER_REJECT;
          if (!isElementVisible(parent)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      }
    );
    const viewportH =
      window.innerHeight || document.documentElement.clientHeight || 800;
    const items = [];
    let current;
    while ((current = walker.nextNode())) {
      const origValue = current.nodeValue || "";
      const match = origValue.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const leading = match ? match[1] : "";
      const trimmed = match ? match[2] : origValue.trim();
      const trailing = match ? match[3] : "";
      if (!trimmed) continue;
      const parent = current.parentElement;
      const parentTag = parent?.tagName || "";
      const isBlock = trimmed.length >= 20 && LONG_BLOCK_TAGS.has(parentTag);
      const rect = parent?.getBoundingClientRect?.();
      let _priority = 3;
      let _sortKey = 0;
      if (rect) {
        if (rect.bottom >= 0 && rect.top <= viewportH) {
          _priority = 0;
          _sortKey = rect.top;
        } else if (rect.top > viewportH) {
          _priority = 1;
          _sortKey = rect.top;
        } else if (rect.bottom < 0) {
          _priority = 2;
          _sortKey = Math.abs(rect.bottom);
        }
      }
      items.push({
        node: current,
        origValue,
        leading,
        trimmed,
        trailing,
        translated: "",
        isBlock,
        transNode: null,
        _priority,
        _sortKey,
        _order: items.length,
      });
    }
    items.sort((a, b) => {
      if (a._priority !== b._priority) return a._priority - b._priority;
      if (a._sortKey !== b._sortKey) return a._sortKey - b._sortKey;
      return a._order - b._order;
    });
    return items;
  }

  async function startPageTranslation(mode = "bilingual") {
    clearPageTranslation();
    pageTransMode = mode === "replace" ? "replace" : "bilingual";
    const runId = ++pageTransRunId;
    const nodes = collectTranslatableTextNodes();
    if (!nodes.length) {
      renderPageBar(t("contentPageNoText", "No translatable text found"));
      return;
    }

    const groups = new Map();
    for (const item of nodes) {
      const bucket = groups.get(item.trimmed);
      if (bucket) {
        bucket.push(item);
      } else {
        groups.set(item.trimmed, [item]);
      }
    }
    const uniqueTexts = Array.from(groups.keys());
    renderPageBar(t("contentPageProgress", "Translating {0}/{1}", 0, uniqueTexts.length));

    let done = 0;
    let batchIndex = 0;
    for (let i = 0; i < uniqueTexts.length; ) {
      if (runId !== pageTransRunId) return;
      const batchSize = batchIndex < 2 ? 6 : batchIndex < 4 ? 10 : 15;
      batchIndex += 1;
      const chunk = uniqueTexts.slice(i, i + batchSize);
      i += chunk.length;
      const res = await sendRuntime({
        type: "TRANSLATE_BATCH",
        texts: chunk,
        sourceLanguage: config.sourceLanguage && config.sourceLanguage !== "auto" ? config.sourceLanguage : undefined,
        targetLanguage: config.targetLanguage || "zh-Hans",
      });
      if (runId !== pageTransRunId) return;
      if (!res.ok) {
        renderPageBar(res.error?.message || t("contentPageFailed", "Page translation failed"));
        return;
      }
      const translatedList = Array.isArray(res.data?.translatedTexts)
        ? res.data.translatedTexts
        : [];
      chunk.forEach((origText, idx) => {
        const translated = (translatedList[idx] || "").trim();
        if (!translated || translated === origText) return;
        const targets = groups.get(origText) || [];
        targets.forEach((item) => {
          item.translated = translated;
          pageTransItems.push(item);
          applyPageItemMode(item, pageTransMode);
        });
      });
      done += chunk.length;
      renderPageBar(
        t("contentPageProgress", "Translating {0}/{1}", Math.min(done, uniqueTexts.length), uniqueTexts.length)
      );
    }
    renderPageBar(t("contentPageDone", "Translated {0} segments", pageTransItems.length));
  }

  document.addEventListener("mousedown", (e) => {
    if (isPasswordOrOwnTarget(e.target)) return;
    hideIcon();
    hideCard();
  });

  document.addEventListener("keyup", (e) => {
    if (e.key === "Escape") {
      hideIcon();
      hideCard();
      return;
    }
    if (isPasswordOrOwnTarget(e.target)) return;
    if (getCurrentSiteRule().disableSelection) return;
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
      case "TRANSLATE_ACTIVE_INPUT":
        translateActiveInput();
        sendResponse({ ok: true });
        break;
      case "START_PAGE_TRANSLATION":
        startPageTranslation(msg.mode || "bilingual");
        sendResponse({ ok: true });
        break;
      case "CLEAR_PAGE_TRANSLATION":
        clearPageTranslation();
        sendResponse({ ok: true });
        break;
      case "START_REGION_OCR":
        startRegionOcr({ autoTranslate: msg.autoTranslate });
        sendResponse({ ok: true });
        break;
      case "START_OPEN_IMAGE_IN_APP":
        if (msg.url) runOpenImageInApp(msg.url);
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
            label: label || t("contentPageAudioLabel", "Web audio #{0}", audios.length + 1),
          });
        };
        document.querySelectorAll("audio").forEach((a, idx) => {
          const src = a.currentSrc || a.src || a.querySelector("source")?.src || "";
          const dur = Number.isFinite(a.duration) ? Math.round(a.duration) : null;
          addAudio(src, a.getAttribute("title") || t("contentPageAudioLabel", "Web audio #{0}", idx + 1), dur);
        });
        const audioExtRe = /\.(mp3|wav|m4a|ogg|flac|aac)(?:[?#].*)?$/i;
        document.querySelectorAll("a[href]").forEach((link) => {
          const href = link.href || "";
          if (!audioExtRe.test(href)) return;
          const text = (link.textContent || "").trim();
          let fallback = t("contentAudioLinkFallback", "Audio link");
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
            label: v.getAttribute("title") || t("contentPageVideoLabel", "Web video #{0}", idx + 1),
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
