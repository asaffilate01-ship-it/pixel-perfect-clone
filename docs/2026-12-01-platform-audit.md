# Fanzeno platform audit · 1 December 2026

| Journey | Implementation in the repository | Gap or release dependency |
| --- | --- | --- |
| Player dashboard | Filters active and completed grids in Postgres. Links include the grid ID. Room seats link to the room. | Verify account switching and seat recovery with two production accounts. |
| Online play | Room creation, join codes, turn handling and quick chat have application and database implementations. | Local tests do not establish production concurrency, reconnect latency or alert delivery. |
| Solo and offline | Daily grids and Clue Ladder use the server. The practice directory has its own service worker and drills. | An offline practice score and an online ranked result serve different purposes. Verify install, cache warm-up and offline relaunch on physical devices. |
| Inbox | Room invitations, turns and answer decisions have in-app routes. Decision links use a reporter-scoped query. | Database triggers must exist in the Fanzeno tenant for new alerts to arrive. |
| Editorial dashboard | The question queue now uses stable pages of 25, distinguishes fetch errors from empty results, and checks for the linked source record before offering publication. | Reading a source remains an editorial responsibility. Seed consistency checks cannot establish sporting facts. |
| Access and grants | Staff identity comes from user_roles. The database functions checked for publication, challenge resolution and lifetime grants call has_staff_role. Lifetime grants now require one exact display-name match in the console. | Moderator, content editor, admin and owner share the checked functions. Restricting entitlement grants to a smaller group would require changing the database policy as well as the UI and agreeing who handles support grants. |
| AI | The local editorial MCP exposes deterministic content and live-scorer checks. The avatar edge function contains an image-generation integration. | Avatar generation needs deployed functions, storage and provider credentials. No paid generation or hosted LLM run was exercised in this audit. |
| Performance | Role and profile reads now run concurrently. The question queue fetches 26 rows to display 25 and detect another page. | Measure production latency before making a speed claim. |

## Comparisons and implementation choices

- Sporcle distinguishes creators from editors and curators. Fanzeno should document who owns publication and entitlement decisions before expanding the role matrix. [Sporcle Support](https://support.sporcle.com/hc/en-us/articles/34080259890701-Is-there-a-limit-to-the-number-of-quizzes-I-can-create)
- Lichess exposes dedicated puzzle history and training dashboard operations. Fanzeno already has grid history. A cross-mode activity view covering clues and multiplayer remains a competitive gap. [Lichess API](https://lichess-org.github.io/api/)
- The MCP Python SDK and OpenAI Agents SDK support structured outputs. A model could draft a disputed-answer summary from the check output and cited evidence. Evaluate drafts against adjudicated disputes, including wrong-but-plausible names and correct aliases, before enabling a provider. Keep publishing and scoring with the existing authorised services. [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk) · [OpenAI Agents SDK](https://github.com/openai/openai-agents-python)
- Database row policies provide enforcement at the data boundary. UI role checks control presentation. [Supabase row-level security](https://supabase.com/features/row-level-security)

## Production acceptance

Apply the reviewed answer migration in the Fanzeno Lovable project and run `npm run check:live-answers`. Acceptance requires both Drogba spellings to pass both Chelsea intersections and fail the France control. Verify the published client and the database separately.
