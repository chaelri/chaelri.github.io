"""Build an upgraded, faceted-gem 3D model of Kael and export as kael.glb.

Run with:
  blender -b --python gem-arena/tools/build_kael_glb.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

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
    obj.empty_display_size = 0.1
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def set_flat(mesh):
    for poly in mesh.polygons:
        poly.use_smooth = False


def make_lathe_gem(name, profile, sides=10, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), twist_half=True):
    """Create a faceted gem mesh in Three.js Y-up coordinates, mapped to Blender Z-up."""
    # Note: we build in Blender Z-up directly (X=x, Y=-z, Z=y) so glTF Y-up export matches Three.js (+Z forward, +Y up).
    bm = bmesh.new()
    rings = []
    for k, (r, y) in enumerate(profile):
        off = 0.5 if (twist_half and k % 2 == 1) else 0.0
        if r <= 1e-5:
            v = bm.verts.new((0.0, 0.0, y))
            rings.append([v])
        else:
            ring = []
            for i in range(sides):
                a = ((i + off) / sides) * math.pi * 2.0
                # Three.js (cos*r, y, sin*r) -> Blender (cos*r, -sin*r, y)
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
            o1 = 0.5 if (twist_half and k % 2 == 1) else 0.0
            o2 = 0.5 if (twist_half and (k + 1) % 2 == 1) else 0.0
            n = len(A)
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
    set_flat(mesh)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def make_beveled_box(name, size=(1, 1, 1), bevel=0.03, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), taper_top=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        t = taper_top if v.co.z > 0 else 1.0
        v.co.x *= sx * t
        v.co.y *= sy * t
        v.co.z *= sz
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    set_flat(mesh)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def make_plume_blade(name, length=0.85, width=0.14, thickness=0.08, arch=0.28, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Create a swept, faceted plume feather blade arcing backward (-Y in Blender)."""
    bm = bmesh.new()
    segs = 6
    rings = []
    for i in range(segs + 1):
        t = i / segs
        w = width * math.sin(math.pi * (0.15 + 0.8 * t)) * (1.0 - 0.35 * t)
        th = thickness * (1.0 - 0.55 * t)
        y = -t * length
        z = math.sin(t * math.pi * 0.85) * arch - (t ** 2) * arch * 0.6
        if i == segs:
            v = bm.verts.new((0.0, y, z))
            rings.append([v])
        else:
            pts = [(0, y, z + th), (w, y, z), (0, y, z - th), (-w, y, z)]
            rings.append([bm.verts.new(p) for p in pts])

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
    set_flat(mesh)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def make_sword_blade(name, mat_blade, mat_core, parent):
    """Sculpted diamond-section greatsword blade with glowing molten core."""
    bm = bmesh.new()
    # Profile along +Z (blade length)
    sections = [
        (0.00, 0.08, 0.03),
        (0.10, 0.13, 0.045),
        (0.45, 0.12, 0.042),
        (0.95, 0.14, 0.046),
        (1.30, 0.10, 0.032),
        (1.52, 0.04, 0.015),
    ]
    rings = []
    for z, w, th in sections:
        pts = [(w, 0, z), (0, th, z), (-w, 0, z), (0, -th, z)]
        rings.append([bm.verts.new(p) for p in pts])
    tip = bm.verts.new((0, 0, 1.68))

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
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    set_flat(mesh)
    blade = bpy.data.objects.new(name, mesh)
    blade.data.materials.append(mat_blade)
    bpy.context.scene.collection.objects.link(blade)
    blade.parent = parent

    # Glowing fire core strip
    make_beveled_box(
        f"{name}_Core",
        size=(0.045, 0.068, 1.18),
        bevel=0.008,
        mat=mat_core,
        parent=parent,
        loc=(0, 0, 0.72),
        taper_top=0.55,
    )
    return blade


