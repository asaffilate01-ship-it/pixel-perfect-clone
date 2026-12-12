# FANZENO — friendly seasons and signed Connect foundation

## Scope and activation

This source candidate adds the next P5 league layer on top of the existing private group engine and club membership. It uses a bounded, consented snapshot of the current 2–16 club members, single or double round-robin scheduling, and friendly Snakes & Ladders only. Club owner creates a draft; every original member explicitly consents; owner activates; home participant creates exactly one fixture-bound locked two-seat lobby. Both seats must still mark ready. Players can recover their own room reference; other club members see only the linked state. Final results are read from the original locked server room, never from client scores. No points for cancelled, unresolved, turn-limit or malformed rooms. Each win earns 3 friendly league points, no global rating, prizes or payment. Withdrawal closes the whole season; roster removals stop new fixtures and settlement until cancellation. Already created independent game rooms are not cancelled by season closure.

The initial service intentionally has no automatic fixture replacement, draw adjudication, knockout persistence, scheduled dates, result disputes, multi-game seasons, notifications or historical season browsing. Review/cancellation is required for an unresolved fixture. Add explicit retention and erasure handling before public production activation.

SQL is a REVIEW CANDIDATE, not an automatically applied migration. Install only in the correct Fanzeno database after reconciliation of existing tactical/group/social/club candidates. All four flags FANZENO_PRIVATE_SOCIAL, FANZENO_PRIVATE_CLUBS, FANZENO_PRIVATE_GROUP_RACES and FANZENO_PRIVATE_LEAGUES must be exactly enabled. No production changes or provider activation in this increment. Review service-only grants/RLS, retention, current memberships, transaction behavior and multi-account physical-device acceptance.

## Connect P8/P9

The new server-only signing/verification helper uses HMAC-SHA256 with a trusted tenant/integration/key context and an exact bounded raw body, an explicit timestamp window, strict versioned event schema and constant-time comparison. A retry can be re-signed without changing the event ID. The receiver must enforce current key status, durable tenant-scoped unique inbox and atomic effects; the sender must load consent, revocation and final room receipt from trusted storage again before delivery. This is NOT a working outbox, API, SDK, reward ledger or external integration. No secrets are stored and no webhook is sent. Pilot contracts with CricLume and MealDeck remain a later gated step.

## Remaining programme

P0: preserve CI and publication evidence separately; P1: restore correct hosted DB/project access and run migration/reconciliation/role checks; P2: real-device visual and accessibility acceptance; P3/P4: expand games and load-test server-authoritative room recovery; P5: persistent knockout, fixture replacement/dispute workflow and lifecycle retention; P6: licensed provider data; P7: expand read-only editorial MCP and approved model gateway; P8/P9: tenant registry, credential rotation, durable outbox/inbox and partner pilots; P10: approved checkout and entitlement reconciliation; P11: native apps and physical device testing; P12: scoped operational dashboards and alerts. See existing P0–P12 register.

Full CI is required. The current public site may remain on an older release even when the source and CI are green; do not equate a successful diagnostic workflow with publication. No Lovable credits, DISHBEE access, production migrations, real payment or external delivery.
