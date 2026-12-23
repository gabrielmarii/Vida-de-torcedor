import sys;from lib import *
W,H,SPP,OUT=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
S=reset();q=random.Random(4)
m=bpy.data.materials.new('w');m.use_nodes=True;nt=m.node_tree;p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');g=nt.nodes.new('ShaderNodeNewGeometry');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(1.1,14,14);t=nt.nodes.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=3;t.inputs['Detail'].default_value=9;t.inputs['Distortion'].default_value=1.1;r=nt.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.32;r.color_ramp.elements[1].position=.7;r.color_ramp.elements[0].color=lin('#7a4522');r.color_ramp.elements[1].color=lin('#d08d50')
nt.links.new(g.outputs['Position'],mp.inputs[0]);nt.links.new(mp.outputs[0],t.inputs['Vector']);nt.links.new(t.outputs[0],r.inputs[0]);nt.links.new(r.outputs[0],p.inputs['Base Color']);b=nt.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=.12;b.inputs['Distance'].default_value=.004;nt.links.new(t.outputs[0],b.inputs['Height']);nt.links.new(b.outputs[0],p.inputs['Normal']);p.inputs['Roughness'].default_value=.42
for k in range(16): box((3.6,.158,.03),(0,-.7+k*.16,-.03),m,bev=.003)
def lathe(pr,mat,o,n=64):
    v=[];f=[];k_=len(pr)
    for k in range(n):
        a=2*math.pi*k/n
        for rr,z in pr: v.append((math.cos(a)*rr,math.sin(a)*rr,z))
    for k in range(n):
        for i in range(k_-1): f.append((k*k_+i,((k+1)%n)*k_+i,((k+1)%n)*k_+i+1,k*k_+i+1))
    return mesh(v,f,mat,o,smooth=True)
