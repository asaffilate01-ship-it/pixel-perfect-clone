# Competitive navigation follow-up — 6 December 2026

Reconciled with PR #81 rather than replacing its competitive hub. Preserves repeat-room setup, existing challenge URLs, tie semantics, monthly clock, exact grid continuation and editorial audit.

- Browse Season One ratings in 25-entry pages, up to 100 pages, with validated URL page/sport selection and stable row ordering. A server count of strictly higher ratings determines the first tied group on subsequent pages. Changing ratings are not a transactional snapshot; refresh if rankings change.
- Signed-in players can view their exact per-sport rating rank, even beyond the visible page. All-sport entries remain individual ratings, not a unique-player global ranking.
- Published monthly competition calendar adds shareable Open/Pro division filters while retaining verified standings and private integrity records.
- Shared challenge forms add persistent inline errors, disabled controls during lookup, explicit sign-in continuation and accessible input state. Existing native share and clipboard fallback preserved.
- Existing local read-only MCP competitive hub audit now includes four paging/division regression tests.
- New release marker: 2026-12-06-competitive-navigation.

## Competitive references
Crossover Grid (https://www.crossover.games/grid) — sport leaderboards and daily puzzle discovery. Buzrr (https://github.com/buzrr/buzrr) — unrated friend invitations, ranked duels and optional provider-backed question generation. Quizzler (https://github.com/HARDY1499/quizzler) — per-topic ratings, Expo and Supabase realtime. QuizArena (https://github.com/Yosephjgb/quizarena) — server-owned timing, scoring and reconnect. No imported competitor code.

## Acceptance
Test page boundaries with equal ratings and more than 25 players; verify count against server rows for an account beyond top 25, network failures and malformed URLs. Test filtered historic and current competitions including absent events and independent account integrity status. Open shared challenge links on another device and sign in without losing code. Verify 320/375/768/1024/1440px, actual phone/tablet, release marker and exact offline assets. No production migrations or paid LLM calls. True ranked live grid PvP, friends/private leagues, native apps and connected LLM generation remain separate backend/release phases.
