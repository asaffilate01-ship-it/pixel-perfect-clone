# Fanzeno — question board recovery and publication coverage (15 December 2026)

## Source delivery after #110

- Territory, Sports 501, Draft Five, Sports Bingo, Category Tower and Stat Cards now use one deterministic local board engine. The existing rules, difficulty mapping, zone counts, bingo lines, signing, lives and exact double-out arithmetic remain unchanged. Invalid choices and stale/duplicate callbacks cannot award another local move.
- All six use deliberate start, resume, discard and end/reset controls, with optional completed-move device checkpoints and account/guest and game-mode isolation. Replay derives the board from bounded events, rather than trusting stored scores or results. Seven-day validity and best-effort cross-tab conflict detection use the shared checkpoint hook. Home/Games/Arena resume discovery links to the exact existing board route. Pending questions, answer text, question IDs and account/ranked scores are never saved or replayed. If sport eligibility changes, choose an available sport rather than silently switching a restored question's scope. Existing Pro verification is still required, and interrupted membership abandons the pending question.
- A 1,000-completed-question ceiling keeps local history bounded, ending an otherwise unfinished board neutrally, never awarding victory. Previously completed server answer receipts are unaffected. Signed-in live questions still use the existing server path and guest practice remains human-checked. Restoring a checkpoint never automatically requests, re-submits or awards a server answer.
- On selection the question is brought into view and focused; Bingo has tighter narrow-screen spacing, explicit marked-square names and minimum targets. Completed boards offer deliberate restart; guides explain checkpoints and the neutral ceiling.
- Nine deterministic regression tests cover each mode, all ten bingo lines, 501 visits/bust/checkout, lives, duplicate/invalid events, mode/account scope, expiry, bounded replay and malformed history. The read-only editorial MCP audit includes the new test suite. Public publication probe now covers each board, race, Mastermind, tactical and core grid route, in bounded four-request batches during existing read-only CI. It still reports rather than deploying or enforcing publication on PRs.

## P0–P12 / six delivery priorities

| Phase | This increment and remaining release requirements |
|---|---|
| P0 | Start from green main c031df3 (PR #110); require exact-head full quality gate and post-merge verification. Publication probe expanded, no CI bypass. |
| P1 | No hosted schema / RLS writes. Actual Fanzeno migration ledger, tenant and security acceptance remain pending. |
| P2 | Setup/recovery flows, accessible question focus and narrow bingo spacing updated. Rendered React, assistive tech and physical device acceptance still required. |
| P3 | Six question boards have replay-backed recovery; existing Connections, Comparison, Crossword, tactical, local race and Mastermind recovery preserved. Full end-to-end live play coverage and licensed content remain distinct. |
| P4 | No room or ranking changes. Real multi-account / device interruption and concurrency acceptance outstanding. |
| P5 | Clubs/leagues preserved; persistent knockout and live candidate acceptance outstanding. |
| P6 | Existing content audits retained; no new claims or approvals. |
| P7 | Read-only MCP regression audit expanded; no external model or paid provider activation. |
| P8 | Connect remains gated; partner and tenant verification outstanding. |
| P9 | No external partner effects. |
| P10 | Pro entitlement and disabled checkout preserved. |
| P11 | Existing packaged offline browser checks preserved. Native installation/store and real-device acceptance outstanding. |
| P12 | Live publication route evidence expanded; live operational and moderation acceptance required. |

No Lovable credits, hosted database changes, new dependencies, payments or external partner calls. The local logic tests and source content audit can be run independently. Full pinned install, build, Chromium offline tests and disposable PostgreSQL run in existing hosted CI. These checks do not demonstrate real authenticated browser play or live publication.
