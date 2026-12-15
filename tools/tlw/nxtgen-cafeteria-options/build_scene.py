import bpy
import math
import os
import sys

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def set_render_engine(scene, samples=24, res_x=1280, res_y=720, use_cycles=False):
    if use_cycles:
        scene.render.engine = 'CYCLES'
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = 'GPU'
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.use_denoising = True
    else:
        scene.render.engine = 'BLENDER_EEVEE'
        if hasattr(scene.eevee, "taa_render_samples"):
            scene.eevee.taa_render_samples = samples
        if hasattr(scene.eevee, "use_raytracing"):
            scene.eevee.use_raytracing = True
        if hasattr(scene.eevee, "use_shadows"):
            scene.eevee.use_shadows = True

    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'

def make_mat(name, base_color, roughness=0.4, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0, transmission=0.0):
    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat

def make_floor_mat():
    mat = bpy.data.materials.new(name="TerrazzoFloor")
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes["Principled BSDF"]

    tc = nodes.new("ShaderNodeTexCoord")
    checker = nodes.new("ShaderNodeTexChecker")
    checker.inputs["Scale"].default_value = 18.0
    checker.inputs["Color1"].default_value = (0.68, 0.62, 0.52, 1.0)
    checker.inputs["Color2"].default_value = (0.58, 0.52, 0.43, 1.0)

    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 45.0
    noise.inputs["Detail"].default_value = 6.0

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.09, 0.09, 0.09, 1.0)
    ramp.color_ramp.elements[1].position = 0.80
    ramp.color_ramp.elements[1].color = (0.26, 0.26, 0.26, 1.0)

    links.new(tc.outputs["Object"], checker.inputs["Vector"])
    links.new(tc.outputs["Object"], noise.inputs["Vector"])
    links.new(checker.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
    return mat

def make_brick_mat():
    mat = bpy.data.materials.new(name="PaintedBrick")
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes["Principled BSDF"]

    tc = nodes.new("ShaderNodeTexCoord")
    brick = nodes.new("ShaderNodeTexBrick")
    brick.inputs["Scale"].default_value = 3.2
    brick.inputs["Mortar Size"].default_value = 0.03
    brick.inputs["Color1"].default_value = (0.45, 0.17, 0.13, 1.0)
    brick.inputs["Color2"].default_value = (0.38, 0.14, 0.11, 1.0)
    brick.inputs["Mortar"].default_value = (0.62, 0.56, 0.48, 1.0)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.02

    links.new(tc.outputs["Object"], brick.inputs["Vector"])
    links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(brick.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.80
    return mat

def make_wood_mat():
    mat = bpy.data.materials.new(name="MapleWood")
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes["Principled BSDF"]

    tc = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.5, 12.0, 1.0)
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 6.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Distortion"].default_value = 1.6

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.34, 0.19, 0.08, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.55, 0.34, 0.16, 1.0)

    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.26
    return mat

def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    if bevel > 0:
        b = obj.modifiers.new("Bevel", 'BEVEL')
        b.width = bevel
        b.segments = 2
    return obj

