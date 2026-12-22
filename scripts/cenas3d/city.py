import sys;from lib import *
T=sys.argv[1];W,H,SPP=int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]);OUT=sys.argv[5]
S=reset();night=T in('noite','jogo');dusk=T=='tarde'
load_people('L',['parado','andar','bracos','v','palmas','abraco'])
P=34;RW=9
asf=noisy('#3b3d43','#4a4c53',1.2);cal=noisy('#b3ab9e','#c9c2b5',2.5);grass=noisy('#4e8436','#6ea145',.8,bump=.3)
winL=M('#ffcf85',.4,emit=3.6 if night else 1.8 if dusk else 0) ;winD=M('#2c3d4e',.12,.2,coat=.5);winC=M('#cfe4ff',.4,emit=1.9 if night else 1 if dusk else 0)
RW_=random.Random(3)
def win():
    R=RW_
    if night: return R.choice([winL,winL,winD,winD,winC])
    if dusk: return R.choice([winL,winD,winD])
    return winD
mesh([(-400,-400,0),(400,-400,0),(400,400,0),(-400,400,0)],[(0,1,2,3)],asf)
WALL=['#f2e6cf','#e9b872','#d9825b','#8fb6b0','#f0d79a','#c9d8dd','#e6a79a','#fafafa','#a8c088','#e0c4a0']
TEL=[noisy('#a34a2c','#c4653d',3),noisy('#8d3f28','#b0573a',3),noisy('#b05a38','#cf7a50',3)]
def house(x,y,rz,w=8,d=8,fl=None,g=None,wall=None,parent=None):
    g=grp((x,y,.25),rz,parent);fl=fl or R.choice([1,1,2]);h=3.3*fl;wm=M(wall or R.choice(WALL),.85);box((w,d,h),(0,0,0),wm,parent=g,bev=.05)
    fr=M('#fbfbf7')
    if R.random()<.78:
        gable(w,d,2,(0,0,h),R.choice(TEL),parent=g)
        for s in(-1,1): mesh([(s*w/2,-d/2,0),(s*w/2,d/2,0),(s*w/2,0,1.75)],[(0,1,2)],wm,(0,0,h),parent=g)
    else:
        box((w+.3,d+.3,.35),(0,0,h),fr,parent=g);cyl(.8,1.3,(w*.22,d*.2,h+.3),M('#3f78b5'),parent=g,seg=16)
    for f in range(fl):
        for i in range(2):
            xx=(-.25+.5*i)*w
            if f==0 and i==0: box((1.2,.16,2.3),(xx,-d/2-.03,0),M(R.choice(['#5a3420','#27506a','#7b2b22'])),parent=g,bev=.03);continue
            box((1.9,.12,1.6),(xx,-d/2-.03,f*3.3+1),fr,parent=g,bev=.03);box((1.6,.12,1.3),(xx,-d/2-.09,f*3.3+1.15),win(),parent=g,bev=0)
        for s in(-1,1):
            for i in(-1,1): box((.12,1.6,1.3),(s*(w/2+.04),i*d*.22,f*3.3+1.15),win(),parent=g,bev=0)
    return g
