# FANZENO — Competition planner and private invitation hardening (12 December 2026)

## Source changes
This is a deliberately bounded increment to the cumulative PR #93. It does not add another unverified production schema.

- Club competition planner: single round-robin, home-and-away round-robin and single-elimination draft knockout for 2–16 current members. Stable draft fixture references, valid odd-roster byes, and a round selector avoid a very long list on mobile. Knockout seeding uses roster order, not skill rating. Later-round pairings are placeholders; no winners are invented.
- Pure league-table projection: three points for a win, one for a draw, zero for a loss. Validates fixture identity, exact paired participants and unique room receipts. Rejects duplicate fixture settlement and reused room IDs. Equal points and wins share rank. This helper is intentionally NOT connected to a scoring endpoint. Its future trusted server adapter must independently authenticate the finalized room result, use a locked league roster and persist unique fixture-to-room settlement atomically. No live standings or ranked points are awarded by the preview.
- Both private group and tactical arenas now bind a locally issued invitation to its server room ID and revision. A different room, a changed revision, ineligible seat/lobby state, expiry or uncertain action prevents sharing the previous code. Polling discards stale leases; an explicit fresh invitation is needed if the room changed. Manual link fallback is displayed only when it belongs to the visible token. This is conservative presentation safety, not a replacement for server-side admission.
- Existing same-device and authenticated cross-device gameplay, club and friendship gates, and hosted payment safeguards remain unchanged. No database changes, Lovable credits, or DISHBEE access.

## Independent checks actually executed
Node 22.16.0, isolated files, 9/9 tests passed (three original club planner tests, four competition planner/standings tests, two invitation lease tests). Strict TypeScript check passed with noEmit, noUncheckedIndexedAccess and exactOptionalPropertyTypes on the three pure source modules. Local Git blob hashes matched the exact GitHub files:
- src/lib/clubPolicy.ts: 6b89c62c6360eb90eb2766dac87e691c090ea3b0
- tests/clubPolicy.test.mjs: 57e2d901c9fe4c53b9fcec1ef1b5b07611dd29a6
- src/lib/competitionPlan.ts: d3e9b3a671b03c48c3995f465b871e7f27dd2347
- tests/competitionPlan.test.mjs: 7aa22ed9f780e267036680c755aaa61e7efeec02
- src/lib/roomInviteLease.ts: 99b2bb7114434da122cc6ffd34054a3755311c66
- tests/roomInviteLease.test.mjs: 207fd8e2f08acb9bd0fc0791db20f8289a691c51

The fixture planner tests cover all roster sizes 2 through 16. They are not full React integration, database, browser, concurrency or deployment tests. The updated UI is unverified in a built application. The repository clone could not resolve github.com from the local environment, and no disposable PostgreSQL server or pinned full dependency installation was available.

## Release blocker
At the start of this increment, main remained c9d95e2, with PR #93 open. Its previous quality and publication workflows (48972190653 and 48972190669) had failed with empty steps and missing logs. Similar symptoms were recorded on Alstero and MoneyBridge. The underlying cause is not confirmed. Do not bypass required checks, blindly rerun, or treat the isolated tests as a full CI pass. Owner-side Actions policy, hosted runner access, billing and run-level annotations must be examined. The earlier verified main gate passed 194/194 tests; this is not a test result for the cumulative candidate.

Next: validate the accumulated candidate and merge only after full CI succeeds; then add persisted league seasons, roster consent, scheduled fixtures, verified room-result settlement, disputes and knockout progression. Review the correct FANZENO Lovable Supabase connection before applying any existing SQL candidates. Production gates stay disabled.
