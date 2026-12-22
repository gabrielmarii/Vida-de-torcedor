import sys;from lib import *
C=sys.argv[1];W,H,SPP=int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]);OUT=sys.argv[5];land=W>H
S=reset();load_people('LP',['parado','andar','bracos','v','punho','palmas','peito','pulo','mastro','abraco','cachecol'])
WH,BK=lin('#e9e9ea'),lin('#141417')
def card(tex,col,emit,alpha,loc,w,h,camloc):
    """cartão transparente sempre de frente para a câmera"""
    m=bpy.data.materials.new('k');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();o=nt.nodes.new('ShaderNodeOutputMaterial');mx=nt.nodes.new('ShaderNodeMixShader');tr=nt.nodes.new('ShaderNodeBsdfTransparent');em=nt.nodes.new('ShaderNodeEmission');t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(f'tex/{tex}.png',check_existing=True);ma=nt.nodes.new('ShaderNodeMath');ma.operation='MULTIPLY';ma.inputs[1].default_value=alpha
    mu=nt.nodes.new('ShaderNodeMix');mu.data_type='RGBA';mu.blend_type='MULTIPLY';mu.inputs[0].default_value=1;mu.inputs[7].default_value=(*col,1);nt.links.new(t.outputs[0],mu.inputs[6]);nt.links.new(mu.outputs[2],em.inputs[0]);em.inputs[1].default_value=emit
    nt.links.new(t.outputs[1],ma.inputs[0]);nt.links.new(ma.outputs[0],mx.inputs[0]);nt.links.new(tr.outputs[0],mx.inputs[1]);nt.links.new(em.outputs[0],mx.inputs[2]);nt.links.new(mx.outputs[0],o.inputs[0])
    p=plane(w,h,m,loc);v=Vector(loc)-Vector(camloc);p.rotation_euler=v.to_track_quat('-Z','Y').to_euler();p.visible_shadow=False;p.visible_diffuse=False;p.visible_glossy=False;return p
def smoke(loc,s,col,emit,alpha,cl): return card(f'smoke{R.randint(0,2)}',col,emit,alpha,loc,s,s*R.uniform(.8,1.1),cl)
def flag(loc,w,h,rz,style=0,pole=3.2,tilt=0,hold=1.2):
    g=grp(loc,rz);g.rotation_euler=(tilt,R.uniform(-.25,.25),rz);cyl(.022,pole+h,(0,0,-hold),M('#d8d2c4',.5),seg=8,parent=g);n=22;st=6;ph=R.random()*6;am=.1*w
    def pt(i,q):
        t=i/n;return(t*w*.95+.02,math.sin(t*7+ph+q*.4)*am*t**.7+math.sin(t*13+ph*2)*am*.25*t,pole-hold+q/st*h-.18*t*t*h+math.sin(t*5+ph)*.05*h*t)
    for q in range(st):
        v=[pt(i,q+d) for i in range(n+1) for d in(0,1)];c='#ececec' if (q%2 if style==0 else (1 if style==1 else 0)) else '#101012'
        mesh(v,[(2*i,2*i+2,2*i+3,2*i+1) for i in range(n)],M(c,.8),parent=g,smooth=True)
    return g
def confetti(n,bx,cols=('#f4f4f4','#f4f4f4','#1a1a1c','#ffd35a')):
    for c in cols:
        v=[];f=[]
        for _ in range(n//len(cols)):
            p=Vector([R.uniform(*b) for b in bx]);r=Matrix.Rotation(R.random()*6.28,3,Vector((R.random()-.5,R.random()-.5,R.random()-.5)).normalized());s=R.uniform(.018,.034);b0=len(v);v+=[p+r@Vector(q) for q in((-s,-s*1.7,0),(s,-s*1.7,0),(s,s*1.7,.012),(-s,s*1.7,0))];f.append((b0,b0+1,b0+2,b0+3))
        mesh(v,f,M(c,.6))
def scarf(p,pose='cachecol',sc=1):
    """faixa esticada entre as mãos"""
    w=.86*sc;n=12;z=1.86*sc
    for q in range(9): 
        x0=-w/2+q*w/9;v=[(x0+(w/9)*i/2,-.12-.02*math.sin(q),z+.1*((x0+(w/9)*i/2)/(w/2))**2-.05+d*.2) for i in range(3) for d in(0,1)];mesh(v,[(0,2,3,1),(2,4,5,3)],M('#f0f0f0' if q%2 else '#111113',.95),parent=p)
def number(p,sc=1): plane(.26,.26,img('tex/num.png'),(0,.187,1.2),(math.pi/2,0,math.pi),p)
def firework(loc,r,col,n=70,e=60):
    v=[];f=[];
    for _ in range(n):
        d=Vector((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1))).normalized()
        for t0,t1,w in((.35,.7,.02),(.7,1,.05)):
            a=Vector(loc)+d*r*t0-Vector((0,0,r*.18*t0*t0));b=Vector(loc)+d*r*t1-Vector((0,0,r*.18*t1*t1));s=d.cross(Vector((0,1,0))).normalized()*r*w*.13;u=d.cross(s).normalized()*r*w*.13;b0=len(v);v+=[a+s*.3,a-s*.3,b-s,b+s,b+u,b-u];f+=[(b0,b0+1,b0+2,b0+3),(b0,b0+4,b0+5)]
    mesh(v,f,M(col,emit=e))
