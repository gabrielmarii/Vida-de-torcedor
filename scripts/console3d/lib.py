import bpy,bmesh,math,random
from mathutils import Vector,Matrix,noise
R=random.Random(7)
def lin(h):
    h=h.lstrip('#');c=[int(h[i:i+2],16)/255 for i in(0,2,4)];return tuple(((x+.055)/1.055)**2.4 if x>.04 else x/12.92 for x in c)+(1,)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;S.render.engine='CYCLES';S.view_settings.view_transform='AgX';return S
_M={}
def M(col,rough=.7,metal=0,emit=0,alpha=1,coat=0):
    k=(col,rough,metal,emit,alpha,coat)
    if k in _M: return _M[k]
    m=bpy.data.materials.new('m');m.use_nodes=True;p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value=lin(col);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;p.inputs['Coat Weight'].default_value=coat
    if emit: p.inputs['Emission Color'].default_value=lin(col);p.inputs['Emission Strength'].default_value=emit
    if alpha<1: p.inputs['Alpha'].default_value=alpha
    _M[k]=m;return m
def noisy(c1,c2,scale=3,rough=.9,bump=0):
    k=('n',c1,c2,scale,bump)
    if k in _M: return _M[k]
    m=bpy.data.materials.new('n');m.use_nodes=True;nt=m.node_tree;p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Roughness'].default_value=rough
    g=nt.nodes.new('ShaderNodeNewGeometry');t=nt.nodes.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=6;r=nt.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position=.35;r.color_ramp.elements[1].position=.65;r.color_ramp.elements[0].color=lin(c1);r.color_ramp.elements[1].color=lin(c2)
    nt.links.new(g.outputs['Position'],t.inputs['Vector']);nt.links.new(t.outputs['Fac'] if 'Fac' in t.outputs else t.outputs[0],r.inputs[0]);nt.links.new(r.outputs[0],p.inputs['Base Color'])
    if bump:
        b=nt.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=bump;nt.links.new(t.outputs[0],b.inputs['Height']);nt.links.new(b.outputs[0],p.inputs['Normal'])
    _M[k]=m;return m
def img(path,rough=.7,emit=0):
    m=bpy.data.materials.new('i');m.use_nodes=True;nt=m.node_tree;p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(path)
    nt.links.new(t.outputs[0],p.inputs['Base Color']);nt.links.new(t.outputs[1],p.inputs['Alpha']);p.inputs['Roughness'].default_value=rough
    if emit: nt.links.new(t.outputs[0],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=emit
    return m
def ob(me,loc=(0,0,0),rz=0,sc=1,mat=None,parent=None):
    o=bpy.data.objects.new('o',me);bpy.context.scene.collection.objects.link(o);o.location=loc;o.rotation_euler.z=rz;o.scale=(sc,)*3 if not hasattr(sc,'__len__') else sc
    if mat: 
        if not me.materials: me.materials.append(mat)
        else: o.material_slots[0].link='OBJECT';o.material_slots[0].material=mat
    if parent: o.parent=parent
    return o
def grp(loc=(0,0,0),rz=0,parent=None,sc=1):
    o=bpy.data.objects.new('g',None);bpy.context.scene.collection.objects.link(o);o.location=loc;o.rotation_euler.z=rz;o.scale=(sc,)*3
    if parent:o.parent=parent
    return o
_B={}
def box(sz,loc,mat,rz=0,bev=.06,parent=None,rx=0):
    """loc = centro da base"""
    k=(tuple(round(x,3) for x in sz),bev)
    if k not in _B:
        bm=bmesh.new();bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts: v.co=Vector((v.co.x*sz[0],v.co.y*sz[1],(v.co.z+.5)*sz[2]))
        if bev and min(sz)>bev*2.2: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=2,affect='EDGES',profile=.5)
        me=bpy.data.meshes.new('b');bm.to_mesh(me);bm.free();_B[k]=me
    me=_B[k];o=bpy.data.objects.new('b',me);bpy.context.scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(rx,0,rz)
    if not me.materials: me.materials.append(mat)
    o.material_slots[0].link='OBJECT';o.material_slots[0].material=mat
    if parent:o.parent=parent
    return o
