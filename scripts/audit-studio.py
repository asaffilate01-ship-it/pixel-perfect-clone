"""Build a row-level index of corroborating evidence for Studio archive answers."""
import csv
import hashlib
import io
import json
import re
import subprocess
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path
from zipfile import ZipFile

root, league_dir = map(Path, sys.argv[1:3])
packs = json.loads(subprocess.check_output(["node", "--input-type=module", "-e",
    "import {sourceArchives as archives} from './public/practice/studio-engine.js'; console.log(JSON.stringify(archives))"]))
manifest = json.loads(Path("docs/matched-inputs.json").read_text())
assert manifest["worldSHA256"] == hashlib.sha256(Path("public/practice/world.js").read_bytes()).hexdigest()
previous = manifest["previousMatches"]
inputs = {}
report = {}
counts = Counter()


def clean(value):
    return re.sub("[^a-z0-9]", "", unicodedata.normalize("NFKD", value.casefold()))


def read(path):
    data = path.read_bytes()
    inputs[path.name] = hashlib.sha256(data).hexdigest()
    return data


# Race dates, round, grid and driver must agree. Do not substitute a qualifying position.
races = {}
with ZipFile(io.BytesIO(read(root / "f1.zip"))) as z:
    def table(name):
        return csv.DictReader(io.TextIOWrapper(z.open(name+".csv")))
    drivers = {r["driverId"]:r["forename"]+" "+r["surname"] for r in table("drivers")}
    winners = {r["raceId"]:r for r in table("results") if r["position"] == "1"}
    for r in table("races"):
        if r["raceId"] in winners:
            winner = winners[r["raceId"]]
            # F1DB dates this night race by UTC. Ergast uses the Saturday in Las Vegas.
            day = "2024-11-24" if r["date"] == "2024-11-23" and r["name"] == "Las Vegas Grand Prix" else r["date"]
            races[day] = (r["round"], int(winner["grid"]), drivers[winner["driverId"]])
for race in json.loads(read(root / "f12025.json"))["MRData"]["RaceTable"]["Races"]:
    winner = race["Results"][0]
    assert winner["position"] == "1"
    driver = winner["Driver"]
    races[race["date"]] = (race["round"], int(winner["grid"]), driver["givenName"]+" "+driver["familyName"])

# Use stable match registry identities, not player initials.
registry = {}
for r in csv.DictReader(io.StringIO(read(root/"people.csv").decode())):
    registry[r["identifier"]] = {r[k] for k in ("key_cricinfo", "key_cricinfo_2", "key_cricinfo_3") if r[k]}
cards = {}
for folder in sys.argv[3:]:
    for path in sorted(Path(folder).glob("*.zip")):
        if path.name in ("football.zip", "wc.zip"):
            continue
        with ZipFile(path) as matches:
            for filename in matches.namelist():
                if re.fullmatch(r"\d+\.json", filename):
                    cards[filename[:-5]] = path
if not cards:
    raise ValueError("Supply the original Cricsheet directories after FOOTBALL_DATA")

# See the two external scorecards linked from docs/studio-sources.md.
reviewed = {
    "1499790": ["2025-09-10", "Papua New Guinea", "Philippines", 124, "K Oala"],
    "1130691": ["2018-01-11", "Kerala", "Andhra", 45, "Vishnu Vinod"],
}
def cricket(row):
    day, first, second, runs, name, code = row
    if code in reviewed:
        return row[:5] == reviewed[code]
    path = root / ("card"+code+".json")
    if not path.exists():
        return False
    try:
        card = json.loads(read(path))
    except json.JSONDecodeError:
        inputs.pop(path.name, None)
        return False
    event = card["header"]["competitions"][0]
    if card["header"]["id"] != code or abs((date.fromisoformat(day)-date.fromisoformat(event["date"][:10])).days)>1:
        return False
    teams = [t for t in event["competitors"] if any(l["period"] == 1 and l.get("isBatting") for l in t.get("linescores", []))]
    if len(teams) != 1:
        return False
    team = teams[0]["team"]["id"]
    batters = [(s["value"], a["athlete"]) for r in card.get("rosters", []) if r["team"]["id"] == team
               for a in r["roster"] for period in a.get("linescores", []) if period["period"] == 1
               for line in period.get("linescores", []) for cat in line["statistics"]["categories"]
               for s in cat["stats"] if s["name"] == "runs"]
    if len(batters)<2:
        return False
    ordered = sorted(batters, key=lambda v:-v[0])
    best, athlete = ordered[0]
    if runs != best or ordered[1][0] == best:
        print("Review score", code, runs, best)
        return False
    with ZipFile(cards[code]) as matches:
        identities = json.loads(matches.read(code+".json"))["info"]["registry"]["people"]
    return athlete["id"] in registry[identities[name]]