def sq(t,a,b,e): c,s=math.cos(t),math.sin(t);return math.copysign(abs(c)**e,c)*a,math.copysign(abs(s)**e,s)*b
def arc(E,A,B,N=2400):
    p=[sq(6.28319*q/N,A,B,E) for q in range(N+1)];L=[0]
    for a,b in zip(p,p[1:]): L.append(L[-1]+math.hypot(b[0]-a[0],b[1]-a[1]))
    import bisect
    return L[-1],lambda f:p[min(N,bisect.bisect_left(L,(f%1)*L[-1]))]
def arena(camloc,skip,rows=26,flags=40):
    A,B,E=62,43,.42;con=M('#7d828c',.8);n=140
    prof=[(0,1.1)]
    for q in range(rows): prof+=[(q*.8,1.1+q*.52),(q*.8+.8,1.1+q*.52)]
    prof+=[(rows*.8+.3,1.1+rows*.52+4)]
    def ring(prof,mat):
        v=[];f=[];k=len(prof)
        for q in range(n):
            x,y=sq(6.28319*q/n,1,1,E)
            for r,z in prof: v.append((x*(A+r),y*(B+r),z))
        for q in range(n):
            for i in range(k-1): u=q*k+i;w_=((q+1)%n)*k+i;f.append((u,w_,w_+1,u+1))
        return mesh(v,f,mat)
    ring(prof,con);T_=rows*.8;Z=1.1+rows*.52
    ring([(T_-9,Z+11),(T_+6,Z+9.5),(T_+6,Z+10.3),(T_-9,Z+12),(T_-9,Z+11)],M('#c9ced6',.5,.2));ring([(T_+3,Z),(T_+3,Z+10)],M('#20232b'))
    ring([(-1.2,0),(-1.2,1.05)],M('#e8eaee',.5));ring([(T_-9.05,Z+11),(T_-9.05,Z+11.8)],M('#101114'))
    # refletores na borda da cobertura
    for q in range(64):
        x,y=sq(6.28319*q/64,A+T_-9.2,B+T_-9.2,E);o=box((1.7,.3,.8),(x,y,Z+10.6),M('#f2f7ff',emit=55),rz=math.atan2(y,x)+math.pi/2,bev=0)
    # placas de LED
    for q in range(40):
        t=6.28319*q/40;x,y=sq(t,56,37.5,.12)
        x2,y2=sq(t+6.28319/40,56,37.5,.12);l=math.hypot(x2-x,y2-y);box((l*.97,.15,.95),((x+x2)/2,(y+y2)/2,0),M(['#f0f0f0','#101013','#c8261c','#f0f0f0'][q%4],emit=1.4),rz=math.atan2(y2-y,x2-x),bev=0)
    # torcida
    per=430
    for r in range(rows):
        Lt,at=arc(E,A+r*.8+.4,B+r*.8+.4);N=int(Lt/.84)
        for q in range(N):
            if R.random()<.05: continue
            x,y=at((q+R.random()*.3)/N)
            if skip(x,y): continue
            person((x,y,1.1+r*.52),math.atan2(y,x)-math.pi/2+R.uniform(-.3,.3),R.choice(POSES),sc=1.05,col=R.choice([WH,WH,BK,BK,WH]))
    for q in range(flags):
        t=R.random()*6.28;r=R.randint(3,rows-3);x,y=sq(t,A+r*.8,B+r*.8,E)
        if not skip(x,y): flag((x,y,1.1+r*.52+1.3),R.uniform(3,4.6),R.uniform(2,2.8),R.random()*6.28,R.choice([0,0,1,2]),3.5)
    # gramado
    for q in range(18): box((108/18,72,.1),(-54+3+q*6,0,-.1),noisy('#2f8a33','#3a9a3b',2.5) if q%2 else noisy('#46a845','#52b54e',2.5),bev=0)
    mesh([(-80,-60,-.03),(80,-60,-.03),(80,60,-.03),(-80,60,-.03)],[(0,1,2,3)],noisy('#2a6b2f','#317a35',2))
    w=M('#ffffff',.7,emit=.25);L=lambda sx,sy,x,y:box((sx,sy,.012),(x,y,.002),w,bev=0)
    L(105,.14,0,34);L(105,.14,0,-34);L(.14,68,0,0)
    for s in(-1,1):
        L(.14,68,s*52.5,0);L(.14,40.3,s*36,0);L(16.5,.14,s*44.25,20.15);L(16.5,.14,s*44.25,-20.15);L(.14,18.3,s*47,0);L(5.5,.14,s*49.75,9.15);L(5.5,.14,s*49.75,-9.15);goal(s)
    mesh([(math.cos(t*.0982)*r,math.sin(t*.0982)*r,.014) for t in range(64) for r in(9.08,9.22)],[(2*t,2*((t+1)%64),2*((t+1)%64)+1,2*t+1) for t in range(64)],w)
    for x in(-1,1):
        for y in(-1,1): spot((x*62,y*42,34),(x*12,y*6,0),190000,(.95,.98,1),1.5,1.5,.6)
    lamp((0,0,40),60000,(.9,.95,1),12)
