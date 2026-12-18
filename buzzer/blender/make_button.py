# blender -b -P make_button.py  -> ../btn-idle.png, ../btn-down.png  (then bloom.py)
import bpy, math, os
out=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.samples=110; sc.cycles.use_denoising=True
sc.cycles.max_bounces=8; sc.cycles.transmission_bounces=6; sc.cycles.glossy_bounces=8
sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False
sc.cycles.device='GPU'
sc.render.resolution_x=1100; sc.render.resolution_y=1000
sc.view_settings.view_transform='Standard'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
w.node_tree.nodes['Background'].inputs[0].default_value=(0,0,0,1)

def mat(name,base,metal=0,rough=.4,emit=None,es=0,trans=0,coat=0,ior=1.45):
    m=bpy.data.materials.new(name); m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']; i=b.inputs
    i['Base Color'].default_value=base; i['Metallic'].default_value=metal; i['Roughness'].default_value=rough
    i['IOR'].default_value=ior
    if emit: i['Emission Color'].default_value=emit; i['Emission Strength'].default_value=es
    if trans: i['Transmission Weight'].default_value=trans
    if coat: i['Coat Weight'].default_value=coat; i['Coat Roughness'].default_value=.03
    return m

def lathe(name,prof,m,seg=160,sub=1):
    import bmesh
    me=bpy.data.meshes.new(name); bm=bmesh.new()
    rings=[]
    for (r,z) in prof:
        rings.append([bm.verts.new((r*math.cos(2*math.pi*k/seg),r*math.sin(2*math.pi*k/seg),z)) for k in range(seg)])
    for a in range(len(rings)-1):
        for k in range(seg):
            k2=(k+1)%seg
            try: bm.faces.new((rings[a][k],rings[a][k2],rings[a+1][k2],rings[a+1][k]))
            except ValueError: pass
    bm.normal_update(); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
    for p in me.polygons: p.use_smooth=True
    if sub: s=o.modifiers.new('s','SUBSURF'); s.levels=2; s.render_levels=2
    me.materials.append(m); return o

black=mat('black',(.012,.012,.014,1),0,.18,coat=1)
steel=mat('steel',(.6,.62,.6,1),1,.12)
G=(.04,1,.1,1)
glass=mat('glass',(.08,.9,.12,1),0,.05,G,.0,trans=.96,coat=1,ior=1.5)
core=mat('core',(.2,1,.3,1),0,.3,G,6.0)
floor=mat('floor',(.004,.004,.005,1),0,.4)

# black rounded block base + neck + tall hemisphere dome (game-show buzzer)
bpy.ops.mesh.primitive_cube_add(size=2,location=(0,0,.62)); base=bpy.context.object; base.scale=(2.2,2.2,.62)
bv=base.modifiers.new('b','BEVEL'); bv.width=.18; bv.segments=8; bv.limit_method='ANGLE'
bpy.ops.object.shade_smooth(); base.data.materials.append(black)
lathe('neck',[(0,1.22),(1.72,1.22),(1.74,1.3),(1.66,1.38),(1.62,1.5),(0,1.5)],black,sub=0)
def hemi(R,H,n=36,wall=0.0):
    p=[(0,0),(R,0)]
    if wall: p.append((R,wall))
    for k in range(1,n+1):
        t=math.pi/2*k/n; p.append((R*math.cos(t),wall+H*math.sin(t)))
    return p
def make_cap(z,es):
    cap=lathe('cap',hemi(1.55,1.45,wall=.1),glass,sub=0); cap.location.z=1.4+z
    cm=mat('core%d'%int(es*10),(.05,1,.12,1),0,.3,G,es)
    c=lathe('core',hemi(1.15,1.05,wall=.05),cm,sub=0); c.location.z=1.45+z
    return cap,c
# lights: big overhead softbox + two side strips for long glass highlights
def area(loc,rot,e,size,sy=None,color=(1,1,1)):
    d=bpy.data.lights.new('a','AREA'); d.energy=e; d.size=size; d.color=color
    if sy: d.shape='RECTANGLE'; d.size_y=sy
    o=bpy.data.objects.new('a',d); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=rot
area((0,-1.5,8),(0,0,0),900,5,3)
area((-5.5,0,3.5),(0,math.radians(-60),0),500,1.2,4)
area((5.5,0,3.5),(0,math.radians(60),0),500,1.2,4)
area((0,5,4),(math.radians(-130),0,0),300,3,1.5,(.8,1,.85))

bpy.ops.mesh.primitive_plane_add(size=60,location=(0,0,0)); fl=bpy.context.object; fl.data.materials.append(floor)

cam=bpy.data.cameras.new('c'); cam.lens=70
co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
co.location=(-7.6,-11.4,8.0)
t=bpy.data.objects.new('t',None); sc.collection.objects.link(t); t.location=(0,0,1.5)
tc=co.constraints.new('TRACK_TO'); tc.target=t; tc.track_axis='TRACK_NEGATIVE_Z'; tc.up_axis='UP_Y'
cam.dof.use_dof=False

def render(name,z,es):
    objs=make_cap(z,es)
    sc.render.filepath=os.path.join(out,name); bpy.ops.render.render(write_still=True)
    for o in objs: bpy.data.objects.remove(o)
render('btn-idle-raw.png',0,2.2)
render('btn-down-raw.png',-.4,4.5)
