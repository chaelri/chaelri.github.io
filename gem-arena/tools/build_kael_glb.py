"""Build a genuinely upgraded 3D Kael in Blender (smooth beveled armor + crisp faceted gem core)
and export as gem-arena/assets/kael.glb.

Run with:
  blender -b --python gem-arena/tools/build_kael_glb.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "assets"))
OUT_GLB = os.path.join(OUT_DIR, "kael.glb")
PREVIEW_PNG = "/tmp/kael_preview.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(hex_str):
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    def conv(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (conv(r), conv(g), conv(b), 1.0)


def make_mat(name, hex_color, metallic=0.0, roughness=0.35, emission_hex=None, emission_strength=0.0, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb_to_linear(hex_color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission_hex and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = srgb_to_linear(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_empty(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.08
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def shade_mesh(obj, smooth=True, subdiv=0, bevel=0.0, bevel_segs=2):
    mesh = obj.data
    for p in mesh.polygons:
        p.use_smooth = smooth
    if bevel > 0:
        b = obj.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = bevel_segs
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(32)
    if subdiv > 0:
        s = obj.modifiers.new("Subsurf", "SUBSURF")
        s.levels = subdiv
        s.render_levels = subdiv


def make_lathe(name, profile, sides=24, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, twist_half=False):
    bm = bmesh.new()
    rings = []
    for k, (r, y) in enumerate(profile):
        off = 0.5 if (twist_half and k % 2 == 1) else 0.0
        if r <= 1e-5:
            rings.append([bm.verts.new((0.0, 0.0, y))])
        else:
            ring = []
            for i in range(sides):
                a = ((i + off) / sides) * math.pi * 2.0
                ring.append(bm.verts.new((math.cos(a) * r, -math.sin(a) * r, y)))
            rings.append(ring)

    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]
        if len(A) == 1 and len(B) > 1:
            for i in range(len(B)):
                bm.faces.new((A[0], B[(i + 1) % len(B)], B[i]))
        elif len(B) == 1 and len(A) > 1:
            for i in range(len(A)):
                bm.faces.new((A[i], A[(i + 1) % len(A)], B[0]))
        elif len(A) > 1 and len(B) > 1:
            n = len(A)
            if smooth and not twist_half:
                for i in range(n):
                    ni = (i + 1) % n
                    bm.faces.new((A[i], A[ni], B[ni], B[i]))
            else:
                o1 = 0.5 if (twist_half and k % 2 == 1) else 0.0
                o2 = 0.5 if (twist_half and (k + 1) % 2 == 1) else 0.0
                for i in range(n):
                    j = (i + 1) % n if (o1 - o2 > 0) else i
                    bm.faces.new((A[i], A[(i + 1) % n], B[j]))
                for j in range(n):
                    i = (j + 1) % n if (o2 - o1 > 0) else j
                    bm.faces.new((B[j], B[(j + 1) % n], A[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    shade_mesh(obj, smooth=smooth)
    return obj


def make_sculpted_box(name, size=(1, 1, 1), bevel=0.025, bevel_segs=2, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), taper_top=1.0, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        t = taper_top if v.co.z > 0 else 1.0
        v.co.x *= sx * t
        v.co.y *= sy * t
        v.co.z *= sz
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    shade_mesh(obj, smooth=smooth, bevel=bevel, bevel_segs=bevel_segs)
    return obj


def make_curved_ribbon(name, pts, widths, thicknesses, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    """Create a smooth flowing ribbon (plume, scarf, or cape) along 3D spine points."""
    bm = bmesh.new()
    rings = []
    n = len(pts)
    for i, (p, w, th) in enumerate(zip(pts, widths, thicknesses)):
        if i == n - 1 and w < 0.02:
            rings.append([bm.verts.new(p)])
        else:
            v0 = bm.verts.new((p[0], p[1], p[2] + th))
            v1 = bm.verts.new((p[0] + w, p[1], p[2]))
            v2 = bm.verts.new((p[0], p[1], p[2] - th))
            v3 = bm.verts.new((p[0] - w, p[1], p[2]))
            rings.append([v0, v1, v2, v3])

    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]
        if len(B) == 1:
            for i in range(len(A)):
                bm.faces.new((A[i], A[(i + 1) % len(A)], B[0]))
        else:
            for i in range(len(A)):
                ni = (i + 1) % len(A)
                bm.faces.new((A[i], A[ni], B[ni], B[i]))
    bm.faces.new(rings[0][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    shade_mesh(obj, smooth=smooth, subdiv=1 if smooth else 0)
    return obj


def make_pauldron(name, side_sign, mat_steel, mat_trim, parent):
    """Curved, layered knight shoulder pauldron hugging the shoulder cleanly."""
    make_lathe(
        f"{name}_Shell",
        [(0.34, -0.02), (0.39, 0.06), (0.35, 0.17), (0.20, 0.25), (0.0, 0.28)],
        sides=20,
        mat=mat_steel,
        parent=parent,
        loc=(side_sign * 0.02, 0, -0.10),
        rot=(0, -side_sign * 0.28, 0),
        scale=(1.05, 0.95, 1.05),
        smooth=True,
    )
    make_lathe(
        f"{name}_Rim",
        [(0.34, -0.03), (0.41, 0.01), (0.40, 0.06), (0.35, 0.08)],
        sides=20,
        mat=mat_trim,
        parent=parent,
        loc=(side_sign * 0.02, 0, -0.10),
        rot=(0, -side_sign * 0.28, 0),
        scale=(1.05, 0.95, 1.05),
        smooth=True,
    )


def make_sword(mat_blade, mat_core, mat_gold, mat_ruby, mat_grip, parent):
    """Sculpted greatsword with fuller, beveled edges, winged guard, and blade_base/tip markers."""
    bm = bmesh.new()
    # Blade along +Z from z=0.06 to z=1.78
    sections = [
        (0.06, 0.09, 0.028),
        (0.16, 0.14, 0.042),
        (0.55, 0.13, 0.038),
        (1.15, 0.15, 0.044),
        (1.48, 0.11, 0.032),
        (1.66, 0.045, 0.014),
    ]
    rings = []
    for z, w, th in sections:
        rings.append([bm.verts.new(p) for p in ((w, 0, z), (0, th, z), (-w, 0, z), (0, -th, z))])
    tip = bm.verts.new((0, 0, 1.82))
    bm.faces.new(rings[0][::-1])
    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]
        for i in range(4):
            ni = (i + 1) % 4
            bm.faces.new((A[i], B[i], B[ni], A[ni]))
    last = rings[-1]
    for i in range(4):
        ni = (i + 1) % 4
        bm.faces.new((last[i], tip, last[ni]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Kael_Sword_Blade")
    bm.to_mesh(mesh)
    bm.free()
    blade = bpy.data.objects.new("Kael_Sword_Blade", mesh)
    blade.data.materials.append(mat_blade)
    bpy.context.scene.collection.objects.link(blade)
    blade.parent = parent
    shade_mesh(blade, smooth=False, bevel=0.006, bevel_segs=1)

    # Molten fire fuller core
    make_sculpted_box("Sword_Core", size=(0.046, 0.056, 1.32), bevel=0.01, mat=mat_core, parent=parent, loc=(0, 0, 0.78), taper_top=0.45, smooth=True)

    # Winged crossguard
    make_sculpted_box("Sword_Guard", size=(0.56, 0.14, 0.10), bevel=0.02, mat=mat_gold, parent=parent, loc=(0, 0, 0.04), taper_top=0.82, smooth=True)
    for sx in (-1, 1):
        make_sculpted_box(
            f"Guard_Horn_{sx}",
            size=(0.16, 0.09, 0.09),
            bevel=0.015,
            mat=mat_gold,
            parent=parent,
            loc=(sx * 0.30, 0, 0.08),
            rot=(0, sx * 0.45, 0),
            taper_top=0.5,
            smooth=True,
        )
    make_lathe("Guard_Ruby", [(0, 0), (0.075, 0.04), (0, 0.09)], sides=6, mat=mat_ruby, parent=parent, loc=(0, -0.07, 0.04), rot=(math.pi / 2, 0, 0), smooth=False)

    # Grip & pommel
    make_lathe("Sword_Grip", [(0, 0), (0.05, 0.02), (0.045, 0.30), (0, 0.32)], sides=12, mat=mat_grip, parent=parent, loc=(0, 0, -0.30), smooth=True)
    make_lathe("Sword_Pommel", [(0, 0), (0.075, 0.05), (0.06, 0.12), (0, 0.18)], sides=6, mat=mat_ruby, parent=parent, loc=(0, 0, -0.29), rot=(math.pi, 0, 0), smooth=False)

    # Exact blade markers for the Three.js mirage trail
    make_empty("sword_base", parent=parent, loc=(0, 0, 0.12))
    make_empty("sword_tip", parent=parent, loc=(0, 0, 1.82))


def build_kael():
    clear_scene()

    # Rich PBR materials: crisp crystal gem vs smooth brushed steel & warm fire gold
    m_gem_rose = make_mat("Gem_Rose", "#F472B6", metallic=0.08, roughness=0.14, emission_hex="#9d174d", emission_strength=0.18, coat=0.85)
    m_gem_limb = make_mat("Gem_Limb", "#f9a8d4", metallic=0.06, roughness=0.18, coat=0.65)
    m_steel_lt = make_mat("Steel_Light", "#d8e2ff", metallic=0.88, roughness=0.22)
    m_steel_dk = make_mat("Steel_Dark", "#3c4775", metallic=0.85, roughness=0.28)
    m_fire_gold = make_mat("Fire_Gold", "#ffb347", metallic=0.92, roughness=0.20)
    m_visor = make_mat("Visor_Dark", "#101426", metallic=0.70, roughness=0.30)
    m_plume = make_mat("Crimson_Plume", "#ff3b6b", metallic=0.05, roughness=0.38)
    m_plume_dk = make_mat("Crimson_Plume_Dark", "#8c1436", metallic=0.05, roughness=0.45)
    m_fire_core = make_mat("Fire_Core", "#ff7a33", metallic=0.0, roughness=0.15, emission_hex="#ff5a1f", emission_strength=3.2)
    m_ruby = make_mat("Ruby_Jewel", "#ff6ea8", metallic=0.1, roughness=0.10, emission_hex="#ff2e7a", emission_strength=0.7, coat=0.9)
    m_grip = make_mat("Grip_Dark", "#1e223d", metallic=0.1, roughness=0.72)
    m_blade = make_mat("Sword_Blade", "#ffe2cf", metallic=0.92, roughness=0.16)

    LEG, BODY, HEAD, GAP, ARM = 0.56, 0.98, 1.45, 0.07, 0.64
    hip_z = LEG + 0.02
    mid_z = hip_z + GAP + BODY * 0.5

    root = make_empty("Kael_Root")
    air = make_empty("air", root)
    flip = make_empty("flip", air, loc=(0, 0, mid_z))
    inner = make_empty("inner", flip, loc=(0, 0, -mid_z))
    hips = make_empty("hips", inner, loc=(0, 0, hip_z))
    spine = make_empty("spine", hips, loc=(0, 0, GAP))
    neck = make_empty("neck", spine, loc=(0, 0, BODY + GAP))

    # ---------------- FACETED GEM CORE ----------------
    body_prof = [(0, 0), (0.34, 0.06), (0.50, 0.40), (0.60, 0.80), (0.46, 1.02), (0, 1.12)]
    make_lathe("Torso_Gem", body_prof, sides=10, mat=m_gem_rose, parent=spine, scale=(1.0, 1.0, BODY / 1.12), smooth=False, twist_half=True)

    head_prof = [(0, 0), (0.20, 0.05), (0.33, 0.26), (0.30, 0.48), (0.16, 0.60), (0, 0.64)]
    make_lathe("Head_Gem", head_prof, sides=10, mat=m_gem_rose, parent=neck, loc=(0, 0, -0.02), scale=(HEAD, HEAD, HEAD), smooth=False, twist_half=True)

    # ---------------- SMOOTH BEVELED KNIGHT ARMOR ----------------
    # Sculpted breastplate (smooth curved steel, leaving gem waist visible)
    cuirass_prof = [(0.44, 0.34), (0.58, 0.56), (0.62, 0.80), (0.52, 0.98), (0.30, 1.06), (0, 1.08)]
    make_lathe("Chest_Plate", cuirass_prof, sides=24, mat=m_steel_lt, parent=spine, loc=(0, 0, -0.01), scale=(1.04, 1.02, 0.90), smooth=True)
    # Beveled chest ridge & gold gorget
    make_sculpted_box("Chest_Ridge", size=(0.14, 0.12, 0.46), bevel=0.03, mat=m_steel_dk, parent=spine, loc=(0, -0.57, 0.62), taper_top=1.25, smooth=True)
    make_lathe("Gorget", [(0.30, 0), (0.38, 0.04), (0.35, 0.10), (0.26, 0.13)], sides=24, mat=m_fire_gold, parent=spine, loc=(0, 0, 0.89), smooth=True)

    # Glowing chest gem in hexagonal bezel
    make_lathe("Chest_Bezel", [(0, 0), (0.15, 0.04), (0.13, 0.09), (0, 0.10)], sides=6, mat=m_fire_gold, parent=spine, loc=(0, -0.60, 0.68), rot=(math.pi / 2, 0, 0), smooth=False)
    make_lathe("Chest_Ruby", [(0, 0), (0.10, 0.05), (0, 0.12)], sides=6, mat=m_fire_core, parent=spine, loc=(0, -0.64, 0.68), rot=(math.pi / 2, 0, 0), smooth=False)

    # Waist belt & buckle
    make_lathe("Waist_Belt", [(0, 0), (0.43, 0), (0.48, 0.06), (0.47, 0.14), (0, 0.15)], sides=24, mat=m_steel_dk, parent=spine, loc=(0, 0, 0.10), smooth=True)
    make_sculpted_box("Belt_Buckle", size=(0.22, 0.10, 0.17), bevel=0.025, mat=m_fire_gold, parent=spine, loc=(0, -0.47, 0.17), smooth=True)
    make_lathe("Belt_Gem", [(0, 0), (0.065, 0.03), (0, 0.06)], sides=4, mat=m_ruby, parent=spine, loc=(0, -0.52, 0.17), rot=(math.pi / 2, 0, 0), smooth=False)

    # Flowing split war-cape on back
    cape_pts = [(0, 0.42, 0.88), (0, 0.56, 0.68), (0, 0.72, 0.34), (0, 0.88, -0.04)]
    make_curved_ribbon("War_Cape_Center", cape_pts, [0.34, 0.44, 0.50, 0.40], [0.03, 0.025, 0.02, 0.015], mat=m_plume_dk, parent=spine, smooth=True)
    for sx in (-1, 1):
        side_pts = [(sx * 0.18, 0.40, 0.86), (sx * 0.28, 0.52, 0.64), (sx * 0.36, 0.66, 0.28), (sx * 0.40, 0.78, -0.02)]
        make_curved_ribbon(f"War_Cape_{'R' if sx < 0 else 'L'}", side_pts, [0.16, 0.20, 0.22, 0.14], [0.025, 0.02, 0.015, 0.01], mat=m_plume, parent=spine, smooth=True)

    # Hips armored skirt + curved tassets
    make_lathe("Hips_Skirt", [(0.48, -0.22), (0.52, -0.07), (0.41, 0.03), (0, 0.05)], sides=24, mat=m_steel_dk, parent=hips, smooth=True)
    for sx in (-1, 1):
        make_sculpted_box(f"Tasset_{'R' if sx < 0 else 'L'}", size=(0.24, 0.08, 0.26), bevel=0.02, mat=m_steel_lt, parent=hips, loc=(sx * 0.24, -0.42, -0.10), rot=(-0.18, -sx * 0.12, sx * 0.20), taper_top=0.80, smooth=True)
        make_sculpted_box(f"Tasset_Trim_{'R' if sx < 0 else 'L'}", size=(0.25, 0.09, 0.045), bevel=0.012, mat=m_fire_gold, parent=hips, loc=(sx * 0.24, -0.44, -0.21), rot=(-0.18, -sx * 0.12, sx * 0.20), smooth=True)

    # ---------------- SCULPTED KNIGHT HELM & FLOWING PLUME ----------------
    helm_prof = [(0, -0.08), (0.50, -0.06), (0.59, 0.18), (0.62, 0.44), (0.55, 0.70), (0.35, 0.91), (0, 1.00)]
    make_lathe("Helm_Dome", helm_prof, sides=28, mat=m_steel_lt, parent=neck, smooth=True)
    make_lathe("Helm_Rim", [(0.50, 0.03), (0.61, 0.08), (0.63, 0.16), (0.58, 0.21)], sides=28, mat=m_fire_gold, parent=neck, smooth=True)

    # Angled brow & cheek guards
    make_sculpted_box("Helm_Brow", size=(0.74, 0.20, 0.10), bevel=0.025, mat=m_fire_gold, parent=neck, loc=(0, -0.57, 0.50), rot=(-0.14, 0, 0), smooth=True)
    make_sculpted_box("Visor_Plate", size=(0.64, 0.14, 0.34), bevel=0.025, mat=m_visor, parent=neck, loc=(0, -0.55, 0.32), smooth=True)
    make_sculpted_box("Visor_Slit_H", size=(0.56, 0.06, 0.055), bevel=0.01, mat=m_fire_core, parent=neck, loc=(0, -0.60, 0.39), smooth=True)
    make_sculpted_box("Visor_Cross_V", size=(0.085, 0.14, 0.42), bevel=0.02, mat=m_steel_dk, parent=neck, loc=(0, -0.57, 0.28), smooth=True)

    # Flowing curved 3-strand plume
    make_sculpted_box("Helm_Crest", size=(0.12, 0.46, 0.14), bevel=0.03, mat=m_fire_gold, parent=neck, loc=(0, 0.02, 0.96), rot=(-0.22, 0, 0), smooth=True)
    p1 = [(0, 0.05, 1.04), (0, -0.18, 1.24), (0, -0.52, 1.28), (0, -0.88, 1.10), (0, -1.16, 0.80)]
    make_curved_ribbon("Plume_Main", [(x, -y, z) for x, y, z in p1], [0.11, 0.15, 0.14, 0.09, 0.01], [0.06, 0.08, 0.07, 0.04, 0.01], mat=m_plume, parent=neck, smooth=True)
    p2 = [(0, 0.22, 0.90), (0, 0.48, 0.96), (0, 0.78, 0.82), (0, 1.00, 0.56)]
    make_curved_ribbon("Plume_Tail", p2, [0.09, 0.12, 0.08, 0.01], [0.05, 0.06, 0.04, 0.01], mat=m_plume_dk, parent=neck, smooth=True)

    # ---------------- ARMS, CURVED PAULDRONS & GAUNTLETS ----------------
    sh_z, sh_x = BODY * 0.88, 0.6 + max(GAP, 0) * 0.6 + 0.04
    up_arm, lo_arm, gj_arm = ARM * 0.5, ARM * 0.47, ARM * 0.03
    limb_prof = [(0, 0), (0.12, 0.10), (0.15, 0.55), (0.10, 0.80), (0, 0.88)]

    arms_map = {}
    for sx, side in ((-1, "R"), (1, "L")):
        arm = make_empty(f"arm{side}", spine, loc=(sx * sh_x, 0, sh_z))
        make_lathe(f"Arm_Upper_{side}", limb_prof, sides=6, mat=m_gem_limb, parent=arm, scale=(1.15, 1.15, -up_arm / 0.88), smooth=False)
        make_pauldron(f"Pauldron_{side}", sx, m_steel_lt, m_fire_gold, arm)

        el = make_empty(f"el{side}", arm, loc=(0, 0, -up_arm - gj_arm))
        make_lathe(f"Arm_Lower_{side}", limb_prof, sides=6, mat=m_gem_limb, parent=el, scale=(1.05, 1.05, -lo_arm / 0.88), smooth=False)
        make_lathe(f"Gauntlet_{side}", [(0.15, 0), (0.20, 0.05), (0.18, 0.18), (0.13, 0.22)], sides=16, mat=m_steel_lt, parent=el, loc=(0, 0, -lo_arm + 0.02), smooth=True)
        make_lathe(f"Gauntlet_Cuff_{side}", [(0.19, 0), (0.22, 0.03), (0.20, 0.07)], sides=16, mat=m_fire_gold, parent=el, loc=(0, 0, -lo_arm + 0.18), smooth=True)
        # Sculpted gauntlet fist
        make_sculpted_box(f"Hand_{side}", size=(0.16, 0.16, 0.14), bevel=0.03, mat=m_steel_dk, parent=el, loc=(0, 0, -lo_arm - 0.04), smooth=True)
        arms_map[side] = (arm, el)

    # ---------------- LEGS, KNEE GUARDS & ARMORED BOOTS ----------------
    up_leg, lo_leg, gj_leg = LEG * 0.5, LEG * 0.47, LEG * 0.03
    for sx, side in ((-1, "R"), (1, "L")):
        leg = make_empty(f"leg{side}", hips, loc=(sx * 0.22, 0, 0))
        make_lathe(f"Leg_Upper_{side}", limb_prof, sides=6, mat=m_gem_limb, parent=leg, scale=(1.25, 1.25, -up_leg / 0.88), smooth=False)

        knee = make_empty(f"knee{side}", leg, loc=(0, 0, -up_leg - gj_leg))
        make_lathe(f"Leg_Lower_{side}", limb_prof, sides=6, mat=m_gem_limb, parent=knee, scale=(1.15, 1.15, -lo_leg / 0.88), smooth=False)
        make_sculpted_box(f"Knee_Guard_{side}", size=(0.20, 0.14, 0.15), bevel=0.03, mat=m_steel_lt, parent=knee, loc=(0, -0.14, -0.02), smooth=True)
        make_lathe(f"Boot_{side}", [(0, 0), (0.21, 0), (0.27, 0.05), (0.26, 0.16), (0.21, 0.25), (0, 0.25)], sides=16, mat=m_steel_dk, parent=knee, loc=(0, -0.05, -lo_leg), scale=(1.0, 1.25, 1.0), smooth=True)
        make_lathe(f"Boot_Trim_{side}", [(0.26, 0), (0.31, 0.04), (0.30, 0.10), (0.25, 0.12)], sides=16, mat=m_fire_gold, parent=knee, loc=(0, -0.02, -lo_leg + 0.19), scale=(1.08, 1.12, 1.0), smooth=True)

    # ---------------- FIRE GREATSWORD ----------------
    _, el_weapon = arms_map["L"]
    sword_socket = make_empty("sword_socket", el_weapon, loc=(0, 0, -lo_arm - 0.04), rot=(math.pi / 2 - 0.35, 0, -0.22))
    make_sword(m_blade, m_fire_core, m_fire_gold, m_ruby, m_grip, sword_socket)
    make_empty("back_sword_socket", spine, loc=(0.32, 0.48, 1.12))

    # Export GLB (apply modifiers so Bevel/Subsurf/Solidify bake cleanly!)
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    print(f"Exported {OUT_GLB}")


def render_preview():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "CYCLES"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 900
    scene.render.filepath = PREVIEW_PNG

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = srgb_to_linear("#0b1220")
    bg.inputs[1].default_value = 1.0

    def add_light(name, kind, loc, rot, energy, color="#ffffff"):
        ldata = bpy.data.lights.new(name=name, type=kind)
        ldata.energy = energy
        ldata.color = srgb_to_linear(color)[:3]
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        lobj.rotation_euler = rot
        scene.collection.objects.link(lobj)

    add_light("Key", "SUN", (4, -5, 7), (math.radians(52), 0, math.radians(32)), 3.2, "#fff5e6")
    add_light("Rim", "AREA", (-3.5, 4.0, 4.2), (math.radians(-55), 0, math.radians(-140)), 140.0, "#ff8c5a")
    add_light("Fill", "AREA", (3.5, -2.5, 2.2), (math.radians(70), 0, math.radians(50)), 45.0, "#a8c0ff")

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 45
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.8, -5.3, 2.5)
    cam.rotation_euler = (Vector((0.0, 0.0, 1.50)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    bpy.ops.render.render(write_still=True)
    print(f"Rendered preview to {PREVIEW_PNG}")


if __name__ == "__main__":
    build_kael()
    render_preview()
