# Fanzeno — Connections and board usability (15 December 2026)

## Delivered in source

- P2/P3/P7: Sports Connections now has an explicit puzzle picker, touch/keyboard controls, pressed state, selected-count/clear action, solved group explanations, four-mistake feedback, and a deliberate end/restart. All three existing editorial puzzle sets are unchanged, not newly licensed or verified. The puzzle no longer requests the sports/clue catalogue.
- Account/guest-scoped, optional device checkpoint using the existing storage hook. Bounded replay of up to seven submitted guesses reconstructs solved groups and mistakes; current selection is validated separately. No trusted stored score, server answers, account XP or online ranking. Exact session/step/selection stamps reject stale and duplicate submissions. Seven-day validity, explicit resume/discard, best-effort cross-tab conflict detection. The Home/Games/Arena resume surface includes the puzzle.
- Sports 501: one difficulty/dart selector, disabled while a question or reset confirmation is pending, and a deterministic shortest legal double-out suggestion for every total 2–501 (assumes correct answers). An explicit bust warning does not change visit rules or scoring. All question-based board modes pin the selected sport while a question is being answered; reset confirmation prevents another selection. Metadata and Pro wording now accurately distinguish local/guest/server play and avoid implying a private-room version of these solo tables.
- Seven new deterministic regressions; read-only MCP combined audit includes the new tests. Existing CI gates and dependency lock are unchanged.

## Phase acceptance

| Phase | Current increment / remaining gate |
|---|---|
| P0 | Baseline main 4e02fdc2c65c95130322fb0dec50fdf0612c1f36 quality run 49400785986 and publication probe 49400786278 completed successfully. Candidate must pass its own full workflow; public marker still separate. |
| P1 | No SQL or credentials touched. Correct Fanzeno project migration/grant/RLS verification still required. |
| P2 | Connections and board controls enhanced; rendered React, physical phone/tablet/desktop and accessibility acceptance outstanding. |
| P3 | All established rules retained; new Connections replay and 501 path checks. Other question-based board checkpoints and additional licensed game content remain future increments. |
| P4 | Existing room safeguards untouched; authenticated two/four-device and interruption acceptance outstanding. |
| P5 | No new club/league backend changes. Persistent knockout and live candidate acceptance remain gated. |
| P6 | Existing curated content audit runs. No fresh editorial or licence approval. |
| P7 | Added regression suite to local read-only MCP audit. No paid model/provider activation. |
| P8 | Existing disabled Connect delivery and receiving contracts unchanged. Partner acceptance and tenant verification pending. |
| P9 | No portfolio partner effects or new integrations. |
| P10 | Pro entitlement and disabled checkout preserved; provider/store and billing acceptance outstanding. |
| P11 | Existing practice browser and PWA packaging checks retained; native signing/store and real-device acceptance pending. |
| P12 | Existing diagnostics and operations gates retained; live runbooks, observability, support and moderation acceptance pending. |

No Lovable credits, hosted DB mutations, unknown provider calls, payments, publication or private feature activation. This increment does not assert completion of the full P0–P12 delivery register.
