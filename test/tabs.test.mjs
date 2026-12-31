import test from "node:test";
import assert from "node:assert/strict";
import { sendToTab, validTabId } from "../shared/tabs.js";

function mockTabs(error) {
  const events = [];
  globalThis.chrome = {
    runtime: {},
    tabs: {
      sendMessage(id, message, callback) {
        events.push(["send", id, message.type]);
        chrome.runtime.lastError = error ? { message: error } : undefined;
        callback(error ? undefined : { ok: true });
        chrome.runtime.lastError = undefined;
        error = null;
      },
    },
    scripting: { async executeScript({ target, files }) {
      events.push(["inject", target.tabId, ...files]);
    } },
  };
  return events;
}

test("retry once on a missing listener, including tab zero", async () => {
  const events = mockTabs("Could not establish connection. Receiving end does not exist.");
  assert.deepEqual(await sendToTab(0, { type: "START_REGION_OCR" }), { ok: true });
  assert.deepEqual(events, [
    ["send", 0, "START_REGION_OCR"],
    ["inject", 0, "content.js"],
    ["send", 0, "START_REGION_OCR"],
  ]);
});

test("never replay commands after a lost reply", async () => {
  const events = mockTabs("The message port closed before a response was received.");
  await assert.rejects(sendToTab(7, { type: "START_PAGE_TRANSLATION" }), /port closed/);
  assert.equal(events.length, 1);
});

test("reject invalid tab ids before dispatch", async () => {
  const events = mockTabs();
  for (const id of [undefined, null, -1, 0.5, "1"]) {
    assert.equal(validTabId(id), false);
    await assert.rejects(sendToTab(id, {}));
  }
  assert.deepEqual(events, []);
});

test("capture only returns pixels when the requesting tab stays active", async () => {
  const event = { addListener() {} };
  let receive;
  let active;
  let captures = 0;
  globalThis.chrome = {
    runtime: {
      id: "test",
      getURL: () => "data:application/json,%7B%7D",
      onInstalled: event,
      onStartup: event,
      onMessage: { addListener(fn) { receive = fn; } },
    },
    commands: { onCommand: event },
    contextMenus: { onClicked: event },
    storage: { onChanged: event, local: { async get() { return { uiLanguage: "en" }; } } },
    tabs: {
      async query({ windowId }) {
        assert.equal(windowId, 5);
        return [{ id: active.shift() }];
      },
      async captureVisibleTab() {
        captures++;
        return "fixture";
      },
    },
  };
  await import("../background.js");
  const capture = () => new Promise((resolve) =>
    receive({ type: "CAPTURE_VISIBLE_TAB" }, { id: "test", tab: { id: 0, windowId: 5 } }, resolve)
  );
  active = [1];
  assert.equal((await capture()).ok, false);
  assert.equal(captures, 0);
  active = [0, 1];
  const switched = await capture();
  assert.equal(switched.ok, false);
  assert.equal(switched.data, undefined);
  active = [0, 0];
  assert.deepEqual(await capture(), { ok: true, data: { dataUrl: "fixture" } });
  assert.equal(captures, 2);
});
