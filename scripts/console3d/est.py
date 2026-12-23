import sys;from lib import *
VIEW,W,H,SPP,OUT=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]
S=reset();E=.6
def se(t,a,b):
    c,s=math.cos(t),math.sin(t);return math.copysign(abs(c)**E,c)*a,math.copysign(abs(s)**E,s)*b
A,B=58,40;N=160
def ring(prof,mat,smooth=False,n=N,skip=None):
    v=[];f=[];k=len(prof)
    for q in range(n):
        t=2*math.pi*q/n
        for r,z in prof: x,y=se(t,A+r,B+r);v.append((x,y,z))
    for q in range(n):
        if skip and skip(q): continue
        for i in range(k-1):u=q*k+i;w=((q+1)%n)*k+i;f.append((u,w,w+1,u+1))
    return mesh(v,f,mat,smooth=smooth)
TN=VIEW=='tunel'
def gap(q):
    if not TN: return False
    x,y=se(2*math.pi*(q+.5)/480,A+10,B+10);return y<0 and abs(x)<4.2
def tier(r0,z0,n,run,rise):
    p=[(r0,z0-1.4)]
    for i in range(n): p+=[(r0+i*run,z0+i*rise),(r0+(i+1)*run,z0+i*rise)]
    return p
T1=(1.5,1.6,26,.8,.40);T2=(25,15.5,22,.78,.62)
ring(tier(*T1),noisy('#54575c','#6c7076',.6),n=480,skip=gap);ring(tier(*T2),noisy('#4a4d52','#63676d',.6),n=480,skip=gap)
ring([(22.6,11),(24.8,11),(24.8,14.1),(22.6,14.1)],M('#1c1e22',.3,coat=.5),n=480,skip=gap)
ring([(24.7,13.0),(24.6,14.0)],M('#ffffff',emit=5),n=480,skip=gap)            # anel de led
ring([(42.4,29),(43,0)],M('#3b3e44',.7))
# publico
rr=random.Random(5);cols=['#f4f4f4','#ffffff','#1a1b1e','#d3121d','#e8e8ea','#f2c14a'];V={c:([],[]) for c in cols}
near=(lambda x,y:VIEW=='tunel' and y<-30 and abs(x)<13)
for (r0,z0,n,run,rise) in(T1,T2):
    for i in range(n):
        r=r0+(i+.55)*run;z=z0+i*rise;per=2*math.pi*math.sqrt(((A+r)**2+(B+r)**2)/2)*1.05;m=int(per/.62)
        for k in range(m):
            t=2*math.pi*(k+rr.random()*.3)/m
            if (t*180/math.pi+2)%15<1.1 or rr.random()<.07: continue
            x,y=se(t,A+r,B+r)
            if near(x,y): continue
            v,f=V[rr.choice(cols)];b=len(v);w=.22;h=1.0+rr.random()*.35;v+=[(x-w,y-w,z),(x+w,y-w,z),(x+w,y+w,z),(x-w,y+w,z),(x-w*.7,y-w*.7,z+h*.75),(x+w*.7,y-w*.7,z+h*.75),(x+w*.7,y+w*.7,z+h*.75),(x-w*.7,y+w*.7,z+h*.75),(x,y,z+h)]
            f+=[(b,b+1,b+5,b+4),(b+1,b+2,b+6,b+5),(b+2,b+3,b+7,b+6),(b+3,b,b+4,b+7),(b+4,b+5,b+8),(b+5,b+6,b+8),(b+6,b+7,b+8),(b+7,b+4,b+8)]
for c,(v,f) in V.items(): mesh(v,f,M(c,.8))
# cobertura: membrana + treliças radiais
ROOF=[(50,33.5),(44,36.2),(36,38),(26,39),(17,39.2)]
ring(ROOF,M('#c3cad4',.45,emit=.10),True);ring([(z[0],z[1]-1.0) for z in ROOF],M('#767b83',.8),True)
ring([(50,33.5),(50.8,33.2),(50.6,30.5),(49,31)],M('#eef1f5',.35));ring([(17,39.2),(16.4,39.3),(16.4,37.6),(17.2,37.4)],M('#f4f6f9',.35))
ring([(16.3,37.7),(16.3,38.3)],M('#f7faff',emit=26))          # linha de refletores
for q in range(64):
    t=2*math.pi*q/64;pts=[se(t,A+r,B+r)+(z+.55,) for r,z in ROOF]
    for (a,b) in zip(pts,pts[1:]):
        a=Vector(a);b=Vector(b);d=b-a;o=cyl(.28,d.length,a,M('#f1f4f8',.35,.3),seg=6);o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    x,y=se(t,A+50.4,B+50.4);x2,y2=se(t,A+46,B+46);a=Vector((x2,y2,0));b=Vector((x,y,33));d=b-a;o=cyl(.45,d.length,a,M('#d9dee4',.4,.3),seg=8);o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
