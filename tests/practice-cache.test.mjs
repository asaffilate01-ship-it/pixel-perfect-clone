import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("HTML fallbacks cannot install or repair an offline game pack", async () => {
  const scope = "https://example.test/practice/";
  const handlers = new Map();
  const cache = new Map();
  let badFile = "offline.js";
  let activated = false;
  const downloads = [];
  const htmlFallback = () => new Response("<title>Home</title>", { headers: { "Content-Type": "text/html" } });
  runInNewContext(readFileSync(new URL("../public/practice/sw.js", import.meta.url), "utf8"), {
    URL, AbortController, setTimeout, clearTimeout, self: { registration: { scope }, addEventListener: (name, fn) => handlers.set(name, fn),
      skipWaiting: () => { activated = true; } },
    caches: { open: async () => ({ match: key => cache.get(key), put: (key, value) => cache.set(key, value) }) },
    fetch: async url => {
      const file = new URL(url).pathname.split("/").pop();
      downloads.push(file);
      if (file === badFile) return htmlFallback();
      const type = file.endsWith(".svg") ? "image/svg+xml" : file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html";
      return new Response(readFileSync(new URL("../public/practice/" + file, import.meta.url)), {
        headers: { "Content-Type": type + "; charset=UTF-8" },
      });
    },
  });
  const run = (name, event) => {
    let work;
    handlers.get(name)({ ...event, waitUntil: promise => { work = promise; } });
    return work;
  };
  async function check(repair) {
    let result;
    await run("message", { data: { type: "check-practice-pack", repair }, ports: [{ postMessage: v => { result = v; } }] });
    return result;
  }
  await assert.rejects(run("install"), /Invalid practice asset/);
  assert.equal(activated, false);
  assert.equal(cache.size, 0);
  badFile = "";
  await run("install");
  assert.equal(activated, true);
  assert.equal(await check(false), true);
  cache.set(scope + "podium.svg", htmlFallback());
  badFile = "podium.svg";
  assert.equal(await check(true), false);
  badFile = "";
  assert.equal(await check(true), true);
  assert.equal((await cache.get(scope + "podium.svg")).headers.get("Content-Type"), "image/svg+xml; charset=UTF-8");
  cache.set(scope + "training.html", htmlFallback());
  cache.delete(scope + "drills.js");
  downloads.length = 0;
  assert.equal(await check(false), false);
  assert.equal(downloads.length, 0);
  badFile = "training.html";
  assert.equal(await check(true), false);
  assert.equal(cache.has(scope + "drills.js"), false);
  badFile = "";
  downloads.length = 0;
  assert.equal(await check(true), true);
  assert.deepEqual(downloads.sort(), ["drills.js", "training.html"]);
  assert.equal(await check(false), true);
});


import {practiceRegistration,activePracticeWorker} from "../public/practice/offline.js";

test("an offline page reuses its exact installed practice registration without a network registration",async()=>{
 const page="https://example.test/practice/training.html";
 const worker={state:"activated",scriptURL:"https://example.test/practice/sw.js"};
 const registration={scope:"https://example.test/practice/",active:worker};
 let calls=0;
 const api={getRegistration:async()=>registration,register:async()=>{calls++;throw Error("network unavailable");}};
 assert.equal(await practiceRegistration(api,page,false),registration);
 assert.equal(await activePracticeWorker(registration,page),worker);
 assert.equal(calls,0);
 assert.equal(await practiceRegistration(api,page,true),registration);
 assert.equal(calls,1);
 await assert.rejects(practiceRegistration({getRegistration:async()=>({scope:"https://example.test/",active:worker})},page,false),/not installed/);
});

test("wait for the actual active practice worker; never use installing or unrelated worker",async()=>{
 const page="https://example.test/practice/index.html";
 const worker={state:"activated",scriptURL:"https://example.test/practice/sw.js"};
 const registration={active:null,installing:worker};
 let waits=0;
 assert.equal(await activePracticeWorker(registration,page,async()=>{waits++;registration.active=worker;},2),worker);
 assert.equal(waits,1);
 await assert.rejects(activePracticeWorker({active:{state:"activated",scriptURL:"https://example.test/fanzeno-sw.js"}},page,async()=>{},1),/did not activate/);
 await assert.rejects(activePracticeWorker({active:{...worker,state:"activating"}},page,async()=>{},1),/did not activate/);
});