def build_kael():
    clear_scene()

    # Materials
    m_gem_rose = make_mat("Gem_Rose", "#F472B6", metallic=0.05, roughness=0.16, coat=0.7)
    m_gem_limb = make_mat("Gem_Limb", "#f9a8d4", metallic=0.05, roughness=0.20, coat=0.5)
    m_steel_lt = make_mat("Steel_Light", "#d8e2ff", metallic=0.82, roughness=0.26)
    m_steel_dk = make_mat("Steel_Dark", "#5a68a6", metallic=0.80, roughness=0.32)
    m_fire_gold = make_mat("Fire_Gold", "#ffb347", metallic=0.90, roughness=0.22)
    m_gold_trim = make_mat("Warm_Trim", "#ff8c42", metallic=0.85, roughness=0.24)
    m_visor = make_mat("Visor_Dark", "#14182e", metallic=0.60, roughness=0.35)
    m_plume = make_mat("Crimson_Plume", "#ff476f", metallic=0.08, roughness=0.40)
    m_plume_dk = make_mat("Crimson_Plume_Dark", "#a8183b", metallic=0.08, roughness=0.45)
    m_fire_core = make_mat("Fire_Core", "#ff7a33", metallic=0.0, roughness=0.2, emission_hex="#ff5a1f", emission_strength=2.8)
    m_ruby = make_mat("Ruby_Jewel", "#ff6ea8", metallic=0.1, roughness=0.12, emission_hex="#ff2e7a", emission_strength=0.6, coat=0.8)
    m_grip = make_mat("Grip_Dark", "#252b4d", metallic=0.2, roughness=0.65)
    m_blade = make_mat("Sword_Blade", "#ffd0b0", metallic=0.85, roughness=0.18)

    # Rig hierarchy (in Blender Z-up; glTF export maps Blender +Z -> glTF +Y, Blender -Y -> glTF +Z)
    # Note: In Blender, forward (+Z in Three.js) is -Y! Left (+X in Three.js? Wait: in Three.js +X is character's left, -X is character's right)
    # Using Blender (X, -Z_three, Y_three) keeps chirality exact.
    LEG = 0.56
    BODY = 0.98
    HEAD = 1.45
    GAP = 0.07
    ARM = 0.64
    hip_z = LEG + 0.02
    mid_z = hip_z + GAP + BODY * 0.5

    root = make_empty("Kael_Root")
    air = make_empty("air", root)
    flip = make_empty("flip", air, loc=(0, 0, mid_z))
    inner = make_empty("inner", flip, loc=(0, 0, -mid_z))
    hips = make_empty("hips", inner, loc=(0, 0, hip_z))
    spine = make_empty("spine", hips, loc=(0, 0, GAP))
    neck = make_empty("neck", spine, loc=(0, 0, BODY + GAP))

    # ---------------- TORSO & CHESTPLATE ----------------
    # Inner faceted gem torso
    body_prof = [(0, 0), (0.34, 0.06), (0.50, 0.40), (0.60, 0.80), (0.46, 1.02), (0, 1.12)]
    make_lathe_gem("Torso_Gem", body_prof, sides=10, mat=m_gem_rose, parent=spine, scale=(1.0, 1.0, BODY / 1.12))

    # Sculpted steel cuirass (upper chest armor)
    cuirass_prof = [(0.48, 0.40), (0.62, 0.72), (0.63, 0.88), (0.48, 1.02), (0.28, 1.08), (0, 1.10)]
    make_lathe_gem("Chest_Plate", cuirass_prof, sides=10, mat=m_steel_lt, parent=spine, loc=(0, 0, -0.01), scale=(1.05, 1.03, 0.88))

    # Beveled chest collar / gorget
    gorget_prof = [(0.30, 0.0), (0.36, 0.04), (0.33, 0.10), (0.24, 0.13)]
    make_lathe_gem("Gorget", gorget_prof, sides=10, mat=m_gold_trim, parent=spine, loc=(0, 0, 0.90))

    # Chest fire-gold crest + glowing ruby heart
    make_lathe_gem("Chest_Bezel", [(0, 0), (0.14, 0.04), (0.12, 0.09), (0, 0.10)], sides=6, mat=m_fire_gold, parent=spine, loc=(0, -0.58, 0.66), rot=(math.pi / 2, 0, 0))
    make_lathe_gem("Chest_Ruby", [(0, 0), (0.09, 0.05), (0, 0.11)], sides=6, mat=m_fire_core, parent=spine, loc=(0, -0.63, 0.66), rot=(math.pi / 2, 0, 0))

    # Waist belt + gold buckle
    belt_prof = [(0, 0), (0.44, 0), (0.49, 0.06), (0.48, 0.14), (0, 0.15)]
    make_lathe_gem("Waist_Belt", belt_prof, sides=10, mat=m_steel_dk, parent=spine, loc=(0, 0, 0.10))
    make_beveled_box("Belt_Buckle", size=(0.22, 0.10, 0.17), bevel=0.02, mat=m_fire_gold, parent=spine, loc=(0, -0.47, 0.17))
    make_lathe_gem("Belt_Gem", [(0, 0), (0.06, 0.03), (0, 0.06)], sides=4, mat=m_ruby, parent=spine, loc=(0, -0.52, 0.17), rot=(math.pi / 2, 0, 0))

    # Tassets (armored hip plates hanging cleanly from hips)
    make_lathe_gem("Hips_Skirt", [(0.49, -0.22), (0.53, -0.07), (0.41, 0.03), (0, 0.05)], sides=10, mat=m_steel_dk, parent=hips)
    for sx in (-1, 1):
        make_beveled_box(
            f"Tasset_{'R' if sx < 0 else 'L'}",
            size=(0.24, 0.08, 0.26),
            bevel=0.02,
            mat=m_steel_lt,
            parent=hips,
            loc=(sx * 0.24, -0.42, -0.10),
            rot=(-0.18, -sx * 0.12, sx * 0.20),
            taper_top=0.80,
        )
        make_beveled_box(
            f"Tasset_Trim_{'R' if sx < 0 else 'L'}",
            size=(0.25, 0.09, 0.045),
            bevel=0.01,
            mat=m_gold_trim,
            parent=hips,
            loc=(sx * 0.24, -0.44, -0.21),
            rot=(-0.18, -sx * 0.12, sx * 0.20),
        )

    # Short heroic shoulder mantle / half-cape on back
    make_plume_blade("Back_Mantle_Center", length=0.75, width=0.38, thickness=0.04, arch=0.08, mat=m_plume_dk, parent=spine, loc=(0, 0.42, 0.90), rot=(-1.15, 0, 0))
    for sx in (-1, 1):
        make_plume_blade(f"Back_Mantle_{'R' if sx < 0 else 'L'}", length=0.62, width=0.22, thickness=0.035, arch=0.06, mat=m_plume, parent=spine, loc=(sx * 0.22, 0.40, 0.88), rot=(-1.10, sx * 0.28, 0))

    # ---------------- HEAD & KNIGHT HELM ----------------
    # Inner gem head (visible under chin/neck gap)
    head_prof = [(0, 0), (0.20, 0.05), (0.33, 0.26), (0.30, 0.48), (0.16, 0.60), (0, 0.64)]
    make_lathe_gem("Head_Gem", head_prof, sides=10, mat=m_gem_rose, parent=neck, loc=(0, 0, -0.02), scale=(HEAD, HEAD, HEAD))

    # Helm dome
    helm_prof = [(0, -0.08), (0.50, -0.06), (0.59, 0.18), (0.62, 0.44), (0.55, 0.70), (0.35, 0.91), (0, 1.00)]
    make_lathe_gem("Helm_Shell", helm_prof, sides=10, mat=m_steel_lt, parent=neck)

    # Helm fire-gold lower rim & brow band
    make_lathe_gem("Helm_Rim", [(0.50, 0.03), (0.61, 0.08), (0.63, 0.16), (0.58, 0.21)], sides=10, mat=m_gold_trim, parent=neck)
    make_beveled_box("Helm_Brow_Ridge", size=(0.72, 0.18, 0.10), bevel=0.02, mat=m_fire_gold, parent=neck, loc=(0, -0.57, 0.50), rot=(-0.15, 0, 0))

    # Recessed dark visor + glowing ember eye slit
    make_beveled_box("Visor_Plate", size=(0.64, 0.12, 0.34), bevel=0.02, mat=m_visor, parent=neck, loc=(0, -0.55, 0.32))
    make_beveled_box("Visor_Slit_H", size=(0.56, 0.06, 0.055), bevel=0.01, mat=m_fire_core, parent=neck, loc=(0, -0.59, 0.39))
    make_beveled_box("Visor_Cross_V", size=(0.08, 0.13, 0.42), bevel=0.015, mat=m_steel_dk, parent=neck, loc=(0, -0.57, 0.28))

    # Helm crest & sweeping 3-blade crimson plume
    make_beveled_box("Helm_Crest_Base", size=(0.12, 0.48, 0.14), bevel=0.02, mat=m_fire_gold, parent=neck, loc=(0, 0.02, 0.96), rot=(-0.22, 0, 0))
    make_plume_blade("Plume_Main", length=1.12, width=0.16, thickness=0.09, arch=0.34, mat=m_plume, parent=neck, loc=(0, 0.05, 1.02), rot=(0.18, 0, 0))
    make_plume_blade("Plume_Mid", length=0.86, width=0.13, thickness=0.07, arch=0.22, mat=m_plume_dk, parent=neck, loc=(0, 0.22, 0.88), rot=(-0.15, 0, 0))
    make_plume_blade("Plume_Tail", length=0.62, width=0.10, thickness=0.05, arch=0.12, mat=m_plume, parent=neck, loc=(0, 0.34, 0.72), rot=(-0.45, 0, 0))

    # ---------------- ARMS, PAULDRONS & GAUNTLETS ----------------
    sh_z = BODY * 0.88
    sh_x = 0.6 + max(GAP, 0) * 0.6 + 0.04
    up_arm = ARM * 0.5
    lo_arm = ARM * 0.47
    gj_arm = ARM * 0.03
    limb_prof = [(0, 0), (0.12, 0.10), (0.15, 0.55), (0.10, 0.80), (0, 0.88)]

    arms_map = {}
    for sx, side in ((-1, "R"), (1, "L")):
        arm = make_empty(f"arm{side}", spine, loc=(sx * sh_x, 0, sh_z))
        make_lathe_gem(f"Arm_Upper_{side}", limb_prof, sides=6, mat=m_gem_limb, parent=arm, scale=(1.2, 1.2, -up_arm / 0.88))

        # 2-tier sculpted pauldron
        make_lathe_gem(f"Pauldron_Main_{side}", [(0.38, 0), (0.43, 0.11), (0.32, 0.25), (0, 0.33)], sides=8, mat=m_steel_lt, parent=arm, loc=(0, 0, -0.10), rot=(0, -sx * 0.22, 0), scale=(1.05, 0.95, 1.05))
        make_lathe_gem(f"Pauldron_Trim_{side}", [(0.40, 0), (0.45, 0.03), (0.45, 0.08), (0.40, 0.11)], sides=8, mat=m_gold_trim, parent=arm, loc=(0, 0, -0.10), rot=(0, -sx * 0.22, 0), scale=(1.05, 0.95, 1.05))
        make_lathe_gem(f"Pauldron_Tier2_{side}", [(0.26, 0), (0.31, 0.07), (0.22, 0.16), (0, 0.20)], sides=8, mat=m_steel_dk, parent=arm, loc=(sx * 0.04, 0, -0.16), rot=(0, -sx * 0.35, 0))

        el = make_empty(f"el{side}", arm, loc=(0, 0, -up_arm - gj_arm))
        make_lathe_gem(f"Arm_Lower_{side}", limb_prof, sides=6, mat=m_gem_limb, parent=el, scale=(1.1, 1.1, -lo_arm / 0.88))
        # Gauntlet vambrace
        make_lathe_gem(f"Gauntlet_{side}", [(0.16, 0), (0.20, 0.06), (0.18, 0.18), (0.13, 0.22)], sides=6, mat=m_steel_lt, parent=el, loc=(0, 0, -lo_arm + 0.02))
        make_lathe_gem(f"Gauntlet_Cuff_{side}", [(0.19, 0), (0.22, 0.03), (0.20, 0.07)], sides=6, mat=m_gold_trim, parent=el, loc=(0, 0, -lo_arm + 0.18))
        arms_map[side] = (arm, el)

    # ---------------- LEGS, KNEE GUARDS & BOOTS ----------------
    up_leg = LEG * 0.5
    lo_leg = LEG * 0.47
    gj_leg = LEG * 0.03
    for sx, side in ((-1, "R"), (1, "L")):
        leg = make_empty(f"leg{side}", hips, loc=(sx * 0.22, 0, 0))
        make_lathe_gem(f"Leg_Upper_{side}", limb_prof, sides=6, mat=m_gem_limb, parent=leg, scale=(1.3, 1.3, -up_leg / 0.88))

        knee = make_empty(f"knee{side}", leg, loc=(0, 0, -up_leg - gj_leg))
        make_lathe_gem(f"Leg_Lower_{side}", limb_prof, sides=6, mat=m_gem_limb, parent=knee, scale=(1.2, 1.2, -lo_leg / 0.88))

        # Knee guard (poleyn)
        make_beveled_box(f"Knee_Guard_{side}", size=(0.20, 0.14, 0.15), bevel=0.02, mat=m_steel_lt, parent=knee, loc=(0, -0.14, -0.02))
        # Boot / greave + fire-gold cuff
        make_lathe_gem(f"Boot_{side}", [(0, 0), (0.21, 0), (0.27, 0.05), (0.26, 0.16), (0.21, 0.25), (0, 0.25)], sides=6, mat=m_steel_dk, parent=knee, loc=(0, -0.04, -lo_leg), scale=(1.0, 1.25, 1.0))
        make_lathe_gem(f"Boot_Trim_{side}", [(0.26, 0), (0.31, 0.04), (0.30, 0.10), (0.25, 0.12)], sides=6, mat=m_gold_trim, parent=knee, loc=(0, -0.01, -lo_leg + 0.19), scale=(1.1, 1.1, 1.0))

    # ---------------- FIRE GREATSWORD ----------------
    _, el_weapon = arms_map["L"]
    sword_socket = make_empty("sword_socket", el_weapon, loc=(0, 0, -lo_arm - 0.02), rot=(math.pi / 2 - 0.35, 0, -0.22))

    make_sword_blade("Kael_Sword", m_blade, m_fire_core, sword_socket)
    # Crossguard
    make_beveled_box("Sword_Guard", size=(0.56, 0.14, 0.10), bevel=0.02, mat=m_fire_gold, parent=sword_socket, loc=(0, 0, 0.04), taper_top=0.85)
    for sx in (-1, 1):
        make_lathe_gem(f"Guard_Wing_{sx}", [(0, 0), (0.06, 0.05), (0.07, 0.10), (0, 0.22)], sides=5, mat=m_fire_gold, parent=sword_socket, loc=(sx * 0.26, 0, 0.05), rot=(0, sx * math.pi / 2, 0))
    make_lathe_gem("Guard_Jewel", [(0, 0), (0.07, 0.04), (0, 0.09)], sides=6, mat=m_ruby, parent=sword_socket, loc=(0, -0.07, 0.04), rot=(math.pi / 2, 0, 0))
    # Grip + Pommel
    make_lathe_gem("Sword_Grip", [(0, 0), (0.05, 0.02), (0.045, 0.28), (0, 0.30)], sides=6, mat=m_grip, parent=sword_socket, loc=(0, 0, -0.28))
    make_lathe_gem("Sword_Pommel", [(0, 0), (0.07, 0.05), (0.06, 0.11), (0, 0.18)], sides=5, mat=m_ruby, parent=sword_socket, loc=(0, 0, -0.27), rot=(math.pi, 0, 0))

    # Back sword socket (for title screen / story idle)
    make_empty("back_sword_socket", spine, loc=(0.32, 0.48, 1.12))

    # Export GLB
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
    )
    print(f"Exported {OUT_GLB}")


