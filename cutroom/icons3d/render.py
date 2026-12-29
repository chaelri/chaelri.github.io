# The title icons, modelled and rendered in Blender (Cycles). Everything here is made in code, no downloaded models.
# blender -b -P render.py -- <icon> <out dir> [size] [samples] [frames|"still"]
import bpy, sys, math, random, os
import numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]
ICON, OUT = a[0], a[1]; SIZE = int(a[2]) if len(a) > 2 else 320; SAMP = int(a[3]) if len(a) > 3 else 48; MODE = a[4] if len(a) > 4 else '75'
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = SAMP; S.cycles.use_denoising = True
S.render.film_transparent = True; S.render.resolution_x = S.render.resolution_y = SIZE; S.view_settings.view_transform = 'AgX'
S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = -.25
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.use_persistent_data = True
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = True
    S.cycles.device = 'GPU'
except Exception as e: print('cpu', e)

def mat(name, color=(.8, .8, .8), rough=.5, metal=0., **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m, m.node_tree, b
class N:
    "little helper so shader maths reads like maths"
    def __init__(s, t): s.t = t
    def new(s, k, **kw):
        n = s.t.nodes.new(k)
        for q, v in kw.items(): setattr(n, q, v)
        return n
    def m(s, op, x, y=None, c=False):
        n = s.new('ShaderNodeMath', operation=op, use_clamp=c)
        for i, v in enumerate((x, y)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: s.t.links.new(v, n.inputs[i])
        return n.outputs[0]
    def step(s, x, lo, hi):
        n = s.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); s.t.links.new(x, n.inputs[0]); n.inputs[1].default_value = lo; n.inputs[2].default_value = hi; return n.outputs[0]
    def mix(s, f, c1, c2):
        n = s.new('ShaderNodeMix', data_type='RGBA'); s.t.links.new(f, n.inputs[0])
        for i, c in ((6, c1), (7, c2)):
            if isinstance(c, tuple): n.inputs[i].default_value = (*c, 1)
            else: s.t.links.new(c, n.inputs[i])
        return n.outputs[2]
    def xyz(s):
        g = s.new('ShaderNodeTexCoord'); v = s.new('ShaderNodeVectorMath', operation='NORMALIZE'); s.t.links.new(g.outputs['Object'], v.inputs[0])
        q = s.new('ShaderNodeSeparateXYZ'); s.t.links.new(v.outputs[0], q.inputs[0]); return g.outputs['Object'], q.outputs
    def bump(s, h, strength, dist, into=None):
        n = s.new('ShaderNodeBump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist; s.t.links.new(h, n.inputs['Height'])
        if into: s.t.links.new(into, n.inputs['Normal'])
        return n.outputs[0]
    def noise(s, v, scale, detail=3):
        n = s.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; s.t.links.new(v, n.inputs['Vector']); return n.outputs['Fac' if 'Fac' in n.outputs else 0]
    def cells(s, v, scale):
        n = s.new('ShaderNodeTexVoronoi'); n.inputs['Scale'].default_value = scale; s.t.links.new(v, n.inputs['Vector']); return n.outputs['Distance']

root = bpy.data.objects.new('root', None); S.collection.objects.link(root)
def add(o, m=None, smooth=True):
    if o.name not in S.collection.objects: S.collection.objects.link(o)
    o.parent = root
    if m: o.data.materials.append(m)
    if smooth and o.type == 'MESH': o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def sphere(r, loc=(0, 0, 0), scale=(1, 1, 1), m=None, seg=96):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r); o = bpy.context.object; o.data.transform(Matrix.Diagonal((*scale, 1))); o.location = loc
    return add(o, m)
def mesh(name, v, f, m=None):
    d = bpy.data.meshes.new(name); d.from_pydata([tuple(q) for q in v], [], f); d.update(); return add(bpy.data.objects.new(name, d), m)
def lathe(name, prof, m, n=96, loc=(0, 0, 0)):
    v = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for r, z in prof for k in range(n)]
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n)]
    o = mesh(name, v, f, m); o.location = loc; s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1; return o
