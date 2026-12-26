// No network or production credentials. Compare independent observations to
// what a new room and offline practice actually use, never to a source count.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { liveData } from "../src/lib/liveData.server.ts";
import { review } from "../src/lib/studioReview.server.ts";
import { drawStudio } from "../src/lib/studioRounds.server.ts";
import {
  archives,
  sourceArchives,
  packs,
  fixture,
  studioReview,
  displayFixture,
} from "../public/practice/studio-engine.js";
const dir = new URL("../docs/studio-history/", import.meta.url);
const read = (file) => readFileSync(new URL(file, dir), "utf8");
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const prior = JSON.parse(read("../studio-audit.json")).packs;
export const observations = JSON.parse(read("evidence.json"));
const aliases = JSON.parse(read("aliases.json"));
const sites = new Set([
  "ausopen.com",
  "www.olympics.com",
  "stillmed.olympics.com",
  "www.ecb.co.uk",
  "www.commonwealthsport.com",
  "www.premierleague.com",
  "www.statsf1.com",
  "www.fia.com",
  "www.mlb.com",
  "www.wnba.com",
  "www.uefa.com",
  "www.iplt20.com",
  "www.nhl.com",
  "static.www.nfl.com",
  "www.foxsports.com",
  "www.issf-sports.org",
  "www.rsssf.org",
  "www.skysports.com",
  "www.nba.com",
  "www.fivb.com",
  "www.formula1.com",
]);
const grandPrix = {
  Canada: "Canadian",
  Mexico: "Mexican",
  France: "French",
  "Great Britain": "British",
  Germany: "German",
  Hungary: "Hungarian",
  Belgium: "Belgian",
  Italy: "Italian",
  Portugal: "Portuguese",
  Spain: "Spanish",
  Japan: "Japanese",
  Australia: "Australian",
  "South Africa": "South African",
  Europe: "European",
  Argentina: "Argentine",
  Austria: "Austrian",
  Malaysia: "Malaysian",
  China: "Chinese",
  Turkey: "Turkish",
  "South Korea": "Korean",
  India: "Indian",
  Russia: "Russian",
  Styria: "Styrian",
  Tuscany: "Tuscan",
  "Emilia-Romagna": "Emilia Romagna",
  Netherlands: "Dutch",
  "Saudi Arabia": "Saudi Arabian",
};
const clubs = {
  NE: "New England Patriots",
  PHI: "Philadelphia Eagles",
  SEA: "Seattle Seahawks",
  PIT: "Pittsburgh Steelers",
  IND: "Indianapolis Colts",
  CHI: "Chicago Bears",
  NYG: "New York Giants",
  ARI: "Arizona Cardinals",
  NO: "New Orleans Saints",
  GB: "Green Bay Packers",
  BAL: "Baltimore Ravens",
  SF: "San Francisco 49ers",
  DEN: "Denver Broncos",
  CAR: "Carolina Panthers",
  ATL: "Atlanta Falcons",
  LA: "Los Angeles Rams",
  KC: "Kansas City Chiefs",
  TB: "Tampa Bay Buccaneers",
  CIN: "Cincinnati Bengals",
};
const unique = (list, key) => {
  assert.equal(list.length, 1, "Missing or ambiguous fixture: " + key);
  return list[0];
};
function resolve(group, fact, rows) {
  const { pack, kind } = group;
  const [a, b, c, d, e, f, h] = fact;
  const find = (fn) =>
    unique(
      rows.map((r, i) => (fn(r, i) ? i : -1)).filter((i) => i !== -1),
      pack + "/" + fact.join(" "),
    );
  if (pack < 100) {
    assert.equal(fact.length, 2);
    const alias = review.periodNames[pack + "/" + a];
    if (alias) assert.equal(b, alias);
    return [
      find((r) => r[0] === a),
      alias ? "Germany" : (aliases[pack]?.[b] ?? b),
      0,
    ];
  }
  if (kind === "Race winner") {
    assert.equal(fact.length, 5);
    const year = Number(c.slice(0, 4));
    assert.equal(year, pack + 1688);
    assert.equal(
      group.sources[0],
      "https://www.formula1.com/en/results/" + year + "/races",
    );
    if (year === 2014) {
      assert.equal(group.sources.length, 21);
      assert.ok(group.sources[a].endsWith("/starting-grid"));
      assert.ok(group.sources[20].startsWith("https://www.fia.com/"));
    } else
      assert.equal(
        group.sources[1],
        "https://www.statsf1.com/en/" + year + "/grille.aspx",
      );
    const gp =
      b === "Brazil"
        ? year >= 2021
          ? "São Paulo"
          : "Brazilian"
        : (grandPrix[b] ?? b);
    let day = c;
    if (b === "Las Vegas" && year >= 2023 && year <= 2025)
      day = new Date(Date.parse(c) + 86400000).toISOString().slice(0, 10);
    if (c === "2014-10-21" && b === "Russia" && a === 16) day = "2014-10-12";
    const winner =
      {
        "Mika Hakkinen": "Mika Häkkinen",
        "Sergio Perez": "Sergio Pérez",
        "Carlos Sainz": "Carlos Sainz Jr.",
      }[d] ?? d;
    return [
      find((r) => r[0] === gp + " Grand Prix · Round " + a + " · " + day),
      winner,
      e,
    ];
  }
  if (kind === "Gold medallist") {
    assert.equal(fact.length, 4);
    return [find((r) => r[0].endsWith(" " + a + " · " + b)), c, d];
  }
  if (kind === "Opening goalscorer") {
    assert.equal(fact.length, 6);
    const i = find((r) => r[0] === b + " v " + c + " · " + a);
    assert.equal(archives[pack - 100].rows[i][5], f);
    return [i, d, e];
  }
  if (kind === "Gold delegation") {
    assert.equal(fact.length, 3);
    return [find((r) => r[0].endsWith(" " + a + " · " + b)), c, Number(a)];
  }
  if (kind === "Starting QB for the first team") {
    assert.equal(fact.length, 7);
    assert.equal(group.sources.length, 2);
    const pos = find((_, i) => {
      const [date, x, y] = archives[pack - 100].rows[i];
      return (
        date === a &&
        ((clubs[x] === b && clubs[y] === e) ||
          (clubs[x] === e && clubs[y] === b))
      );
    });
    return clubs[archives[pack - 100].rows[pos][1]] === b
      ? [pos, d, c]
      : [pos, h, f];
  }
  assert.equal(fact.length, 5);
  const i = find((r) => r[0] === b + " v " + c + " · " + a);
  if (kind === "First innings top scorer")
    return [i, d === "Virat Kohli" ? "V Kohli" : d, e];
  assert.ok(["Final score", "90-minute score"].includes(kind));
  assert.ok(Number.isInteger(d) && Number.isInteger(e) && d >= 0 && e >= 0);
  return [i, d + "–" + e, d + e];
}
export function collect(groups = observations) {
  assert.equal(
    hash(liveData.slice(0, 454)),
    "cfa89223bba4c377245d39d91fe8d90d5c451c2a2f45b0bfc75941380af762d4",
    "PR 123 mapping changed",
  );
  assert.equal(
    hash(liveData),
    "b25da58eec5406c7f2e0afbba82427e604491f36de7cff5c019b432c2682b55c",
    "Review later packs separately",
  );
  assert.deepEqual(review, studioReview);
  const all = [...packs, ...archives],
    index = new Map();
  for (const p of all.slice(0, 454)) {
    const [title, kind, base] = liveData[p.id];
    assert.equal(title, p.sport + " · " + p.title);
    assert.equal(p.kind, kind);
    if (p.rows)
      assert.equal(hash(sourceArchives[p.id - 100].rows), prior[p.id].rows);
    const rows = p.rows
      ? p.rows.map((r) => [fixture(r), r[4], r[3]])
      : p.years.map((y) => [y, p.results[y], 0]);
    assert.equal(base.length, rows.length);
    assert.equal(new Set(rows.map((r) => r[0])).size, rows.length);
    assert.equal(
      new Set(rows.map((r) => displayFixture(kind, r[0]))).size,
      rows.length,
      "Ambiguous comparison: " + title,
    );
    index.set(p.id, rows);
  }
  const checked = new Map(),
    usedPacks = new Set();
  for (const group of groups) {
    const { pack, title, kind, sources, locate, facts } = group;
    assert.ok(
      index.has(pack) && facts.length && locate.trim() && sources.length,
      "Incomplete evidence",
    );
    assert.deepEqual([title, kind], liveData[pack].slice(0, 2));
    assert.ok(!usedPacks.has(pack), "Duplicate evidence group");
    usedPacks.add(pack);
    assert.equal(new Set(sources).size, sources.length);
    if (kind === "Opening goalscorer")
      assert.equal(sources.length, facts.length);
    for (const link of sources) {
      const url = new URL(link);
      assert.ok(
        url.protocol === "https:" &&
          !url.username &&
          !url.password &&
          sites.has(url.host) &&
          url.pathname !== "/",
        "Unreviewed source",
      );
    }
    const rows = index.get(pack);
    for (const [n, fact] of facts.entries()) {
      const [i, name, stat] = resolve(group, fact, rows);
      const id = pack + "/" + i;
      assert.ok(!checked.has(id), "Duplicate evidence: " + id);
      assert.deepEqual(
        rows[i].slice(1),
        [name, stat],
        "Answer or comparison mismatch " + id + " " + rows[i][0],
      );
      const host = new URL(sources[0]).hostname;
      const type =
        pack === 166 || (kind === "Race winner" && pack !== 326)
          ? "mixed"
          : host === "www.rsssf.org"
            ? "historical archive"
            : host === "www.skysports.com"
              ? "sports reporting"
              : "official";
      checked.set(id, {
        type,
        ref: pack + "#" + (n + 1),
        fact,
        sources,
        locate,
      });
    }
  }
  const out = [];
  for (const [pack, rows] of index) {
    const [title, kind, base] = liveData[pack];
    for (const [i, [key, answer, stat]] of rows.entries()) {
      const id = pack + "/" + i,
        proof = checked.get(id);
      assert.equal(key, base[i][0]);
      assert.equal(stat, base[i][2]);
      const changed = base[i][1] !== answer;
      if (changed || review.periodNames[pack + "/" + key])
        assert.ok(proof, "Unsourced ruling " + id);
      const room = {
        game: "sprint",
        studioEdition: 1,
        upcoming: [pack + "/" + key],
      };
      const q = drawStudio(room);
      assert.equal(room.privateResult.answer, answer);
      assert.equal(q.choices.filter((x) => x === answer).length, 1);
      const earlier = prior[pack];
      out.push({
        pack,
        row: i,
        title,
        kind,
        key,
        answer,
        stat: pack < 100 ? null : stat,
        status: proof ? "verified" : "research",
        authority: proof?.type ?? "",
        proof: proof?.ref ?? "",
        previous: changed ? base[i][1] : "",
        priorMatch: earlier?.matched.includes(i) ? earlier.source : "",
        source: proof?.sources ?? [],
        locator: proof?.locate ?? "",
        observation: proof?.fact ?? null,
      });
    }
  }
  assert.equal(out.length, 9472);
  return out;
}
function register(rows) {
  const columns = [
    "pack",
    "row",
    "title",
    "kind",
    "key",
    "answer",
    "stat",
    "status",
    "authority",
    "proof",
    "previous",
    "priorMatch",
  ];
  const cell = (s) => '"' + String(s ?? "").replaceAll('"', '""') + '"';
  return (
    columns.join(",") +
    "\n" +
    rows.map((row) => columns.map((c) => cell(row[c])).join(",")).join("\n") +
    "\n"
  );
}
export function verify(write = false) {
  const rows = collect();
  const verified = rows.filter((r) => r.proof);
  const summary = {
    baseline: "9026f14d6849c986d3391b0af58c3263221afca9",
    main: "38a397747c54b0111423632837bb6d171e41ad31",
    reviewedOn: "2026-12-26",
    rows: rows.length,
    verified: verified.length,
    authorities: Object.fromEntries(
      ["official", "mixed", "historical archive", "sports reporting"].map(
        (t) => [t, verified.filter((r) => r.authority === t).length],
      ),
    ),
    corrected: rows
      .filter((r) => r.previous)
      .map((r) => [r.pack, r.row, r.previous, r.answer]),
    research: rows.length - verified.length,
    priorMatchOnly: rows.filter((r) => !r.proof && r.priorMatch).length,
    consistencyOnly: rows.filter((r) => !r.proof && !r.priorMatch).length,
    laterRowsExcluded: liveData.slice(454).reduce((n, p) => n + p[2].length, 0),
    observationsSHA256: hash(observations),
    aliasesSHA256: hash(aliases),
    registerSHA256: hash(rows),
  };
  for (const [file, data] of [
    ["summary.json", JSON.stringify(summary, null, 2) + "\n"],
    ["register.csv", register(rows)],
  ]) {
    if (write) writeFileSync(new URL(file, dir), data);
    else assert.ok(read(file) === data, "Stale " + file);
  }
  return { rows, summary };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [mode, query] = process.argv.slice(2);
  assert.ok([undefined, "--write", "--row", "--pending"].includes(mode));
  const { rows, summary } = verify(mode === "--write");
  if (mode === "--row")
    console.log(
      JSON.stringify(
        unique(
          rows.filter((r) => r.pack + "/" + r.row === query),
          query,
        ),
        null,
        2,
      ),
    );
  else if (mode === "--pending")
    for (const row of rows.filter(
      (r) => !r.proof && (!query || String(r.pack) === query),
    ))
      console.log(JSON.stringify(row));
  else console.log(JSON.stringify(summary, null, 2));
}
