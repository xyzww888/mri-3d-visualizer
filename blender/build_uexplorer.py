#!/usr/bin/env python3
"""
Authentic United Imaging uEXPLORER® (探索者 Total-Body PET/CT) & uCT 960+ Builder
=================================================================================
Apple / UIH Flagship Industrial Minimalism — Full Studio Surface Fidelity
Matches `build_mri_scanner.py` (`uMR Omega 3.0T`) craftsmanship across every detail:
  1. 5-Station G2 Smooth Rounded P-Arch Cabinets + 3mm Architectural Reveal Seams:
     - Modular 3-bay architectural reveal lines along the 2.18m 8-Ring PET monolith
     - Flush service access door hairlines, cam-lock keyholes & side-wall [U] emblem
     - Precision machined floor tandem rails & linear bearing carriages
  2. Gently Crowned Circular Front & Rear Medallions + 6-Point Chamfered Silver Collars:
     - Open bottom U-trough geometry matching real UIH gantry architecture
     - Hairline `Medallion_Inner_Seam` shadow ring
     - 4 Flush 3D Crowned Curved-Trapezoid Obsidian-Glass OLED Consoles (with 8mm glass rim)
     - Lossless 2K Alpha-Clipped silver 'UNITED IMAGING [U]', 'uEXPLORER', & 'uAI Total-Body'
  3. Split Sculpted Bore Trumpet Funnels (Authentic 55cm Tandem Separation!):
     - Front CT Bore Trumpet + Crescent Ice-Blue LED Arcs + 12-o'clock Laser Slit + U-Trough
       move forward +55cm WITH `Gantry_CT_Front_Unit`!
     - Rear 194cm PET Bore Tunnel + CNC Front Bore Collar + Starlight Vault + 3 In-Bore
       Intercom Grilles + Rear Crescent LED Arcs stay on `Gantry_PET_Rear_Unit`!
  4. Flagship UIH Family Cantilevered Carbon-Fiber Patient Table:
     - 3-tier pure-white stadium lift column with recessed silver shadow seams
     - Sculpted white rear carriage, raised side bolster rails, integrated white foot-end
       grab loop handle, obsidian release latch pocket, carbon-fiber pallet & 2-piece headrest
"""

import math
import os
import sys
import bpy
import bmesh

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
TEX_DIR = os.path.join(SCRIPT_DIR, "textures")
OUT_MODELS_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "public", "models"))
os.makedirs(OUT_MODELS_DIR, exist_ok=True)

CT_ONLY = "--ct-only" in sys.argv

# 1:1 Metric Coordinates (Blender: Z-up, -Y = Front -> glTF: +Y Up, +Z Front)
BORE_Z = 1.12
BORE_R = 0.410 if CT_ONLY else 0.380   # 82cm for uCT 960+, 76cm for uEXPLORER
CAB_R = 1.08 if CT_ONLY else 1.05
MED_R = 1.02 if CT_ONLY else 1.005


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def create_empty(name: str, location=(0.0, 0.0, 0.0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.2
    obj.location = location
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def set_smooth_shading(obj, auto_smooth_deg: float = 38.0):
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(auto_smooth_deg)
    mesh.update()


def add_mesh_object(name: str, bm: bmesh.types.BMesh, material=None, parent=None,
                    location=(0, 0, 0), rotation=(0, 0, 0), smooth_deg: float = 38.0):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    if material:
        obj.data.materials.append(material)
    set_smooth_shading(obj, smooth_deg)
    return obj


def add_bevel(obj, width=0.008, segments=3, angle_deg=30.0):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_deg)
    return mod


def create_box(name, size, location=(0, 0, 0), rotation=(0, 0, 0), material=None,
               parent=None, bevel_width=0.006, bevel_segments=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    obj = add_mesh_object(name, bm, material, parent, location, rotation)
    if bevel_width > 0:
        add_bevel(obj, width=bevel_width, segments=bevel_segments)
    return obj


def create_rounded_stadium_prism(name, width, length, height, corner_r, location=(0, 0, 0),
                                 material=None, parent=None, bevel_z=0.006, segs_corner=12):
    bm = bmesh.new()
    hx = max(0.001, width / 2.0 - corner_r)
    hy = max(0.001, length / 2.0 - corner_r)
    hz = height / 2.0

    pts_2d = []
    corners = [
        (hx, hy, 0.0),
        (-hx, hy, math.pi * 0.5),
        (-hx, -hy, math.pi),
        (hx, -hy, math.pi * 1.5),
    ]
    for cx, cy, a0 in corners:
        for s in range(segs_corner):
            ang = a0 + (math.pi * 0.5) * (s / segs_corner)
            pts_2d.append((cx + corner_r * math.cos(ang), cy + corner_r * math.sin(ang)))

    n = len(pts_2d)
    bz = min(bevel_z, hz * 0.35)
    z_levels = [(-hz, 0.96), (-hz + bz, 1.0), (hz - bz, 1.0), (hz, 0.96)] if bz > 0.0005 else [(-hz, 1.0), (hz, 1.0)]

    rings = []
    for zv, shrink in z_levels:
        ring = []
        for px, py in pts_2d:
            if shrink < 1.0:
                dx = px - max(-hx, min(hx, px))
                dy = py - max(-hy, min(hy, py))
                dlen = math.hypot(dx, dy)
                if dlen > 1e-6:
                    px -= (dx / dlen) * (bz * 0.75)
                    py -= (dy / dlen) * (bz * 0.75)
            ring.append(bm.verts.new((px, py, zv)))
        rings.append(ring)

    for r_idx in range(len(rings) - 1):
        for i in range(n):
            ni = (i + 1) % n
            bm.faces.new((rings[r_idx][i], rings[r_idx][ni], rings[r_idx + 1][ni], rings[r_idx + 1][i]))

    c_bot = bm.verts.new((0.0, 0.0, -hz))
    c_top = bm.verts.new((0.0, 0.0, hz))
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((rings[0][ni], rings[0][i], c_bot))
        bm.faces.new((rings[-1][i], rings[-1][ni], c_top))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return add_mesh_object(name, bm, material, parent, location, smooth_deg=42.0)


def create_cylinder(name, radius, depth, segments=28, location=(0, 0, 0), rotation=(0, 0, 0),
                    material=None, parent=None, bevel_width=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments,
                          radius1=radius, radius2=radius, depth=depth)
    obj = add_mesh_object(name, bm, material, parent, location, rotation)
    if bevel_width > 0:
        add_bevel(obj, width=bevel_width, segments=2)
    return obj


def set_bsdf_input(bsdf, names, value):
    for n in (names if isinstance(names, (list, tuple)) else [names]):
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


def make_material(name: str, base_color=(0.968, 0.972, 0.980, 1.0), metallic=0.0,
                  roughness=0.20, coat=0.0, coat_roughness=0.09, emission_color=None,
                  emission_strength=0.0, albedo_tex=None, alpha_mask=False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    if alpha_mask:
        mat.blend_method = "CLIP"
        mat.alpha_threshold = 0.22
        mat.use_backface_culling = True

    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (100, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    set_bsdf_input(bsdf, "Base Color", base_color)
    set_bsdf_input(bsdf, "Metallic", metallic)
    set_bsdf_input(bsdf, "Roughness", roughness)
    set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], coat)
    set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], coat_roughness)

    if emission_color is not None and emission_strength > 0:
        set_bsdf_input(bsdf, ["Emission Color", "Emission"], emission_color)
        set_bsdf_input(bsdf, "Emission Strength", emission_strength)

    if albedo_tex:
        tex_path = os.path.join(TEX_DIR, albedo_tex)
        if os.path.exists(tex_path):
            img = bpy.data.images.load(tex_path, check_existing=True)
            img.pack()
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = img
            tex.location = (-320, 160)
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            if alpha_mask:
                nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            if emission_strength > 0 and emission_color is None:
                em_inp = bsdf.inputs.get("Emission Color") or bsdf.inputs.get("Emission")
                if em_inp:
                    nt.links.new(tex.outputs["Color"], em_inp)
                set_bsdf_input(bsdf, "Emission Strength", emission_strength)
    return mat


