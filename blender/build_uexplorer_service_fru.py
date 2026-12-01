#!/usr/bin/env python3
"""
United Imaging uEXPLORER® (Total-Body PET/CT) — Service FRU & IETM Builder
===========================================================================
Generates `public/models/uexplorer_service_fru.glb` (1:1 Metric, aligned to `UEXPLORER_Root`):
  Engineered for the 55 cm CT/PET Tandem Rail Separation Channel
  (`Z_three = +0.525..+1.090 m` when `Gantry_CT_Front_Unit` glides +0.55 m forward):

  1. Tandem Seam & Floor Rail Safety Interlocks:
     - `Latch_Tandem_Seam_Clamp` (Right-equator quick-release gantry docking latch)
     - `Lock_Tandem_Rail_Pin` (Heavy-duty red/yellow anti-rollback pin on right tandem rail)
  2. Front Axial PET Ring-1 End-Bell Bulkhead (`Z_three = +0.495..+0.520 m`):
     - `Bay_PET_Tandem_Bulkhead` (CNC dark-anodized end-bell, Sector M1-M3 service window,
       V-groove axial cassette rails, rear blind-mate backplane, neighboring M1 & M3 modules)
     - `Switch_PET_Bias_LOTO` + child `PET_Bias_Rotary_Handle` (58.5V SiPM HV bias isolator)
     - `Cover_PET_Sector_Shield` + `Fastener_Sector_Cover_Bolts` (Tungsten/Mu-metal arc cover)
  3. Ring-1 Sector-02 (`R1-M02`, θ = 15°) Extractable Digital PET Detector Cassette:
     - `FRU_PET_Detector_Cassette`:
       * 5 axial sub-blocks of golden-champagne `LYSO(Ce)` micro-crystal arrays (24 cm AFOV)
       * Digital `SiPM` photoelectric sensor tiles & `505 ps` TOF readout ASIC PCB
       * Oxygen-free copper micro-channel `18.0 °C` cold-plate & precision side rails
       * Front machined bulkhead flange, extraction handle & `PET_Cassette_Status_LED`
     - `Fastener_Cassette_WedgeLocks` (Captive Grade-5 Ti M5 wedge-lock screws)
     - `Conn_Cassette_Optical_HV` (Aqua-cyan MPO optical TOF ribbon + 58.5V SiPM bias plug)
     - `Conn_Cassette_Coolant_QD` (Dual drip-free blue/teal CPC medical coolant couplings)
  4. 18.0 °C Precision Thermal Loop Manifold & Strainer:
     - `Manifold_PET_Ring1_Coolant` (Supply/return arcuate headers, flow & Pt100 sensors)
     - `FRU_PET_Coolant_Strainer` (Spin-on 25 μm precision coolant strainer cartridge)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
GLB_OUT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "public", "models", "uexplorer_service_fru.glb"))
BLEND_OUT = os.path.join(SCRIPT_DIR, "uexplorer_service_fru.blend")

BORE_Z = 1.12
SECTOR_DEG = 15.0
SECTOR_RAD = math.radians(SECTOR_DEG)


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


def add_box(name, size, mat, parent, location=(0, 0, 0), rotation=(0, 0, 0), bevel=0.0025):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, profile=0.5, affect='EDGES')
    return finish_mesh(name, bm, mat, parent, location, rotation)


def add_cyl(name, radius, depth, mat, parent, location=(0, 0, 0), rotation=(0, 0, 0), segs=20, bevel=0.0012):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    if bevel > 0:
        end_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if end_edges:
            bmesh.ops.bevel(bm, geom=end_edges, offset=bevel, segments=2, profile=0.5, affect='EDGES')
    return finish_mesh(name, bm, mat, parent, location, rotation)


def add_annular_sector(name, r_in, r_out, y0, y1, th0, th1, mat, parent,
                       center=(0.0, 0.0, BORE_Z), segs=24, local_origin=(0.0, 0.0, 0.0)):
    """Builds a smooth annular arc sector around `center` in world coords, expressed relative to `local_origin`."""
    bm = bmesh.new()
    ox, oy, oz = local_origin
    cx, _, cz = center
    full = abs((th1 - th0) - 2.0 * math.pi) < 1e-4
    cnt = segs if full else segs + 1
    prof = [(r_in, y0), (r_in, y1), (r_out, y1), (r_out, y0)]
    loops = []
    for rad, yv in prof:
        lp = []
        for i in range(cnt):
            th = th0 + (th1 - th0) * (i / segs)
            wx = cx + rad * math.cos(th)
            wz = cz + rad * math.sin(th)
            lp.append(bm.verts.new((wx - ox, yv - oy, wz - oz)))
        loops.append(lp)

    for p in range(4):
        np_i = (p + 1) % 4
        for i in range(segs):
            ni = (i + 1) % cnt if full else i + 1
            bm.faces.new((loops[p][i], loops[p][ni], loops[np_i][ni], loops[np_i][i]))

    if not full:
        for end_idx, rev in ((0, False), (segs, True)):
            ev = [loops[k][end_idx] for k in range(4)]
            if rev:
                ev.reverse()
            bm.faces.new(ev)

    return finish_mesh(name, bm, mat, parent, location=(0, 0, 0))


def add_pipe_curve(name, points, radius, mat, parent, segs_ring=14):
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


def build_detector_cassette_detail(parent, mats, is_primary=True, prefix="Cassette"):
    """
    Builds a realistic uEXPLORER Total-Body PET Digital Detector Cassette in local coordinates
    where local +Z = radially outward from bore, local +X = tangential, local -Y = axial front (+Z in Three.js).
    Cassette spans local Y = [-0.167, +0.170] (0.337m total length).
    """
    rot_rad = (0.0, -(SECTOR_RAD - math.pi * 0.5), 0.0) if is_primary else (0.0, 0.0, 0.0)

    # Rigorous radial frame holder so parent Empty stays at identity rotation (0,0,0)!
    rig = create_empty(f"{prefix}_Radial_Rig", location=(0, 0, 0), parent=parent)
    if is_primary:
        # Local +Z points radially outward along (cos(15°), 0, sin(15°)):
        # Rotate around Y by (90° - 15°) = +75° in Blender (X -> X*cos75 + Z*sin75? Check:
        # Euler((0, theta, 0)): (0,0,1) -> (sin(theta), 0, cos(theta)).
        # We want (sin(theta), 0, cos(theta)) = (cos(15°), 0, sin(15°)) => theta = 75° = pi/2 - SECTOR_RAD!)
        rig.rotation_euler = (0.0, math.pi * 0.5 - SECTOR_RAD, 0.0)

    # 1. Precision Tungsten/Aluminum Side Rails & Base Tray (local Y = -0.155..+0.170)
    add_box(f"{prefix}_Base_Tray", (0.094, 0.325, 0.008), mats["dark_anodized"], rig, (0.0, 0.008, -0.036), bevel=0.002)
    for sx in (-0.045, 0.045):
        add_box(f"{prefix}_Side_GuideRail_{sx:.3f}", (0.007, 0.325, 0.068), mats["alu_chassis"], rig, (sx, 0.008, 0.0), bevel=0.0015)

    # 2. Five Axial Sub-Blocks of Golden-Champagne LYSO(Ce) Micro-Crystal Arrays (24.0 cm active AFOV)
    #    Positioned in local Y = [-0.070, +0.168], facing radially inward (-Z local) and visible from sides/top!
    for bi in range(5):
        by = -0.048 + bi * 0.048
        add_box(f"{prefix}_LYSO_Crystal_Block_{bi}", (0.078, 0.043, 0.026), mats["lyso_gold"], rig,
                (0.0, by, -0.018), bevel=0.0015)
        # Optical specular ESR reflector grid divider
        add_box(f"{prefix}_SiPM_Sensor_Tile_{bi}", (0.080, 0.044, 0.007), mats["sipm_teal"], rig,
                (0.0, by, -0.001), bevel=0.001)

    # 3. High-Speed 505 ps TOF Readout ASIC PCB & Gold Mezzanine Shield Cans
    add_box(f"{prefix}_TOF_Readout_PCB", (0.082, 0.258, 0.005), mats["pcb_teal"], rig, (0.0, 0.042, 0.010), bevel=0.001)
    for ci in range(4):
        cy = -0.035 + ci * 0.056
        add_box(f"{prefix}_ASIC_Gold_Shield_{ci}", (0.054, 0.036, 0.007), mats["brass_gold"], rig, (0.0, cy, 0.016), bevel=0.001)

    # 4. Oxygen-Free Copper 18.0 °C Micro-Channel Cold Plate & Serpentine Thermal Loop
    add_box(f"{prefix}_Copper_ColdPlate", (0.076, 0.295, 0.010), mats["copper"], rig, (0.0, 0.012, 0.026), bevel=0.002)
    for tx in (-0.022, 0.022):
        add_cyl(f"{prefix}_ColdPlate_Tube_{tx:.3f}", 0.0045, 0.305, mats["copper"], rig,
                (tx, 0.006, 0.033), (math.pi * 0.5, 0.0, 0.0), segs=14, bevel=0.0)

    # 5. Front Bulkhead Flange, Wedge-Lock Ears, Pull Handle & Status LED (local Y = -0.167, i.e. Z_three = +0.502m)
    add_box(f"{prefix}_Front_Flange", (0.104, 0.014, 0.086), mats["alu_chassis"], rig, (0.0, -0.160, 0.002), bevel=0.0025)
    add_box(f"{prefix}_Pull_Handle_Arch", (0.052, 0.028, 0.010), mats["dark_anodized"], rig, (0.0, -0.178, 0.004), bevel=0.002)
    for hx in (-0.022, 0.022):
        add_box(f"{prefix}_Handle_Leg_{hx:.3f}", (0.008, 0.020, 0.010), mats["alu_chassis"], rig, (hx, -0.168, 0.004), bevel=0.001)

    if is_primary:
        # Status LED bar on front flange (Red during ERR-PET-302, Green when resolved!)
        add_box("PET_Cassette_Status_LED", (0.026, 0.006, 0.008), mats["led_ok"], rig, (-0.026, -0.168, -0.024), bevel=0.001)
        # Rear blind-mate golden connector block (visible when cassette is pulled into the 55cm gap!)
        add_box("Cassette_Rear_BlindMate", (0.062, 0.016, 0.032), mats["brass_gold"], rig, (0.0, 0.166, 0.006), bevel=0.0015)

    return rig


def build_uexplorer_service_fru():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

    mats = {
        "alu_chassis": make_mat("Mat_MI_AluChassis", (0.77, 0.80, 0.85), metallic=0.88, roughness=0.24),
        "dark_anodized": make_mat("Mat_MI_DarkBulkhead", (0.15, 0.18, 0.23), metallic=0.74, roughness=0.31),
        "tungsten_shield": make_mat("Mat_MI_TungstenShield", (0.28, 0.31, 0.37), metallic=0.84, roughness=0.28),
        "titanium": make_mat("Mat_MI_TitaniumBolt", (0.65, 0.69, 0.74), metallic=0.92, roughness=0.19),
        "brass_gold": make_mat("Mat_MI_GoldBrass", (0.89, 0.71, 0.24), metallic=0.94, roughness=0.20),
        "lyso_gold": make_mat("Mat_MI_LYSOGold", (0.94, 0.77, 0.30), metallic=0.86, roughness=0.18, coat=0.6),
        "sipm_teal": make_mat("Mat_MI_SiPMTeal", (0.08, 0.50, 0.64), metallic=0.58, roughness=0.24),
        "copper": make_mat("Mat_MI_ColdCopper", (0.87, 0.47, 0.20), metallic=0.95, roughness=0.18),
        "pcb_teal": make_mat("Mat_MI_TOFPCB", (0.06, 0.36, 0.32), metallic=0.18, roughness=0.38),
        "fiber_cyan": make_mat("Mat_MI_FiberAqua", (0.08, 0.74, 0.94), metallic=0.05, roughness=0.22,
                               emission_color=(0.05, 0.58, 0.88), emission_strength=0.48),
        "loto_yellow": make_mat("Mat_MI_SafetyYellow", (0.95, 0.75, 0.08), roughness=0.30),
        "loto_red": make_mat("Mat_MI_BreakerRed", (0.86, 0.14, 0.14), roughness=0.26),
        "coolant_blue": make_mat("Mat_MI_CoolantSupply", (0.10, 0.48, 0.88), metallic=0.28, roughness=0.26),
        "coolant_ret": make_mat("Mat_MI_CoolantReturn", (0.12, 0.66, 0.68), metallic=0.28, roughness=0.26),
        "braid_steel": make_mat("Mat_MI_BraidedHose", (0.68, 0.71, 0.76), metallic=0.84, roughness=0.32),
        "led_ok": make_mat("Mat_MI_StatusLED", (0.12, 0.86, 0.48), roughness=0.14,
                           emission_color=(0.10, 0.88, 0.45), emission_strength=2.4),
        "oled_panel": make_mat("Mat_MI_MiniOLED", (0.05, 0.13, 0.22), roughness=0.08, coat=1.0,
                               emission_color=(0.14, 0.66, 0.98), emission_strength=1.15),
    }

    root = create_empty("UEXPLORER_Service_Root", location=(0, 0, 0))

    # ==========================================================================
    # 1. TANDEM SEAM QUICK-RELEASE CLAMP & FLOOR RAIL ANTI-ROLLBACK PIN
    # ==========================================================================
    interlocks = create_empty("Bay_Tandem_Interlocks", parent=root)

    # 1A. Right-equator Tandem Seam Docking Latch (`Latch_Tandem_Seam_Clamp`)
    #     Visible at (X=1.036, Y_three=1.12, Z_three=0.533) even before separation!
    seam_latch = create_empty("Latch_Tandem_Seam_Clamp", location=(1.036, -0.533, BORE_Z), parent=interlocks)
    add_box("Tandem_Latch_Base", (0.022, 0.068, 0.115), mats["alu_chassis"], seam_latch, (0.0, 0.0, 0.0), bevel=0.003)
    add_box("Tandem_Latch_AmberLever", (0.026, 0.032, 0.086), mats["loto_yellow"], seam_latch, (0.012, -0.008, 0.0), bevel=0.0025)
    add_cyl("Tandem_Latch_HexPin", 0.011, 0.032, mats["titanium"], seam_latch, (0.014, 0.018, 0.0), (0, math.pi * 0.5, 0), segs=6)

    # 1B. Heavy-Duty Floor Rail Anti-Rollback Lock Pin (`Lock_Tandem_Rail_Pin`)
    #     Revealed on `PET_Tandem_Rail_0.52` at Z_three = +0.80m when CT unit glides +0.55m!
    rail_lock = create_empty("Lock_Tandem_Rail_Pin", location=(0.52, -0.80, 0.072), parent=interlocks)
    add_box("Tandem_Lock_Saddle", (0.084, 0.092, 0.044), mats["loto_yellow"], rail_lock, (0.0, 0.0, -0.012), bevel=0.003)
    add_cyl("Tandem_Lock_Shaft", 0.014, 0.068, mats["titanium"], rail_lock, (0.0, 0.0, 0.020), segs=16)
    add_cyl("Tandem_Lock_RedKnob", 0.026, 0.022, mats["loto_red"], rail_lock, (0.0, 0.0, 0.056), segs=20)

    # ==========================================================================
    # 2. PET FRONT AXIAL END-BELL BULKHEAD (`Bay_PET_Tandem_Bulkhead`)
    #    Closes r = 0.383..0.96m at Y_b = -0.512 (Z_three = +0.512m), leaving a
    #    precision service window at θ ∈ [-7°, +37°] for Ring-1 Sector M1-M3!
    # ==========================================================================
    bulkhead = create_empty("Bay_PET_Tandem_Bulkhead", parent=root)

    # Main annular end-bell around bore outside the [-7°, +37°] service window
    add_annular_sector("Bulkhead_EndBell_MainArc", 0.384, 0.535, -0.515, -0.500,
                       math.radians(37.0), math.radians(353.0), mats["dark_anodized"], bulkhead, segs=56)
    # Outer structural bulkhead flange on +X right service quadrant (r = 0.535..0.95m, θ ∈ [-38°, +58°])
    add_annular_sector("Bulkhead_Right_ServiceDeck", 0.535, 0.945, -0.506, -0.492,
                       math.radians(-38.0), math.radians(58.0), mats["alu_chassis"], bulkhead, segs=32)
    # Recessed dark service window frame around Sector M1-M3 (θ ∈ [-7°, +37°])
    add_annular_sector("Bulkhead_Window_InnerLip", 0.383, 0.396, -0.516, -0.495,
                       math.radians(-7.0), math.radians(37.0), mats["alu_chassis"], bulkhead, segs=16)
    add_annular_sector("Bulkhead_Window_OuterLip", 0.492, 0.535, -0.516, -0.495,
                       math.radians(-7.0), math.radians(37.0), mats["alu_chassis"], bulkhead, segs=16)

    # Deep Slot Cavity Housing & Rear Blind-Mate Backplane behind R1-M02 (so empty slot looks engineered!)
    rm_slot = 0.442
    slot_cx = rm_slot * math.cos(SECTOR_RAD)
    slot_cz = BORE_Z + rm_slot * math.sin(SECTOR_RAD)
    slot_holder = create_empty("Slot_R1_M2_Housing", location=(slot_cx, -0.335, slot_cz), parent=bulkhead)
    slot_holder.rotation_euler = (0.0, math.pi * 0.5 - SECTOR_RAD, 0.0)
    add_box("Slot_Rear_Backplane_PCB", (0.102, 0.012, 0.088), mats["pcb_teal"], slot_holder, (0.0, 0.176, 0.002), bevel=0.001)
    add_box("Slot_Rear_GoldReceptacle", (0.068, 0.016, 0.036), mats["brass_gold"], slot_holder, (0.0, 0.168, 0.006), bevel=0.001)
    for sx in (-0.052, 0.052):
        add_box(f"Slot_Cavity_Wall_{sx:.3f}", (0.005, 0.340, 0.084), mats["dark_anodized"], slot_holder, (sx, 0.005, 0.002), bevel=0.001)

    # Neighboring Cassettes M1 (θ = 0°) and M3 (θ = 30°) flanking M2 inside the open window!
    for m_ang_deg, m_tag in ((0.0, "Neighbor_M1"), (30.0, "Neighbor_M3")):
        ar = math.radians(m_ang_deg)
        nx = rm_slot * math.cos(ar)
        nz = BORE_Z + rm_slot * math.sin(ar)
        n_emp = create_empty(f"PET_R1_{m_tag}", location=(nx, -0.335, nz), parent=bulkhead)
        n_emp.rotation_euler = (0.0, math.pi * 0.5 - ar, 0.0)
        build_detector_cassette_detail(n_emp, mats, is_primary=False, prefix=m_tag)

    # Decorative 21 bolt heads around the remaining Ring-1 sectors for visual authenticity
    for s_idx in range(3, 24):
        ang = 2.0 * math.pi * s_idx / 24.0
        bx = 0.442 * math.cos(ang)
        bz = BORE_Z + 0.442 * math.sin(ang)
        add_cyl(f"Ring1_IndexCap_{s_idx}", 0.014, 0.008, mats["titanium"], bulkhead,
                (bx, -0.517, bz), (math.pi * 0.5, 0.0, 0.0), segs=6, bevel=0.001)

    # ==========================================================================
    # 3. 58.5V SiPM HV BIAS LOTO SWITCH BOX (`Switch_PET_Bias_LOTO`)
    #    Location: Blender (0.73, -0.495, 1.35) -> Three.js (0.73, 1.35, 0.495)
    # ==========================================================================
    loto_box = create_empty("Switch_PET_Bias_LOTO", location=(0.73, -0.495, 1.35), parent=root)
    add_box("PET_LOTO_Enclosure", (0.19, 0.036, 0.21), mats["dark_anodized"], loto_box, (0.0, 0.008, 0.0), bevel=0.003)
    add_box("PET_LOTO_OLED_Readout", (0.13, 0.008, 0.056), mats["oled_panel"], loto_box, (0.0, -0.012, 0.058), bevel=0.001)
    add_box("PET_LOTO_YellowBezel", (0.082, 0.010, 0.082), mats["loto_yellow"], loto_box, (-0.032, -0.013, -0.032), bevel=0.002)
    add_cyl("PET_LOTO_Collar", 0.020, 0.014, mats["alu_chassis"], loto_box, (-0.032, -0.018, -0.032), (math.pi * 0.5, 0, 0), segs=18)

    # Child Empty at (0,0,0) rotation so rotating around Z in Three.js turns lever 90° cleanly!
    bias_handle = create_empty("PET_Bias_Rotary_Handle", location=(-0.032, -0.024, -0.032), parent=loto_box)
    add_box("PET_Bias_RedLever", (0.016, 0.014, 0.068), mats["loto_red"], bias_handle, (0.0, 0.0, 0.010), bevel=0.002)

    # 58.5V SiPM HV & 505ps Clock Test Terminals (`TP-PET-HV`)
    for tz, tmat in ((-0.012, mats["loto_red"]), (-0.054, mats["brass_gold"])):
        add_cyl(f"PET_TP_HV_Jack_{tz:.3f}", 0.008, 0.020, tmat, loto_box, (0.052, -0.016, tz), (math.pi * 0.5, 0, 0), segs=14)

    # ==========================================================================
    # 4. ARCUATE TUNGSTEN / MU-METAL SECTOR ACCESS COVER (`Cover_PET_Sector_Shield`)
    #    Covers θ ∈ [-8°, +38°] at Y_b = -0.518 (Z_three = +0.518m)
    # ==========================================================================
    cov_origin = (0.438, -0.515, 1.235)
    sec_cover = create_empty("Cover_PET_Sector_Shield", location=cov_origin, parent=root)
    add_annular_sector("Sector_Cover_Plate", 0.386, 0.528, -0.521, -0.508,
                       math.radians(-8.5), math.radians(38.5), mats["tungsten_shield"],
                       sec_cover, segs=20, local_origin=cov_origin)
    add_annular_sector("Sector_Cover_GoldGasket", 0.392, 0.522, -0.508, -0.504,
                       math.radians(-7.5), math.radians(37.5), mats["brass_gold"],
                       sec_cover, segs=18, local_origin=cov_origin)
    # Ergonomic machined grip handle on the sector shield face
    add_box("Sector_Cover_GripHandle", (0.016, 0.024, 0.095), mats["alu_chassis"], sec_cover,
            (0.012, -0.014, 0.002), rotation=(0.0, -SECTOR_RAD, 0.0), bevel=0.002)

    # 4 Captive Grade-5 Titanium M5 Sector Cover Bolts (`Fastener_Sector_Cover_Bolts`)
    sec_bolts = create_empty("Fastener_Sector_Cover_Bolts", location=cov_origin, parent=root)
    for b_deg in (-5.5, 35.5):
        for b_r in (0.398, 0.516):
            br_rad = math.radians(b_deg)
            wx = b_r * math.cos(br_rad) - cov_origin[0]
            wz = (BORE_Z + b_r * math.sin(br_rad)) - cov_origin[2]
            add_cyl(f"Sector_Bolt_{b_deg:.1f}_{b_r:.3f}", 0.0085, 0.020, mats["titanium"], sec_bolts,
                    (wx, -0.009, wz), (math.pi * 0.5, 0.0, 0.0), segs=6, bevel=0.001)

    # ==========================================================================
    # 5. EXTRACTABLE RING-1 SECTOR-02 LYSO/SiPM CASSETTE (`FRU_PET_Detector_Cassette`)
    #    Location: (slot_cx=0.427, Y_b=-0.335, slot_cz=1.234) -> Three.js (0.427, 1.234, +0.335)
    # ==========================================================================
    pet_fru = create_empty("FRU_PET_Detector_Cassette", location=(slot_cx, -0.335, slot_cz), parent=root)
    build_detector_cassette_detail(pet_fru, mats, is_primary=True, prefix="Cassette")

    # 5A. 2 Captive Wedge-Lock Retention Screws (`Fastener_Cassette_WedgeLocks`)
    wedge_bolts = create_empty("Fastener_Cassette_WedgeLocks", location=(slot_cx, -0.503, slot_cz), parent=root)
    for dr in (-0.036, 0.038):
        wx = dr * math.cos(SECTOR_RAD)
        wz = dr * math.sin(SECTOR_RAD)
        add_cyl(f"Cassette_WedgeBolt_{dr:.3f}", 0.0075, 0.022, mats["titanium"], wedge_bolts,
                (wx, 0.0, wz), (math.pi * 0.5, 0.0, 0.0), segs=6, bevel=0.001)

    # 5B. Aqua-Cyan MPO Optical TOF Ribbon + 58.5V SiPM Bias Plug (`Conn_Cassette_Optical_HV`)
    opt_origin = (0.412, -0.503, 1.264)
    opt_conn = create_empty("Conn_Cassette_Optical_HV", location=opt_origin, parent=root)
    add_box("PET_Fiber_MPO_Plug", (0.026, 0.028, 0.022), mats["dark_anodized"], opt_conn, (0.0, -0.004, 0.0), bevel=0.002)
    add_box("PET_Fiber_AquaBoot", (0.018, 0.022, 0.016), mats["fiber_cyan"], opt_conn, (0.0, -0.022, 0.0), bevel=0.0015)
    add_pipe_curve("PET_Fiber_AquaRibbon", [
        (0.0, -0.030, 0.0),
        (0.045, -0.034, 0.035),
        (0.145, -0.018, 0.068),
        (0.245, 0.004, 0.082),
    ], 0.0055, mats["fiber_cyan"], opt_conn)
    add_pipe_curve("PET_Fiber_HVCoax", [
        (0.012, -0.026, -0.006),
        (0.060, -0.028, 0.022),
        (0.165, -0.012, 0.052),
        (0.255, 0.006, 0.064),
    ], 0.0042, mats["dark_anodized"], opt_conn)

    # 5C. Drip-Free 18.0 °C Coolant Quick-Disconnects (`Conn_Cassette_Coolant_QD`)
    qd_origin = (0.456, -0.503, 1.202)
    qd_conn = create_empty("Conn_Cassette_Coolant_QD", location=qd_origin, parent=root)
    for dz, tag, cmat in ((0.014, "Supply", mats["coolant_blue"]), (-0.014, "Return", mats["coolant_ret"])):
        add_cyl(f"PET_QD_Coupler_{tag}", 0.0095, 0.032, mats["brass_gold"], qd_conn,
                (0.0, -0.008, dz), (math.pi * 0.5, 0.0, 0.0), segs=16, bevel=0.001)
        add_cyl(f"PET_QD_ColorRing_{tag}", 0.0105, 0.010, cmat, qd_conn,
                (0.0, -0.018, dz), (math.pi * 0.5, 0.0, 0.0), segs=16, bevel=0.001)
        add_pipe_curve(f"PET_QD_FlexHose_{tag}", [
            (0.0, -0.024, dz),
            (0.055, -0.026, dz - 0.035),
            (0.115, -0.010, dz - 0.115),
            (0.145, 0.005, dz - 0.195),
        ], 0.0060, mats["braid_steel"], qd_conn)

    # ==========================================================================
    # 6. 18.0 °C PRECISION COOLANT MANIFOLD & INLINE STRAINER
    # ==========================================================================
    cw_origin = (0.62, -0.498, 0.88)
    cw_man = create_empty("Manifold_PET_Ring1_Coolant", location=cw_origin, parent=root)
    add_annular_sector("PET_CW_Supply_Arc", 0.552, 0.572, -0.504, -0.488,
                       math.radians(-34.0), math.radians(32.0), mats["coolant_blue"],
                       cw_man, segs=24, local_origin=cw_origin)
    add_annular_sector("PET_CW_Return_Arc", 0.582, 0.602, -0.504, -0.488,
                       math.radians(-34.0), math.radians(32.0), mats["coolant_ret"],
                       cw_man, segs=24, local_origin=cw_origin)
    add_box("PET_CW_Sensor_Block", (0.085, 0.038, 0.095), mats["brass_gold"], cw_man, (0.04, -0.006, 0.02), bevel=0.002)
    add_box("PET_CW_Isolation_Lever", (0.020, 0.018, 0.088), mats["loto_red"], cw_man, (0.04, -0.026, 0.04), bevel=0.002)

    # Spin-on 25 μm Precision Coolant Strainer (`FRU_PET_Coolant_Strainer`)
    # Location: Blender (0.68, -0.502, 0.76) -> Three.js (0.68, 0.76, 0.502)
    pet_strainer = create_empty("FRU_PET_Coolant_Strainer", location=(0.68, -0.502, 0.76), parent=root)
    add_cyl("PET_Strainer_BrassHead", 0.044, 0.036, mats["brass_gold"], pet_strainer, (0.0, 0.0, 0.078), segs=22)
    add_cyl("PET_Strainer_BlueCanister", 0.040, 0.135, mats["coolant_blue"], pet_strainer, (0.0, 0.0, -0.006), segs=22, bevel=0.005)
    add_cyl("PET_Strainer_TiHexDrive", 0.020, 0.020, mats["titanium"], pet_strainer, (0.0, 0.0, -0.082), segs=6)

    # ==========================================================================
    # 7. 505ps TOF MASTER CLOCK & COINCIDENCE OPTICAL HUB (`FRU_TOF_Clock_Sync`)
    #    Location: Blender (0.58, -0.500, 1.62) -> Three.js (0.58, 1.62, 0.500)
    # ==========================================================================
    tof_origin = (0.58, -0.500, 1.62)
    tof_hub = create_empty("FRU_TOF_Clock_Sync", location=tof_origin, parent=root)
    add_box("TOF_Sync_Chassis", (0.20, 0.034, 0.145), mats["alu_chassis"], tof_hub, (0.0, 0.006, 0.0), bevel=0.003)
    add_box("TOF_Sync_DarkFace", (0.175, 0.008, 0.120), mats["dark_anodized"], tof_hub, (0.0, -0.012, 0.0), bevel=0.002)
    add_box("TOF_Sync_TealPCB_Core", (0.16, 0.012, 0.105), mats["pcb_teal"], tof_hub, (0.0, 0.026, 0.0), bevel=0.001)
    add_box("TOF_Sync_Status_LED", (0.045, 0.006, 0.009), mats["led_ok"], tof_hub, (-0.052, -0.017, 0.042), bevel=0.001)
    for si in range(4):
        sx = -0.045 + si * 0.030
        add_cyl(f"TOF_Sync_ClockSMA_{si}", 0.0065, 0.018, mats["brass_gold"], tof_hub,
                (sx, -0.018, -0.026), (math.pi * 0.5, 0.0, 0.0), segs=12)

    tof_bolts = create_empty("Fastener_TOF_Sync_Bolts", location=tof_origin, parent=root)
    for bx in (-0.090, 0.090):
        for bz in (-0.058, 0.058):
            add_cyl(f"TOF_Sync_Bolt_{bx:.2f}_{bz:.2f}", 0.007, 0.018, mats["titanium"], tof_bolts,
                    (bx, -0.016, bz), (math.pi * 0.5, 0.0, 0.0), segs=6, bevel=0.001)

    qsfp_origin = (0.642, -0.514, 1.646)
    tof_qsfp = create_empty("Conn_TOF_Sync_QSFP", location=qsfp_origin, parent=root)
    add_box("TOF_QSFP_CagePlug", (0.030, 0.026, 0.020), mats["dark_anodized"], tof_qsfp, (0.0, -0.004, 0.0), bevel=0.002)
    add_box("TOF_QSFP_AquaBoot", (0.022, 0.020, 0.014), mats["fiber_cyan"], tof_qsfp, (0.0, -0.020, 0.0), bevel=0.001)
    add_pipe_curve("TOF_QSFP_FiberTrunk", [
        (0.0, -0.026, 0.0),
        (0.055, -0.028, -0.032),
        (0.115, -0.010, -0.095),
        (0.135, 0.006, -0.175),
    ], 0.0052, mats["fiber_cyan"], tof_qsfp)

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
    print(f"[uEXPLORER Service FRU Builder] Exported {GLB_OUT} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build_uexplorer_service_fru()
