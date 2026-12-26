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
