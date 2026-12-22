import sys;from lib import *
W,H,SPP,OUT=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
S=reset();S.render.film_transparent=True;q=random.Random(4)
def foam(c):
    m=noisy(c,c,900,.95);nt=m.node_tree;p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');v=nt.nodes.new('ShaderNodeTexVoronoi');v.inputs['Scale'].default_value=420;b=nt.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=.7;b.inputs['Distance'].default_value=.002;g=nt.nodes.new('ShaderNodeNewGeometry');nt.links.new(g.outputs['Position'],v.inputs['Vector']);nt.links.new(v.outputs['Distance'],b.inputs['Height']);nt.links.new(b.outputs[0],p.inputs['Normal']);return m
def tube(pts,r,mat):
    c=bpy.data.curves.new('c','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=5;s=c.splines.new('BEZIER');s.bezier_points.add(len(pts)-1)
    for b,p in zip(s.bezier_points,pts): b.co=p;b.handle_left_type=b.handle_right_type='AUTO'
    c.materials.append(mat);o=bpy.data.objects.new('c',c);S.collection.objects.link(o)
met=M('#b9bdc4',.22,1);blk=M('#0d0e10',.35,coat=.4)
def lathe(pr,mat,o,d):
    n=40;v=[];f=[]
    for k in range(n):
        a=2*math.pi*k/n
        for r,z in pr: v.append((math.cos(a)*r,math.sin(a)*r,z))
    m=len(pr)
    for k in range(n):
        for i in range(m-1): f.append((k*m+i,((k+1)%n)*m+i,((k+1)%n)*m+i+1,k*m+i+1))
    x=mesh(v,f,mat,o,smooth=True);x.rotation_euler=d.to_track_quat('Z','Y').to_euler()
def mic(x,y,h,tx,kind,col):
    head=Vector((x+tx*.35,y+.10,h));base=Vector((x,y-.02,0));aim=Vector((tx*.25,.75,.62)).normalized()
    cyl(.062,.016,(x,y,0),M('#17181b',.4,.6),.055,36);tail=head-aim*.17
    tube([base+Vector((0,0,.01)),base+Vector((0,0,h*.45)),tail+Vector((0,-.03,-.05)),tail],.0055,met)
    lathe([(0,0),(.010,.001),(.0125,.02),(.0135,.10),(.017,.165),(.019,.172)],blk,tail,aim)
    if kind=='foam': lathe([(.001,.155)]+[(.036*math.sin(t*math.pi/16)**.8,.205-.052*math.cos(t*math.pi/16)) for t in range(1,16)]+[(.001,.257)],foam(col),tail,aim)
    else: lathe([(.019,.172),(.026,.185),(.0275,.205),(.025,.224),(.016,.238),(.001,.243)],M('#9aa0a8',.35,1),tail,aim);lathe([(.0278,.200),(.0287,.203),(.0278,.206)],met,tail,aim)
    if kind=='foam':
        o=box((.062,.062,.05),tail+aim*.095,M('#e9ebee',.35,coat=.6),bev=.006);o.rotation_euler=aim.to_track_quat('Z','Y').to_euler()
    tube([tail,tail+Vector((.01,-.05,-.06)),(x+.05,y-.10,.02),(x+q.uniform(-.1,.1),y-.28,.006),(x+q.uniform(-.3,.3),y-.7,.006)],.0032,blk)
top=M('#202226',.28,coat=.5)
box((3.4,.86,.05),(0,.05,-.05),top,bev=.008);box((3.3,.02,.7),(0,.36,-.75),M('#33363b',.6),bev=0)
for a in[(-.62,-.02,.30,.30,'foam','#24262a'),(-.44,.06,.24,.26,'g','#000'),(-.27,-.05,.34,.12,'foam','#d9dce0'),(-.12,.05,.27,.06,'foam','#17181b'),(.03,-.04,.36,.0,'g','#0'),(.17,.06,.27,-.08,'foam','#8c9198'),(.33,-.03,.33,-.16,'foam','#1c1d20'),(.5,.06,.25,-.28,'g','#0')]: mic(*a)
# copo e papel
cyl(.034,.11,(.86,.02,0),M('#dfe6ee',.03,alpha=.35,coat=1),.04,40);cyl(.032,.07,(.86,.02,.003),M('#c9d6e4',.02,alpha=.5),.036,40)
for k in range(3): box((.21,.297,.0012),(-.98+.012*k,-.06+.01*k,.001+k*.0014),M('#f2f3f5',.8),bev=0,rz=.25+k*.09)
def area(loc,tgt,e,sz):
    l=bpy.data.lights.new('a','AREA');l.energy=e;l.size=sz;o=bpy.data.objects.new('a',l);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();S.collection.objects.link(o)
area((-1.8,-1.4,1.7),(0,0,.2),46,.7);area((1.9,.9,1.2),(0,0,.2),60,.35);area((-1.5,1.2,1.1),(0,0,.2),30,.3);world((.3,.32,.36,1),.25)
S.render.image_settings.color_mode='RGBA';cam((.05,-1.55,.52),(.03,0,.155),60,1.55,2.2);render(OUT,W,H,SPP,.2)