def render_preview():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "CYCLES"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 900
    scene.render.filepath = PREVIEW_PNG

    # World background
    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = srgb_to_linear("#0b1220")
    bg.inputs[1].default_value = 1.0

    # Key + Rim + Fill lights
    def add_light(name, kind, loc, rot, energy, color="#ffffff"):
        ldata = bpy.data.lights.new(name=name, type=kind)
        ldata.energy = energy
        ldata.color = srgb_to_linear(color)[:3]
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        lobj.rotation_euler = rot
        scene.collection.objects.link(lobj)
        return lobj

    add_light("Key", "SUN", (4, -5, 7), (math.radians(52), 0, math.radians(32)), 3.2, "#fff5e6")
    add_light("Rim", "AREA", (-3.5, 4.0, 4.2), (math.radians(-55), 0, math.radians(-140)), 140.0, "#ff8c5a")
    add_light("Fill", "AREA", (3.5, -2.5, 2.2), (math.radians(70), 0, math.radians(50)), 45.0, "#a8c0ff")

    # Camera: 3/4 hero angle (full body + plume)
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 45
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (2.8, -5.3, 2.5)
    direction = Vector((0.0, 0.0, 1.55)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    bpy.ops.render.render(write_still=True)
    print(f"Rendered preview to {PREVIEW_PNG}")


if __name__ == "__main__":
    build_kael()
    render_preview()
