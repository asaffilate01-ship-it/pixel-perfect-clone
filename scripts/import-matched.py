"""Append scoreboards only after joining a different provider's match record."""
import csv
import hashlib
import io
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path
from zipfile import ZipFile
from zoneinfo import ZoneInfo

root = Path(sys.argv[1])
sources = {}
scores = defaultdict(set)
packs = []
matched = {}
practice = Path("public/practice")


def read(path):
    data = path.read_bytes()
    sources[path.name] = hashlib.sha256(data).hexdigest()
    return data


def norm(name):
    folded = unicodedata.normalize("NFKD", name.casefold())
    key = re.sub("[^a-z0-9]", "", folded)
    return {
        "kyrgyzrepublic": "kyrgyzstan", "congodr": "drcongo",
        "stlucia": "saintlucia", "stvincentandthegrenadines": "saintvincentandthegrenadines",
        "turkiye": "turkey", "korearepublic": "southkorea", "czechia": "czechrepublic",
        "republicofireland": "ireland", "ivorycoast": "cotedivoire", "usa": "unitedstates", "chinesetaipei": "taiwan",
    }.get(key, key)


def add(league, date, home, away, x, y):
    scores[league, date, home, away].add((int(x), int(y)))


for league, filename in [("men", "international_results.zip"), ("women", "womens-international-results.zip")]:
    with ZipFile(io.BytesIO(read(root / filename))) as archive:
        name = next(n for n in archive.namelist() if n.endswith("/results.csv"))
        for row in csv.DictReader(io.TextIOWrapper(archive.open(name))):
            if row["date"] < "2006" or not row["home_score"].isdigit():
                continue
            add(league, row["date"], norm(row["home_team"]), norm(row["away_team"]),
                row["home_score"], row["away_score"])

for row in csv.DictReader(io.StringIO(read(root / "games.csv").decode())):
    if row["home_score"] and row["espn"]:
        add("NFL", row["gameday"], row["espn"], row["away_team"], row["home_score"], row["away_score"])

for path in sorted(root.glob("gl????.zip")):
    with ZipFile(io.BytesIO(read(path))) as archive:
        for name in archive.namelist():
            if name.lower() != path.stem + ".txt":
                continue
            for r in csv.reader(io.TextIOWrapper(archive.open(name), encoding="latin1")):
                if r[1] == "0":
                    add("MLB", datetime.strptime(r[0], "%Y%m%d").date().isoformat(), r[6], r[3], r[10], r[9])

for path in sorted(root.glob("[A-Z][A-Z][A-Z]202?.json")):
    for g in json.loads(read(path))["games"]:
        if g["gameType"] in (2, 3) and g["gameState"] in ("OFF", "FINAL"):
            h, a = g["homeTeam"], g["awayTeam"]
            add("NHL", g["gameDate"], h["abbrev"], a["abbrev"], h["score"], a["score"])

aliases = {
    "MLB": {"STL":"SLN", "CHW":"CHA", "CHC":"CHN", "KC":"KCA", "LAD":"LAN", "LAA":"ANA",
            "NYM":"NYN", "NYY":"NYA", "SD":"SDN", "SF":"SFN", "TB":"TBA",
            "WSH":"WAS", "ATH":"OAK", "AZ":"ARI"},
    "NHL": {"SJ":"SJS", "NJ":"NJD", "TB":"TBL", "LA":"LAK", "UTAH":"UTA"},
    "NFL": {"WSH":"WAS", "LAR":"LA","OAK":"LV","SD":"LAC"},
}


def agrees(league, date, home, away, x, y, event):
    if league in ("men", "women"):
        h, a = norm(home["displayName"]), norm(away["displayName"])
        possible = []
        for delta in (-1, 0, 1):
            day = (date + timedelta(days=delta)).isoformat()
            possible.extend(scores.get((league, day, h, a), []))
            possible.extend((v, u) for u, v in scores.get((league, day, a, h), []))
        return possible == [(x, y)]
    def code(team):
        return aliases[league].get(team["abbreviation"], team["abbreviation"])
    key = (league, date.isoformat(), event if league == "NFL" else code(home), code(away))
    return scores.get(key) == {(x, y)}


