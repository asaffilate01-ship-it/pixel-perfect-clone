# Fanzeno product review · 29 November 2026

Fanzeno combines a multi-sport trivia grid with a tactical arcade. The largest live product gap is the content calendar. Four published grids were visible to a guest. Football’s latest was 2 September, and Cricket and NBA both stopped at 1 September. The public Clue Ladder RPC returned five clues dated 1 September for each of those three sports. The only visible monthly competition still had an open flag despite its 1 October closing date.

## Evidence and release state

The review started at main commit `17759d9`. Read-only requests to the configured Fanzeno project returned 20 enabled sports and 14 enabled arcade modes, split evenly between Free and Pro. The existing publication probe returned HTTP 200 and Fanzeno branding on all eight public pages. None contained main’s release marker. These observations establish reachability and visible content. They do not establish production login, scoring, payment or multi-device reliability.

| Area | Existing service and wiring | Gap or change in this branch |
| --- | --- | --- |
| Daily and solo games | Daily 9 uses athlete criteria and server-checked guesses. Clue Ladder uses a mystery athlete and five clues. Endless, CPU and pass-and-play grids have dedicated launch paths. | The home action now opens the latest released grid. Future-dated grids are excluded from the daily selector. A shared grid code opens its exact puzzle. Daily editorial coverage still needs replenishing. |
| Live multiplayer | Quiz Snakes & Ladders, Quiz Ludo and Sports Mastermind support rooms for 2–4 with codes, matchmaking, seats, readiness, turns, presence and recovery. Snakes & Ladders is free to host. Ludo and Mastermind use Pro hosting. Invited free players can join a Pro host. | Direct room entry from Home and Arcade, retained invite codes after sign-in, device share or clipboard invitations, a return-to-room list and preset room chat. The older shared-grid code flow lets friends play the same puzzle independently. |
| Offline | Higher or Lower and Crossword include bundled fallback content after their routes load. Several other games depend on server-issued questions even when people share a screen. | Kit Pairs is a free standalone game with solo and two-player rules, six pairs, local resume and a narrowly scoped offline cache. Visit it online once and bookmark the board. It can subsequently reopen offline without contacting an account or ranking service. |
| Alerts and messaging | Per-user realtime inbox, read state, notification preferences and triggers exist. Earlier turn alerts depended on a question being issued. | Mark-read and alert preferences now wait for persistence and show failures. A migration queues a turn alert when a seat is assigned. A local-time recurring calendar file supplies a daily reminder. Chat supports five preset phrases from seated players. General DMs, push delivery and automated streak-risk messages remain outstanding. |
| Player dashboard | Profile, ratings, streaks, clue points, per-sport ability and avatar tools are backed by account data. | Current games, inbox and stats precede avatar editing. Rooms link to the lobby or back into an active game. The 3D editor loads when opened. |
| Staff dashboard | Role-gated console exposes grids, athletes, criteria, sports, question evidence, publishing and answer disputes. | Three-sport daily coverage, draft and published filters, draft scheduling with conflict handling, retry states and wrapping mobile tabs. A support console for stuck matches, delivery failures or player reports is still a separate workstream. |
| Competition and commercial services | Leaderboards, monthly competition records, rankings and Pro entitlement checks exist. The upgrade page describes a planned lifetime pass. Sponsor slots record impressions and clicks. | Expired competitions now display their end state and standings. There is no verified purchase-to-entitlement flow or paid advertising inventory. |
| Presentation | Original game artwork, physical board effects and a Three.js avatar studio already exist. | Responsive tabletop hero, full-colour arcade art, device-local fonts and brand assets, and mobile/tablet access to competitions, rules and practice. The home hero uses CSS depth and needs no WebGL context. |

## Arcade catalogue

These are the 14 enabled catalogue records. The catalogue tier applies to the listed experience. A hosted room has separate guest admission rules.

| Tier | Modes | How they play |
| --- | --- | --- |
| Free | Grid battle (Tic-tac-toe), Connect Four | Grid battle offers CPU and same-device play. Connect Four combines board play and quiz questions. |
| Free | Higher or Lower, Connections, Sports Bingo, Crossword Quiz | Solo comparisons, group puzzles, quiz bingo and crosswords. Higher or Lower and Crossword have local fallback material. |
| Free | Quiz Snakes & Ladders | Local quiz race or online room. |
| Pro | Territory, Category Tower, Sports 501, Draft Five, Stat Cards | Capture zones, climb a question tower, finish a darts checkout, build a squad or survive a run of cards. Draft Five is stored under the catalogue slug `draft-xi`. |
| Pro host | Quiz Ludo, Sports Mastermind | Local setup and separate online room flows. Hosting eligibility and invited seats are distinct. |

