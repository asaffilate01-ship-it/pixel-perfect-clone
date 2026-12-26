# Sports Studio historical review

Reviewed 26 December 2026 against [PR 123](https://github.com/asaffilate01-ship-it/pixel-perfect-clone/pull/123) and [the source notes](../studio-sources.md). The first 454 packs on main at 38a3977 match the PR 123 merge at 9026f14 in order, labels, keys, answers and comparison values. This review covers positions 0–453. It excludes the 2,229 later records in packs 454–529 from historical counts.

[Record register](register.csv) · [Source observations](evidence.json) · [Summary and digests](summary.json) · [Name mappings](aliases.json)

| Evidence available | Records |
|---|---:|
| External review using official sources | 263 |
| Official and specialist sources combined | 667 |
| RSSSF historical tables | 219 |
| Sky Sports results | 52 |
| Earlier dataset match only | 5,142 |
| Internal checks only in this register | 3,129 |
| Total | 9,472 |

**1,201 records have independent answer checks. 8,271 still need research.** This is a targeted sample across 83 packs and 140 source URLs. It includes 48 records from the 2,113 added in PR 123. Coverage is weighted towards racing. Do not estimate the error rate of the remaining catalogue from this sample.

## Reproduce locally

Use Node 22.18+ or 24 in the repository root. No database, accounts, downloads or application dependencies are needed for these commands.

```sh
node scripts/build-studio-live.mjs
npm run verify:studio
node scripts/verify-studio.mjs --row 438/3
node scripts/verify-studio.mjs --pending 438
node --experimental-strip-types --test tests/studio-history.test.mjs tests/studio-live.test.mjs
```

Pack and row numbers start at zero. The CSV key is the original fixture or edition. A proof such as 438#1 means the first fact in evidence group 438. The row lookup resolves it to the observed data, source URLs and locator. The previous column records changed answers. The priorMatch column describes the original imported row, even where it was wrong. Omit the pack after --pending to export all open records as JSON lines.

Verified means the observed answer and any comparison value agree with the playable question after the documented rulings. Comparisons themselves do not add records. Research means no qualifying evidence was recorded in this pass. A matched event ID, same-provider detail, old archive flag, plausible score, digest or identical client and server response cannot by itself supply independent evidence. Independence here means comparison with a separately published source outside the listed input feeds. Sources may ultimately share reporting or official timing. The title packs have incomplete upstream provenance. This is not a guarantee of independent underlying collection.

The offline check replays extracted facts. It does not crawl publishers or detect later source revisions. To reproduce the research, open the listed URLs and find the stated event, both teams or driver, edition and statistic. Each group carries its competition title and question kind. The observed values are compact factual transcriptions, with typography and some club names normalised. The dated review and hashes are in the summary. Keep the original commit for comparison when extending the register.

| Group | Fact fields in order |
|---|---|
| Title, holder, host or historical medal | Edition or season end, observed answer |
| Race | Round, venue, published date, winner, starting grid position |
| Score | Date, first team, second team, first score, second score |
| Delegation | Edition, event, delegation |
| Athlete | Edition, event, gold medallist, full Games medal count |
| Quarterback | Date, winning team, score, starter, losing team, score, starter |
| Cricket | Start date, batting team, opposition, first-innings leader, runs |
| Opening goal | Date, teams in order, player, minute, scoring team |

## Rulings and limitations

- [FIVB](https://www.fivb.com/grbic-shares-secrets-of-ultimate-success/) identifies Yugoslavia for Sydney 2000 men's volleyball (358/14). [ISSF](https://www.issf-sports.org/competitions/results?catId=1&compId=85&ei=64&view=rsList&y=1996) records YUG for Atlanta 1996 women's 50 m three-position rifle (438/3). Both imports say Serbia and Montenegro. New play uses the delegation at the Games.
- Title packs 12 and 17 group results by association. [RSSSF](https://www.rsssf.org/tablesw/worldcup.html) and [UEFA](https://www.uefa.com/uefaeuro/history/news/025f-0ff0bba775e3-451a9527dcbf-1000--winning-players/) identify West Germany for three World Cups and two European Championships. The prompt explains the convention and typed answers accept West Germany for those five editions only. Reverse questions retain their original edition keys.
- The 1972–2016 Olympic comparison packs now state their range. For example, Innsbruck hosted women's downhill in two editions across different packs. Within a pack, each repeated hidden-year label is excluded from all new comparisons, including comparisons with third events. Ties stay excluded. A future collision fails the verifier for editorial review.
- F1 uses Formula 1 race winners and STATS F1 starting grids by driver and round, except 2014 where each grid comes from Formula 1. The [2014 series table](https://www.formula1.com/en/results/2014/races) shows 21 October for Russia. The [FIA report](https://www.fia.com/news/hamilton-wins-sochi-hand-mercedes-constructors-title) confirms 12 October. Keep the existing key. Las Vegas in 2023–25 uses the next UTC date after local Saturday. The venue map distinguishes Brazil and São Paulo by era. Spelling variants for Häkkinen, Pérez and Sainz are explicit.
- NFL scores use the league-hosted results table. The Super Bowl starter check also uses FOX's starting quarterbacks, matched to both teams. The first-listed team can lose. The 2025 IPL final report explicitly identifies the first-innings top scorer. UEFA opener checks use the first goal and scoring side, excluding earlier shots. Score comparisons use the sum of both scores.
- Independent evidence does not transfer to adjacent rows, to other competitions with similar names or to the existing Two sources filter. Revisit medal reallocations and unresolved player identities before expanding the verified set.

## Extend and release

Record the publisher, exact HTTPS URL, locator and observed values before reconciling with the catalogue. Use one group per pack. Keep repeated observations in the same group's sources. Review source independence against the input notes. Unknown domains, duplicate matches, incomplete evidence, answer discrepancies and changed baselines stop the check. Add explicit, narrow mappings only after adjudication. The verifier cannot assess the editorial quality of a URL. Review the actual table and the diff before accepting changes. Leave unresolved facts in research. Do not change a position or infer an answer from a missing source.

After reviewing any new facts, update the review date in the verifier, run the build above, then run `node scripts/verify-studio.mjs --write` and rerun the checks. Review the changed register, summary and tests together. The default command only reads. Pack SHA checks guard the original bank. The older audit reads sourceArchives to preserve the input evidence even after an editorial correction.

Edition 1 is private to new Studio duels. Unversioned rooms keep their original answers, queued keys, distractors, explanations and scoring. Existing browser exposure IDs and pair indices stay intact. Future changes to this edition require another version while those rooms may exist. Never rewrite settled records. Test with two authenticated staging accounts before a separately approved release. A rollback to older server code while edition 1 games are open would lose the new semantics for queued questions. Drain those rooms first or retain the edition reader.
