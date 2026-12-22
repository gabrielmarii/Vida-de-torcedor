import bpy,bmesh,random,math,sys
import numpy as np
from mathutils import Vector,Matrix,noise
SRC='hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
with bpy.data.libraries.load(SRC) as (a,b):
    b.objects=['GEO-body_male_stylized','GEO-body_female_stylized','GEO-body_male_stylized.eye.L','GEO-body_male_stylized.eye.R','GEO-body_female_stylized.eye.L','GEO-body_female_stylized.eye.R']
obs={o.name:o for o in b.objects}
def mat(name,build):
    m=bpy.data.materials.new(name);m.use_nodes=True;nt=m.node_tree;p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');build(nt,p);m.use_fake_user=True;return m
def ramp(nt,p,cols,off=0,rough=.6,sss=0):
    oi=nt.nodes.new('ShaderNodeObjectInfo');r=nt.nodes.new('ShaderNodeValToRGB');r.color_ramp.interpolation='CONSTANT'
    ma=nt.nodes.new('ShaderNodeMath');ma.operation='MULTIPLY_ADD';ma.inputs[1].default_value=7.13+off;ma.inputs[2].default_value=off*.37
    fr=nt.nodes.new('ShaderNodeMath');fr.operation='FRACT'
    nt.links.new(oi.outputs['Random'],ma.inputs[0]);nt.links.new(ma.outputs[0],fr.inputs[0]);nt.links.new(fr.outputs[0],r.inputs[0])
    e=r.color_ramp.elements
    while len(e)<len(cols): e.new(.5)
    for i,c in enumerate(cols): e[i].position=i/len(cols);e[i].color=(*[((x/255+.055)/1.055)**2.4 if x>10 else x/3294 for x in c],1)
    nt.links.new(r.outputs[0],p.inputs['Base Color']);p.inputs['Roughness'].default_value=rough
    if sss: p.inputs['Subsurface Weight'].default_value=sss;p.inputs['Subsurface Scale'].default_value=.02
SKIN=mat('skin',lambda n,p:ramp(n,p,[(236,188,150),(214,158,116),(188,128,86),(150,96,62),(112,70,46),(84,52,36)],0,.5,.15))
HAIR=mat('hair',lambda n,p:ramp(n,p,[(28,20,17),(18,14,13),(52,32,22),(22,16,14),(88,58,34),(34,24,20)],3,.45))
PANTS=mat('pants',lambda n,p:ramp(n,p,[(34,44,66),(24,24,28),(70,86,112),(120,104,82),(30,30,34),(52,64,88)],5,.85))
SHOE=mat('shoe',lambda n,p:ramp(n,p,[(230,230,230),(30,30,32),(180,40,40),(240,240,240)],7,.6))
def sh(nt,p):
    oi=nt.nodes.new('ShaderNodeObjectInfo');nt.links.new(oi.outputs['Color'],p.inputs['Base Color']);p.inputs['Roughness'].default_value=.8
    p.inputs['Sheen Weight'].default_value=.25
SHIRT=mat('shirt',sh)
EYE=mat('eye',lambda n,p:(setattr(p.inputs['Base Color'],'default_value',(.75,.75,.75,1)),setattr(p.inputs['Roughness'],'default_value',.2)))
IRIS=mat('iris',lambda n,p:(setattr(p.inputs['Base Color'],'default_value',(.03,.015,.01,1)),setattr(p.inputs['Roughness'],'default_value',.1)))
J={'m':dict(hip=(.09,.02,.93),knee=(.095,0,.5),ank=(.095,.02,.1),toe=(.105,-.12,.03),pel=(0,.01,.93),sp=(0,0,1.1),ch=(0,.01,1.28),nk=(0,.03,1.47),hd=(0,0,1.56),top=(0,0,1.8),sho=(.165,.02,1.4),el=(.295,.03,1.18),wr=(.385,0,.91),ha=(.42,-.01,.73)),
   'f':dict(hip=(.075,.01,.83),knee=(.08,-.01,.45),ank=(.065,.01,.09),toe=(.075,-.11,.025),pel=(0,.0,.83),sp=(0,0,.98),ch=(0,.0,1.12),nk=(0,.015,1.28),hd=(0,0,1.36),top=(0,0,1.62),sho=(.115,.005,1.22),el=(.235,.02,1.03),wr=(.315,-.01,.81),ha=(.345,-.02,.68))}
