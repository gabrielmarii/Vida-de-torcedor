import json,re,os,html,math,time,subprocess,unicodedata,urllib.parse,urllib.request,colorsys
from PIL import Image
exec(open('map3.py').read().split("if __name__")[0])
REPO='/home/user/repo'
CUPID={'fa-cup':'fa-cup','copa-del-rey':'copa-rey','coppa-italia':'coppa','dfb-pokal':'dfb-pokal','coupe-de-france':'coupe','taca-de-portugal':'taca'}
ENTRY={'fa-cup':['Third Round'],'copa-del-rey':['Round of 16'],'coppa-italia':['Round of 16'],'dfb-pokal':['Round of 16','Quarter-Finals'],'coupe-de-france':['Fifth Round'],'taca-de-portugal':['Quarter-Finals']}
SIZE={'Third Round':64,'Round of 16':16,'Fifth Round':64,'Quarter-Finals':8}
def size_of(cup,r):
    if cup=='dfb-pokal' and r=='Quarter-Finals': return 8
    if cup=='coppa-italia' and r=='Round of 16': return 16
    return SIZE[r]
COUNTRY={'fa-cup':'Inglaterra','copa-del-rey':'Espanha','coppa-italia':'Itália','dfb-pokal':'Alemanha','coupe-de-france':'França','taca-de-portugal':'Portugal'}
TIER={'GB1':84,'GB2':78,'GB3':71,'GB4':66,'GB5':60,'ES1':80,'ES2':74,'IT1':80,'IT2':72,'L1':80,'L2':72,'L3':64,'FR1':77,'FR2':71,'FR3':64,'PO1':74,'PO2':66}
def slugify(s):
    s=unicodedata.normalize('NFKD',html.unescape(s)).encode('ascii','ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')
def short3(name):
    n=unicodedata.normalize('NFKD',html.unescape(name)).encode('ascii','ignore').decode()
    ws=[w for w in re.split(r'[^A-Za-z]+',n) if w and w.lower() not in ('fc','afc','cf','cd','sc','ac','as','ud','sd','us','sv','vfl','vfb','tsg','fsv','sg','rc','ca','sa','og','ogc','fk','1','de','la','le','les','del','of','united','city','town','athletic')]
    if not ws: ws=[n]
    w=ws[0]
    return (w[:3] if len(ws)==1 or len(w)>=3 else (w+ws[1])[:3]).upper()
def geocode(q):
    url='https://nominatim.openstreetmap.org/search?'+urllib.parse.urlencode({'q':q,'format':'json','limit':1,'addressdetails':1})
    req=urllib.request.Request(url,headers={'User-Agent':'vida-de-torcedor-build/1.0'})
    try:
        d=json.load(urllib.request.urlopen(req,timeout=25))
    except Exception as e: return None
    time.sleep(1.2)
    if not d: return None
    a=d[0].get('address',{})
    city=a.get('city') or a.get('town') or a.get('village') or a.get('municipality') or a.get('suburb') or a.get('county')
    return dict(lat=float(d[0]['lat']),lon=float(d[0]['lon']),city=city)
def hav(a,b):
    R=6371;p=math.pi/180
    dl=(b[0]-a[0])*p;dn=(b[1]-a[1])*p
    h=math.sin(dl/2)**2+math.cos(a[0]*p)*math.cos(b[0]*p)*math.sin(dn/2)**2
    return 2*R*math.asin(math.sqrt(h))
cities=json.load(open('cities.json'))
def parse_club(tid):
    h=open(f'club/{tid}.html').read()
    st=re.search(r'Stadium:.*?<a[^>]*>([^<]+)</a>.*?<span class="tabellenplatz">([\d\.,]+) Seats',h,re.S)
    stadium=html.unescape(st.group(1)).strip() if st else None
    cap=int(re.sub(r'[\.,]','',st.group(2))) if st else None
    mv=re.search(r'data-header__market-value-wrapper">\s*<span[^>]*>([^<]*)</span>\s*([\d\.,]+)\s*<span class="waehrung">([^<]*)</span>([^<]*)<',h)
    val=None
    m2=re.search(r'market-value-wrapper[^>]*>(.{0,400}?)</a>',h,re.S)
    if m2:
        t=re.sub(r'<[^>]+>',' ',m2.group(1)); mm=re.search(r'([\d\.,]+)\s*(m|k|bn|Th|Mill|Mrd)?',t.replace('€',' '))
        if mm:
            v=float(mm.group(1).replace(',',''))
            u=(re.search(r'(bn|m|k)\b',t) or [None,'m'])[1] if re.search(r'(bn|m|k)\b',t) else 'm'
            val=v*(1000 if u=='bn' else 0.001 if u=='k' else 1)
    lg=re.search(r'data-header__club-info.*?wettbewerb/([A-Z0-9]+)',h,re.S)
    if not lg: lg=re.search(r'/startseite/wettbewerb/([A-Z0-9]+)',h)
    return dict(stadium=stadium,cap=cap,val=val,league=lg.group(1) if lg else None)
