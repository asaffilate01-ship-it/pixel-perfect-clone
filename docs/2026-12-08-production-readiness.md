# FANZENO production and game-quality gates — 8 December 2026

## Observed baseline
- main 0d3fb7512c617ec3fa1a11817c18ae26e615d71b; PRs #3 and #46 merged; no other open PRs found on initial review.
- Actions run 47654419853: 142 logic tests passed, 60 curated question structure checks, 576 historical seed rows checked, TypeScript, build, offline assets and disposable PostgreSQL tests passed.
- Public probe run 47654419861 on 6 December: 8/8 routes reachable but 0/8 expected release markers; practice assets matched. A successful observational probe is NOT a release gate.
- Connected database account exposes DISHBEE only; access to Fanzeno ref hcncbiufgcodempoapbf denied. Do not modify DISHBEE. No live migration or provider setup performed.
- Current web build has mobile navigation and offline practice. Native app distribution, real-device acceptance and complete PWA installability remain unverified.
- New Pro checkout is disabled; £4.99 is the existing planned lifetime price, not a live offer.

## This patch
- Scope async submit completion and challenge status to the active question, clear busy state on turn changes, prevent duplicate challenges, retain draft on failed answer request.
- Stop stale microphone sessions when busy, typing, unmounting or replacing recognition; catch voice start failures and avoid submitting during interim recognition or IME composition.
- Increase mobile target sizes, use a 16px input, wrap long prompts and feedback, announce status and remove generic potentially false hints. No new answer adjudication rules or scores.

## Release acceptance (not yet claimed)
1. On iOS Safari, Android Chrome, tablet landscape and desktop, verify typed/voice and choice answers, long names, IME Enter, mic deny/start failure, typing after voice, challenge double-tap, slow network retry, turn change while an older request is outstanding and no state bleed.
2. Verify the published release marker on all routes (ENFORCE_LIVE=true npm run smoke:live); check offline asset hashes. Publishing via Lovable is a separate step, do not spend credits.
3. Reconnect Fanzeno's own project and reconcile migration history; verify RLS and private-answer isolation for anon, player, room member, spectator, staff and another player. Verify idempotent scores, receipts, timeout recovery and concurrent turn ownership with two devices.
4. Measure actual published verified question counts by sport, difficulty, format, era, source, last review date and category. Seed counts are not production counts. A syntactically valid link is not factual verification. Quarantine challenged/ambiguous facts and stale records until reviewed; use dated official/appropriately licensed evidence and stable athlete/team IDs.
5. Preserve deterministic server scoring, aliases and exact choice matching; use model suggestions only for editor drafts and review, never a live ranked judge. For record-holder questions specify date, competition and scope. Include regression cases for names with accents, initials, common transliterations, homonyms, conflicting criteria and time-sensitive facts.
6. Prioritise server-authoritative ranked grid/Connect Four and rematches; separate live matches, bots, ghost runs and offline practice. Then friend leagues, daily missions, replay mistakes and tournaments with transparent rules.
7. Ship a mobile-first play hub, tablet split board/question panel, desktop arena/sidebar, readable result cards and persistent resume/reconnect. Respect reduced motion and accessibility. Add native build/store release checks and PWA manifest, safe-area, update and offline checks after verifying existing assets.
8. Before enabling purchases, configure server-side Stripe checkout and verified/idempotent webhook plus native store purchase/restore requirements; test refunds and entitlement revocation. Configure push opt-in, delivery, deep links, rate limits and privacy controls. No provider credentials in browser bundles.
9. Consider Sporcle discovery, Quix short live topic battles and Gonfalon private groups/mistake replay as product inspiration; no third-party proprietary question copying.

## Release decision
No production-ready declaration until current source is published, Fanzeno backend is verified, and authenticated multi-device acceptance passes. Free play may launch before monetisation if purchases are honestly disabled.
