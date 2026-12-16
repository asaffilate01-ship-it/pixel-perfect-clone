import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, copyFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

const run = promisify(execFile);
const marker = "synthetic-question-board-release";
const titles = {territory:"Territory", "501":"Sports 501", connections:"Connections", draft:"Draft Five", bingo:"Sports Bingo", tower:"Category Tower", cards:"Stat Cards"};
const mime = path => path.endsWith(".js") ? "text/javascript" : path.endsWith(".svg") ? "image/svg+xml" : path.endsWith(".webmanifest") ? "application/manifest+json" : "text/html";

test("read-only probe distinguishes current, stale and partial releases in report and enforce modes", { timeout: 30000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "fanzeno-probe-"));
  const assets = new Map([
    ["/practice/sw.js","// current worker"], ["/practice/offline.js","// current offline code"],
    ["/manifest.webmanifest","{}"], ["/fanzeno-icon.svg","<svg/>"], ["/fanzeno-maskable.svg","<svg/>"], ["/fanzeno-offline.html","<html>offline</html>"], ["/fanzeno-sw.js","// main worker"],
  ]);
  let release = marker, staleWorker = false, wrongMode = false;
  const requests = [];
  const server = createServer((req,res) => {
    requests.push({method:req.method,cache:req.headers["cache-control"]});
    const url = new URL(req.url,"http://127.0.0.1");
    if (assets.has(url.pathname)) {
      res.writeHead(200,{"Content-Type":mime(url.pathname),"Age":"10"});
      res.end(staleWorker && url.pathname === "/practice/sw.js" ? "// old worker" : assets.get(url.pathname)); return;
    }
    if (url.searchParams.get("mode") === "501") {
      res.writeHead(302,{Location:"/arcade/board?mode=%22501%22"}); res.end(); return;
    }
    const mode = url.searchParams.get("mode") === '"501"' ? "501" : url.searchParams.get("mode");
    let title = mode && titles[mode] ? `${wrongMode && mode === "draft" ? "Sports Bingo" : titles[mode]} — Fanzeno arcade` : "Fanzeno";
    if (url.pathname === "/arcade/quiz-race") title = url.searchParams.get("game") === "snakes" ? "Quiz Snakes &amp; Ladders — Fanzeno Arcade" : "Quiz Ludo — Fanzeno Arcade";
    if (url.pathname === "/arcade/connect-four") title = url.searchParams.get("session") === "local" ? (url.searchParams.get("game") === "tic-tac-toe" ? "Tic-Tac-Toe" : "Connect Four") + " · Same-device practice — Fanzeno Arcade" : "Connect Four — Fanzeno Arcade";
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
    res.end(`<html><head><meta name="fanzeno-release" content="${release}"><title>${title}</title></head><body>Fanzeno</body></html>`);
  });
  try {
    await mkdir(join(dir,"scripts")); await mkdir(join(dir,"src/routes"),{recursive:true}); await mkdir(join(dir,"public/practice"),{recursive:true});
    for (const file of ["smoke-fanzeno-live.mjs","release-marker.mjs","check-offline-publication.mjs","check-pwa-publication.mjs"]) await copyFile(new URL(`../scripts/${file}`,import.meta.url),join(dir,"scripts",file));
    await writeFile(join(dir,"src/routes/__root.tsx"),`{name:"fanzeno-release",content:"${marker}"}`);
    for(const [path,data] of assets) await writeFile(join(dir,"public",path.slice(1)),data);
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const base = `http://127.0.0.1:${server.address().port}`;
    const probe = async enforce => {
      let status=0;
      const env={...process.env,FANZENO_LIVE_URL:base,ENFORCE_LIVE:String(enforce),GITHUB_SHA:"fixture"};
      delete env.GITHUB_STEP_SUMMARY;
      try { await run(process.execPath,["scripts/smoke-fanzeno-live.mjs"],{cwd:dir,env,timeout:10000}); }
      catch(error){if(typeof error.code!=="number")throw error;status=error.code;}
      return {status,report:JSON.parse(await readFile(join(dir,"fanzeno-live-smoke.json"),"utf8"))};
    };
    let result=await probe(true);
    assert.equal(result.status,0); assert.equal(result.report.publication_verified,true);
    assert.equal(result.report.endpoints.length,26); assert.equal(result.report.current_release_published,true);
    release="old";
    result=await probe(false); assert.equal(result.status,0); assert.equal(result.report.publication_verified,false); assert.equal(result.report.current_release_published,false);
    result=await probe(true); assert.equal(result.status,1);
    release=marker; staleWorker=true;
    result=await probe(true); assert.equal(result.status,1); assert.equal(result.report.current_release_published,true); assert.equal(result.report.practice_release_published,false);
    const worker=result.report.practice_assets.find(x=>x.path==="/practice/sw.js");
    assert.notEqual(worker.observed_sha256,worker.expected_sha256); assert.equal(worker.age,"10");
    staleWorker=false; wrongMode=true;
    result=await probe(true); assert.equal(result.status,1); assert.equal(result.report.endpoints.find(x=>x.path==="/arcade/board?mode=draft").has_expected_title,false);
    assert.ok(requests.every(req=>req.method==="GET" && req.cache==="no-cache"));
  } finally {
    if(server.listening) await new Promise(resolve=>server.close(resolve));
    await rm(dir,{recursive:true,force:true});
  }
});
