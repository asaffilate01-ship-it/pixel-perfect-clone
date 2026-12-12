# FANZENO — Direct friend challenges (11 December 2026)

## Implemented source scope
Accepted friends can issue account-bound challenges for Daily 9, four-token Quiz Ludo or Snakes & Ladders. The sender chooses the sport and, where relevant, difficulty. The server derives the intended recipient from an accepted friendship, not a client user ID. Pending invitations expire after 15 minutes, may be declined by the recipient or withdrawn by the sender, and cannot be accepted by an outsider or by the sender. A reciprocal send does not auto-accept. No room exists before acceptance. No invitation bearer token, email or participant UUID is projected.

The intended recipient's explicit acceptance creates exactly one new locked-roster two-seat group lobby. The sender hosts. Both participants must mark ready before starting. Existing Ludo Pro and enabled-sport requirements are checked at send and accept, and the host's three-open-group limit remains enforced. Shared request-row locks, the connection lock, challenge lock, unique request and room identifiers, and a nonblocking host lock preserve retry and consent semantics. A blocked or removed friendship cannot redeem pending challenges; recreating a connection cannot revive an old invitation. Previously accepted game rooms remain independent of the friendship. No automatic messages, notifications, global gameplay blocks, ranked points or payments.

The new inbox shows received/sent/accepted invitations, with refresh, expiry, decline and withdrawal controls. An accepted challenge links to a strict UUID fragment, which is scrubbed by the arena. Opening requires an explicit action and an authenticated member-only room read. It does not pause any other active match. Existing QR, code and same-device gaming flows remain available independently.

The policy module requires all three flags FANZENO_PRIVATE_SOCIAL, FANZENO_PRIVATE_GROUP_RACES and FANZENO_PRIVATE_FRIEND_CHALLENGES to equal enabled. Leave them disabled until production verification. SQL candidate installation order: tactical rooms, group races, social connections, friend challenges. These are review candidates outside automatic migrations. No live database changes.

## Verification
Independently ran Node 22's three policy tests and strict TypeScript checking of src/lib/friendChallengePolicy.ts. The local files' Git blob SHA-1 hashes were checked against the GitHub response (bedcbbb7a3e6fe43ce29b02d7eeb9f7b64164dac and a47950628554d9e822422dc68ed8279889539359). This is limited verification of activation flags, expiry and exact room-reference parsing; it is NOT a complete application build or database test. New strict Zod and disposable PostgreSQL fixtures cover targeted admission, reciprocal requests, duplicate acceptance, block/expiry, host capacity and readiness; full execution remains required.

## Shared CI incident
Previous verified main c9d95e2 passed the full 194-test gate. PR #93's previous quality and publication runs 48846683489 and 48846683446 returned failed jobs without step summaries, and logs returned BlobNotFound. Earlier reruns also failed before observable steps. Related owner incident records:
- https://github.com/asaffilate01-ship-it/commerce-compass/issues/2
- https://github.com/asaffilate01-ship-it/screen-shot-magic-526/issues/26

This is consistent with a shared startup/infrastructure problem, not proof of a particular billing or runner failure. Do not bypass required CI or fabricate a successful build. Owner should inspect the run-level annotation/banner, runner access and Actions policy, account billing/spending and any service incident; provide diagnostic logs when restored. Avoid repeated blind retries. The independent clone attempt from the current runtime failed DNS resolution for github.com. The correct FANZENO Lovable project continues to return project_not_found; do not substitute DISHBEE.

## Remaining work
Full CI, concurrent database tests, actual authenticated device/browser acceptance, moderation/retention review, clubs and league membership, fixtures and tournaments, protected question sets for ranked play, licensed data, AI verification, native applications and release publication. No Lovable credits or production writes.
