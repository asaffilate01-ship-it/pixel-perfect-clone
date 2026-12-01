import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("offline readiness checks dependencies of both games and retries a partial pack", async () => {
  const scope = "https://example.test/practice/";
  const missing = new Set([scope + "drills.js", scope + "kit-pairs.js"]);
  const handlers = new Map();
  let downloads = 0;
  let failDownload = true;
  const cache = {
    match: async (url) => !missing.has(url),
    addAll: async (urls) => {
      downloads++;
      assert.deepEqual(new Set(Array.from(urls)), missing);
      if (failDownload) throw new Error("connection lost");
      missing.clear();
    },
  };
  runInNewContext(readFileSync(new URL("../public/practice/sw.js", import.meta.url), "utf8"), {
    URL, self: { registration: { scope }, addEventListener: (name, fn) => handlers.set(name, fn) },
    caches: { open: async () => cache },
  });
  async function check(repair) {
    let work;
    let ready;
    handlers.get("message")({
      data: { type: "check-practice-pack", repair },
      ports: [{ postMessage: (result) => { ready = result; } }],
      waitUntil: (promise) => { work = promise; },
    });
    await work;
    return ready;
  }
  assert.equal(await check(false), false);
  assert.equal(downloads, 0);
  assert.equal(await check(true), false);
  failDownload = false;
  assert.equal(await check(true), true);
  assert.equal(await check(false), true);
  assert.equal(downloads, 2);
});