def mesh(vs,fs,mat,loc=(0,0,0),rz=0,parent=None,smooth=False,uv=None):
    me=bpy.data.meshes.new('x');me.from_pydata(vs,[],fs);me.materials.append(mat)
    if smooth: me.shade_smooth()
    if uv:
        l=me.uv_layers.new()
        for p in me.polygons:
            for li,vi in zip(p.loop_indices,p.vertices): l.data[li].uv=uv[vi]
    o=bpy.data.objects.new('x',me);bpy.context.scene.collection.objects.link(o);o.location=loc;o.rotation_euler.z=rz
    if parent:o.parent=parent
    return o
def plane(w,h,mat,loc,rot=(0,0,0),parent=None):
    o=mesh([(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[(0,1,2,3)],mat,loc,0,parent,uv=[(0,0),(1,0),(1,1),(0,1)]);o.rotation_euler=rot;return o
def cyl(r,h,loc,mat,r2=None,seg=20,parent=None,rot=None):
    bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h);bmesh.ops.translate(bm,vec=(0,0,h/2),verts=bm.verts)
    me=bpy.data.meshes.new('c');bm.to_mesh(me);bm.free();me.materials.append(mat)
    for p in me.polygons: p.use_smooth=len(p.vertices)==4
    o=bpy.data.objects.new('c',me);bpy.context.scene.collection.objects.link(o);o.location=loc
    if rot:o.rotation_euler=rot
    if parent:o.parent=parent
    return o
def gable(w,d,h,loc,mat,over=.5,parent=None,rz=0):
    W=w/2+over;D=d/2+over;t=.22
    v=[(-W,-D,0),(W,-D,0),(W,D,0),(-W,D,0),(-W,0,h),(W,0,h),(-W,-D,-t),(W,-D,-t),(W,D,-t),(-W,D,-t),(-W,0,h-t),(W,0,h-t)]
    f=[(0,1,5,4),(2,3,4,5),(7,6,10,11),(9,8,11,10),(0,6,7,1),(2,8,9,3),(0,4,10,6),(4,3,9,10),(1,7,11,5),(5,11,8,2)]
    return mesh(v,f,mat,loc,rz,parent)
_T=[]
def tree(loc,s=1,mat=None,parent=None):
    if not _T:
        for k in range(5):
            bm=bmesh.new();r=random.Random(k)
            for i in range(9):
                a=r.random()*6.28;q=r.random()**.5*1.25;c=Vector((math.cos(a)*q,math.sin(a)*q,2.9+r.random()*1.3-q*.25));b0=len(bm.verts)
                bmesh.ops.create_icosphere(bm,subdivisions=3,radius=.75+r.random()*.45,matrix=Matrix.Translation(c))
            for v in bm.verts: v.co+=Vector((noise.noise(v.co*2.6),noise.noise(v.co*2.6+Vector((9,0,0))),noise.noise(v.co*2.6+Vector((0,9,0)))))*.34+Vector((noise.noise(v.co*8),noise.noise(v.co*8+Vector((5,5,5))),0))*.13
            nf=len(bm.faces);bmesh.ops.create_cone(bm,cap_ends=False,segments=8,radius1=.24,radius2=.14,depth=2.8,matrix=Matrix.Translation((0,0,1.4)))
            bm.faces.ensure_lookup_table()
            for f in bm.faces[nf:]: f.material_index=1
            me=bpy.data.meshes.new('t');bm.to_mesh(me);bm.free();_T.append(me)
    me=R.choice(_T)
    if not me.materials: me.materials.append(M('#4f8a3a'));me.materials.append(noisy('#4a3424','#6a4c34',6))
    o=ob(me,loc,R.random()*6.28,s*R.uniform(.85,1.15),None,parent);o.material_slots[0].link='OBJECT';o.material_slots[0].material=mat or R.choice(LEAF)();return o
LEAF=[lambda:noisy('#2f6a2c','#5f9a3c',2.2),lambda:noisy('#3c7a30','#7fae48',2.2),lambda:noisy('#27592c','#4d8a3a',2.2)]
def palm(loc,s=1,parent=None):
    g=grp(loc,R.random()*6.28,parent,s);cyl(.2,6,(0,0,0),noisy('#8a7358','#a89274',5),.13,10,g)
    v=[];f=[]
    for i in range(13):
        a=i*2.4;L=2.5+R.random()*.6;n=7;b=len(v);up=R.uniform(.2,1)
        for j in range(n+1):
            t=j/n;r=L*t;z=6+up*t*1.3-2.6*t*t;w=.42*math.sin(math.pi*min(1,t*.9+.08))
            for sd in(-1,1): v.append((math.cos(a)*r-math.sin(a)*w*sd,math.sin(a)*r+math.cos(a)*w*sd,z-abs(w)*.35))
            v.append((math.cos(a)*r,math.sin(a)*r,z))
        for j in range(n):
            q=b+j*3;f+=[(q,q+3,q+5,q+2),(q+2,q+5,q+4,q+1)]
    mesh(v,f,noisy('#3f7a34','#6fa044',2),parent=g);return g
_P={}
def load_people(kinds,poses):
    import os
    for q in range(4):
        with bpy.data.libraries.load(os.path.join(os.path.dirname(__file__),f'people{q}.blend')) as (a,b): b.meshes=[n for n in a.meshes if n[0] in kinds and n.split('_')[1] in poses]
    for m in bpy.data.meshes:
        if m.name[:2] in('P_','L_') and m.name.count('_')==2: _P.setdefault((m.name[0],m.name.split('_')[1]),[]).append(m)
SHIRTS=[lin('#e9e9ea'),lin('#e9e9ea'),lin('#17171a'),lin('#17171a'),lin('#e9e9ea')]
def person(loc,rz,pose='parado',kind='L',sc=1,col=None,which=None,parent=None):
    l=_P[(kind,pose)];me=next((m for m in l if which and m.name.endswith('_'+which)),None) or R.choice(l)
    o=ob(me,loc,rz,sc,None,parent);o.color=col or R.choice(SHIRTS);return o
def sun(e,rot,col=(1,1,1),ang=.02):
    l=bpy.data.lights.new('s','SUN');l.energy=e;l.color=col;l.angle=ang;o=bpy.data.objects.new('s',l);o.rotation_euler=rot;bpy.context.scene.collection.objects.link(o);return o
def lamp(loc,e,col,r=.3,parent=None):
    l=bpy.data.lights.new('p','POINT');l.energy=e;l.color=col;l.shadow_soft_size=r;o=bpy.data.objects.new('p',l);o.location=loc;bpy.context.scene.collection.objects.link(o)
    if parent:o.parent=parent
    return o
def spot(loc,tgt,e,col,ang=.8,r=.3,blend=.4):
    l=bpy.data.lights.new('sp','SPOT');l.energy=e;l.color=col;l.spot_size=ang;l.spot_blend=blend;l.shadow_soft_size=r;o=bpy.data.objects.new('sp',l);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.collection.objects.link(o);return o
def world(col,st=1):
    w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=col;b.inputs[1].default_value=st;return w
def gradworld(stops,st=1):
    w=world((0,0,0,1),st);nt=w.node_tree;b=nt.nodes['Background'];tc=nt.nodes.new('ShaderNodeTexCoord');sp=nt.nodes.new('ShaderNodeSeparateXYZ');r=nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'],sp.inputs[0]);nt.links.new(sp.outputs[2],r.inputs[0]);nt.links.new(r.outputs[0],b.inputs[0]);e=r.color_ramp.elements
    while len(e)<len(stops):e.new(.5)
    for i,(p,c) in enumerate(stops): e[i].position=p;e[i].color=lin(c)
def cam(loc,tgt,lens,dof=None,f=2):
    c=bpy.data.cameras.new('c');c.lens=lens;c.sensor_fit='VERTICAL';c.sensor_height=36;o=bpy.data.objects.new('c',c);bpy.context.scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();c.clip_end=2000
    if dof: c.dof.use_dof=True;c.dof.focus_distance=dof;c.dof.aperture_fstop=f
    bpy.context.scene.camera=o;return o
def render(path,w,h,spp,exp=0,look='AgX - Medium High Contrast'):
    S=bpy.context.scene;S.cycles.samples=spp;S.cycles.use_denoising=True;S.cycles.use_adaptive_sampling=True;S.cycles.max_bounces=5;S.cycles.sample_clamp_indirect=4;S.cycles.caustics_reflective=False;S.cycles.caustics_refractive=False
    S.render.resolution_x=w;S.render.resolution_y=h;S.view_settings.exposure=exp
    try:S.view_settings.look=look
    except Exception as e:print(e)
    S.render.image_settings.file_format='PNG';S.render.image_settings.compression=15;S.render.filepath=path;S.render.use_persistent_data=False;bpy.ops.render.render(write_still=True)
