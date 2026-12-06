# Private competition access and arcade progression — 6 December 2026

## Changes
- Preserve the recently committed owner-only profile, rating and arcade progress policies. Leaderboard and monthly names use the existing limited authenticated RPCs; do not issue them for guests. Account-keyed queries prevent displaying cached member standings after logout or account change. Sign-in preserves the selected sport/page or competition/division. Event calendar and rules remain browseable to guests.
- Add private arcade progression in the player dashboard and compact arcade panel using existing player_arcade_progress server counters. Show XP, rank points, answer accuracy, best answer/day streaks and six derived milestones. No new award, points write, paid unlock or claim of a current-day streak; no progress row is different from a verified zero record.
- Integrate both existing privacy SQL regression fixtures into the GitHub quality gate. Add five deterministic regression tests and a read-only local MCP audit. No production schema changes, generated type edits or paid AI calls.
- New release marker: 2026-12-06-private-progression.

## Competitive review
- Sports Reference Immaculate Grid (https://www.sports-reference.com/immaculate-grid/football): daily challenges, explicit result and rarity score. Keep grid scores distinct from arcade XP.
- Sporcle (https://support.sporcle.com/hc/en-us/articles/34080386114573-What-is-a-Challenge-and-how-does-it-work): challenge history and wins/losses are still opportunities for a persistent friend challenge system.
- Lichess open source (https://github.com/lichess-org/lila/blob/master/conf/routes): training history and separate streak experiences. Use Fanzeno's existing verified progression rather than invented points.
- MCP official Python SDK (https://github.com/modelcontextprotocol/python-sdk): structured read-only checks for agents; actual server permissions remain authoritative. LLM provider integration and independent source verification remain a separate phase.

## Acceptance
- Guest: ranking sign-in CTA, no private RPC, calendar visible, event/sign-in continuation. Two authorised accounts: verify own-only progression, public-to-members standings projections, no stale data after switching, and missing/invalid/missing-name states.
- Compare UI counters with server-recorded progress; run SQL fixture tests on disposable Postgres only. Verify mobile at 320/375px, tablet 768px and desktop 1024/1440px, keyboard and touch.
- Check actual published release marker and nine offline assets. No assumption that GitHub migration history equals deployed production.
- Next: durable friend graph/challenge history, real ranked grid PvP with atomic server turns and score settlement, native builds, LLM editorial generation and approved provider credentials.