def tube(pts,r,mat,cyc=False):
    c=bpy.data.curves.new('c','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=6;s=c.splines.new('BEZIER');s.bezier_points.add(len(pts)-1);s.use_cyclic_u=cyc
    for b,p in zip(s.bezier_points,pts): b.co=p;b.handle_left_type=b.handle_right_type='AUTO'
    c.materials.append(mat);o=bpy.data.objects.new('c',c);S.collection.objects.link(o)
# caneca de café
wh=M('#d3121d',.25,coat=.8);mx,my=-.17,.13
lathe([(0,.004),(.034,.004),(.038,.0),(.041,.006),(.042,.09),(.0405,.0915),(.039,.09),(.037,.012),(0,.010)],wh,(mx,my,0));lathe([(0,.076),(.0385,.076)],M('#1b120d',.08,coat=1),(mx,my,0));tube([(mx-.040,my,.074),(mx-.066,my,.070),(mx-.070,my,.045),(mx-.060,my,.026),(mx-.040,my,.022)],.0055,wh)
# cachecol listrado dobrado sobre a mesa
def scarf(path,w,cols):
    n=260;pts=[]
    for i in range(n+1):
        t=i/n*(len(path)-1);a=min(int(t),len(path)-2);u=t-a;P0=Vector(path[max(a-1,0)]);P1=Vector(path[a]);P2=Vector(path[a+1]);P3=Vector(path[min(a+2,len(path)-1)])
        pts.append(.5*((2*P1)+(-P0+P2)*u+(2*P0-5*P1+4*P2-P3)*u*u+(-P0+3*P1-3*P2+P3)*u**3))
    L=0;Vs=[[],[]];Fs=[[],[]]
    for i in range(n):
        d=(pts[i+1]-pts[i]);L+=d.length;s=Vector((-d.y,d.x,0)).normalized();c=int(L/.052)%2
        b=len(Vs[c]);K=22
        for p_ in(pts[i],pts[i+1]):
            j=i if p_ is pts[i] else i+1
            for k in range(K+1):
                f=k/K-.5;zz=.007+.0045*math.sin(k*1.9+j*.05)+.009*noise.noise(Vector((j*.05,f*3,2)))+.0012*math.sin(k*math.pi);Vs[c].append(p_+s*(f*w)+Vector((0,0,zz)))
        Fs[c]+=[(b+k,b+k+1,b+K+2+k,b+K+1+k) for k in range(K)]
    for v,f,c in zip(Vs,Fs,cols):
        mt=noisy(c,c,5,.98);nt=mt.node_tree;pp=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');w_=nt.nodes.new('ShaderNodeTexVoronoi');w_.inputs['Scale'].default_value=330;bb=nt.nodes.new('ShaderNodeBump');bb.inputs['Strength'].default_value=.9;bb.inputs['Distance'].default_value=.0016;gg=nt.nodes.new('ShaderNodeNewGeometry');nt.links.new(gg.outputs['Position'],w_.inputs['Vector']);nt.links.new(w_.outputs[0],bb.inputs['Height']);nt.links.new(bb.outputs[0],pp.inputs['Normal'])
        o=mesh(v,f,mt,smooth=True);md=o.modifiers.new('s','SOLIDIFY');md.thickness=.004
    e=pts[-1];d=(pts[-1]-pts[-3]).normalized();s=Vector((-d.y,d.x,0))
    for k in range(26): a=e+s*((k/25-.5)*w)+Vector((0,0,.008));tube([a,a+d*.03+s*q.uniform(-.004,.004)+Vector((0,0,-.003)),a+d*.062+s*q.uniform(-.01,.01)+Vector((0,0,-.006))],.0017,M(cols[k%2],.95))
scarf([(.52,.40,0),(.30,.33,0),(.12,.20,.002),(.10,.02,.004),(.17,-.14,.002),(.12,-.30,0)],.135,('#eceded','#141518'))
# ingressos
def ticket(x,y,rz,z=0):
    g=grp((x,y,z),rz);pa=M('#f0f1f2',.55);box((.175,.072,.0012),(0,0,0),pa,parent=g,bev=0);dk=M('#1b1d21',.6);box((.030,.072,.0002),(-.0725,0,.0012),dk,parent=g,bev=0)
    for k,(w,h,yy) in enumerate([(.07,.010,.020),(.052,.0045,.007),(.06,.0045,-.002),(.034,.0045,-.011)]): box((w,h,.0002),(-.05+w/2,yy,.0012),dk if k==0 else M('#8a8f97',.6),parent=g,bev=0)
    xx=.052
    for k in range(17): w=q.choice([.0008,.0014,.0022]);box((w,.052,.0002),(xx,0,.0012),dk,parent=g,bev=0);xx+=w+.0011
    for k in range(18): box((.0011,.0018,.0003),(.043,-.034+k*.004,.0012),dk,parent=g,bev=0)
ticket(-.055,-.085,.16);ticket(-.035,-.115,-.10,.0016)
# chaves
br=M('#e8b84a',.2,1);kx,ky=-.21,-.07;tube([(kx+.016*math.cos(a*.785),ky+.016*math.sin(a*.785),.004) for a in range(8)],.0014,br,True)
for a in(-1.9,-1.2,-.5):
    g=grp((kx+.016*math.cos(a),ky+.016*math.sin(a),.0015+abs(a)*.001),a);o=cyl(.0125,.002,(.012,0,0),br,seg=30,parent=g);box((.036,.0065,.002),(.040,0,0),br,parent=g,bev=.0005)
    for k in range(5): box((.003,.003,.002),(.036+k*.0052,-.0038,0),br,parent=g,bev=0)
# celular com tela acesa
g=grp((-.02,.22,0),-.35);box((.074,.156,.008),(0,0,0),M('#0c0d10',.2,.3,coat=1),parent=g,bev=.0035);box((.068,.149,.0003),(0,0,.0079),M('#1c4fd6',.1,emit=1.3),parent=g,bev=0)
for k,(w,z) in enumerate([(.05,.045),(.056,.022),(.056,.002),(.056,-.018),(.03,-.05)]): box((w,.013,.0003),(0,z,.0083),M('#e6ebf2',.3,emit=1.4 if k in(0,4) else .5),parent=g,bev=0)
def area(loc,tgt,e,sz,sy=None):
    l=bpy.data.lights.new('a','AREA');l.energy=e;l.size=sz
    if sy: l.shape='RECTANGLE';l.size_y=sy
    o=bpy.data.objects.new('a',l);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();S.collection.objects.link(o)
area((-.95,.75,.62),(0,0,0),30,.35,.7);area((.8,.9,.9),(0,.1,0),12,.6);world((1,.93,.84,1),.55)
cam((-.03,-.52,.60),(-.03,.06,-.01),42,.74,3.5);render(OUT,W,H,SPP,.45,'AgX - High Contrast')
