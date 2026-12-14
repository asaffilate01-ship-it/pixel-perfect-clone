# Fanzeno player reliability — 14 December 2026

## Changes
P2/P3/P4/P7 increment after the verified game-experience release. Daily 9 and Grid Battle loading use a read-only query, pinned to the current game identity, with no automatic regeneration on focus or reconnect. Account, scope, mode, grid or level changes remount the session. Invalid grid and room UUIDs fail closed rather than silently launching a different game. Three existing grid sports remain supported in the player navigation: Football, Cricket and NBA. Incomplete grid criteria are rejected.

Grid Battle starts with the published grid. Signed-in players may explicitly request another grid from the match screen; the selected level controls CPU tactics and generated-grid difficulty. It is not a ranked score multiplier. A clear Pass action ends the turn. Twelve consecutive turns with no claimed square end in a friendly draw (reset on any claim). This is a deliberate bounded stalemate rule for local friendly battles, not a change to saved Daily 9 or online competition scoring. Explicit text labels identify P1/P2 squares independently of colour. Restart and new-grid actions request confirmation when progress could be discarded.

CPU retries, answer reveal and fresh-grid generation use separate single-flight tokens; reset and unmount retire stale completions. A saved signed-in move still uses the existing server RPC and receipt recovery. The CPU still depends on the existing verified answer provider; no broader answer-key permission is added. Endless has an explicit Generate and play action, four level buttons and recoverable errors; no generation runs as a mount effect. Connect Four guards rapid duplicate column selections. Mastermind and Quiz Race validate room UUIDs before reaching subscription/lookup code.

## Acceptance
CI exercises new deterministic tests for malformed routes, board shape, scope identity, delayed requests and stale responses, finite friendly stalemates, read-only grid loading and malformed CPU answer pools. Existing complete logic/build/SQL/packaging gates remain unchanged. MCP local regression suite includes the new tests; no hosted agents are enabled.

No live backend or feature flags changed. No Lovable credits, DISHBEE access or external paid services. This is source-level reliability, not a claim that all games are live or that all question pools and real multi-device sessions pass. Production issue #27, published release marker, licensed content, persistent knockout/multi-game seasons, partner deployment, billing, native apps and device acceptance remain outstanding.