def goal(s):
    m=M('#ffffff',.3,emit=.2);x=s*52.5
    for y in(-3.66,3.66): cyl(.07,2.44,(x,y,0),m,seg=10)
    cyl(.07,7.46,(x,-3.73,2.44),m,seg=10,rot=(-math.pi/2,0,0));nt=M('#f4f4f4',.8)
    v=[];e=[]
    def ln(a,b): 
        a,b=Vector(a),Vector(b);d=(b-a).normalized();u=d.cross(Vector((.3,.5,.8))).normalized()*.012;b0=len(v);v.extend([a-u,a+u,b+u,b-u]);e.append((b0,b0+1,b0+2,b0+3))
    for q in range(38): y=-3.7+q*.2;ln((x+s*2,y,0),(x+s*1.6,y,2.3));ln((x+s*1.6,y,2.3),(x,y,2.44))
    for q in range(13): z=q*.19;ln((x+s*(2-.4*z/2.3),-3.7,z),(x+s*(2-.4*z/2.3),3.7,z))
    for sy in(-3.7,3.7):
        for q in range(10): ln((x+s*q*.2,sy,0),(x+s*q*.2,sy,2.4-.03*q))
        for q in range(12): ln((x,sy,q*.2),(x+s*(2-.05*q),sy,q*.2))
    mesh(v,e,nt)