def tower(x,y,rz,w,d,fl,wall,glass=False):
    g=grp((x,y,.25),rz);h=3.1*fl;box((w,d,h),(0,0,0),M(wall,.8 if not glass else .25),parent=g)
    for f in range(fl):
        z=f*3.1+.9
        if glass:
            n=int(w//2.2)
            for i in range(n):
                xx=-w/2+(i+.5)*w/n
                for s in(-1,1): box((w/n-.25,.1,2),(xx,s*(d/2+.03),z),win(),parent=g,bev=0)
            n=int(d//2.2)
            for i in range(n):
                for s in(-1,1): box((.1,d/n-.25,2),(s*(w/2+.03),-d/2+(i+.5)*d/n,z),win(),parent=g,bev=0)
        else:
            n=int(w//3)
            for i in range(n):
                xx=-w/2+(i+.5)*w/n
                for s in(-1,1): box((1.5,.1,1.4),(xx,s*(d/2+.03),z),win(),parent=g,bev=0)
                if i%2==0: box((2.4,1,.15),(xx,-d/2-.5,z-.5),M('#e8e4da'),parent=g,bev=0);box((2.4,.08,.8),(xx,-d/2-1,z-.5),M('#dfe7ea',.3),parent=g,bev=0)
            n=int(d//3)
            for i in range(n):
                for s in(-1,1): box((.1,1.4,1.4),(s*(w/2+.03),-d/2+(i+.5)*d/n,z),win(),parent=g,bev=0)
    box((w+.4,d+.4,.6),(0,0,h),M('#d8d3c8'),parent=g);box((w*.3,d*.3,2.4),(0,0,h),M(wall),parent=g);return g
CAR=['#d8d8da','#26282c','#b3261e','#e9e9ea','#5d6670','#2a4f86','#d9a520','#f2f2f2']
def car(x,y,rz,col=None):
    g=grp((x,y,0),rz);c=M(col or R.choice(CAR),.25,.1,coat=1);box((4.2,1.8,.75),(0,0,.35),c,parent=g,bev=.2);box((2.3,1.6,.7),(-.2,0,1.05),M('#1c242c',.1,coat=1),parent=g,bev=.22);box((1.9,1.45,.1),(-.2,0,1.7),c,parent=g,bev=.03)
    for a in(-1.3,1.3):
        for b in(-.85,.85): cyl(.36,.22,(a,b+(.11 if b>0 else .11),.36),M('#141416'),seg=14,parent=g,rot=(math.pi/2,0,0))
    if night or dusk:
        for b in(-.6,.6): box((.08,.35,.2),(2.1,b,.65),M('#fff2cf',emit=25),parent=g,bev=0);box((.08,.35,.2),(-2.1,b,.65),M('#ff2a1a',emit=10),parent=g,bev=0)
        if night: spot((g.matrix_world@Vector((0,0,0)))+Vector((x+2.3*math.cos(rz),y+2.3*math.sin(rz),.8)),(x+14*math.cos(rz),y+14*math.sin(rz),0),450,(1,.9,.7),.9,.1)
def bus(x,y,rz):
    g=grp((x,y,0),rz);box((11,2.6,2.9),(0,0,.5),M('#f2f2f0',.3,coat=.6),parent=g,bev=.2);box((10.6,2.64,.5),(0,0,.9),M('#b3261e',.3),parent=g,bev=0);box((10.2,2.66,1.1),(0,0,1.9),winL if night else winD,parent=g,bev=0)
def street_lamp(x,y,rz,lit=True):
    g=grp((x,y,.2),rz);cyl(.09,6.4,(0,0,0),M('#4d5258',.5,.5),.06,8,g);box((1.5,.12,.1),(.7,0,6.3),M('#4d5258',.5,.5),parent=g,bev=0);box((.7,.3,.12),(1.3,0,6.2),M('#ffd9a0',emit=30 if night else 8 if dusk else 0),parent=g,bev=0)
    if night and lit: lamp((1.3,0,5.9),420,(1,.72,.42),.3,g)
special={(-2,1),(-1,1),(-2,2),(-1,2),(0,0),(0,-1),(1,0),(-1,0),(0,1)}
for i in range(-7,8):
    for j in range(-6,9):
        x,y=i*P,j*P;sx=.77*x+.64*y;sd=-.64*x+.77*y
        if abs(sx)>150 or sd<-95 or sd>230: continue
        big=(i,j) in {(-2,1),(-1,1),(-2,2),(-1,2)}
        if not big: box((P-RW+2.6,P-RW+2.6,.2),(x,y,0),cal,bev=.08)
        near=abs(sx)<75 and sd<120
        # faixas
        if near or 1:
            for k in range(-4,5):
                if i!=-2 or j not in(1,2): box((.18,1.7,.02),(x+P/2,y+k*3.6,0),M('#e8e2cf'),bev=0)
                if j!=1 or i not in(-2,-1): box((1.7,.18,.02),(x+k*3.6,y+P/2,0),M('#e8e2cf'),bev=0)
        if near and not big:
            for sx_,sy_,r in((13,13,0),(-13,-13,math.pi)): street_lamp(x+sx_,y+sy_,r)
            for k in range(5): box((.5,3,.02),(x-4+k*1.6+0,y-P/2,0),M('#efeae0'),bev=0) if False else None
        if (i,j) in special: continue
        box((P-RW-1,P-RW-1,.06),(x,y,.2),grass if R.random()<.7 else cal,bev=0)
        t=R.random()
        if sd>95 and t<.6 or (t<.2 and sd>20):
            for a in(-1,1): tower(x+a*6.2,y+R.uniform(-3,3),R.choice([0,math.pi]),9,R.uniform(9,13),R.randint(5,9 if sd<95 else 14),R.choice(['#e5d9c4','#c9b9a4','#d8dfe2','#c98e6a','#eeeae0','#a9b7bd']))
        else:
            for a in(-1,0,1):
                for s in(-1,1):
                    if R.random()<.93: house(x+a*8.3,y+s*7,0 if s<0 else math.pi,R.uniform(6.4,7.4),R.uniform(7,9))
        if near:
            for _ in range(3): tree((x+R.choice([-11.6,11.6]),y+R.uniform(-11,11),.2),R.uniform(.7,1.05))
        elif R.random()<.7: tree((x+R.choice([-1,1])*11.5,y+R.uniform(-9,9),.2),1.1)
        for _ in range(2 if near else 1):
            if R.random()<.6: car(x+P/2+R.choice([-2.2]),y+R.uniform(-10,10),-math.pi/2)
            if R.random()<.5: car(x+R.uniform(-10,10),y-P/2-2.1,0)
# ---- praça + campinho (0,0)
box((24,24,.08),(0,0,.2),grass,bev=0);box((26,2.6,.04),(0,0,.28),cal,rz=.78,bev=0);box((26,2.6,.04),(0,0,.28),cal,rz=-.78,bev=0);cyl(4.4,.12,(0,0,.24),cal,seg=40);cyl(2.3,.7,(0,0,.3),M('#ddd6c6'),seg=32);cyl(2,.1,(0,0,.92),M('#4fa3c4',.05,coat=1),seg=32);cyl(.35,1.6,(0,0,.9),M('#ddd6c6'),.2)
for a in range(8):
    t=a*math.pi/4+.39;tree((math.cos(t)*9.2,math.sin(t)*9.2,.25),R.uniform(.75,1));
    if a%2: b=grp((math.cos(t+.39)*5.6,math.sin(t+.39)*5.6,.3),t+.39+math.pi/2);box((2,.6,.12),(0,0,.45),M('#7a5230'),parent=b,bev=.02);box((2,.1,.5),(0,.3,.6),M('#7a5230'),parent=b,bev=.02)
for _ in range(12):
    t=R.random()*6.28;r=R.uniform(3.2,8);person((math.cos(t)*r,math.sin(t)*r,.3),R.random()*6.28,R.choice(['parado','andar','andar','abraco']),sc=1.25,col=lin(R.choice(['#e9e9ea','#d9825b','#2a4f86','#d9a520','#17171a','#5d8a4a'])))
# ---- boteco (0,-1)
bx,by=0,-P;box((24,24,.08),(bx,by,.2),cal,bev=0)
b=grp((bx+2,by+5,.25));box((18,11,4.6),(0,0,0),M('#e9b04a',.85),parent=b);box((18.05,11.05,1.3),(0,0,0),M('#b3261e',.6),parent=b);box((18.5,11.5,.7),(0,0,4.6),M('#f7efdd'),parent=b)
for q in(-6,-2,2,6): box((3.2,.15,3),(q,-5.52,.2),winL if night or dusk else M('#40291a',.4),parent=b,bev=0)
for q in(-3,0,3): box((.15,2.4,2.4),(9.02,q,.7),winL if night or dusk else winD,parent=b,bev=0)
for q in range(18): mesh([(0,0,0),(1.03,0,0),(1.03,-3.4,-1),(0,-3.4,-1)],[(0,1,2,3)],M('#c8261c' if q%2 else '#fbf4e4'),(-9.2+q*1.03,-5.5,4.2),parent=b)
plane(11,2.2,img('tex/bar.png',emit=2.4 if night else .8 if dusk else 0),(0,-5.85,6.1),(math.pi/2,0,0),b)
plane(9,1.8,img('tex/bar.png',emit=2.4 if night else .8 if dusk else 0),(9.35,0,6),(math.pi/2,0,math.pi/2),b)
for q in range(-1,5):
    for r in range(2):
        tx,ty=bx-8+q*4.2,by-3.6-r*4.3
        if abs(tx-bx)>11.5: continue
        cyl(.75,.08,(tx,ty,1.05),M('#d9b21e',.4),seg=18);cyl(.08,1,(tx,ty,.28),M('#999999'),seg=8)
        if (q+r)%2==0: cyl(.05,2.9,(tx,ty,.3),M('#dddddd'),seg=8);cyl(2,.75,(tx,ty,2.9),M('#d9b21e' if q%3 else '#c8261c',.6),.05,10)
        for a in range(4):
            if R.random()<.8:
                t=a*1.57+.4;box((.55,.55,.5),(tx+math.cos(t)*1.25,ty+math.sin(t)*1.25,.28),M('#f0c63a'),bev=.05,rz=t)
                person((tx+math.cos(t)*1.3,ty+math.sin(t)*1.3,.28),t-math.pi/2,R.choice(['parado','parado','palmas','abraco','bracos']),sc=1.2)
if night or dusk:
    for q in range(26):
        t=q/25;z=4.6-1.1*math.sin(t*math.pi*3)**2
        o=cyl(.13,.24,(bx-10+t*21,by-9.6,z),M('#ffd080',emit=40),seg=8)
    for q in(-7,0,7): lamp((bx+q,by-5,3.6),500 if night else 180,(1,.68,.34),.5)
for q in(-10.5,11): cyl(.08,4.7,(bx+q,by-9.6,.25),M('#5a4632'),seg=8)
tree((bx-10,by+9,.25),1)
# ---- casa do jogador (1,0)
hx,hy=P,0;box((24,24,.08),(hx,hy,.2),grass,bev=0)
h=grp((hx+1,hy+3,.25));wm=M('#f4ead6',.85);box((12,9,6.6),(0,0,0),wm,parent=h);gable(12,9,2.8,(0,0,6.6),TEL[0],.8,h)
for s in(-1,1): mesh([(s*6,-4.5,0),(s*6,4.5,0),(s*6,0,2.4)],[(0,1,2)],wm,(0,0,6.6),parent=h)
box((5,5,3.1),(-8.4,-1,0),M('#e8d9bd',.85),parent=h);box((5.4,5.4,.3),(-8.4,-1,3.1),M('#fbfbf7'),parent=h);box((3.6,.14,2.4),(-8.4,-3.55,0),M('#8a5a34',.5),parent=h,bev=.03)
box((1.4,.18,2.5),(-3,-4.55,0),M('#a33a25',.4),parent=h,bev=.03);gable(3,2,.8,(-3,-5.3,3),TEL[0],.3,h)
for xx,z in((.4,1),(3.8,1),(-3.6,4.2),(0,4.2),(3.8,4.2)): box((2.2,.14,1.8),(xx,-4.53,z),M('#fbfbf7'),parent=h,bev=.03);box((1.9,.14,1.5),(xx,-4.6,z+.15),winL if night or dusk else winD,parent=h,bev=0)
for y_,z in((-2,1),(2,1),(-2,4.2),(2,4.2)): box((.14,1.9,1.5),(6.05,y_,z),winL if night or dusk else winD,parent=h,bev=0)
# bandeira do time na sacada
for q in range(5): box((.06,1.9,.36),(6.2,0,3.1+q*.36),M('#f5f5f5' if q%2 else '#0d0d0f'),parent=h,bev=0)
for q in range(17): box((.12,.12,1),(hx-11.4+q*1.42,hy-11.6,.28),M('#fbfbf7'),bev=.02)
box((23,.1,.12),(hx,hy-11.6,1.05),M('#fbfbf7'),bev=0);box((1.6,7,.05),(hx-2,hy-8,.27),cal,bev=0)
tree((hx+9,hy-7,.25),1.15);tree((hx+10,hy+9,.25),1);tree((hx-10,hy+9,.25),1.05);car(hx-7.4,hy-7.5,-math.pi/2,'#b3261e')
person((hx-1.6,hy-7,.3),.2,'v',sc=1.35,col=lin('#17171a'))
if night: lamp((hx-2,hy-3.4,3),160,(1,.7,.4),.3);lamp((hx+3,hy-4,3.2),120,(1,.7,.4),.5)
for _ in range(16): cyl(.22,.35,(hx+R.uniform(1,10),hy-10.6+R.uniform(-.4,.4),.26),M(R.choice(['#e0527a','#f0c63a','#f5f5f5','#e2673a'])),.1,8)
# ---- trabalho (-1,0)
wx,wy=-P,0;box((24,24,.08),(wx,wy,.2),cal,bev=0)
tower(wx-1,wy+2,0,16,14,9,'#2d4a63',True);box((18,16,1),(wx-1,wy+2,.2),M('#d9d5cb'));box((9,3.6,.35),(wx-1,wy-7,3.6),M('#17324f',.4));plane(8,1.5,img('tex/trab.png',emit=2 if night else 0),(wx-1,wy-8.85,4.5),(math.pi/2,0,0))
plane(8,1.5,img('tex/trab.png',emit=2 if night else 0),(wx+7.2,wy+2,26.6),(math.pi/2,0,math.pi/2))
for q in(-5,3): cyl(.15,3.4,(wx+q,wy-8.4,.25),M('#d9d5cb'),seg=10)
for q in(-9,9): palm((wx+q,wy-9.5,.25),.8)
tower(wx+0,wy,0,.1,.1,1,'#2d4a63') if False else None
for q in range(6): person((wx+R.uniform(-9,9),wy-10+R.uniform(-1,1),.3),R.choice([1.57,-1.57]),'andar',sc=1.25,col=lin(R.choice(['#e9e9ea','#9cb4cf','#2a4f86'])))
# ---- mercado (0,1)
mx,my=0,P;box((24,24,.08),(mx,my,.2),asf,bev=0);m=grp((mx+1,my+5,.25));box((20,11,5.4),(0,0,0),M('#f1efe8',.8),parent=m);box((20.3,11.3,1.5),(0,0,4.4),M('#1d7a46',.5),parent=m);box((14,.14,3),(0,-5.55,.3),winC if night else winD,parent=m,bev=0)
plane(8,1.9,img('tex/merc.png',emit=2.4 if night else .5 if dusk else 0),(0,-5.75,5.2),(math.pi/2,0,0),m);plane(8,1.9,img('tex/merc.png',emit=2.4 if night else .5 if dusk else 0),(10.25,0,5.2),(math.pi/2,0,math.pi/2),m)
if night: lamp((mx,my-2.5,3.4),260,(.85,.93,1),.6)
for q in range(5): 
    if q!=2: car(mx-8+q*4.2,my-7,math.pi/2)
tree((mx-11,my-10.5,.25),.9);tree((mx+11,my-10.5,.25),.9)
# ---- estádio (-1.5,1.5)
ex,ey=-1.5*P,1.5*P;box((P*2-RW+2.6,P*2-RW+2.6,.2),(ex,ey,0),cal,bev=.08)
A,B=21.5,16;st=grp((ex,ey,.2));n=72
def ring(prof,mat,a=A,b=B,parent=st,arcs=None):
    v=[];f=[];k=len(prof)
    for q in range(n):
        t=2*math.pi*q/n;c,s=math.cos(t),math.sin(t);e=.62;px=math.copysign(abs(c)**e,c);py=math.copysign(abs(s)**e,s)
        for r,z in prof: v.append((px*(a+r),py*(b+r),z))
    for q in range(n):
        for i in range(k-1): u=q*k+i;w_=((q+1)%n)*k+i;f.append((u,w_,w_+1,u+1))
    return mesh(v,f,mat,parent=parent)
pr=[(-4.5,.6)]
for q in range(9): pr+=[(-4.5+q*.72,1+q*.62),(-4.5+(q+1)*.72,1+q*.62)]
ring(pr,M('#c9ccd2',.8));pr=[(1.9,7.2)]
for q in range(7): pr+=[(2.2+q*.62,7.6+q*.75),(2.2+(q+1)*.62,7.6+q*.75)]
ring(pr,M('#3a3c44',.8));ring([(7,0),(7.2,9),(7.6,13.6),(6.4,13.6)],M('#eef0f2',.45))
ring([(7.35,2.2),(7.45,3.6)],M('#17171a',.5));ring([(7.65,10.2),(7.72,11.4)],M('#17171a',.5));ring([(7.3,6),(7.42,8.4)],winC if night else M('#5b7183',.15,coat=1))
ring([(8.2,14.2),(7.6,14.7),(0.2,15.6),(0,15.3),(7.4,13.9),(8.2,14.2)],M('#f6f7f8',.35))
for q in range(36):
    t=2*math.pi*q/36;c,s=math.cos(t),math.sin(t);e=.62;px=math.copysign(abs(c)**e,c);py=math.copysign(abs(s)**e,s);cyl(.22,14,(px*(A+8.1),py*(B+8.1),0),M('#d5d9dd',.5),seg=8,parent=st)
FX,FY=30,20
for q in range(10): box((FX/10,FY,.1),(-FX/2+FX/20+q*FX/10,0,.35),M('#3f9a3a' if q%2 else '#4fae45',.9),parent=st,bev=0)
box((FX+5,FY+4.5,.1),(0,0,.24),M('#3b8a36',.9),parent=st,bev=0);wl=M('#ffffff',.8)
for a in((FX-2,.18,0,-FY/2+1),(FX-2,.18,0,FY/2-1),(.18,FY-2,-FX/2+1,0),(.18,FY-2,FX/2-1,0),(.18,FY-2,0,0),(.16,9,-FX/2+5,0),(.16,9,FX/2-5,0),(4,.16,-FX/2+3,4.5),(4,.16,-FX/2+3,-4.5),(4,.16,FX/2-3,4.5),(4,.16,FX/2-3,-4.5)): box((a[0],a[1],.02),(a[2],a[3],.46),wl,parent=st,bev=0)
mesh([(math.cos(t*.2094)*r,math.sin(t*.2094)*r,.48) for t in range(30) for r in(2.6,2.78)],[(2*t,2*((t+1)%30),2*((t+1)%30)+1,2*t+1) for t in range(30)],wl,parent=st)
for s in(-1,1):
    for q in(-1.4,1.4): box((.12,.12,1.6),(s*(FX/2-1),q,.45),wl,parent=st,bev=0)
    box((.12,2.9,.12),(s*(FX/2-1),0,2),wl,parent=st,bev=0)
lit=T=='jogo' or dusk
R_=R;R=random.Random(11)
if T in('jogo',):
    dots=[[],[]]
    for q in range(16):
        rr=(-4.5+q*.72+.4,1+q*.62) if q<9 else (2.2+(q-9)*.62+.35,7.6+(q-9)*.75)
        for k in range(230):
            if R.random()<.12: continue
            t=2*math.pi*(k+R.random()*.5)/230;c,s=math.cos(t),math.sin(t);e=.62;px=math.copysign(abs(c)**e,c);py=math.copysign(abs(s)**e,s);dots[int(R.random()<.45)].append((px*(A+rr[0]),py*(B+rr[0]),rr[1]))
    for l,c in zip(dots,('#f2f2f2','#121214')):
        v=[];f=[]
        for x,y,z in l:
            b0=len(v);r=.21;v+=[(x-r,y-r,z),(x+r,y-r,z),(x+r,y+r,z),(x-r,y+r,z),(x,y,z+.95)];f+=[(b0,b0+1,b0+4),(b0+1,b0+2,b0+4),(b0+2,b0+3,b0+4),(b0+3,b0,b0+4)]
        mesh(v,f,M(c),parent=st)
for sx_ in(-1,1):
    for sy_ in(-1,1):
        px,py=sx_*(A+5.5),sy_*(B+6);cyl(.45,24,(px,py,0),M('#c5c9ce',.4,.5),.28,10,st);g=grp((px,py,23.5),math.atan2(-sy_*B,-sx_*A),st);box((.5,5,3),(0,0,0),M('#2a2c30'),parent=g)
        for a in range(4):
            for c in range(3): box((.12,.9,.7),(.3,-1.8+a*1.2,.25+c*.92),M('#f4f8ff',emit=60 if T=='jogo' else 14 if dusk else 0),parent=g,bev=0)
        if T=='jogo': spot((ex+px,ey+py,24),(ex-sx_*3,ey-sy_*2,0),60000,(.93,.97,1),1.0,1.2)
if T=='noite': lamp((ex,ey,9),2500,(.7,.8,1),5)
if T=='jogo': lamp((ex,ey,13),12000,(.9,.95,1),6)
if T!='noite':
    k=110 if T=='jogo' else 26
    for _ in range(k):
        t=R.uniform(-2.6,.9);r=R.uniform(1.12,1.28);person((ex+math.cos(t)*(A+9)*r,ey+math.sin(t)*(B+9)*r,.25),R.random()*6.28,R.choice(['andar','andar','v','bracos','abraco']),sc=1.3)
R=R_
for q in range(8):
    x_=ex-26+q*7.4;y_=ey-29.2;cyl(.07,6.5,(x_,y_,.2),M('#dddddd',.4,.5),seg=8);v=[(i*.35,math.sin(i*.9+q)*.22,z) for i in range(8) for z in(4.4,6.4)];mesh(v,[(2*i,2*i+2,2*i+3,2*i+1) for i in range(7)],M('#f2f2f2' if q%2 else '#121214'),(x_,y_,0),smooth=True)
for q in range(5): tree((ex+29.6,ey-20+q*9.5,.2),.85)
bus(ex+4,ey-P-2.2,math.pi)
if T=='jogo': bus(ex+18,ey-P-2.2,math.pi)
# pedestres
for _ in range(46):
    i,j=R.randint(-1,2),R.randint(-2,1);s=R.choice([-1,1]);x,y=i*P,j*P
    if R.random()<.5: person((x+s*12.6,y+R.uniform(-12,12),.22),R.choice([0,math.pi]),'andar',sc=1.25,col=lin(R.choice(['#e9e9ea','#d9825b','#2a4f86','#d9a520','#17171a','#c8261c'])))
    else: person((x+R.uniform(-12,12),y+s*12.6,.22),R.choice([1.57,-1.57]),'andar',sc=1.25,col=lin(R.choice(['#e9e9ea','#d9825b','#2a4f86','#d9a520','#17171a','#c8261c'])))
for x,y,r in((P/2-2,-20,-1.57),(P/2+2.2,8,1.57),(-P/2-2,-26,-1.57),(-P/2+2.2,14,1.57),(10,-P/2-2.1,0),(-12,-P/2+2.1,math.pi),(24,P/2-2.1,0),(P+4,-P/2+2.1,math.pi),(P+12,-P/2-2.1,0),(P*1.5-2,6,-1.57)): car(x,y,r)
if T=='dia': world((.42,.6,.95,1),.75);sun(4.2,(.75,.12,.35),(1,.93,.82),.03);ex_=.05
elif T=='tarde': world((.42,.36,.55,1),.6);sun(4.6,(1.18,.0,1.05),(1,.52,.24),.04);ex_=.15
else: world((.045,.075,.2,1),1.0 if T=='noite' else .9);sun(.35,(.7,.2,-.5),(.5,.65,1),.1);ex_=.12
a=math.radians(40);d=Vector((-math.sin(a),math.cos(a),0));land=W>H
tgt=d*(17 if land else 23)+Vector((math.cos(a),math.sin(a),0))*(4 if land else 1);D=265;el=math.radians(41)
c=cam(tgt-d*D*math.cos(el)+Vector((0,0,D*math.sin(el))),tgt,84 if land else 72,D,.45)
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view as wc
S.render.resolution_x=W;S.render.resolution_y=H
for n_,p in dict(casa=(hx+1,hy+3,11),trabalho=(wx-1,wy+2,31),boteco=(bx+2,by+5,8.5),mercado=(mx+1,my+5,8),estadio=(ex,ey,17),praca=(0,0,6)).items():
    q=wc(S,c,Vector(p));print('PIN',n_,round(q.x*100,1),round((1-q.y)*100,1))
if OUT!='-': render(OUT,W,H,SPP,ex_)
