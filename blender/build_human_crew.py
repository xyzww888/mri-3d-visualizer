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
             emission_color=None, emission_strength=0.0):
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
        add_bone(f"Index_{tag}", idx_base, idx_tip, f"Hand_{tag}")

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

        # Forearm (full sleeve for Engineer/Technician coat, 3/4 comfort sleeve + skin wrist for Patient)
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
        # Positioned cleanly in Engineer's Left Hand (`Hand_L`, +X side) so when Left Arm raises, screen faces Engineer!
        jl = joints["L"]
        pad_c = jl["palm"] + Vector((-0.024 * s, -0.058 * s, -0.025 * s))
        pad_rc.add_rounded_box(pad_c, (0.012 * s, 0.175 * s, 0.235 * s), "Hand_L", mat_pad_alu)
        pad_rc.add_rounded_box(
            pad_c + Vector((-0.0055 * s, 0.0, 0.0)),
            (0.004 * s, 0.155 * s, 0.212 * s),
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
