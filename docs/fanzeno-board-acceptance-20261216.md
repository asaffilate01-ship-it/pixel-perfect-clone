# Fanzeno — publication and question-board acceptance (review candidate)

## Baseline and decision

- Parent: `asaffilate01-ship-it/pixel-perfect-clone` main at `529e577edac730da0e2e98e2ae27097517c81cc0` (merged PR #111, 15 December 2026). Expected production marker for that release: `2026-12-15-question-board-recovery`.
- The public probe run [49532002200](https://github.com/asaffilate01-ship-it/pixel-perfect-clone/actions/runs/49532002200) originally reported 25/25 reachable branded routes, no current release markers, and 7/9 matching offline practice files. `/practice/offline.js` and `/practice/sw.js` mismatched; 5/5 PWA assets matched. Report-only success was not confirmation of publication.
- Run attempt 2 on 16 December: job [153218764352](https://github.com/asaffilate01-ship-it/pixel-perfect-clone/actions/runs/49532002200/job/153218764352) failed before runner assignment (runner ID 0, no recorded steps). No newer public release confirmation was available at review start.
- The candidate has a distinct marker so the PR #111 release cannot accidentally satisfy the new candidate's probe. It is not published.

## Changes

1. Preserve the earlier publication-review patch: unique per-attempt evidence, exact release meta and route identity, correct board titles (including TanStack's quoted numeric 501), independently verified SHA-256 asset bytes and no-cache requests, explicit publication status. Manual dispatch defaults to strict verification; PR/main automatic reports remain non-enforcing pending publication. No deployment action is added.
2. Fix the dartboard inner/outer single segment React key collision without changing scoring.
3. Fence late outcome callbacks on membership interruption before the next paint; block question input during confirmation prompts. Keep existing entitlement checks, server answer handling, replay stamps, and local-only checkpoint scope.
4. On failed or conflicting checkpoint removal, leave the running game intact until the player explicitly chooses to end without deleting the checkpoint. Clear stale checkpoint UI while rereading storage after entitlement changes.
5. Add a separately timed browser CI job using the existing frozen lockfile and a disposable loopback-only Chromium fixture. It renders real BoardSession, QuestionCard, EntitlementsProvider, checkpoint hook, sport/criteria clients, game board visuals and application CSS, with synthetic data/auth and a bounded test-only Supabase/RPC adapter. No production bypass, secrets, hosted requests, or billing. The fixture is not included as an application route.

## Acceptance matrix and evidence

- Three Chromium viewports: phone 390×844 (touch), tablet 768×1024 (touch), desktop 1440×900 (mouse).
- All six games: start, correct and wrong question resolution, progress, reload with unanswered question, resume completed moves only, victory, reset/deletion, no horizontal viewport overflow.
- Guests: five Pro games denied before start, Bingo supports human-checked local-only play.
- Recovery: unavailable question retry/cancel, membership loss during in-flight answer, later access restores board without awarding that late move, cross-tab storage change does not delete newer checkpoint, explicit end-without-deleting.
- Check console exceptions/errors, including duplicate React keys and external request attempts.
- Offline games: existing Kit Pairs and Score School browser matrix and network-disabled cache recovery.
- Full GitHub quality gate (frozen install, typecheck, production build, content, SQL security) must pass on candidate; no local full-project results implied by scoped checks.

## Release gate

Do not publish or merge this candidate automatically. Review GitHub quality checks, then separately authorise publication. After an authorised deployment, run the read-only public probe with enforcement enabled; require all 25 route identities/markers and all practice/PWA asset bytes to match the candidate. If startup fails without a runner, investigate Actions runner availability/permissions/quota instead of attributing failure to site or application. If marker/assets mismatch, investigate host deployment revision and CDN/service worker cache paths without manually invalidating caches in this review.

After strict public verification, test authorised real signed-in accounts (free and Pro) and room/multiplayer flows on actual devices, including Safari/iOS, network interruption and private role isolation. Do not activate billing or payment integrations to test Pro access.

## Observed local results, 16 December 2026

- Candidate marker: `2026-12-16-board-acceptance` (candidate only).
- All 18 rendered board/device cycles passed in Chromium 158.0.8127.0; all three guest access/Bingo checks passed. The unavailable/retry/cancel, membership interruption, and newer-tab checkpoint conflict cases passed. No uncaught JS exceptions, console errors or external page requests were recorded in the successful run.
- Both offline games passed all three responsive layouts and the network-disabled cached recovery test (7 reported passes).
- Scoped Node logic/publication/recovery tests: 27 passed, 0 failed. Node v24.24.0 with the exact upstream source subset; browser direct package versions taken from the upstream lockfile and installed in a separate temporary directory. The local dependency tree was not a complete frozen Bun install.
- Full production typecheck/build, SQL gate, and authentic hosted gameplay remain separate checks; use GitHub CI and an authorised device/account acceptance run before release.