def add_cyl(name, loc, radius, depth, mat, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    return obj

def add_text_3d(name, body, loc, rot, size, depth, mat, align='CENTER'):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.body = body
    obj.data.size = size
    obj.data.extrude = depth
    obj.data.bevel_depth = depth * 0.15
    obj.data.align_x = align
    obj.data.align_y = 'CENTER'
    if mat:
        obj.data.materials.append(mat)
    return obj

def build_cafeteria(mode="A"):
    clear_scene()
    scene = bpy.context.scene
    set_render_engine(scene, samples=24, res_x=1280, res_y=720, use_cycles=False)

    # Materials
    m_floor = make_floor_mat()
    m_wood = make_wood_mat()
    m_brick = make_brick_mat()
    m_wall = make_mat("WallCream", (0.84, 0.79, 0.70), roughness=0.72)
    m_navy = make_mat("ElevateNavy", (0.04, 0.09, 0.20), roughness=0.40)
    m_crimson = make_mat("NxtgenCrimson", (0.48, 0.03, 0.05), roughness=0.42)
    m_gold = make_mat("WildcatGold", (0.85, 0.60, 0.10), roughness=0.22, metallic=0.72)
    m_steel = make_mat("SteelDark", (0.08, 0.08, 0.09), roughness=0.35, metallic=0.85)
    m_chrome = make_mat("BrushedSteel", (0.65, 0.67, 0.70), roughness=0.22, metallic=0.95)
    m_white = make_mat("CrispWhite", (0.94, 0.93, 0.90), roughness=0.32)
    m_slate = make_mat("MenuSlate", (0.05, 0.06, 0.08), roughness=0.55)
    m_glass = make_mat("WindowGlass", (0.85, 0.92, 0.98), roughness=0.05, alpha=0.16)
    if hasattr(m_glass, "surface_render_method"):
        m_glass.surface_render_method = 'BLENDED'
    m_bulb = make_mat("WarmBulb", (1.0, 0.82, 0.55), roughness=0.1, emission=(1.0, 0.78, 0.45), emission_strength=10.0)
    m_menu_glow = make_mat("MenuGlowText", (0.98, 0.85, 0.45), roughness=0.2, emission=(0.98, 0.82, 0.40), emission_strength=2.5)
    m_foliage = make_mat("ExteriorTrees", (0.12, 0.28, 0.10), roughness=0.85)

    # Room dimensions: X in [-9, 9], Y in [-10, 12], Z in [0, 7.2]
    add_box("Floor", (0, 1, -0.05), (18, 22, 0.1), m_floor)
    add_box("Ceiling", (0, 1, 7.25), (18, 22, 0.1), m_steel)

    # Back Wall (Y = 12) + Wainscoting
    add_box("BackWallUpper", (0, 12.1, 4.4), (18, 0.2, 5.6), m_brick)
    add_box("BackWallLower", (0, 12.05, 0.8), (18, 0.2, 1.6), m_navy)
    add_box("BackTrim", (0, 11.95, 1.62), (18, 0.08, 0.08), m_gold)

    # Right Wall (X = 9) with Crimson/Navy Lockers + Varsity Scoreboard
    add_box("RightWall", (9.1, 1, 3.6), (0.2, 22, 7.2), m_wall)
    for i in range(12):
        ly = -2.2 + i * 0.92
        col = m_crimson if i % 2 == 0 else m_navy
        add_box(f"Locker_{i}", (8.65, ly, 1.1), (0.55, 0.88, 2.2), col, bevel=0.015)
        add_box(f"LockerHandle_{i}", (8.36, ly + 0.30, 1.15), (0.04, 0.05, 0.18), m_chrome)
    # Bulletin Board on Right Wall
    add_box("BulletinFrame", (8.92, 3.0, 3.8), (0.08, 3.6, 1.6), m_gold)
    add_box("BulletinBoard", (8.88, 3.0, 3.8), (0.06, 3.4, 1.4), m_navy)

    # Left Wall (X = -9) with 4 Tall Industrial Window Bays + Exterior Trees
    add_box("LeftWallBottom", (-9.1, 1, 0.65), (0.25, 22, 1.3), m_navy)
    add_box("LeftWallTop", (-9.1, 1, 6.4), (0.25, 22, 1.6), m_wall)
    for i in range(5):
        py = -7.5 + i * 4.5
        add_box(f"WinPillar_{i}", (-9.05, py, 3.6), (0.45, 0.7, 7.2), m_wall)
    for b in range(4):
        wy = -5.25 + b * 4.5
        add_box(f"MullionV_{b}", (-9.0, wy, 3.45), (0.12, 0.08, 4.3), m_steel)
        for hz in (2.3, 3.6, 4.9):
            add_box(f"MullionH_{b}_{hz}", (-9.0, wy, hz), (0.12, 3.8, 0.08), m_steel)
        # Exterior tree canopy silhouettes outside windows
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.9, location=(-13.5, wy, 2.8))
        tree = bpy.context.active_object
        tree.name = f"ExtTree_{b}"
        tree.data.materials.append(m_foliage)

    # Ceiling Steel Trusses
    for ty in (-5.0, -0.5, 4.0, 8.5):
        add_box(f"Truss_{ty}", (0, ty, 6.45), (18, 0.22, 0.35), m_steel)

    # Hanging Pendant Lamps (left & right rows, leaving center banner completely clear)
    for px in (-4.8, 4.8):
        for py in (-1.5, 4.5):
            add_cyl(f"LampRod_{px}_{py}", (px, py, 5.45), 0.025, 2.0, m_steel)
            add_cyl(f"LampShade_{px}_{py}", (px, py, 4.45), 0.38, 0.26, m_crimson, verts=32)
            add_cyl(f"LampBulb_{px}_{py}", (px, py, 4.32), 0.13, 0.12, m_bulb, verts=16)
            ldata = bpy.data.lights.new(name=f"LampLight_{px}_{py}", type='POINT')
            ldata.energy = 240.0 if mode != "B" else 140.0
            ldata.color = (1.0, 0.84, 0.62)
            ldata.shadow_soft_size = 0.3
            lobj = bpy.data.objects.new(name=f"LampLightObj_{px}_{py}", object_data=ldata)
            lobj.location = (px, py, 4.10)
            scene.collection.objects.link(lobj)

    # Serving Counter / Cafeteria Lunch Line at Back Wall
    add_box("CounterBase", (-0.8, 10.6, 0.52), (10.5, 1.1, 1.04), m_chrome, bevel=0.02)
    add_box("CounterTop", (-0.8, 10.55, 1.06), (10.7, 1.25, 0.06), m_steel, bevel=0.01)
    add_box("SneezeGuard", (-0.8, 10.2, 1.48), (9.8, 0.03, 0.72), m_glass)
    # Steam table pans + POS Register
    for p_idx in range(4):
        add_box(f"FoodPan_{p_idx}", (-3.5 + p_idx * 1.4, 10.6, 1.12), (1.0, 0.65, 0.08), m_chrome)
    add_box("POSRegister", (3.2, 10.5, 1.25), (0.45, 0.38, 0.32), m_steel)

    # Illuminated Menu Boards with real text
    menu_titles = [
        ("WILDCAT CAFE", "BURGERS · FRIES · PASTA"),
        ("STATUS QUO", "CHICKEN · RICE · SALAD"),
        ("NXTGEN BAR", "SHAKES · JUICE · SNACKS"),
    ]
    for idx, mx in enumerate((-3.8, -0.8, 2.2)):
        add_box(f"MenuFrame_{mx}", (mx, 11.88, 3.05), (2.45, 0.08, 1.15), m_gold)
        add_box(f"MenuScreen_{mx}", (mx, 11.83, 3.05), (2.30, 0.04, 1.00), m_slate)
        add_text_3d(f"MenuH_{idx}", menu_titles[idx][0], (mx, 11.79, 3.22), (math.pi / 2, 0, 0), 0.20, 0.01, m_menu_glow)
        add_text_3d(f"MenuS_{idx}", menu_titles[idx][1], (mx, 11.79, 2.88), (math.pi / 2, 0, 0), 0.11, 0.01, m_white)

    # Suspended NXTGEN + ELEVATE EAST ORTIGAS Hero Banner
    banner_y = 7.6
    banner_z = 5.05
    add_box("BannerBacking", (0, banner_y, banner_z), (7.8, 0.14, 1.85), m_crimson, bevel=0.03)
    add_box("BannerTrim", (0, banner_y - 0.02, banner_z), (7.55, 0.15, 1.62), m_gold)
    add_box("BannerFace", (0, banner_y - 0.03, banner_z), (7.35, 0.15, 1.44), m_crimson)
    add_cyl("BannerCableL", (-3.3, banner_y, 6.5), 0.02, 1.4, m_steel)
    add_cyl("BannerCableR", (3.3, banner_y, 6.5), 0.02, 1.4, m_steel)

    add_text_3d("TxtNxtgen", "NXTGEN", (0, banner_y - 0.12, banner_z + 0.24), (math.pi / 2, 0, 0), 0.72, 0.05, m_white)
    add_text_3d("TxtElevate", "ELEVATE EAST ORTIGAS", (0, banner_y - 0.12, banner_z - 0.34), (math.pi / 2, 0, 0), 0.34, 0.03, m_gold)

    # Pennant Strings across ceiling
    for row_idx, py in enumerate((1.5, 5.8)):
        for i in range(13):
            px = -6.0 + i * 1.0
            pz = 5.95 - math.sin((i / 12.0) * math.pi) * 0.45
            pcol = [m_crimson, m_gold, m_navy][i % 3]
            bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=0.20, radius2=0.0, depth=0.45, location=(px, py, pz), rotation=(math.pi, 0, 0))
            pen = bpy.context.active_object
            pen.name = f"Pennant_{row_idx}_{i}"
            pen.data.materials.append(pcol)

    # 6 Cafeteria Lunch Tables with Benches & Props
    table_coords = [(-3.3, -1.2), (3.3, -1.2), (-3.3, 2.8), (3.3, 2.8), (-3.3, 6.8), (3.3, 6.8)]
    for idx, (tx, ty) in enumerate(table_coords):
        add_box(f"TableTop_{idx}", (tx, ty, 0.76), (3.2, 1.05, 0.06), m_wood, bevel=0.015)
        add_box(f"TableLegL_{idx}", (tx - 1.25, ty, 0.38), (0.08, 0.85, 0.72), m_steel)
        add_box(f"TableLegR_{idx}", (tx + 1.25, ty, 0.38), (0.08, 0.85, 0.72), m_steel)
        bcol = m_crimson if idx % 2 == 0 else m_navy
        add_box(f"BenchF_{idx}", (tx, ty - 0.82, 0.44), (3.0, 0.34, 0.05), bcol, bevel=0.01)
        add_box(f"BenchB_{idx}", (tx, ty + 0.82, 0.44), (3.0, 0.34, 0.05), bcol, bevel=0.01)
        for side in (-0.85, 0.75):
            add_box(f"Tray_{idx}_{side}", (tx + side, ty - 0.12, 0.80), (0.50, 0.35, 0.02), m_gold, bevel=0.005)
            add_cyl(f"Plate_{idx}_{side}", (tx + side + 0.08, ty - 0.12, 0.82), 0.11, 0.015, m_white)
            add_box(f"Carton_{idx}_{side}", (tx + side - 0.14, ty - 0.12, 0.87), (0.08, 0.08, 0.13), m_white)
            add_box(f"CartonCap_{idx}_{side}", (tx + side - 0.14, ty - 0.12, 0.945), (0.082, 0.082, 0.025), m_crimson)
            add_cyl(f"Cup_{idx}_{side}", (tx + side + 0.18, ty - 0.02, 0.86), 0.04, 0.11, m_navy)
        # Stacked books in center of some tables
        if idx % 2 == 0:
            add_box(f"Book1_{idx}", (tx, ty + 0.15, 0.81), (0.26, 0.20, 0.04), m_crimson, rot=(0, 0, 0.2))
            add_box(f"Book2_{idx}", (tx + 0.02, ty + 0.15, 0.85), (0.24, 0.18, 0.035), m_navy, rot=(0, 0, -0.15))

    # World Sky & Sun Lighting
    world = bpy.data.worlds.new("CafeteriaWorld")
    scene.world = world
    wnt = world.node_tree
    bg = wnt.nodes["Background"]

    sun_data = bpy.data.lights.new(name="SunKey", type='SUN')
    sun_obj = bpy.data.objects.new(name="SunKeyObj", object_data=sun_data)
    scene.collection.objects.link(sun_obj)

    # Soft ceiling area fill so shadows aren't pitch-black
    fill_data = bpy.data.lights.new(name="CeilingFill", type='AREA')
    fill_data.size = 10.0
    fill_obj = bpy.data.objects.new(name="CeilingFillObj", object_data=fill_data)
    fill_obj.location = (0, 2.0, 6.2)
    scene.collection.objects.link(fill_obj)

    if mode == "A":
        bg.inputs["Color"].default_value = (0.72, 0.82, 0.96, 1.0)
        bg.inputs["Strength"].default_value = 1.4
        sun_data.energy = 6.5
        sun_data.color = (1.0, 0.94, 0.84)
        sun_data.angle = math.radians(1.5)
        sun_obj.rotation_euler = (math.radians(52), math.radians(18), math.radians(-68))
        fill_data.energy = 180.0
        fill_data.color = (1.0, 0.96, 0.90)
    elif mode == "B":
        bg.inputs["Color"].default_value = (0.04, 0.06, 0.14, 1.0)
        bg.inputs["Strength"].default_value = 0.4
        sun_data.energy = 1.4
        sun_data.color = (0.55, 0.65, 1.0)
        sun_obj.rotation_euler = (math.radians(48), math.radians(15), math.radians(-60))
        fill_data.energy = 120.0
        fill_data.color = (0.35, 0.45, 0.85)
        for s_idx, (sx, scol) in enumerate([(-3.5, (1.0, 0.78, 0.22)), (3.5, (0.95, 0.15, 0.22))]):
            sp_data = bpy.data.lights.new(name=f"StageSpot_{s_idx}", type='SPOT')
            sp_data.energy = 5500.0
            sp_data.color = scol
            sp_data.spot_size = math.radians(42)
            sp_data.spot_blend = 0.45
            sp_obj = bpy.data.objects.new(name=f"StageSpotObj_{s_idx}", object_data=sp_data)
            sp_obj.location = (sx, -3.5, 6.0)
            sp_obj.rotation_euler = (math.radians(66), 0, math.radians(-12 if s_idx == 0 else 12))
            scene.collection.objects.link(sp_obj)
    else:
        bg.inputs["Color"].default_value = (0.95, 0.58, 0.30, 1.0)
        bg.inputs["Strength"].default_value = 1.3
        sun_data.energy = 8.5
        sun_data.color = (1.0, 0.65, 0.28)
        sun_data.angle = math.radians(2.2)
        sun_obj.rotation_euler = (math.radians(74), math.radians(10), math.radians(-78))
        fill_data.energy = 260.0
        fill_data.color = (1.0, 0.80, 0.55)

    # Camera Setup + Seamless Loop Keyframes (48 frames = 2s smooth loop, or 72 frames = 3s)
    cam_data = bpy.data.cameras.new(name="MainCam")
    cam_data.lens = 26.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_distance = 11.5
    cam_data.dof.aperture_fstop = 4.0
    cam_obj = bpy.data.objects.new(name="MainCamObj", object_data=cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    scene.frame_start = 1
    scene.frame_end = 72
    scene.render.fps = 24

    def set_cam_loop(locs, rots):
        frames = [1, 37, 73]
        for f, loc, rot in zip(frames, locs, rots):
            cam_obj.location = loc
            cam_obj.rotation_euler = rot
            cam_obj.keyframe_insert(data_path="location", frame=f)
            cam_obj.keyframe_insert(data_path="rotation_euler", frame=f)

    if mode == "A":
        set_cam_loop(
            [(0.45, -7.2, 2.05), (-0.45, -6.4, 2.15), (0.45, -7.2, 2.05)],
            [(math.radians(85), 0, math.radians(2.5)), (math.radians(84), 0, math.radians(-2.5)), (math.radians(85), 0, math.radians(2.5))]
        )
    elif mode == "B":
        set_cam_loop(
            [(-0.75, -6.8, 1.85), (0.75, -6.0, 2.05), (-0.75, -6.8, 1.85)],
            [(math.radians(86), 0, math.radians(-4)), (math.radians(84), 0, math.radians(4)), (math.radians(86), 0, math.radians(-4))]
        )
    else:
        set_cam_loop(
            [(-0.90, -6.4, 1.75), (0.90, -6.4, 1.75), (-0.90, -6.4, 1.75)],
            [(math.radians(86), 0, math.radians(-2)), (math.radians(86), 0, math.radians(2)), (math.radians(86), 0, math.radians(-2))]
        )

    return scene

if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    mode = args[0] if len(args) > 0 else "A"
    out_dir = args[1] if len(args) > 1 else "/tmp/blender_test"
    single = "--single" in args
    os.makedirs(out_dir, exist_ok=True)
    scene = build_cafeteria(mode)
    if single:
        scene.frame_set(1)
        scene.render.filepath = os.path.join(out_dir, f"preview_{mode}.png")
        bpy.ops.render.render(write_still=True)
    else:
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = os.path.join(out_dir, "frame_")
        bpy.ops.render.render(animation=True)
