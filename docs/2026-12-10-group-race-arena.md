# FANZENO — Private group race arena (10 December 2026)

## Delivered source scope

The group arena adds a separate 2-, 3- or 4-seat private race protocol for full-token Ludo and Snakes & Ladders. It leaves the existing two-player private tactical and legacy 2–4-player single-counter arcade rooms unchanged.

- One-use high-entropy invitation per guest, hashed at rest. Ten-minute invitation lifetime within a thirty-minute lobby; token replacement revokes the previous one. Browser fragment links and locally generated QR codes never send tokens to an external QR service. Sign in and reopen the invitation if necessary.
- Host approves each guest after comparing a six-character code on a trusted channel. Only host and pending guest see that code; approved members see seat readiness without account IDs. A pending or seated guest can leave a lobby, and the host can cancel it. Start requires every selected seat to be approved and ready. No joining after start.
- Pro host entitlement for Ludo is checked at both create and start using the existing can_host_game RPC; guests may join free.
- All race moves are owned by the database, inside a locked room transaction. Select five or six spaces and a legal token before the verified choice question is reserved. Six is required to enter a yard token. Correct answers apply reserved movement, wrong answers or passes advance the turn without moving. Safe squares protect all rivals. Home is capped. Snakes apply one jump. No client correctness, score, actor or board is accepted.
- 60-second server-owned turns; timed-out and resigning players forfeit, and the remaining seats continue. If only one player remains, that player wins. A non-active player's forfeiture preserves the active question and deadline. First player to bring all four tokens home (or reach 100 in Snakes) wins. The match has a 400-turn draw cap and six-hour room expiry; room expiry prevents further access, not a claimed completed result.
- Recover approved or pending rooms with the same signed-in account. Responsive race boards, seat cards, progress, numbered pieces and touch controls use the shared race components. Polling is account-scoped, pauses in background tabs, and discards responses overtaken by a local mutation.
- Reuse the existing private request-rate limiter and choice-key validator. Dedicated private schema, RLS enabled, no client table grants, no SECURITY DEFINER; public RPC executable by service role only. Duplicate reservation receipts persist per turn; no rating or reward writes.
- Separate server flag FANZENO_PRIVATE_GROUP_RACES=enabled is required. It stays off until actual database migration and acceptance.

## Verification and rollout

The SQL files are **review candidates** outside automatic migrations. Do not apply against DISHBEE, a substitute database, or the live project without verifying its migration history and permissions. Review and install the private tactical candidate before the group candidate; use the project's recorded migration workflow rather than running these raw against an unknown database. Confirm actual can_host_game, verified question bank and service-role permissions. Run database advisors, role isolation, concurrent admission and settlement tests with four separate accounts, browser refresh/reconnect, timeout and revocation tests, camera QR scans, mobile/tablet/desktop and accessibility checks. Verify public release marker and PWA assets independently.

Group results are available within the room's lifetime; historical group standings and group rematches are not yet implemented. The existing two-seat history/rivalry/rematch functionality remains unchanged. No auto-created friendships, rated matches, betting, paid services or automatic reward awards. The query is restricted to unused verified English single-choice questions in the selected difficulty; exhaustion permits passing, not fabricated content. Scheduled retention cleanup and stronger per-IP abuse controls are future production work. Full Daily 9 simultaneous matches, persistent social leagues, licensed data feeds, native binaries and commercial activation remain outstanding.

This batch intentionally uses the 2–4-player answer-powered group variant (not random dice). No Lovable credits, production database changes or DISHBEE modifications.