def load(name):
    return json.loads((practice / (name + ".js")).read_text().split("export const "+name+" = ")[1].strip(";\n"))


world = load("world")[:252]
assert len(world) == 252
existing = load("records") + load("players") + world
old = {str(r[5]): (i, j, r) for i, p in enumerate(existing, 100) if len(p)>3
       and p[3] in ("90-minute score", "Final score") for j, r in enumerate(p[2])}
prior = {(r[0], norm(r[1]), norm(r[2])) for p in existing for r in p[2]}
sports = {"soccer":"Football", "baseball":"Baseball", "hockey":"Ice hockey", "football":"American football"}
for path in sorted(root.glob("20??-*-*.json")):
    year, code, slug = path.stem.split("-", 2)
    data = json.loads(read(path))
    if not data.get("events"):
        continue
    title = data["leagues"][0]["name"] if code == "soccer" else slug.upper()
    league = title
    if code == "soccer":
        league = "women" if slug in {"fifa.wwc", "uefa.weuro", "caf.w.nations", "conmebol.america.femenina", "concacaf.w.gold.cup", "afc.w.asian.cup"} else "men"
    rows = []
    counts = Counter()
    for event in data["events"]:
        status = event["status"]["type"]
        if not status["completed"] or status["detail"] not in ("FT", "Final", "Final/OT", "Final/2OT"):
            continue
        if code != "soccer" and event["season"]["type"] not in (2, 3):
            continue
        zone = "UTC" if code == "soccer" else "America/New_York"
        date = datetime.fromisoformat(event["date"].replace("Z", "+00:00")).astimezone(ZoneInfo(zone)).date()
        if str(date.year) != year:
            continue
        teams = {t["homeAway"]: t for t in event["competitions"][0]["competitors"]}
        home, away = teams["home"], teams["away"]
        h, a = home["team"], away["team"]
        key = (date.isoformat(), norm(h["displayName"]), norm(a["displayName"]))
        counts[key] += 1
        x, y = int(home["score"]), int(away["score"])
        eid = event["id"]
        if not agrees(league, date, h, a, x, y, eid):
            continue
        row = [date.isoformat(), h["displayName"], a["displayName"], x+y, f"{x}–{y}", eid]
        if eid in old:
            i, j, original = old[eid]
            if original == row:
                matched.setdefault(i, []).append(j)
            continue
        if key not in prior and (key[0],key[2],key[1]) not in prior:
            rows.append((key, row))
    rows = sorted(r for k,r in rows if counts[k] == 1)
    n = min(32, len(rows))
    if n < 10:
        continue
    sample = [rows[round(i*(len(rows)-1)/(n-1))] for i in range(n)]
    if len({r[3] for r in sample}) < 2 or len({r[4] for r in sample}) < 4:
        continue
    label = title+" · "+year
    if any(p[1] == label for p in existing):
        label += " · Set 2"
    assert not re.search("[<>]", str(sample)+label)
    second = {"baseball":"Retrosheet", "football":"nflverse", "hockey":"NHL", "soccer":"International results"}
    packs.append([sports[code], label, sample, "90-minute score" if code == "soccer" else "Final score", second[code]])
    prior.update((r[0], norm(r[1]), norm(r[2])) for r in sample)

print(len(packs), sum(len(p[2]) for p in packs), Counter(p[0] for p in packs))
print({i: len(v) for i,v in matched.items()})
(practice/"world.js").write_text("// Sources and attribution in docs/studio-sources.md\nexport const world = [\n"+
    ",\n".join(json.dumps(p, ensure_ascii=False, separators=(",",":")) for p in world+packs)+"\n];\n")
Path("docs/matched-inputs.json").write_text(json.dumps({"sources":sources,"previousMatches":matched,"worldSHA256":hashlib.sha256((practice/"world.js").read_bytes()).hexdigest()},indent=2)+"\n")
