export function validTabId(id) {
  return Number.isInteger(id) && id >= 0;
}

function dispatch(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(response);
    });
  });
}

export async function sendToTab(tabId, message) {
  if (!validTabId(tabId)) throw new Error("Invalid tab ID");
  try {
    return await dispatch(tabId, message);
  } catch (error) {
    // A closed reply channel can mean the command already ran. Never replay it.
    if (!/receiving end does not exist|no receiving end/i.test(error.message)) throw error;
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    return dispatch(tabId, message);
  }
}