def tube(name, pts, r, m):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 4
    for q, p in zip(s.points, pts): q.co = (*p, 1)
    return add(bpy.data.objects.new(name, c), m)

def basketball():
    m, t, b = mat('leather', rough=.52); n = N(t); v, (x, y, z) = n.xyz()
    ab = lambda q: n.m('ABSOLUTE', q)
    # seams: two great circles, two side loops
    d = n.m('MINIMUM', n.m('MINIMUM', ab(x), ab(z)), ab(n.m('SUBTRACT', ab(x), .72)))
    seam = n.step(d, .014, .026); tone = n.noise(v, 3)
    skin = n.mix(tone, (.50, .085, .008), (.70, .15, .016)); t.links.new(n.mix(seam, (.012, .010, .010), skin), b.inputs['Base Color'])
    peb = n.m('MULTIPLY', n.step(n.cells(v, 44), .05, .5), seam)
    t.links.new(n.bump(n.step(d, .008, .035), 1, .035, n.bump(peb, .7, .012)), b.inputs['Normal'])
    sphere(1, m=m, seg=160)
def dodgeball():
    m, t, b = mat('rubber', rough=.36, Coat_Weight=.25, Coat_Roughness=.2, Subsurface_Weight=.05); n = N(t); v, (x, y, z) = n.xyz(); ab = lambda q: n.m('ABSOLUTE', q)
    ang = n.m('ARCCOSINE', ab(y))                    # rings around the pole that faces us
    ring = n.m('MINIMUM', ab(n.m('SUBTRACT', ang, .50)), ab(n.m('SUBTRACT', ang, .62)))
    band = n.step(ring, .022, .034); disc = n.step(ang, .15, .165)
    d = n.m('MULTIPLY', band, disc)
    red = n.mix(n.noise(v, 2.2), (.50, .010, .010), (.72, .022, .016)); t.links.new(n.mix(d, (.86, .80, .70), red), b.inputs['Base Color'])
    grain = n.m('MULTIPLY', n.step(n.cells(v, 46), .05, .5), d); seam = n.step(ab(y), .006, .022)
    t.links.new(n.bump(seam, .8, .02, n.bump(n.m('SUBTRACT', 1, d), .5, .02, n.bump(grain, .32, .008))), b.inputs['Normal'])
    sphere(1, m=m, seg=160)
def pickleball():
    m, t, b = mat('plastic', (.50, .72, .012), .34, Subsurface_Weight=.12, Coat_Weight=.15); n = N(t); v, c = n.xyz()
    t.links.new(n.bump(n.noise(v, 90, 2), .06, .01), b.inputs['Normal'])
    o = sphere(1, m=m, seg=192); s = o.modifiers.new('wall', 'SOLIDIFY'); s.thickness = .075
    K = 40; vs = []; fs = []
    for i in range(K):
        z = 1 - 2 * (i + .5) / K; q = math.pi * (1 + 5 ** .5) * i; d = Vector((math.sqrt(1 - z * z) * math.cos(q), math.sqrt(1 - z * z) * math.sin(q), z)); u = d.orthogonal().normalized(); w = d.cross(u); k = len(vs); R = 28
        for h in (.75, 1.25): vs += [d * h + (u * math.cos(2 * math.pi * j / R) + w * math.sin(2 * math.pi * j / R)) * .118 for j in range(R)]
        fs += [(k + j, k + (j + 1) % R, k + R + (j + 1) % R, k + R + j) for j in range(R)] + [tuple(k + R - 1 - j for j in range(R)), tuple(k + R + j for j in range(R))]
    c = mesh('holes', vs, fs); c.hide_render = True; q = o.modifiers.new('cut', 'BOOLEAN'); q.object = c; q.operation = 'DIFFERENCE'; q.solver = 'EXACT'
    bpy.context.view_layer.update(); d = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = d; bpy.data.objects.remove(c)   # cut once, not every frame
