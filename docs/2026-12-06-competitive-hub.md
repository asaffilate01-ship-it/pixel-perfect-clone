# Competitive hub and challenge journeys — 6 December 2026

## Implemented
- Season One (S1, existing database default) filtered global and personal sport ratings. Stable ordering by rating and row identity, shared ranks for equal ratings, top 25 rating entries (not unique players or inferred global position). Distinct errors, empty and loading states, shareable sport filters. Profile ratings use the same season.
- Competition calendar with all published Open/review/final events, URL-selected event details, explicit date windows and unavailable-link recovery. Public results explicitly filter verified rows. Existing monthly_rank index orders points descending, wins descending, tie_break_ms ascending; stable user identity breaks display ordering only, while fully equal scores share a displayed rank. Personal integrity record is queried separately by current account. No prizes awarded, no entry or payment mutation.
- Exact shared-grid code links with native share/clipboard fallback. Explicit independent attempts, not live PvP. Guest sign-in preserves exact grid and mode; guest moves are not imported. Double action protection and honest unavailable/error states.
- Repeat private-room setup from a completed match using validated mode, difficulty and capacity through the room form and sign-in. New room uses the existing server host/entitlement checks; previous opponents must be invited again. No automatic rematch or score transfer.
- Read-only local MCP audit_competitive_hub tool invokes nine deterministic regression tests. No provider/API calls.
- Release marker 2026-12-06-competitive-hub.

## Competitive references
- Lichess open-source realtime game server, tournament, team and training architecture: https://github.com/lichess-org/lila — inspiration for separate competition navigation, not copied code.
- MCP official typed tool output: https://github.com/modelcontextprotocol/python-sdk/blob/main/docs/servers/structured-output.md — continue existing read-only agent checks, no write authorization.
- Follow-up priorities: authenticated atomic ranked grid PvP (server-owned turn and move sequence, timeout, reconnect, RLS, idempotency and rating settlement), durable friend graph and private leagues, native-device acceptance, verified-source LLM editorial workflow. New backend contracts and production migration approval must precede ranked live grid battles.

## Acceptance
- Test S1 rows with rating ties and separate sport IDs; use two accounts and compare public top 25 with private personal records. Test no rows, failed request and malformed filter link.
- Open distinct published events, inspect past/future states and verify pending/disqualified own records never enter public standings. Compare rank order to official rules and existing database index; verify actual award process independently.
- Share a grid link via phone and desktop, resolve exact code, sign in and check grid ID is preserved. Test duplicate taps, failed RPC and disabled actions.
- Complete a room, open repeat setup, check mode/difficulty/capacity and authenticate; create a fresh room only after confirmation. Test Pro host gating and invite previous players separately.
- Verify narrow phone 320/375px, tablet 768px and desktop 1024/1440px on real devices. Verify published release marker and offline asset bytes.
- No new production migration, paid LLM run or Lovable credit expenditure; deployed database and actual production UI remain separate acceptance checks.