EYEM={a+b:Matrix.Translation((x*(1 if b=='L' else -1),y,z)) for a,x,y,z in(('m',.0407,-.0843,1.63),('f',.0473,-.0804,1.4633)) for b in 'LR'}
def rig(k):
    o=obs['GEO-body_male_stylized' if k=='m' else 'GEO-body_female_stylized'];S.collection.objects.link(o)
    for m in list(o.modifiers): o.modifiers.remove(m)
    M=o.matrix_world.copy();me=o.data.copy();o=bpy.data.objects.new('body_'+k,me);S.collection.objects.link(o)
    v=[M@x.co for x in me.vertices];cx=(min(q.x for q in v)+max(q.x for q in v))/2;mz=min(q.z for q in v);T=Vector((cx,M.translation.y,mz))
    for x,q in zip(me.vertices,v): x.co=q-Vector((cx,0,mz))
    me.materials.clear();me.shape_keys and o.shape_key_clear()
    eyes=[]
    for sd in 'LR':
        e=obs[f'GEO-body_{"male" if k=="m" else "female"}_stylized.eye.{sd}'];em=e.data.copy()
        # olho filho do corpo
        EM=M@EYEM[k+sd]
        for x in em.vertices: x.co=EM@x.co-Vector((cx,0,mz))
        em.materials.clear();eyes.append(em)
    ar=bpy.data.armatures.new('rig');A=bpy.data.objects.new('rig_'+k,ar);S.collection.objects.link(A);bpy.context.view_layer.objects.active=A
    bpy.ops.object.mode_set(mode='EDIT');j={n:Vector(p) for n,p in J[k].items()};E=ar.edit_bones
    def B(n,a,b,p=None):
        x=E.new(n);x.head=a;x.tail=b
        if p: x.parent=E[p]
    B('pel',j['pel'],j['sp']);B('sp',j['sp'],j['ch'],'pel');B('ch',j['ch'],j['nk'],'sp');B('nk',j['nk'],j['hd'],'ch');B('hd',j['hd'],j['top'],'nk')
    for s,f in(('L',1),('R',-1)):
        F=lambda n:Vector((j[n].x*f,j[n].y,j[n].z))
        B('ua'+s,F('sho'),F('el'),'ch');B('fa'+s,F('el'),F('wr'),'ua'+s);B('ha'+s,F('wr'),F('ha'),'fa'+s)
        B('th'+s,F('hip'),F('knee'),'pel');B('sh'+s,F('knee'),F('ank'),'th'+s);B('ft'+s,F('ank'),F('toe'),'sh'+s)
    bpy.ops.object.mode_set(mode='OBJECT')
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True);A.select_set(True);bpy.context.view_layer.objects.active=A
    bpy.ops.object.parent_set(type='ARMATURE_AUTO');print(k,'groups',len(o.vertex_groups),sum(1 for x in me.vertices if not x.groups))
    return o,A,eyes
def shell(body,sel,smooth,off,matl,extra=None,cuts=()):
    """copia faces do corpo, alisa e infla: vira roupa"""
    bm=bmesh.new();bm.from_mesh(body.data);bm.faces.ensure_lookup_table()
    for co,no in cuts: bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=co,plane_no=no,dist=1e-5)
    bm.faces.ensure_lookup_table()
    kill=[f for f in bm.faces if not sel(f.calc_center_median())];bmesh.ops.delete(bm,geom=kill,context='FACES')
    uv=bm.loops.layers.uv.active or bm.loops.layers.uv.new('u')
    for f in bm.faces:
        for l in f.loops: l[uv].uv=(l.vert.co.x,l.vert.co.z)
    for _ in range(smooth): bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.normal_update();N={v:v.normal.copy() for v in bm.verts}
    for v in bm.verts:
        d=off(v.co) if callable(off) else off
        v.co+=N[v]*d
        if extra: extra(v)
    # espessura na borda
    r=bmesh.ops.extrude_edge_only(bm,edges=[e for e in bm.edges if e.is_boundary]);nv=[g for g in r['geom'] if isinstance(g,bmesh.types.BMVert)]
    for v in nv:
        near=v.link_edges[0].other_vert(v);v.co-=N.get(near,Vector((0,0,0)))*.008 if near in N else Vector((0,0,0))
    me=bpy.data.meshes.new('c');bm.to_mesh(me);bm.free();me.materials.append(matl);me.shade_smooth()
    o=bpy.data.objects.new('c',me);S.collection.objects.link(o)
    for g in body.vertex_groups: o.vertex_groups.new(name=g.name)
    return o
