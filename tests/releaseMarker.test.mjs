import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  extractFanzenoReleaseMarker,
  isExpectedReleaseOnAllRoutes,
  inspectPublishedRoute,
} from "../scripts/release-marker.mjs";

test("release marker is read from this exact checked-out app source", () => {
  const source = fs.readFileSync(new URL("../src/routes/__root.tsx", import.meta.url), "utf8");
  assert.equal(extractFanzenoReleaseMarker(source), "2026-12-16-arcade-publication-identity");
});

test("missing marker fails closed instead of accepting an older site", () => {
  assert.throws(() => extractFanzenoReleaseMarker("export const Route = {}"), /Missing Fanzeno release/);
});

test("a release is verified only when every required public route has the new marker", () => {
  const current = { ok: true, has_fanzeno_brand: true, has_release_marker: true, route_matches: true, has_expected_title: true, is_html: true };
  const old = { ok: true, has_fanzeno_brand: true, has_release_marker: false };
  assert.equal(isExpectedReleaseOnAllRoutes([current, current]), true);
  assert.equal(isExpectedReleaseOnAllRoutes([current, old]), false);
  assert.equal(isExpectedReleaseOnAllRoutes([current, { ...current, ok: false }]), false);
  assert.equal(isExpectedReleaseOnAllRoutes([]), false);
});

const marker = "2026-12-16-arcade-publication-identity";
const origin = "https://amerfangame.lovable.app";
const meta = `<meta name="fanzeno-release" content="${marker}">`;
const document = (title, extra=meta, body="Fanzeno") => `<!doctype html><html><head><title>${title}</title>${extra}</head><body>${body}</body></html>`;
const inspect = (html, path, finalPath=path, mime="text/html; charset=utf-8") => inspectPublishedRoute({ html, mime, requestedUrl: origin+path, finalUrl: finalPath.startsWith("https://")?finalPath:origin+finalPath, requiredMarker: marker });

test("all seven board routes require their own title and exact release metadata", () => {
  const boards = { territory:"Territory", "501":"Sports 501", connections:"Connections", draft:"Draft Five", bingo:"Sports Bingo", tower:"Category Tower", cards:"Stat Cards" };
  for (const [mode, name] of Object.entries(boards)) {
    const path = `/arcade/board?mode=${mode}`;
    const result = inspect(document(`${name} — Fanzeno arcade`), path);
    assert.equal(isExpectedReleaseOnAllRoutes([{...result,ok:true,has_fanzeno_brand:true}]), true);
    assert.equal(inspect(document("Arcade — Fanzeno"),path).has_expected_title,false);
  }
});

test("501 canonical JSON query and numeric input resolve to the same logical mode", () => {
  const html = document("Sports 501 — Fanzeno arcade");
  assert.equal(inspect(html,"/arcade/board?mode=501","/arcade/board?mode=%22501%22").route_matches,true);
  assert.equal(inspect(html,"/arcade/board?mode=%22501%22","/arcade/board?mode=501").route_matches,true);
  assert.equal(inspect(html,"/arcade/board?mode=501","/arcade/board?mode=bingo").route_matches,false);
  assert.equal(inspect(html,"/arcade/board?mode=501","/arcade/board?mode=501&mode=bingo").route_matches,false);
});

test("old, missing, duplicate and body-only markers cannot verify a release", () => {
  for (const html of [document("Fanzeno",meta.replace(marker,"2026-12-15-question-board-recovery")),document("Fanzeno","",meta),document("Fanzeno",meta+meta),document("Fanzeno",`<!-- ${meta} -->`),document("Fanzeno",`<script>const m = '${meta}';</script>`),document("Fanzeno",`<template>${meta}</template>`)]) {
    assert.equal(inspect(html,"/").has_release_marker,false);
  }
  assert.equal(inspect(document("Fanzeno",`<meta content='${marker}' name='fanzeno-release' />`),"/").has_release_marker,true);
});

test("redirected shells, non-HTML responses and route identity mismatches fail closed", () => {
  const html=document("Sports Bingo — Fanzeno arcade"),path="/arcade/board?mode=bingo";
  for(const result of [inspect(html,path,"/arcade"),inspect(html,path,"https://example.invalid/arcade/board?mode=bingo"),inspect(html,path,path,"application/json"),inspect(document("Fanzeno"),path)]) {
    assert.equal(isExpectedReleaseOnAllRoutes([{...result,ok:true,has_fanzeno_brand:true}]),false);
  }
});

test("race and tactical variants must expose distinct titles, including escaped ampersand", () => {
  const cases = [
    ["/arcade/quiz-race?game=ludo", "Quiz Ludo — Fanzeno Arcade"],
    ["/arcade/quiz-race?game=snakes", "Quiz Snakes &amp; Ladders — Fanzeno Arcade"],
    ["/arcade/connect-four", "Connect Four — Fanzeno Arcade"],
    ["/arcade/connect-four?session=local&game=connect-four", "Connect Four · Same-device practice — Fanzeno Arcade"],
    ["/arcade/connect-four?session=local&game=tic-tac-toe", "Tic-Tac-Toe &middot; Same-device practice — Fanzeno Arcade"],
  ];
  for (const [path, title] of cases) {
    assert.equal(inspect(document(title),path).has_expected_title,true);
    assert.equal(inspect(document("Fanzeno"),path).has_expected_title,false);
  }
  for (const path of ["/arcade/quiz-race?game=bogus","/arcade/connect-four?session=local&game=bogus"]) {
    assert.equal(inspect(document("Fanzeno"),path).has_expected_title,false);
  }
});

test("a redirect cannot add hidden room or mode query parameters", () => {
  const path="/arcade/connect-four?session=local&game=tic-tac-toe";
  const html=document("Tic-Tac-Toe · Same-device practice — Fanzeno Arcade");
  assert.equal(inspect(html,path,path+"&room=other").route_matches,false);
  assert.equal(inspect(html,path,"/arcade/connect-four?game=tic-tac-toe&session=local").route_matches,true);
  assert.equal(inspect(html,path+"&game=tic-tac-toe",path+"&game=tic-tac-toe").route_matches,false);
});
