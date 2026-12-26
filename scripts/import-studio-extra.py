"""Append sampled player records without moving any of the original 162 IDs."""
import csv, hashlib, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
from zipfile import ZipFile

folder = Path(sys.argv[1])
sources, groups = {}, defaultdict(list)

def source(file):
    path = folder/file
    sources[file] = hashlib.sha256(path.read_bytes()).hexdigest()
    return path

codes = dict(bpl='Bangladesh Premier League', ctc='South African T20 Challenge',
             frb='FairBreak Invitational', hnd='The Hundred', ilt='International League T20',
             lpl='Lanka Premier League', mlc='Major League Cricket', msl='Mzansi Super League',
             npl='Nepal Premier League', sat='SA20', sma='Syed Mushtaq Ali Trophy',
             ssm='Super Smash', wtb='Vitality Blast Women', wtc='Women’s T20 Challenge')
for code,title in codes.items():
    with ZipFile(source(code+'.zip')) as z:
        for file in sorted(z.namelist()):
            if not file.endswith('.json'): continue
            obj=json.loads(z.read(file))
            info=obj['info']
            date=info['dates'][0]
            if date>='2026' or not obj.get('innings'): continue
            inn=obj['innings'][0]
            runs=Counter()
            for over in inn.get('overs',[]):
                for d in over['deliveries']:
                    runs[d['batter']]+=d['runs']['batter']
            top=runs.most_common(2)
            if len(top)<2 or top[0][1]==top[1][1]: continue
            a=inn['team']
            b=next(t for t in info['teams'] if t!=a)
            name,n=top[0]
            league=title
            if code in ('hnd','ssm'):
                league+= ' · Women' if info['gender']=='female' else ' · Men'
            groups['Cricket',league].append([date,a,b,n,name,file[:-5]])

with source('games.csv').open() as f:
    for r in csv.DictReader(f):
        if not '2005'<=r['gameday']<'2026' or not r['total']: continue
        assert int(r['away_score'])+int(r['home_score'])==int(r['total'])
        if not r['away_qb_name']: continue
        stage={'REG':'Regular season','WC':'Wild card','DIV':'Divisional round',
               'CON':'Conference championships','SB':'Super Bowl'}[r['game_type']]
        groups['American football','NFL · '+stage].append(
            [r['gameday'],r['away_team'],r['home_team'],int(r['away_score']),r['away_qb_name'],r['game_id']])

# One gold medallist per event. Skip relays, team events and shared golds.
medals=Counter()
golds=defaultdict(list)
with source('olympics.csv').open() as f:
    for r in csv.DictReader(f):
        if r['year']<'1972' or r['medal'] not in ('Gold','Silver','Bronze'): continue
        medals[r['games'],r['id']]+=1
        if r['medal']=='Gold': golds[r['games'],r['event']].append(r)
# Require agreement with a second results table including the athlete's medal total.
def norm(s):
    return re.sub('[^a-z0-9]', '', s.lower())
other=defaultdict(list)
counts=Counter()
with source('results.csv').open() as f:
    for r in csv.DictReader(f):
        if not r['medal'] or not r['event'].endswith(' (Olympic)'): continue
        year=r['year'][:4]
        counts[year,r['athlete_id']]+=1
        if r['medal']!='Gold': continue
        event,_,gender=r['event'].removesuffix(' (Olympic)').rpartition(', ')
        sport=r['discipline'].split(' (')[0]
        other[year,norm(sport),norm(gender+"'s "+event)].append(r)
for rows in golds.values():
    if len(rows)!=1: continue
    r=rows[0]
    sport=r['sport']
    event=r['event'].removeprefix(sport+' ')
    matches=other[r['year'],norm(sport),norm(event)]
    if len(matches)!=1: continue
    m=matches[0]
    total=medals[r['games'],r['id']]
    if m['noc']!=r['noc'] or total!=counts[r['year'],m['athlete_id']] or not m['as']: continue
    groups[sport,'Olympics · '+sport].append(
        [r['year'],event,r['city'],total,m['as'],m['athlete_id']])

data=[]
for (sport,title),rows in sorted(groups.items()):
    ordered=sorted(rows)
    n=min(len(rows),32)
    if n<10: continue
    picked=[ordered[round(i*(len(rows)-1)/(n-1))] for i in range(n)]
    if len({r[3] for r in picked})<2 or len({r[4] for r in picked})<4: continue
    assert len({tuple(r[:3]) for r in picked})==n
    assert not re.search('[<>]',str(picked))
    data.append([sport,title,picked])
Path('public/practice/players.js').write_text(
    '// Sampled from Cricsheet, nflverse and rgriffin. See docs/studio-sources.md.\nexport const players = [\n'+
    ',\n'.join(json.dumps(g,ensure_ascii=False,separators=(',',':')) for g in data)+'\n];\n')
Path('docs/player-inputs.json').write_text(json.dumps(sources,indent=2)+'\n')
print(len(data),sum(len(p[2]) for p in data),[p[1] for p in data])
