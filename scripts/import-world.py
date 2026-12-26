"""Build appended packs from the local sources listed in docs/studio-sources.md."""
import csv, hashlib, json, re, sys
from pathlib import Path
from collections import defaultdict, Counter
from zipfile import ZipFile
from datetime import datetime
from zoneinfo import ZoneInfo
import yaml

root=Path(sys.argv[1])
more=Path(sys.argv[2])
sources={}
groups=defaultdict(dict)
def source(name):
    p=root/name
    sources[name]=hashlib.sha256(p.read_bytes()).hexdigest()
    return p

def add(sport,title,kind,row):
    assert not re.search('[<>]',str(row))
    assert row[1]!=row[2] and row[3]>=0 and row[4]
    k=tuple(row[:3])
    group=groups[sport,title,kind]
    # Do not ask about double-headers without a game number.
    group[k]=None if k in group else row

# An award is usable when edition, event and sole winning delegation agree.
def norm(s):
    return re.sub('[^a-z0-9]','',s.lower())
gold=defaultdict(set)
with source('results.csv').open() as f:
    for r in csv.DictReader(f):
        if r['medal']!='Gold' or not r['event'].endswith(' (Olympic)'): continue
        ev,_,gender=r['event'].removesuffix(' (Olympic)').rpartition(', ')
        sport=r['discipline'].split(' (')[0]
        sport={'Artistic Gymnastics':'Gymnastics','Artistic Swimming':'Synchronized Swimming'}.get(sport,sport)
        if sport.startswith('Cycling '):sport='Cycling'
        gold[r['year'][:4],sport,norm(gender+"'s "+ev)].add(r['noc'])
events=defaultdict(set)
names={}
with source('olympics.csv').open() as f:
    for r in csv.DictReader(f):
        if r['year']<'1924' or r['medal']!='Gold':continue
        sport=r['sport']
        event=r['event'].removeprefix(sport+' ')
        events[r['year'],sport,event,r['city']].add(r['noc'])
        names[r['noc']]=re.sub(r'-\d+$','',r['team'])
names.update(GRE='Greece',USA='United States',GBR='Great Britain',FRG='West Germany',GDR='East Germany',EUN='Unified Team',URS='Soviet Union',KOR='South Korea',PRK='North Korea',TPE='Chinese Taipei')
for (year,sport,event,city),winners in events.items():
    if len(winners)!=1 or gold[year,sport,norm(event)]!=winners:continue
    noc=next(iter(winners))
    team=names[noc]
    sport={'Hockey':'Field hockey','Ice Hockey':'Ice hockey'}.get(sport,sport)
    if year<'1972':continue
    add(sport,'Olympic nations · '+sport,'Gold delegation',[year,event,city,int(year),team,noc])

# Cross-check the first scorer against both team totals, including own goals.
for file,gender in [('international_results','Men'),('womens-international-results','Women')]:
    with ZipFile(source(file+'.zip')) as z:
        def read(key):
            return csv.DictReader(z.read(file+'-master/'+key+'.csv').decode().splitlines())
        def key(r):
            return (r['date'],r['home_team'],r['away_team'])
        goals=defaultdict(list)
        for r in read('goalscorers'):goals[key(r)].append(r)
        for r in read('results'):
            date,a,b=key(r)
            if not '1980'<=date<'2026':continue
            gs=goals[key(r)]
            if not gs or not all(g['minute'].isdigit() for g in gs):continue
            if Counter(g['team'] for g in gs)!=Counter({a:int(r['home_score']),b:int(r['away_score'])}):continue
            gs.sort(key=lambda g:int(g['minute']))
            first=gs[0]
            if first['own_goal']!='FALSE' or first['scorer'] in ('','NA','Unknown') or (len(gs)>1 and first['minute']==gs[1]['minute']):continue
            add('Football',r['tournament']+' · '+gender+' · Openers','Opening goalscorer',
                [date,a,b,int(first['minute']),first['scorer'],first['team']])

# Check the winning driver's starting position against the separate starting grid.
with ZipFile(source('f1.zip')) as z:
    base='f1db-main/src/data/'
    def y(name):return yaml.load(z.read(name),Loader=yaml.CSafeLoader)
    for file in z.namelist():
        if not re.search('seasons/(199[0-9]|20[01][0-9]|202[0-5])/races/[^/]+/race-results.yml$',file):continue
        path=file.removesuffix('race-results.yml')
        if path+'starting-grid-positions.yml' not in z.namelist():continue
        race=y(path+'race.yml')
        winner=y(file)[0]
        grid=winner['gridPosition']
        if winner['position']!=1 or type(grid)!=int or grid<1:continue
        driver=winner['driverId']
        if not any(x['driverId']==driver and x['position']==grid for x in y(path+'starting-grid-positions.yml')):continue
        name=y(base+'drivers/'+driver+'.yml')['name']
        gp=y(base+'grands-prix/'+race['grandPrixId']+'.yml')['fullName']
        date=str(race['date'])
        add('Motor racing','F1 · '+date[:4],'Race winner',[date,gp,'Round '+str(race['round']),grid,name,race['id']])

