# Training and account reliability — 6 December 2026

## Implemented
- Private recent form: latest 30 completed daily/endless grid results, separate from arcade room and offline scores. Per-sport sample counts, best score, square completion rate and perfect grids. A deterministic practice suggestion requires at least three grids in a sport and links to the real Endless game.
- Account-keyed membership lookup; no Pro grant or ad display while signed-in verification is pending or failed. Explicit retry in arcade and upgrade. No changes to database permissions or payments.
- Isolated guest/account preference storage, guarded hydration and serialized writes; explicit local-only and session-only outcomes. Guest preferences are not copied automatically into a different signed-in account.
- A new read-only local editorial MCP tool runs training/account regressions; it does not generate sports facts or call paid providers.
- New release marker: `2026-12-06-training-account`.

## Competitive references and design choices
- Sports Reference Immaculate Grid: https://www.sports-reference.com/immaculate-grid/football/ — a nine-square result and rarity scoring. Keep recent completion percentage separate from rarity or ranked points.
- Lichess open source dashboard and history: https://github.com/lichess-org/lila/blob/master/conf/routes — a useful pattern for separate training analytics and practice recommendations. This implementation uses Fanzeno's own schema and UI, no copied source.
- MCP official SDK: https://github.com/modelcontextprotocol/typescript-sdk — future typed agent tools should emit structured evidence; the existing Python stdio server is retained. Agent drafts must not publish questions, grant entitlements, or determine ranked scoring. Human review and licensed/verifiable sources are required.

## Acceptance and remaining release dependencies
- Complete grids on two different sports, inspect dashboard totals, empty and error states, and test the suggested practice link. Test desktop, tablet, and narrow phone layouts with keyboard/touch.
- Switch between two real accounts on the same device, including failed entitlement/profile network reads, rapid sport changes and sign-out. Confirm database policies separately.
- The public publication probe is advisory unless enforcement is enabled. Inspect both release marker and exact offline asset matches; a passing workflow is not evidence of publishing.
- PR #3's missed-square replay behavior is already present in the current game source (rejected answers remembered and squares reopened). Do not merge the old branch blindly. PR #46 still contains overlapping work; reconcile by feature, not wholesale.
- Paid LLM calls, cloud agent deployment, native app builds, checkout and new ranked live grid PvP are separate phases; no credentials or production migrations used.
