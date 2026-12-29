import { applyI18n, initI18n, t } from "./shared/i18n.js";

const statusBox = document.getElementById("statusBox");
const grantBtn = document.getElementById("grantBtn");

function setStatus(text, kind = "") {
  statusBox.textContent = text;
  statusBox.className = kind ? `status ${kind}` : "status";
}

async function requestMicPermission() {
  grantBtn.disabled = true;
  setStatus(t("micStatusPrompting"));
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((tTrack) => tTrack.stop());
    setStatus(t("micStatusGranted"), "ok");
    grantBtn.textContent = t("micBtnGranted");
  } catch (err) {
    grantBtn.disabled = false;
    if (err?.name === "NotFoundError") {
      setStatus(t("micStatusNotFound"), "err");
      return;
    }
    setStatus(t("micStatusDenied"), "err");
  }
}

(async () => {
  await initI18n();
  applyI18n(document);
  grantBtn.addEventListener("click", requestMicPermission);
  requestMicPermission();
})();