Kit Pairs has its own static practice entry so a catalogue outage cannot prevent a prepared device from opening the game. Its results stay on the device.

## Competitive priorities

1. **Keep daily play current.** Give editors a rolling seven-day calendar showing ready, unverified and missing grids and ladders by sport. Release verified content on schedule and alert staff when the next day is empty. Immaculate Grid gives its players a fixed daily release time, a score and a rarity score. Fanzeno’s first milestone is a full week in which all three supported daily sports receive their scheduled puzzles. [Sports Reference game rules](https://www.sports-reference.com/immaculate-grid/football/)
2. **Give challenges a history.** Preserve the exact grid, both attempts, the result and a rematch action. Show pending, completed and expired challenges on the player dashboard. Sporcle has separate live showdowns and asynchronous challenges and lets players review invitations, wins and losses. [Sporcle formats](https://support.sporcle.com/hc/en-us/articles/34080338600333-What-is-the-difference-between-a-Showdown-and-a-Challenge) · [Sporcle challenge history](https://support.sporcle.com/hc/en-us/articles/34080386114573-What-is-a-Challenge-and-how-does-it-work)
3. **Build on offline practice.** Offer downloadable sport-specific training packs, difficulty progression and replayable tutorials. Keep local practice clearly labelled wherever a result is shown. Rocket League Sideswipe gives players offline training and bot exhibitions alongside private matches and short in-game communication. [Epic training guide](https://www.epicgames.com/help/c-32885641/c-46244564/training-mode-sideswipe-a15911732) · [Epic game listing](https://store.epicgames.com/p/rocketleaguesideswipe-ios)
4. **Finish live operations.** Test two real devices through invite, ready, start, message, background, reconnect, timeout and result. Add staff views for stale rooms and failed notifications. Add opt-in background push, delivery receipts, quiet hours and unsubscribe controls before advertising background reminders.
5. **Protect competitive results before expanding challenges or sales.** The repository contains an opt-in transactional scoring proposal disabled by default. Validate the correct Fanzeno deployment, replay handling and rollback before enabling it. Exercise checkout, restore and revocation when a payment provider is connected.

## Verification

- Local checks passed for the production client/server build, TypeScript, 68 logic tests and the repository’s 60-question cross-release content audit. That audit is a source check, not a production inventory count.
- Chromium exercised Home and staff layouts at 320, 375, 768, 1024 and 1440 CSS pixels. Player, inbox, room and admin navigation used local account/API fixtures. Those checks covered returning from sign-in with an invite, sending a room phrase, marking an alert read, saving a preference, downloading a recurring calendar event and saving a draft date.
- On a real Chromium offline connection, a fresh tab reopened the prepared game, resumed a mismatch, passed the device to player two and finished the round. Solo state also survived a reload.
- Isolated PostgreSQL tests ran both new migrations against small fixtures. They exercised allowed phrases, member-only reads, seat cooldowns, anonymous and disconnected users, denied direct writes, game closure, turn changes, preference opt-out and duplicate notification prevention.
- The two migrations are pending on the production Fanzeno project. Production two-account play, actual notification delivery, physical iOS/Android behaviour and publication of this branch require release acceptance.

## Seven-day editorial calendar

The staff console now shows all 42 daily grid and clue ladder slots for Football, Cricket and NBA over the next seven UTC dates, including today. Editors can select a date to see missing, draft and published or scheduled slots. Existing draft grids use the date editor in the Grids tab. For a missing ladder, an editor selects a verified athlete, enters five distinct clues, saves the draft, reviews it and approves it for the selected day. Concurrent changes require a fresh review.

The additional migration `20261129120000_respect_clue_release_dates.sql` must be applied to the Fanzeno database before staff approve future-dated ladders. It applies the release boundary to both clue retrieval and guess checking. Players can still open an earlier published ladder and see its puzzle date when today's slot is empty.

The expanded suite passed 71 logic tests and the 60-question content audit. Isolated PostgreSQL checks covered past, current and future releases. A Chromium staff fixture exercised creation, review, approval and coverage counts at mobile, tablet and desktop widths. The production content calendar was left available for editors to populate.

## Interface previews

![Desktop home](previews/play-hub-desktop.webp)

![Mobile home](previews/play-hub-mobile.webp)

![Offline Kit Pairs](previews/play-hub-kit-pairs.webp)
