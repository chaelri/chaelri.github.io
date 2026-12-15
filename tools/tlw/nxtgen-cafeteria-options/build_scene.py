import bpy
import math
import os
import sys

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def setup_cycles_metal(scene, samples=16, res_x=1280, res_y=720):
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 3
    scene.cycles.transparent_max_bounces = 4
    scene.cycles.volume_bounces = 0
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False

    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = 0.15

def make_mat(name, base_color, roughness=0.45, metallic=0.0, coat=0.0, sheen=0.0, emission=None, emission_strength=0.0, transmission=0.0, ior=1.45):
    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat

def make_terrazzo_vct_mat():
    mat = bpy.data.materials.new(name="RealSchoolFloor")
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes["Principled BSDF"]

    tc = nodes.new("ShaderNodeTexCoord")
    brick = nodes.new("ShaderNodeTexBrick")
    brick.inputs["Scale"].default_value = 1.6
    brick.inputs["Brick Width"].default_value = 0.5
    brick.inputs["Row Height"].default_value = 0.5
    brick.inputs["Mortar Size"].default_value = 0.006
    brick.inputs["Color1"].default_value = (0.52, 0.49, 0.44, 1.0)
    brick.inputs["Color2"].default_value = (0.48, 0.45, 0.40, 1.0)
    brick.inputs["Mortar"].default_value = (0.24, 0.22, 0.20, 1.0)

    # Fine grayscale stone grain (no rainbow colors)
    speck = nodes.new("ShaderNodeTexNoise")
    speck.inputs["Scale"].default_value = 160.0
    speck.inputs["Detail"].default_value = 12.0

    mix = nodes.new("ShaderNodeMix")
    mix.data_type = 'RGBA'
    mix.inputs["Factor"].default_value = 0.12
    links.new(brick.outputs["Color"], mix.inputs["A"])
    links.new(speck.outputs["Fac"], mix.inputs["B"])

    # Scuff / wax roughness variation
    scuff = nodes.new("ShaderNodeTexNoise")
    scuff.inputs["Scale"].default_value = 4.5
    scuff.inputs["Detail"].default_value = 8.0
    scuff.inputs["Roughness"].default_value = 0.65

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = (0.08, 0.08, 0.08, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.30, 0.30, 0.30, 1.0)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.005

    links.new(tc.outputs["Object"], brick.inputs["Vector"])
    links.new(tc.outputs["Object"], speck.inputs["Vector"])
    links.new(tc.outputs["Object"], scuff.inputs["Vector"])
    links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    links.new(scuff.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
    links.new(brick.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.35
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    return mat

def make_cmu_wall_mat():
    mat = bpy.data.materials.new(name="PaintedCMU")
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes["Principled BSDF"]

    tc = nodes.new("ShaderNodeTexCoord")
    sep = nodes.new("ShaderNodeSeparateXYZ")
    comb = nodes.new("ShaderNodeCombineXYZ")
    # Map world X+Y horizontally and Z vertically so Brick projects properly on vertical walls
    add_xy = nodes.new("ShaderNodeMath")
    add_xy.operation = 'ADD'
    links.new(tc.outputs["Object"], sep.inputs["Vector"])
    links.new(sep.outputs["X"], add_xy.inputs[0])
    links.new(sep.outputs["Y"], add_xy.inputs[1])
    links.new(add_xy.outputs["Value"], comb.inputs["X"])
    links.new(sep.outputs["Z"], comb.inputs["Y"])

    brick = nodes.new("ShaderNodeTexBrick")
    brick.inputs["Scale"].default_value = 1.6
    brick.inputs["Brick Width"].default_value = 0.65
    brick.inputs["Row Height"].default_value = 0.30
    brick.inputs["Mortar Size"].default_value = 0.015
    brick.inputs["Color1"].default_value = (0.74, 0.70, 0.63, 1.0)
    brick.inputs["Color2"].default_value = (0.70, 0.66, 0.59, 1.0)
    brick.inputs["Mortar"].default_value = (0.58, 0.54, 0.48, 1.0)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.30
    bump.inputs["Distance"].default_value = 0.012

    links.new(comb.outputs["Vector"], brick.inputs["Vector"])
    links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(brick.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.54
    return mat

def make_oak_laminate_mat():
    mat = bpy.data.materials.new(name="OakLaminate")
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes["Principled BSDF"]

    tc = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.2, 14.0, 1.0)

    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 7.0
    noise.inputs["Detail"].default_value = 10.0
    noise.inputs["Distortion"].default_value = 1.8

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.30, 0.18, 0.09, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.50, 0.33, 0.18, 1.0)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.005

    links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.28
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.25
    return mat

def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        obj.data.materials.append(mat)
    if bevel > 0:
        b = obj.modifiers.new("Bevel", 'BEVEL')
        b.width = bevel
        b.segments = 3
    return obj

def add_cyl(name, loc, radius, depth, mat, rot=(0, 0, 0), verts=28):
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
    obj.data.bevel_depth = depth * 0.18
    obj.data.align_x = align
    obj.data.align_y = 'CENTER'
    if mat:
        obj.data.materials.append(mat)
    return obj

def build_cafeteria(mode="A"):
    clear_scene()
    scene = bpy.context.scene
    setup_cycles_metal(scene, samples=16, res_x=1280, res_y=720)

    # Realistic Materials
    m_floor = make_terrazzo_vct_mat()
    m_cmu = make_cmu_wall_mat()
    m_oak = make_oak_laminate_mat()
    m_navy = make_mat("RealNavy", (0.04, 0.08, 0.16), roughness=0.45, coat=0.1)
    m_crimson = make_mat("RealCrimson", (0.34, 0.03, 0.04), roughness=0.58, sheen=0.4)
    m_gold = make_mat("BrushedGold", (0.72, 0.52, 0.14), roughness=0.28, metallic=0.85)
    m_steel = make_mat("DarkSteel", (0.05, 0.05, 0.06), roughness=0.38, metallic=0.85)
    m_chrome = make_mat("StainlessSteel", (0.68, 0.70, 0.72), roughness=0.22, metallic=0.95)
    m_white = make_mat("WarmOffWhite", (0.86, 0.84, 0.80), roughness=0.40)
    m_slate = make_mat("BoardSlate", (0.04, 0.045, 0.055), roughness=0.48)
    m_glass = make_mat("RealGlass", (0.94, 0.97, 1.0), roughness=0.02, transmission=0.96, ior=1.52)
    m_bulb = make_mat("WarmBulb", (1.0, 0.86, 0.65), roughness=0.1, emission=(1.0, 0.84, 0.58), emission_strength=18.0)
    m_led = make_mat("WarmLED", (1.0, 0.88, 0.60), roughness=0.2, emission=(1.0, 0.85, 0.52), emission_strength=3.5)
    m_foliage = make_mat("RealTrees", (0.08, 0.20, 0.06), roughness=0.85)

    # Room shell (18m x 22m x 7.2m)
    add_box("Floor", (0, 1, -0.05), (18, 22, 0.1), m_floor)
    add_box("Ceiling", (0, 1, 7.25), (18, 22, 0.1), m_steel)

    # Back Wall (Y = 12)
    add_box("BackWallUpper", (0, 12.1, 4.4), (18, 0.2, 5.6), m_cmu)
    add_box("BackWallLower", (0, 12.05, 0.8), (18, 0.2, 1.6), m_navy)
    add_box("BackTrim", (0, 11.94, 1.62), (18, 0.06, 0.07), m_gold)
    add_box("BaseboardBack", (0, 11.93, 0.07), (18, 0.04, 0.14), m_steel)

    # Right Wall (X = 9) with realistic lockers + double exit doors
    add_box("RightWall", (9.1, 1, 3.6), (0.2, 22, 7.2), m_cmu)
    add_box("BaseboardRight", (8.98, 1, 0.07), (0.04, 22, 0.14), m_steel)
    for i in range(10):
        ly = -1.5 + i * 0.72
        col = m_crimson if i % 2 == 0 else m_navy
        add_box(f"Locker_{i}", (8.72, ly, 1.05), (0.48, 0.68, 2.1), col, bevel=0.012)
        add_box(f"LockerRecess_{i}", (8.47, ly + 0.22, 1.12), (0.03, 0.04, 0.16), m_chrome)
    # Double Exit Doors at back-right
    add_box("DoorFrame", (8.92, 8.2, 1.15), (0.14, 2.1, 2.3), m_steel)
    add_box("DoorL", (8.94, 7.7, 1.12), (0.06, 0.96, 2.2), m_navy, bevel=0.01)
    add_box("DoorR", (8.94, 8.7, 1.12), (0.06, 0.96, 2.2), m_navy, bevel=0.01)
    add_box("PushBarL", (8.88, 7.7, 1.0), (0.05, 0.76, 0.06), m_chrome)
    add_box("PushBarR", (8.88, 8.7, 1.0), (0.05, 0.76, 0.06), m_chrome)

    # Left Wall (X = -9) with 4 Tall Industrial Window Bays + Real Glass + Exterior Trees
    add_box("LeftWallBottom", (-9.1, 1, 0.65), (0.25, 22, 1.3), m_navy)
    add_box("LeftWallTop", (-9.1, 1, 6.4), (0.25, 22, 1.6), m_cmu)
    add_box("WindowSill", (-8.94, 1, 1.32), (0.35, 22, 0.08), m_steel)
    for i in range(5):
        py = -7.5 + i * 4.5
        add_box(f"WinPillar_{i}", (-9.02, py, 3.6), (0.50, 0.65, 7.2), m_cmu)
    for b in range(4):
        wy = -5.25 + b * 4.5
        add_box(f"WinGlass_{b}", (-9.02, wy, 3.45), (0.02, 3.85, 4.3), m_glass)
        add_box(f"MullionV_{b}", (-9.0, wy, 3.45), (0.10, 0.07, 4.3), m_steel)
        for hz in (2.3, 3.6, 4.9):
            add_box(f"MullionH_{b}_{hz}", (-9.0, wy, hz), (0.10, 3.85, 0.07), m_steel)
        # Exterior trees + ground plane outside
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=2.3, location=(-14.5, wy, 2.9))
        tree = bpy.context.active_object
        tree.name = f"ExtTree_{b}"
        tree.data.materials.append(m_foliage)

    # Ceiling Structural Trusses & HVAC Duct
    for ty in (-5.0, -0.5, 4.0, 8.5):
        add_box(f"Truss_{ty}", (0, ty, 6.50), (18, 0.24, 0.36), m_steel)
    add_cyl("HVACDuct", (0, 2.0, 6.85), 0.34, 20.0, m_chrome, rot=(math.pi / 2, 0, 0))

    # Hanging Industrial Pendant Lamps (left & right aisles)
    for px in (-4.8, 4.8):
        for py in (-1.5, 4.5):
            add_cyl(f"LampRod_{px}_{py}", (px, py, 5.55), 0.02, 2.0, m_steel)
            add_cyl(f"LampShade_{px}_{py}", (px, py, 4.50), 0.34, 0.22, m_steel, verts=32)
            add_cyl(f"LampBulb_{px}_{py}", (px, py, 4.38), 0.11, 0.10, m_bulb, verts=16)
            ldata = bpy.data.lights.new(name=f"LampLight_{px}_{py}", type='POINT')
            ldata.energy = 280.0 if mode != "B" else 160.0
            ldata.color = (1.0, 0.85, 0.65)
            ldata.shadow_soft_size = 0.28
            lobj = bpy.data.objects.new(name=f"LampLightObj_{px}_{py}", object_data=ldata)
            lobj.location = (px, py, 4.18)
            scene.collection.objects.link(lobj)

    # Serving Counter / Cafeteria Lunch Line
    add_box("CounterBase", (-0.8, 10.6, 0.52), (10.6, 1.1, 1.04), m_chrome, bevel=0.015)
    add_box("CounterTop", (-0.8, 10.55, 1.06), (10.8, 1.25, 0.06), m_steel, bevel=0.01)
    add_box("SneezeGuard", (-0.8, 10.22, 1.48), (9.8, 0.025, 0.72), m_glass)
    for px in (-5.6, -2.4, 0.8, 4.0):
        add_cyl(f"GuardPost_{px}", (px, 10.22, 1.46), 0.02, 0.76, m_chrome)
    for p_idx in range(4):
        add_box(f"FoodPan_{p_idx}", (-3.5 + p_idx * 1.4, 10.6, 1.11), (1.0, 0.62, 0.06), m_chrome, bevel=0.008)
    add_box("POSRegister", (3.2, 10.5, 1.24), (0.42, 0.36, 0.30), m_steel, bevel=0.01)

    # Menu Boards
    menu_titles = [
        ("WILDCAT CAFE", "BURGERS · FRIES · PASTA"),
        ("STATUS QUO", "CHICKEN · RICE · SALAD"),
        ("NXTGEN BAR", "SHAKES · JUICE · SNACKS"),
    ]
    for idx, mx in enumerate((-3.8, -0.8, 2.2)):
        add_box(f"MenuFrame_{mx}", (mx, 11.89, 3.05), (2.42, 0.07, 1.12), m_steel, bevel=0.01)
        add_box(f"MenuScreen_{mx}", (mx, 11.84, 3.05), (2.28, 0.03, 0.98), m_slate)
        add_text_3d(f"MenuH_{idx}", menu_titles[idx][0], (mx, 11.80, 3.22), (math.pi / 2, 0, 0), 0.19, 0.008, m_led)
        add_text_3d(f"MenuS_{idx}", menu_titles[idx][1], (mx, 11.80, 2.88), (math.pi / 2, 0, 0), 0.105, 0.006, m_white)

    # Suspended NXTGEN + ELEVATE EAST ORTIGAS Vinyl Banner
    banner_y = 7.6
    banner_z = 5.05
    add_box("BannerBacking", (0, banner_y, banner_z), (7.6, 0.08, 1.80), m_crimson, bevel=0.02)
    add_box("BannerTrim", (0, banner_y - 0.02, banner_z), (7.35, 0.08, 1.56), m_gold)
    add_box("BannerFace", (0, banner_y - 0.03, banner_z), (7.18, 0.08, 1.40), m_crimson)
    add_cyl("BannerCableL", (-3.3, banner_y, 6.5), 0.015, 1.4, m_steel)
    add_cyl("BannerCableR", (3.3, banner_y, 6.5), 0.015, 1.4, m_steel)
    add_text_3d("TxtNxtgen", "NXTGEN", (0, banner_y - 0.09, banner_z + 0.24), (math.pi / 2, 0, 0), 0.70, 0.03, m_white)
    add_text_3d("TxtElevate", "ELEVATE EAST ORTIGAS", (0, banner_y - 0.09, banner_z - 0.34), (math.pi / 2, 0, 0), 0.32, 0.02, m_gold)

    # Realistic Cafeteria Tables + Molded Chairs (instead of blocky benches!)
    table_coords = [(-3.3, -1.2), (3.3, -1.2), (-3.3, 2.8), (3.3, 2.8), (-3.3, 6.8), (3.3, 6.8)]
    for idx, (tx, ty) in enumerate(table_coords):
        add_box(f"TableTop_{idx}", (tx, ty, 0.75), (3.1, 1.02, 0.05), m_oak, bevel=0.015)
        for lx in (-1.25, 1.25):
            add_cyl(f"TablePedestal_{idx}_{lx}", (tx + lx, ty, 0.37), 0.04, 0.72, m_steel)
            add_box(f"TableFoot_{idx}_{lx}", (tx + lx, ty, 0.02), (0.14, 0.76, 0.04), m_steel, bevel=0.008)
        # 4 Molded School Chairs per table (2 front, 2 back)
        chair_col = m_crimson if idx % 2 == 0 else m_navy
        for cx in (-0.85, 0.85):
            for cy, rot_z in ((-0.78, 0), (0.78, math.pi)):
                add_box(f"Seat_{idx}_{cx}_{cy}", (tx + cx, ty + cy, 0.44), (0.42, 0.40, 0.035), chair_col, bevel=0.012)
                add_box(f"Back_{idx}_{cx}_{cy}", (tx + cx, ty + cy + (-0.19 if cy < 0 else 0.19), 0.67), (0.40, 0.035, 0.34), chair_col, bevel=0.012)
                for ldx in (-0.17, 0.17):
                    for ldy in (-0.16, 0.16):
                        add_cyl(f"CLeg_{idx}_{cx}_{cy}_{ldx}_{ldy}", (tx + cx + ldx, ty + cy + ldy, 0.22), 0.014, 0.44, m_chrome)
        # Realistic table props
        for side in (-0.85, 0.75):
            add_box(f"Tray_{idx}_{side}", (tx + side, ty - 0.10, 0.785), (0.48, 0.34, 0.018), m_slate, bevel=0.006)
            add_cyl(f"Plate_{idx}_{side}", (tx + side + 0.06, ty - 0.10, 0.80), 0.11, 0.014, m_white)
            add_cyl(f"Cup_{idx}_{side}", (tx + side + 0.17, ty + 0.02, 0.845), 0.038, 0.11, m_crimson if idx % 2 == 0 else m_navy)
            add_box(f"Carton_{idx}_{side}", (tx + side - 0.14, ty - 0.10, 0.84), (0.07, 0.07, 0.11), m_white, bevel=0.004)

    # Physical Nishita Sky + Sun Lighting
    world = bpy.data.worlds.new("RealSkyWorld")
    scene.world = world
    wnt = world.node_tree
    wnt.nodes.clear()
    out_w = wnt.nodes.new("ShaderNodeOutputWorld")
    bg = wnt.nodes.new("ShaderNodeBackground")
    sky = wnt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = 'MULTIPLE_SCATTERING'
    wnt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    wnt.links.new(bg.outputs["Background"], out_w.inputs["Surface"])

    if mode == "A":
        sky.sun_elevation = math.radians(24)
        sky.sun_rotation = math.radians(-105)
        bg.inputs["Strength"].default_value = 0.90
    elif mode == "B":
        sky.sun_elevation = math.radians(5)
        sky.sun_rotation = math.radians(-105)
        bg.inputs["Strength"].default_value = 0.12
        for s_idx, (sx, scol) in enumerate([(-3.5, (1.0, 0.78, 0.25)), (3.5, (0.95, 0.18, 0.22))]):
            sp_data = bpy.data.lights.new(name=f"StageSpot_{s_idx}", type='SPOT')
            sp_data.energy = 6000.0
            sp_data.color = scol
            sp_data.spot_size = math.radians(40)
            sp_data.spot_blend = 0.45
            sp_obj = bpy.data.objects.new(name=f"StageSpotObj_{s_idx}", object_data=sp_data)
            sp_obj.location = (sx, -3.5, 6.0)
            sp_obj.rotation_euler = (math.radians(66), 0, math.radians(-12 if s_idx == 0 else 12))
            scene.collection.objects.link(sp_obj)
    else:
        sky.sun_elevation = math.radians(12)
        sky.sun_rotation = math.radians(-115)
        bg.inputs["Strength"].default_value = 0.75

    # Camera + Seamless Loop
    cam_data = bpy.data.cameras.new(name="MainCam")
    cam_data.lens = 28.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_distance = 10.5
    cam_data.dof.aperture_fstop = 3.2
    cam_obj = bpy.data.objects.new(name="MainCamObj", object_data=cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    scene.frame_start = 1
    scene.frame_end = 24
    scene.render.fps = 24

    def set_cam_loop(locs, rots):
        frames = [1, 24]
        for f, loc, rot in zip(frames, locs, rots):
            cam_obj.location = loc
            cam_obj.rotation_euler = rot
            cam_obj.keyframe_insert(data_path="location", frame=f)
            cam_obj.keyframe_insert(data_path="rotation_euler", frame=f)

    if mode == "A":
        set_cam_loop(
            [(0.35, -7.1, 1.90), (-0.35, -6.5, 2.00)],
            [(math.radians(85.5), 0, math.radians(2.0)), (math.radians(84.5), 0, math.radians(-2.0))]
        )
    elif mode == "B":
        set_cam_loop(
            [(-0.65, -6.8, 1.80), (0.65, -6.1, 1.95)],
            [(math.radians(86), 0, math.radians(-3.5)), (math.radians(84.5), 0, math.radians(3.5))]
        )
    else:
        set_cam_loop(
            [(-0.80, -6.4, 1.75), (0.80, -6.4, 1.75)],
            [(math.radians(86), 0, math.radians(-2)), (math.radians(86), 0, math.radians(2))]
        )

    return scene

if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    mode = args[0] if len(args) > 0 else "A"
    out_dir = args[1] if len(args) > 1 else "/tmp/blender_real"
    single = "--single" in args
    os.makedirs(out_dir, exist_ok=True)
    scene = build_cafeteria(mode)
    if single:
        scene.frame_set(1)
        scene.render.filepath = os.path.join(out_dir, f"preview_{mode}.png")
        bpy.ops.render.render(write_still=True)
    else:
        scene.render.use_overwrite = False
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = os.path.join(out_dir, "frame_")
        bpy.ops.render.render(animation=True)
