# Fanzeno — arcade entry and publication identity (16 December 2026)

## Source improvements
- Arcade catalogue labels now distinguish CPU, grid battle and same-device setup from the separate online-room link. The listed mode count does not count duplicate or unknown-access rows as available games. When catalogue loading fails, a direct offline-practice action remains visible even if the player's current filter excludes the two packaged practice games. Existing route membership checks, server scoring and mode availability remain authoritative.
- Direct tactical links expose distinct page titles and descriptions for Connect Four vs CPU, Connect Four on one device, and Tic-Tac-Toe on one device. The title and social preview no longer misidentify the latter game.
- Public evidence requires a unique actual release meta tag in the HTML head, the expected URL origin/path and query parameters, HTML MIME, and mode-specific titles for seven boards, two races and three tactical variants. The bounded parser is a smoke check, not a browser or gameplay assertion. Both canonical encodings of Sports 501 are supported. A redirect to another mode, extra room query, duplicate query, stale page or body/script-only token cannot verify publication.
- The 26 route GET probe sends no-cache, shows observed release/title, records cache headers and asset fingerprints, compares actual offline and PWA bytes and emits a combined publication status. The normal source CI probe stays reporting-only; manually dispatched enforcement fails on a partial or stale publication. The artifact is unique per run attempt and missing evidence fails the artifact step.
- Reconciled the previously reviewed publication patch against main 529e577, expanded its fixture and added mode/redirect tests. Ten targeted Node tests passed in a selected-files checkout; repository-wide tests, TypeScript, production build, browser practice and isolated PostgreSQL run in hosted CI.

## Reconciliation with the review-only PR #112
- The earlier reviewed board acceptance candidate (16b4d80) passed quality gate 49790901086: 329 logic tests, full build, disposable database checks and actual rendered Chromium board tests. PR #112 was merged at 42100c85 after its exact-head checks passed. This follow-up starts directly from that merge and preserves its board fixes, isolated browser fixtures, CI job, publication warning and manually dispatched enforcement default (true). Its historical candidate marker is superseded by this release. The follow-up exact head needs its own full CI run.
- That candidate's read-only publication evidence (run 49790901093) returned all 25 routes HTTP 200 but the older 2026-12-12-connect-outbox marker. Seven of nine practice files and five of five PWA files matched. The two stale files matched historical commit d279730d. This is strong evidence of older hosted source, not evidence of the hosting-side root cause.
- Preserved fixes from merged PR #112: Sports 501 SVG key stability, stale membership outcomes, cross-tab checkpoint conflicts and question input while reset confirmation is open. Preserve the reviewed synthetic browser job on six boards at phone, tablet and desktop sizes, guest access and recovery checks.

## Acceptance and boundaries
- P0/P12: stronger publication diagnostics; publication itself still requires the actual Lovable editor publication and an enforced probe against the intended deployment.
- P2/P3: clearer setup and route identity for players; synthetic browser acceptance is now in CI; real touch, keyboard, accessibility, signed-in/guest gameplay and full mobile/desktop acceptance remain necessary.
- P1/P4/P5: no database migrations or new room/rank logic. Correct Fanzeno project ledger, two/four-device acceptance, private candidate enablement and persistent knockout remain outstanding.
- P6/P7: no new question approval, source licence or AI provider.
- P8/P9/P10: no partner delivery, rewards, payment activation or changes to existing Pro entitlements.
- P11: existing PWA/offline evidence is stricter; native store and physical device acceptance remain outstanding.

No Lovable credits, production database writes, externally dispatched events or paid services. Do not conflate green source CI with verified live publication or multiplayer functionality.
