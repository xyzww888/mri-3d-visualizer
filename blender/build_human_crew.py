#!/usr/bin/env python3
"""
United Imaging (联影医疗) 1:1 Anthropometric Studio Digital Human Crew Builder
==============================================================================
Generates three true-scale (1 unit = 1.0 meter), fully rigged humanoid GLB assets
matching the Apple / United Imaging minimalist industrial studio aesthetic:

  1. human_technician.glb (1.74 m) — Radiographer / Operator
     - Crisp clinical white tunic coat, UIH medical cyan-blue collar & smart badge,
       tailored slate trousers, ergonomic white medical sneakers, articulated fingers.
  2. human_patient.glb    (1.70 m) — Examinee / Patient
     - Soft warm-sand metal-free comfort scan suit, slip-on scan footwear, and
       MRI-safe acoustic hearing-protection earmuffs. Fits 75cm/76cm/82cm bores & coils.
  3. human_engineer.glb   (1.78 m) — Field Service Engineer (FSE)
     - Deep graphite-navy technical service jacket with amber-gold engineering accents,
       ESD safety footwear, and a brushed-aluminum UIH Diagnostic Tablet on Hand_L.

Coordinate & Rigging Spec:
  - Blender Metric 1.0 (Z-up, -Y = Front) -> glTF 2.0 (+Y up, +Z = Front)
  - Feet soles sit strictly at Z = 0.000 m; Character Left = +X, Character Right = -X.
  - 23-bone Humanoid Armature (Root, Hips, Spine, Chest, Neck, Head, Clavicle_L/R,
    UpperArm_L/R, LowerArm_L/R, Hand_L/R, Index_L/R, UpperLeg_L/R, LowerLeg_L/R, Foot_L/R).
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_MODELS_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "public", "models"))
BLEND_OUT = os.path.join(SCRIPT_DIR, "human_crew.blend")


# ==============================================================================
# Principled BSDF Material Helpers (Blender 4.x compatible)
# ==============================================================================
def set_bsdf_input(bsdf, names, value):
    for n in (names if isinstance(names, (list, tuple)) else [names]):
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


def make_mat(name: str, color, metallic=0.0, roughness=0.35, coat=0.0,
             emission_color=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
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
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], 0.12)
    if emission_color is not None and emission_strength > 0:
        em_rgba = (*emission_color[:3], 1.0) if len(emission_color) == 3 else emission_color
        set_bsdf_input(bsdf, ["Emission Color", "Emission"], em_rgba)
        set_bsdf_input(bsdf, "Emission Strength", emission_strength)
    if alpha < 1.0:
        set_bsdf_input(bsdf, "Alpha", alpha)
        mat.blend_method = 'BLEND'
    return mat


# ==============================================================================
# Procedural Sculpted BMesh Builders (Appended with Bone Tag & Material Index)
# ==============================================================================
class RiggedPartCollector:
    """Collects smooth sculpted bmesh sub-parts with per-vertex bone weights & material slots."""

    def __init__(self):
        self.materials = []
        self.mat_map = {}
        self.parts = []  # list of (bm, bone_name, mat_idx)

    def get_mat_index(self, mat) -> int:
        if mat.name not in self.mat_map:
            self.mat_map[mat.name] = len(self.materials)
            self.materials.append(mat)
        return self.mat_map[mat.name]

    def add_bmesh(self, bm: bmesh.types.BMesh, bone_name: str, mat):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.parts.append((bm, bone_name, self.get_mat_index(mat)))

    def add_lofted_tube(self, sections, bone_name: str, mat, segs: int = 24,
                        cap_start=True, cap_end=True, super_exp: float = 2.0):
        """
        Lofts smooth anatomical cross-sections.
        Each entry in `sections` is (cx, cy, cz, rx, ry) in world/character space.
        `super_exp` = 2.0 is ellipse; > 2.0 gives a sculpted rounded-stadium silhouette!
        """
        bm = bmesh.new()
        rings = []
        p = 2.0 / super_exp
        for (cx, cy, cz, rx, ry) in sections:
            ring = []
            for i in range(segs):
                ang = 2.0 * math.pi * i / segs
                ca, sa = math.cos(ang), math.sin(ang)
                sx = math.copysign(abs(ca) ** p, ca) * rx
                sy = math.copysign(abs(sa) ** p, sa) * ry
                ring.append(bm.verts.new((cx + sx, cy + sy, cz)))
            rings.append(ring)

        for r_idx in range(len(rings) - 1):
            r0, r1 = rings[r_idx], rings[r_idx + 1]
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

        if cap_start and len(rings) > 0:
            c0 = sections[0]
            v_bot = bm.verts.new((c0[0], c0[1], c0[2]))
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((v_bot, rings[0][ni], rings[0][i]))

        if cap_end and len(rings) > 0:
            c1 = sections[-1]
            v_top = bm.verts.new((c1[0], c1[1], c1[2]))
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((v_top, rings[-1][i], rings[-1][ni]))

        self.add_bmesh(bm, bone_name, mat)

    def add_oriented_limb(self, p0: Vector, p1: Vector, profile, bone_name: str, mat,
                          segs: int = 20, super_exp: float = 2.0):
        """
        Lofts a tapered limb between 3D points p0 -> p1.
        `profile` is list of (t, rx, ry) where t in [0, 1].
        """
        axis = p1 - p0
        length = axis.length
        if length < 1e-5:
            return
        z_dir = axis.normalized()
        ref = Vector((0.0, 1.0, 0.0)) if abs(z_dir.y) < 0.9 else Vector((1.0, 0.0, 0.0))
        x_dir = ref.cross(z_dir).normalized()
        y_dir = z_dir.cross(x_dir).normalized()

        bm = bmesh.new()
        rings = []
        pw = 2.0 / super_exp
        for (t, rx, ry) in profile:
            center = p0 + axis * t
            ring = []
            for i in range(segs):
                ang = 2.0 * math.pi * i / segs
                ca, sa = math.cos(ang), math.sin(ang)
                ox = math.copysign(abs(ca) ** pw, ca) * rx
                oy = math.copysign(abs(sa) ** pw, sa) * ry
                ring.append(bm.verts.new(center + x_dir * ox + y_dir * oy))
            rings.append(ring)

        for r_idx in range(len(rings) - 1):
            r0, r1 = rings[r_idx], rings[r_idx + 1]
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

        v0 = bm.verts.new(p0 + axis * profile[0][0])
        for i in range(segs):
            bm.faces.new((v0, rings[0][(i + 1) % segs], rings[0][i]))

        v1 = bm.verts.new(p0 + axis * profile[-1][0])
        for i in range(segs):
            bm.faces.new((v1, rings[-1][i], rings[-1][(i + 1) % segs]))

        self.add_bmesh(bm, bone_name, mat)

    def add_ellipsoid(self, center, radii, bone_name: str, mat, u_segs=20, v_segs=14, rot_euler=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=1.0)
        rot_m = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
        scale_m = Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
        trans_m = Matrix.Translation(center)
        bmesh.ops.transform(bm, matrix=trans_m @ rot_m @ scale_m, verts=bm.verts)
        self.add_bmesh(bm, bone_name, mat)

    def add_rounded_box(self, center, size, bone_name: str, mat, rot_euler=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        edges = list(bm.edges)
        min_dim = min(size)
        bmesh.ops.bevel(bm, geom=edges, offset=min_dim * 0.18, segments=2, profile=0.5, affect='EDGES')
        rot_m = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
        trans_m = Matrix.Translation(center)
        bmesh.ops.transform(bm, matrix=trans_m @ rot_m, verts=bm.verts)
        self.add_bmesh(bm, bone_name, mat)

    def add_oriented_box(self, center: Vector, x_ax: Vector, y_ax: Vector, z_ax: Vector,
                         size, bone_name: str, mat, bevel_ratio: float = 0.16, bevel_segs: int = 2):
        """Creates a chamfered mechanical plate/strut aligned to an arbitrary orthonormal frame."""
        xa = x_ax.normalized()
        ya = y_ax.normalized()
        za = z_ax.normalized()
        # Guarantee right-handed frame (det = +1) so normals never invert on mirrored Left/Right hands
        if xa.cross(ya).dot(za) < 0.0:
            ya = -ya
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel_ratio > 0:
            min_dim = min(size)
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min_dim * bevel_ratio,
                            segments=bevel_segs, profile=0.5, affect='EDGES')
        rot_m = Matrix((
            (xa.x, ya.x, za.x, 0.0),
            (xa.y, ya.y, za.y, 0.0),
            (xa.z, ya.z, za.z, 0.0),
            (0.0,  0.0,  0.0,  1.0),
        ))
        trans_m = Matrix.Translation(center)
        bmesh.ops.transform(bm, matrix=trans_m @ rot_m, verts=bm.verts)
        self.add_bmesh(bm, bone_name, mat)

    def add_oriented_ellipsoid(self, center: Vector, x_ax: Vector, y_ax: Vector, z_ax: Vector,
                               radii, bone_name: str, mat, u_segs: int = 16, v_segs: int = 12):
        """Creates a sculpted ellipsoid (ergonomic grip pad or fingertip cushion) in an arbitrary orthonormal frame."""
        xa = x_ax.normalized()
        ya = y_ax.normalized()
        za = z_ax.normalized()
        if xa.cross(ya).dot(za) < 0.0:
            ya = -ya
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=1.0)
        bmesh.ops.scale(bm, vec=radii, verts=bm.verts)
        rot_m = Matrix((
            (xa.x, ya.x, za.x, 0.0),
            (xa.y, ya.y, za.y, 0.0),
            (xa.z, ya.z, za.z, 0.0),
            (0.0,  0.0,  0.0,  1.0),
        ))
        bmesh.ops.transform(bm, matrix=Matrix.Translation(center) @ rot_m, verts=bm.verts)
        self.add_bmesh(bm, bone_name, mat)

    def add_oriented_cyl(self, center: Vector, axis_dir: Vector, radius: float, depth: float,
                         bone_name: str, mat, segs: int = 14):
        """Creates a precision mechanical pin, bearing disc, or piston shaft aligned to `axis_dir`."""
        z_ax = axis_dir.normalized()
        ref = Vector((0.0, 1.0, 0.0)) if abs(z_ax.y) < 0.9 else Vector((1.0, 0.0, 0.0))
        x_ax = ref.cross(z_ax).normalized()
        y_ax = z_ax.cross(x_ax).normalized()
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                              radius1=radius, radius2=radius, depth=depth)
        rot_m = Matrix((
            (x_ax.x, y_ax.x, z_ax.x, 0.0),
            (x_ax.y, y_ax.y, z_ax.y, 0.0),
            (x_ax.z, y_ax.z, z_ax.z, 0.0),
            (0.0,    0.0,    0.0,    1.0),
        ))
        bmesh.ops.transform(bm, matrix=Matrix.Translation(center) @ rot_m, verts=bm.verts)
        self.add_bmesh(bm, bone_name, mat)

    def add_oriented_torus(self, center: Vector, axis_dir: Vector, major_r: float, minor_r: float,
                           bone_name: str, mat, major_seg: int = 14, minor_seg: int = 7):
        """Creates a concentric machined bearing race ring aligned to `axis_dir`."""
        z_ax = axis_dir.normalized()
        ref = Vector((0.0, 1.0, 0.0)) if abs(z_ax.y) < 0.9 else Vector((1.0, 0.0, 0.0))
        x_ax = ref.cross(z_ax).normalized()
        y_ax = z_ax.cross(x_ax).normalized()
        bm = bmesh.new()
        rings = []
        for i in range(major_seg):
            th = 2.0 * math.pi * i / major_seg
            ct, st = math.cos(th), math.sin(th)
            rad_dir = x_ax * ct + y_ax * st
            ring_c = center + rad_dir * major_r
            ring = []
            for j in range(minor_seg):
                ph = 2.0 * math.pi * j / minor_seg
                pt = ring_c + rad_dir * (minor_r * math.cos(ph)) + z_ax * (minor_r * math.sin(ph))
                ring.append(bm.verts.new(pt))
            rings.append(ring)
        for i in range(major_seg):
            ni = (i + 1) % major_seg
            for j in range(minor_seg):
                nj = (j + 1) % minor_seg
                bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
        self.add_bmesh(bm, bone_name, mat)

    def add_tube_curve(self, points, radius: float, bone_name: str, mat, segs_ring: int = 6, subdivs: int = 4):
        """Sweeps a smooth Catmull-Rom glowing neural fiber or hydraulic micro-conduit (parallel-transport)."""
        pts = [Vector(p) for p in points]
        if len(pts) < 2:
            return
        if len(pts) >= 3 and subdivs > 1:
            smooth_pts = []
            m = len(pts)
            for i in range(m - 1):
                p0 = pts[max(0, i - 1)]
                p1 = pts[i]
                p2 = pts[i + 1]
                p3 = pts[min(m - 1, i + 2)]
                for k in range(subdivs):
                    t = k / float(subdivs)
                    t2 = t * t
                    t3 = t2 * t
                    q = 0.5 * (
                        (2.0 * p1)
                        + (-p0 + p2) * t
                        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
                    )
                    smooth_pts.append(q)
            smooth_pts.append(pts[-1])
            pts = smooth_pts

        bm = bmesh.new()
        rings = []
        n = len(pts)
        prev_u = None
        for idx, p in enumerate(pts):
            if idx == 0:
                tangent = (pts[1] - p).normalized()
            elif idx == n - 1:
                tangent = (p - pts[idx - 1]).normalized()
            else:
                tangent = (pts[idx + 1] - pts[idx - 1]).normalized()
            if prev_u is None:
                ref = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.9 else Vector((1.0, 0.0, 0.0))
                u_ax = ref.cross(tangent).normalized()
            else:
                u_ax = prev_u - tangent * prev_u.dot(tangent)
                if u_ax.length < 1e-6:
                    ref = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.9 else Vector((1.0, 0.0, 0.0))
                    u_ax = ref.cross(tangent).normalized()
                else:
                    u_ax.normalize()
            prev_u = u_ax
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
            c_v = bm.verts.new(pts[end_idx])
            r_e = rings[end_idx]
            for i in range(segs_ring):
                ni = (i + 1) % segs_ring
                bm.faces.new((c_v, r_e[ni], r_e[i]) if flip else (c_v, r_e[i], r_e[ni]))
        self.add_bmesh(bm, bone_name, mat)

    def build_skinned_object(self, mesh_name: str, armature_obj, parent_col):
        mesh = bpy.data.meshes.new(mesh_name)
        for mat in self.materials:
            mesh.materials.append(mat)

        combined = bmesh.new()
        deform_layer = combined.verts.layers.deform.verify()

        bone_names = []
        bone_to_vg = {}
        for _, bname, _ in self.parts:
            if bname not in bone_to_vg:
                bone_to_vg[bname] = len(bone_names)
                bone_names.append(bname)

        for bm_part, bname, mat_idx in self.parts:
            vg_idx = bone_to_vg[bname]
            vert_map = {}
            for v in bm_part.verts:
                nv = combined.verts.new(v.co)
                nv[deform_layer][vg_idx] = 1.0
                vert_map[v] = nv
            for f in bm_part.faces:
                nf = combined.faces.new([vert_map[v] for v in f.verts])
                nf.material_index = mat_idx
                nf.smooth = True
            bm_part.free()

        combined.normal_update()
        combined.to_mesh(mesh)
        combined.free()

        obj = bpy.data.objects.new(mesh_name, mesh)
        parent_col.objects.link(obj)
        obj.parent = armature_obj

        for bname in bone_names:
            obj.vertex_groups.new(name=bname)

        mod = obj.modifiers.new(name="Armature", type='ARMATURE')
        mod.object = armature_obj
        mod.use_vertex_groups = True
        return obj


# ==============================================================================
# Shared 15-Bone-Per-Hand Kinematics Spec (Exact Bearing Pivot Coordinates)
# ==============================================================================
def compute_engineer_finger_chains(j: dict, side: float, tag: str, s: float):
    """
    Computes exact 3D joint positions, bone names, and orthonormal hinge frames for
    all 5 articulated bionic fingers (3 phalanx bones each = 15 bones/hand, 30 total):
      - Index : Index_{tag} -> Index2_{tag} -> Index3_{tag}  (preserves Index_{tag} IK!)
      - Middle: Middle1_{tag} -> Middle2_{tag} -> Middle3_{tag}
      - Ring  : Ring1_{tag} -> Ring2_{tag} -> Ring3_{tag}
      - Pinky : Pinky1_{tag} -> Pinky2_{tag} -> Pinky3_{tag}
      - Thumb : Thumb1_{tag} (CMC->MCP) -> Thumb2_{tag} (MCP->IP) -> Thumb3_{tag} (IP->Tip)
    Uses a clean near-straight anatomical rest pose so Three.js can articulate
    smoothly from fully open (0 deg) through pinch, tool grip, and 90 deg power grip!
    """
    wr = j["wr"]
    u_palm = Vector((-side, 0.0, 0.0))
    u_rad  = Vector((0.0, -1.0, 0.0))
    u_dist = Vector((0.0, 0.0, -1.0))

    def pt(a: float, b: float, c: float) -> Vector:
        return wr + u_palm * (a * s) + u_rad * (b * s) + u_dist * (c * s)

    def vdir(a: float, b: float, c: float) -> Vector:
        return (u_palm * a + u_rad * b + u_dist * c).normalized()

    def build_chain(finger_key, mcp_pt, init_dir, init_palm, seg_lens, seg_bends_deg,
                    base_r, bone_names, is_thumb=False, thumb_cmc=None):
        segs = []
        if is_thumb and thumb_cmc is not None:
            mc_dir = (mcp_pt - thumb_cmc).normalized()
            mc_palm = (init_palm - mc_dir * init_palm.dot(mc_dir)).normalized()
            mc_side = mc_palm.cross(mc_dir).normalized()
            segs.append({
                "bone": bone_names[0],
                "parent": f"Hand_{tag}",
                "p0": thumb_cmc.copy(),
                "p1": mcp_pt.copy(),
                "d": mc_dir,
                "palm": mc_palm,
                "side": mc_side,
                "r_j": base_r * 1.05 * s,
                "r_mid": base_r * 1.00 * s,
                "is_distal": False,
                "is_thumb_mc": True,
                "is_thumb": True,
            })
            phalanx_bones = bone_names[1:]
            parent_b = bone_names[0]
        else:
            phalanx_bones = bone_names
            parent_b = f"Hand_{tag}"

        cur_p = mcp_pt.copy()
        cur_d = init_dir.normalized()
        cur_palm = (init_palm - cur_d * init_palm.dot(cur_d)).normalized()
        cur_side = cur_palm.cross(cur_d).normalized()
        n_segs = len(seg_lens)

        for seg_i, (seg_len_u, bend_deg, bname) in enumerate(zip(seg_lens, seg_bends_deg, phalanx_bones)):
            seg_len = seg_len_u * s
            taper = 1.0 - 0.14 * seg_i
            r_j = base_r * taper * s
            r_mid = base_r * (taper - 0.04) * s

            ang = math.radians(bend_deg)
            ca, sa = math.cos(ang), math.sin(ang)
            new_d = (cur_d * ca + cur_palm * sa).normalized()
            new_palm = (cur_palm * ca - cur_d * sa).normalized()
            cur_d, cur_palm = new_d, new_palm

            next_p = cur_p + cur_d * seg_len
            segs.append({
                "bone": bname,
                "parent": parent_b,
                "p0": cur_p.copy(),
                "p1": next_p.copy(),
                "d": cur_d.copy(),
                "palm": cur_palm.copy(),
                "side": cur_side.copy(),
                "r_j": r_j,
                "r_mid": r_mid,
                "is_distal": (seg_i == n_segs - 1),
                "is_thumb_mc": False,
                "is_thumb": is_thumb,
            })
            parent_b = bname
            cur_p = next_p

        return {"name": finger_key, "segments": segs}

    idx_mcp = j["idx_b"]
    idx_dir = (j["idx_t"] - j["idx_b"]).normalized()
    cmc_c = pt(0.006, 0.033, 0.027)
    th_mcp = pt(0.013, 0.052, 0.054)

    return [
        build_chain(
            "Index", idx_mcp, idx_dir, u_palm,
            seg_lens=(0.032, 0.023, 0.022), seg_bends_deg=(2.0, 4.0, 3.0),
            base_r=0.0074, bone_names=(f"Index_{tag}", f"Index2_{tag}", f"Index3_{tag}")
        ),
        build_chain(
            "Middle", pt(-0.001, 0.003, 0.087), vdir(0.0, -0.02, 1.0), u_palm,
            seg_lens=(0.036, 0.026, 0.023), seg_bends_deg=(2.5, 5.0, 3.5),
            base_r=0.0077, bone_names=(f"Middle1_{tag}", f"Middle2_{tag}", f"Middle3_{tag}")
        ),
        build_chain(
            "Ring", pt(-0.001, -0.014, 0.083), vdir(0.0, -0.10, 0.995), u_palm,
            seg_lens=(0.033, 0.024, 0.021), seg_bends_deg=(3.0, 5.5, 4.0),
            base_r=0.0072, bone_names=(f"Ring1_{tag}", f"Ring2_{tag}", f"Ring3_{tag}")
        ),
        build_chain(
            "Pinky", pt(0.000, -0.030, 0.075), vdir(0.02, -0.21, 0.978), u_palm,
            seg_lens=(0.026, 0.019, 0.018), seg_bends_deg=(3.5, 6.0, 4.5),
            base_r=0.0063, bone_names=(f"Pinky1_{tag}", f"Pinky2_{tag}", f"Pinky3_{tag}")
        ),
        build_chain(
            "Thumb", th_mcp, vdir(0.08, 0.36, 0.93), vdir(0.64, -0.77, 0.0),
            seg_lens=(0.026, 0.025), seg_bends_deg=(3.0, 6.0),
            base_r=0.0084, bone_names=(f"Thumb1_{tag}", f"Thumb2_{tag}", f"Thumb3_{tag}"),
            is_thumb=True, thumb_cmc=cmc_c
        ),
    ]


# ==============================================================================
# Ultra-Detailed Cybernetic Bionic Hand Generator (Service Engineer Flagship)
# ==============================================================================
def build_engineer_bionic_hand(rc: RiggedPartCollector, j: dict, side: float, tag: str, s: float, bmats: dict):
    """
    Constructs a museum-grade cybernetic bionic hand & lower-forearm actuator gauntlet
    for the Service Engineer:
      - Brushed dark gunmetal titanium exoskeleton plates & central palmar Y-bridge
      - Bright machined chrome concentric rotary bearings at wrist hub & every finger joint
      - Matte dark carbon-elastomer ergonomic grip pads (Thenar, Hypothenar, 5 tactile fingertips)
      - Branching electric cobalt-cyan glowing neural fiber-optic tendon conduits
      - Subtle crimson-red micro-status accents along outer ulnar bezel & wrist housing
      - 5 individually articulated multi-phalanx bionic fingers (Index skinned to Index_L/R)
    """
    m_titan  = bmats["titan"]
    m_frame  = bmats["frame"]
    m_chrome = bmats["chrome"]
    m_grip   = bmats["grip"]
    m_glow   = bmats["glow"]
    m_halo   = bmats["halo"]
    m_red    = bmats["red"]

    bone_fore = f"LowerArm_{tag}"
    bone_hand = f"Hand_{tag}"
    bone_idx  = f"Index_{tag}"

    wr = j["wr"]
    el = j["el"]

    # Exact local orthonormal hand basis (automatically mirrors Left <-> Right cleanly!)
    # u_palm: points out of palm face (medially toward body midline)
    # u_rad : points anteriorly toward Thumb/Index (radial side)
    # u_dist: points distally down toward fingertips
    u_palm = Vector((-side, 0.0, 0.0))
    u_rad  = Vector((0.0, -1.0, 0.0))
    u_dist = Vector((0.0, 0.0, -1.0))

    def pt(a: float, b: float, c: float) -> Vector:
        return wr + u_palm * (a * s) + u_rad * (b * s) + u_dist * (c * s)

    def vdir(a: float, b: float, c: float) -> Vector:
        return (u_palm * a + u_rad * b + u_dist * c).normalized()

    def add_neural_conduit(points, r_core: float, bone_name: str, with_halo: bool = True, subdivs: int = 4):
        """Sweeps a vivid electric cobalt-blue fiber core plus optional soft translucent plasma aura sheath."""
        rc.add_tube_curve(points, r_core, bone_name, m_glow, segs_ring=6, subdivs=subdivs)
        if with_halo:
            rc.add_tube_curve(points, r_core * 2.05, bone_name, m_halo, segs_ring=6, subdivs=subdivs)

    # ------------------------------------------------------------------
    # 1. Cybernetic Forearm Gauntlet Cuff & Exposed Twin Hydraulic Pistons
    # ------------------------------------------------------------------
    fore_top = el.lerp(wr, 0.76)
    fore_bot = wr - u_dist * (0.005 * s)
    # Slim recessed dark inner forearm spine so twin chrome pistons & glowing conduits stand in full relief!
    rc.add_oriented_limb(fore_top, fore_bot, [
        (0.00, 0.015 * s, 0.019 * s),
        (0.55, 0.013 * s, 0.017 * s),
        (1.00, 0.011 * s, 0.015 * s),
    ], bone_fore, m_frame, segs=14)

    # Sleek tapered dorsal & lateral brushed-titanium gauntlet armor shells (open palmar actuator bay!)
    rc.add_oriented_box(pt(-0.014, 0.000, -0.032), u_palm, u_rad, u_dist,
                        (0.007 * s, 0.035 * s, 0.052 * s), bone_fore, m_titan, bevel_ratio=0.25, bevel_segs=2)
    rc.add_oriented_box(pt(-0.002, 0.0205, -0.032), u_palm, u_rad, u_dist,
                        (0.021 * s, 0.0075 * s, 0.050 * s), bone_fore, m_titan, bevel_ratio=0.25, bevel_segs=2)
    rc.add_oriented_box(pt(-0.002, -0.0205, -0.032), u_palm, u_rad, u_dist,
                        (0.021 * s, 0.0075 * s, 0.050 * s), bone_fore, m_titan, bevel_ratio=0.25, bevel_segs=2)
    # Upper palmar gauntlet bridge lip right under jacket cuff
    rc.add_oriented_box(pt(0.013, 0.000, -0.049), u_palm, u_rad, u_dist,
                        (0.007 * s, 0.030 * s, 0.016 * s), bone_fore, m_titan, bevel_ratio=0.22, bevel_segs=2)
    # Crimson micro-status notch on radial-palmar wrist gauntlet bevel
    rc.add_oriented_box(pt(0.0125, 0.0185, -0.022), u_palm, u_rad, u_dist,
                        (0.0026 * s, 0.0026 * s, 0.0062 * s), bone_fore, m_red, bevel_ratio=0.10, bevel_segs=1)

    # Exposed twin bright chrome hydraulic wrist actuator pistons feeding into the wrist bearing hub!
    for py in (-0.0095, 0.0095):
        p0 = pt(0.0135, py * 1.12, -0.044)
        p1 = pt(0.0135, py * 0.72, -0.003)
        rc.add_oriented_limb(p0, p1, [(0.0, 0.0028 * s, 0.0028 * s), (1.0, 0.0025 * s, 0.0025 * s)],
                             bone_fore, m_chrome, segs=10)
        rc.add_oriented_limb(p0, p0.lerp(p1, 0.44), [(0.0, 0.0044 * s, 0.0044 * s), (1.0, 0.0042 * s, 0.0042 * s)],
                             bone_fore, m_titan, segs=10)

    # Exposed electric cobalt-blue forearm neural feeder conduits curving into wrist bay
    for py in (-0.0155, 0.0155):
        add_neural_conduit([
            pt(0.0125, py * 0.75, -0.044),
            pt(0.0145, py * 1.05, -0.025),
            pt(0.0130, py * 0.90, -0.004),
        ], 0.00115 * s, bone_fore, with_halo=True, subdivs=4)

    # ------------------------------------------------------------------
    # 2. Central Palmar Wrist Concentric Rotary Bearing Hub
    # ------------------------------------------------------------------
    hub_c = pt(0.0128, 0.000, 0.003)
    rc.add_oriented_cyl(pt(0.0105, 0.000, 0.003), u_palm, 0.0142 * s, 0.0055 * s, bone_hand, m_titan, segs=18)
    rc.add_oriented_torus(hub_c, u_palm, 0.0112 * s, 0.0019 * s, bone_hand, m_chrome, major_seg=18, minor_seg=8)
    rc.add_oriented_cyl(pt(0.0118, 0.000, 0.003), u_palm, 0.0094 * s, 0.0056 * s, bone_hand, m_frame, segs=16)
    rc.add_oriented_torus(pt(0.0138, 0.000, 0.003), u_palm, 0.0068 * s, 0.0014 * s, bone_hand, m_chrome, major_seg=16, minor_seg=7)
    rc.add_oriented_cyl(pt(0.0132, 0.000, 0.003), u_palm, 0.0053 * s, 0.0050 * s, bone_hand, m_frame, segs=14)

    # Dorsal wrist stabilizer armor & side wrist gimbal pins
    rc.add_oriented_cyl(pt(-0.012, 0.000, 0.004), u_palm, 0.0115 * s, 0.0060 * s, bone_hand, m_titan, segs=16)
    rc.add_oriented_torus(pt(-0.0142, 0.000, 0.004), u_palm, 0.0085 * s, 0.0016 * s, bone_hand, m_chrome, major_seg=14, minor_seg=7)
    rc.add_oriented_cyl(pt(0.000, 0.000, 0.001), u_rad, 0.0060 * s, 0.044 * s, bone_hand, m_frame, segs=12)
    for wy in (-0.022, 0.022):
        rc.add_oriented_torus(pt(0.000, wy, 0.001), u_rad, 0.0066 * s, 0.0016 * s, bone_hand, m_chrome, major_seg=14, minor_seg=7)

    # ------------------------------------------------------------------
    # 3. Sculpted Exoskeleton Palm: Chassis, Dorsal Carapace, Y-Bridge & Pads
    # ------------------------------------------------------------------
    # Recessed dark inner palm skeleton (sleeker anatomical arch, zero boxy bar!)
    rc.add_oriented_box(pt(-0.0015, -0.002, 0.042), u_palm, u_rad, u_dist,
                        (0.0120 * s, 0.054 * s, 0.062 * s), bone_hand, m_frame, bevel_ratio=0.24, bevel_segs=2)
    # 4 individual arched MCP clevis sockets matching anatomical knuckle curve
    for kb, kc in ((0.021, 0.077), (0.003, 0.080), (-0.014, 0.076), (-0.0295, 0.069)):
        rc.add_oriented_box(pt(-0.0015, kb, kc), u_palm, u_rad, u_dist,
                            (0.0115 * s, 0.0135 * s, 0.014 * s), bone_hand, m_frame, bevel_ratio=0.25, bevel_segs=1)

    # Dorsal brushed-titanium carapace + 4 metacarpal armor ribs + dorsal electric-blue micro-strips
    rc.add_oriented_box(pt(-0.0095, -0.002, 0.040), u_palm, u_rad, u_dist,
                        (0.0068 * s, 0.054 * s, 0.056 * s), bone_hand, m_titan, bevel_ratio=0.22, bevel_segs=2)
    for rb, rc_end in ((0.021, 0.062), (0.0035, 0.064), (-0.0135, 0.062), (-0.029, 0.057)):
        rc.add_oriented_box(pt(-0.0112, rb, rc_end), u_palm, u_rad, u_dist,
                            (0.0052 * s, 0.0102 * s, 0.036 * s), bone_hand, m_titan, bevel_ratio=0.22, bevel_segs=1)
    for gb in (0.012, -0.005, -0.021):
        add_neural_conduit([
            pt(-0.0122, gb * 0.72, 0.020),
            pt(-0.0126, gb, 0.048),
            pt(-0.0118, gb, 0.072),
        ], 0.00090 * s, bone_hand, with_halo=True, subdivs=3)

    # Signature Central Palmar CNC-Flush Y-Shaped Titanium Bridge Spine (reference centerpiece!)
    rc.add_oriented_box(pt(0.0110, -0.001, 0.036), u_palm, u_rad, u_dist,
                        (0.0052 * s, 0.0108 * s, 0.044 * s), bone_hand, m_titan, bevel_ratio=0.24, bevel_segs=2)
    # Recessed dark technical slot & twin chrome micro-fasteners on Y-bridge spine
    rc.add_oriented_box(pt(0.0128, -0.001, 0.034), u_palm, u_rad, u_dist,
                        (0.0022 * s, 0.0038 * s, 0.020 * s), bone_hand, m_frame, bevel_ratio=0.10, bevel_segs=1)
    for fc in (0.020, 0.047):
        rc.add_oriented_cyl(pt(0.0134, -0.001, fc), u_palm, 0.0015 * s, 0.0015 * s, bone_hand, m_chrome, segs=8)
    # Flush octagonal/rounded Y-junction collar (same palmar depth as stem & fork arms!)
    rc.add_oriented_cyl(pt(0.0110, -0.001, 0.0565), u_palm, 0.0074 * s, 0.0052 * s, bone_hand, m_titan, segs=8)
    rc.add_oriented_cyl(pt(0.0132, -0.001, 0.0565), u_palm, 0.0026 * s, 0.0014 * s, bone_hand, m_frame, segs=8)
    # Left & Right flush angled upper Y-fork struts framing the neural nexus
    for fork_b, fork_c in ((0.0135, 0.073), (-0.0155, 0.071)):
        f_p0 = pt(0.0110, -0.001, 0.057)
        f_p1 = pt(0.0102, fork_b, fork_c)
        f_dir = (f_p1 - f_p0).normalized()
        f_side = u_palm.cross(f_dir).normalized()
        rc.add_oriented_box(f_p0.lerp(f_p1, 0.5), u_palm, f_side, f_dir,
                            (0.0048 * s, 0.0062 * s, (f_p1 - f_p0).length), bone_hand, m_titan, bevel_ratio=0.22, bevel_segs=1)

    # Matte-Black Micro-Textured Ergonomic Carbon-Elastomer Grip Pads
    # A. Unified Sculpted Thenar Pad (smooth organic crescent cushion at Thumb base)
    th_ax_z = vdir(0.08, 0.28, 0.95)
    th_ax_y = u_palm.cross(th_ax_z).normalized()
    th_ax_x = th_ax_y.cross(th_ax_z).normalized()
    rc.add_oriented_ellipsoid(pt(0.0074, 0.0195, 0.040), th_ax_x, th_ax_y, th_ax_z,
                              (0.0070 * s, 0.0148 * s, 0.0255 * s), bone_hand, m_grip, u_segs=20, v_segs=14)
    # Sculpted titanium radial thumb-heel guard plate flanking Thenar pad
    rc.add_oriented_box(pt(0.0015, 0.031, 0.036), u_palm, u_rad, u_dist,
                        (0.0135 * s, 0.0075 * s, 0.034 * s), bone_hand, m_titan, bevel_ratio=0.24, bevel_segs=2)

    # B. Hypothenar Pad (sleek teardrop cushion on outer ulnar palm heel)
    hy_ax_z = vdir(0.06, -0.18, 0.98)
    hy_ax_y = u_palm.cross(hy_ax_z).normalized()
    hy_ax_x = hy_ax_y.cross(hy_ax_z).normalized()
    rc.add_oriented_ellipsoid(pt(0.0074, -0.0205, 0.041), hy_ax_x, hy_ax_y, hy_ax_z,
                              (0.0066 * s, 0.0112 * s, 0.0245 * s), bone_hand, m_grip, u_segs=18, v_segs=12)
    # Sculpted titanium outer ulnar armor rail cradling Hypothenar pad
    rc.add_oriented_box(pt(0.0005, -0.0335, 0.041), u_palm, u_rad, u_dist,
                        (0.0145 * s, 0.0068 * s, 0.052 * s), bone_hand, m_titan, bevel_ratio=0.24, bevel_segs=2)
    # Two iconic tiny crimson-red micro-accent strips along outer ulnar edge (matching reference!)
    rc.add_oriented_box(pt(0.0055, -0.0365, 0.033), u_palm, u_rad, u_dist,
                        (0.0024 * s, 0.0018 * s, 0.0065 * s), bone_hand, m_red, bevel_ratio=0.10, bevel_segs=1)
    rc.add_oriented_box(pt(0.0050, -0.0362, 0.056), u_palm, u_rad, u_dist,
                        (0.0024 * s, 0.0018 * s, 0.0055 * s), bone_hand, m_red, bevel_ratio=0.10, bevel_segs=1)

    # ------------------------------------------------------------------
    # 4. Luminous Electric Cobalt-Blue Palmar Neural Fiber-Optic Network
    # ------------------------------------------------------------------
    # Sweeping radial crescent conduit (wrist -> inner Thenar border -> Index MCP)
    add_neural_conduit([
        pt(0.0095, 0.011, 0.004),
        pt(0.0118, 0.013, 0.016),
        pt(0.0124, 0.0078, 0.034),
        pt(0.0124, 0.0090, 0.052),
        pt(0.0110, 0.0162, 0.068),
        pt(0.0065, 0.0210, 0.083),
    ], 0.00105 * s, bone_hand, with_halo=True, subdivs=4)
    # Companion ultra-fine radial filament hugging the Thenar crease
    add_neural_conduit([
        pt(0.0090, 0.016, 0.009),
        pt(0.0122, 0.0108, 0.026),
        pt(0.0124, 0.0058, 0.044),
        pt(0.0112, 0.0122, 0.064),
        pt(0.0072, 0.0195, 0.081),
    ], 0.00058 * s, bone_hand, with_halo=False, subdivs=4)

    # Branch to Thumb CMC Gimbal (terminates cleanly inside CMC hub so Thumb1 pivots without detached wire!)
    add_neural_conduit([
        pt(0.0095, 0.014, 0.008),
        pt(0.0115, 0.023, 0.016),
        pt(0.0095, 0.033, 0.027),
    ], 0.00098 * s, bone_hand, with_halo=True, subdivs=4)

    # Central axial glowing conduits flanking the Y-bridge into Middle MCP
    for cb in (0.0036, -0.0050):
        add_neural_conduit([
            pt(0.0092, cb * 1.15, 0.014),
            pt(0.0098, cb, 0.038),
            pt(0.0106, cb * 0.65, 0.060),
            pt(0.0086, 0.003 + cb * 0.42, 0.075),
            pt(0.0055, 0.003, 0.087),
        ], 0.00090 * s, bone_hand, with_halo=True, subdivs=4)

    # Dramatic sweeping ulnar arc (wrist -> between Y-bridge & Hypothenar pad -> Ring & Pinky MCP!)
    add_neural_conduit([
        pt(0.0095, -0.011, 0.004),
        pt(0.0118, -0.0125, 0.018),
        pt(0.0122, -0.0082, 0.038),
        pt(0.0122, -0.0102, 0.056),
        pt(0.0106, -0.0142, 0.072),
        pt(0.0062, -0.0140, 0.083),
    ], 0.00102 * s, bone_hand, with_halo=True, subdivs=4)
    # Outer sweep arching smoothly across top of Hypothenar pad into Pinky MCP
    add_neural_conduit([
        pt(0.0118, -0.0082, 0.044),
        pt(0.0126, -0.0152, 0.059),
        pt(0.0114, -0.0235, 0.068),
        pt(0.0065, -0.0295, 0.075),
    ], 0.00098 * s, bone_hand, with_halo=True, subdivs=4)
    add_neural_conduit([
        pt(0.0090, -0.016, 0.010),
        pt(0.0118, -0.0102, 0.032),
        pt(0.0122, -0.0182, 0.062),
        pt(0.0078, -0.0285, 0.074),
    ], 0.00056 * s, bone_hand, with_halo=False, subdivs=4)

    # ------------------------------------------------------------------
    # 5. Fully Articulated 15-Bone Multi-Phalanx Bionic Fingers
    # ------------------------------------------------------------------
    # Dual-circle CMC rotary gimbal base hub on palm (static base for Thumb1 pivot)
    cmc_c = pt(0.006, 0.033, 0.027)
    rc.add_oriented_cyl(cmc_c, u_palm, 0.0085 * s, 0.0080 * s, bone_hand, m_titan, segs=16)
    rc.add_oriented_torus(cmc_c + u_palm * (0.0042 * s), u_palm, 0.0074 * s, 0.0015 * s, bone_hand, m_chrome, major_seg=14, minor_seg=7)
    rc.add_oriented_cyl(cmc_c + u_palm * (0.0038 * s), u_palm, 0.0052 * s, 0.0042 * s, bone_hand, m_frame, segs=12)
    cmc_in = pt(0.011, 0.027, 0.035)
    rc.add_oriented_torus(cmc_in, u_palm, 0.0048 * s, 0.0011 * s, bone_hand, m_chrome, major_seg=12, minor_seg=6)
    rc.add_oriented_cyl(cmc_in - u_palm * (0.0008 * s), u_palm, 0.0034 * s, 0.0032 * s, bone_hand, m_frame, segs=10)

    finger_chains = compute_engineer_finger_chains(j, side, tag, s)
    for chain in finger_chains:
        for seg in chain["segments"]:
            bname = seg["bone"]
            cur_p = seg["p0"]
            next_p = seg["p1"]
            cur_d = seg["d"]
            cur_palm = seg["palm"]
            cur_side = seg["side"]
            r_j = seg["r_j"]
            r_mid = seg["r_mid"]
            seg_len = (next_p - cur_p).length
            mid_p = cur_p.lerp(next_p, 0.5)

            if seg["is_thumb_mc"]:
                # Thumb Metacarpal Armored Bridge (`Thumb1_L/R`) pivoting smoothly at CMC gimbal!
                rc.add_oriented_cyl(cur_p, cur_side, r_j * 0.60, r_j * 1.55, bname, m_frame, segs=12)
                rc.add_oriented_box(mid_p - cur_palm * (0.0030 * s), cur_palm, cur_side, cur_d,
                                    (0.0095 * s, 0.0142 * s, seg_len * 0.88), bname, m_titan, bevel_ratio=0.24, bevel_segs=2)
                add_neural_conduit([
                    cur_p + cur_palm * (0.0038 * s) + cur_d * (0.004 * s),
                    mid_p + cur_palm * (0.0048 * s),
                    next_p + cur_palm * (0.0038 * s) - cur_d * (0.003 * s),
                ], 0.00098 * s, bname, with_halo=True, subdivs=3)
                continue

            # A. Precision Sealed Concentric Machined Rotary Joint Assembly (MCP / PIP / DIP / IP)
            # Sealed dark cylindrical rotary drum prevents ANY mechanical gap even at 90 deg curl!
            rc.add_oriented_cyl(cur_p, cur_side, r_j * 0.64, r_j * 1.72, bname, m_frame, segs=12)
            # Dark central axle pin extending through side bearing races
            rc.add_oriented_cyl(cur_p, cur_side, r_j * 0.44, r_j * 2.18, bname, m_frame, segs=10)
            # Twin lateral chrome concentric bearing race rings
            for s_sign in (-1.0, 1.0):
                rc.add_oriented_torus(cur_p + cur_side * (s_sign * r_j * 0.90), cur_side,
                                      r_j * 0.68, r_j * 0.17, bname, m_chrome, major_seg=12, minor_seg=6)
                rc.add_oriented_cyl(cur_p + cur_side * (s_sign * r_j * 0.98), cur_side,
                                    r_j * 0.36, r_j * 0.22, bname, m_frame, segs=8)
            # Signature palmar concentric rotary bearing disc facing palm
            pal_jc = cur_p + cur_palm * (r_j * 0.68)
            rc.add_oriented_torus(pal_jc, cur_palm, r_j * 0.50, r_j * 0.13, bname, m_chrome, major_seg=12, minor_seg=6)
            rc.add_oriented_cyl(pal_jc - cur_palm * (r_j * 0.08), cur_palm, r_j * 0.34, r_j * 0.24, bname, m_frame, segs=10)
            # Rounded dorsal titanium knuckle armor guard (follows joint cleanly during 90 deg flexion)
            rc.add_oriented_box(cur_p - cur_palm * (r_j * 0.72), cur_palm, cur_side, cur_d,
                                (r_j * 0.56, r_j * 1.66, r_j * 1.32), bname, m_titan, bevel_ratio=0.28, bevel_segs=1)

            if not seg["is_distal"]:
                # B. Proximal / Middle Phalanx: Open-Frame Twin Titanium Shrouds + Electric-Blue Core
                body_len = max(seg_len - r_j * 0.72, seg_len * 0.64)
                for s_sign in (-1.0, 1.0):
                    rc.add_oriented_box(
                        mid_p + cur_side * (s_sign * r_mid * 0.70) - cur_palm * (r_mid * 0.06),
                        cur_palm, cur_side, cur_d,
                        (r_mid * 1.18, r_mid * 0.54, body_len),
                        bname, m_titan, bevel_ratio=0.22, bevel_segs=1
                    )
                rc.add_oriented_box(
                    mid_p - cur_palm * (r_mid * 0.68),
                    cur_palm, cur_side, cur_d,
                    (r_mid * 0.52, r_mid * 1.56, body_len * 0.94),
                    bname, m_titan, bevel_ratio=0.22, bevel_segs=1
                )
                rc.add_oriented_box(
                    mid_p - cur_palm * (r_mid * 0.14),
                    cur_palm, cur_side, cur_d,
                    (r_mid * 0.62, r_mid * 0.88, seg_len * 0.88),
                    bname, m_frame, bevel_ratio=0.14, bevel_segs=1
                )
                g_p0 = cur_p + cur_d * (r_j * 0.34) + cur_palm * (r_mid * 0.36)
                g_p1 = next_p - cur_d * (r_j * 0.34) + cur_palm * (r_mid * 0.36)
                add_neural_conduit([g_p0, g_p0.lerp(g_p1, 0.5) + cur_palm * (r_mid * 0.06), g_p1],
                                   0.00095 * s, bname, with_halo=True, subdivs=2)
                for f_sign in (-1.0, 1.0):
                    off = cur_side * (f_sign * r_mid * 0.34) - cur_palm * (r_mid * 0.04)
                    rc.add_tube_curve([g_p0 + off, g_p1 + off], 0.00050 * s, bname, m_glow, segs_ring=5, subdivs=1)
            else:
                # C. Distal Phalanx: Ergonomic Flattened-Convex Tactile Grip Cushion + Titanium Shroud
                is_th = seg["is_thumb"]
                pad_len = seg_len * (0.46 if is_th else 0.43)
                pad_c = cur_p + cur_d * (seg_len * 0.49) + cur_palm * (r_mid * 0.24)
                pad_rad = (r_mid * (1.00 if is_th else 0.95),
                           r_mid * (1.18 if is_th else 1.10),
                           pad_len)
                rc.add_oriented_ellipsoid(pad_c, cur_palm, cur_side, cur_d, pad_rad,
                                          bname, m_grip, u_segs=16, v_segs=12)
                # Curved brushed-titanium dorsal fingernail armor shroud cradling the fingertip pad
                shroud_c = cur_p + cur_d * (seg_len * 0.44) - cur_palm * (r_mid * 0.40)
                rc.add_oriented_box(
                    shroud_c, cur_palm, cur_side, cur_d,
                    (r_mid * 0.78, r_mid * 1.82, seg_len * 0.74),
                    bname, m_titan, bevel_ratio=0.30, bevel_segs=2
                )
                # Sleek metallic DIP collar bezel wrapping the base of the tactile fingertip
                rc.add_oriented_box(
                    cur_p + cur_d * (seg_len * 0.16) + cur_palm * (r_mid * 0.06),
                    cur_palm, cur_side, cur_d,
                    (r_mid * 1.28, r_mid * 1.84, seg_len * 0.24),
                    bname, m_titan, bevel_ratio=0.22, bevel_segs=1
                )


# ==============================================================================
# Build 23-Bone Humanoid Armature & Role-Specific Sculpted Character
# ==============================================================================
def build_character(role_key: str, height_m: float, col):
    s = height_m / 1.75

    # 1. Create Armature & Define Anthropometric Joint Coordinates
    # Note: Blender -Y = Front (+Z in glTF), +X = Character Left, -X = Character Right
    arm_data = bpy.data.armatures.new(f"{role_key}_ArmatureData")
    arm_obj = bpy.data.objects.new(f"{role_key}_Armature", arm_data)
    col.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent_name=None, roll=0.0):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.roll = roll
        b.use_connect = False
        if parent_name and parent_name in eb:
            b.parent = eb[parent_name]
        return b

    p_hips = (0.0, 0.005 * s, 0.91 * s)
    p_spine = (0.0, 0.010 * s, 1.04 * s)
    p_chest = (0.0, 0.008 * s, 1.20 * s)
    p_neck = (0.0, 0.004 * s, 1.435 * s)
    p_head = (0.0, 0.000 * s, 1.520 * s)
    p_crown = (0.0, 0.000 * s, 1.750 * s)

    add_bone("Root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.14 * s))
    add_bone("Hips", p_hips, p_spine, "Root")
    add_bone("Spine", p_spine, p_chest, "Hips")
    add_bone("Chest", p_chest, p_neck, "Spine")
    add_bone("Neck", p_neck, p_head, "Chest")
    add_bone("Head", p_head, p_crown, "Neck")

    joints = {}
    for side, tag in ((1.0, "L"), (-1.0, "R")):
        sh_in = (side * 0.048 * s, 0.005 * s, 1.395 * s)
        sh_out = (side * 0.188 * s, 0.008 * s, 1.405 * s)
        elbow = (side * 0.198 * s, 0.014 * s, 1.130 * s)
        wrist = (side * 0.204 * s, -0.004 * s, 0.875 * s)
        palm_end = (side * 0.206 * s, -0.010 * s, 0.790 * s)
        idx_base = (side * 0.205 * s, -0.025 * s, 0.792 * s)
        idx_tip = (side * 0.205 * s, -0.030 * s, 0.712 * s)

        hip_j = (side * 0.095 * s, 0.002 * s, 0.895 * s)
        knee_j = (side * 0.095 * s, -0.006 * s, 0.485 * s)
        ankle_j = (side * 0.095 * s, 0.012 * s, 0.082 * s)
        toe_j = (side * 0.095 * s, -0.145 * s, 0.024 * s)

        add_bone(f"Clavicle_{tag}", sh_in, sh_out, "Chest")
        add_bone(f"UpperArm_{tag}", sh_out, elbow, f"Clavicle_{tag}")
        add_bone(f"LowerArm_{tag}", elbow, wrist, f"UpperArm_{tag}")
        add_bone(f"Hand_{tag}", wrist, palm_end, f"LowerArm_{tag}")

        add_bone(f"UpperLeg_{tag}", hip_j, knee_j, "Hips")
        add_bone(f"LowerLeg_{tag}", knee_j, ankle_j, f"UpperLeg_{tag}")
        add_bone(f"Foot_{tag}", ankle_j, toe_j, f"LowerLeg_{tag}")

        joints[tag] = {
            "sh": Vector(sh_out),
            "el": Vector(elbow),
            "wr": Vector(wrist),
            "palm": Vector(palm_end),
            "idx_b": Vector(idx_base),
            "idx_t": Vector(idx_tip),
            "hip": Vector(hip_j),
            "knee": Vector(knee_j),
            "ankle": Vector(ankle_j),
            "toe": Vector(toe_j),
        }

        if role_key == "Engineer":
            # Full 15-bone-per-hand articulated bionic finger rig centered on exact bearing pivots!
            for chain in compute_engineer_finger_chains(joints[tag], side, tag, s):
                for seg in chain["segments"]:
                    add_bone(seg["bone"], seg["p0"], seg["p1"], seg["parent"])
        else:
            add_bone(f"Index_{tag}", idx_base, idx_tip, f"Hand_{tag}")

    bpy.ops.object.mode_set(mode='OBJECT')

    # 2. Role Palette & Studio PBR Materials
    mat_silver = make_mat("Mat_Human_SilverJoint", (0.78, 0.81, 0.86), metallic=0.86, roughness=0.24)
    mat_visor = make_mat("Mat_Human_ObsidianVisor", (0.09, 0.12, 0.17), metallic=0.15, roughness=0.12, coat=0.9)

    if role_key == "Technician":
        mat_skin = make_mat("Mat_Tech_MannequinSkin", (0.89, 0.91, 0.94), roughness=0.34, coat=0.15)
        mat_top = make_mat("Mat_Tech_WhiteCoat", (0.965, 0.975, 0.988), roughness=0.28, coat=0.22)
        mat_accent = make_mat("Mat_Tech_CyanScrub", (0.015, 0.44, 0.76), roughness=0.38)
        mat_badge = make_mat("Mat_Tech_SmartBadge", (0.20, 0.78, 0.98), roughness=0.18,
                             emission_color=(0.12, 0.72, 0.98), emission_strength=1.5)
        mat_pants = make_mat("Mat_Tech_SlatePants", (0.26, 0.31, 0.39), roughness=0.52)
        mat_shoe = make_mat("Mat_Tech_MedicalShoe", (0.94, 0.95, 0.97), roughness=0.35)
    elif role_key == "Patient":
        mat_skin = make_mat("Mat_Patient_MannequinSkin", (0.91, 0.89, 0.86), roughness=0.38, coat=0.10)
        mat_top = make_mat("Mat_Patient_ScanSuitTop", (0.83, 0.80, 0.75), roughness=0.68)
        mat_accent = make_mat("Mat_Patient_SoftTrim", (0.64, 0.76, 0.86), roughness=0.50)
        mat_badge = make_mat("Mat_Patient_Wristband", (0.22, 0.72, 0.92), roughness=0.30)
        mat_pants = make_mat("Mat_Patient_ScanSuitPants", (0.76, 0.73, 0.68), roughness=0.70)
        mat_shoe = make_mat("Mat_Patient_Slipper", (0.89, 0.88, 0.86), roughness=0.62)
    else:  # Engineer
        mat_skin = make_mat("Mat_Eng_MannequinSkin", (0.86, 0.89, 0.92), roughness=0.35, coat=0.14)
        mat_top = make_mat("Mat_Eng_ServiceJacket", (0.11, 0.16, 0.24), roughness=0.42, coat=0.10)
        mat_accent = make_mat("Mat_Eng_AmberAccent", (0.94, 0.60, 0.06), roughness=0.30)
        mat_badge = make_mat("Mat_Eng_ServiceBadge", (0.98, 0.68, 0.12), roughness=0.22,
                             emission_color=(0.98, 0.65, 0.10), emission_strength=1.2)
        mat_pants = make_mat("Mat_Eng_CargoPants", (0.19, 0.24, 0.31), roughness=0.56)
        mat_shoe = make_mat("Mat_Eng_SafetyBoot", (0.08, 0.10, 0.14), roughness=0.42)

    rc = RiggedPartCollector()

    # --- A. Pelvis / Hips ---
    pelvis_mat = mat_top if role_key == "Technician" else mat_pants
    rc.add_lofted_tube([
        (0.0, 0.006 * s, 0.845 * s, 0.150 * s, 0.098 * s),
        (0.0, 0.005 * s, 0.895 * s, 0.162 * s, 0.108 * s),
        (0.0, 0.006 * s, 0.965 * s, 0.156 * s, 0.104 * s),
        (0.0, 0.008 * s, 1.040 * s, 0.144 * s, 0.096 * s),
    ], "Hips", pelvis_mat, segs=26, super_exp=2.35)

    # Technician lab coat lower skirt flare (clean open coat aesthetic)
    if role_key == "Technician":
        rc.add_lofted_tube([
            (0.0, 0.006 * s, 0.775 * s, 0.168 * s, 0.112 * s),
            (0.0, 0.006 * s, 0.855 * s, 0.164 * s, 0.110 * s),
            (0.0, 0.007 * s, 0.960 * s, 0.158 * s, 0.106 * s),
        ], "Hips", mat_top, segs=26, super_exp=2.4)

    # --- B. Lumbar Spine / Midriff ---
    rc.add_lofted_tube([
        (0.0, 0.008 * s, 1.025 * s, 0.144 * s, 0.096 * s),
        (0.0, 0.010 * s, 1.115 * s, 0.148 * s, 0.100 * s),
        (0.0, 0.008 * s, 1.205 * s, 0.164 * s, 0.110 * s),
    ], "Spine", mat_top, segs=26, super_exp=2.35)

    # Engineer utility waist belt
    if role_key == "Engineer":
        rc.add_lofted_tube([
            (0.0, 0.007 * s, 1.005 * s, 0.150 * s, 0.101 * s),
            (0.0, 0.007 * s, 1.038 * s, 0.150 * s, 0.101 * s),
        ], "Spine", mat_shoe, segs=26, super_exp=2.35)
        rc.add_rounded_box((0.0, -0.102 * s, 1.022 * s), (0.046 * s, 0.014 * s, 0.032 * s), "Spine", mat_accent)

    # --- C. Sculpted Chest / Upper Torso ---
    rc.add_lofted_tube([
        (0.0, 0.008 * s, 1.195 * s, 0.164 * s, 0.110 * s),
        (0.0, 0.002 * s, 1.285 * s, 0.184 * s, 0.118 * s),
        (0.0, 0.004 * s, 1.365 * s, 0.194 * s, 0.112 * s),
        (0.0, 0.006 * s, 1.415 * s, 0.155 * s, 0.092 * s),
        (0.0, 0.005 * s, 1.440 * s, 0.078 * s, 0.068 * s),
    ], "Chest", mat_top, segs=28, super_exp=2.45)

    # Collar accent V-trim & Role ID Badge on Chest (-Y is Front!)
    rc.add_lofted_tube([
        (0.0, -0.002 * s, 1.412 * s, 0.088 * s, 0.076 * s),
        (0.0, 0.002 * s, 1.444 * s, 0.068 * s, 0.062 * s),
    ], "Chest", mat_accent, segs=22, super_exp=2.2)

    if role_key in ("Technician", "Engineer"):
        # Left chest ID / Smart Service Badge (+X is Character Left!)
        rc.add_rounded_box(
            (0.088 * s, -0.116 * s, 1.315 * s),
            (0.046 * s, 0.010 * s, 0.028 * s),
            "Chest", mat_silver, rot_euler=(math.radians(8), 0, math.radians(-8))
        )
        rc.add_rounded_box(
            (0.088 * s, -0.121 * s, 1.315 * s),
            (0.036 * s, 0.006 * s, 0.014 * s),
            "Chest", mat_badge, rot_euler=(math.radians(8), 0, math.radians(-8))
        )

    # --- D. Neck & Sculpted Studio Head ---
    rc.add_lofted_tube([
        (0.0, 0.004 * s, 1.430 * s, 0.056 * s, 0.054 * s),
        (0.0, 0.002 * s, 1.485 * s, 0.051 * s, 0.050 * s),
        (0.0, 0.000 * s, 1.535 * s, 0.053 * s, 0.052 * s),
    ], "Neck", mat_skin, segs=20)
    rc.add_lofted_tube([
        (0.0, 0.002 * s, 1.472 * s, 0.054 * s, 0.053 * s),
        (0.0, 0.002 * s, 1.486 * s, 0.054 * s, 0.053 * s),
    ], "Neck", mat_silver, segs=20)

    # Sculpted ovoid cranium + jawline (-Y front)
    rc.add_lofted_tube([
        (0.0, -0.010 * s, 1.522 * s, 0.052 * s, 0.062 * s),
        (0.0, -0.014 * s, 1.558 * s, 0.070 * s, 0.086 * s),
        (0.0, -0.008 * s, 1.615 * s, 0.081 * s, 0.098 * s),
        (0.0, -0.004 * s, 1.675 * s, 0.082 * s, 0.100 * s),
        (0.0, 0.002 * s, 1.722 * s, 0.068 * s, 0.084 * s),
        (0.0, 0.005 * s, 1.748 * s, 0.032 * s, 0.040 * s),
    ], "Head", mat_skin, segs=26, super_exp=2.15)

    # Subtle Apple-Vision / Studio Ergonomic Gaze Visor Strip across front brow (-Y)
    rc.add_rounded_box(
        (0.0, -0.093 * s, 1.632 * s),
        (0.118 * s, 0.022 * s, 0.028 * s),
        "Head", mat_visor, rot_euler=(math.radians(4), 0, 0)
    )

    # Patient Special: MRI-Safe Acoustic Hearing-Protection Earmuffs
    if role_key == "Patient":
        for side in (-1.0, 1.0):
            rc.add_ellipsoid(
                (side * 0.086 * s, -0.004 * s, 1.628 * s),
                (0.024 * s, 0.038 * s, 0.048 * s),
                "Head", mat_shoe
            )
            rc.add_ellipsoid(
                (side * 0.076 * s, -0.004 * s, 1.628 * s),
                (0.014 * s, 0.034 * s, 0.043 * s),
                "Head", mat_badge
            )
        # Overhead acoustic headband arch
        for ia in range(11):
            ang = math.radians(-78 + 156 * (ia / 10.0))
            hx = 0.089 * s * math.sin(ang)
            hz = 1.632 * s + 0.124 * s * math.cos(ang)
            rc.add_ellipsoid((hx, -0.002 * s, hz), (0.011 * s, 0.014 * s, 0.011 * s), "Head", mat_accent, u_segs=10, v_segs=8)

    # --- E. Arms, Articulated Joints & Hands ---
    bionic_mats = None
    if role_key == "Engineer":
        bionic_mats = {
            "titan":  make_mat("Mat_Bionic_TitaniumArmor", (0.26, 0.29, 0.34), metallic=0.92, roughness=0.22, coat=0.35),
            "frame":  make_mat("Mat_Bionic_DarkFrame",     (0.075, 0.088, 0.108), metallic=0.82, roughness=0.36),
            "chrome": make_mat("Mat_Bionic_ChromeBearing", (0.80, 0.84, 0.90), metallic=0.96, roughness=0.14),
            "grip":   make_mat("Mat_Bionic_GripPad",       (0.045, 0.050, 0.060), metallic=0.04, roughness=0.76),
            "glow":   make_mat("Mat_Bionic_NeuralGlow",    (0.02, 0.38, 1.00), metallic=0.0, roughness=0.12,
                               emission_color=(0.015, 0.36, 1.00), emission_strength=2.2),
            "halo":   make_mat("Mat_Bionic_NeuralHalo",    (0.01, 0.30, 1.00), metallic=0.0, roughness=0.15,
                               emission_color=(0.01, 0.34, 1.00), emission_strength=1.7, alpha=0.28),
            "red":    make_mat("Mat_Bionic_MicroRed",      (0.90, 0.11, 0.15), metallic=0.15, roughness=0.25,
                               emission_color=(0.92, 0.12, 0.16), emission_strength=1.1),
        }

    for side, tag in ((1.0, "L"), (-1.0, "R")):
        j = joints[tag]

        # Precision brushed-silver shoulder ball joint
        rc.add_ellipsoid(j["sh"], (0.046 * s, 0.046 * s, 0.046 * s), f"UpperArm_{tag}", mat_top)
        rc.add_ellipsoid(j["sh"], (0.038 * s, 0.048 * s, 0.038 * s), f"Clavicle_{tag}", mat_silver)

        # Upper arm (sleeved)
        sleeve_upper_mat = mat_top
        rc.add_oriented_limb(j["sh"], j["el"], [
            (0.04, 0.046 * s, 0.048 * s),
            (0.38, 0.044 * s, 0.046 * s),
            (0.78, 0.038 * s, 0.040 * s),
            (0.95, 0.035 * s, 0.036 * s),
        ], f"UpperArm_{tag}", sleeve_upper_mat, segs=18, super_exp=2.15)

        # Elbow silver joint sphere
        rc.add_ellipsoid(j["el"], (0.035 * s, 0.035 * s, 0.035 * s), f"LowerArm_{tag}", mat_silver)

        # Forearm & Hand Assembly
        if role_key == "Engineer":
            # Sleeve ends cleanly above wrist with a flush chamfered titanium collar transitioning into the gauntlet
            cuff_pt = j["el"].lerp(j["wr"], 0.77)
            cuff_ring_end = j["el"].lerp(j["wr"], 0.805)
            rc.add_oriented_limb(j["el"], cuff_pt, [
                (0.05, 0.038 * s, 0.039 * s),
                (0.55, 0.035 * s, 0.036 * s),
                (0.98, 0.030 * s, 0.032 * s),
            ], f"LowerArm_{tag}", mat_top, segs=18, super_exp=2.15)
            rc.add_oriented_limb(cuff_pt, cuff_ring_end, [
                (0.00, 0.0305 * s, 0.0325 * s),
                (0.50, 0.0295 * s, 0.0315 * s),
                (1.00, 0.0245 * s, 0.0275 * s),
            ], f"LowerArm_{tag}", bionic_mats["titan"], segs=18, super_exp=2.3)
            build_engineer_bionic_hand(rc, j, side, tag, s, bionic_mats)
        else:
            if role_key == "Patient":
                mid_fore = j["el"].lerp(j["wr"], 0.55)
                rc.add_oriented_limb(j["el"], mid_fore, [
                    (0.05, 0.037 * s, 0.038 * s),
                    (0.95, 0.034 * s, 0.035 * s),
                ], f"LowerArm_{tag}", mat_top, segs=18)
                rc.add_oriented_limb(mid_fore, j["wr"], [
                    (0.00, 0.032 * s, 0.033 * s),
                    (0.94, 0.025 * s, 0.028 * s),
                ], f"LowerArm_{tag}", mat_skin, segs=18)
                if tag == "L":
                    wband = j["el"].lerp(j["wr"], 0.88)
                    rc.add_ellipsoid(wband, (0.028 * s, 0.031 * s, 0.012 * s), f"LowerArm_{tag}", mat_badge)
            else:
                cuff_pt = j["el"].lerp(j["wr"], 0.86)
                rc.add_oriented_limb(j["el"], cuff_pt, [
                    (0.05, 0.038 * s, 0.039 * s),
                    (0.55, 0.035 * s, 0.036 * s),
                    (0.98, 0.031 * s, 0.033 * s),
                ], f"LowerArm_{tag}", mat_top, segs=18, super_exp=2.15)
                rc.add_oriented_limb(cuff_pt, j["wr"], [
                    (0.00, 0.027 * s, 0.030 * s),
                    (0.95, 0.024 * s, 0.027 * s),
                ], f"LowerArm_{tag}", mat_skin, segs=16)

            # Wrist joint ring
            rc.add_ellipsoid(j["wr"], (0.025 * s, 0.027 * s, 0.022 * s), f"Hand_{tag}", mat_silver)

            # Sculpted Palm + Thumb + Grouped Fingers
            palm_center = j["wr"].lerp(j["palm"], 0.52)
            rc.add_rounded_box(
                palm_center,
                (0.024 * s, 0.068 * s, 0.082 * s),
                f"Hand_{tag}", mat_skin
            )
            # Thumb
            thumb_p0 = j["wr"] + Vector((0.0, -0.022 * s, -0.018 * s))
            thumb_p1 = j["wr"] + Vector((-side * 0.010 * s, -0.052 * s, -0.065 * s))
            rc.add_oriented_limb(thumb_p0, thumb_p1, [
                (0.0, 0.011 * s, 0.012 * s),
                (1.0, 0.008 * s, 0.009 * s),
            ], f"Hand_{tag}", mat_skin, segs=10)

            # Grouped Middle/Ring/Pinky fingers (slightly relaxed curve)
            grp_p0 = j["palm"] + Vector((0.0, 0.012 * s, 0.002 * s))
            grp_p1 = j["palm"] + Vector((-side * 0.006 * s, 0.010 * s, -0.064 * s))
            rc.add_oriented_limb(grp_p0, grp_p1, [
                (0.0, 0.010 * s, 0.024 * s),
                (1.0, 0.007 * s, 0.019 * s),
            ], f"Hand_{tag}", mat_skin, segs=12, super_exp=2.4)

            # Articulated Index Finger (on `Index_L` / `Index_R` bone for crisp touchscreen tapping & pointing!)
            rc.add_oriented_limb(j["idx_b"], j["idx_t"], [
                (0.0, 0.009 * s, 0.009 * s),
                (0.6, 0.008 * s, 0.008 * s),
                (1.0, 0.0065 * s, 0.0065 * s),
            ], f"Index_{tag}", mat_skin, segs=10)

    # --- F. Legs, Knees & Ergonomic Footwear (Sole strictly at Z = 0.000!) ---
    for side, tag in ((1.0, "L"), (-1.0, "R")):
        j = joints[tag]
        rc.add_ellipsoid(j["hip"], (0.058 * s, 0.058 * s, 0.058 * s), f"UpperLeg_{tag}", mat_pants)
        rc.add_oriented_limb(j["hip"], j["knee"], [
            (0.04, 0.068 * s, 0.072 * s),
            (0.45, 0.062 * s, 0.065 * s),
            (0.95, 0.048 * s, 0.050 * s),
        ], f"UpperLeg_{tag}", mat_pants, segs=20, super_exp=2.2)

        rc.add_ellipsoid(j["knee"], (0.047 * s, 0.049 * s, 0.046 * s), f"LowerLeg_{tag}", mat_silver)

        rc.add_oriented_limb(j["knee"], j["ankle"], [
            (0.05, 0.048 * s, 0.050 * s),
            (0.38, 0.050 * s, 0.053 * s),
            (0.88, 0.038 * s, 0.040 * s),
            (0.98, 0.036 * s, 0.038 * s),
        ], f"LowerLeg_{tag}", mat_pants, segs=20, super_exp=2.15)

        rc.add_ellipsoid(j["ankle"], (0.034 * s, 0.036 * s, 0.032 * s), f"Foot_{tag}", mat_silver)

        # Sculpted shoe with flat sole resting on Z = 0.000 m
        shoe_x = side * 0.095 * s
        rc.add_lofted_tube([
            (shoe_x, -0.055 * s, 0.000, 0.046 * s, 0.118 * s),
            (shoe_x, -0.055 * s, 0.016 * s, 0.048 * s, 0.120 * s),
        ], f"Foot_{tag}", mat_accent if role_key != "Patient" else mat_shoe, segs=20, super_exp=2.5)
        rc.add_lofted_tube([
            (shoe_x, -0.052 * s, 0.015 * s, 0.047 * s, 0.116 * s),
            (shoe_x, -0.046 * s, 0.046 * s, 0.043 * s, 0.104 * s),
            (shoe_x, 0.004 * s, 0.076 * s, 0.036 * s, 0.054 * s),
        ], f"Foot_{tag}", mat_shoe, segs=20, super_exp=2.35)

    mesh_obj = rc.build_skinned_object(f"{role_key}_Body", arm_obj, col)

    # --- G. Service Engineer Special Accessory: Brushed-Aluminum UIH Diagnostic Tablet ---
    if role_key == "Engineer":
        pad_rc = RiggedPartCollector()
        mat_pad_alu = make_mat("Mat_Eng_PadAluminum", (0.76, 0.79, 0.84), metallic=0.90, roughness=0.22)
        mat_pad_scr = make_mat("Mat_Eng_PadScreen", (0.05, 0.14, 0.24), metallic=0.10, roughness=0.08, coat=1.0,
                               emission_color=(0.08, 0.62, 0.92), emission_strength=1.65)
        # Positioned strictly in Left Hand ergonomic C-grip web space relative to wrist (`Hand_L`):
        #   Back plate at a = +0.0185 (4 fingers brace behind at a <= +0.017, ZERO penetration!)
        #   Front face at a = +0.0285 (Left Thumb lifts over proximal edge c = +0.044 onto front bezel!)
        jl = joints["L"]
        pad_c = jl["wr"] + Vector((-0.025 * s, -0.012 * s, -0.162 * s))
        pad_rc.add_rounded_box(pad_c, (0.010 * s, 0.172 * s, 0.228 * s), "Hand_L", mat_pad_alu)
        pad_rc.add_rounded_box(
            pad_c + Vector((-0.0046 * s, 0.0, -0.006 * s)),
            (0.003 * s, 0.152 * s, 0.198 * s),
            "Hand_L", mat_pad_scr
        )
        pad_rc.build_skinned_object("Engineer_Diagnostic_Pad", arm_obj, col)

    return arm_obj, mesh_obj


def export_single_role(role_key: str, height_m: float, filename: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

    build_character(role_key, height_m, scene.collection)
    bpy.context.view_layer.update()

    os.makedirs(OUT_MODELS_DIR, exist_ok=True)
    out_path = os.path.join(OUT_MODELS_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_skins=True,
        export_materials='EXPORT',
        export_normals=True,
        export_lights=False,
        export_cameras=False,
        export_draco_mesh_compression_enable=False,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[UIH Human Crew] Exported {role_key} ({height_m:.2f}m) -> {out_path} ({size_kb:.1f} KB)")


def save_combined_studio_blend():
    """Saves all 3 rigged characters side-by-side in `blender/human_crew.blend` for secondary editing."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

    specs = [
        ("Technician", 1.74, -0.75),
        ("Patient", 1.70, 0.0),
        ("Engineer", 1.78, 0.75),
    ]
    for role_key, h, x_off in specs:
        col = bpy.data.collections.new(f"Crew_{role_key}")
        scene.collection.children.link(col)
        arm, _ = build_character(role_key, h, col)
        arm.location.x = x_off

    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[UIH Human Crew] Saved editable Blender source: {BLEND_OUT}")


if __name__ == "__main__":
    export_single_role("Technician", 1.74, "human_technician.glb")
    export_single_role("Patient", 1.70, "human_patient.glb")
    export_single_role("Engineer", 1.78, "human_engineer.glb")
    save_combined_studio_blend()
