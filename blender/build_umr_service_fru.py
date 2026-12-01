#!/usr/bin/env python3
"""
United Imaging uMR Omega 3.0T — High-Detail Service FRU & IETM Internals Builder
================================================================================
Generates `public/models/umr_service_fru.glb` (1:1 Metric, aligned to `MRI_Root`):
  1. Left Electronics & Cooling Service Bay (X = -1.22..-0.86m, Z = 0.24..1.94m):
     - Bay_Rack_Chassis (19-inch brushed aluminum rails, shelves, backplane PCB)
     - Switch_Main_LOTO_Breaker (with rotatable `Breaker_Rotary_Handle`)
     - FRU_RF_Optical_Receiver (96-ch Direct-Digital Optical RF Receiver 4U crate)
     - Fastener_Rack_Thumbscrews (4 captive titanium knurled rack bolts)
     - Conn_Fiber_Backplane_Plug (uAIFI aqua-cyan MPO optical harness + power plug)
     - FRU_Cryo_Compressor_Ctrl (Cryo drive & vessel pressure controller)
     - Manifold_Chilled_Water & FRU_Coolant_Filter (Secondary coolant loop & strainer)
  2. Top Roof 4K Zero-Boil-Off Coldhead Service Turret (Z = 2.18..2.35m):
     - Cryo_Turret_Deck & Quench safety manifold
     - Fastener_TopShroud_Bolts (4 perimeter Grade-5 Ti M6 bolts)
     - FRU_Coldhead_4K_Assembly (Motor head + hidden 50K/4K copper-gold cold fingers!)
     - Fastener_Coldhead_Flange (6 M8 turret collar bolts)
     - Conn_Helium_Flex_Lines (HP/LP braided stainless Aeroquip quick-disconnects)
     - Conn_Coldhead_Motor_Cable (Rotary-valve & Cernox 4K sensor bayonet plug)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
GLB_OUT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "public", "models", "umr_service_fru.glb"))
BLEND_OUT = os.path.join(SCRIPT_DIR, "umr_service_fru.blend")


def set_bsdf_input(bsdf, names, value):
    for n in (names if isinstance(names, (list, tuple)) else [names]):
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


def make_mat(name: str, color, metallic=0.0, roughness=0.30, coat=0.0,
             emission_color=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (360, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (60, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    rgba = (*color[:3], 1.0) if len(color) == 3 else color
    set_bsdf_input(bsdf, "Base Color", rgba)
    set_bsdf_input(bsdf, "Metallic", metallic)
    set_bsdf_input(bsdf, "Roughness", roughness)
    if coat > 0:
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], coat)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.1)
    if emission_color is not None and emission_strength > 0:
        em_rgba = (*emission_color[:3], 1.0) if len(emission_color) == 3 else emission_color
        set_bsdf_input(bsdf, ["Emission Color", "Emission"], em_rgba)
        set_bsdf_input(bsdf, "Emission Strength", emission_strength)
    return mat


def create_empty(name: str, location=(0.0, 0.0, 0.0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = 'PLAIN_AXES'
    obj.empty_display_size = 0.08
    obj.location = location
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def finish_mesh(name: str, bm: bmesh.types.BMesh, mat, parent, location=(0, 0, 0), rotation=(0, 0, 0)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(36.0)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def add_box(name, size, mat, parent, location=(0, 0, 0), rotation=(0, 0, 0), bevel=0.003):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, profile=0.5, affect='EDGES')
    return finish_mesh(name, bm, mat, parent, location, rotation)


def add_cyl(name, radius, depth, mat, parent, location=(0, 0, 0), rotation=(0, 0, 0), segs=20, bevel=0.0015):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    if bevel > 0:
        end_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if end_edges:
            bmesh.ops.bevel(bm, geom=end_edges, offset=bevel, segments=2, profile=0.5, affect='EDGES')
    return finish_mesh(name, bm, mat, parent, location, rotation)


def add_pipe_curve(name, points, radius, mat, parent, segs_ring=14):
    """Creates a smooth extruded pipe/cable along 3D polyline points in parent local space."""
    bm = bmesh.new()
    rings = []
    n = len(points)
    for idx, pt in enumerate(points):
        p = Vector(pt)
        if idx == 0:
            tangent = (Vector(points[1]) - p).normalized()
        elif idx == n - 1:
            tangent = (p - Vector(points[idx - 1])).normalized()
        else:
            tangent = (Vector(points[idx + 1]) - Vector(points[idx - 1])).normalized()
        ref = Vector((0, 0, 1)) if abs(tangent.z) < 0.9 else Vector((1, 0, 0))
        u_ax = ref.cross(tangent).normalized()
        v_ax = tangent.cross(u_ax).normalized()
        ring = []
        for i in range(segs_ring):
            ang = 2.0 * math.pi * i / segs_ring
            ring.append(bm.verts.new(p + u_ax * (math.cos(ang) * radius) + v_ax * (math.sin(ang) * radius)))
        rings.append(ring)

    for r_i in range(len(rings) - 1):
        r0, r1 = rings[r_i], rings[r_i + 1]
        for i in range(segs_ring):
            ni = (i + 1) % segs_ring
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    for end_idx, flip in ((0, True), (-1, False)):
        c_vert = bm.verts.new(points[end_idx])
        r_end = rings[end_idx]
        for i in range(segs_ring):
            ni = (i + 1) % segs_ring
            bm.faces.new((c_vert, r_end[ni], r_end[i]) if flip else (c_vert, r_end[i], r_end[ni]))

    return finish_mesh(name, bm, mat, parent)


def build_service_fru():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

    mats = {
        "alu_chassis": make_mat("Mat_SRV_AluChassis", (0.76, 0.79, 0.84), metallic=0.88, roughness=0.25),
        "dark_anodized": make_mat("Mat_SRV_DarkAnodized", (0.16, 0.19, 0.24), metallic=0.72, roughness=0.32),
        "titanium": make_mat("Mat_SRV_TitaniumBolt", (0.64, 0.68, 0.73), metallic=0.92, roughness=0.20),
        "brass_gold": make_mat("Mat_SRV_GoldBrass", (0.88, 0.70, 0.24), metallic=0.94, roughness=0.20),
        "copper": make_mat("Mat_SRV_CryoCopper", (0.86, 0.46, 0.20), metallic=0.95, roughness=0.18),
        "pcb_teal": make_mat("Mat_SRV_BackplanePCB", (0.06, 0.34, 0.30), metallic=0.15, roughness=0.40),
        "fiber_cyan": make_mat("Mat_SRV_FiberAqua", (0.08, 0.72, 0.92), metallic=0.05, roughness=0.25,
                               emission_color=(0.04, 0.55, 0.85), emission_strength=0.45),
        "loto_yellow": make_mat("Mat_SRV_SafetyYellow", (0.95, 0.74, 0.08), roughness=0.32),
        "loto_red": make_mat("Mat_SRV_BreakerRed", (0.86, 0.14, 0.14), roughness=0.28),
        "coolant_blue": make_mat("Mat_SRV_CoolantSupply", (0.10, 0.46, 0.86), metallic=0.25, roughness=0.28),
        "coolant_ret": make_mat("Mat_SRV_CoolantReturn", (0.12, 0.64, 0.68), metallic=0.25, roughness=0.28),
        "braid_steel": make_mat("Mat_SRV_BraidedHelium", (0.68, 0.71, 0.76), metallic=0.85, roughness=0.34),
        "led_ok": make_mat("Mat_SRV_StatusLED", (0.12, 0.86, 0.48), roughness=0.15,
                           emission_color=(0.10, 0.88, 0.45), emission_strength=2.2),
        "oled_panel": make_mat("Mat_SRV_MiniOLED", (0.05, 0.12, 0.20), roughness=0.08, coat=1.0,
                               emission_color=(0.12, 0.62, 0.96), emission_strength=1.1),
    }

    root = create_empty("UMR_Service_Root", location=(0, 0, 0))

    # ==========================================================================
    # 1. LEFT ELECTRONICS & CHILLED-WATER SERVICE BAY (X = -1.22..-0.86m)
    #    Note: Blender -Y = Front (+Z in Three.js)
    # ==========================================================================
    left_bay = create_empty("Bay_Left_Electronics", parent=root)

    # 1A. Fixed 19-Inch Rack Liner, Vertical Rails, Shelf Dividers & Backplane
    rack = create_empty("Bay_Rack_Chassis", parent=left_bay)
    for ry in (-0.47, 0.57):
        add_box(f"Rack_Post_{ry:.2f}", (0.028, 0.036, 1.68), mats["alu_chassis"], rack, (-1.195, ry, 1.09))
    for sz in (0.25, 0.68, 1.14, 1.60, 1.92):
        add_box(f"Rack_Shelf_{sz:.2f}", (0.33, 1.08, 0.016), mats["dark_anodized"], rack, (-1.04, 0.05, sz))
    add_box("Rack_Backplane_PCB", (0.012, 0.98, 1.56), mats["pcb_teal"], rack, (-0.885, 0.05, 1.09))
    # Vertical cable management raceway on front-left of bay
    add_box("Rack_Cable_Raceway", (0.045, 0.065, 1.62), mats["dark_anodized"], rack, (-1.16, -0.41, 1.09))

    # 1B. Main Power & LOTO Rotary Disconnect Breaker (`Switch_Main_LOTO_Breaker`)
    loto_grp = create_empty("Switch_Main_LOTO_Breaker", location=(-1.15, -0.24, 1.76), parent=left_bay)
    add_box("LOTO_Breaker_Box", (0.11, 0.22, 0.19), mats["dark_anodized"], loto_grp, (0.02, 0, 0))
    add_box("LOTO_Yellow_Bezel", (0.014, 0.11, 0.11), mats["loto_yellow"], loto_grp, (-0.038, -0.02, 0))
    add_cyl("LOTO_Collar", 0.024, 0.018, mats["alu_chassis"], loto_grp, (-0.046, -0.02, 0), (0, math.pi / 2, 0))
    # Child Empty so handle rotates cleanly 90 deg around X when switching OFF!
    loto_handle = create_empty("Breaker_Rotary_Handle", location=(-0.055, -0.02, 0), parent=loto_grp)
    add_box("Breaker_Red_Lever", (0.018, 0.020, 0.082), mats["loto_red"], loto_handle, (0, 0, 0.012))
    # DC Bus Test Point Terminals (`TP_RF_DC`)
    for tz, tcol in ((0.035, mats["loto_red"]), (-0.035, mats["coolant_blue"])):
        add_cyl(f"TP_DC_Terminal_{tz:.2f}", 0.008, 0.024, tcol, loto_grp, (-0.042, 0.065, tz), (0, math.pi / 2, 0))

    # 1C. 96-Channel Direct-Digital Optical RF Receiver Module (`FRU_RF_Optical_Receiver`)
    rf_fru = create_empty("FRU_RF_Optical_Receiver", location=(-1.04, 0.08, 1.37), parent=left_bay)
    add_box("RF_Crate_Body", (0.29, 0.68, 0.34), mats["alu_chassis"], rf_fru, (0.0, 0.0, 0.0), bevel=0.005)
    add_box("RF_Front_Faceplate", (0.014, 0.74, 0.36), mats["alu_chassis"], rf_fru, (-0.148, 0.0, 0.0), bevel=0.003)
    # 8 precision dark anodized heatsink fins across center of faceplate
    for fi in range(8):
        fy = -0.06 + fi * 0.042
        add_box(f"RF_Heatsink_Fin_{fi}", (0.018, 0.014, 0.28), mats["dark_anodized"], rf_fru, (-0.158, fy, 0.0), bevel=0.001)
    # Dual front extraction handles
    for hy in (-0.31, 0.31):
        add_box(f"RF_Pull_Handle_{hy:.2f}", (0.036, 0.016, 0.18), mats["dark_anodized"], rf_fru, (-0.172, hy, 0.0), bevel=0.003)
    # Gold SMA RF Coax Test Bulkheads (`TP_RF_OPT`) & Status LED Bar
    for si in range(6):
        sz = -0.10 + si * 0.040
        add_cyl(f"RF_SMA_Port_{si}", 0.007, 0.022, mats["brass_gold"], rf_fru, (-0.160, -0.16, sz), (0, math.pi / 2, 0), segs=14)
    add_box("RF_Status_LED_Strip", (0.008, 0.012, 0.22), mats["led_ok"], rf_fru, (-0.156, 0.26, 0.0), bevel=0.001)
    # Internal gold-plated RF shield cans visible when crate is pulled out!
    for ci in range(3):
        add_box(f"RF_Internal_ShieldCan_{ci}", (0.22, 0.16, 0.04), mats["brass_gold"], rf_fru, (0.02, -0.18 + ci * 0.18, 0.175))

    # 1D. 4 Captive Titanium Rack Thumbscrews (`Fastener_Rack_Thumbscrews`)
    rf_bolts = create_empty("Fastener_Rack_Thumbscrews", location=(-1.202, 0.08, 1.37), parent=left_bay)
    for by in (-0.345, 0.345):
        for bz in (-0.152, 0.152):
            add_cyl(f"RF_Thumbscrew_{by:.2f}_{bz:.2f}", 0.010, 0.026, mats["titanium"], rf_bolts,
                    (0, by, bz), (0, math.pi / 2, 0), segs=16)

    # 1E. uAIFI Aqua-Cyan Optical Backplane Harness (`Conn_Fiber_Backplane_Plug`)
    fiber_plug = create_empty("Conn_Fiber_Backplane_Plug", location=(-1.205, -0.23, 1.37), parent=left_bay)
    add_box("Fiber_MPO_Housing", (0.042, 0.048, 0.095), mats["dark_anodized"], fiber_plug, (-0.012, 0, 0.02))
    add_box("Fiber_Strain_Boot", (0.032, 0.034, 0.068), mats["fiber_cyan"], fiber_plug, (-0.036, 0, 0.02))
    add_pipe_curve("Fiber_Aqua_Bundle_A", [
        (-0.048, 0.0, 0.04),
        (-0.075, -0.06, 0.01),
        (-0.055, -0.14, -0.08),
        (0.035, -0.18, -0.20),
    ], 0.0075, mats["fiber_cyan"], fiber_plug)
    add_pipe_curve("Fiber_Aqua_Bundle_B", [
        (-0.048, 0.0, 0.00),
        (-0.072, -0.06, -0.03),
        (-0.052, -0.14, -0.11),
        (0.035, -0.18, -0.23),
    ], 0.0075, mats["fiber_cyan"], fiber_plug)

    # 1F. Cryo-Compressor Inverter & Helium Monitor (`FRU_Cryo_Compressor_Ctrl`)
    cryo_ctrl = create_empty("FRU_Cryo_Compressor_Ctrl", location=(-1.04, 0.08, 0.91), parent=left_bay)
    add_box("CryoCtrl_Chassis", (0.28, 0.68, 0.28), mats["dark_anodized"], cryo_ctrl, (0, 0, 0), bevel=0.005)
    add_box("CryoCtrl_OLED_Screen", (0.008, 0.19, 0.11), mats["oled_panel"], cryo_ctrl, (-0.142, -0.14, 0.03))
    for gi, col in ((-0.04, mats["loto_red"]), (0.08, mats["coolant_blue"])):
        add_cyl(f"CryoCtrl_He_Gauge_{gi:.2f}", 0.034, 0.016, mats["alu_chassis"], cryo_ctrl, (-0.142, 0.14 + gi, 0.03), (0, math.pi / 2, 0))
        add_cyl(f"CryoCtrl_GaugeFace_{gi:.2f}", 0.026, 0.018, col, cryo_ctrl, (-0.144, 0.14 + gi, 0.03), (0, math.pi / 2, 0))

    # 1G. Secondary Chilled-Water Manifold & Spin-On Filter (`Manifold_Chilled_Water` & `FRU_Coolant_Filter`)
    cw_grp = create_empty("Manifold_Chilled_Water", location=(-1.05, 0.08, 0.45), parent=left_bay)
    add_cyl("CW_Supply_Header", 0.024, 0.72, mats["coolant_blue"], cw_grp, (-0.06, 0.04, 0.08), (math.pi / 2, 0, 0))
    add_cyl("CW_Return_Header", 0.024, 0.72, mats["coolant_ret"], cw_grp, (-0.06, 0.04, -0.06), (math.pi / 2, 0, 0))
    add_box("CW_Flow_Sensor_Block", (0.068, 0.095, 0.075), mats["brass_gold"], cw_grp, (-0.08, 0.16, 0.08))
    add_box("CW_Isolation_Valve_Handle", (0.022, 0.11, 0.024), mats["loto_red"], cw_grp, (-0.115, 0.02, 0.08))

    cw_filter = create_empty("FRU_Coolant_Filter", location=(-1.12, -0.18, 0.42), parent=left_bay)
    add_cyl("CW_Filter_Head", 0.052, 0.045, mats["brass_gold"], cw_filter, (0, 0, 0.095))
    add_cyl("CW_Filter_Canister", 0.048, 0.165, mats["coolant_blue"], cw_filter, (0, 0, -0.01), bevel=0.006)
    add_cyl("CW_Filter_HexNut", 0.024, 0.022, mats["titanium"], cw_filter, (0, 0, -0.098), segs=6)

    # ==========================================================================
    # 2. TOP ROOF 4K ZERO-BOIL-OFF COLDHEAD TURRET BAY (Z = 2.18..2.35m)
    #    Fits cleanly inside `Gantry_Top_Cryo_Shroud` when closed!
    # ==========================================================================
    top_bay = create_empty("Bay_Top_Cryo_Turret", parent=root)

    add_box("Cryo_Turret_DeckPlate", (0.86, 1.14, 0.014), mats["alu_chassis"], top_bay, (-0.62, 0.05, 2.182), bevel=0.004)
    add_cyl("Cryo_Vacuum_Neck_Well", 0.128, 0.042, mats["dark_anodized"], top_bay, (-0.54, 0.04, 2.192), segs=28)
    # Quench burst-disc safety elbow behind coldhead
    add_pipe_curve("Cryo_Quench_Safety_Line", [
        (-0.46, 0.28, 2.185),
        (-0.46, 0.28, 2.275),
        (-0.46, 0.48, 2.295),
    ], 0.036, mats["alu_chassis"], top_bay)

    # 2A. 4 Perimeter Grade-5 Titanium Shroud Bolts (`Fastener_TopShroud_Bolts`)
    shroud_bolts = create_empty("Fastener_TopShroud_Bolts", location=(-0.62, 0.05, 2.192), parent=top_bay)
    for bx in (-0.42, 0.42):
        for by in (-0.54, 0.54):
            add_cyl(f"TopShroud_TiBolt_{bx:.2f}_{by:.2f}", 0.012, 0.026, mats["titanium"], shroud_bolts, (bx, by, 0), segs=6)

    # 2B. Two-Stage 4.18K Pulse-Tube Coldhead Assembly (`FRU_Coldhead_4K_Assembly`)
    coldhead = create_empty("FRU_Coldhead_4K_Assembly", location=(-0.54, 0.04, 2.195), parent=top_bay)
    # Upper Motor & Valve Head (Z = 0.00..+0.148 -> world 2.195..2.343m, safely inside 2.36m shroud!)
    add_cyl("CH_Mounting_Flange", 0.118, 0.018, mats["alu_chassis"], coldhead, (0, 0, 0.009), segs=28)
    add_cyl("CH_Valve_Body", 0.076, 0.088, mats["brass_gold"], coldhead, (0, 0, 0.062), segs=24)
    add_cyl("CH_Motor_Cap", 0.082, 0.044, mats["dark_anodized"], coldhead, (0, 0, 0.128), segs=24)
    # Lower 50K Stage-1 & 4.18K Stage-2 Cold Fingers (Z = -0.30..0.00, revealed when lifted +0.38m!)
    add_cyl("CH_Vacuum_Sleeve", 0.068, 0.12, mats["alu_chassis"], coldhead, (0, 0, -0.06), segs=24)
    add_cyl("CH_Stage1_50K_Crown", 0.074, 0.028, mats["copper"], coldhead, (0, 0, -0.13), segs=24)
    for px in (-0.028, 0.028):
        add_cyl(f"CH_PulseTube_{px:.3f}", 0.018, 0.14, mats["titanium"], coldhead, (px, 0, -0.21), segs=16)
    add_cyl("CH_Stage2_4K_ColdFinger", 0.048, 0.036, mats["brass_gold"], coldhead, (0, 0, -0.29), segs=24)

    # 2C. 6 M8 Coldhead Collar Flange Bolts (`Fastener_Coldhead_Flange`)
    ch_bolts = create_empty("Fastener_Coldhead_Flange", location=(-0.54, 0.04, 2.210), parent=top_bay)
    for bi in range(6):
        ang = 2.0 * math.pi * bi / 6
        add_cyl(f"CH_Flange_Bolt_{bi}", 0.009, 0.022, mats["titanium"], ch_bolts,
                (0.102 * math.cos(ang), 0.102 * math.sin(ang), 0), segs=6)

    # 2D. High/Low-Pressure Braided Helium Flex Lines (`Conn_Helium_Flex_Lines`)
    he_lines = create_empty("Conn_Helium_Flex_Lines", location=(-0.63, 0.04, 2.265), parent=top_bay)
    for hy, tag, band_mat in ((-0.032, "HP_Supply", mats["loto_red"]), (0.032, "LP_Return", mats["coolant_blue"])):
        add_cyl(f"He_Aeroquip_QD_{tag}", 0.016, 0.056, mats["brass_gold"], he_lines, (-0.02, hy, 0), (0, math.pi / 2, 0), segs=16)
        add_cyl(f"He_Pressure_Band_{tag}", 0.0175, 0.012, band_mat, he_lines, (-0.038, hy, 0), (0, math.pi / 2, 0), segs=16)
        add_pipe_curve(f"He_Braided_Hose_{tag}", [
            (-0.048, hy, 0.0),
            (-0.14, hy * 1.4, -0.015),
            (-0.24, hy * 2.2 + 0.10, -0.055),
            (-0.30, hy * 2.5 + 0.24, -0.078),
        ], 0.011, mats["braid_steel"], he_lines)

    # 2E. Coldhead Rotary-Valve & Cernox 4K Sensor Cable (`Conn_Coldhead_Motor_Cable`)
    ch_cable = create_empty("Conn_Coldhead_Motor_Cable", location=(-0.54, -0.06, 2.295), parent=top_bay)
    add_cyl("CH_Deutsch_Plug", 0.014, 0.048, mats["titanium"], ch_cable, (0, -0.022, 0), (math.pi / 2, 0, 0), segs=16)
    add_pipe_curve("CH_Sensor_Umbilical", [
        (0.0, -0.046, 0.0),
        (-0.04, -0.14, -0.03),
        (-0.16, -0.22, -0.09),
        (-0.28, -0.24, -0.105),
    ], 0.0075, mats["dark_anodized"], ch_cable)

    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)

    os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=GLB_OUT,
        export_format='GLB',
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_lights=False,
        export_cameras=False,
        export_draco_mesh_compression_enable=False,
    )
    size_kb = os.path.getsize(GLB_OUT) / 1024.0
    print(f"[UIH Service FRU Builder] Exported {GLB_OUT} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build_service_fru()
