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
- Lichess exposes dedicated puzzle history and training dashboard operations. Fanzeno already has grid history. Player profiles now also expose Clue Ladder rounds and room history. A training dashboard showing progress across sessions remains a competitive gap. [Lichess API](https://lichess-org.github.io/api/)
- The MCP Python SDK and OpenAI Agents SDK support structured outputs. A model could draft a disputed-answer summary from the check output and cited evidence. Evaluate drafts against adjudicated disputes, including wrong-but-plausible names and correct aliases, before enabling a provider. Keep publishing and scoring with the existing authorised services. [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk) · [OpenAI Agents SDK](https://github.com/openai/openai-agents-python)
- Database row policies provide enforcement at the data boundary. UI role checks control presentation. [Supabase row-level security](https://supabase.com/features/row-level-security)

## Production acceptance

The public football scorer passed all 12 cases on 1 December. Both Drogba spellings passed the qualifying cells on the 1 and 2 September grids and failed their France controls. The broader automated content audit checks aliases, links and conflicts. Factual verification still depends on reviewing each source.

The arcade lists Kit Pairs and Score School with an offline filter. Desktop Chromium at 320, 768 and 1440 CSS pixels passed keyboard board entry, offline navigation between games, drill submission and saved-result recovery against local static assets. All nine practice URLs returned HTTP 404 on the public Lovable site. A current server score and a current web client are separate release checks. After publishing, run `node scripts/check-offline-publication.mjs` and verify a first visit and offline relaunch on physical iOS and Android devices.
