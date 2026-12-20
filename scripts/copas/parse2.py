import re,json,html,sys
def parse(f):
    h=open(f).read()
    i=h.find('Knockout stage'); h=h[i:]
    k=h.find('Record cup winner')
    if k>0: h=h[:k]
    rows=re.split(r'<tr',h)
    rnd=None; date=None; time=None; out=[]
    for r in rows:
        m=re.search(r'>\s*([A-Za-z0-9\- ]*(?:Round|Final|Finals|Qualifying|Play-?off|Preliminary|Leg)[A-Za-z0-9\- ]*)\s*</a>',r)
        if m and 'wappen' not in r and 'verein' not in r: rnd=m.group(1).strip(); continue
        tds=re.findall(r'<td[^>]*class="[^"]*hide-for-small[^"]*"[^>]*>\s*([^<]*?)\s*</td>',r)
        for t in tds:
            mm=re.match(r'(?:\w{3} )?(\d\d/\d\d/\d{4})',t.strip())
            if mm: date=mm.group(1)
            if re.match(r'^\d{1,2}:\d\d [AP]M$',t.strip()): time=t.strip()
        clubs=re.findall(r'<a title="([^"]+)" href="/([^/"]+)/startseite/verein/(\d+)',r)
        seq=[]
        for c in clubs:
            if not seq or seq[-1][2]!=c[2]: seq.append(c)
        if len(seq)<2: continue
        res=re.search(r'class="ergebnis-link"[^>]*>([^<]*)(?:<span class="ergebnis_zusatz">([^<]*)</span>)?',r)
        score='-:-'; extra=''
        if res:
            score=res.group(1).strip(); extra=(res.group(2) or '').strip()
        else:
            res=re.search(r'spielbericht/(\d+)">([^<]*)</a>',r)
            if res: score=res.group(2).strip()
        nm=re.search(r'<td class="zentriert">\s*[A-Za-z0-9]+ (\d+)\s*</td>',r)
        out.append(dict(num=int(nm.group(1)) if nm else None,round=rnd,date=date,time=time,home=[html.unescape(seq[0][0]),seq[0][2],seq[0][1]],away=[html.unescape(seq[-1][0]),seq[-1][2],seq[-1][1]],score=score,extra=extra))
    return out
if __name__=='__main__':
    for cup in ['fa-cup','copa-del-rey','coppa-italia','dfb-pokal','coupe-de-france','taca-de-portugal']:
        o=parse(cup+'.html'); json.dump(o,open(cup+'.p2.json','w'))
        print(cup,len(o),[ (x['home'][0],x['score'],x['extra']) for x in o if x['extra']][:6])
