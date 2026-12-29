const statusBox = document.getElementById("statusBox");
const grantBtn = document.getElementById("grantBtn");

function setStatus(text, kind = "") {
  statusBox.textContent = text;
  statusBox.className = kind ? `status ${kind}` : "status";
}

async function requestMicPermission() {
  grantBtn.disabled = true;
  setStatus("请在浏览器弹出的提示中点击“允许”...");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    setStatus("麦克风权限已授予！现在可以关闭此标签页，回到插件弹窗开始录音。", "ok");
    grantBtn.textContent = "已授权";
  } catch (err) {
    grantBtn.disabled = false;
    if (err?.name === "NotFoundError") {
      setStatus("未检测到可用麦克风设备，请确认已连接麦克风后重试。", "err");
      return;
    }
    setStatus(
      "麦克风授权未通过。请检查 Chrome 地址栏左侧的权限设置，以及 macOS「系统设置 → 隐私与安全性 → 麦克风 → Google Chrome」。",
      "err"
    );
  }
}

grantBtn.addEventListener("click", requestMicPermission);
requestMicPermission();