def clothes(k,body,style):
    j=J[k];z=1 if k=='m' else .9;parts=[]
    shz=j['sho'][2];elx=j['el'][0]
    hem=j['pel'][2]-.06*z
    sho=Vector(j['sho']);ad=(Vector(j['el'])-sho).normalized();slv=sho.lerp(Vector(j['el']),.8);ncy=.0;ncz=j['nk'][2]+.012;ncn=Vector((0,-.42,1)).normalized()
    cs=[((0,0,hem),(0,0,1)),((0,ncy,ncz),ncn),(slv,ad),((-slv.x,slv.y,slv.z),(-ad.x,ad.y,ad.z))]
    def shirt(c):
        ax=abs(c.x)
        if c.z<hem or (Vector(c)-Vector((0,ncy,ncz))).dot(ncn)>0: return False
        if ax>sho.x*.95 and c.z>j['wr'][2]+.12 and (Vector((ax,c.y,c.z))-slv).dot(ad)>0: return False
        if ax>j['wr'][0]*.78 and c.z<j['wr'][2]+.12: return False
        return True
    def off(c): return .016+.034*max(0,min(1,(j['ch'][2]-c.z)/.3))+.006*noise.noise(c*9)+(.012 if abs(c.x)>j['sho'][0] else 0)
    parts.append(shell(body,shirt,30,off,SHIRT,None,cs))
    long=style.get('long',True);bot=j['ank'][2]+.02 if long else j['knee'][2]+.03
    def pants(c): return c.z<j['pel'][2]+.03 and c.z>bot and abs(c.x)<j['wr'][0]*.62+(0 if c.z>.7*z else .1)
    parts.append(shell(body,pants,10,lambda c:.016+.012*noise.noise(c*8)+(.012 if c.z<bot+.12 else 0)+(.012 if not long else 0),PANTS,None,[((0,0,bot),(0,0,1)),((0,0,j['pel'][2]+.03),(0,0,1))]))
    parts.append(shell(body,lambda c:c.z<.085*z and abs(c.x)<.3,3,.014,SHOE,None,[((0,0,.085*z),(0,0,1))]))
    H=style.get('hair','curto');zt=j['top'][2]
    if k=='m': hl=lambda c:(c.z>zt-.085-.5*max(0,c.y+.03)) if c.y<.03 else c.z>zt-.24
    else: hl=lambda c:(c.z>zt-.1-.8*max(0,c.y+.05)) if c.y<.02 else c.z>zt-.27
    ear=lambda c:abs(c.x)>(.105 if k=='m' else .105) and c.z<zt-.1
    if H=='bone':
        parts.append(shell(body,lambda c:hl(c) and not ear(c),6,.012,HAIR))
        def brim(v):
            if v.co.y<-.1*1 and v.co.z<zt-.05: v.co.y-=.085;v.co.z-=.008
        parts.append(shell(body,lambda c:c.z>zt-(.105 if c.y<0 else .125) and not ear(c),20,.03,style['capmat'],brim))
    else:
        amp={'curto':.018,'cheio':.05,'longo':.03}[H]
        def ex(v):
            n=noise.noise(v.co*22)+.5*noise.noise(v.co*50);v.co+=(v.co-Vector((0,0,zt-.13))).normalized()*n*amp*.35
            if H=='longo' and v.co.y>0 and v.co.z<zt-.12:
                t=(zt-.12-v.co.z)/.15;v.co.z-=.2*t;v.co.y+=.03*t;v.co.x*=1+.15*t
        parts.append(shell(body,lambda c:hl(c) and not ear(c),4,amp,HAIR,ex))
    return parts