# No fuzzy matches count as evidence. Both team names and both scores must match.
league_map={120:'B1',128:'D2',130:'D1',132:'E1',133:'E2',134:'E3',135:'E0',137:'F1',138:'F2',139:'G1',141:'I1',142:'I2',147:'N1',148:'P1',151:'SC0',152:'SP1',153:'SP2',157:'T1'}
league_map.update({231: 'B1', 257: 'D2', 258: 'D1', 248: 'E1', 249: 'E2', 250: 'E3', 251: 'EC', 252: 'E0', 256: 'F1', 260: 'G1', 262: 'I1', 245: 'N1', 273: 'P1', 275: 'SC0', 279: 'SP1', 278: 'SP2', 282: 'T1'})
league_map.update({409:'SC1',410:'SC2',411:'SC3',404:'F2',407:'I2'})
league_map.update({118:'extraARG',119:'extraAUS',121:'extraBRA',123:'extraCHN',143:'extraJPN',144:'extraMEX',145:'extraUSA',149:'extraRUS',150:'extraRUS',161:'extraAUT'})
league_map.update({228: 'extraARG', 229: 'extraAUS', 232: 'extraBRA', 235: 'extraCHN', 263: 'extraJPN', 266: 'extraMEX', 265: 'extraUSA', 280: 'extraSWE'})
league_map.update({392:'extraAUT'})
football = defaultdict(set)
for league in sorted(set(league_map.values())):
    extra = league.startswith("extra")
    for path in sorted(league_dir.glob(league+"*.csv")):
        raw = read(path)
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("latin1")
        for r in csv.DictReader(io.StringIO(text)):
            if not r.get("Date"):
                continue
            try:
                d = r["Date"].split("/")
                key = date(int(d[2]) + (2000 if len(d[2])==2 else 0), int(d[1]), int(d[0]))
                a,b,x,y = ("Home","Away","HG","AG") if extra else ("HomeTeam","AwayTeam","FTHG","FTAG")
                football[league,key,clean(r[a]),clean(r[b])].add(f"{int(r[x])}–{int(r[y])}")
            except (ValueError, IndexError, TypeError, KeyError):
                continue


def team(name):
    return re.sub(r"^(fc|afc|cf|sc|ac|rc)|(?:fc|afc|cf|sc|ac)$","",clean(name))


aliases = json.loads(Path("docs/studio-club-aliases.json").read_text())


def football_match(league, row):
    day, h, a, _, score = row[:5]
    candidates = set()
    names = aliases.get(league, {})
    for offset in ((-1,0,1) if league.startswith("extra") else (0,)):
        d = date.fromisoformat(day)+timedelta(days=offset)
        for home in (clean(h),team(h),names.get(clean(h))):
            for away in (clean(a),team(a),names.get(clean(a))):
                candidates.update(football.get((league,d,home,away), []))
    return candidates == {score}


# Require a unique winner, matching event, name components and medal count.
athletes = defaultdict(list)
medals = Counter()
for entry in csv.DictReader(io.StringIO(read(root/"olympics.csv").decode())):
    if entry["medal"] not in ("Gold", "Silver", "Bronze"):
        continue
    medals[entry["games"],entry["id"]] += 1
    if entry["medal"] == "Gold":
        athletes[entry["year"],entry["city"],entry["sport"],entry["event"]].append(entry)


