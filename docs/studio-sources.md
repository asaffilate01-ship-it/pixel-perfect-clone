# Sports Studio match archive

The match games sample results through 2025. The 100 historical title and host packs are separate. The archive has 17 cricket and 45 football packs, including two levels of some national leagues. No competition is promised complete.

## Credits and reproduction

- This work contains information from [Cricsheet](https://cricsheet.org/downloads/), made available under the [Open Data Commons Attribution License 1.0](https://opendatacommons.org/licenses/by/1-0/). Fanzeno calculates first-innings batting scores from the JSON deliveries. Scores exclude extras, and matches with tied top scorers are omitted. Match dates use the start date. A source ID is retained as the last cricket field. Cricsheet withholds certain matches.
- Football results come from OpenFootball’s public-domain [football.json](https://github.com/openfootball/football.json) and [worldcup.json](https://github.com/openfootball/worldcup.json). The score follows the listed team order and excludes extra time and shoot-outs. Each comparison uses one competition and distinct totals.

Use a clean local directory with the two master-branch ZIPs named football.zip and wc.zip, plus the Cricsheet downloads named CODE.zip from https://cricsheet.org/downloads/CODE_json.zip. The input codes and SHA-256 digests are in studio-inputs.json. Upstream archives can change. Review source differences before accepting any refresh. Run python scripts/import-studio-archive.py DIRECTORY, node scripts/build-studio-live.mjs and npm run test:logic. The import samples chronologically across each competition. Review changes to the pack order before a release. Active rooms store pack indices. Never reorder existing packs during active play.

## Live games

Three server-timed rounds per duel, one answer each. Quiz Darts awards 50 for the correct answer and 50 for matching the called bed with that answer. Name Drop expects full names and ignores accents, spacing and punctuation. Online games use a fixed ruleset. Local difficulty, untimed play, hints and any-order recall are practice options. Archive summaries remain hidden until both players submit or time expires. Account XP comes only from completed eligible rooms. Hosting does not require any database, encryption or credential change.
