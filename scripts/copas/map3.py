import json,re,html
exec(open('map2lib.py').read())
ALI={
'Wolverhampton Wanderers':'wolves','Brighton & Hove Albion':'brighton','West Bromwich Albion':'west-brom','Birmingham City':'birmingham-city',
'RCD Espanyol Barcelona':'espanyol','Atlético de Madrid':'atletico-madrid','FC Barcelona':'barcelona','Real Madrid':'real-madrid','Athletic Bilbao':'ath-bilbao','Celta de Vigo':'celta','Deportivo A Coruña':'deportivo','Real Betis Balompié':'real-betis','Deportivo Alavés':'alaves','Real Sociedad':'real-sociedad','UD Almería':'almeria','CD Castellón':'castellon','SD Eibar':'eibar','Granada CF':'granada','Burgos CF':'burgos',
'Inter Milan':'inter','AC Milan':'milan','Hamburger SV':'hamburgo','FC Bayern Munich':'bayern','1.FC Nuremberg':'nurnberg','1.FC Union Berlin':'union-berlin','1.FC Köln':'koln','1.FSV Mainz 05':'mainz','Borussia Mönchengladbach':'monchengladbach','Hertha BSC':'hertha','1.FC Magdeburg':'magdeburg','1.FC Kaiserslautern':'kaiserslautern','VfL Wolfsburg':'wolfsburg','TSG 1899 Hoffenheim':'hoffenheim','SV Werder Bremen':'werder-bremen','SV 07 Elversberg':'elversberg','SC Paderborn 07':'paderborn','Bayer 04 Leverkusen':'leverkusen','FC Schalke 04':'schalke',
'Paris Saint-Germain':'psg','Paris FC':'paris-fc','Olympique Lyon':'lyon','Olympique Marseille':'marseille','LOSC Lille':'lille','Stade Rennais FC':'rennes','Stade Brestois 29':'brest','RC Strasbourg Alsace':'strasbourg','AJ Auxerre':'auxerre','OGC Nice':'nice','AS Monaco':'monaco','RC Lens':'lens','FC Lorient':'lorient','Le Havre AC':'le-havre','Le Mans FC':'le-mans','Angers SCO':'angers','ESTAC Troyes':'troyes','USL Dunkerque':'dunkerque','AS Nancy-Lorraine':'nancy','AS Saint-Étienne':'saint-etienne','Montpellier HSC':'montpellier','Stade Reims':'reims','Toulouse FC':'toulouse','FC Metz':'metz',
'SC Braga':'braga','SL Benfica':'benfica','FC Porto':'porto','CS Marítimo':'maritimo','Académico Viseu FC':'academico-viseu','Gil Vicente FC':'gil-vicente','FC Famalicão':'famalicao','Sporting CP':'sporting',
'Parma Calcio 1913':'parma','Cagliari Calcio':'cagliari','AC Monza':'monza','US Avellino 1912':'avellino','ACF Fiorentina':'fiorentina','FC Südtirol':'sudtirol','Udinese Calcio':'udinese','Venezia FC':'venezia','Modena FC':'modena','Torino FC':'torino','Frosinone Calcio':'frosinone','Genoa CFC':'genoa','SS Lazio':'lazio','Mantova 1911':'mantova','US Sassuolo':'sassuolo','Palermo FC':'palermo','US Lecce':'lecce','Como 1907':'como','Juventus FC':'juventus','Bologna FC 1909':'bologna','SSC Napoli':'napoli','AS Roma':'roma','Atalanta BC':'atalanta','Hellas Verona':'verona','Cremonese':'cremonese','US Cremonese':'cremonese','Pisa Sporting Club':'pisa',
}
def tmap(cup):
    o=json.load(open(cup+'.html.json'))
    names={}
    for x in o:
        for k in ('home','away'): names[x[k][1]]=html.unescape(x[k][0])
    cands=set(cand(cup))
    mp={}
    for tid,nm in names.items():
        if nm in ALI and (ALI[nm] in game): mp[tid]=ALI[nm]; continue
        t=tok(nm)
        for g in cands:
            if tok(game[g])==t: mp[tid]=g
    return names,mp,cands
if __name__=='__main__':
    for cup in CUPS:
        names,mp,cands=tmap(cup)
        print('==',cup,len(names),'mapped',len(mp))
        print(' notin cup:',[g for g in cands if g not in mp.values()])
        print(' mapped:',{names[t]:g for t,g in mp.items() if g not in cands or True})
