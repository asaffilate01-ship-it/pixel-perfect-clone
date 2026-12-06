# Fanzeno player journeys · 5 December 2026

## Scope
- Sport and competition changes clear incompatible entity filters while retaining era and focus.
- Header Clue Ladder and arcade Tic-Tac-Toe use the player's sport (football fallback for unsupported grid sports, displayed on the card).
- Grid battle screen sends random arcade opponents to live rooms with sport and difficulty; shared-grid challenges remain separate and preserve sport. These are different game modes, not live grid PvP.
- Mobile bottom tabs remain highlighted in nested games and room pages; More provides account, inbox, staff and sign-out actions. Smaller screens have a two-column difficulty selector.
- No DB migrations, deployment changes, new AI provider calls, payment changes or Lovable credits.

## Acceptance
- Change Football/Premier League/club/player to Cricket; sport-scoped fields clear and era/focus survive. Repeat through Filters.
- Select Cricket, open Clue and Tic-Tac-Toe; select difficulty 3 and open random arcade rival. Confirm sport and difficulty at lobby, including after sign-in; no matchmaking until requested.
- Share an NBA grid; change sport and ensure the previous code disappears. Test two accounts separately.
- At 320, 375, 768, 1024 and 1440px verify focus, tab ownership, mobile More sheet and compact desktop navigation. Verify actual installed native apps separately.
- GitHub quality gate is required; local unit tests do not prove physical device or production multiplayer acceptance.

## Next competitive increments
1. Ranked grid PvP with server-owned turn timing, replay-safe answers, matchmaking and explicit practice separation; do not reuse shared-grid codes as live rooms.
2. Player training history, streaks, personal bests and per-sport mastery. Compare Crossover Grid (https://www.crossover.games/grid) and Lichess training history.
3. Friend challenge links, rematches and reconnect diagnostics inspired by Trivium (https://github.com/Servation/trivium) and Hoot (https://github.com/PriteshKiri/hoot). Use patterns, not unreviewed code.
4. Editorial AI: existing deterministic MCP checks feed a source-backed draft generator and independent verification pass. Human staff approve publication; no LLM can set scores or entitlements. Evaluate against adjudicated disputes and use budget limits, typed schema validation, source links, moderation and provider-independent audit logs.
5. Native iOS/Android delivery with lifecycle, offline storage, deep links and accessible touch layouts; preserve separate private web operations console. Verify app store distribution and payment requirements before enabling checkout.
6. Confirm production build marker `2026-12-05-player-journeys` and offline assets; run two-device multiplayer acceptance before launch.