def hide(o,k,style):
    j=J[k];bm=bmesh.new();bm.from_mesh(o.data);z=1 if k=='m' else .9;sho=Vector(j['sho']);ad=(Vector(j['el'])-sho).normalized();bot=(j['ank'][2]+.02 if style.get('long',True) else j['knee'][2]+.03)+.04
    def h(c):
        ax=abs(c.x)
        if c.z<.06*z: return True
        if ax>j['wr'][0]*.78 and c.z<j['wr'][2]+.12: return False
        if c.z<bot: return False
        if (c-Vector((0,0,j['nk'][2]-.03))).dot(Vector((0,-.42,1)).normalized())>0: return False
        if ax>sho.x*.95 and c.z>j['wr'][2]+.12 and (Vector((ax,c.y,c.z))-sho).dot(ad)>(Vector(j['el'])-sho).length*.8-.05: return False
        return True
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if h(f.calc_center_median())],context='FACES');bm.to_mesh(o.data);bm.free()
def aim(A,bn,d,roll=0):
    pb=A.pose.bones[bn];bpy.context.view_layer.update()
    cur=pb.matrix.copy();cd=(cur.to_3x3()@Vector((0,1,0))).normalized();q=cd.rotation_difference(Vector(d).normalized())
    M=q.to_matrix().to_4x4()@cur.to_3x3().to_4x4()
    if roll: M=Matrix.Rotation(roll,4,Vector(d).normalized())@M
    M.translation=cur.translation;pb.matrix=M;bpy.context.view_layer.update()