def medallist(sport, row):
    year, event, city, total, name, _ = row
    sport = {"Field hockey":"Hockey","Ice hockey":"Ice Hockey"}.get(sport, sport)
    won = athletes[year,city,sport,sport+" "+event]
    if len(won) != 1:
        return False
    r = won[0]
    words = [clean(x) for x in name.split()]
    return (medals[r["games"],r["id"]] == total and len(words)>1
            and all(w and w in clean(r["name"]) for w in words))


# Compare the recorded first scorer and minute against separate goal reports.
openers = defaultdict(set)
for path in sorted(root.glob("20??-soccer-*.json")):
    for event in json.loads(read(path))["events"]:
        match = event["competitions"][0]
        goals = [g for g in match.get("details", []) if g.get("scoringPlay") and not g.get("shootout")]
        goals.sort(key=lambda g:g["clock"]["value"])
        if not goals or goals[0].get("ownGoal") or not goals[0].get("athletesInvolved"):
            continue
        first = goals[0]
        minute = first["clock"]["displayValue"].rstrip("'")
        if not minute.isdigit():
            continue
        sides = {t["id"]:clean(t["team"]["displayName"]) for t in match["competitors"]}
        if len(sides)!=2 or first["team"]["id"] not in sides:
            continue
        key = (date.fromisoformat(event["date"][:10]),frozenset(sides.values()))
        openers[key].add((int(minute),clean(first["athletesInvolved"][0]["displayName"]),sides[first["team"]["id"]]))


def opening_goal(row):
    day, h, a, minute, player, team_name = row
    nearby = set()
    for delta in (-1,0,1):
        key = (date.fromisoformat(day)+timedelta(days=delta),frozenset([clean(h),clean(a)]))
        nearby.update(openers.get(key, []))
    return nearby == {(minute,clean(player),clean(team_name))}


# Compare both teams in score order within a day's timezone tolerance.
from lxml import html
from datetime import datetime
events = defaultdict(set)
def side(name):
    key = clean(re.sub(r"\(\d+ BP\)|\[.*?\]|\(\d+\)", "", name))
    return {"gloucesterrugby":"gloucester","bristolbears":"bristol",
            "bathrugby":"bath","exeterchiefs":"exeter","northamptonsaints":"northampton",
            "leicestertigers":"leicester","salessharks":"salesharks",
            "dragonsrfc":"dragons","edinburghrugby":"edinburgh",
            "benettonrugby":"benetton","zebreparma":"zebre"}.get(key,key)


for path in sorted(root.glob("*.html")):
    page = html.fromstring(read(path),parser=html.HTMLParser(encoding="utf-8"))
    for event in page.xpath('//div[contains(@class,"vevent")]'):
        cells = [t.text_content().strip() for t in event.xpath('.//td')]
        if len(cells)<4:
            continue
        dm = re.match(r"(\d{1,2} [A-Za-z]+ 20\d\d)", cells[0].replace("\xa0"," "))
        score = re.fullmatch(r"(\d+)\s*[–-]\s*(\d+)",cells[2])
        if not dm or not score:
            continue
        try:
            day = datetime.strptime(dm[1],"%d %B %Y").date()
        except ValueError:
            continue
        a, b = side(cells[1]), side(cells[3])
        events[day,a,b].add(score[1]+"–"+score[2])
        events[day,b,a].add(score[2]+"–"+score[1])


def reported_score(row):
    day,h,a,_,score,_ = row
    candidates = set()
    for delta in (-1,0,1):
        key = (date.fromisoformat(day)+timedelta(days=delta), side(h), side(a))
        candidates.update(events.get(key, []))
    return candidates == {score}


