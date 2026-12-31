import test from "node:test";
import assert from "node:assert/strict";
import { checkHealth, extractVideoAudio, transcribeAudio, translateText, validateLoopbackBaseUrl } from "../shared/protocol.js";

const config = { baseUrl: "http://localhost:47890", token: "test-only" };
globalThis.chrome = {
  storage: { local: { get: async () => ({ ...config }) } },
  i18n: { getMessage: (key) => key },
};

function mock(t, ...responses) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, ...options });
    const item = responses.shift();
    if (!item) throw new Error("Unexpected request");
    if (item instanceof Error) throw item;
    return Response.json(item.body, { status: item.status ?? 200, headers: { "Retry-After": "0" } });
  });
  return calls;
}

test("legacy health works and unsupported versions stop a submission", async (t) => {
  const calls = mock(t, { body: { vip: true } }, { body: { text: "ok" } },
    { body: { supportedApiVersions: ["2"] } });
  assert.equal((await transcribeAudio({audioBase64: "AQID"})).text, "ok");
  assert.equal(calls[1].headers["Idempotency-Key"], undefined);
  await assert.rejects(transcribeAudio({audioBase64: "AQID"}), { message: "errApiVersion" });
  assert.equal(calls.length, 3);
});

test("admission retries reuse one key and poll the returned job", async (t) => {
  const calls = mock(t, { body: { jobOptions: { idempotency: true } } },
    { status: 429, body: { code: "busy" } },
    { status: 503, body: { code: "verification_unavailable" } },
    { status: 202, body: { jobId: "example" } },
    { body: { status: "completed", result: { text: "ok" } } });
  assert.equal((await transcribeAudio({ audioBase64: "AQID" })).text, "ok");
  const key = calls[1].headers["Idempotency-Key"];
  assert.ok(key);
  for (const call of calls.slice(1, 4)) {
    assert.equal(call.headers["Idempotency-Key"], key);
    assert.equal(call.body, calls[1].body);
    assert.equal(call.redirect, "error");
    assert.equal(call.credentials, "omit");
  }
  assert.equal(calls[4].url, config.baseUrl + "/ext/v1/jobs/example");
});

test("timeout cancels only the issued job", async (t) => {
  const calls = mock(t, { body: { jobOptions: { cancel: true, timeoutSeconds: 1 } } },
    { status: 202, body: { jobId: "slow" } }, { body: { code: "cancelled" } });
  await assert.rejects(transcribeAudio({audioBase64: "AQID"}), { message: "errJobTimeout" });
  assert.equal(calls.at(-1).method, "DELETE");
  assert.equal(calls.at(-1).url, config.baseUrl + "/ext/v1/jobs/slow");
});

test("no automatic replay on ambiguous failure or denied access", async (t) => {
  const calls = mock(t, new TypeError("disconnected"), { status: 402, body: { code: "vip_required" } });
  await assert.rejects(translateText({ text: "example" }), { code: "APP_UNREACHABLE" });
  await assert.rejects(checkHealth(config), { code: "VIP_REQUIRED" });
  assert.equal(calls.length, 2);
});

test("only accept local service origins and scoped download URLs", async (t) => {
  assert.throws(() => validateLoopbackBaseUrl("http://localhost:47890/path"));
  const valid = "http://127.0.0.1:47890/ext/v1/downloads/abc?token=example";
  mock(t, { body: {} }, { body: { downloadUrl: valid } },
    { body: {} }, { body: { downloadUrl: "https://example.org/" } });
  assert.equal((await extractVideoAudio({ videoBase64: "AQID" })).downloadUrl, valid);
  await assert.rejects(extractVideoAudio({ videoBase64: "AQID" }), { message: "errInvalidBaseUrl" });
});