# frente = -Y.  direções (x: lado do braço p/ fora, y, z)
P={
 'parado':dict(),
 'bracos':dict(ua=(.45,-.15,.9),fa=(.12,-.1,1),ha=(.05,-.1,1),sp=(0,.12,1),hd=(0,-.1,1)),
 'v':dict(ua=(.8,-.1,.6),fa=(.55,-.15,.85),ha=(.5,-.1,.9),sp=(0,.1,1),hd=(0,.08,1)),
 'punho':dict(uaR=(.5,-.3,.8),faR=(-.05,-.15,1),ua=(.5,-.35,-.6),fa=(-.1,-.9,.45),sp=(0,-.05,1)),
 'palmas':dict(ua=(.35,-.6,.45),fa=(-.55,-.45,.75),ha=(-.3,-.3,.9)),
 'peito':dict(uaR=(.55,-.35,-.75),faR=(-.95,-.35,.38),haR=(-1,-.1,.15),ua=(.18,0,-1),fa=(.08,-.12,-1)),
 'andar':dict(ua=(.2,-.4,-.9),fa=(.05,-.7,-.7),uaR=(.2,.42,-.9),faR=(.1,.1,-1),thL=(.03,.32,-1),shL=(0,.55,-.85),thR=(.02,-.4,-1),shR=(0,-.02,-1),sp=(0,-.05,1)),
 'pulo':dict(ua=(.6,-.1,.8),fa=(.2,-.1,1),thL=(.12,-.45,-.9),shL=(.05,.75,-.65),thR=(.12,-.1,-1),shR=(.05,.55,-.8),sp=(0,.16,1),hd=(0,.15,1)),
 'mastro':dict(ua=(.25,-.75,.35),fa=(-.35,-.45,.85),uaR=(.3,-.75,-.25),faR=(-.35,-.75,.45),sp=(0,.1,1)),
 'abraco':dict(ua=(.95,-.12,.1),fa=(.95,-.25,-.05),ha=(.9,-.35,-.2),sp=(0,.03,1)),
 'cachecol':dict(ua=(.75,-.15,.65),fa=(.1,-.12,1),ha=(.02,-.1,1),sp=(0,.05,1),hd=(0,.08,1)),
 'chute':dict(ua=(.9,-.1,-.2),fa=(.7,-.3,-.2),uaR=(.7,.4,-.3),faR=(.6,-.1,-.2),thL=(.05,.15,-1),shL=(0,.1,-1),thR=(0,-.75,-.6),shR=(-.05,-.6,-.75),sp=(0,.2,1)),
}
def bake(k,pose,style,name,low):
    body,A,eyes=R[k]
    for pb in A.pose.bones: pb.matrix_basis.identity()
    parts=clothes(k,body,style)
    ps=P[pose]
    for bn in('sp',): 
        if 'sp' in ps: aim(A,'pel',(0,ps['sp'][1]*.5,1));aim(A,'sp',ps['sp']);aim(A,'ch',(0,ps['sp'][1]*1.3,1))
    if 'hd' in ps: aim(A,'nk',(0,ps['hd'][1]*.5-.1,1));aim(A,'hd',ps['hd'])
    for s,f in(('L',1),('R',-1)):
        for b,df in(('ua',(.16,.02,-1)),('fa',(.08,-.2,-1)),('ha',None),('th',None),('sh',None)):
            d=ps.get(b+s,ps.get(b,df))
            if d: aim(A,b+s,(d[0]*f,d[1],d[2]))
    dg=bpy.context.evaluated_depsgraph_get();out=[]
    b2=body.copy();b2.data=body.data.copy();b2.data.materials.append(SKIN);hide(b2,k,style);S.collection.objects.link(b2);parts=[b2]+parts
    for e in eyes:
        em=e.copy();em.materials.append(EYE);em.materials.append(IRIS);em.shade_smooth()
        ys=[v.co.y for v in em.vertices];y0=min(ys);yr=max(ys)-y0
        for f in em.polygons:
            if sum(em.vertices[i].co.y for i in f.vertices)/len(f.vertices)<y0+yr*.11: f.material_index=1
        eo=bpy.data.objects.new('e',em);S.collection.objects.link(eo);g=eo.vertex_groups.new(name='hd');g.add(range(len(em.vertices)),1,'REPLACE');parts.append(eo)
    for p in parts:
        for m in list(p.modifiers): p.modifiers.remove(m)
        m=p.modifiers.new('a','ARMATURE');m.object=A
        if p is b2:pass
        d=p.modifiers.new('d','DECIMATE');d.ratio=.1 if low else .5
    bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
    bm=bmesh.new();mats=[]
    for p in parts:
        me=bpy.data.meshes.new_from_object(p.evaluated_get(dg));base=len(mats);mats+=[m for m in me.materials]
        n=len(bm.faces);bm.from_mesh(me);bm.faces.ensure_lookup_table()
        for f in bm.faces[n:]: f.material_index+=base;f.smooth=True
        bpy.data.meshes.remove(me)
    me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free()
    for m in mats: me.materials.append(m)
    for p in parts: bpy.data.objects.remove(p,do_unlink=True)
    z=min(v.co.z for v in me.vertices)
    if pose!='pulo':
        for v in me.vertices: v.co.z-=z
    me.use_fake_user=True;return me
R={'m':rig('m'),'f':rig('f')}
capw=mat('cap_w',lambda n,p:setattr(p.inputs['Base Color'],'default_value',(.7,.7,.7,1)));capb=mat('cap_b',lambda n,p:setattr(p.inputs['Base Color'],'default_value',(.015,.015,.018,1)))
random.seed(4);made=[]
styles={'m':[dict(hair='curto'),dict(hair='bone',capmat=capb),dict(hair='cheio',long=False),dict(hair='curto',long=False),dict(hair='bone',capmat=capw,long=False)],'f':[dict(hair='longo'),dict(hair='cheio'),dict(hair='longo',long=False)]}
PS=list(P)[int(sys.argv[1])::4]
for pose in PS:
    for k in 'mf':
        sts=styles[k] if pose not in('chute',) else styles[k][:1]
        for i,st in enumerate(sts):
            made.append(bake(k,pose,st,f'P_{pose}_{k}{i}',0));bake(k,pose,st,f'L_{pose}_{k}{i}',1)
    print(pose,flush=True)
bpy.data.libraries.write(f'people{sys.argv[1]}.blend',set(made)|{m for m in bpy.data.meshes if m.name.startswith('L_')},fake_user=True)
