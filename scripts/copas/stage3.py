import json,re,os,math,sys
exec(open('stage2.py').read().split("def main():")[0])
d=json.load(open('stage2-ties.json'))
guests=d['guests']; ties=d['ties']; guestcup=d['guestcup']
cache=json.load(open('geo-cache.json')) if os.path.exists('geo-cache.json') else {}
euro=[c for c in cities if c['country']!='Brasil']
have=set(f[:-5] for f in os.listdir('club'))
clubs=[];homes=[];air={}
newcity={}
def log10(x): return math.log10(max(x,0.05))
only=sys.argv[1:] 
for tid,g in guests.items():
    if tid not in have: print('MISSING html',g['name']); continue
    info=parse_club(tid)
    nm=g['name'].strip()
    cup=g['cup']; country=COUNTRY[cup]
    stadium=info['stadium'] or f'Estádio do {nm}'
    cap=info['cap'] or 8000
    val=info['val']
    if val: st=62+8.5*log10(val)
    else: st=TIER.get(info['league'],60)-6
    st=int(round(max(50,min(86,st))))
    key=g['gid']
    geo=cache.get(key)
    if geo is None:
        geo=geocode(f'{stadium}, {nm}, {country}') or geocode(f'{nm} football club, {country}') or geocode(f'{nm}, {country}') or {}
        cache[key]=geo; json.dump(cache,open('geo-cache.json','w'))
    # cidade
    best=None
    if geo:
        for c in euro:
            dd=hav((geo['lat'],geo['lon']),(c['lat'],c['lon']))
            if best is None or dd<best[0]: best=(dd,c)
    cityid=None
    if best and best[0]<=18: cityid=best[1]['id']
    elif geo:
        nmc=geo.get('city') or nm
        cid='c-'+slugify(nmc)
        if cid not in newcity:
            # aeroporto: cidade mais próxima com aeroporto
            cand=[(hav((geo['lat'],geo['lon']),(c['lat'],c['lon'])),c) for c in euro if c['airports']]
            cand.sort(key=lambda x:x[0]); dd,ac=cand[0]
            tm=min(300,int(round(dd*1.2+25)))
            if geo['lat']<0 and cid=='c-le-tampon': ac={'airports':[]}
            newcity[cid]=dict(id=cid,name=nmc,country=('País de Gales' if cup=='fa-cup' and nm in ('Newport County','Swansea City','Cardiff City','Wrexham AFC') else country),lat=round(geo['lat'],3),lon=round(geo['lon'],3),airports=[dict(code=a['code'],name=a['name'],transferMin=tm) for a in ac['airports'][:1]])
        cityid=cid
    else:
        # sem geocodificação: cidade principal do país
        hub={'Inglaterra':'londres','Espanha':'madri','Itália':'roma','Alemanha':'berlim','França':'paris','Portugal':'lisboa'}[country]
        cityid=hub
    crestp=crest(tid,key)
    col=colors(crestp)
    clubs.append(dict(id=key,name=nm,short=short3(nm),cityId=cityid,stadium=stadium,capacity=cap,colors=col,strength=st,hasLogo=bool(crestp)))
    print(key,cityid,stadium,cap,st,crestp is not None,flush=True)
# extras
extra_homes=[['coimbra','Coimbra','Portugal',40.2,-8.43]]
extra_air={'coimbra':[dict(code='OPO',name='Francisco Sá Carneiro',transferMin=95)]}
def ts(o): return json.dumps(o,ensure_ascii=False)
L=[]
L.append("// Clubes convidados das copas nacionais da Europa: divisões inferiores que aparecem nos cruzamentos reais da FA Cup, Copa do Rei,\n// Coppa Italia, DFB-Pokal e Copa da França 2026/27 (fonte: Transfermarkt, dez/2026). Gerado por scripts/gen-copas.py; força pelo valor de elenco.\nimport type { ClubDef } from './clubs';\nimport type { Airport } from './cities';\nimport type { EuroCupId } from './euro';\n")
L.append("export const CUP_CLUBS: ClubDef[] = [")
for c in clubs: L.append(f"  {{id: {ts(c['id'])}, name: {ts(c['name'])}, short: {ts(c['short'])}, cityId: {ts(c['cityId'])}, stadium: {ts(c['stadium'])}, capacity: {c['capacity']}, colors: {ts(c['colors'])}, strength: {c['strength']}, rivals: []}},")
L.append("];\n")
L.append("/** Cidades novas das sedes dos convidados e da semifinal da Taça: [id, nome, país, lat, lon]. */\nexport const CUP_HOMES: [string, string, string, number, number][] = [")
for c in list(newcity.values()): L.append(f"  {ts([c['id'],c['name'],c['country'],c['lat'],c['lon']])},")
for h in extra_homes: L.append(f"  {ts(h)},")
L.append("];\n")
L.append("export const CUP_AIRPORTS: Record<string, Airport[]> = {")
for c in newcity.values(): L.append(f"  {ts(c['id'])}: {ts(c['airports'])},")
for k,v in extra_air.items(): L.append(f"  {ts(k)}: {ts(v)},")
L.append("};\n")
L.append("/** Convidados de cada copa (clubes de fora das ligas que entram na primeira fase). */\nexport const CUP_GUESTS: Record<EuroCupId, string[]> = "+ts({CUPID[k]:v for k,v in guestcup.items()} | {'taca':[]})+";\n")
open(f'{REPO}/src/data/copasClubs.ts','w').write('\n'.join(L).replace(', "airports"','')) 
# real ties
T=["// Cruzamentos reais das copas nacionais 2026/27 (Transfermarkt, dez/2026): [mandante, visitante, dia, hora local, gols m., gols v., pên. m., pên. v.].\n// -1 = ainda não jogado. Disputas de pênaltis: o placar do tempo normal não é publicado e fica 1 x 1. Gerado por scripts/gen-copas.py.\nexport const COPA_REAL: Record<string, { size: number; ties: [string, string, string, string, number, number, number, number][] }[]> = {"]
for cup,v in ties.items():
    T.append(f"  {ts(cup)}: [")
    for st in v: T.append(f"    {{ size: {st['size']}, ties: {ts(st['ties'])} }},")
    T.append("  ],")
T.append("};\n")
open(f'{REPO}/src/data/copasSeason.ts','w').write('\n'.join(T))
nolog=[c['id'] for c in clubs if not c['hasLogo']]
print('clubs',len(clubs),'newcities',len(newcity),'nologo',nolog)