# fachada
ring([(46,0),(46.6,10),(48.6,30)],M('#20242b',.12,coat=.6))
for q in range(220):
    t=2*math.pi*(q+.5)/220
    x,y=se(t,A+46.9,B+46.9);x3,y3=se(t,A+49.2,B+49.2);a=Vector((x,y,5));b=Vector((x3,y3,30));d=b-a
    o=cyl(.16,d.length,a,M('#ffffff',emit=1.6) if q%4==0 else M('#b9c0c9',.4,.3),seg=5);o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
ring([(46.4,.6),(46.5,4.4)],M('#ffe9c8',emit=2.2))
# gramado
FX,FY=105,68
for q in range(18): box((FX/18,FY,.1),(-FX/2+FX/36+q*FX/18,0,.02),noisy('#3f9a3a','#52b04a',.5) if q%2 else noisy('#2f8230','#3d9440',.5),bev=0)
box((FX+12,FY+9,.05),(0,0,0),noisy('#2f7a30','#3a8a3a',.5),bev=0);wl=M('#ffffff',.6,emit=.4)
def ln(w,h,x,y): box((w,h,.02),(x,y,.13),wl,bev=0)
for s in(-1,1):
    ln(FX,.22,0,s*34);ln(.22,FY,s*52.5,0);ln(.22,40.3,s*36,0);ln(16.5,.22,s*44.2,20.15);ln(16.5,.22,s*44.2,-20.15);ln(.22,18.3,s*47,0);ln(5.5,.22,s*49.7,9.15);ln(5.5,.22,s*49.7,-9.15)
    for q in(-3.66,3.66): box((.14,.14,2.44),(s*52.5,q,.1),wl,bev=0)
    box((.14,7.4,.14),(s*52.5,0,2.5),wl,bev=0)
ln(.22,FY,0,0);mesh([(math.cos(t*.0785)*r,math.sin(t*.0785)*r,.15) for t in range(80) for r in(9.05,9.27)],[(2*t,2*((t+1)%80),2*((t+1)%80)+1,2*t+1) for t in range(80)],wl)
for s in(-1,1): box((96,.25,.95),(0,s*38.2,.1),M('#ffffff',emit=1.1),bev=0);box((.25,60,.95),(s*56.3,0,.1),M('#ffffff',emit=1.1),bev=0)
# refletores
for q in range(28):
    t=2*math.pi*(q+.5)/28;x,y=se(t,A+16,B+16);spot((x,y,37),(x*.12,y*.12,0),90000,(1,1,1),1.35,.8,.7)
for q in range(14):
    t=2*math.pi*q/14;x,y=se(t,A+14,B+14);x2,y2=se(t+math.pi,A+30,B+30);spot((x,y,37),(x2,y2,14),30000,(1,1,1),1.2,1,.8)