def crest(tid,gid):
    out=f'{REPO}/src/assets/logos/clubs/{gid}.webp'
    if os.path.exists(out): return out
    for u in (f'https://img.a.transfermarkt.technology/portrait/big/{tid}.png',f'https://tmssl.akamaized.net/images/wappen/head/{tid}.png',f'https://img.a.transfermarkt.technology/wappen/head/{tid}.png'):
        r=subprocess.run(['curl','-s','-m','25','-A','Mozilla/5.0','-o','./c.png','-w','%{http_code}',u],capture_output=True,text=True)
        if r.stdout.strip()=='200' and os.path.getsize('./c.png')>500:
            im=Image.open('./c.png').convert('RGBA'); im.thumbnail((224,224))
            im.save(out,'WEBP',quality=88,method=6); return out
    return None
def colors(path):
    if not path: return ['#444444','#ffffff']
    im=Image.open(path).convert('RGBA').resize((48,48))
    cnt={}
    for r,g,b,a in im.getdata():
        if a<200: continue
        k=(r//32,g//32,b//32); cnt[k]=cnt.get(k,0)+1
    items=sorted(cnt.items(),key=lambda x:-x[1])
    def hexc(k): return '#%02x%02x%02x'%(min(255,k[0]*32+16),min(255,k[1]*32+16),min(255,k[2]*32+16))
    def sat(k):
        r,g,b=[(x*32+16)/255 for x in k]; return colorsys.rgb_to_hsv(r,g,b)
    prim=None
    for k,_ in items:
        h,sv,v=sat(k)
        if sv>0.45 and v>0.25: prim=k;break
    if prim is None and items: prim=items[0][0]
    sec=None
    for k,_ in items:
        if k!=prim and max(abs(k[i]-prim[i]) for i in range(3))>=2: sec=k;break
    return [hexc(prim) if prim else '#444444', hexc(sec) if sec else '#ffffff']

def main():
    # clubes por cup
    tmaps={}; allg={}
    ties={}
    guestcup={}
    for cup,rs in ENTRY.items():
        names,mp,cands=tmap(cup)
        o=json.load(open(cup+'.p2.json'))
        rows=[]
        for x in o:
            if x['round'] not in rs: continue
            rows.append(x)
        # keys
        def key(k):
            nm,tid,slug=k
            if tid in mp and mp[tid] in game: return mp[tid]
            gid=slugify(slug) or slugify(nm)
            if gid in game: gid+='-fc'
            allg.setdefault(tid,dict(tm=tid,gid=gid,name=html.unescape(nm).strip(),slug=slug,cup=cup))
            guestcup.setdefault(cup,[]);
            if gid not in guestcup[cup]: guestcup[cup].append(gid)
            return gid
        out={}
        for x in rows:
            if cup=='fa-cup' and x['home'][1]=='164' and x['away'][1]=='1039': x['home']=['Blackpool FC','1181','fc-blackpool']  # TM lista o Blackburn duas vezes; falta o Blackpool (vencedor da 2ª fase)
            size=size_of(cup,x['round'])
            h=key(x['home']); a=key(x['away'])
            d,m,y=x['date'].split('/'); t=x['time'] or '9:00 PM'
            mt=re.match(r'(\d+):(\d+) ([AP])M',t); hh=int(mt.group(1))%12+(12 if mt.group(3)=='P' else 0)
            sc=x['score']; ex=x['extra']
            hg=ag=-1;ph=pa=-1
            mm=re.match(r'(\d+):(\d+)',sc)
            if mm:
                p,q=int(mm.group(1)),int(mm.group(2))
                if ex=='on pens': hg=ag=1;ph,pa=p,q
                else: hg,ag=p,q
            out.setdefault(size,[]).append((x['num'],[h,a,f'{y}-{m}-{d}',f'{hh:02d}:{mt.group(2)}',hg,ag,ph,pa]))
        ties[CUPID[cup]]=[dict(size=sz,ties=[t for _,t in sorted(v,key=lambda z:(z[0] is None,z[0] or 0))]) for sz,v in out.items()]
    json.dump(dict(ties=ties,guests=allg,guestcup=guestcup),open('stage2-ties.json','w'))
    print('guests',len(allg),{k:len(v) for k,v in guestcup.items()})
if __name__=='__main__': main()
