# Sports Studio match archive

The match games sample results through 2025. The 100 historical title and host packs are separate. The original archive has 17 cricket and 45 football packs, including two levels of some national leagues. No competition is promised complete.

## Credits and reproduction

- This work contains information from [Cricsheet](https://cricsheet.org/downloads/), made available under the [Open Data Commons Attribution License 1.0](https://opendatacommons.org/licenses/by/1-0/). Fanzeno calculates first-innings batting scores from the JSON deliveries. Scores exclude extras, and matches with tied top scorers are omitted. Match dates use the start date. A source ID is retained as the last cricket field. Cricsheet withholds certain matches.
- Football results come from OpenFootball’s public-domain [football.json](https://github.com/openfootball/football.json) and [worldcup.json](https://github.com/openfootball/worldcup.json). The score follows the listed team order and excludes extra time and shoot-outs. Each comparison uses one competition and distinct totals.

Use a clean local directory with the two master-branch ZIPs named football.zip and wc.zip, plus the Cricsheet downloads named CODE.zip from https://cricsheet.org/downloads/CODE_json.zip. The input codes and SHA-256 digests are in studio-inputs.json. Upstream archives can change. Review source differences before accepting any refresh. Run python scripts/import-studio-archive.py DIRECTORY, node scripts/build-studio-live.mjs and npm run test:logic. The import samples chronologically across each competition. Review changes to the pack order before a release. Active rooms store pack indices. Never reorder existing packs during active play.

## Live games

Three server-timed rounds per duel, one answer each. Quiz Darts awards 50 for the correct answer and 50 for matching the called bed with that answer. Name Drop expects full names and ignores accents, spacing and punctuation. Online games use a fixed ruleset. Local difficulty, untimed play, hints and any-order recall are practice options. Archive summaries remain hidden until both players submit or time expires. Account XP comes only from completed eligible rooms. Hosting does not require any database, encryption or credential change.

## Player expansion

The original IDs 0–161 stay in place. IDs 162–201 add 40 packs and 1,147 sampled facts. Darts and Flash Round accept all 202 packs. Spotlight and Stat Clash use 102 archive packs. Rewind and Name Drop use 100 historical packs. Filter terms select packs, not individual questions. Unranked practice supports pausing and solo retries, which never update personal bests. Online rooms keep server time.

Rebuild with `python scripts/import-studio-extra.py DIRECTORY`, then `node scripts/build-studio-live.mjs`. Compare the SHA-256 digests against player-inputs.json and inspect changes. Inputs are local, with Cricsheet ZIP naming as above.

- 493 first-innings leading batters from 16 more Cricsheet competition packs including the men's and women's Hundred and Super Smash. Each leader must be unique. Attribution and exclusions above apply.
- 149 starting quarterback and team point records adapted from [nflverse games.csv](https://github.com/nflverse/nfldata/blob/master/data/games.csv) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Use the first (designated away) team, including at neutral venues. The comparison uses final points scored by that team including overtime. Each sampled game's two scores must sum to the source total.
- 505 individual Olympic results across 19 sports, sampled between 1972 and 2016. Download [olympics.csv](https://github.com/rfordatascience/tidytuesday/blob/master/data/2021/2021-07-27/olympics.csv) (rgriffin via TidyTuesday) and [results.csv](https://github.com/KeithGalli/complete-pandas-tutorial/blob/master/data/results.csv) (Olympedia via Keith Galli). Cross-check edition, sport, event, delegation, unique gold and that athlete's total medals at the edition including team medals. Use the latter table's display names and IDs. The two compilations may share underlying sources. Later corrections or reallocations can change results. These are sampled historical records, not live results or a complete independent audit.

### Reviewed feed corrections

Two full-time fields in the pinned archive disagree with Football-Data and match reports on 29 December 2025. Corrected [Stockport County v Doncaster Rovers](https://www.skysports.com/football/stockport-county-vs-doncaster-rovers/6398158107001838232) to 4–2 and [Walsall v Oldham Athletic](https://www.skysports.com/football/walsall-vs-oldham-athletic/9221619919016159232) to 1–2. Pack 149 is the Russian Premier League 2019/20 season, not the second tier. Its original position is retained for room compatibility.

A Rayo Majadahonda v Reus entry was unsuitable for a question about 90 minutes of play. Sample [Numancia v Las Palmas](https://www.laliga.com/en-GB/match/temporada-2018-2019-laliga-1-2-3-cd-numancia-ud-las-palmas-42) instead for that date, checked against LaLiga and Football-Data.

## World draws and repeat prevention

The sample now covers 362 packs, 57 category labels and 7,359 records. The new 160 packs occupy IDs 202–361. Quiz Darts and Flash Round use both catalogues, Spotlight and Stat Clash use 262 archives, and Rewind and Name Drop use the first 100 packs. Competition coverage varies by source, season and available records. Do not interpret this as all fixtures worldwide.

Run the original archive and player builds first, then `python scripts/import-world.py DIRECTORY DIRECTORY_2025` with Python 3.11+ and PyYAML with LibYAML. Finish with `node scripts/build-studio-live.mjs` and the logic and practice browser suites. Keep input hashes in world-inputs.json. Only use reviewed files in the import directory. Preserve pack order and review any change in row order before refreshing. A changed upstream feed can affect sample membership and saved history.

- Use the same two Olympic files as above. Additional Olympic delegations require agreement on sport, event, edition and a unique winning delegation. Comparisons hide the year. Different sports at the same Games have separate events.
- Use f1.zip from [F1DB](https://github.com/f1db/f1db), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Grand Prix winners, 1990–2025, are checked against a second grid file. Exclude pit lane starts and mismatched grid positions. A higher grid number is further back.
- Use international_results.zip and womens-international-results.zip from [martj42 men's results](https://github.com/martj42/international_results) (CC0) and [women's results](https://github.com/martj42/womens-international-results) (public domain). Check the scorer log against both final scores. Reject an ambiguous first minute, missing names and opening own goals. Compare logged minutes, excluding ties.
- For files under espn, retrieve the public [ESPN](https://www.espn.com/) scoreboard for the sport and league indicated by the filename. Replace the first hyphen with a slash and omit the extension in `https://site.api.espn.com/apis/site/v2/sports/SPORT/LEAGUE/scoreboard?dates=2024&limit=1000`. These are calendar-year samples. Football uses completed regulation games with matching goal logs. Other games require consistent period scores, allowing cumulative rugby feeds. Exclude duplicate fixtures and ambiguous double-headers. Use US Eastern dates for the North American leagues and UTC dates otherwise.

Practice remembers displayed prompts in browser storage and marks all answers shown in review. Reset is limited to the selected pool when replaying an exhausted set. Flash Round, Name Drop, Spotlight and Quiz Darts share forward question history. Rewind uses reverse prompts. Stat Clash uses unordered pairs with unequal statistics. Intentional repeats include a requested review, both seats of a shared-device game and seeded challenges. Legacy Circuit practice selects a seed that minimises recent repeats. Live Studio rooms privately reserve three questions on join from both players' completed room histories. When a pool has fewer than three unseen questions the least recently used fill remaining slots. Clearing browser storage clears local history.

The regression suite checks every Studio record against offline and server answers and all eligible pairs against their numeric comparison. These consistency checks do not establish independent historical accuracy. Source tables can share upstream data or contain errors. The 2019/20 Russian Premier League sample is kept separate from the other two seasons to avoid duplicate matches.

## Continental cups, national leagues and Olympic eras

The 2025 expansion preserves IDs 0–361 and appends 92 packs at 362–453. There are 9,472 records in 454 packs across 58 category labels. The extra 2,113 records comprise 1,181 Olympic delegation answers and 932 results. Samples include women's football, continental club cups, World Cup qualifiers, NCAA ice hockey and lacrosse, Australian NBL, NFL, UFL and international rugby.

For DIRECTORY_2025 use a second espn subdirectory with the scoreboard URL above and dates=2025. See the 2025/espn entries in world-inputs.json for filenames and expected hashes. Some files yield no eligible matches. The NBL uses UTC. New Olympics packs use the original two tables, exclude previously sampled events and retain just one edition of each city/event label per pack so dates can be hidden for comparisons. Delegation codes take precedence over historical club names.

Each source has limits. Two tables may share research. A final score matching period totals or a goals log is a consistency check within one provider. This does not certify independent historical review. Changes to an answer should preserve pack and row identity and include evidence in review.

## Matched results and archive coverage

There are now 530 packs and 11,701 records across 58 categories. IDs 454–529 add 2,229 scores from 76 packs spanning international football, MLB, NFL and NHL. Calendar years denote dates of play, including for tournaments known by an earlier edition year. The list is a sample, and some scoreboards have an event limit. [Archive evidence](studio-coverage.md) identifies the gaps. Two sources indicates that every row in a pack matched a second dataset. It cannot guarantee independent upstream reporting.

### Rebuild

Use Python 3.11+, lxml, a UTF-8 locale and Node 22+. Build the earlier packs first. Keep the existing generated checked.js when rebuilding. Do not reorder data in open rooms.

1. Run `python scripts/import-matched.py REFERENCES`. The directory should contain only reviewed inputs listed in [matched-inputs.json](matched-inputs.json). Filenames of the form YEAR-SPORT-LEAGUE.json identify the ESPN scoreboard described above. Use the indicated year. See the source list below for remaining filenames.
2. Run `python scripts/audit-studio.py REFERENCES FOOTBALL_DATA ORIGINAL_CRICKET PLAYER_CRICKET`. Use the same reference directory with the additional files in [studio-audit.json](studio-audit.json). Place the Football-Data files in the second directory. Missing individual scorecards remain outstanding. Never add a pack to the filter by hand.
3. Run `node scripts/build-studio-live.mjs` and `npm run test:logic`. Review outstanding rows and any changed hashes before release. The audit digest covers the full ordered records, including scores and player names. Tests reject stale results, incomplete evidence in labelled packs and changes to the first 454 live mappings.

### Cross-checks

- International football uses the two martj42 archives named above, team names and both scores. Allow one day either side for local dates. Use completed regulation matches and reject ambiguous fixtures. Opening goals require matching player, minute, team and fixture in the ESPN event details.
- Compare team scores against [Football-Data](https://www.football-data.co.uk/data.php) league CSVs named DIVISIONYYZZ.csv for seasons YY–ZZ or extraCOUNTRY.csv for country feeds. Map club names with the [league-specific alias file](studio-club-aliases.json). A score match alone cannot identify a team.
- For NFL score packs compare ESPN event IDs, dates, away codes and both totals to nflverse games.csv. A passing leader alone cannot establish who started at quarterback. The separate QB packs remain pending.
- NHL scores use [club season schedules](https://api-web.nhle.com/v1/club-schedule-season/TOR/20232024) named TEAMYYYY.json for the season starting YYYY. Check both team codes and the date. MLB regular season results use [Retrosheet game logs](https://www.retrosheet.org/gamelogs/index.html) named glYYYY.zip and exclude double headers. The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at www.retrosheet.org.
- F1 winners match on race date, round, driver and starting grid. Compare F1DB to [Ergast tables](https://www.kaggle.com/datasets/rohanrao/formula-1-world-championship-1950-2020) in f1.zip and [Jolpica 2025](https://api.jolpi.ca/ergast/f1/2025/results/1.json) in f12025.json. The 2024 Las Vegas start falls on Sunday UTC and Saturday locally.
- Compare first-innings cricket scores to the ESPN match summary roster for the same event ID, named cardID.json. Require a unique leader and check the name or player ID using the [Cricsheet register](https://cricsheet.org/register/) people.csv. Exclude missing cards and ties. The scorecard source is distinct from the ball-by-ball calculation.
- The Olympic importer compares the two tables described above. The athlete audit also checks the name components and individual medal total. These historical compilations may have common origins and are excluded from the player filter.
- For additional rugby and basketball fixture checks, use English Wikipedia season articles saved as ARTICLE_TITLE.html with underscores. Match the date within a day and both team names in the displayed score order. See studio-audit.json for the specific season titles and hashes.

### Scorecard discrepancies

Two additional scorecards support the existing answers when the ESPN roster disagrees. The [Association of Cricket Statisticians and Historians](https://archive.acscricket.com/records_and_stats/women_itts/witt_statistics_to_20251231/05%20m2580.htm) and [Cricbuzz](https://www.cricbuzz.com/player-match-performance/match/131774/player/12267/batting) support 124 for K Oala on 10 September 2025. [Cricket Database](https://cricketdatabase.com/matches/2018-01-11-kerala-v-andhra) supports Vishnu Vinod as the scorer of 45 for Kerala on 11 January 2018. These exceptions are pinned to the exact match, teams, score and name. For all other scorecards the audit checks player IDs through the original match registry and the Cricsheet people.csv file.

## Independent answer review for PR 123

See the [historical evidence register and reproduction instructions](studio-history/README.md). The review covers the original 9,472 positions. The separate audit above describes imported rows, including the later expansion. Build the server data before running `npm run verify:studio`. The raw bank is intentionally frozen for existing rooms. Consult the register for adjudicated answers used by new games.
