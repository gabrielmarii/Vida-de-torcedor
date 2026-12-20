import json,re,time,html,os,subprocess,urllib.parse
exec(open('map3.py').read().split("if __name__")[0])
ENTRY={'fa-cup':['Third Round'],'copa-del-rey':['Round of 16'],'coppa-italia':['Round of 16'],'dfb-pokal':['Round of 16','Quarter-Finals'],'coupe-de-france':['Fifth Round'],'taca-de-portugal':['Quarter-Finals']}
COUNTRY={'fa-cup':'Inglaterra','copa-del-rey':'Espanha','coppa-italia':'Itália','dfb-pokal':'Alemanha','coupe-de-france':'França','taca-de-portugal':'Portugal'}
CCODE={'fa-cup':'England','copa-del-rey':'Spain','coppa-italia':'Italy','dfb-pokal':'Germany','coupe-de-france':'France','taca-de-portugal':'Portugal'}
guests={}
for cup,rs in ENTRY.items():
    names,mp,cands=tmap(cup)
    o=json.load(open(cup+'.p2.json'))
    for x in o:
        if x['round'] not in rs and not (cup=='coppa-italia' and x['round']=='Quarter-Finals'): continue
        for k in ('home','away'):
            nm,tid,slug=x[k]
            if tid in mp or nm in ALI: continue
            guests.setdefault(tid,dict(tm=tid,name=nm,slug=slug,cups=[]))['cups'].append(cup)
print(len(guests))
os.makedirs('club',exist_ok=True)
def fetch(url,out):
    for a in range(6):
        r=subprocess.run(['curl','-s','-m','40','-A','Mozilla/5.0','-o',out,'-w','%{http_code}',url],capture_output=True,text=True)
        if r.stdout.strip()=='200' and os.path.getsize(out)>20000: return True
        time.sleep(15+a*10)
    return False
for tid,g in guests.items():
    out=f'club/{tid}.html'
    if not os.path.exists(out):
        ok=fetch(f"https://www.transfermarkt.com/{g['slug']}/startseite/verein/{tid}",out)
        print(tid,g['name'],ok,flush=True)
        time.sleep(6)
json.dump(guests,open('guests0.json','w'))
print('DONE')