def build_materials():
    return {
        # Exact match to uMR Omega ceramic-white satin polycarbonate & MacBook anodized aluminum!
        "shell": make_material("Mat_MRI_Shell", (0.968, 0.972, 0.980, 1.0), 0.01, 0.20, coat=0.42, coat_roughness=0.09),
        "bore": make_material("Mat_MRI_Bore", (0.955, 0.962, 0.972, 1.0), 0.0, 0.46),
        "silver": make_material("Mat_MRI_Anodized_Silver", (0.80, 0.82, 0.85, 1.0), 0.86, 0.24),
        "seam": make_material("Mat_MRI_Seam_Reveal", (0.56, 0.59, 0.64, 1.0), 0.35, 0.38),
        "obsidian": make_material("Mat_MRI_Obsidian_Glass", (0.03, 0.038, 0.052, 1.0), 0.10, 0.06, coat=1.0, coat_roughness=0.02),
        "screen": make_material("Mat_MRI_Screen", (1.0, 1.0, 1.0, 1.0), 0.05, 0.05, coat=1.0, coat_roughness=0.02,
                                albedo_tex="uexplorer_touchscreen_ui.jpg", emission_strength=0.95),
        "decal": make_material("Mat_UIH_Brand_Decal", (0.45, 0.48, 0.53, 1.0), 0.65, 0.28,
                               albedo_tex="uih_uexplorer_decal.png", alpha_mask=True),
        "halo": make_material("Mat_MRI_Halo", (0.72, 0.93, 1.0, 1.0), 0.0, 0.10,
                              emission_color=(0.42, 0.86, 1.0, 1.0), emission_strength=2.8),
        "starlight": make_material("Mat_MRI_Starlight_Canopy", (1.0, 1.0, 1.0, 1.0), 0.0, 0.25,
                                   albedo_tex="starlight_canopy.jpg", emission_strength=0.65),
        "carbon": make_material("Mat_Carbon_Fiber_Pallet", (0.08, 0.10, 0.13, 1.0), 0.24, 0.24, coat=0.65, coat_roughness=0.06),
        "mattress": make_material("Mat_MRI_Mattress", (0.30, 0.33, 0.38, 1.0), 0.0, 0.58),
        "estop": make_material("Mat_MRI_EStop_Red", (0.82, 0.12, 0.14, 1.0), 0.05, 0.25),
        "rotor_alu": make_material("Mat_CT_SlipRing_Alloy", (0.74, 0.78, 0.83, 1.0), 0.90, 0.22),
        "copper": make_material("Mat_CT_XRay_Copper", (0.85, 0.46, 0.18, 1.0), 0.94, 0.20),
        "gold_lyso": make_material("Mat_Detector_LYSO_Gold", (0.88, 0.70, 0.26, 1.0), 0.88, 0.24),
        "sipm_teal": make_material("Mat_SiPM_Digital_Readout", (0.08, 0.48, 0.62, 1.0), 0.56, 0.26),
        "hv_dark": make_material("Mat_CT_HV_Generator", (0.18, 0.23, 0.30, 1.0), 0.65, 0.30),
    }


def add_decal_quad(name, width, height, uv_rect, location, rotation, material, parent):
    bm = bmesh.new()
    hw, hh = width / 2.0, height / 2.0
    v0 = bm.verts.new((-hw, 0.0, -hh))
    v1 = bm.verts.new((hw, 0.0, -hh))
    v2 = bm.verts.new((hw, 0.0, hh))
    v3 = bm.verts.new((-hw, 0.0, hh))
    f = bm.faces.new((v0, v1, v2, v3))
    uv_l = bm.loops.layers.uv.new("UVMap")
    u0, v_bot, u1, v_top = uv_rect
    for lp, uv in zip(f.loops, [(u0, v_bot), (u1, v_bot), (u1, v_top), (u0, v_top)]):
        lp[uv_l].uv = uv
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return add_mesh_object(name, bm, material, parent, location, rotation, smooth_deg=20.0)


def sample_p_arch_perimeter(x_left=-1.24, z_bot=0.024):
    pts = []
    z_top = BORE_Z + CAB_R
    x_right_foot = 0.80
    r_tl = 0.052
    for i in range(12):
        t = i / 12.0
        pts.append((-0.02 + (x_left + r_tl + 0.02) * t, z_top))
    for i in range(9):
        ang = math.pi * 0.5 + (math.pi * 0.5) * (i / 8.0)
        pts.append((x_left + r_tl + r_tl * math.cos(ang), (z_top - r_tl) + r_tl * math.sin(ang)))
    r_bl = 0.018
    for i in range(1, 15):
        t = i / 14.0
        pts.append((x_left, (z_top - r_tl) * (1 - t) + (z_bot + r_bl) * t))
    for i in range(1, 6):
        ang = math.pi + (math.pi * 0.5) * (i / 5.0)
        pts.append((x_left + r_bl + r_bl * math.cos(ang), (z_bot + r_bl) + r_bl * math.sin(ang)))
    r_br = 0.018
    for i in range(1, 14):
        t = i / 13.0
        pts.append(((x_left + r_bl) * (1 - t) + (x_right_foot - r_br) * t, z_bot))
    for i in range(1, 6):
        ang = math.pi * 1.5 + (math.pi * 0.5) * (i / 5.0)
        pts.append(((x_right_foot - r_br) + r_br * math.cos(ang), (z_bot + r_br) + r_br * math.sin(ang)))
    theta_join = -math.acos(x_right_foot / CAB_R)
    z_join = BORE_Z + CAB_R * math.sin(theta_join)
    for i in range(1, 7):
        t = i / 6.0
        pts.append((x_right_foot, (z_bot + r_br) * (1 - t) + z_join * t))
    arc_steps = 38
    for i in range(1, arc_steps):
        t = i / arc_steps
        th = theta_join + (math.pi * 0.5 - theta_join) * t
        pts.append((CAB_R * math.cos(th), BORE_Z + CAB_R * math.sin(th)))
    return pts


