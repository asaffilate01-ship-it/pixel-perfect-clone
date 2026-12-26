"""Build compact practice facts from local OpenFootball and Cricsheet downloads.
Pass a directory holding football.zip, wc.zip and the Cricsheet [code].zip archives.
Uses results through 2025. Keep regenerated data under review before publication.
"""
from pathlib import Path
from collections import Counter, defaultdict
from zipfile import ZipFile
import hashlib,json,sys,re

folder=Path(sys.argv[1])
groups=defaultdict(dict)
sources={}
def read(key):
    path=folder/(key+'.zip')
    sources[key]=hashlib.sha256(path.read_bytes()).hexdigest()
    return ZipFile(path)

def add(sport,title,row):
    assert not re.search(r'[<>]',str(row))
    groups[sport,title][tuple(row[:3])]=row

for key in ['football','wc']:
    z=read(key)
    for f in sorted(z.namelist()):
        if not f.endswith('.json') or 'full' in f:continue
        if key=='wc' and not f.endswith('/worldcup.json'):continue
        obj=json.loads(z.read(f))
        if not isinstance(obj,dict):continue
        for m in obj.get('matches',[]):
            date=m.get('date','')
            if not '2002-01-01'<=date<'2026' or not re.fullmatch(r'\d{4}-\d\d-\d\d',date):continue
            if not isinstance(m.get("score"),dict):continue
            score=m.get('score',{}).get('ft')
            if not isinstance(score,list) or len(score)!=2 or not all(type(n)==int and 0<=n<=30 for n in score):continue
            a,b=m['team1'],m['team2']
            if not isinstance(a,str) or not isinstance(b,str):continue
            title="FIFA men’s World Cup" if key=='wc' else re.sub(r' \d{4}(/\d+)?$','',obj['name']).replace(' | ',' · ')
            title={"Primera División de España":"Spain Primera División","Segunda División de España":"Spain Segunda División","Österr. Erste Liga":"Österr. 2. Liga"}.get(title,title)
            # Reviewed corrections to the pinned feed. Evidence in docs/studio-sources.md.
            score={
                ("2025-12-29","Stockport County","Doncaster Rovers"):[4,2],
                ("2025-12-29","Walsall FC","Oldham Athletic"):[1,2],
            }.get((date,a,b),score)
            add('Football',title,[date,a,b,sum(score),str(score[0])+"–"+str(score[1])])

codes={'tests':'Tests','odis':'ODI','t20s':'T20I','ipl':'IPL','psl':'PSL','cpl':'CPL','bbl':'Big Bash','wpl':'WPL','wbb':'Women’s Big Bash','cch':'County Championship','ssh':'Sheffield Shield','ntb':'T20 Blast','rlc':'One-Day Cup · England & Wales','odc':'One-Day Cup · Australia'}
for key,title in codes.items():
    z=read(key)
    for f in z.namelist():
        if not f.endswith('.json'):continue
        obj=json.loads(z.read(f))
        info=obj['info']
        date=info['dates'][0]
        if date>='2026' or not obj.get('innings'):continue
        inn=obj['innings'][0]
        if inn.get('forfeited') or inn.get('absent_hurt') and not inn.get('overs'):continue
        batting=Counter()
        for over in inn.get('overs',[]):
            for d in over['deliveries']:
                batting[d['batter']]+=d['runs']['batter']
        leaders=batting.most_common(2)
        if len(leaders)!=2 or leaders[0][1]==leaders[1][1]:continue
        name,runs=leaders[0]
        a=inn['team']
        b=next(t for t in info['teams'] if t!=a)
        league=title
        if key in ['tests','odis','t20s']:
            league=('Women’s ' if info['gender']=='female' else 'Men’s ')+title
        add("Cricket",league,[date,a,b,runs,name,f[:-5]])

data=[]
for (sport,title),rows in sorted(groups.items()):
    ordered=sorted(rows.values())
    # The 2019/20 top flight was also filed as 1. Division in this archive.
    if title=="Russia Premier League":
        ordered=[r for r in ordered if not "2019-07"<=r[0]<"2020-08"]
    if len(ordered)<10:continue
    n=min(len(ordered),48 if sport=='Cricket' else 20)
    picked=[ordered[round(i*(len(ordered)-1)/(n-1))] for i in range(n)]
    # A walkover is not a 90-minute result. Keep the sample on the same date.
    if title=="Spain Segunda División":
        picked=[rows[("2019-06-09","CD Numancia","UD Las Palmas")]
                if row[:3]==["2019-06-09","Rayo Majadahonda","CF Reus Deportiu"] else row
                for row in picked]
    if len(set(m[4] for m in picked))<3:continue
    # Rename after sorting to retain the existing room and practice IDs.
    if title=="Russia 1. Division": title="Russia Premier League · 2019/20"
    data.append([sport,title,picked])
print(len(data),sum(len(g[2]) for g in data))
out=Path('public/practice/records.js')
out.write_text('// OpenFootball (public domain) and Cricsheet (ODC-By 1.0). See docs/studio-sources.md\nexport const records = [\n'+',\n'.join(json.dumps(g,ensure_ascii=False,separators=(',',':')) for g in data)+'\n];\n')
Path('docs').mkdir(exist_ok=True)
Path('docs/studio-inputs.json').write_text(json.dumps(sources,indent=2)+'\n')