def badminton():
    cork, t, b = mat('cork', (.80, .66, .47), .55); n = N(t); v, c = n.xyz(); t.links.new(n.mix(n.step(n.noise(v, 14), .35, .7), (.86, .76, .60), (.66, .48, .30)), b.inputs['Base Color']); t.links.new(n.bump(n.noise(v, 30), .15, .02), b.inputs['Normal'])
    green = mat('ribbon', (.02, .30, .12), .3, Coat_Weight=.4)[0]; quill = mat('quill', (.93, .88, .76), .35, Subsurface_Weight=.2)[0]; thread = mat('thread', (.9, .9, .88), .6)[0]
    web, t, b = mat('feather', (.93, .93, .91), .6); n = N(t); uv = n.new('ShaderNodeUVMap'); sp = n.new('ShaderNodeSeparateXYZ'); t.links.new(uv.outputs[0], sp.inputs[0])
    w = n.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 16; w.inputs['Distortion'].default_value = 2.5; mp = n.new('ShaderNodeCombineXYZ'); t.links.new(n.m('ADD', n.m('ABSOLUTE', n.m('SUBTRACT', sp.outputs[0], .5)), n.m('MULTIPLY', sp.outputs[1], 1.6)), mp.inputs[0]); t.links.new(mp.outputs[0], w.inputs['Vector'])
    t.links.new(n.bump(w.outputs['Fac' if 'Fac' in w.outputs else 1], .35, .012), b.inputs['Normal']); t.links.new(n.mix(w.outputs['Fac' if 'Fac' in w.outputs else 1], (.80, .81, .82), (.97, .97, .95)), b.inputs['Base Color'])
    tr = n.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (.95, .94, .9, 1); mx = n.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .3; o = [q for q in t.nodes if q.type == 'OUTPUT_MATERIAL'][0]
    t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0])
    R = .36; lathe('cork', [(.001, -R)] + [(R * math.sin(q), -R * math.cos(q)) for q in np.linspace(.15, math.pi / 2, 10)] + [(R, .10), (R, .22), (R * .96, .25), (.001, .25)], cork)
    lathe('ribbon', [(R * 1.0, .07), (R * 1.03, .08), (R * 1.03, .19), (R * 1.0, .20)], green)
    H = 1.62; rad = lambda h: R * .82 + (.98 - R * .82) * (h / H) ** .92
    for i in range(16):
        an = 2 * math.pi * i / 16; P = lambda h, s, o=0.: (Matrix.Rotation(an, 3, 'Z') @ Matrix.Rotation(s / max(.25, rad(h)), 3, 'Z')) @ Vector((rad(h) + o, 0, h + .2))
        tube(f'q{i}', [P(h, 0, -.006) for h in np.linspace(0, H * .97, 8)], .0135, quill)
        vs = []; us = []; f = []; A, B = 22, 11
        for j in range(A):
            k = j / (A - 1); h = H * (.42 + .58 * k); w = .205 * min(1, (k / .16) ** .6 if k else .0) * (1 - max(0, (k - .80) / .20) ** 2.2 * .80) + .008
            for q in range(B):
                s = (q / (B - 1) - .5) * 2; tip = -.10 * s * s * max(0, (k - .6) / .4); vs.append(P(h + tip, s * w, .022 * s + .010 * (1 - s * s))); us.append((s / 2 + .5, k))
        f = [(j * B + q, j * B + q + 1, (j + 1) * B + q + 1, (j + 1) * B + q) for j in range(A - 1) for q in range(B - 1)]
        o = mesh(f'f{i}', vs, f, web); u = o.data.uv_layers.new(name='UVMap')
        for l in o.data.loops: u.data[l.index].uv = us[l.vertex_index]
    for h in (.30, .50):
        bpy.ops.mesh.primitive_torus_add(major_radius=rad(h) + .004, minor_radius=.016, major_segments=96); o = bpy.context.object; o.location = (0, 0, h + .2); add(o, thread)
    for o in root.children: o.location.z -= .74
    root.scale = (.76,) * 3