def build_lofted_cabinet(name, y_front, y_rear, inner_r, mat, parent, seam_ys=()):
    """
    Lofts the signature UIH P-Arch cabinet with 5-station G2 smooth front/rear bevels
    (matching `uMR Omega`) and crisp 3mm architectural side-panel reveal seams!
    """
    pts_outer = sample_p_arch_perimeter()
    n = len(pts_outer)
    pts_inner = [
        (inner_r * math.cos(math.atan2(pz - BORE_Z, px)),
         BORE_Z + inner_r * math.sin(math.atan2(pz - BORE_Z, px)))
        for px, pz in pts_outer
    ]

    stations = [
        (0.0,  y_rear - 0.08, 0.0),
        (0.0,  y_front + 0.08, 0.0),
        (0.36, y_front, 0.0),
        (0.85, y_front, 0.0),
        # 5-step smooth rounded front cabinet edge (R = 45mm, identical to uMR Omega!)
        (1.0,  y_front,         -0.042),
        (1.0,  y_front + 0.007, -0.022),
        (1.0,  y_front + 0.022, -0.008),
        (1.0,  y_front + 0.045,  0.000),
    ]

    for sy in sorted(seam_ys):
        if (y_front + 0.08) < sy < (y_rear - 0.08):
            stations.extend([
                (1.0, sy - 0.004,  0.000),
                (1.0, sy,         -0.0032),
                (1.0, sy + 0.004,  0.000),
            ])

    stations.extend([
        # 5-step smooth rounded rear cabinet edge (R = 45mm)
        (1.0,  y_rear - 0.045,  0.000),
        (1.0,  y_rear - 0.022, -0.008),
        (1.0,  y_rear - 0.007, -0.022),
        (1.0,  y_rear,         -0.042),
        (0.85, y_rear, 0.0),
        (0.36, y_rear, 0.0),
    ])

    bm = bmesh.new()
    rings = []
    for t_out, y_val, inset in stations:
        ring = []
        for i in range(n):
            ox, oz = pts_outer[i]
            ix, iz = pts_inner[i]
            if t_out < 1.0:
                x = ix + (ox - ix) * t_out
                z = iz + (oz - iz) * t_out
            else:
                x, z = ox, oz
                if inset != 0.0:
                    dx, dz = ox, oz - BORE_Z
                    dl = max(1e-5, math.hypot(dx, dz))
                    x += (dx / dl) * inset
                    z += (dz / dl) * inset
            ring.append(bm.verts.new((x, y_val, z)))
        rings.append(ring)

    nr = len(rings)
    for r_i in range(nr):
        nr_i = (r_i + 1) % nr
        for i in range(n):
            ni = (i + 1) % n
            bm.faces.new((rings[r_i][i], rings[r_i][ni], rings[nr_i][ni], rings[nr_i][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return add_mesh_object(name, bm, mat, parent, smooth_deg=38.0)


def add_panel_hairline_rect(prefix, x_wall, y_center, z_center, span_y, span_z, mat, parent, on_front=False):
    """Adds subtle 2.5mm flush service access door seam lines & brushed cam-locks like uMR Omega."""
    lt = 0.0025
    if on_front:
        # Placed on -Y front cabinet wall (x_wall = door center X, y_center = wall Y)
        for dtag, sx, sz, dx, dz in (
            ("Top",    span_y, lt, 0.0,  span_z / 2),
            ("Bottom", span_y, lt, 0.0, -span_z / 2),
            ("Left",   lt, span_z, -span_y / 2, 0.0),
            ("Right",  lt, span_z,  span_y / 2, 0.0),
        ):
            create_box(f"{prefix}_{dtag}", (sx, 0.002, sz), (x_wall + dx, y_center, z_center + dz),
                       material=mat, parent=parent, bevel_width=0.0)
        create_cylinder(f"{prefix}_Keyhole", 0.0045, 0.003, 16,
                        (x_wall - span_y / 2 + 0.024, y_center - 0.0003, z_center + span_z / 2 - 0.024),
                        (math.pi / 2, 0, 0), mat, parent)
    else:
        # Placed on -X left vertical architectural wall
        for dtag, sy, sz, dy, dz in (
            ("Top",    span_y, lt, 0.0,  span_z / 2),
            ("Bottom", span_y, lt, 0.0, -span_z / 2),
            ("Front",  lt, span_z, -span_y / 2, 0.0),
            ("Rear",   lt, span_z,  span_y / 2, 0.0),
        ):
            create_box(f"{prefix}_{dtag}", (0.002, sy, sz), (x_wall, y_center + dy, z_center + dz),
                       material=mat, parent=parent, bevel_width=0.0)


def create_annular_ring(name, r_in, r_out, y0, y1, mat, parent, z_center=BORE_Z, segs=64, th0=0.0, th1=2 * math.pi):
    bm = bmesh.new()
    full = abs((th1 - th0) - 2 * math.pi) < 1e-4
    cnt = segs if full else segs + 1
    prof = [(r_in, y0), (r_in, y1), (r_out, y1), (r_out, y0)]
    loops = []
    for rad, yv in prof:
        lp = []
        for i in range(cnt):
            th = th0 + (th1 - th0) * (i / segs)
            lp.append(bm.verts.new((rad * math.cos(th), yv, z_center + rad * math.sin(th))))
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
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return add_mesh_object(name, bm, mat, parent, smooth_deg=48.0)


def build_sculpted_medallion_and_screens(
    parent, screens_parent, mats, y_cab_face: float, protrude: float,
    face_front: bool, collar_name: str, face_name: str, seam_name: str, screen_prefix: str
):
    """
    Builds the exact `uMR Omega` 6-point chamfered anodized-silver collar, gently crowned
    satin-white medallion face, inner hairline seam, and 3D crowned obsidian-glass OLED screens!
    `protrude > 0` is magnitude; direction `dir_y = -1` for Front (-Y), `+1` for Rear (+Y).
    """
    dir_y = -1.0 if face_front else 1.0
    ang_start = math.radians(-68.0) if face_front else 0.0
    ang_end = math.radians(248.0) if face_front else 2.0 * math.pi
    open_bottom = face_front
    arc_segs = 96

    r_ring_out = MED_R + 0.018
    r_ring_in = MED_R - 0.014
    # 1. 6-Point Precision-Chamfered 360° Silver-Aluminum Collar
    bm_ring = bmesh.new()
    ring_prof = [
        (r_ring_out,         y_cab_face - dir_y * 0.004),
        (r_ring_out,         y_cab_face + dir_y * (protrude - 0.012)),
        (r_ring_out - 0.005, y_cab_face + dir_y * protrude),
        (r_ring_in + 0.005,  y_cab_face + dir_y * (protrude + 0.002)),
        (r_ring_in,          y_cab_face + dir_y * (protrude - 0.004)),
        (r_ring_in,          y_cab_face - dir_y * 0.004),
    ]
    p_loops = []
    for rp, yp in ring_prof:
        lp = [bm_ring.verts.new((rp * math.cos(2.0 * math.pi * i / arc_segs), yp,
                                 BORE_Z + rp * math.sin(2.0 * math.pi * i / arc_segs)))
              for i in range(arc_segs)]
        p_loops.append(lp)
    for k in range(len(p_loops) - 1):
        for i in range(arc_segs):
            ni = (i + 1) % arc_segs
            verts = (p_loops[k][i], p_loops[k][ni], p_loops[k + 1][ni], p_loops[k + 1][i])
            bm_ring.faces.new(verts if face_front else tuple(reversed(verts)))
    bmesh.ops.recalc_face_normals(bm_ring, faces=bm_ring.faces)
    add_mesh_object(collar_name, bm_ring, mats["silver"], parent, smooth_deg=48.0)

    # 2. Gently Crowned Satin-White Protruding Medallion Face
    r_med_in = BORE_R + 0.195  # ~0.575m for uEXPLORER, ~0.605m for uCT 960+
    r_med_out = r_ring_in + 0.001
    crown_peak = protrude + 0.009
    bm_med = bmesh.new()
    med_prof = [
        (r_med_in,         y_cab_face + dir_y * (protrude - 0.008)),
        (r_med_in + 0.004, y_cab_face + dir_y * (protrude + 0.004)),
        (r_med_in + 0.12,  y_cab_face + dir_y * crown_peak),
        (r_med_out - 0.14, y_cab_face + dir_y * (crown_peak - 0.002)),
        (r_med_out,        y_cab_face + dir_y * protrude),
        (r_med_out,        y_cab_face),
    ]
    cnt = arc_segs + 1 if open_bottom else arc_segs
    m_loops = []
    for rp, yp in med_prof:
        lp = []
        for i in range(cnt):
            th = ang_start + (ang_end - ang_start) * (i / arc_segs)
            lp.append(bm_med.verts.new((rp * math.cos(th), yp, BORE_Z + rp * math.sin(th))))
        m_loops.append(lp)
    for k in range(len(m_loops) - 1):
        for i in range(arc_segs):
            ni = i + 1 if open_bottom else (i + 1) % arc_segs
            verts = (m_loops[k][i], m_loops[k][ni], m_loops[k + 1][ni], m_loops[k + 1][i])
            bm_med.faces.new(verts if face_front else tuple(reversed(verts)))
    if open_bottom:
        for end_idx, rev in ((0, False), (arc_segs, True)):
            end_verts = [m_loops[k][end_idx] for k in range(len(m_loops))]
            if rev:
                end_verts.reverse()
            bm_med.faces.new(end_verts)
    bmesh.ops.recalc_face_normals(bm_med, faces=bm_med.faces)
    add_mesh_object(face_name, bm_med, mats["shell"], parent, smooth_deg=45.0)

    # 3. Hairline Inner Seam Ring between Medallion & Bore Trumpet
    bm_seam = bmesh.new()
    y_seam = y_cab_face + dir_y * (protrude - 0.001)
    s0, s1 = [], []
    for i in range(cnt):
        th = ang_start + (ang_end - ang_start) * (i / arc_segs)
        s0.append(bm_seam.verts.new(((r_med_in - 0.003) * math.cos(th), y_seam, BORE_Z + (r_med_in - 0.003) * math.sin(th))))
        s1.append(bm_seam.verts.new(((r_med_in + 0.001) * math.cos(th), y_seam, BORE_Z + (r_med_in + 0.001) * math.sin(th))))
    for i in range(arc_segs):
        ni = i + 1 if open_bottom else (i + 1) % arc_segs
        verts = (s0[i], s0[ni], s1[ni], s1[i])
        bm_seam.faces.new(verts if face_front else tuple(reversed(verts)))
    bmesh.ops.recalc_face_normals(bm_seam, faces=bm_seam.faces)
    add_mesh_object(seam_name, bm_seam, mats["seam"], parent, smooth_deg=45.0)

    # 4. Dual FLUSH 3D Crowned Curved-Trapezoid Obsidian-Glass OLED Touchscreens (9 & 3 o'clock)
    z_scr_bot, z_scr_top = 1.150, 1.385
    r_scr_in = r_med_in + 0.006
    r_scr_out = r_med_out - 0.007

    for side, sname in ((-1, "Left"), (1, "Right")):
        bm_scr = bmesh.new()
        rows_v, cols_u = 12, 16
        grid = []
        dz_mid = 0.5 * (z_scr_bot + z_scr_top) - BORE_Z
        xc_in = side * math.sqrt(r_scr_in ** 2 - dz_mid ** 2)
        xc_out = side * math.sqrt(r_scr_out ** 2 - dz_mid ** 2)
        x_mid = 0.5 * (xc_in + xc_out)

        for iv in range(rows_v + 1):
            v = iv / rows_v
            z = z_scr_bot + v * (z_scr_top - z_scr_bot)
            dz = z - BORE_Z
            x_a = side * math.sqrt(r_scr_out ** 2 - dz ** 2)
            x_b = side * math.sqrt(r_scr_in ** 2 - dz ** 2)
            x_left, x_right = (x_a, x_b) if x_a < x_b else (x_b, x_a)
            row = []
            for iu in range(cols_u + 1):
                u = iu / cols_u
                x = x_left + u * (x_right - x_left)
                r_cur = math.hypot(x, dz)
                t_r = (r_cur - r_med_in) / max(1e-4, r_med_out - r_med_in)
                crown_y = (crown_peak + 0.0015) - 0.008 * ((t_r - 0.45) ** 2)
                y_surf = y_cab_face + dir_y * crown_y
                u_uv = max(0.01, min(0.99, 0.5 + (x - x_mid) / 0.42))
                if not face_front:
                    u_uv = 1.0 - u_uv
                row.append((bm_scr.verts.new((x, y_surf, z)), u_uv, v))
            grid.append(row)

        uv_l = bm_scr.loops.layers.uv.new("UVMap")
        for iv in range(rows_v):
            for iu in range(cols_u):
                p0, u0, v0 = grid[iv][iu]
                p1, u1, v1 = grid[iv][iu + 1]
                p2, u2, v2 = grid[iv + 1][iu + 1]
                p3, u3, v3 = grid[iv + 1][iu]
                verts = (p0, p1, p2, p3) if face_front else (p0, p3, p2, p1)
                uvs = [(u0, v0), (u1, v1), (u2, v2), (u3, v3)] if face_front else [(u0, v0), (u3, v3), (u2, v2), (u1, v1)]
                f = bm_scr.faces.new(verts)
                for lp, uv in zip(f.loops, uvs):
                    lp[uv_l].uv = uv

        # 3D recessed obsidian glass perimeter rim (8mm deep, matches uMR Omega!)
        perim = (
            [grid[0][iu][0] for iu in range(cols_u)] +
            [grid[iv][cols_u][0] for iv in range(rows_v)] +
            [grid[rows_v][iu][0] for iu in range(cols_u, 0, -1)] +
            [grid[iv][0][0] for iv in range(rows_v, 0, -1)]
        )
        back_perim = [bm_scr.verts.new((v.co.x, v.co.y - dir_y * 0.008, v.co.z)) for v in perim]
        np_len = len(perim)
        for k in range(np_len):
            nk = (k + 1) % np_len
            rim_v = (perim[nk], perim[k], back_perim[k], back_perim[nk])
            f_rim = bm_scr.faces.new(rim_v if face_front else tuple(reversed(rim_v)))
            for lp in f_rim.loops:
                lp[uv_l].uv = (0.01, 0.01)

        bmesh.ops.recalc_face_normals(bm_scr, faces=bm_scr.faces)
        add_mesh_object(f"{screen_prefix}_{sname}", bm_scr, mats["screen"], screens_parent, smooth_deg=25.0)

    return r_med_in, y_cab_face + dir_y * crown_peak


def add_crescent_halo_arcs(name, y_rim, dir_y, mats, parent):
    """Adds delicate flush dual crescent ice-blue/white LED arc strips inside the bore trumpet."""
    bm_halo = bmesh.new()
    r_h = BORE_R + 0.062
    for a_deg_0, a_deg_1 in ((144, 214), (-34, 36)):
        h_segs = 28
        l0, l1 = [], []
        for i in range(h_segs + 1):
            th = math.radians(a_deg_0 + (a_deg_1 - a_deg_0) * (i / h_segs))
            l0.append(bm_halo.verts.new((r_h * math.cos(th), y_rim, BORE_Z + r_h * math.sin(th))))
            l1.append(bm_halo.verts.new(((r_h + 0.009) * math.cos(th), y_rim + dir_y * 0.007, BORE_Z + (r_h + 0.009) * math.sin(th))))
        for i in range(h_segs):
            f = bm_halo.faces.new((l0[i], l1[i], l1[i + 1], l0[i + 1]))
            if (dir_y < 0 and f.normal.y > 0) or (dir_y > 0 and f.normal.y < 0):
                f.normal_flip()
    return add_mesh_object(name, bm_halo, mats["halo"], parent, smooth_deg=55.0)


def build_bore_section(
    parent, mats, mesh_name: str, r_outer_seam: float,
    y_front_cab: float, front_protrude: float, has_front_trumpet: bool,
    y_rear_cab: float, rear_protrude: float, has_rear_trumpet: bool,
    add_starlight: bool, add_intercoms: bool, trough_tag: str
):
    """
    Builds a sculpted pure-white bore section with smooth Apple-like trumpet flare(s),
    U-shaped lower table trough + cheek walls, 12-o'clock laser slit, crescent halo arcs,
    and optional Starlight ceiling canopy & 3 in-bore intercom grilles.
    """
    bore_grp = create_empty(f"MRI_Bore_{trough_tag}", parent=parent)
    ang_start = math.radians(-62.0)
    ang_end = math.radians(242.0)
    arc_segs = 88

    stations = []
    if has_front_trumpet:
        yf = y_front_cab - front_protrude
        stations.extend([
            (r_outer_seam, y_front_cab),
            (r_outer_seam, yf - 0.002),
            (r_outer_seam - 0.026, yf - 0.004),
            (r_outer_seam - 0.070, yf + 0.010),
            (BORE_R + 0.080, yf + 0.044),
            (BORE_R + 0.040, yf + 0.096),
            (BORE_R + 0.013, yf + 0.165),
            (BORE_R, yf + 0.255),
        ])
    else:
        stations.append((BORE_R, y_front_cab + 0.010))

    if has_rear_trumpet:
        yr = y_rear_cab + rear_protrude
        stations.extend([
            (BORE_R, yr - 0.245),
            (BORE_R + 0.016, yr - 0.155),
            (BORE_R + 0.055, yr - 0.085),
            (r_outer_seam - 0.055, yr - 0.025),
            (r_outer_seam, yr + 0.001),
            (r_outer_seam, y_rear_cab),
        ])
    else:
        stations.append((BORE_R, y_rear_cab))

    bm = bmesh.new()
    f_loops = []
    for rp, yp in stations:
        lp = [bm.verts.new((rp * math.cos(ang_start + (ang_end - ang_start) * (i / arc_segs)),
                            yp,
                            BORE_Z + rp * math.sin(ang_start + (ang_end - ang_start) * (i / arc_segs))))
              for i in range(arc_segs + 1)]
        f_loops.append(lp)

    for k in range(len(f_loops) - 1):
        for i in range(arc_segs):
            bm.faces.new((f_loops[k][i], f_loops[k + 1][i], f_loops[k + 1][i + 1], f_loops[k][i + 1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    y_mid_lo = (y_front_cab - front_protrude + 0.22) if has_front_trumpet else (y_front_cab + 0.02)
    y_mid_hi = (y_rear_cab + rear_protrude - 0.22) if has_rear_trumpet else (y_rear_cab - 0.02)
    for f in bm.faces:
        c = f.calc_center_median()
        if y_mid_lo < c.y < y_mid_hi:
            if f.normal.x * c.x + f.normal.z * (c.z - BORE_Z) > 0:
                f.normal_flip()
        elif has_front_trumpet and c.y <= y_mid_lo:
            if f.normal.y > 0 and abs(c.y - y_front_cab) > 0.02:
                f.normal_flip()
        elif has_rear_trumpet and c.y >= y_mid_hi:
            if f.normal.y < 0 and abs(c.y - y_rear_cab) > 0.02:
                f.normal_flip()
    add_mesh_object(mesh_name, bm, mats["bore"], bore_grp, smooth_deg=55.0)

    # Lower Pure-White Bore U-Trough Bed & Cheek Walls (seamless match to uMR Omega!)
    y_trough_0 = (y_front_cab - front_protrude + 0.03) if has_front_trumpet else (y_front_cab + 0.012)
    y_trough_1 = (y_rear_cab + rear_protrude - 0.03) if has_rear_trumpet else (y_rear_cab - 0.005)
    trough_len = max(0.20, y_trough_1 - y_trough_0)
    trough_cy = 0.5 * (y_trough_0 + y_trough_1)
    trough_z = 0.752
    cheek_x = BORE_R * math.cos(math.radians(-60.0)) + 0.145

    create_rounded_stadium_prism(
        f"Bore_Lower_U_Trough_{trough_tag}", 2.0 * cheek_x, trough_len, 0.052, 0.026,
        location=(0, trough_cy, trough_z), material=mats["shell"], parent=bore_grp, bevel_z=0.005
    )
    for side, sname in ((-1, "Left"), (1, "Right")):
        create_box(
            f"Bore_Trough_Cheek_{trough_tag}_{sname}", (0.044, trough_len - 0.02, 0.165),
            location=(side * cheek_x, trough_cy, trough_z + 0.072),
            material=mats["shell"], parent=bore_grp, bevel_width=0.010
        )

    if has_front_trumpet:
        yf = y_front_cab - front_protrude
        add_crescent_halo_arcs("Bore_Halo_Light", yf + 0.068, -1.0, mats, bore_grp)
        create_box(
            "Bore_Flush_Laser_Slit", (0.14, 0.012, 0.006),
            location=(0.0, yf + 0.030, BORE_Z + BORE_R + 0.105),
            rotation=(math.radians(24), 0, 0), material=mats["seam"], parent=bore_grp, bevel_width=0.001
        )

    if has_rear_trumpet:
        yr = y_rear_cab + rear_protrude
        add_crescent_halo_arcs("Bore_Halo_Light_Rear", yr - 0.062, 1.0, mats, bore_grp)

    if not has_front_trumpet:
        # CNC Anodized-Silver Bore Collar at the 55cm PET front separation face!
        create_annular_ring("Bore_PET_Front_Collar", BORE_R - 0.001, BORE_R + 0.005,
                            y_front_cab + 0.003, y_front_cab + 0.016, mats["silver"], bore_grp, segs=64)

    if add_starlight:
        bm_star = bmesh.new()
        s_arc, s_y = 24, 8
        r_star = BORE_R - 0.003
        sa0, sa1 = math.radians(48), math.radians(132)
        sy0 = y_trough_0 + 0.18
        sy1 = y_trough_1 - 0.18
        sgrid = []
        for iy in range(s_y + 1):
            v = iy / s_y
            yp = sy0 + (sy1 - sy0) * v
            row = [(bm_star.verts.new((r_star * math.cos(sa0 + (sa1 - sa0) * (ia / s_arc)), yp,
                                       BORE_Z + r_star * math.sin(sa0 + (sa1 - sa0) * (ia / s_arc)))), ia / s_arc, v)
                   for ia in range(s_arc + 1)]
            sgrid.append(row)
        uv_s = bm_star.loops.layers.uv.new("UVMap")
        for iy in range(s_y):
            for ia in range(s_arc):
                p0, u0, v0 = sgrid[iy][ia]
                p1, u1, v1 = sgrid[iy][ia + 1]
                p2, u2, v2 = sgrid[iy + 1][ia + 1]
                p3, u3, v3 = sgrid[iy + 1][ia]
                f = bm_star.faces.new((p0, p3, p2, p1))
                for lp, uv in zip(f.loops, [(u0, v0), (u3, v3), (u2, v2), (u1, v1)]):
                    lp[uv_s].uv = uv
        add_mesh_object("Bore_Starlight_Canopy", bm_star, mats["starlight"], bore_grp, smooth_deg=60.0)

    if add_intercoms:
        # 3 In-Bore Intercom Micro-Grilles along the 194cm Total-Body PET tunnel
        for idx, iy in enumerate((-0.12, 0.56, 1.24)):
            for side in (-1, 1):
                th = math.radians(152 if side < 0 else 28)
                ix = (BORE_R - 0.002) * math.cos(th)
                iz = BORE_Z + (BORE_R - 0.002) * math.sin(th)
                create_rounded_stadium_prism(
                    f"Bore_Intercom_{idx+1}_{'L' if side < 0 else 'R'}", 0.006, 0.095, 0.026, 0.004,
                    location=(ix, iy, iz), material=mats["silver"], parent=bore_grp, bevel_z=0.001, segs_corner=4
                )


def build_scene():
    reset_scene()
    mats = build_materials()
    root = create_empty("UCT_Root" if CT_ONLY else "UEXPLORER_Root")

    # ==========================================================================
    # 1. FRONT 160-SLICE / 640-SLICE CT GANTRY UNIT (`Gantry_CT_Front_Unit`)
    # ==========================================================================
    ct_unit = create_empty("Gantry_CT_Front_Unit", parent=root)
    y_ct_front = -0.48 if CT_ONLY else -1.38
    y_ct_rear = 0.48 if CT_ONLY else -0.54
    y_ct_mid = 0.5 * (y_ct_front + y_ct_rear)
    cab_name = "Gantry_Shell_Main" if CT_ONLY else "CT_Shell_Main"

    build_lofted_cabinet(cab_name, y_ct_front, y_ct_rear, 0.54, mats["shell"], ct_unit, seam_ys=(y_ct_mid,))

    # Brushed Anodized Silver Floor Base Trim
    create_rounded_stadium_prism(
        "CT_Silver_Floor_Base", 2.04, y_ct_rear - y_ct_front - 0.015, 0.024, 0.048,
        location=(-0.22, y_ct_mid, 0.012), material=mats["silver"], parent=ct_unit, bevel_z=0.003
    )
    if CT_ONLY:
        # Top silver reveal + compact top chiller shroud on standalone uCT 960+
        create_rounded_stadium_prism(
            "Gantry_Top_Silver_Reveal", 1.18, 0.84, 0.016, 0.048,
            location=(-0.62, 0.0, BORE_Z + CAB_R + 0.008), material=mats["silver"], parent=ct_unit, bevel_z=0.002
        )

    # Flush Lower-Left Front Service Access Door Hairline & Keyhole (matches uMR Omega!)
    add_panel_hairline_rect("CT_Front_ServiceDoor", -1.02, y_ct_front - 0.0015, 0.165, 0.30, 0.20,
                            mats["seam"], ct_unit, on_front=True)
    # Left-wall CT side inspection panel hairline
    add_panel_hairline_rect("CT_Left_ServicePanel", -1.2415, y_ct_mid, 1.08,
                            (y_ct_rear - y_ct_front) * 0.58, 1.48, mats["seam"], ct_unit, on_front=False)

    # Sculpted Front Medallion + 6-Point Silver Collar + Inner Seam + Dual 3D Crowned OLED Consoles
    ts_grp = create_empty("Gantry_Touch_Screen", parent=ct_unit)
    r_med_in, y_front_peak = build_sculpted_medallion_and_screens(
        ct_unit, ts_grp, mats, y_cab_face=y_ct_front, protrude=0.092, face_front=True,
        collar_name="Medallion_Silver_Collar", face_name="Medallion_White_Face",
        seam_name="Medallion_Inner_Seam", screen_prefix="Touchscreen_Flush"
    )

    # High-DPI Lossless Alpha-Masked Metallic Brand Decals
    add_decal_quad("Decal_Front_UnitedImaging", 0.35, 0.114, (0.160, 0.710, 0.520, 0.950),
                   (0.01, y_front_peak - 0.0050, 1.855), (0, 0, 0), mats["decal"], ct_unit)
    wing_uv = (0.049, 0.297, 0.381, 0.434) if CT_ONLY else (0.049, 0.492, 0.459, 0.629)
    wing_w = 0.28 if CT_ONLY else 0.34
    add_decal_quad("Decal_Wing_ModelName", wing_w, 0.064, wing_uv,
                   (-0.91, y_ct_front - 0.0025, 1.92), (0, 0, 0), mats["decal"], ct_unit)
    cheek_uv = (0.430, 0.092, 0.674, 0.228) if CT_ONLY else (0.049, 0.092, 0.381, 0.228)
    cheek_w = 0.19 if CT_ONLY else 0.245
    add_decal_quad("Decal_Cheek_uAI", cheek_w, 0.048, cheek_uv,
                   (0.76, y_front_peak - 0.0055, 1.03), (0, 0, 0), mats["decal"], ct_unit)

    if CT_ONLY:
        add_decal_quad("Decal_LeftWall_UShield", 0.150, 0.210, (0.742, 0.375, 0.918, 0.824),
                       (-1.2418, 0.0, 1.24), (0, 0, -math.pi / 2), mats["decal"], ct_unit)

    # Internal Rotating CT Slip-Ring + X-Ray Tube + HV Tank + Curved Z-Detector Arc
    y_rotor = 0.0 if CT_ONLY else -0.96
    rotor_parent = create_empty("MRI_Internal_Cryostat", parent=ct_unit) if CT_ONLY else ct_unit
    rotor = create_empty("CT_Internal_Rotor", location=(0, y_rotor, BORE_Z), parent=rotor_parent)
    create_annular_ring("CT_SlipRing_Drum", 0.59, 0.68, -0.22, 0.22, mats["rotor_alu"], rotor, z_center=0.0, segs=64)
    create_cylinder("CT_XRay_Tube_Assembly", 0.118, 0.44, 24, (0, 0, 0.77), (0, math.pi / 2, 0), mats["copper"], rotor, 0.012)
    create_rounded_stadium_prism("CT_HV_Generator_Tank", 0.30, 0.34, 0.22, 0.03, (0.68, 0, -0.32), mats["hv_dark"], rotor)
    create_rounded_stadium_prism("CT_Tube_HeatExchanger", 0.28, 0.32, 0.20, 0.03, (-0.68, 0, -0.32), mats["hv_dark"], rotor)
    det_name = "CT_ZDetector_WideArc_320Row" if CT_ONLY else "CT_ZDetector_Arc_80Row"
    create_annular_ring(det_name, 0.53, 0.585, -0.18, 0.18, mats["gold_lyso"], rotor, z_center=0.0,
                        segs=36, th0=math.radians(-142), th1=math.radians(-38))

    if CT_ONLY:
        build_bore_section(
            ct_unit, mats, mesh_name="Bore_Lining", r_outer_seam=r_med_in,
            y_front_cab=y_ct_front, front_protrude=0.092, has_front_trumpet=True,
            y_rear_cab=y_ct_rear, rear_protrude=0.038, has_rear_trumpet=True,
            add_starlight=True, add_intercoms=False, trough_tag="CT"
        )
    else:
        # Front CT Bore Trumpet moves WITH `Gantry_CT_Front_Unit` when separated 55cm!
        build_bore_section(
            ct_unit, mats, mesh_name="Bore_Lining_CT", r_outer_seam=r_med_in,
            y_front_cab=y_ct_front, front_protrude=0.092, has_front_trumpet=True,
            y_rear_cab=y_ct_rear, rear_protrude=0.0, has_rear_trumpet=False,
            add_starlight=False, add_intercoms=False, trough_tag="CT"
        )
        # Machined rear CT bore seal ring & linear rail bearing carriages facing the 55cm separation gap
        create_annular_ring("CT_Rear_Bore_Collar", BORE_R - 0.001, BORE_R + 0.018,
                            y_ct_rear - 0.012, y_ct_rear + 0.002, mats["silver"], ct_unit, segs=64)
        for rx, tag in ((-0.68, "Left"), (0.52, "Right")):
            create_rounded_stadium_prism(
                f"CT_Rail_Carriage_{tag}", 0.076, 0.28, 0.030, 0.008,
                location=(rx, y_ct_mid, 0.022), material=mats["hv_dark"], parent=ct_unit, bevel_z=0.003
            )

        # ======================================================================
        # 2. REAR 194CM 8-RING TOTAL-BODY PET GANTRY UNIT (`Gantry_PET_Rear_Unit`)
        # ======================================================================
        pet_unit = create_empty("Gantry_PET_Rear_Unit", parent=root)
        y_pet_front, y_pet_rear = -0.525, 1.660
        build_lofted_cabinet(
            "Gantry_Shell_Main", y_pet_front, y_pet_rear, 0.52, mats["shell"], pet_unit,
            seam_ys=(0.20, 0.93)
        )
        create_annular_ring("Tandem_Service_Seam_Trim", 0.54, 1.035, -0.541, -0.524, mats["seam"], pet_unit, segs=72)

        # Brushed Anodized-Silver Floor Base, Precision Tandem Linear Guide Rails & Floor Drag Chain
        create_rounded_stadium_prism(
            "PET_Silver_Floor_Base", 2.04, 2.17, 0.024, 0.048,
            location=(-0.22, 0.568, 0.012), material=mats["silver"], parent=pet_unit, bevel_z=0.003
        )
        for rx in (-0.68, 0.52):
            create_rounded_stadium_prism(
                f"PET_Tandem_Rail_{rx:.2f}", 0.056, 2.86, 0.022, 0.008,
                location=(rx, -0.22, 0.014), material=mats["silver"], parent=pet_unit, bevel_z=0.002
            )
            create_box(
                f"PET_Tandem_Groove_{rx:.2f}", (0.014, 2.82, 0.004),
                location=(rx, -0.22, 0.0245), material=mats["seam"], parent=pet_unit, bevel_width=0.0
            )
        create_rounded_stadium_prism(
            "PET_Tandem_DragChain", 0.048, 1.02, 0.020, 0.006,
            location=(-0.56, -0.52, 0.032), material=mats["hv_dark"], parent=pet_unit, bevel_z=0.002
        )

        # Top Silver Waist Reveal + Sculpted Apple-White Constant-Temp Chiller Shroud
        create_rounded_stadium_prism(
            "PET_Top_Silver_Reveal", 1.18, 2.02, 0.018, 0.052,
            location=(-0.63, 0.565, 2.179), material=mats["silver"], parent=pet_unit, bevel_z=0.002
        )
        create_rounded_stadium_prism(
            "Gantry_Top_Cryo_Shroud", 1.06, 1.90, 0.195, 0.088,
            location=(-0.62, 0.565, 2.284), material=mats["shell"], parent=pet_unit, bevel_z=0.018, segs_corner=14
        )
        # Subtle recessed chiller intake micro-louvers along left side of top shroud
        for li in range(5):
            lz = 2.245 + li * 0.018
            create_box(f"PET_Shroud_Louver_{li}", (0.003, 0.68, 0.005),
                       location=(-1.1505, 0.565, lz), material=mats["seam"], parent=pet_unit, bevel_width=0.0)

        # Architectural Left-Wall Double Service Door Hairlines, Cam-Locks & Signature [U] Emblem
        add_panel_hairline_rect("PET_Left_CabinetDoor", -1.2415, 0.565, 1.09, 1.32, 1.72,
                                mats["seam"], pet_unit, on_front=False)
        for lz, ltag in ((1.56, "Upper"), (0.62, "Lower")):
            create_cylinder(f"PET_Left_CamLock_{ltag}", 0.010, 0.006, 18,
                            (-1.240, -0.05, lz), (0, math.pi / 2, 0), mats["silver"], pet_unit)
        add_decal_quad("Decal_LeftWall_UShield", 0.155, 0.218, (0.742, 0.375, 0.918, 0.824),
                       (-1.2420, 0.565, 1.18), (0, 0, -math.pi / 2), mats["decal"], pet_unit)

        # Sculpted Rear Medallion + 6-Point Silver Collar + Panels 3 & 4 of Four OLED Touchscreens
        rear_ts_grp = create_empty("Gantry_Rear_Touch_Screens", parent=pet_unit)
        _, y_rear_peak = build_sculpted_medallion_and_screens(
            pet_unit, rear_ts_grp, mats, y_cab_face=y_pet_rear, protrude=0.042, face_front=False,
            collar_name="Rear_Silver_Collar", face_name="Rear_Medallion_Face",
            seam_name="Rear_Medallion_Inner_Seam", screen_prefix="Touchscreen_Rear"
        )
        add_decal_quad("Decal_Rear_UnitedImaging", 0.32, 0.104, (0.160, 0.710, 0.520, 0.950),
                       (-0.01, y_rear_peak + 0.0022, 1.845), (0, 0, math.pi), mats["decal"], pet_unit)

        # Rear 194cm PET Bore Tunnel + Rear Trumpet + Starlight Canopy + 3 In-Bore Intercoms
        build_bore_section(
            pet_unit, mats, mesh_name="Bore_Lining", r_outer_seam=r_med_in,
            y_front_cab=y_pet_front, front_protrude=0.0, has_front_trumpet=False,
            y_rear_cab=y_pet_rear, rear_protrude=0.042, has_rear_trumpet=True,
            add_starlight=True, add_intercoms=True, trough_tag="PET"
        )

        # Internal 8 PET Detector Rings (192 LYSO + Coaxial SiPM Readout Rings + Axial Spine + Chiller)
        cryo = create_empty("MRI_Internal_Cryostat", parent=pet_unit)
        for r_idx in range(8):
            yc = -0.28 + r_idx * 0.2428
            for m_idx in range(24):
                ang = 2 * math.pi * m_idx / 24
                rm = 0.432
                mod = create_rounded_stadium_prism(
                    f"PET_R{r_idx+1}_M{m_idx+1}", 0.095, 0.226, 0.068, 0.008,
                    location=(rm * math.cos(ang), yc, BORE_Z + rm * math.sin(ang)),
                    material=mats["gold_lyso"], parent=cryo, segs_corner=3
                )
                mod.rotation_euler = (0, ang - math.pi / 2, 0)
            create_annular_ring(f"PET_SiPM_Backplane_Ring_{r_idx+1}", 0.470, 0.494, yc - 0.105, yc + 0.105, mats["sipm_teal"], cryo, segs=48)
            create_annular_ring(f"PET_Cooling_Loop_{r_idx+1}", 0.512, 0.530, yc - 0.016, yc + 0.016, mats["copper"], cryo, segs=48)

        for bi in range(8):
            ang = 2.0 * math.pi * bi / 8 + math.pi / 8
            create_cylinder(
                f"PET_Detector_Spine_{bi+1}", 0.014, 1.94, 12,
                (0.548 * math.cos(ang), 0.57, BORE_Z + 0.548 * math.sin(ang)),
                (math.pi / 2, 0, 0), mats["rotor_alu"], cryo
            )
        create_cylinder("PET_Top_Chiller_Drum", 0.085, 1.35, 24, (-0.58, 0.56, 2.24), (math.pi / 2, 0, 0), mats["copper"], cryo)
        create_cylinder("PET_Top_Chiller_Return", 0.052, 1.35, 20, (-0.76, 0.56, 2.24), (math.pi / 2, 0, 0), mats["sipm_teal"], cryo)
        create_rounded_stadium_prism("PET_Top_Chiller_Manifold", 0.36, 0.28, 0.12, 0.025, (-0.64, -0.18, 2.24), mats["hv_dark"], cryo)

    # ==========================================================================
    # 3. FLAGSHIP UIH FAMILY CANTILEVERED CARBON-FIBER PATIENT TABLE
    # ==========================================================================
    table_root = create_empty("MRI_Patient_Table", parent=root)
    base = create_empty("Table_Base", parent=table_root)
    y_col = -1.80 if CT_ONLY else -2.62

    create_rounded_stadium_prism(
        "Table_Silver_Floor_Plate", 0.65, 1.88, 0.036, 0.068,
        location=(0, y_col + 0.10, 0.018), material=mats["silver"], parent=base, bevel_z=0.005
    )
    bridge_y = 0.5 * ((y_col + 1.04) + (y_ct_front - 0.05))
    bridge_len = max(0.45, (y_ct_front - 0.02) - (y_col + 0.96))
    create_rounded_stadium_prism(
        "Table_Silver_Docking_Bridge", 0.54, bridge_len, 0.026, 0.035,
        location=(0, bridge_y, 0.013), material=mats["silver"], parent=base, bevel_z=0.004
    )
    for side, sname in ((-1, "Left"), (1, "Right")):
        create_box(
            f"Table_Docking_GuideRib_{sname}", (0.022, bridge_len - 0.14, 0.016),
            location=(side * 0.24, bridge_y, 0.030), material=mats["silver"], parent=base, bevel_width=0.004
        )

    # 3-Tier Pure-White Stadium Lift Column + Recessed Silver Shadow Seams
    for tname, tw, tl, th, tz in (
        ("Tier1", 0.52, 1.30, 0.242, 0.156),
        ("Tier2", 0.54, 1.35, 0.236, 0.400),
        ("Tier3", 0.56, 1.40, 0.242, 0.644),
    ):
        create_rounded_stadium_prism(
            f"Table_Column_{tname}", tw, tl, th, 0.078,
            location=(0, y_col, tz), material=mats["shell"], parent=base, bevel_z=0.006
        )
    for sz in (0.280, 0.521):
        create_rounded_stadium_prism(
            f"Table_Column_Reveal_{sz:.2f}", 0.51, 1.28, 0.006, 0.074,
            location=(0, y_col, sz), material=mats["seam"], parent=base, bevel_z=0.0
        )

    # Movable Cantilevered Couch (`Table_Couch_Movable`, exact same origin for HumanCrew alignment!)
    couch = create_empty("Table_Couch_Movable", location=(0, y_col + 0.10, 0.785), parent=table_root)
    pallet_len = 2.24 if CT_ONLY else 2.54

    # Sculpted Pure-White Rear Cantilever Carriage + Side Bolster Rails + Foot-End Grab Loop Handle
    cradle_len = 1.28
    cradle_cy = -0.58
    create_rounded_stadium_prism(
        "Couch_White_Rear_Cradle", 0.63, cradle_len, 0.088, 0.055,
        location=(0, cradle_cy, 0.006), material=mats["shell"], parent=couch, bevel_z=0.016
    )
    for side, sname in ((-1, "Left"), (1, "Right")):
        create_rounded_stadium_prism(
            f"Couch_White_SideRail_{sname}", 0.066, cradle_len - 0.10, 0.030, 0.022,
            location=(side * 0.278, cradle_cy + 0.02, 0.052),
            material=mats["shell"], parent=couch, bevel_z=0.008
        )
        create_cylinder(
            f"Couch_Side_EStop_{sname}", 0.011, 0.012, 18,
            location=(side * 0.314, cradle_cy + 0.46, 0.010),
            rotation=(0, math.pi / 2, 0), material=mats["estop"], parent=couch
        )

    # Integrated Pure-White Foot-End Loop Handle & Obsidian Touch Latch Pocket
    handle_y = cradle_cy - cradle_len / 2 - 0.04
    for side, sname in ((-1, "Left"), (1, "Right")):
        create_rounded_stadium_prism(
            f"Couch_Handle_Arm_{sname}", 0.058, 0.14, 0.054, 0.020,
            location=(side * 0.175, handle_y + 0.03, 0.014),
            material=mats["shell"], parent=couch, bevel_z=0.010
        )
    create_rounded_stadium_prism(
        "Couch_Handle_LoopBar", 0.41, 0.058, 0.046, 0.022,
        location=(0, handle_y - 0.02, 0.018),
        material=mats["shell"], parent=couch, bevel_z=0.012
    )
    create_box(
        "Couch_Handle_LatchPocket", (0.11, 0.042, 0.022),
        location=(0, handle_y - 0.015, -0.003),
        material=mats["obsidian"], parent=couch, bevel_width=0.004
    )

    # Ultra-Long Low-Attenuation Carbon-Fiber Cantilever Pallet + Dove-Gray Pad + 2-Piece Headrest
    create_rounded_stadium_prism(
        "Couch_CarbonFiber_Pallet", 0.49, pallet_len, 0.036, 0.044,
        location=(0, 0.10, 0.026), material=mats["carbon"], parent=couch, bevel_z=0.008
    )
    create_rounded_stadium_prism(
        "Table_Mattress", 0.45, pallet_len - 0.24, 0.028, 0.028,
        location=(0, 0.06, 0.056), material=mats["mattress"], parent=couch, bevel_z=0.007
    )
    head_y = 1.02 if CT_ONLY else 1.16
    create_rounded_stadium_prism(
        "Table_Head_Cradle_Base", 0.33, 0.30, 0.032, 0.028,
        location=(0, head_y, 0.058), material=mats["shell"], parent=couch, bevel_z=0.006
    )
    create_rounded_stadium_prism(
        "Table_Head_Pillow", 0.25, 0.24, 0.026, 0.030,
        location=(0, head_y, 0.084), material=mats["mattress"], parent=couch, bevel_z=0.008
    )

    bpy.context.view_layer.update()
    blend_name = "uct_scanner.blend" if CT_ONLY else "uexplorer.blend"
    glb_name = "uct_scanner.glb" if CT_ONLY else "uexplorer.glb"
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SCRIPT_DIR, blend_name))
    out_glb = os.path.join(OUT_MODELS_DIR, glb_name)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_normals=True,
        export_lights=False,
        export_cameras=False,
        export_draco_mesh_compression_enable=False,
    )
    size_kb = os.path.getsize(out_glb) / 1024.0
    print(f"[Builder] Saved {blend_name} & exported {glb_name} ({size_kb:.1f} KB) successfully.")


if __name__ == "__main__":
    build_scene()
