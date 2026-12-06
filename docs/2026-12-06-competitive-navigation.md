# Competitive navigation — 6 December 2026

## Increment
- Season S1, per-sport and all-sport rating entries, 25-row paging with a stable secondary order and a bounded browse limit of 100 pages. Public ratings stay server-owned. Position is an ordered entry, not an aggregate cross-sport player rating. Personal per-sport rank counts strictly higher ratings, sharing rank for ties. Independent database reads can shift as scores change.
- Published Open/Pro competition selection, URL-linked events and historical results; public standings contain only integrity-verified records. Own pending/review/disqualified record is displayed separately to the signed-in player. Sort by the existing monthly ranking index (points, wins, tie-break time); display position is not an award.
- Shared-grid codes are validated and can be opened from a direct link. Share uses the device share sheet or copies an internal link. Keep the existing shared-grid lookup and creation RPCs, distinct from real-time ranked duels. Preserve grid identity through sign-in; guest progress is not transferred.
- Existing editorial MCP gains a deterministic competitive-navigation regression tool. No provider calls, no new production migrations, no scoring or entitlement changes.
- Release marker: 2026-12-06-competitive-navigation.

## Competitive references
- Crossover Grid (https://www.crossover.games/grid) — daily sport puzzles, per-sport leaderboard and archives.
- Buzrr (https://github.com/buzrr/buzrr) — ranked 1v1, invitation links and optional model-backed quiz generation.
- Quizzler (https://github.com/HARDY1499/quizzler) — topic ratings, Supabase realtime and mobile-native navigation.
- QuizArena (https://github.com/Yosephjgb/quizarena) — server-authoritative scoring and match history.
These are design references, not imported source. Do not present independent shared-grid play as live PvP. Next ranked grid phase requires atomic seat/turn/answer operations, replay-safe scoring and real two-account tests before release.

## Acceptance
- Verify all sports and selected sport, page 1/2/back, equal ratings, signed-in player outside top 25, network failure and unavailable sport. Rankings reflect current rows, not a consistent cross-page snapshot.
- Select historical and live events in both divisions; copy URL and reload. Verify only verified rows enter standings and each account can see its own integrity status, never someone else's pending row.
- Create and copy/share a grid invitation; open in another browser; sign in and ensure grid identity is retained. Test absent/invalid code, duplicate clicks, failure, account switching and phone share fallback.
- Test 320/375/768/1024/1440px and actual iOS/Android. Run quality gate and inspect public release marker and exact offline asset match separately.
- The public website is reachable and the last probe matched all practice assets but not the latest app release. Lovable project's recorded ID was inaccessible to the current connection. No attempt to deploy through a different account.
