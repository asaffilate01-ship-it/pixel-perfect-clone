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