if VIEW!='tunel':
    # entorno
    mesh([(-1500,-1500,-.1),(1500,-1500,-.1),(1500,1500,-.1),(-1500,1500,-.1)],[(0,1,2,3)],noisy('#1b1d20','#26292d',.08))
    ring([(50,.02),(86,.02)],noisy('#4a4e54','#5a5f66',.3))
    m=bpy.data.materials.new('w');m.use_nodes=True;nt=m.node_tree;p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=lin('#30343a');p.inputs['Roughness'].default_value=.6
    g=nt.nodes.new('ShaderNodeNewGeometry');sx=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(g.outputs['Position'],sx.inputs[0])
    def mth(op,a,b=None):
        n=nt.nodes.new('ShaderNodeMath');n.operation=op
        for i,q in enumerate((a,b)):
            if q is None: continue
            if isinstance(q,(int,float)): n.inputs[i].default_value=q
            else: nt.links.new(q,n.inputs[i])
        return n.outputs[0]
    h=mth('ADD',sx.outputs[0],sx.outputs[1]);u=mth('DIVIDE',h,2.6);v=mth('DIVIDE',sx.outputs[2],3.1);mk=mth('MULTIPLY',mth('LESS_THAN',mth('FRACT',u),.55),mth('LESS_THAN',mth('ABSOLUTE',mth('SUBTRACT',mth('FRACT',v),.5)),.24))
    cb=nt.nodes.new('ShaderNodeCombineXYZ');nt.links.new(mth('FLOOR',u),cb.inputs[0]);nt.links.new(mth('FLOOR',v),cb.inputs[1]);wn=nt.nodes.new('ShaderNodeTexWhiteNoise');wn.noise_dimensions='3D';nt.links.new(cb.outputs[0],wn.inputs['Vector'])
    ns=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(g.outputs['Normal'],ns.inputs[0]);side=mth('LESS_THAN',mth('ABSOLUTE',ns.outputs[2]),.5)
    lit=mth('MULTIPLY',mth('MULTIPLY',mk,side),mth('GREATER_THAN',wn.outputs['Value'],.80));p.inputs['Emission Color'].default_value=(1,.9,.75,1);nt.links.new(mth('MULTIPLY',lit,.55),p.inputs['Emission Strength'])
    q=random.Random(9);G=58
    for i in range(-16,17):
        for j in range(-10,24):
            x,y=i*G,j*G;d=max(abs(x)/1.35,abs(y))
            if d<125 or abs(x)>850: continue
            for a in(-1,1):
                for b in(-1,1):
                    if q.random()<.1: continue
                    far=min(1,(d-110)/400);hh=q.choice([7,9,12,16])+far*q.random()**2*85;w,dp=q.uniform(13,21),q.uniform(13,21);box((w,dp,hh),(x+a*12,y+b*12,0),m,bev=0)
                    if hh>24: box((w*.4,dp*.4,3),(x+a*12,y+b*12,hh),M('#3a3e44'),bev=0)
            for a in range(3): box((1.1,1.1,.6),(x+G/2,y-20+a*20,8),M('#ffe2b0',emit=12),bev=0)
            for a in range(3): box((1.1,1.1,.6),(x-20+a*20,y+G/2,8),M('#ffe2b0',emit=12),bev=0)
            for a in range(4):
                if q.random()<.6: box((.8,2,.5),(x+G/2+q.choice([-3,3]),y+q.uniform(-26,26),.6),M('#ffffff',emit=20),bev=0)
    for k in range(70):
        t=q.random()*6.28;x,y=se(t,A+q.uniform(66,92),B+q.uniform(66,92));tree((x,y,0),q.uniform(1.8,2.8),noisy('#2c3230','#454d49',1))
    for k in range(48):
        t=2*math.pi*k/48;x,y=se(t,A+62,B+62);cyl(.12,9,(x,y,0),M('#888888'),seg=6);box((1,1,.35),(x,y,9),M('#ffeccb',emit=30),bev=0)
        if k%2==0: lamp((x,y,8),2600,(1,.9,.75),.5)
    v=[];f=[]
    for k in range(5200):
        t=q.random()*6.28;r=52+abs(q.gauss(0,13));x,y=se(t,A+r,B+r);b=len(v);w=.28;v+=[(x-w,y-w,0),(x+w,y-w,0),(x+w,y+w,0),(x-w,y+w,0),(x,y,1.8)];f+=[(b,b+1,b+4),(b+1,b+2,b+4),(b+2,b+3,b+4),(b+3,b,b+4)]
    mesh(v,f,M('#d8d8d8',.8))
world((.30,.42,.75,1),1.0);sun(.5,(.9,.15,-.9),(1,1,1),.1)
if VIEW=='wide': cam((-150,-215,118),(-2,0,24),39)
if VIEW=='tall': cam((-120,-190,150),(0,0,-14),30)
if VIEW=='tunel':
    y0=-B-17.5;z0=9.2;con=noisy('#7d8187','#979ba1',.7,.8,.25);d=9
    for s in(-1,1): box((3,d,9),(s*3.35,y0-d/2,z0-2),con,bev=.05);box((.09,.09,1.1),(s*1.72,y0+.2,z0),M('#e8eaee',.3,.8),bev=0)
    box((10,d,3),(0,y0-d/2,z0+3.3),con,bev=.05);box((4,d+3,.4),(0,y0-d/2-1,z0-.4),noisy('#5f6369','#7a7e84',1.2,.35),bev=0)
    for s in(-1,1): box((.06,d-1,.07),(s*1.78,y0-d/2,z0+1.05),M('#e8eaee',.25,.9),bev=0);box((.1,d-2,.06),(s*1.6,y0-d/2,z0+3.2),M('#ffffff',emit=.35),bev=0)
    box((3.7,.07,.07),(0,y0+.6,z0+1.0),M('#e8eaee',.25,.9),bev=0)
    for k in range(9): box((.05,.05,1),(-1.7+k*.425,y0+.6,z0),M('#e8eaee',.25,.9),bev=0)
    cam((.35,y0-6.6,z0+1.75),(-.1,0,z0+.9),24)
if not TN:
    S.world.mist_settings.start=260;S.world.mist_settings.depth=620;S.world.mist_settings.falloff='LINEAR';S.view_layers[0].use_pass_mist=True
render(OUT,W,H,SPP,.15)
