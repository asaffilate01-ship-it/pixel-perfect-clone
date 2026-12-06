# Resume play and editorial preflight — 6 December 2026

## Product increment
- Account-scoped Continue playing on home and Your reserved seats on the online lobby. Up to three active saved daily/endless grids and three active/ready reserved seats, using existing tables and direct links. A deliberately disconnected or finished seat is excluded; no automatic rejoin, ranked score or game creation.
- Verify own reserved seat before automatically launching an active room; realtime notifications refresh data, not authorize entry. Scope presence cache to account. Keep the existing server permission boundary.
- Prevent overlapping create/join/matchmaking clicks before React busy state updates; freeze setup while a write is pending and omit disabled sports. Pro verification failures have a retry path. Private room subject selection stays in the reserved lobby, where the existing ready/unready rules apply.
- Explicit sign-up confirmation screen, password cleared, shared auth action gate and safer internal return paths.
- Add local staff draft JSON preflight and a structured read-only MCP tool using the same validator. Source format/evidence, duplicate links, answer/alias structure, obvious prompt leakage and draft-only fields are checked. No LLM provider, source fetch, scoring, database writes or publishing; human editorial review still required.

## Competitor / source references
- Lichess July 2026 changelog: https://lichess.org/changelog (ongoing-game navigation and lobby usability); open-source architecture: https://github.com/lichess-org/lila. Keep our own server state, no copied code.
- MCP Python SDK structured output: https://github.com/modelcontextprotocol/python-sdk/blob/main/docs/servers/structured-output.md. The existing pinned v1 FastMCP API is retained; the new tool returns a Pydantic result.
- Daily-grid archive pattern: https://lifeimmaculategrid.com/archive/. Fanzeno's own published-grid archive remains separate from private saved game resumes.

## Acceptance
- Create and resume a saved grid and private lobby across devices. On active match confirm only a reserved seat auto-launches, including refresh and signed-in account switch. No seat must not be shown as an active player.
- Test simultaneous create/join taps, failed RPC, unavailable sports and Pro verification. Retry paths must not claim success on missing response. Confirm explicit leave is respected.
- Verify email confirmation and Google failure with authorised test accounts. Verify continuation into an invitation, and malformed paths fail closed.
- Test 320/375/768/1024/1440px and physical phone/tablet; source tests alone cannot prove layout or native-app acceptance.
- MCP preflight and staff UI use one validator. Test valid and malformed JSON and verify no generated question reaches ranked play before independent human review.
- Release marker: 2026-12-06-resume-editorial. Public probe is advisory; verify exact release and nine offline practice assets after publication.
- Remaining: authorised production publishing, true ranked live grid PvP, persistent friends/leagues, native app releases, provider-backed LLM orchestration and checkout. No production migrations or paid AI calls in this patch.