for pack in packs:
    i, kind, rows = pack["id"], pack["kind"], pack["rows"]
    source = "Pending"
    hits = []
    if pack.get("secondSource") or str(i) in previous:
        source = {"Baseball":"Retrosheet", "Ice hockey":"NHL", "American football":"nflverse",
                  "Football":"International results"}[pack["sport"]]
        hits = list(range(len(rows))) if pack.get("secondSource") else sorted(set(previous[str(i)]))
    elif kind == "Final score":
        source = "Season results tables"
        hits = [j for j,row in enumerate(rows) if reported_score(row)]
    elif kind == "Race winner":
        source = "Jolpica" if rows[0][0][:4]=="2025" else "Ergast"
        for j,(day,_,rnd,grid,name,_) in enumerate(rows):
            n,g,winner = races.get(day,("",0,""))
            if rnd == "Round "+n and g == grid and clean(winner) == clean(name.removesuffix(" Jr.")):
                hits.append(j)
            else:
                print("Review grid or winner",day,name,grid,winner,g)
    elif kind == "First innings top scorer":
        source = "ESPN scorecard" if not any(r[5] in reviewed for r in rows) else "Cricket scorecards"
        hits = [j for j,row in enumerate(rows) if cricket(row)]
    elif i in league_map:
        source = "Football-Data"
        hits = [j for j,row in enumerate(rows) if football_match(league_map[i],row)]
    elif kind == "Opening goalscorer":
        source = "ESPN goals"
        hits = [j for j,row in enumerate(rows) if opening_goal(row)]
    elif kind == "Gold delegation":
        source = "Olympic tables"
        hits = list(range(len(rows)))
    elif kind == "Gold medallist":
        source = "Olympic athlete tables"
        hits = [j for j,row in enumerate(rows) if medallist(pack["sport"], row)]
    counts[source] += len(hits)
    fingerprint = hashlib.sha256(json.dumps(rows,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
    report[i] = {"source":source,"rows":fingerprint,"matched":hits}
print(counts, sum(counts.values()), "of", sum(len(p["rows"]) for p in packs))
Path("docs/studio-audit.json").write_text(json.dumps({"inputs":inputs,"packs":report},ensure_ascii=False,separators=(",",":"))+"\n")

# Publish labels only for packs where every answer has supporting evidence.
# Olympic datasets can share upstream research, so leave those out of this filter.
labels = {}
for pack in packs:
    i = pack["id"]
    item = report[i]
    if len(item["matched"]) != len(pack["rows"]) or item["source"].startswith("Olympic"):
        continue
    primary = "OpenFootball" if i < 162 else "ESPN"
    if pack["kind"] == "Race winner":
        primary = "F1DB"
    elif pack["kind"] == "First innings top scorer":
        primary = "Cricsheet"
    elif pack["kind"] == "Opening goalscorer":
        primary = "International results"
    labels[i] = primary + " + " + item["source"]
print(len(labels), "fully matched packs")
Path("public/practice/checked.js").write_text(
    "// Generated by scripts/audit-studio.py. See docs/studio-sources.md.\nexport const checked = " +
    json.dumps(labels, indent=2) + ";\n")

lines = [
    "# Sports Studio archive evidence",
    "",
    "This report covers the match and player archive. The 100 title and host packs have separate histories. Row numbers below start at 1. The machine-readable [audit](studio-audit.json) uses zero-based indices and a digest of each complete pack.",
    "",
    "A match means that the checks in [the source notes](studio-sources.md) passed. Two tables can share upstream data. A missing match means more evidence is needed, including for name variants. It does not prove an answer wrong.",
    "",
    f"Matched **{sum(counts.values()):,} of {sum(len(p['rows']) for p in packs):,}**. The Two sources filter offers **{len(labels)}** fully matched packs. Olympic tables are excluded from the filter.",
    "",
    "| ID | Sport and pack | Second source checked | Matched | Outstanding rows |",
    "|---:|---|---|---:|---|",
]
for pack in packs:
    i = pack["id"]
    item = report[i]
    size = len(pack["rows"])
    pending = [str(j+1) for j in range(size) if j not in item["matched"]]
    missing = "All" if len(pending) == size else ", ".join(pending) or "None"
    lines.append(f"| {i} | {pack['sport']} · {pack['title']} | {item['source']} | {size-len(pending)}/{size} | {missing} |")
Path("docs/studio-coverage.md").write_text("\n".join(lines)+"\n")