if C=='chegada':
    gradworld([(0,'#3a2a45'),(.5,'#ff9a5a'),(.56,'#e8697a'),(.68,'#5a4a86'),(1,'#1d2350')],.75);sun(2.2,(1.35,0,.55),(1,.55,.3),.05)
    cl=Vector((.2,-3.6,1.85));cam(cl,(0,30,8.6 if not land else 5.4),29 if not land else 33,3.6,3.2)
    mesh([(-80,-20,0),(80,-20,0),(80,260,0),(-80,260,0)],[(0,1,2,3)],noisy('#3a3940','#4b4a52',1.5,.55,.15))
    # estádio ao fundo
    g=grp((0,122,0));n=90;AA,BB=52,34
    def ring(prof,mat):
        v=[];f=[];k=len(prof)
        for q in range(n):
            x,y=sq(6.28319*q/n,1,1,.62)
            for r,z in prof: v.append((x*(AA+r),y*(BB+r),z))
        for q in range(n):
            for i in range(k-1): u=q*k+i;w_=((q+1)%n)*k+i;f.append((u,w_,w_+1,u+1))
        return mesh(v,f,mat,parent=g)
    ring([(0,0),(0,30)],M('#e6e8ec',.5));ring([(.3,5),(.4,8.4)],M('#ffe2ae',emit=2.6));ring([(.3,12),(.5,15.4)],M('#ffe2ae',emit=2));ring([(.3,19),(.5,24)],M('#15151a'));ring([(2.5,29.5),(2.5,31.4),(-14,35),(-14,34),(2.5,29.5)],M('#f3f4f6',.4))
    for q in range(60): x,y=sq(6.28319*q/60,AA+1,BB+1,.62);cyl(.5,30,(x,y,0),M('#f3f4f6',.5),seg=8,parent=g)
    for x in((-44,44,-20,20) if land else (-21,21,-10,10)):
        cyl(.7,46,(x,-26 if abs(x)>20.5 else 24,0),M('#8a8f96'),seg=8,parent=g);b=grp((x,(-26 if abs(x)>20.5 else 24),45),0,g)
        for a in range(5):
            for c in range(4): box((1.7,.3,1.3),(-4+a*2,-.4,c*1.6),M('#f6f9ff',emit=45),parent=b,bev=0)
        card('glow',(.85,.92,1),1.8,.9,(x,122+(-26 if abs(x)>20.5 else 24)-2,48),42,42,cl)
    f_=plane(26,4,img('tex/faixa.png',emit=.7),(0,86.4,21.6),(math.pi/2,0,0))
    # casas e barracas nas laterais
    for s in(-1,1):
        for q in range(12):
            y=2+q*8.4;h=R.uniform(4,8.5);x=s*(9.6+R.uniform(0,.6)+3.5);box((7,8,h),(x,y,0),M(R.choice(['#d9825b','#e9b872','#8fb6b0','#c9b9a4','#e6a79a']),.9));gable(7,8,1.8,(x,y,h),noisy('#8d3f28','#b0573a',3),rz=0) if R.random()<.5 else box((7.3,8.3,.4),(x,y,h),M('#efe9dc'))
            for z in range(int(h//3)):
                for a in(-2.2,1.8): box((.1,1.5,1.4),(x-s*3.53,y+a,z*3+1),M('#ffcf85',emit=3.2) if R.random()<.6 else M('#2c3d4e',.2),bev=0)
            if q%2==0: flag((x-s*3.4,y+1,h-1.5),2.6,1.7,-math.pi/2 if s<0 else math.pi/2,R.choice([0,1]),1.4,hold=.6)
        for q in range(3):
            y=3+q*7.5;x=s*6.6;c=R.choice(['#c8261c','#d9b21e','#1d7a46'])
            for a in(-1.2,1.2):
                for b in(-1,1): cyl(.03,2.3,(x+b*.9,y+a,0),M('#bbbbbb'),seg=6)
            for z in range(6): mesh([(-1.2,-1.5+z*.5,2.3),(0,-1.5+z*.5,2.85),(1.2,-1.5+z*.5,2.3),(-1.2,-1+z*.5,2.3),(0,-1+z*.5,2.85),(1.2,-1+z*.5,2.3)],[(0,1,4,3),(1,2,5,4)],M(c if z%2 else '#f5efe2'),(x,y,0))
            box((1.6,2.2,.95),(x,y,0),M('#8a5a34'));lamp((x-s*.4,y,2.1),130,(1,.68,.35),.12);cyl(.09,.16,(x,y-1.1,2.05),M('#ffd080',emit=60),seg=8);person((x+s*.95,y,0),s*1.57,'parado')
    for y in(9,22,36):
        for q in range(30): t=q/29;cyl(.06,.12,(-9.5+19*t,y,6.4-1.5*math.sin(t*math.pi)),M('#ffd080',emit=55),seg=6)
    for _ in range(520):
        y=R.uniform(2.6,9) if R.random()<.12 else R.uniform(6,92);x=R.uniform(-5.6,5.6)*(1+max(0,y-25)*.03)
        if y<6 and abs(x)<.8+.2*y: continue
        person((x,y,0),math.pi+R.uniform(-.25,.25),R.choice(['andar']*6+['v','bracos','abraco','punho']),'P' if y<14 else 'L')
    for x,y,s_ in((-3.9,7.5,0),(3.4,11,0),(-6,17,0),(5.6,20,2),(-5,26,2),(3.8,29,0),(-3.4,36,0),(5.6,38,0)): flag((x,y,1.7),3.4,2.2,R.choice([.2,-.2,2.9]),s_,3.1)
    p=person((-.42,0,0),math.pi+.05,'andar','P',which='m0',col=WH);number(p)
    person((.62,.25,0),math.pi-.1,'punho','P',which='f0',col=BK);person((1.55,.9,0),math.pi-.15,'andar','P',which='m1',col=BK);person((-1.75,1,0),math.pi+.2,'v','P',which='m2',col=BK)
    lamp((-3,-3,3.4),130,(1,.75,.55),1)
    for q in range(9): smoke((R.uniform(-8,8),R.uniform(34,100),R.uniform(3,12)),R.uniform(14,26),(1,.62,.5),.5,.4,cl)
    card('glow',(1,.75,.5),1.1,.6,(0,108,14),110,60,cl);ex=-.25
elif C=='hino':
    POSES=['peito','parado','cachecol','peito','bracos'];gradworld([(0,'#0a0d1c'),(.5,'#1c2547'),(1,'#080b1a')],.8)
    cl=Vector((-.12,-54.5,9.6));arena(cl,lambda x,y:y<-40 and abs(x)<62 or y<-30 and x<-30 and False);cam(cl,(0,-12,6.2) if not land else (0,-10,6.6),29 if not land else 31,3.4,3.2)
    # times perfilados
    for i in range(11): person((-13+i*1.05,-15,0),math.pi*0,'peito','P',col=WH,which='m0');person((2.6+i*1.05,-15,0),0,'abraco' if False else 'parado','P',col=lin('#1f58b5'),which='m0')
    for i in range(3): person((-.8+i*.95-.1,-15,0),0,'parado','P',col=lin('#e8d21d'),which='m0')
    # bandeirão no gramado
    n=20
    for q in range(8): mesh([(-14+28*i/n,-6+q*1.6+d*1.6,.45+.22*math.sin(i*.9+q+d)) for i in range(n+1) for d in(0,1)],[(2*i,2*i+2,2*i+3,2*i+1) for i in range(n)],M('#f0f0f0' if q%2 else '#0e0e10',.8),smooth=True)
    for i in range(26): person((-14.4+i*1.15,-6.6,0),math.pi,'parado');
    # degraus e galera na frente da câmera
    for r in range(9): box((90,1,.73),(0,-51.6+r,7.55-r*.73-.73),M('#6d727c',.8),bev=.03)
    fr=[(-.62,'peito','m0',WH),(.38,'cachecol','f0',BK),(1.12,'peito','m1',BK),(2.15,'cachecol','m2',WH),(3.15,'peito','f1',WH),(-1.95,'cachecol','m3',BK),(-2.95,'peito','f0',WH),(-4,'cachecol','m0',WH),(4.2,'cachecol','m0',BK),(5.2,'peito','m2',WH),(-5,'peito','m1',WH)]
    for r in range(5):
        for x,ps,wh,c in fr:
            if r==0 and abs(x-.6)>9: continue
            y=-51.6+r*.8*1.25;z=7.55-r*.52*1.4;P0=person((x+(r%2)*.5+R.uniform(-.1,.1),y,z),math.pi+R.uniform(-.1,.1),ps if r==0 else R.choice(['peito','cachecol','parado']),'P',which=wh if r==0 else None,col=c if r==0 else None)
            if r==0 and x==-.62: number(P0)
            if r==0 and ps=='cachecol': scarf(P0,sc=1 if wh[0]=='m' else .9)
    spot((0,-49,22),(0,-51,8),2600,(.9,.95,1),1.2,1);
    for q in range(5): smoke((R.uniform(-45,45),R.uniform(40,46),R.uniform(8,18)),R.uniform(16,26),(.9,.93,1),.5,.35,cl)
    for x in(-52,-26,0,26,52): card('glow',(.8,.9,1),1.5,.55,(x,52,25),26,26,cl)
    ex=-.35
elif C=='gol':
    POSES=['bracos','v','pulo','punho','bracos','abraco'];gradworld([(0,'#0a0d1c'),(.5,'#232a4d'),(1,'#080b1a')],.8)
    cl=Vector((-70.3,.0,8.6));arena(cl,lambda x,y:x<-59 and abs(y)<40,flags=60);cam(cl,(-38,0,5.6) if not land else (-38,0,5.4),25 if not land else 29,3.6,3.4)
    b=ob(bpy.data.meshes.new('b'));bpy.data.objects.remove(b)
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=3,radius=.16);me=bpy.data.meshes.new('bola');bm.to_mesh(me);bm.free();me.materials.append(M('#ffffff',.3));me.materials.append(M('#111111',.3));me.shade_smooth()
    for i,p in enumerate(me.polygons): p.material_index=1 if noise.noise(p.center*17)>.28 else 0
    ob(me,(-53.9,1.9,1.5))
    # jogadores comemorando
    for x,y,ps,rz in((-49.5,4.6,'bracos',-1.7),(-49,6,'v',-1.4),(-47.6,4.2,'pulo',-1.9),(-46,7,'punho',-1.2),(-44.5,3,'bracos',-1.5)): person((x,y,.0 if ps!='pulo' else .35),rz,ps,'P',col=WH,which='m0')
    for x,y,rz in((-51.4,-1.3,.6),(-45,-4,1.2),(-42.5,-8,.4)): person((x,y,0),rz,'parado','P',col=lin('#1f58b5' if x>-51 else '#e06a1b'),which='m0')
    for r in range(9): box((.95,80,.62),(-66.7+r*.95,0,6.3-r*.62-.62),M('#6d727c',.8),bev=.03)
    row0=[(.62,'bracos','m0',WH),(-.62,'pulo','f0',BK),(1.9,'v','m1',WH),(-1.85,'bracos','m2',BK),(3.1,'punho','f1',WH),(-3.2,'v','m3',BK),(4.6,'pulo','f0',WH),(-4.1,'bracos','m1',WH),(4.2,'v','m0',BK)]
    for r in range(6):
        for q in range(-9,10):
            y=q*1.02+(r%2)*.45+R.uniform(-.12,.12)
            if r==0:
                if abs(q)>4: continue
                y,ps,wh,c=row0[q+4]
            elif r>2 and abs(q)<3 and R.random()<.75: continue
            else: ps,wh,c=R.choice(['bracos','v','pulo','abraco','punho','bracos']),None,None
            o=person((-66.7+r*.95,y,6.3-r*.62+(R.uniform(.1,.35) if ps=='pulo' else 0)),-math.pi/2+math.pi+R.uniform(-.25,.25),ps,'P',which=wh,col=c)
            if r==0 and wh=='m0' and c==WH: number(o)
    for y,z,s_ in((-5.2,3.2,0),(5.4,3,0),(-8.5,3.4,2),(9,3.2,0)): flag((-61.5,y,z+1.2),3.2,2.1,R.choice([1.4,-1.5]),s_,2.4)
    confetti(5200,((-68,-46),(-13,13),(3,15)));spot((-60,0,24),(-66,0,6),3200,(.95,.97,1),1.4,1)
    for q in range(4): smoke((R.uniform(-60,-56),R.choice([-1,1])*R.uniform(5,13),R.uniform(4,8)),R.uniform(6,10),(1,1,1),.8,.6,cl)
    for y in(-8.5,9): lamp((-60,y,4.5),2200,(1,.25,.12),.2);cyl(.05,.5,(-60,y,4.3),M('#ff5a2a',emit=300),seg=8);[smoke((-59.6,y+R.uniform(-1,1),5+k*1.3),3.4+k*1.1,(1,.3,.18),1.5,.75,cl) for k in range(4)]
    for y in(-42,-21,0,21,42): card('glow',(.8,.9,1),1.6,.55,(58,y,25),26,26,cl)
    ex=-.35
elif C=='festa':
    gradworld([(0,'#0b0d1c'),(.5,'#2c2550'),(.62,'#141a3c'),(1,'#070a18')],1);sun(.25,(.8,0,-.6),(.5,.6,1),.1)
    cl=Vector((.35,-3.5,2.15));cam(cl,(0,14,6.1 if not land else 4.4),26 if not land else 29,5,3)
    mesh([(-90,-20,0),(90,-20,0),(90,220,0),(-90,220,0)],[(0,1,2,3)],noisy('#33323a','#45444d',1.5,.35,.15))
    # boteco à esquerda
    g=grp((-9.4,10,0),math.pi/2);box((16,9,5),(0,0,0),M('#e9b04a',.85),parent=g);box((16.1,9.1,1.3),(0,0,0),M('#b3261e',.6),parent=g);box((16.6,9.6,.6),(0,0,5),M('#f7efdd'),parent=g)
    g.location=(-11,10,0);g.rotation_euler.z=math.pi/2
    for q in(-5.5,-1.8,1.8,5.5): box((3,.15,3.1),(q,-4.52,.2),M('#ffc070',emit=1.1),parent=g,bev=0)
    for q in range(16): mesh([(0,0,0),(1.03,0,0),(1.03,-2.4,-.8),(0,-2.4,-.8)],[(0,1,2,3)],M('#c8261c' if q%2 else '#fbf4e4'),(-8.2+q*1.03,-4.5,4.3),parent=g)
    plane(10,2,img('tex/bar.png',emit=2),(0,-4.85,6.7),(math.pi/2,0,0),g)
    for s in(-1,1):
        for q in range(9):
            if s<0 and q<3: continue
            y=1+q*8;h=R.uniform(5,11);x=s*12.6;box((8,7.8,h),(x,y,0),M(R.choice(['#d9825b','#e9b872','#8fb6b0','#c9b9a4','#e6a79a']),.9));box((8.3,8,.4),(x,y,h),M('#efe9dc'))
            for z in range(int(h//3)):
                for a in(-2.2,1.8):
                    box((.1,1.5,1.4),(x-s*4.03,y+a,z*3+1),M('#ffc070',emit=1.1) if R.random()<.7 else M('#2c3d4e',.2),bev=0)
            if q%2: flag((x-s*3.9,y,h-1.6),3,2,math.pi/2,R.choice([0,1]),1.3,hold=.5)
    for y in(4,11,19,28,38):
        for q in range(34): t=q/33;cyl(.065,.13,(-8.4+16.8*t,y,6.8-1.5*math.sin(t*math.pi)),M('#ffd080',emit=60),seg=6)
        lamp((-4,y,5.2),150,(1,.7,.38),.5);lamp((4,y,5.2),150,(1,.7,.38),.5)
    for _ in range(420):
        y=R.uniform(3.2,56);x=R.uniform(-7.4,7.4)
        ps=R.choice(['bracos','v','abraco','pulo','punho','bracos','palmas']);person((x,y,R.uniform(.1,.3) if ps=='pulo' else 0),math.pi+R.uniform(-.5,.5) if R.random()<.6 else R.random()*6.28,ps,'P' if y<13 else 'L')
    # nos ombros da galera
    person((.1,1.4,0),math.pi,'mastro','P',which='m1',col=BK);o=person((.1,1.35,1.02),math.pi,'v','P',which='m0',col=WH);number(o)
    person((-1.35,.5,0),math.pi+.35,'abraco','P',which='m2',col=WH);person((-2.5,.75,0),math.pi-.2,'bracos','P',which='f0',col=BK);person((1.35,.55,0),math.pi-.25,'bracos','P',which='f1',col=WH);person((2.45,1,0),math.pi+.1,'v','P',which='m3',col=BK);person((-3.6,1.4,0),math.pi,'punho','P',which='m1',col=WH);person((3.6,1.7,0),math.pi,'pulo','P',which='m0',col=WH)
    for x,y,s_ in((-3.4,6,0),(3.6,7,0),(-5.4,12,1),(1.6,13,2),(5.2,18,0),(-2,21,0),(3,27,1),(-5,30,0)): flag((x,y,1.8),3.4,2.2,R.choice([.2,-.3,2.9]),s_,3.1)
    for l,r,c in(((-13,64,37),13,'#ffcf5a'),((14,72,45),16,'#ff5a4a'),((1,80,58),17,'#f4f6ff'),((-20,86,62),12,'#7ab8ff'),((22,78,66),11,'#ffe9b0')): firework(l,r,c,150,9);card('glow',lin(c)[:3],.9,.45,(l[0],l[1]+1,l[2]),r*3.4,r*3.4,cl)
    confetti(3600,((-8,8),(-4,20),(1.2,12)));lamp((0,-4,4.6),150,(1,.78,.55),1)
    for x,y in((-5.6,9),(6,15)): lamp((x,y,2.6),380,(1,.25,.1),.2);[smoke((x+R.uniform(-.6,.6),y,2.8+k*1.2),2.6+k,(1,.35,.2),1.3,.7,cl) for k in range(4)]
    for q in range(5): smoke((R.uniform(-8,8),R.uniform(26,50),R.uniform(3,10)),R.uniform(10,18),(.95,.75,.7),.35,.35,cl)
    ex=-.15
bpy.context.scene.cycles.transparent_max_bounces=24
render(OUT,W,H,SPP,ex)