# Only completed games. Reject inconsistent linescores or goal logs.
original=json.loads(Path('public/practice/records.js').read_text().split('export const records = ')[1].rstrip(';\n'))
prior={(r[0],r[4]) for sport,_,rows in original if sport=='Football' for r in rows}
def ingest(folder,year):
  for path in sorted((folder/'espn').glob('*.json')):
    sources[('espn/' if year==2024 else '2025/espn/')+path.name]=hashlib.sha256(path.read_bytes()).hexdigest()
    data=json.loads(path.read_bytes())
    if not data.get('events'):continue
    code=path.stem.split('-')[0]
    sport={'soccer':'Football','baseball':'Baseball','basketball':'Basketball','football':'American football','hockey':'Ice hockey','rugby':'Rugby union','lacrosse':'Lacrosse','softball':'Softball'}[code]
    title={'basketball-nbl':'Australian NBL','football-nfl':'NFL','football-ufl':'UFL','basketball-nba':'NBA','basketball-wnba':'WNBA','hockey-nhl':'NHL','baseball-mlb':'MLB','football-college-football':'NCAA football'}.get(path.stem,data['leagues'][0]['name'])
    for e in data['events']:
        status=e['status']['type']
        if not status['completed'] or status['detail'] not in ('FT','Final','Final/OT','Final/2OT'):continue
        if code not in ('soccer','rugby') and e.get('season',{}).get('type') not in (2,3):continue
        c=e['competitions'][0]
        if len(c['competitors'])!=2:continue
        a,b=sorted(c['competitors'],key=lambda t:t['homeAway']!='home')
        home,away=a['team']['displayName'],b['team']['displayName']
        x,y0=int(a['score']),int(b['score'])
        if code=='soccer':
            goals=[d for d in c.get('details',[]) if d.get('scoringPlay')]
            if not goals or any(d.get('shootout') or d.get('ownGoal') for d in goals):continue
            if Counter(d['team']['id'] for d in goals)!=Counter({a['id']:x,b['id']:y0}):continue
            kind='90-minute score'
        else:
            def checked(t):
                lines=t.get('linescores',[])
                if not lines:return False
                n=int(t['score'])
                if sum(l['value'] for l in lines)==n:return True
                # Some rugby feeds use cumulative scores at half and full time.
                return code=='rugby' and len(lines)==2 and lines[0]['value']<=n==lines[-1]['value']
            if not all(checked(t) for t in (a,b)):continue
            if x==y0:continue
            kind='Final score'
        date=datetime.fromisoformat(e['date'].replace('Z','+00:00')).astimezone(ZoneInfo('UTC' if code in ('soccer','rugby') or path.stem=='basketball-nbl' else 'America/New_York')).date().isoformat()
        if code=='soccer' and (date,f'{x}–{y0}') in prior:continue
        if year==2025 and (not date.startswith('2025') or (date,home,away) in existing):continue
        add(sport,title+' · '+str(year),kind,[date,home,away,x+y0,f'{x}–{y0}',e['id']])

ingest(root,2024)
packs=[]
def sample_groups():
  for (sport,title,kind),group in sorted(groups.items()):
    rows=sorted(r for r in group.values() if r)
    if len(rows)<10:continue
    if kind=='Gold delegation':
        rows=list({(r[1],r[2]):r for r in rows}.values())
        rows.sort()
        if len(rows)<10:continue
    n=min(24,len(rows))
    sample=[rows[round(i*(len(rows)-1)/(n-1))] for i in range(n)]
    if len({r[3] for r in sample})<2 or len({r[4] for r in sample})<3:continue
    packs.append([sport,title,sample,kind])
sample_groups()
assert len(packs)==160
existing={tuple(r[:3]) for _,_,rows,_ in packs for r in rows}
groups.clear()
ingest(more,2025)
# Split by era so that repeated host cities cannot reveal ambiguous pairs.
for (year,sport,event,city),winners in events.items():
    if len(winners)!=1 or gold[year,sport,norm(event)]!=winners:continue
    if (year,event,city) in existing:continue
    noc=next(iter(winners))
    if noc in {'MIX','ZZX'} or (noc=='GER' and '1956'<=year<='1964'):continue
    sport={'Hockey':'Field hockey','Ice Hockey':'Ice hockey'}.get(sport,sport)
    era='1924–1968' if year<'1972' else '1972–1992' if year<'1994' else '1994–2016'
    add(sport,'Olympic nations · '+sport+' · '+era,'Gold delegation',[year,event,city,int(year),names[noc],noc])
sample_groups()
print(len(packs),sum(len(p[2]) for p in packs),Counter(p[3] for p in packs))
print(sorted({p[0] for p in packs}))
Path('public/practice/world.js').write_text('// Sources and attribution in docs/studio-sources.md\nexport const world = [\n'+',\n'.join(json.dumps(p,ensure_ascii=False,separators=(',',':')) for p in packs)+'\n];\n')
Path('docs/world-inputs.json').write_text(json.dumps(sources,indent=2)+'\n')