def lion():
    random.seed(4); rng = np.random.default_rng(4)
    gold = mat('coat', (.72, .36, .085), .75)[0]; cream = mat('muzzle', (.90, .72, .46), .8)[0]; dark = mat('nose', (.045, .018, .014), .22, Coat_Weight=.8)[0]; eye = mat('eye', (.012, .007, .005), .05, Coat_Weight=1.)[0]; amber = mat('iris', (.42, .16, .015), .1, Coat_Weight=1.)[0]; inner = mat('ear', (.55, .24, .14), .8)[0]
    head = ((0, 0, 0), (.70, .62, .68))
    sphere(1, scale=head[1], m=gold)
    parts = [((-.17, -.56, -.20), (.215, .20, .17), cream), ((.17, -.56, -.20), (.215, .20, .17), cream), ((0, -.50, -.38), (.17, .17, .12), cream), ((0, -.55, .02), (.125, .16, .22), gold)]
    for l, s, m in parts: sphere(1, l, s, m)
    for sx in (-1, 1):
        sphere(1, (sx * .55, -.20, .60), (.235, .12, .235), gold); sphere(1, (sx * .55, -.29, .59), (.145, .06, .15), inner)
        sphere(.108, (sx * .255, -.525, .165), m=amber); sphere(.084, (sx * .248, -.565, .16), m=eye); lid = sphere(.122, (sx * .255, -.522, .168), m=gold); lid.data.transform(Matrix.Identity(4)); bm = [v.index for v in lid.data.vertices if v.co.z < .075 - sx * v.co.x * .12]; import bmesh; q = bmesh.new(); q.from_mesh(lid.data); q.verts.ensure_lookup_table(); bmesh.ops.delete(q, geom=[q.verts[i] for i in bm], context='VERTS'); q.to_mesh(lid.data); q.free(); sphere(.021, (sx * .248 - .03, -.638, .195), m=mat('g', (1, 1, 1), .2, Emission_Strength=2., Emission_Color=(1, 1, 1, 1))[0])
    sphere(1, (0, -.715, -.045), (.105, .075, .068), dark)
    tube('mouth', [(0, -.745, -.10), (0, -.765, -.17), (0, -.745, -.25)], .011, dark)
    for sx in (-1, 1): tube('smile', [(0, -.755, -.24), (sx * .08, -.765, -.32), (sx * .20, -.755, -.315), (sx * .29, -.69, -.21)], .015, dark)
    def fur(name, roots, dirs, length, width, cols, curl=.12, n=7, drop=.2):
        k = len(roots); c = bpy.data.hair_curves.new(name); c.add_curves([n] * k); P = np.zeros((k, n, 3)); side = rng.normal(size=(k, 3)); L = length * rng.uniform(.75, 1.15, (k, 1)); g = np.floor(np.arctan2(roots[:, 2], roots[:, 0]) * 9) * 31 + np.floor(roots[:, 1] * 9); clump = np.stack([np.sin(g * 12.9 + q) * 1.3 for q in (0, 2, 4)], 1)
        for j in range(n): f = j / (n - 1); P[:, j] = roots + dirs * L * f + (side * curl * .30 + clump * curl) * L * f * f + np.array([0, 0, -drop]) * L * f * f
        c.points.foreach_set('position', P.ravel().astype(np.float32)); at = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.tile(np.linspace(1, .12, n) * width, k).astype(np.float32))
        m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .62; N_ = N(t); h = N_.new('ShaderNodeHairInfo'); r = N_.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*cols[0], 1); r.color_ramp.elements[1].color = (*cols[1], 1)
        t.links.new(N_.m('ADD', N_.m('MULTIPLY', h.outputs['Random'], .6), N_.m('MULTIPLY', h.outputs['Intercept'], .4)), r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color'])
        c.materials.append(m); add(bpy.data.objects.new(name, c))
    def shell(l, s, k, keep):
        v = rng.normal(size=(k, 3)); v /= np.linalg.norm(v, axis=1)[:, None]; p = np.array(l) + v * np.array(s); nn = v / np.array(s); nn /= np.linalg.norm(nn, axis=1)[:, None]; q = keep(p); return p[q], nn[q]
    # short coat on the face, long mane in layers behind it
    clear = lambda p: ~((np.hypot(np.abs(p[:, 0]) - .262, p[:, 2] - .165) < .115) & (p[:, 1] < -.3)) & ~((np.hypot(p[:, 0], p[:, 2] + .045) < .10) & (p[:, 1] < -.5))
    p, d = shell(*head, 42000, clear); d = d * .55 + np.array([0, .25, .05]) + p * .55; d /= np.linalg.norm(d, axis=1)[:, None]; fur('coat', p, d, .075, .0042, ((.50, .20, .035), (.93, .56, .17)))
    for i, (l, s, m) in enumerate(parts):
        p, d = shell(l, s, 7000, lambda p: clear(p) & (p[:, 1] < -.35)); fur(f'm{i}', p, d * .5 + np.array([0, .35, -.15]), .06, .0038, ((.78, .52, .26), (1., .88, .66)) if m is cream else ((.50, .20, .035), (.93, .56, .17)))
    for sx in (-1, 1): p, d = shell((sx * .55, -.20, .60), (.235, .12, .235), 9000, lambda p: ~((np.hypot(p[:, 0] - sx * .55, p[:, 2] - .59) < .13) & (p[:, 1] < -.24))); fur(f'e{sx}', p, d, .07, .004, ((.50, .20, .035), (.93, .56, .17)))
    for k, (r, y, L, c0, c1) in enumerate([(.63, -.16, .24, (.40, .12, .018), (.78, .34, .06)), (.68, -.06, .33, (.30, .072, .011), (.64, .22, .035)), (.70, .08, .42, (.17, .036, .007), (.46, .13, .02)), (.62, .24, .52, (.085, .018, .005), (.30, .075, .012))]):
        q = rng.uniform(0, 2 * math.pi, 30000); j = rng.normal(size=(30000, 2)) * .045; ro = np.stack([np.cos(q) * (r + j[:, 0]), y + j[:, 1], np.sin(q) * (r + j[:, 0]) * .97], 1); di = np.stack([np.cos(q), np.full_like(q, -.55 + .22 * k), np.sin(q)], 1); di /= np.linalg.norm(di, axis=1)[:, None]
        fur(f'mane{k}', ro, di, L, .0046, (c0, c1), .34, 10, .55)
    root.scale = (.76,) * 3
def winner():
    gold, t, b = mat('gold', (1., .60, .13), .17, 1.); n = N(t); v, c = n.xyz(); t.links.new(n.m('ADD', .13, n.m('MULTIPLY', n.noise(v, 5), .12)), b.inputs['Roughness'])
    wood = mat('base', (.012, .030, .115), .22, Coat_Weight=1., Coat_Roughness=.06)[0]
    lathe('cup', [(.001, -.02), (.10, -.02), (.16, .02), (.33, .13), (.47, .32), (.545, .56), (.57, .82), (.585, .98), (.62, 1.02), (.635, 1.05), (.62, 1.075), (.585, 1.06), (.555, .98), (.53, .80), (.50, .56), (.42, .34), (.25, .17), (.001, .12)], gold)
    lathe('stem', [(.001, 0), (.10, 0), (.085, -.06), (.075, -.12), (.14, -.15), (.155, -.19), (.14, -.23), (.075, -.26), (.08, -.36), (.14, -.44), (.27, -.50), (.36, -.53), (.37, -.57), (.001, -.57)], gold)
    lathe('base', [(.001, -.56), (.40, -.56), (.425, -.58), (.43, -.62), (.45, -.92), (.50, -.94), (.51, -.98), (.51, -1.03), (.49, -1.05), (.001, -1.05)], wood)
    for sx in (-1, 1): tube('h', [(sx * .53, 0, .86), (sx * .72, 0, .96), (sx * .93, 0, .88), (sx * .96, 0, .62), (sx * .80, 0, .38), (sx * .60, 0, .27), (sx * .43, 0, .27)], .046, gold)
    # star on the cup, plate on the base
    s = [(math.sin(math.pi * k / 5) * (.20 if k % 2 == 0 else .088), math.cos(math.pi * k / 5) * (.20 if k % 2 == 0 else .088)) for k in range(10)]; hit = lambda x, z: -math.sqrt(max(0, (.548 if z > .5 else .5) ** 2 - x * x))
    for side in (1, -1): mesh('star', [(0, side * (-.625), .62)] + [(x * side, side * (-.555 + .10 * abs(x)), .62 + z) for x, z in s], [(0, k + 1, (k + 1) % 10 + 1) for k in range(10)], mat('starm', (1., .86, .45), .12, 1.)[0]).data.polygons.foreach_set('use_smooth', [False] * 10)
    for side in (1, -1):
        W = 14; vs = [(r * math.sin(q) * side, -r * math.cos(q) * side, z) for z, r in ((-.67, .443), (-.85, .455)) for q in np.linspace(-.5, .5, W)]; mesh('plate', vs, [(k, k + 1, W + k + 1, W + k) for k in range(W - 1)], gold)
    root.scale = (.90,) * 3
dict(basketball=basketball, dodgeball=dodgeball, pickleball=pickleball, badminton=badminton, lion=lion, winner=winner)[ICON]()

# studio light: soft HDRI fill that ships with Blender, big key, rim on the dark side
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; e = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
e.image = bpy.data.images.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'studiolights/world/studio.exr' if ICON != 'winner' else 'studiolights/world/interior.exr')); w.node_tree.links.new(e.outputs[0], w.node_tree.nodes['Background'].inputs[0]); w.node_tree.nodes['Background'].inputs[1].default_value = .5
def light(loc, size, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
light((-3.2, -4.2, 4.6), 2.6, 420, (1, .96, .9)); light((4.2, 1.6, 2.2), 2.2, 330, (.75, .86, 1)); light((3, -4, -1.5), 3, 45)
cam = bpy.data.cameras.new('c'); cam.lens = 85; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); far = 9.2; co.location = (0, -far, 1.15); co.rotation_euler = (Vector((0, 0, 0)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.sensor_width = 36
cam.angle = 2 * math.atan(1.10 / far) if ICON not in ('lion',) else 2 * math.atan(1.16 / far); S.camera = co

# comes in spinning and eases into its best side
F = 75; rest, turns, tilt = dict(basketball=(.42, 1.6, (.30, -.32)), dodgeball=(.34, 1.6, (.16, -.10)), pickleball=(.2, 1.6, (.25, .2)), badminton=(.3, 1.25, (.30, .50)), lion=(-.20, 0, (0, 0)), winner=(.06, 1.5, (0, 0)))[ICON]
def pose(k):
    s = min(1, k / (F - 1)); q = (1 - s) ** 3
    if ICON == 'lion': return Matrix.Rotation(.10 * q * math.sin(k * .30), 4, 'Y') @ Matrix.Rotation(rest - 1.5 * q * math.cos(k * .10), 4, 'Z')
    own = Matrix.Rotation(rest + turns * 2 * math.pi * q, 4, 'Z')
    return Matrix.Rotation(tilt[1], 4, 'Y') @ Matrix.Rotation(tilt[0], 4, 'X') @ own
base = Matrix.Diagonal((*root.scale, 1))
for k in ([F - 1] if MODE == 'still' else range(F)):
    root.matrix_world = Matrix.Translation({'badminton': (-.27, 0, -.20), 'lion': (0, 0, .05)}.get(ICON, (0, 0, 0))) @ pose(k) @ base; S.render.filepath = f'{OUT}/{ICON}' + ('' if MODE == 'still' else f'_{k:03d}') + '.png'; bpy.ops.render.render(write_still=True)
