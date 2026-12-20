import json,re,unicodedata,html,difflib
def norm(s):
    s=html.unescape(s); s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    s=re.sub(r'[^a-z0-9 ]',' ',s)
    s=re.sub(r'\b(fc|cf|afc|sc|ac|as|ud|cd|sd|rc|rcd|us|ss|sv|vfb|vfl|tsg|fsv|1|04|05|1899|1909|1913|1910|1893|1900|1904|1846|1907|1901|1919|1948|1998|1911|1903|1912|calcio|club|the|association|football|ssc|ca|ec|fk|bk|ik|cp|cs|sl|gd|gc|de|di|del|la|le|ogc|losc|stade|real|sporting|olympique|athletic|sociedad|deportivo)\b',' ',s)
    return ' '.join(s.split())
game=json.load(open('game.json'))
cs=open('/home/user/repo/src/data/champions.ts').read()
for m in re.finditer(r"club\('([^']+)', '([^']+)'",cs): game[m.group(1)]=m.group(2)
json.dump(game,open('game.json','w'))
ALIAS={'real-madrid':'Real Madrid','barcelona':'FC Barcelona','atletico-madrid':'Atlético de Madrid','bayern':'Bayern Munich','psg':'Paris Saint-Germain','inter':'Inter Milan','man-city':'Manchester City','man-united':'Manchester United','ath-bilbao':'Athletic Bilbao','slavia':'Slavia Prague','marseille':'Olympique Marseille','sporting':'Sporting CP','benfica':'SL Benfica','porto':'FC Porto','leverkusen':'Bayer 04 Leverkusen','leipzig':'RB Leipzig','frankfurt':'Eintracht Frankfurt','galatasaray':'Galatasaray','club-brugge':'Club Brugge KV','newcastle':'Newcastle United','tottenham':'Tottenham Hotspur','milan':'AC Milan','villarreal':'Villarreal CF','monaco':'AS Monaco','dortmund':'Borussia Dortmund','liverpool':'Liverpool FC','arsenal':'Arsenal FC','chelsea':'Chelsea FC','juventus':'Juventus FC','roma':'AS Roma','napoli':'SSC Napoli','atalanta':'Atalanta BC','psv':'PSV Eindhoven','celtic':'Celtic FC','aston-villa':'Aston Villa','ajax':'Ajax Amsterdam'}
for k,v in ALIAS.items(): game[k]=v
def build():
    idx={}
    for gid,name in game.items(): idx[gid]=norm(name)
    return idx
IDX=build()
def match(name):
    n=norm(name)
    best=None;score=0
    for gid,gn in IDX.items():
        if gn==n: return gid,1.0
        r=difflib.SequenceMatcher(None,n,gn).ratio()
        if r>score: best,score=gid,r
    return best,score
if __name__=='__main__':
    import sys
    seen={}
    for f in ['fa-cup','copa-del-rey','coppa-italia','dfb-pokal','coupe-de-france','taca-de-portugal']:
        o=json.load(open(f+'.html.json'))
        names={}
        for x in o:
            for k in ('home','away'):
                names[x[k][1]]=x[k][0]
        un=[]
        for tid,nm in names.items():
            g,sc=match(nm)
            if sc>=0.8: seen[tid]=(g,nm)
            else: un.append(nm)
        print(f,len(names),'unmatched',len(un))
    print({k:v for k,v in seen.items() if match(v[1])[1]<1.0})
