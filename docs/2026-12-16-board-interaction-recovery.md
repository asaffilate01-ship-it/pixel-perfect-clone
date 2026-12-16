# Fanzeno — board interaction recovery (16 December 2026)

## Failure evidence
Post-merge quality run 49799145458 for 81022d0 passed logic, content, TypeScript, build, offline Chromium, PWA assets and disposable PostgreSQL. Question-board-browser job 153426425094 passed sixteen completed board/device cycles before Category Tower at desktop 1440 failed to open its first active question. The diagnostic showed 0/8 levels, a completed initial device checkpoint and the board action still present. This is consistent with (but does not conclusively prove) a coordinate click racing a layout shift as the first save status appears. The earlier PR #114 exact-head job passed all 18 board/device cycles.

## Corrections
- Reserve the optional saving status line before starting practice; show an honest pending state until persistence succeeds. The first successful checkpoint must not insert a new row underneath the player's intended action.
- The browser acceptance driver samples the actual hit target before and after two render frames, instantly positions the control, checks node identity, disabled/inert/covered state and stable geometry. This is readiness polling only: it dispatches precisely one real mouse/touch action, then requires the expected UI transition. No silent click retries or skipped modes.
- Three focused helper regressions cover descendant hits, movement and size changes, node replacement, hidden, disabled/inert, detached and obstructed elements. The rendered suite now asserts the pre-start checkpoint status and does not wait for the initial write before the first move; it retains every original mode/viewport, wrong answer, pending reload, resume, victory, reset, guest entitlement, unavailable/retry and conflict test.
- Retain strict source/build/database gates, no dependency or lockfile change. Use the new release marker 2026-12-16-board-interaction-recovery only for this code. Do not confuse release metadata with gameplay acceptance.

## External blockers
Post-merge publication run 49799145324 was reporting-only: reachable=true, publication_verified=false, current_release_published=false, practice_release_published=false and pwa_release_published=true. It saw the old 2026-12-12-connect-outbox marker. Correct Fanzeno Lovable project access and explicit publication remain necessary. Issue #27's production Supabase project hcncbiufgcodempoapbf is still not present in the connected account (only DISHBEE is visible); never apply Fanzeno migrations there. No hosted DB change, payment activation, Lovable credits, or external gameplay data used.
