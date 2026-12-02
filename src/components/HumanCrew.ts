import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { CREW_MODEL_PATHS, DeviceProfile, MODEL_CONFIG } from '../config/constants';
import { LoadedModelResult } from './ModelLoader';
import { Viewer } from '../core/Viewer';

export type CrewRole = 'technician' | 'patient' | 'engineer';
export type CrewWorkflowMode = 'idle' | 'clinical_scan' | 'service_maint';
export type CameraControlMode = 'orbit' | 'third_person' | 'first_person';

export interface ProximityAction {
  key: 'E' | 'F';
  label: string;
  execute: () => void;
}

export interface CrewHUDState {
  activeRole: CrewRole;
  cameraMode: CameraControlMode;
  workflowMode: CrewWorkflowMode;
  isPatientOnBed: boolean;
  statusLabel: string;
  proximityActions: ProximityAction[];
}

export interface CrewWorkflowCallbacks {
  getBedProgress: () => number;
  isLaserOn: () => boolean;
  areCoilsMounted: () => boolean;
  isCutawayOn: () => boolean;
  isRotorSpinning: () => boolean;
  isTandemSeparated: () => boolean;
  onEnsureBedOut: () => void;
  onToggleBed: () => void;
  onAdvanceBed: (inBore: boolean) => void;
  onSetCoils: (mounted: boolean) => void;
  onSetLaser: (enabled: boolean) => void;
  onEnterServiceState: (active: boolean) => void;
  onToggleRotor: () => void;
  onToggleTandem: () => void;
  onHUDStateChange?: (state: CrewHUDState) => void;
}

interface BoneRestState {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  restCharQuat: THREE.Quaternion;
  restCharPos: THREE.Vector3;
}

interface ArmChainInfo {
  upper: BoneRestState;
  lower: BoneRestState;
  hand: BoneRestState;
  index?: BoneRestState;
  clavicle?: BoneRestState;
  lenUpper: number;
  lenLower: number;
  lenTip: number;
  restDirUpper: THREE.Vector3;
  restDirLower: THREE.Vector3;
  restDirHand: THREE.Vector3;
}

interface ManualGestureState {
  kind: 'screen_tap' | 'bedside_work' | 'service_probe';
  elapsed: number;
  duration: number;
  faceYaw: number;
  targetA: THREE.Vector3;
  targetB: THREE.Vector3;
  fired: boolean;
  onFire: () => void;
}

export type BionicGraspPose =
  | 'open'
  | 'relaxed'
  | 'tablet_hold'
  | 'point_tap'
  | 'pinch'
  | 'tool_grip'
  | 'power_grip'
  | 'fist';

interface FingerBoneRig {
  state: BoneRestState;
  localFlexAxis: THREE.Vector3;
  localSplayAxis: THREE.Vector3;
  localRollAxis: THREE.Vector3;
}

interface HandFingerRig {
  index: [FingerBoneRig, FingerBoneRig, FingerBoneRig];
  middle: [FingerBoneRig, FingerBoneRig, FingerBoneRig];
  ring: [FingerBoneRig, FingerBoneRig, FingerBoneRig];
  pinky: [FingerBoneRig, FingerBoneRig, FingerBoneRig];
  thumb: [FingerBoneRig, FingerBoneRig, FingerBoneRig];
}

// 21-DOF biomechanical grasp vectors (degrees):
// [idxMcp, idxPip, idxDip, idxSplay,
//  midMcp, midPip, midDip, midSplay,
//  rngMcp, rngPip, rngDip, rngSplay,
//  pnkMcp, pnkPip, pnkDip, pnkSplay,
//  thLift, thSweep, thRoll, thMcp, thIp]
// Thumb CMC decomposition:
//   thLift  (+): palmar abduction — lifts thumb forward/out in front of palm at fingertip height
//   thSweep (+): medial opposition — sweeps lifted thumb across toward Index/Middle
//   thRoll  (+): pronation — rotates matte-black tactile thumb pad face-to-face with fingertips
const BIONIC_GRASP_PRESETS: Record<BionicGraspPose, readonly number[]> = {
  open: [
    3,  5,  4,  4,
    4,  6,  4,  0,
    5,  7,  5, -3,
    6,  8,  6, -6,
    4, -4,  4,  4,  5
  ],
  relaxed: [
    16, 22, 13,  1,
    21, 28, 16,  0,
    27, 34, 19, -1,
    33, 42, 23, -2,
    18,  8, 14, 12, 12
  ],
  tablet_hold: [
     4,  5,  3,  2,
     4,  5,  3,  0,
     4,  6,  3, -2,
     5,  7,  4, -4,
    30, 10, 28, 18, 16
  ],
  point_tap: [
     4,  5,  3,  2,
    56, 74, 44, -1,
    66, 82, 50, -2,
    74, 88, 54, -3,
    36, 24, 28, 22, 18
  ],
  pinch: [
    50, 56, 36, -3,
    46, 54, 34,  1,
    58, 72, 44, -1,
    66, 80, 48, -2,
    30, 14, 34, 14, 14
  ],
  tool_grip: [
    50, 66, 44, -1,
    56, 72, 48,  0,
    60, 76, 50,  0,
    66, 80, 52,  1,
    46, 24, 34, 26, 24
  ],
  power_grip: [
    62, 82, 52, -2,
    66, 86, 56,  0,
    70, 90, 58,  1,
    74, 92, 60,  2,
    52, 32, 40, 30, 26
  ],
  fist: [
    76, 94, 62, -2,
    80, 96, 64,  0,
    82, 96, 64,  1,
    85, 96, 64,  2,
    56, 36, 44, 34, 30
  ]
};

const ROLE_COLORS: Record<CrewRole, number> = {
  technician: 0x0284c7,
  patient: 0xd97706,
  engineer: 0xf59e0b
};

/**
 * Wraps a single 1:1 rigged humanoid GLB character with Character-Space
 * Euler posing, Head Look-At, and 2-Bone Analytical Arm IK.
 */
export class RiggedHumanActor {
  public readonly role: CrewRole;
  public readonly root: THREE.Group;
  public readonly modelRoot: THREE.Object3D;
  public readonly baseHeightMeters: number;
  public shadowDisc: THREE.Mesh | null = null;
  public diagnosticPadMat: THREE.MeshStandardMaterial | null = null;
  public bionicNeuralMat: THREE.MeshStandardMaterial | null = null;

  private bones = new Map<string, BoneRestState>();
  private armChains: Partial<Record<'L' | 'R', ArmChainInfo>> = {};
  private fingerRigs: Partial<Record<'L' | 'R', HandFingerRig>> = {};
  private graspState: Record<'L' | 'R', number[]> = {
    L: [...BIONIC_GRASP_PRESETS.tablet_hold],
    R: [...BIONIC_GRASP_PRESETS.relaxed]
  };
  private allMeshes: THREE.Mesh[] = [];

  private _rootWorldQ = new THREE.Quaternion();
  private _rootWorldQInv = new THREE.Quaternion();
  private _parentWorldQ = new THREE.Quaternion();
  private _parentCharQ = new THREE.Quaternion();
  private _deltaQ = new THREE.Quaternion();
  private _desiredCharQ = new THREE.Quaternion();
  private _desiredLocalQ = new THREE.Quaternion();
  private _qFingerA = new THREE.Quaternion();
  private _qFingerB = new THREE.Quaternion();
  private _qFingerC = new THREE.Quaternion();
  private _euler = new THREE.Euler();
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();
  private _v4 = new THREE.Vector3();

  constructor(role: CrewRole, gltfScene: THREE.Object3D, baseHeightMeters: number, shadowTex?: THREE.Texture) {
    this.role = role;
    this.baseHeightMeters = baseHeightMeters;
    this.root = new THREE.Group();
    this.root.name = `HumanActor_${role}`;
    this.modelRoot = gltfScene;
    this.root.add(this.modelRoot);

    if (shadowTex) {
      const discGeo = new THREE.PlaneGeometry(0.72, 0.72);
      const discMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.26,
        depthWrite: false
      });
      this.shadowDisc = new THREE.Mesh(discGeo, discMat);
      this.shadowDisc.rotation.x = -Math.PI / 2;
      this.shadowDisc.position.y = 0.0022;
      this.root.add(this.shadowDisc);
    }

    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.set(1, 1, 1);
    this.root.updateMatrixWorld(true);

    const bbox = new THREE.Box3().setFromObject(this.modelRoot);
    if (isFinite(bbox.min.y) && Math.abs(bbox.min.y) > 0.0005) {
      this.modelRoot.position.y -= bbox.min.y;
      this.root.updateMatrixWorld(true);
    }

    this.modelRoot.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const bone = obj as THREE.Bone;
        const restCharQuat = new THREE.Quaternion();
        const restCharPos = new THREE.Vector3();
        bone.getWorldQuaternion(restCharQuat);
        bone.getWorldPosition(restCharPos);
        this.bones.set(bone.name, {
          bone,
          restLocalQuat: bone.quaternion.clone(),
          restLocalPos: bone.position.clone(),
          restCharQuat,
          restCharPos
        });
      }

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        this.allMeshes.push(mesh);

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (std && (std.name || '').includes('Mat_Eng_PadScreen')) {
            this.diagnosticPadMat = std;
          }
          if (std && (std.name || '').includes('Mat_Bionic_NeuralGlow')) {
            this.bionicNeuralMat = std;
          }
          if (std && (std.name || '').includes('Mat_Bionic_NeuralHalo')) {
            std.transparent = true;
            std.depthWrite = false;
            std.blending = THREE.AdditiveBlending;
            std.opacity = 0.34;
            std.needsUpdate = true;
          }
        });
      }
    });

    this.initArmChain('L');
    this.initArmChain('R');
    this.initFingerRig('L');
    this.initFingerRig('R');
  }

  private initArmChain(side: 'L' | 'R') {
    const upper = this.bones.get(`UpperArm_${side}`);
    const lower = this.bones.get(`LowerArm_${side}`);
    const hand = this.bones.get(`Hand_${side}`);
    const index = this.bones.get(`Index_${side}`);
    const clavicle = this.bones.get(`Clavicle_${side}`);
    if (!upper || !lower || !hand) return;

    const lenUpper = lower.restCharPos.distanceTo(upper.restCharPos);
    const lenLower = hand.restCharPos.distanceTo(lower.restCharPos);
    const lenTip = index
      ? index.restCharPos.distanceTo(hand.restCharPos) + 0.078
      : 0.145;

    const restDirUpper = lower.restCharPos.clone().sub(upper.restCharPos).normalize();
    const restDirLower = hand.restCharPos.clone().sub(lower.restCharPos).normalize();
    const restDirHand = index
      ? index.restCharPos.clone().sub(hand.restCharPos).normalize()
      : new THREE.Vector3(0, -1, 0);

    this.armChains[side] = {
      upper,
      lower,
      hand,
      index,
      clavicle,
      lenUpper,
      lenLower,
      lenTip,
      restDirUpper,
      restDirLower,
      restDirHand
    };
  }

  private initFingerRig(side: 'L' | 'R') {
    const sideSign = side === 'L' ? 1 : -1;
    // Exact glTF rest-pose hand frame (+X Left, -X Right, +Z Front/Radial, -Y Down/Distal)
    const uPalm = new THREE.Vector3(-sideSign, 0, 0);
    const uRad = new THREE.Vector3(0, 0, 1);
    const uDist = new THREE.Vector3(0, -1, 0);
    const thumbPalm = uPalm.clone().multiplyScalar(0.64).addScaledVector(uRad, -0.77).normalize();
    // Medial sweep direction across the front of the palm toward Index/Middle (keeps thumb high near fingertips!)
    const thumbSweepTarget = uRad.clone().multiplyScalar(-0.92).addScaledVector(uDist, 0.38).normalize();

    const makeBoneRig = (name: string, isThumb: boolean, isThumbCmc: boolean): FingerBoneRig | null => {
      const st = this.bones.get(name);
      if (!st) return null;
      // In Blender->glTF export, bone local +Y is strictly head->tail direction
      const d = new THREE.Vector3(0, 1, 0).applyQuaternion(st.restCharQuat).normalize();
      // For Thumb1 CMC: flexAxis = palmar abduction (lifts thumb straight out toward +uPalm!)
      const targetP = isThumbCmc ? uPalm : isThumb ? thumbPalm : uPalm;
      const pProj = targetP.clone().addScaledVector(d, -targetP.dot(d));
      if (pProj.lengthSq() < 1e-6) pProj.copy(uPalm);
      pProj.normalize();

      // Exact mechanical hinge axis: rotating +angle around cross(d, p) rotates d straight toward +p
      const flexChar = new THREE.Vector3().crossVectors(d, pProj).normalize();
      // For Thumb1 CMC: splayAxis = medial sweep toward thumbSweepTarget (-uRad + distal);
      // For fingers: splayAxis = radial spread toward +uRad
      const splayChar = isThumbCmc
        ? new THREE.Vector3().crossVectors(d, thumbSweepTarget).normalize()
        : new THREE.Vector3().crossVectors(d, uRad).normalize();
      // Exact thumb pronation roll axis: +angle turns thumb pad face-to-face with Index/Middle fingertips
      const rollSign = Math.sign(new THREE.Vector3().crossVectors(thumbPalm, uPalm).dot(d)) || 1;
      const rollChar = d.clone().multiplyScalar(rollSign);

      const invRestCharQ = st.restCharQuat.clone().invert();
      return {
        state: st,
        localFlexAxis: flexChar.applyQuaternion(invRestCharQ).normalize(),
        localSplayAxis: splayChar.applyQuaternion(invRestCharQ).normalize(),
        localRollAxis: rollChar.applyQuaternion(invRestCharQ).normalize()
      };
    };

    const buildTriplet = (
      names: [string, string, string],
      isThumb = false
    ): [FingerBoneRig, FingerBoneRig, FingerBoneRig] | null => {
      const r0 = makeBoneRig(names[0], isThumb, isThumb);
      const r1 = makeBoneRig(names[1], isThumb, false);
      const r2 = makeBoneRig(names[2], isThumb, false);
      if (!r0 || !r1 || !r2) return null;
      return [r0, r1, r2];
    };

    const index = buildTriplet([`Index_${side}`, `Index2_${side}`, `Index3_${side}`]);
    const middle = buildTriplet([`Middle1_${side}`, `Middle2_${side}`, `Middle3_${side}`]);
    const ring = buildTriplet([`Ring1_${side}`, `Ring2_${side}`, `Ring3_${side}`]);
    const pinky = buildTriplet([`Pinky1_${side}`, `Pinky2_${side}`, `Pinky3_${side}`]);
    const thumb = buildTriplet([`Thumb1_${side}`, `Thumb2_${side}`, `Thumb3_${side}`], true);

    if (index && middle && ring && pinky && thumb) {
      this.fingerRigs[side] = { index, middle, ring, pinky, thumb };
    }
  }

  public hasBionicFingerRig(side: 'L' | 'R'): boolean {
    return !!this.fingerRigs[side];
  }

  /**
   * Smoothly drives all 15 articulated phalanx joints on one bionic hand
   * using exact local bearing-hinge axis-angle rotations (zero gimbal lock, zero mesh tear).
   */
  public applyBionicGrasp(
    side: 'L' | 'R',
    pose: BionicGraspPose,
    delta: number,
    elapsed: number,
    immediate = false
  ) {
    const rig = this.fingerRigs[side];
    if (!rig) return;

    const target = BIONIC_GRASP_PRESETS[pose];
    const cur = this.graspState[side];
    const alpha = immediate ? 1.0 : 1.0 - Math.exp(-Math.max(0.001, delta) * 9.5);
    for (let i = 0; i < target.length; i++) {
      cur[i] += (target[i] - cur[i]) * alpha;
    }

    const D2R = Math.PI / 180;
    // Subtle living bionic micro-servo breathing (attenuated during tight grips/tablet hold)
    const microAmp = pose === 'relaxed' || pose === 'open' ? 1.15 : 0.45;

    const applyJoint = (joint: FingerBoneRig, flexDeg: number, splayDeg = 0, rollDeg = 0) => {
      const q = joint.state.bone.quaternion;
      q.copy(joint.state.restLocalQuat);
      // Order: restLocal * qFlex * qSplay * qRoll -> applies axial roll FIRST on the unbent bone
      // (pure pronation, zero cone deflection!), then medial sweep, then palmar lift/flexion!
      if (Math.abs(flexDeg) > 0.01) {
        this._qFingerA.setFromAxisAngle(joint.localFlexAxis, flexDeg * D2R);
        q.multiply(this._qFingerA);
      }
      if (Math.abs(splayDeg) > 0.01) {
        this._qFingerB.setFromAxisAngle(joint.localSplayAxis, splayDeg * D2R);
        q.multiply(this._qFingerB);
      }
      if (Math.abs(rollDeg) > 0.01) {
        this._qFingerC.setFromAxisAngle(joint.localRollAxis, rollDeg * D2R);
        q.multiply(this._qFingerC);
      }
      joint.state.bone.updateMatrix();
    };

    const fingers: Array<{ joints: [FingerBoneRig, FingerBoneRig, FingerBoneRig]; offset: number; phase: number }> = [
      { joints: rig.index, offset: 0, phase: 0.0 },
      { joints: rig.middle, offset: 4, phase: 0.55 },
      { joints: rig.ring, offset: 8, phase: 1.1 },
      { joints: rig.pinky, offset: 12, phase: 1.65 }
    ];

    for (const f of fingers) {
      const m = Math.sin(elapsed * 2.1 + f.phase) * microAmp;
      applyJoint(f.joints[0], cur[f.offset] + m * 0.6, cur[f.offset + 3]);
      applyJoint(f.joints[1], cur[f.offset + 1] + m);
      applyJoint(f.joints[2], cur[f.offset + 2] + m * 0.7);
    }

    // Opposable Thumb: CMC opposition + abduction + pronation roll -> MCP flexion -> IP pad press
    const tm = Math.sin(elapsed * 1.9 + 2.2) * microAmp * 0.7;
    applyJoint(rig.thumb[0], cur[16] + tm * 0.5, cur[17], cur[18]);
    applyJoint(rig.thumb[1], cur[19] + tm * 0.8);
    applyJoint(rig.thumb[2], cur[20] + tm * 0.6);
  }

  public getBoneWorldPosition(boneName: string, out: THREE.Vector3): THREE.Vector3 {
    const st = this.bones.get(boneName);
    if (!st) return this.root.getWorldPosition(out);
    st.bone.updateWorldMatrix(true, false);
    return st.bone.getWorldPosition(out);
  }

  public setHeadHiddenForFirstPerson(hidden: boolean) {
    const head = this.bones.get('Head');
    if (head) {
      head.bone.scale.setScalar(hidden ? 0.0001 : 1.0);
      head.bone.updateMatrix();
    }
  }

  public resetPose() {
    this.bones.forEach((st) => {
      st.bone.quaternion.copy(st.restLocalQuat);
      st.bone.position.copy(st.restLocalPos);
      st.bone.scale.setScalar(1.0);
    });
  }

  public setHipsOffset(dx: number, dy: number, dz: number) {
    const hips = this.bones.get('Hips');
    if (!hips) return;
    hips.bone.position.set(
      hips.restLocalPos.x + dx,
      hips.restLocalPos.y + dy,
      hips.restLocalPos.z + dz
    );
  }

  public applyCharEuler(
    boneName: string,
    rx: number,
    ry: number,
    rz: number,
    weight = 1.0,
    order: THREE.EulerOrder = 'YXZ'
  ) {
    const st = this.bones.get(boneName);
    if (!st || weight <= 0) return;

    this._euler.set(rx, ry, rz, order);
    this._deltaQ.setFromEuler(this._euler);
    this.applyCharDeltaQuat(st, this._deltaQ, weight);
  }

  private applyCharDeltaQuat(st: BoneRestState, deltaCharQ: THREE.Quaternion, weight = 1.0) {
    this.root.updateWorldMatrix(true, false);
    this.root.getWorldQuaternion(this._rootWorldQ);
    this._rootWorldQInv.copy(this._rootWorldQ).invert();

    if (st.bone.parent) {
      st.bone.parent.updateWorldMatrix(true, false);
      st.bone.parent.getWorldQuaternion(this._parentWorldQ);
      this._parentCharQ.multiplyQuaternions(this._rootWorldQInv, this._parentWorldQ);
    } else {
      this._parentCharQ.identity();
    }

    this._desiredCharQ.multiplyQuaternions(deltaCharQ, st.restCharQuat);
    this._desiredLocalQ.copy(this._parentCharQ).invert().multiply(this._desiredCharQ);

    if (weight >= 0.999) {
      st.bone.quaternion.copy(this._desiredLocalQ);
    } else {
      st.bone.quaternion.slerp(this._desiredLocalQ, Math.max(0, Math.min(1, weight)));
    }
    st.bone.updateMatrix();
  }

  public lookAtWorld(worldTarget: THREE.Vector3, weight = 1.0) {
    if (weight <= 0.001) return;
    const head = this.bones.get('Head');
    if (!head) return;

    this.root.updateWorldMatrix(true, false);
    head.bone.updateWorldMatrix(true, false);

    const targetChar = this._v1.copy(worldTarget);
    this.root.worldToLocal(targetChar);

    const headChar = this._v2;
    head.bone.getWorldPosition(headChar);
    this.root.worldToLocal(headChar);

    const dir = this._v3.subVectors(targetChar, headChar);
    if (dir.lengthSq() < 1e-4) return;
    dir.normalize();

    const rawYaw = Math.atan2(dir.x, Math.max(0.08, dir.z));
    const rawPitch = -Math.asin(Math.max(-0.85, Math.min(0.85, dir.y)));

    const yaw = THREE.MathUtils.clamp(rawYaw, -0.95, 0.95);
    const pitch = THREE.MathUtils.clamp(rawPitch, -0.58, 0.58);

    this.applyCharEuler('Neck', pitch * 0.35, yaw * 0.35, 0, weight);
    this.applyCharEuler('Head', pitch * 0.65, yaw * 0.65, 0, weight);
  }

  public solveArmIKWorld(
    side: 'L' | 'R',
    worldTarget: THREE.Vector3,
    weight = 1.0,
    useIndexTip = true
  ) {
    if (weight <= 0.001) return;
    const chain = this.armChains[side];
    if (!chain) return;

    this.root.updateWorldMatrix(true, false);

    const targetChar = this._v1.copy(worldTarget);
    this.root.worldToLocal(targetChar);

    if (chain.clavicle) {
      const lift = THREE.MathUtils.clamp((targetChar.y - 1.25) * 0.22, -0.06, 0.14);
      const protract = THREE.MathUtils.clamp((targetChar.z - 0.18) * 0.20, 0.0, 0.14);
      const sign = side === 'L' ? 1 : -1;
      this.applyCharEuler(
        `Clavicle_${side}`,
        0,
        -sign * protract,
        sign * lift,
        weight * 0.75
      );
    }

    chain.upper.bone.updateWorldMatrix(true, false);
    const shoulderChar = this._v2;
    chain.upper.bone.getWorldPosition(shoulderChar);
    this.root.worldToLocal(shoulderChar);

    const reachVec = this._v3.subVectors(targetChar, shoulderChar);
    if (reachVec.lengthSq() < 1e-5) return;

    const handDir = this._v4
      .copy(reachVec)
      .normalize()
      .lerp(new THREE.Vector3(0, 0.10, 0.95), 0.28)
      .normalize();

    const tipOffset = useIndexTip ? chain.lenTip : chain.lenTip * 0.45;
    const wristTarget = targetChar.clone().addScaledVector(handDir, -tipOffset);

    const sw = wristTarget.clone().sub(shoulderChar);
    const L1 = chain.lenUpper;
    const L2 = chain.lenLower;
    const minReach = Math.abs(L1 - L2) + 0.02;
    const maxReach = (L1 + L2) * 0.985;
    const dist = THREE.MathUtils.clamp(sw.length(), minReach, maxReach);
    const u = sw.normalize();

    const cosAlpha = THREE.MathUtils.clamp(
      (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist),
      -1.0,
      1.0
    );
    const sinAlpha = Math.sqrt(Math.max(0, 1.0 - cosAlpha * cosAlpha));

    const poleHint = new THREE.Vector3(side === 'L' ? 0.42 : -0.42, -0.82, -0.36).normalize();
    const perp = poleHint.addScaledVector(u, -poleHint.dot(u));
    if (perp.lengthSq() < 1e-5) {
      perp.set(side === 'L' ? 1 : -1, 0, 0);
    } else {
      perp.normalize();
    }

    const elbowChar = shoulderChar
      .clone()
      .addScaledVector(u, L1 * cosAlpha)
      .addScaledVector(perp, L1 * sinAlpha);
    const clampedWristChar = shoulderChar.clone().addScaledVector(u, dist);

    const dirUpper = elbowChar.clone().sub(shoulderChar).normalize();
    const dirLower = clampedWristChar.clone().sub(elbowChar).normalize();

    const qUpperDelta = new THREE.Quaternion().setFromUnitVectors(chain.restDirUpper, dirUpper);
    this.applyCharDeltaQuat(chain.upper, qUpperDelta, weight);

    this.root.getWorldQuaternion(this._rootWorldQ);
    this._rootWorldQInv.copy(this._rootWorldQ).invert();
    chain.upper.bone.updateWorldMatrix(true, false);
    const upperWorldQ = new THREE.Quaternion();
    chain.upper.bone.getWorldQuaternion(upperWorldQ);
    const actualUpperCharQ = this._rootWorldQInv.clone().multiply(upperWorldQ);
    const actualUpperDelta = actualUpperCharQ
      .clone()
      .multiply(chain.upper.restCharQuat.clone().invert());

    const rotatedLowerRestDir = chain.restDirLower.clone().applyQuaternion(actualUpperDelta);
    const qLowerDelta = new THREE.Quaternion()
      .setFromUnitVectors(rotatedLowerRestDir, dirLower)
      .multiply(actualUpperDelta);
    this.applyCharDeltaQuat(chain.lower, qLowerDelta, weight);

    chain.lower.bone.updateWorldMatrix(true, false);
    const lowerWorldQ = new THREE.Quaternion();
    chain.lower.bone.getWorldQuaternion(lowerWorldQ);
    const actualLowerCharQ = this._rootWorldQInv.clone().multiply(lowerWorldQ);
    const actualLowerDelta = actualLowerCharQ
      .clone()
      .multiply(chain.lower.restCharQuat.clone().invert());

    const rotatedHandRestDir = chain.restDirHand.clone().applyQuaternion(actualLowerDelta);
    const qHandDelta = new THREE.Quaternion()
      .setFromUnitVectors(rotatedHandRestDir, handDir)
      .multiply(actualLowerDelta);
    this.applyCharDeltaQuat(chain.hand, qHandDelta, weight * 0.9);

    if (useIndexTip && chain.index && !this.fingerRigs[side]) {
      this.applyCharEuler(`Index_${side}`, -0.14, 0, 0, weight);
    }
  }

  public setWireframe(wf: boolean) {
    this.allMeshes.forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        if (mat && 'wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = wf;
        }
      });
    });
  }
}

/**
 * Coordinates the 3 real-scale human roles (Technician, Patient, Service Engineer),
 * interactive WASD / Click-to-Walk locomotion, obstacle collision sliding,
 * proximity equipment actions (E / F), 3 camera modes, and automated workflows.
 */
export class HumanCrewManager {
  public readonly crewGroup: THREE.Group;
  public technician: RiggedHumanActor | null = null;
  public patient: RiggedHumanActor | null = null;
  public engineer: RiggedHumanActor | null = null;

  private viewer: Viewer;
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private shadowTex: THREE.CanvasTexture;

  private selectionRing: THREE.Mesh;
  private walkMarkerRing: THREE.Mesh;

  private currentProfile: DeviceProfile | null = null;
  private currentModel: LoadedModelResult | null = null;
  private callbacks: CrewWorkflowCallbacks;

  private roleVisible: Record<CrewRole, boolean> = {
    technician: true,
    patient: true,
    engineer: true
  };
  private activeRole: CrewRole = 'technician';
  private cameraMode: CameraControlMode = 'orbit';
  private isPatientOnBed = true;
  private pendingDismountAfterBed = false;

  private techHeightMeters = 1.74;
  private workflowMode: CrewWorkflowMode = 'idle';
  private workflowTime = 0;
  private statusLabel = 'WASD 自由走动 · 双击地面移动 · 靠近设备按 E/F 操作';

  // Manual Locomotion & Point-to-Walk state
  private pressedKeys = new Set<string>();
  private navTarget: THREE.Vector3 | null = null;
  private walkCyclePhase: Record<CrewRole, number> = { technician: 0, patient: 0, engineer: 0 };
  private walkSpeedBlend: Record<CrewRole, number> = { technician: 0, patient: 0, engineer: 0 };
  private manualGesture: Record<CrewRole, ManualGestureState | null> = {
    technician: null,
    patient: null,
    engineer: null
  };
  private currentProximityActions: ProximityAction[] = [];
  private lastActionsSignature = '';

  // Camera Follow / First-Person Look state
  private tpYaw = 0.0;
  private tpPitch = 0.25;
  private tpDistance = 2.35;
  private fpYaw = 0.0;
  private fpPitch = -0.05;
  private fpSupineYaw = 0.0;
  private fpSupinePitch = 0.12;
  private isPointerDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Scripted clinical workflow triggers
  private coilsTriggered = false;
  private laserTriggered = false;
  private bedTriggered = false;
  private engWalkAlpha = 0;
  private externalEngTask: {
    pos: THREE.Vector3;
    yaw: number;
    ikTarget: THREE.Vector3;
    graspMode?: BionicGraspPose;
  } | null = null;
  private engineerGraspPreview: BionicGraspPose | null = null;

  private _tmpTargetA = new THREE.Vector3();
  private _tmpTargetB = new THREE.Vector3();
  private _tmpCamPos = new THREE.Vector3();
  private _tmpCamLook = new THREE.Vector3();

  constructor(viewer: Viewer, callbacks: CrewWorkflowCallbacks) {
    this.viewer = viewer;
    this.callbacks = callbacks;
    this.crewGroup = new THREE.Group();
    this.crewGroup.name = 'UIH_Human_Crew_Group';
    viewer.scene.add(this.crewGroup);

    this.gltfLoader = new GLTFLoader();
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(MODEL_CONFIG.dracoDecoderPath);
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.shadowTex = this.createContactShadowTexture();

    // Active Controlled Character Ground Indicator Ring
    const ringGeo = new THREE.RingGeometry(0.25, 0.288, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: ROLE_COLORS.technician,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.004;
    this.crewGroup.add(this.selectionRing);

    // Double-Click Floor Destination Marker
    const markerGeo = new THREE.RingGeometry(0.12, 0.16, 36);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    this.walkMarkerRing = new THREE.Mesh(markerGeo, markerMat);
    this.walkMarkerRing.rotation.x = -Math.PI / 2;
    this.walkMarkerRing.position.y = 0.005;
    this.walkMarkerRing.visible = false;
    this.crewGroup.add(this.walkMarkerRing);

    this.bindInputEvents();
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
    grad.addColorStop(0.0, 'rgba(15, 23, 42, 0.90)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.36)');
    grad.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
  }

  private bindInputEvents() {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const code = e.code;
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight'
      ) {
        if (code.startsWith('Arrow')) e.preventDefault();
        this.pressedKeys.add(code);
        this.navTarget = null;
        this.walkMarkerRing.visible = false;

        if (this.workflowMode !== 'idle') {
          this.stopWorkflow(true);
          this.setStatus('已接管手动移动控制');
        }
        return;
      }

      if (e.repeat) return;

      if (code === 'Digit1') {
        this.setActiveRole('technician');
      } else if (code === 'Digit2') {
        this.setActiveRole('patient');
      } else if (code === 'Digit3') {
        this.setActiveRole('engineer');
      } else if (code === 'KeyV') {
        this.cycleCameraMode();
      } else if (code === 'KeyE') {
        this.triggerProximityKey('E');
      } else if (code === 'KeyF') {
        this.triggerProximityKey('F');
      }
    });

    window.addEventListener('keyup', (e) => {
      this.pressedKeys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.pressedKeys.clear();
      this.isPointerDragging = false;
    });

    const canvas = this.viewer.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.cameraMode !== 'orbit' && e.button === 0) {
        this.isPointerDragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isPointerDragging || this.cameraMode === 'orbit') return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (this.cameraMode === 'third_person') {
        this.tpYaw -= dx * 0.0055;
        this.tpPitch = THREE.MathUtils.clamp(this.tpPitch + dy * 0.0045, -0.05, 0.88);
      } else if (this.cameraMode === 'first_person') {
        if (this.activeRole === 'patient' && this.isPatientOnBed) {
          this.fpSupineYaw = THREE.MathUtils.clamp(this.fpSupineYaw - dx * 0.0045, -1.15, 1.15);
          this.fpSupinePitch = THREE.MathUtils.clamp(this.fpSupinePitch - dy * 0.0045, -0.82, 0.92);
        } else {
          this.fpYaw -= dx * 0.0045;
          this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - dy * 0.0045, -1.12, 1.02);
          const actor = this.getActor(this.activeRole);
          if (actor) {
            actor.root.rotation.y = this.fpYaw;
          }
        }
      }
    });

    window.addEventListener('pointerup', () => {
      this.isPointerDragging = false;
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.cameraMode === 'third_person') {
          e.preventDefault();
          this.tpDistance = THREE.MathUtils.clamp(this.tpDistance + e.deltaY * 0.0022, 1.35, 4.6);
        }
      },
      { passive: false }
    );
  }

  private loadSingleActor(role: CrewRole, url: string, heightM: number): Promise<RiggedHumanActor> {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          const actor = new RiggedHumanActor(role, gltf.scene, heightM, this.shadowTex);
          resolve(actor);
        },
        undefined,
        (err) => reject(err)
      );
    });
  }

  public async loadAll(): Promise<void> {
    const [tech, pat, eng] = await Promise.all([
      this.loadSingleActor('technician', CREW_MODEL_PATHS.technician, 1.74),
      this.loadSingleActor('patient', CREW_MODEL_PATHS.patient, 1.70),
      this.loadSingleActor('engineer', CREW_MODEL_PATHS.engineer, 1.78)
    ]);

    this.technician = tech;
    this.patient = pat;
    this.engineer = eng;

    this.crewGroup.add(tech.root);
    this.crewGroup.add(eng.root);
  }

  public getActor(role: CrewRole): RiggedHumanActor | null {
    if (role === 'technician') return this.technician;
    if (role === 'patient') return this.patient;
    return this.engineer;
  }

  public detachPatient() {
    if (this.patient && this.patient.root.parent) {
      this.patient.root.parent.remove(this.patient.root);
    }
  }

  public attachToDevice(modelResult: LoadedModelResult, profile: DeviceProfile) {
    this.currentModel = modelResult;
    this.currentProfile = profile;
    this.navTarget = null;
    this.walkMarkerRing.visible = false;
    this.pendingDismountAfterBed = false;
    this.manualGesture = { technician: null, patient: null, engineer: null };
    this.stopWorkflow(true);

    const anchors = profile.crewAnchors;

    if (this.technician) {
      this.technician.root.position.copy(anchors.techStandbyPos);
      this.technician.root.rotation.set(0, anchors.techStandbyYaw, 0);
      this.technician.root.visible = this.roleVisible.technician;
      this.setTechnicianHeight(this.techHeightMeters);
    }

    if (this.engineer) {
      this.engineer.root.position.copy(anchors.engStandbyPos);
      this.engineer.root.rotation.set(0, anchors.engStandbyYaw, 0);
      this.engineer.root.visible = this.roleVisible.engineer;
      this.engWalkAlpha = 0;
    }

    this.placePatientOnBedImmediate();
    this.syncCameraAnglesToActiveActor();
    this.setStatus('WASD 自由走动 · 双击地面移动 · 靠近设备按 E/F 操作');
    this.emitHUDState(true);
  }

  private placePatientOnBedImmediate() {
    if (!this.patient || !this.currentProfile || !this.currentModel) return;
    this.isPatientOnBed = true;
    this.detachPatient();

    if (this.currentModel.movableBed) {
      this.currentModel.movableBed.add(this.patient.root);
      this.patient.root.position.copy(this.currentProfile.crewAnchors.patientLocalOffset);
    } else {
      this.crewGroup.add(this.patient.root);
      this.patient.root.position.set(0, 0.98, 2.45);
    }
    this.patient.root.rotation.set(-Math.PI / 2, 0, 0);
    if (this.patient.shadowDisc) this.patient.shadowDisc.visible = false;
    this.patient.root.visible = this.roleVisible.patient;
    this.currentModel.setPatientOnBed(this.roleVisible.patient);
  }

  public setPatientOnBedState(onBed: boolean) {
    if (!this.patient || !this.currentProfile || !this.currentModel) return;
    if (onBed === this.isPatientOnBed) return;

    if (onBed) {
      this.callbacks.onEnsureBedOut();
      this.navTarget = null;
      this.walkMarkerRing.visible = false;
      this.placePatientOnBedImmediate();
      this.fpSupineYaw = 0;
      this.fpSupinePitch = 0.12;
      this.setStatus('患者已躺上检查床（仰卧受检态），可按 F 体验进孔');
    } else {
      if (this.callbacks.getBedProgress() > 0.08) {
        this.callbacks.onEnsureBedOut();
        this.pendingDismountAfterBed = true;
        this.setStatus('检查床正在退出孔道，到位后患者自动下床站立...');
        this.emitHUDState(true);
        return;
      }
      this.completePatientDismount();
    }
    this.emitHUDState(true);
  }

  private completePatientDismount() {
    if (!this.patient || !this.currentProfile || !this.currentModel) return;
    this.pendingDismountAfterBed = false;
    this.isPatientOnBed = false;
    this.detachPatient();
    this.crewGroup.add(this.patient.root);

    const a = this.currentProfile.crewAnchors;
    const dismountPos = new THREE.Vector3(-0.74, 0, a.techBedsidePos.z + 0.36);
    this.resolveCharacterCollisions('patient', dismountPos);
    this.patient.root.position.copy(dismountPos);
    this.patient.root.rotation.set(0, 0.35, 0);
    if (this.patient.shadowDisc) this.patient.shadowDisc.visible = true;
    this.currentModel.setPatientOnBed(false);
    this.syncCameraAnglesToActiveActor();
    this.setStatus('患者已下床站立，可用 WASD 自由走动或靠近检查床按 E 躺下');
    this.emitHUDState(true);
  }

  public setActiveRole(role: CrewRole) {
    if (!this.roleVisible[role]) {
      this.setRoleVisible(role, true);
    }
    this.activeRole = role;
    this.navTarget = null;
    this.walkMarkerRing.visible = false;
    (this.selectionRing.material as THREE.MeshBasicMaterial).color.setHex(ROLE_COLORS[role]);
    (this.walkMarkerRing.material as THREE.MeshBasicMaterial).color.setHex(ROLE_COLORS[role]);

    this.syncCameraAnglesToActiveActor();
    const roleLabel = role === 'technician' ? '操作技师 (1.74m)' : role === 'patient' ? '受检患者 (1.70m)' : '服务工程师 (1.78m)';
    this.setStatus(`已切换操控：${roleLabel}`);
    this.emitHUDState(true);
  }

  public getActiveRole(): CrewRole {
    return this.activeRole;
  }

  public setCameraMode(mode: CameraControlMode) {
    this.cameraMode = mode;
    const cam = this.viewer.camera;
    if (mode === 'orbit') {
      cam.fov = 38;
      cam.updateProjectionMatrix();
      this.technician?.setHeadHiddenForFirstPerson(false);
      this.patient?.setHeadHiddenForFirstPerson(false);
      this.engineer?.setHeadHiddenForFirstPerson(false);
      this.viewer.setOrbitEnabled(true);
      this.setStatus('自由全景视角 · 左键旋转场景，WASD 控制角色移动');
    } else if (mode === 'third_person') {
      cam.fov = 50;
      cam.updateProjectionMatrix();
      this.technician?.setHeadHiddenForFirstPerson(false);
      this.patient?.setHeadHiddenForFirstPerson(false);
      this.engineer?.setHeadHiddenForFirstPerson(false);
      this.viewer.setOrbitEnabled(false);
      this.syncCameraAnglesToActiveActor();
      this.setStatus('肩后第三人称跟随 · 拖拽鼠标旋转跟随角，滚轮调节距离');
    } else {
      cam.fov = 68;
      cam.updateProjectionMatrix();
      this.viewer.setOrbitEnabled(false);
      this.syncCameraAnglesToActiveActor();
      this.setStatus(
        this.activeRole === 'patient' && this.isPatientOnBed
          ? '患者第一人称孔内视野 · 拖拽转头观察星空顶，按 F 进退床'
          : '第一人称主视角 · 拖拽转头观察人机视域，WASD 移动'
      );
    }
    this.emitHUDState(true);
  }

  public getCameraMode(): CameraControlMode {
    return this.cameraMode;
  }

  public cycleCameraMode() {
    const order: CameraControlMode[] = ['orbit', 'third_person', 'first_person'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.setCameraMode(next);
  }

  public handleOrbitPresetSelected() {
    if (this.cameraMode !== 'orbit') {
      this.cameraMode = 'orbit';
      this.viewer.camera.fov = 38;
      this.viewer.camera.updateProjectionMatrix();
      this.technician?.setHeadHiddenForFirstPerson(false);
      this.patient?.setHeadHiddenForFirstPerson(false);
      this.engineer?.setHeadHiddenForFirstPerson(false);
      this.emitHUDState(true);
    }
  }

  private syncCameraAnglesToActiveActor() {
    const actor = this.getActor(this.activeRole);
    if (!actor) return;
    if (this.activeRole === 'patient' && this.isPatientOnBed) {
      this.tpYaw = -0.55;
      this.tpPitch = 0.38;
      this.fpSupineYaw = 0;
      this.fpSupinePitch = 0.62;
    } else {
      this.fpYaw = actor.root.rotation.y;
      this.fpPitch = -0.08;
      // Frame character from cleanroom front-outer quadrant so both character & scanner are in view
      this.tpYaw = actor.root.position.x <= 0 ? -0.56 : 0.56;
    }
  }

  /**
   * Walk currently controlled character to a floor point (triggered by double-clicking floor).
   */
  public walkActiveRoleTo(worldPoint: THREE.Vector3) {
    if (this.workflowMode !== 'idle') {
      this.stopWorkflow(true);
    }
    if (this.activeRole === 'patient' && this.isPatientOnBed) {
      if (this.callbacks.getBedProgress() > 0.08) {
        this.setPatientOnBedState(false);
        return;
      }
      this.completePatientDismount();
    }

    const clamped = new THREE.Vector3(
      THREE.MathUtils.clamp(worldPoint.x, -7.5, 7.5),
      0,
      THREE.MathUtils.clamp(worldPoint.z, -7.5, 7.5)
    );
    this.resolveCharacterCollisions(this.activeRole, clamped);
    this.navTarget = clamped;
    this.walkMarkerRing.position.set(clamped.x, 0.005, clamped.z);
    this.walkMarkerRing.visible = true;
  }

  public triggerProximityKey(key: 'E' | 'F') {
    const found = this.currentProximityActions.find((a) => a.key === key);
    if (found) {
      found.execute();
    }
  }

  public setRoleVisible(role: CrewRole, visible: boolean) {
    this.roleVisible[role] = visible;
    const actor = this.getActor(role);
    if (actor) actor.root.visible = visible;

    if (!visible && role === this.activeRole && this.cameraMode !== 'orbit') {
      this.setCameraMode('orbit');
    }

    if (role === 'technician' && !visible && this.workflowMode === 'clinical_scan') {
      this.stopWorkflow();
    } else if (role === 'patient') {
      this.currentModel?.setPatientOnBed(visible && this.isPatientOnBed);
    } else if (role === 'engineer' && !visible) {
      this.engineerGraspPreview = null;
      if (this.workflowMode === 'service_maint') {
        this.stopWorkflow();
      }
    }
    this.emitHUDState(true);
  }

  public isRoleVisible(role: CrewRole): boolean {
    return this.roleVisible[role];
  }

  public setTechnicianHeight(heightMeters: number) {
    this.techHeightMeters = THREE.MathUtils.clamp(heightMeters, 1.52, 1.95);
    if (this.technician) {
      const ratio = this.techHeightMeters / this.technician.baseHeightMeters;
      this.technician.modelRoot.scale.setScalar(ratio);
    }
  }

  public toggleClinicalWorkflow() {
    if (this.workflowMode === 'clinical_scan') {
      this.stopWorkflow();
      return;
    }
    if (this.workflowMode === 'service_maint') {
      this.callbacks.onEnterServiceState(false);
    }

    this.navTarget = null;
    this.walkMarkerRing.visible = false;
    this.setRoleVisible('technician', true);
    this.setRoleVisible('patient', true);
    if (!this.isPatientOnBed) {
      this.placePatientOnBedImmediate();
    }

    this.workflowMode = 'clinical_scan';
    this.workflowTime = 0;
    this.coilsTriggered = false;
    this.laserTriggered = false;
    this.bedTriggered = false;

    this.callbacks.onEnsureBedOut();
    this.setStatus('自动演示：技师走向检查床执行患者摆位...');
    this.emitHUDState(true);
  }

  public toggleServiceWorkflow() {
    if (this.workflowMode === 'service_maint') {
      this.stopWorkflow();
      return;
    }

    this.navTarget = null;
    this.walkMarkerRing.visible = false;
    this.setRoleVisible('engineer', true);
    this.workflowMode = 'service_maint';
    this.workflowTime = 0;
    this.callbacks.onEnsureBedOut();
    this.callbacks.onEnterServiceState(true);
    this.setStatus('自动演示：服务工程师手持诊断终端巡检核心部件...');
    this.emitHUDState(true);
  }

  public stopWorkflow(silent = false) {
    const prev = this.workflowMode;
    this.workflowMode = 'idle';
    this.workflowTime = 0;
    if (prev === 'service_maint' && !silent) {
      this.callbacks.onEnterServiceState(false);
    }
    if (!silent) {
      this.setStatus('已恢复手动操控态 · WASD 移动 / 靠近按 E 操作');
      this.emitHUDState(true);
    }
  }

  private setStatus(msg: string) {
    this.statusLabel = msg;
  }

  private emitHUDState(force = false) {
    const sig = `${this.activeRole}|${this.cameraMode}|${this.workflowMode}|${this.isPatientOnBed}|${this.statusLabel}|${this.currentProximityActions
      .map((a) => `${a.key}:${a.label}`)
      .join(',')}`;
    if (!force && sig === this.lastActionsSignature) return;
    this.lastActionsSignature = sig;

    this.callbacks.onHUDStateChange?.({
      activeRole: this.activeRole,
      cameraMode: this.cameraMode,
      workflowMode: this.workflowMode,
      isPatientOnBed: this.isPatientOnBed,
      statusLabel: this.statusLabel,
      proximityActions: this.currentProximityActions
    });
  }

  public setWireframe(wf: boolean) {
    this.technician?.setWireframe(wf);
    this.patient?.setWireframe(wf);
    this.engineer?.setWireframe(wf);
  }

  public update(delta: number, elapsed: number) {
    if (!this.currentProfile) return;
    this.workflowTime += delta;

    if (this.pendingDismountAfterBed && this.callbacks.getBedProgress() <= 0.04) {
      this.completePatientDismount();
    }

    // 1. Update Manual Locomotion for Active Character (when not locked in scripted workflow)
    this.updateActiveManualLocomotion(delta);

    // 2. Update Poses & Gestures for all 3 Roles
    this.updatePatientPose(delta, elapsed);
    this.updateTechnicianPose(delta, elapsed);
    this.updateEngineerPose(delta, elapsed);

    // 3. Apply First-Person Head Hiding ONLY to the Active Character in First-Person Mode
    this.technician?.setHeadHiddenForFirstPerson(this.cameraMode === 'first_person' && this.activeRole === 'technician');
    this.patient?.setHeadHiddenForFirstPerson(this.cameraMode === 'first_person' && this.activeRole === 'patient');
    this.engineer?.setHeadHiddenForFirstPerson(this.cameraMode === 'first_person' && this.activeRole === 'engineer');

    // 4. Update Ground Selection Ring & Walk Marker
    this.updateFloorIndicators(elapsed);

    // 5. Recompute Context-Sensitive Proximity Actions (E / F)
    this.currentProximityActions = this.computeProximityActions();
    this.emitHUDState(false);

    // 6. Update Follow / First-Person Camera
    this.updateCameraController(delta);
  }

  private updateActiveManualLocomotion(delta: number) {
    const role = this.activeRole;
    if (this.workflowMode === 'clinical_scan' && role === 'technician') return;
    if (this.workflowMode === 'service_maint' && role === 'engineer') return;

    const actor = this.getActor(role);
    if (!actor || !actor.root.visible) return;

    const moveForward = (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp') ? 1 : 0) -
      (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown') ? 1 : 0);
    const moveRight = (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight') ? 1 : 0) -
      (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft') ? 1 : 0);
    const hasKeyInput = moveForward !== 0 || moveRight !== 0;

    // If Patient is lying on the bed and user presses WASD, automatically step off bed if safe!
    if (role === 'patient' && this.isPatientOnBed) {
      if (hasKeyInput) {
        if (this.callbacks.getBedProgress() > 0.08) {
          this.setStatus('检查床位于孔道内，请按 F 先退回检查床后再下床走动');
          this.emitHUDState(true);
        } else {
          this.completePatientDismount();
        }
      }
      return;
    }

    let worldMoveX = 0;
    let worldMoveZ = 0;
    const isSprinting = this.pressedKeys.has('ShiftLeft') || this.pressedKeys.has('ShiftRight');
    const maxSpeed = isSprinting ? 2.25 : 1.38;

    if (hasKeyInput) {
      // Cancel any one-shot gesture when user walks away
      this.manualGesture[role] = null;

      let fwdX = 0;
      let fwdZ = -1;
      if (this.cameraMode === 'first_person') {
        fwdX = Math.sin(this.fpYaw);
        fwdZ = Math.cos(this.fpYaw);
      } else {
        const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.viewer.camera.quaternion);
        camFwd.y = 0;
        if (camFwd.lengthSq() > 1e-4) {
          camFwd.normalize();
          fwdX = camFwd.x;
          fwdZ = camFwd.z;
        }
      }
      // Right vector in Three.js XZ plane: Forward × Up(0,1,0) = (-fwdZ, 0, fwdX)
      const rightX = -fwdZ;
      const rightZ = fwdX;

      worldMoveX = fwdX * moveForward + rightX * moveRight;
      worldMoveZ = fwdZ * moveForward + rightZ * moveRight;
      const len = Math.hypot(worldMoveX, worldMoveZ);
      if (len > 1e-4) {
        worldMoveX = (worldMoveX / len) * maxSpeed;
        worldMoveZ = (worldMoveZ / len) * maxSpeed;
      }

      if (this.cameraMode !== 'first_person') {
        const targetYaw = Math.atan2(worldMoveX, worldMoveZ);
        actor.root.rotation.y = lerpAngle(actor.root.rotation.y, targetYaw, Math.min(1, delta * 11.0));
      }
    } else if (this.navTarget) {
      const dx = this.navTarget.x - actor.root.position.x;
      const dz = this.navTarget.z - actor.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.06) {
        this.navTarget = null;
        this.walkMarkerRing.visible = false;
      } else {
        const spd = Math.min(maxSpeed, Math.max(0.55, dist * 2.4));
        worldMoveX = (dx / dist) * spd;
        worldMoveZ = (dz / dist) * spd;
        const targetYaw = Math.atan2(dx, dz);
        actor.root.rotation.y = lerpAngle(actor.root.rotation.y, targetYaw, Math.min(1, delta * 10.0));
        if (this.cameraMode === 'first_person') {
          this.fpYaw = actor.root.rotation.y;
        }
      }
    }

    const actualSpeed = Math.hypot(worldMoveX, worldMoveZ);
    if (actualSpeed > 0.01) {
      actor.root.position.x += worldMoveX * delta;
      actor.root.position.z += worldMoveZ * delta;
      actor.root.position.y = 0;
      this.resolveCharacterCollisions(role, actor.root.position);

      const speedNorm = actualSpeed / 1.38;
      this.walkCyclePhase[role] += delta * 6.2 * speedNorm;
      this.walkSpeedBlend[role] = THREE.MathUtils.lerp(
        this.walkSpeedBlend[role],
        Math.min(1.25, speedNorm),
        Math.min(1, delta * 12)
      );
    } else {
      this.walkSpeedBlend[role] = THREE.MathUtils.lerp(this.walkSpeedBlend[role], 0, Math.min(1, delta * 10));
    }

    // Decay non-active characters' walkSpeedBlend cleanly
    for (const r of ['technician', 'patient', 'engineer'] as const) {
      if (r !== role) {
        this.walkSpeedBlend[r] = THREE.MathUtils.lerp(this.walkSpeedBlend[r], 0, Math.min(1, delta * 10));
      }
    }
  }

  /**
   * 2D Footprint Collision Sliding against Gantry, Patient Table, Studio Bounds, and Other Crew.
   */
  private resolveCharacterCollisions(role: CrewRole, pos: THREE.Vector3) {
    if (!this.currentProfile) return;
    const devId = this.currentProfile.deviceId;
    const r = 0.25;

    // 1. Gantry Envelope AABB
    let gMinZ = -0.90;
    let gMaxZ = 0.90;
    if (devId === 'uexplorer-petct') {
      gMinZ = -1.74;
      gMaxZ = 1.50 + (this.callbacks.isTandemSeparated() ? 0.55 : 0.0);
    } else if (devId === 'uct-960-plus') {
      gMinZ = -0.54;
      gMaxZ = 0.60;
    }
    pushCircleOutOfAABB(pos, r, -1.26, 1.06, gMinZ, gMaxZ);

    // 2. Patient Table Base & Couch Envelope AABB
    let tMinZ = 0.72;
    let tMaxZ = 3.16;
    if (devId === 'uexplorer-petct') {
      tMinZ = 1.35;
      tMaxZ = 3.86;
    } else if (devId === 'uct-960-plus') {
      tMinZ = 0.52;
      tMaxZ = 2.86;
    }
    pushCircleOutOfAABB(pos, 0.23, -0.34, 0.34, tMinZ, tMaxZ);

    // 3. Soft separation from other standing crew members
    for (const otherRole of ['technician', 'patient', 'engineer'] as const) {
      if (otherRole === role) continue;
      if (otherRole === 'patient' && this.isPatientOnBed) continue;
      const other = this.getActor(otherRole);
      if (!other || !other.root.visible) continue;

      const dx = pos.x - other.root.position.x;
      const dz = pos.z - other.root.position.z;
      const dist = Math.hypot(dx, dz);
      const minSep = 0.46;
      if (dist < minSep) {
        if (dist > 1e-4) {
          const push = (minSep - dist);
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          pos.x += minSep;
        }
      }
    }

    // 4. Cleanroom Floor Radius Clamp
    const rad = Math.hypot(pos.x, pos.z);
    if (rad > 8.2) {
      pos.x = (pos.x / rad) * 8.2;
      pos.z = (pos.z / rad) * 8.2;
    }
  }

  /**
   * Computes context-sensitive [E] / [F] proximity actions for the currently controlled character.
   */
  private computeProximityActions(): ProximityAction[] {
    if (!this.currentProfile) return [];
    const role = this.activeRole;
    const actor = this.getActor(role);
    if (!actor || !actor.root.visible) return [];

    // Special state: Patient lying supine on examination bed
    if (role === 'patient' && this.isPatientOnBed) {
      const inBore = this.callbacks.getBedProgress() > 0.4;
      return [
        {
          key: 'E',
          label: '下床站立自由活动',
          execute: () => this.setPatientOnBedState(false)
        },
        {
          key: 'F',
          label: inBore ? '退回检查床 (出孔)' : '推进检查床 (体验孔内视野)',
          execute: () => this.callbacks.onToggleBed()
        }
      ];
    }

    const pos = actor.root.position;
    const devId = this.currentProfile.deviceId;
    const a = this.currentProfile.crewAnchors;
    const actions: ProximityAction[] = [];

    // 1. Check Proximity to Flush OLED Touchscreens (Left & Right Front + uEXPLORER Rear)
    const frontZ = a.touchscreenTopTarget.z + (devId === 'uexplorer-petct' && this.callbacks.isTandemSeparated() ? 0.55 : 0);
    const screens: { pos: THREE.Vector3; isRear?: boolean }[] = [
      { pos: new THREE.Vector3(-0.78, 1.29, frontZ) },
      { pos: new THREE.Vector3(0.78, 1.29, frontZ) }
    ];
    if (devId === 'uexplorer-petct') {
      screens.push(
        { pos: new THREE.Vector3(-0.78, 1.29, -1.70), isRear: true },
        { pos: new THREE.Vector3(0.78, 1.29, -1.70), isRear: true }
      );
    }

    let nearestScreen: { pos: THREE.Vector3; dist: number; isRear?: boolean } | null = null;
    for (const s of screens) {
      const d = Math.hypot(pos.x - s.pos.x, pos.z - s.pos.z);
      const onFrontSide = s.isRear ? pos.z < s.pos.z + 0.15 : pos.z > s.pos.z - 0.15;
      if (d < 1.18 && onFrontSide && (!nearestScreen || d < nearestScreen.dist)) {
        nearestScreen = { pos: s.pos, dist: d, isRear: s.isRear };
      }
    }

    if (nearestScreen) {
      const scrPos = nearestScreen.pos;
      const inBore = this.callbacks.getBedProgress() > 0.4;
      const laserOn = this.callbacks.isLaserOn();
      const approachZ = nearestScreen.isRear ? scrPos.z - 0.03 : scrPos.z + 0.03;

      actions.push({
        key: 'E',
        label: inBore ? '触屏：退回检查床' : '触屏：送入检查床',
        execute: () => {
          this.startManualGesture(role, {
            kind: 'screen_tap',
            duration: 0.95,
            faceYaw: Math.atan2(scrPos.x - pos.x, scrPos.z - pos.z),
            targetA: new THREE.Vector3(scrPos.x, 1.23, approachZ),
            targetB: scrPos.clone(),
            onFire: () => {
              this.callbacks.onToggleBed();
              this.setStatus(inBore ? '已触屏操控检查床平稳退出孔道' : '已触屏确认将检查床送入孔道');
            }
          });
        }
      });

      actions.push({
        key: 'F',
        label: laserOn ? '触屏：关闭激光准直' : '触屏：开启十字激光',
        execute: () => {
          this.startManualGesture(role, {
            kind: 'screen_tap',
            duration: 0.95,
            faceYaw: Math.atan2(scrPos.x - pos.x, scrPos.z - pos.z),
            targetA: new THREE.Vector3(scrPos.x, 1.32, approachZ),
            targetB: scrPos.clone(),
            onFire: () => {
              const next = !this.callbacks.isLaserOn();
              this.callbacks.onSetLaser(next);
              this.setStatus(next ? '已触屏激活等中心十字激光定位线' : '已关闭十字激光定位线');
            }
          });
        }
      });
      return actions;
    }

    // 2. Check Proximity to Patient Examination Bed (Bedside Zone)
    const bedMinZ = devId === 'uexplorer-petct' ? 1.45 : devId === 'uct-960-plus' ? 0.65 : 0.88;
    const bedMaxZ = devId === 'uexplorer-petct' ? 3.85 : devId === 'uct-960-plus' ? 2.85 : 3.15;
    const nearBed = Math.abs(pos.x) >= 0.30 && Math.abs(pos.x) <= 1.22 && pos.z >= bedMinZ && pos.z <= bedMaxZ;

    if (nearBed) {
      if (role === 'patient') {
        actions.push({
          key: 'E',
          label: '躺上检查床 (仰卧受检)',
          execute: () => this.setPatientOnBedState(true)
        });
        return actions;
      }

      const sideSign = pos.x < 0 ? -1 : 1;
      const bedReachA = new THREE.Vector3(sideSign * 0.12, 1.06, pos.z - 0.14);
      const bedReachB = new THREE.Vector3(sideSign * 0.12, 1.05, pos.z + 0.14);
      const faceBedYaw = Math.atan2(-pos.x, 0);

      if (this.currentProfile.supportsCoils) {
        const mounted = this.callbacks.areCoilsMounted();
        actions.push({
          key: 'E',
          label: mounted ? '床旁：卸下 uAIFI 线圈' : '床旁：装配 uAIFI 线圈',
          execute: () => {
            this.startManualGesture(role, {
              kind: 'bedside_work',
              duration: 1.15,
              faceYaw: faceBedYaw,
              targetA: bedReachA,
              targetB: bedReachB,
              onFire: () => {
                const next = !this.callbacks.areCoilsMounted();
                this.callbacks.onSetCoils(next);
                this.setStatus(next ? '已在床旁完成 uAIFI 射频线圈装配' : '已卸下射频线圈');
              }
            });
          }
        });
      } else {
        actions.push({
          key: 'E',
          label: '床旁：执行摆位与激光定高',
          execute: () => {
            this.startManualGesture(role, {
              kind: 'bedside_work',
              duration: 1.10,
              faceYaw: faceBedYaw,
              targetA: bedReachA,
              targetB: bedReachB,
              onFire: () => {
                this.callbacks.onSetLaser(true);
                this.setStatus('已完成床旁受检摆位与激光定标');
              }
            });
          }
        });
      }

      const inBore = this.callbacks.getBedProgress() > 0.4;
      actions.push({
        key: 'F',
        label: inBore ? '床旁：退回检查床' : '床旁：推进检查床',
        execute: () => {
          this.startManualGesture(role, {
            kind: 'bedside_work',
            duration: 0.95,
            faceYaw: faceBedYaw,
            targetA: bedReachA,
            targetB: bedReachB,
            onFire: () => this.callbacks.onToggleBed()
          });
        }
      });
      return actions;
    }

    // 3. Check Proximity to Gantry Flank / Service Bay
    const gMinZ = devId === 'uexplorer-petct' ? -1.85 : -1.05;
    const gMaxZ = devId === 'uexplorer-petct' ? 1.65 : 1.05;
    const nearGantryFlank = Math.abs(pos.x) <= 1.88 && pos.z >= gMinZ && pos.z <= gMaxZ;

    if (nearGantryFlank) {
      const cutaway = this.callbacks.isCutawayOn();
      const probePt = new THREE.Vector3(
        THREE.MathUtils.clamp(pos.x * 0.52, -0.78, 0.78),
        1.34,
        THREE.MathUtils.clamp(pos.z, gMinZ + 0.25, gMaxZ - 0.25)
      );

      actions.push({
        key: 'E',
        label: cutaway ? '关闭透视并结束点检' : '开盖透视巡检核心部件',
        execute: () => {
          const next = !this.callbacks.isCutawayOn();
          this.startManualGesture(role, {
            kind: 'service_probe',
            duration: 1.45,
            faceYaw: Math.atan2(probePt.x - pos.x, probePt.z - pos.z),
            targetA: probePt,
            targetB: probePt.clone().setY(1.02),
            onFire: () => {
              this.callbacks.onEnterServiceState(next);
              this.setStatus(next ? '已开启核心透视检修态并读取遥测参数' : '已关闭核心透视恢复整机外观');
            }
          });
        }
      });

      if (this.currentProfile.supportsTandemSeparation) {
        const sep = this.callbacks.isTandemSeparated();
        actions.push({
          key: 'F',
          label: sep ? '合拢 CT/PET 双机架' : '滑开 55cm 导轨检修通道',
          execute: () => {
            this.callbacks.onToggleTandem();
            this.setStatus(sep ? '正在合拢 CT/PET 双机架' : '已开启 55cm CT/PET 导轨分离检修通道');
          }
        });
      } else if (this.currentProfile.supportsRotorSpin) {
        const spinning = this.callbacks.isRotorSpinning();
        actions.push({
          key: 'F',
          label: spinning ? '停止 CT 滑环点检旋转' : '启动 CT 滑环点检旋转',
          execute: () => {
            this.callbacks.onToggleRotor();
            this.setStatus(spinning ? '已停止 CT 滑环旋转' : '已启动高速非接触滑环点检旋转');
          }
        });
      }
    }

    return actions;
  }

  private startManualGesture(
    role: CrewRole,
    cfg: Omit<ManualGestureState, 'elapsed' | 'fired'>
  ) {
    if (this.workflowMode !== 'idle') {
      this.stopWorkflow(true);
    }
    this.navTarget = null;
    this.walkMarkerRing.visible = false;
    this.manualGesture[role] = {
      ...cfg,
      elapsed: 0,
      fired: false
    };
  }

  private applyManualGestureIfActive(actor: RiggedHumanActor, delta: number): boolean {
    const g = this.manualGesture[actor.role];
    if (!g) return false;

    g.elapsed += delta;
    if (g.elapsed >= g.duration) {
      if (!g.fired) {
        g.fired = true;
        g.onFire();
      }
      this.manualGesture[actor.role] = null;
      return false;
    }

    const u = g.elapsed / g.duration;
    const bell = Math.sin(u * Math.PI);

    if (this.cameraMode !== 'first_person') {
      actor.root.rotation.y = lerpAngle(actor.root.rotation.y, g.faceYaw, Math.min(1, delta * 12));
    }

    if (!g.fired && u >= 0.44) {
      g.fired = true;
      g.onFire();
    }

    if (g.kind === 'screen_tap') {
      actor.applyCharEuler('Spine', 0.05 * bell, -0.06 * bell, 0);
      actor.lookAtWorld(g.targetA, 0.9 * bell);
      actor.solveArmIKWorld('R', g.targetA, smooth01(Math.min(1, bell * 1.35)), true);
    } else if (g.kind === 'bedside_work') {
      const w = smooth01(Math.min(1, bell * 1.3));
      actor.applyCharEuler('Spine', 0.16 * w, 0, 0);
      actor.applyCharEuler('Chest', 0.10 * w, 0, 0);
      actor.lookAtWorld(g.targetA, 0.9 * w);
      actor.solveArmIKWorld('L', g.targetA, w * 0.92, false);
      actor.solveArmIKWorld('R', g.targetB, w * 0.92, false);
    } else if (g.kind === 'service_probe') {
      const w = smooth01(Math.min(1, bell * 1.35));
      actor.applyCharEuler('Spine', 0.07 * w, 0, 0);
      if (actor.role === 'engineer') {
        actor.applyCharEuler('UpperArm_L', -0.56 * w, -0.18 * w, 0.14 * w);
        actor.applyCharEuler('LowerArm_L', -1.08 * w, -0.42 * w, 0);
        actor.applyCharEuler('Hand_L', -0.10 * w, -0.55 * w, -0.42 * w);
      }
      actor.lookAtWorld(g.targetA, 0.9 * w);
      actor.solveArmIKWorld('R', g.targetA, w * 0.94, true);
    }

    return true;
  }

  private updatePatientPose(delta: number, elapsed: number) {
    const pat = this.patient;
    if (!pat || !pat.root.visible) return;

    pat.resetPose();

    if (this.isPatientOnBed) {
      const breath = Math.sin(elapsed * 1.65);
      pat.applyCharEuler('Spine', -0.02 + breath * 0.012, 0, 0);
      pat.applyCharEuler('Chest', -0.015 + breath * 0.018, 0, 0);
      pat.applyCharEuler('Head', 0.04, Math.sin(elapsed * 0.45) * 0.03, 0);

      for (const side of ['L', 'R'] as const) {
        const sign = side === 'L' ? 1 : -1;
        pat.applyCharEuler(`UpperLeg_${side}`, -0.11, 0, sign * 0.035);
        pat.applyCharEuler(`LowerLeg_${side}`, 0.18, 0, 0);
        pat.applyCharEuler(`Foot_${side}`, 0.12, 0, -sign * 0.05);

        pat.applyCharEuler(`UpperArm_${side}`, -0.26, sign * 0.18, sign * 0.10);
        pat.applyCharEuler(`LowerArm_${side}`, -0.62, -sign * 0.55, -sign * 0.34);
        pat.applyCharEuler(`Hand_${side}`, 0.12, 0, -sign * 0.18);
      }
      return;
    }

    // Standing / Walking Patient
    if (this.applyManualGestureIfActive(pat, delta)) return;

    const walkAmp = this.walkSpeedBlend.patient;
    if (walkAmp > 0.03) {
      this.applyWalkCycle(pat, this.walkCyclePhase.patient, Math.min(1.15, walkAmp));
    } else {
      const breath = Math.sin(elapsed * 1.55);
      pat.applyCharEuler('Spine', 0.02 + breath * 0.01, 0, 0);
      pat.applyCharEuler('Chest', 0.015 + breath * 0.012, 0, 0);
      pat.applyCharEuler('UpperArm_L', -0.06, 0, 0.05);
      pat.applyCharEuler('LowerArm_L', -0.15, -0.06, 0);
      pat.applyCharEuler('UpperArm_R', -0.06, 0, -0.05);
      pat.applyCharEuler('LowerArm_R', -0.15, 0.06, 0);
    }
  }

  private updateTechnicianPose(delta: number, elapsed: number) {
    const tech = this.technician;
    if (!tech || !tech.root.visible || !this.currentProfile) return;
    const a = this.currentProfile.crewAnchors;

    tech.resetPose();

    if (this.workflowMode !== 'clinical_scan') {
      if (this.applyManualGestureIfActive(tech, delta)) return;

      const walkAmp = this.walkSpeedBlend.technician;
      if (walkAmp > 0.03) {
        this.applyWalkCycle(tech, this.walkCyclePhase.technician, Math.min(1.15, walkAmp));
        return;
      }

      const breath = Math.sin(elapsed * 1.5);
      const sway = Math.sin(elapsed * 0.75);
      tech.setHipsOffset(sway * 0.005, 0, 0);
      tech.applyCharEuler('Spine', 0.02 + breath * 0.01, sway * 0.018, 0);
      tech.applyCharEuler('Chest', 0.02 + breath * 0.014, 0, 0);
      tech.applyCharEuler('UpperArm_L', -0.08, 0, 0.06);
      tech.applyCharEuler('LowerArm_L', -0.18, -0.08, 0);
      tech.applyCharEuler('UpperArm_R', -0.10, 0, -0.06);
      tech.applyCharEuler('LowerArm_R', -0.22, 0.08, 0);

      if (!(this.cameraMode === 'first_person' && this.activeRole === 'technician')) {
        const lookMix = 0.5 + 0.5 * Math.sin(elapsed * 0.55);
        const lookPt = this._tmpTargetA.lerpVectors(a.patientChestTarget, a.touchscreenTopTarget, lookMix);
        tech.lookAtWorld(lookPt, 0.55);
      }
      return;
    }

    // Scripted Automated Clinical Workflow
    const t = this.workflowTime;

    if (t < 1.7) {
      const u = smooth01(t / 1.7);
      tech.root.position.lerpVectors(a.techStandbyPos, a.techBedsidePos, u);
      const walkYaw = Math.atan2(
        a.techBedsidePos.x - a.techStandbyPos.x,
        a.techBedsidePos.z - a.techStandbyPos.z
      );
      tech.root.rotation.y = lerpAngle(walkYaw, a.techBedsideYaw, smooth01((u - 0.55) / 0.45));
      this.applyWalkCycle(tech, t * 6.2, Math.sin(u * Math.PI));
      tech.lookAtWorld(a.patientChestTarget, 0.8);
      return;
    }

    if (t < 4.1) {
      tech.root.position.copy(a.techBedsidePos);
      tech.root.rotation.y = a.techBedsideYaw;

      const sub = t - 1.7;
      const reachW = sub < 0.6 ? smooth01(sub / 0.6) : sub > 1.8 ? 1 - smooth01((sub - 1.8) / 0.6) : 1.0;

      if (sub >= 1.05 && !this.coilsTriggered) {
        this.coilsTriggered = true;
        if (this.currentProfile.supportsCoils) {
          this.callbacks.onSetCoils(true);
        }
        this.setStatus('已完成患者摆位与线圈固定，准备激光定标...');
        this.emitHUDState(true);
      }

      tech.applyCharEuler('Spine', 0.16 * reachW, 0, 0);
      tech.applyCharEuler('Chest', 0.12 * reachW, 0, 0);
      tech.lookAtWorld(a.patientChestTarget, 0.9);

      const leftTarget = this._tmpTargetA.copy(a.patientChestTarget).add(new THREE.Vector3(-0.06, 0.04, -0.18));
      const rightTarget = this._tmpTargetB.copy(a.patientChestTarget).add(new THREE.Vector3(-0.06, 0.03, 0.16));
      tech.solveArmIKWorld('L', leftTarget, reachW * 0.92, false);
      tech.solveArmIKWorld('R', rightTarget, reachW * 0.92, false);
      return;
    }

    if (t < 5.6) {
      const u = smooth01((t - 4.1) / 1.5);
      tech.root.position.lerpVectors(a.techBedsidePos, a.techConsolePos, u);
      tech.root.rotation.y = lerpAngle(a.techBedsideYaw, a.techConsoleYaw, u);
      this.applyWalkCycle(tech, (t - 4.1) * 6.0, Math.sin(u * Math.PI) * 0.75);
      tech.lookAtWorld(a.touchscreenTopTarget, 0.85);
      return;
    }

    if (t < 7.5) {
      tech.root.position.copy(a.techConsolePos);
      tech.root.rotation.y = a.techConsoleYaw;

      const sub = t - 5.6;
      const ikW = sub < 0.55 ? smooth01(sub / 0.55) : 1.0;
      const tapDepth = Math.sin(THREE.MathUtils.clamp((sub - 0.55) / 0.65, 0, 1) * Math.PI) * 0.028;

      if (sub >= 0.88 && !this.laserTriggered) {
        this.laserTriggered = true;
        this.callbacks.onSetLaser(true);
        this.setStatus('激光十字准直已激活，触屏确认送床进孔...');
        this.emitHUDState(true);
      }

      tech.applyCharEuler('Spine', 0.04 * ikW, -0.08 * ikW, 0);
      tech.applyCharEuler('UpperArm_L', -0.12, 0, 0.06);
      tech.applyCharEuler('LowerArm_L', -0.26, -0.10, 0);
      tech.lookAtWorld(a.touchscreenTopTarget, 0.95);

      const tapTarget = this._tmpTargetA.copy(a.touchscreenTopTarget);
      tapTarget.z += 0.032 - tapDepth;
      tech.solveArmIKWorld('R', tapTarget, ikW, true);
      return;
    }

    if (t < 9.4) {
      tech.root.position.copy(a.techConsolePos);
      tech.root.rotation.y = a.techConsoleYaw;

      const sub = t - 7.5;
      const moveDown = smooth01(Math.min(1, sub / 0.45));
      const releaseW = sub > 1.25 ? 1 - smooth01((sub - 1.25) / 0.65) : 1.0;
      const tapDepth = Math.sin(THREE.MathUtils.clamp((sub - 0.35) / 0.65, 0, 1) * Math.PI) * 0.030;

      if (sub >= 0.68 && !this.bedTriggered) {
        this.bedTriggered = true;
        this.callbacks.onAdvanceBed(true);
        this.setStatus('检查床携受检患者平稳送入等中心扫描位');
        this.emitHUDState(true);
      }

      tech.applyCharEuler('Spine', 0.05 * releaseW, -0.06 * releaseW, 0);
      tech.applyCharEuler('UpperArm_L', -0.12, 0, 0.06);
      tech.applyCharEuler('LowerArm_L', -0.26, -0.10, 0);

      const btnTarget = this._tmpTargetA.lerpVectors(a.touchscreenTopTarget, a.touchscreenBotTarget, moveDown);
      btnTarget.z += 0.032 - tapDepth;
      tech.lookAtWorld(btnTarget, 0.9 * releaseW + 0.2);
      tech.solveArmIKWorld('R', btnTarget, releaseW, true);
      return;
    }

    if (t < 10.8) {
      const u = smooth01((t - 9.4) / 1.4);
      tech.root.position.lerpVectors(a.techConsolePos, a.techStandbyPos, u);
      tech.root.rotation.y = lerpAngle(a.techConsoleYaw, a.techStandbyYaw, u);
      this.applyWalkCycle(tech, (t - 9.4) * 5.6, Math.sin(u * Math.PI) * 0.65);
      tech.lookAtWorld(a.touchscreenBotTarget, 0.65);
      return;
    }

    this.workflowMode = 'idle';
    this.setStatus('临床摆位进床演示完成 · 可继续手动操控角色');
    this.emitHUDState(true);
  }

  public setExternalEngineerWorkstation(
    task: { pos: THREE.Vector3; yaw: number; ikTarget: THREE.Vector3; graspMode?: BionicGraspPose } | null
  ) {
    this.externalEngTask = task
      ? {
          pos: task.pos.clone(),
          yaw: task.yaw,
          ikTarget: task.ikTarget.clone(),
          graspMode: task.graspMode
        }
      : null;
    if (task) {
      this.engineerGraspPreview = null;
      if (!this.roleVisible.engineer) {
        this.setRoleVisible('engineer', true);
      }
    }
  }

  public setEngineerHandGraspPreview(pose: BionicGraspPose | null) {
    this.engineerGraspPreview = pose;
    if (pose) {
      this.externalEngTask = null;
      if (this.workflowMode === 'service_maint') {
        this.workflowMode = 'idle';
      }
      if (!this.roleVisible.engineer) {
        this.setRoleVisible('engineer', true);
      }
      this.setActiveRole('engineer');
    }
  }

  public getEngineerHandGraspPreview(): BionicGraspPose | null {
    return this.engineerGraspPreview;
  }

  /** Smoothly flies the Orbit camera to a crisp 3/4 macro close-up of the Engineer's bionic hand. */
  public focusCameraOnEngineerHand(side: 'L' | 'R' = 'R') {
    const eng = this.engineer;
    if (!eng) return;
    if (!this.roleVisible.engineer) this.setRoleVisible('engineer', true);
    if (this.cameraMode !== 'orbit') this.setCameraMode('orbit');

    eng.root.updateMatrixWorld(true);
    const wristW = eng.getBoneWorldPosition(`Hand_${side}`, new THREE.Vector3());
    const idxW = eng.getBoneWorldPosition(`Index_${side}`, new THREE.Vector3());
    const handCenter = wristW.clone().lerp(idxW, 0.72);
    const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), eng.root.rotation.y);
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), eng.root.rotation.y);
    const sideDir = side === 'R' ? -1 : 1;
    const camPos = handCenter
      .clone()
      .addScaledVector(fwd, 0.34)
      .addScaledVector(right, sideDir * 0.16)
      .add(new THREE.Vector3(0, 0.08, 0));

    this.viewer.animateCameraTo(camPos, handCenter, 0.85);
  }

  private updateEngineerPose(delta: number, elapsed: number) {
    const eng = this.engineer;
    if (!eng || !eng.root.visible || !this.currentProfile) return;
    const a = this.currentProfile.crewAnchors;

    eng.resetPose();

    if (eng.bionicNeuralMat) {
      const isEngaged =
        this.workflowMode === 'service_maint' || !!this.externalEngTask || !!this.engineerGraspPreview;
      eng.bionicNeuralMat.emissiveIntensity = isEngaged
        ? 2.25 + 0.45 * Math.sin(elapsed * 5.0)
        : 1.75 + 0.30 * Math.sin(elapsed * 2.4);
    }

    if (this.workflowMode !== 'service_maint') {
      this.engWalkAlpha = 0;
      if (eng.diagnosticPadMat) eng.diagnosticPadMat.emissiveIntensity = 1.25;

      if (this.applyManualGestureIfActive(eng, delta)) {
        eng.applyBionicGrasp('L', 'tablet_hold', delta, elapsed);
        eng.applyBionicGrasp('R', 'point_tap', delta, elapsed);
        return;
      }

      const walkAmp = this.walkSpeedBlend.engineer;
      if (walkAmp > 0.03) {
        this.externalEngTask = null;
        this.engineerGraspPreview = null;
        this.applyWalkCycle(eng, this.walkCyclePhase.engineer, Math.min(1.15, walkAmp));
        eng.applyCharEuler('UpperArm_L', -0.22, 0, 0.12, 0.55);
        eng.applyCharEuler('LowerArm_L', -0.38, -0.10, 0, 0.55);
        eng.applyBionicGrasp('L', 'tablet_hold', delta, elapsed);
        eng.applyBionicGrasp('R', 'relaxed', delta, elapsed);
        return;
      }

      if (this.externalEngTask) {
        const dx = this.externalEngTask.pos.x - eng.root.position.x;
        const dz = this.externalEngTask.pos.z - eng.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          const spd = Math.min(1.55, Math.max(0.55, dist * 2.5));
          eng.root.position.x += (dx / dist) * spd * delta;
          eng.root.position.z += (dz / dist) * spd * delta;
          const moveYaw = Math.atan2(dx, dz);
          eng.root.rotation.y = lerpAngle(eng.root.rotation.y, moveYaw, Math.min(1, delta * 10));
          this.applyWalkCycle(eng, elapsed * 6.2, Math.min(1.0, dist * 1.8));
          eng.applyBionicGrasp('L', 'tablet_hold', delta, elapsed);
          eng.applyBionicGrasp('R', 'relaxed', delta, elapsed);
          return;
        }

        eng.root.position.copy(this.externalEngTask.pos);
        eng.root.rotation.y = lerpAngle(eng.root.rotation.y, this.externalEngTask.yaw, Math.min(1, delta * 10));
        if (eng.diagnosticPadMat) eng.diagnosticPadMat.emissiveIntensity = 2.4;

        eng.applyCharEuler('Spine', 0.06, 0, 0);
        eng.applyCharEuler('Chest', 0.04, 0, 0);
        eng.applyCharEuler('UpperArm_L', -0.56, -0.18, 0.14);
        eng.applyCharEuler('LowerArm_L', -1.08, -0.42, 0);
        eng.applyCharEuler('Hand_L', -0.10, -0.55, -0.42);
        eng.solveArmIKWorld('R', this.externalEngTask.ikTarget, 0.92, true);
        eng.applyBionicGrasp('L', 'tablet_hold', delta, elapsed);
        eng.applyBionicGrasp('R', this.externalEngTask.graspMode ?? 'point_tap', delta, elapsed);
        if (!(this.cameraMode === 'first_person' && this.activeRole === 'engineer')) {
          eng.lookAtWorld(this.externalEngTask.ikTarget, 0.88);
        }
        return;
      }

      if (this.engineerGraspPreview) {
        // Showcase posture: raise Right Bionic Hand cleanly in front of chest so all 5 articulated fingers are clear!
        const breath = Math.sin(elapsed * 1.4 + 1.1);
        eng.applyCharEuler('Spine', 0.02 + breath * 0.008, 0, 0);
        eng.applyCharEuler('Chest', 0.02 + breath * 0.01, 0, 0);
        eng.applyCharEuler('UpperArm_L', -0.32, -0.08, 0.12);
        eng.applyCharEuler('LowerArm_L', -0.68, -0.22, 0);
        eng.applyCharEuler('Hand_L', -0.08, -0.36, -0.28);

        eng.applyCharEuler('UpperArm_R', -0.78, 0.08, -0.18);
        eng.applyCharEuler('LowerArm_R', -1.25, 0.34, 0.12);
        eng.applyCharEuler('Hand_R', -0.12, 0.62, 0.08);
        eng.applyBionicGrasp('L', 'tablet_hold', delta, elapsed);
        eng.applyBionicGrasp('R', this.engineerGraspPreview, delta, elapsed);
        if (!(this.cameraMode === 'first_person' && this.activeRole === 'engineer')) {
          const handRWorld = eng.getBoneWorldPosition('Hand_R', this._tmpTargetA);
          eng.lookAtWorld(handRWorld, 0.65);
        }
        return;
      }

      const breath = Math.sin(elapsed * 1.4 + 1.1);
      eng.applyCharEuler('Spine', 0.02 + breath * 0.01, 0, 0);
      eng.applyCharEuler('Chest', 0.02 + breath * 0.012, 0, 0);
      eng.applyCharEuler('UpperArm_L', -0.18, 0, 0.10);
      eng.applyCharEuler('LowerArm_L', -0.34, -0.12, 0);
      eng.applyCharEuler('UpperArm_R', -0.08, 0, -0.07);
      eng.applyCharEuler('LowerArm_R', -0.20, 0.10, 0);
      eng.applyBionicGrasp('L', 'tablet_hold', delta, elapsed);
      eng.applyBionicGrasp('R', 'relaxed', delta, elapsed);
      if (!(this.cameraMode === 'first_person' && this.activeRole === 'engineer')) {
        eng.lookAtWorld(a.engProbeTargetA, 0.5);
      }
      return;
    }

    // Scripted Service Engineer Inspection Mode
    const step = delta * 0.72;
    const prevAlpha = this.engWalkAlpha;
    this.engWalkAlpha = Math.min(1, this.engWalkAlpha + step);
    const u = smooth01(this.engWalkAlpha);

    eng.root.position.lerpVectors(a.engStandbyPos, a.engInspectPos, u);
    const isMoving = Math.abs(this.engWalkAlpha - prevAlpha) > 1e-4;
    if (isMoving) {
      const moveYaw = Math.atan2(
        a.engInspectPos.x - a.engStandbyPos.x,
        a.engInspectPos.z - a.engStandbyPos.z
      );
      eng.root.rotation.y = lerpAngle(moveYaw, a.engInspectYaw, smooth01((u - 0.55) / 0.45));
      this.applyWalkCycle(eng, elapsed * 6.0, Math.sin(u * Math.PI) * 0.85);
    } else {
      eng.root.rotation.y = a.engInspectYaw;
    }

    if (eng.diagnosticPadMat) {
      eng.diagnosticPadMat.emissiveIntensity = 1.2 + 1.4 * u;
    }

    const inspectWeight = smooth01((u - 0.25) / 0.75);
    eng.applyCharEuler('Spine', 0.07 * inspectWeight, 0, 0);
    eng.applyCharEuler('Chest', 0.05 * inspectWeight, 0, 0);
    eng.applyCharEuler('UpperArm_L', -0.56 * inspectWeight, -0.18 * inspectWeight, 0.14 * inspectWeight);
    eng.applyCharEuler('LowerArm_L', -1.08 * inspectWeight, -0.42 * inspectWeight, 0);
    eng.applyCharEuler('Hand_L', -0.10 * inspectWeight, -0.55 * inspectWeight, -0.42 * inspectWeight);

    const cycle = (this.workflowTime * 0.42) % 3.0;
    let probeMix = 0;
    let pointWeight = inspectWeight * 0.92;
    if (cycle < 1.0) {
      probeMix = 0;
    } else if (cycle < 1.5) {
      probeMix = smooth01((cycle - 1.0) / 0.5);
    } else if (cycle < 2.5) {
      probeMix = 1.0;
    } else {
      probeMix = 1.0 - smooth01((cycle - 2.5) / 0.5);
      pointWeight *= 0.65;
    }

    const probePt = this._tmpTargetA.lerpVectors(a.engProbeTargetA, a.engProbeTargetB, probeMix);
    eng.solveArmIKWorld('R', probePt, pointWeight, true);
    eng.applyBionicGrasp('L', 'tablet_hold', delta, elapsed);
    eng.applyBionicGrasp(
      'R',
      isMoving ? 'relaxed' : cycle >= 1.5 && cycle < 2.5 ? 'pinch' : 'point_tap',
      delta,
      elapsed
    );

    if (!(this.cameraMode === 'first_person' && this.activeRole === 'engineer')) {
      const tabletWorldPos = this._tmpTargetB.copy(eng.root.position).add(new THREE.Vector3(0, 1.22, 0));
      const lookAtPad = Math.sin(this.workflowTime * 1.35) > 0.38;
      eng.lookAtWorld(lookAtPad ? tabletWorldPos : probePt, 0.85 * inspectWeight);
    }
  }

  private updateFloorIndicators(elapsed: number) {
    const actor = this.getActor(this.activeRole);
    const hideRing =
      !actor ||
      !actor.root.visible ||
      this.cameraMode === 'first_person' ||
      (this.activeRole === 'patient' && this.isPatientOnBed);

    this.selectionRing.visible = !hideRing;
    if (!hideRing && actor) {
      this.selectionRing.position.set(actor.root.position.x, 0.004, actor.root.position.z);
      const pulse = 1.0 + 0.05 * Math.sin(elapsed * 3.2);
      this.selectionRing.scale.setScalar(pulse);
    }

    if (this.walkMarkerRing.visible) {
      const pulse = 0.85 + 0.20 * Math.sin(elapsed * 5.0);
      this.walkMarkerRing.scale.setScalar(pulse);
    }
  }

  private updateCameraController(delta: number) {
    if (this.cameraMode === 'orbit') return;

    const actor = this.getActor(this.activeRole);
    if (!actor) return;

    const cam = this.viewer.camera;

    if (this.cameraMode === 'third_person') {
      actor.root.getWorldPosition(this._tmpCamLook);
      if (this.activeRole === 'patient' && this.isPatientOnBed) {
        actor.getBoneWorldPosition('Chest', this._tmpCamLook);
        this._tmpCamLook.y += 0.12;
      } else {
        const h = this.activeRole === 'technician' ? this.techHeightMeters : actor.baseHeightMeters;
        this._tmpCamLook.y += h * 0.78;
      }

      const horizDist = Math.cos(this.tpPitch) * this.tpDistance;
      const vertDist = Math.sin(this.tpPitch) * this.tpDistance;
      const shoulderX = -Math.cos(this.tpYaw) * 0.22;
      const shoulderZ = Math.sin(this.tpYaw) * 0.22;

      this._tmpCamPos.set(
        this._tmpCamLook.x + Math.sin(this.tpYaw) * horizDist + shoulderX,
        Math.max(0.35, this._tmpCamLook.y + vertDist),
        this._tmpCamLook.z + Math.cos(this.tpYaw) * horizDist + shoulderZ
      );

      // Keep 3rd-person follow camera outside gantry & unobstructed along line-of-sight
      if (this.currentProfile && this._tmpCamPos.y < 2.28) {
        const devId = this.currentProfile.deviceId;
        const gMinZ = devId === 'uexplorer-petct' ? -1.76 : devId === 'uct-960-plus' ? -0.56 : -0.92;
        const gMaxZ = devId === 'uexplorer-petct' ? 1.54 : devId === 'uct-960-plus' ? 0.62 : 0.92;
        clipRayBeforeAABB2D(this._tmpCamLook, this._tmpCamPos, -1.32, 1.12, gMinZ, gMaxZ);
        pushCircleOutOfAABB(this._tmpCamPos, 0.34, -1.30, 1.10, gMinZ, gMaxZ);
      }

      const alpha = 1 - Math.exp(-delta * 10.5);
      cam.position.lerp(this._tmpCamPos, alpha);
      cam.lookAt(this._tmpCamLook);
      return;
    }

    // First-Person True 1:1 Eye-Level / In-Bore Supine View
    if (this.activeRole === 'patient' && this.isPatientOnBed) {
      actor.getBoneWorldPosition('Neck', this._tmpCamPos);
      this._tmpCamPos.y += 0.08;
      this._tmpCamPos.z -= 0.09;
      cam.position.copy(this._tmpCamPos);

      // Supine patient default looks UP (+Y) & down-tunnel (-Z) through Head Coil & Starlight Vault
      const lookDir = new THREE.Vector3(
        Math.sin(this.fpSupineYaw) * Math.cos(this.fpSupinePitch),
        Math.cos(this.fpSupineYaw) * Math.cos(this.fpSupinePitch),
        -Math.sin(this.fpSupinePitch)
      ).normalize();

      this._tmpCamLook.copy(this._tmpCamPos).add(lookDir);
      cam.up.set(0, 0, -1);
      cam.lookAt(this._tmpCamLook);
      cam.up.set(0, 1, 0);
      return;
    }

    // Standing First-Person Eye Camera
    const stature = this.activeRole === 'technician' ? this.techHeightMeters : actor.baseHeightMeters;
    const eyeY = stature * 0.932;
    const fwdX = Math.sin(this.fpYaw);
    const fwdZ = Math.cos(this.fpYaw);

    this._tmpCamPos.set(
      actor.root.position.x + fwdX * 0.08,
      actor.root.position.y + eyeY,
      actor.root.position.z + fwdZ * 0.08
    );
    cam.position.copy(this._tmpCamPos);

    const cosP = Math.cos(this.fpPitch);
    this._tmpCamLook.set(
      this._tmpCamPos.x + fwdX * cosP,
      this._tmpCamPos.y + Math.sin(this.fpPitch),
      this._tmpCamPos.z + fwdZ * cosP
    );
    cam.up.set(0, 1, 0);
    cam.lookAt(this._tmpCamLook);
  }

  private applyWalkCycle(actor: RiggedHumanActor, phase: number, amp: number) {
    if (amp <= 0.001) return;
    const s = Math.sin(phase);
    const c = Math.cos(phase);

    actor.setHipsOffset(0, Math.abs(c) * 0.018 * amp, 0);
    actor.applyCharEuler('Hips', 0, s * 0.05 * amp, 0);
    actor.applyCharEuler('Chest', 0.03 * amp, -s * 0.06 * amp, 0);

    actor.applyCharEuler('UpperLeg_L', -s * 0.34 * amp, 0, 0);
    actor.applyCharEuler('LowerLeg_L', Math.max(0, c) * 0.46 * amp + 0.05 * amp, 0, 0);
    actor.applyCharEuler('Foot_L', s * 0.14 * amp, 0, 0);

    actor.applyCharEuler('UpperLeg_R', s * 0.34 * amp, 0, 0);
    actor.applyCharEuler('LowerLeg_R', Math.max(0, -c) * 0.46 * amp + 0.05 * amp, 0, 0);
    actor.applyCharEuler('Foot_R', -s * 0.14 * amp, 0, 0);

    actor.applyCharEuler('UpperArm_L', s * 0.24 * amp - 0.06, 0, 0.06);
    actor.applyCharEuler('LowerArm_L', -0.22 - Math.max(0, -s) * 0.18 * amp, 0, 0);

    actor.applyCharEuler('UpperArm_R', -s * 0.24 * amp - 0.06, 0, -0.06);
    actor.applyCharEuler('LowerArm_R', -0.22 - Math.max(0, s) * 0.18 * amp, 0, 0);
  }
}

function pushCircleOutOfAABB(
  pos: THREE.Vector3,
  radius: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
) {
  const cx = THREE.MathUtils.clamp(pos.x, minX, maxX);
  const cz = THREE.MathUtils.clamp(pos.z, minZ, maxZ);
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const d2 = dx * dx + dz * dz;

  if (d2 >= radius * radius) return;

  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    pos.x = cx + (dx / d) * radius;
    pos.z = cz + (dz / d) * radius;
    return;
  }

  // Center is inside AABB -> push out along nearest edge
  const leftPen = Math.abs(pos.x - minX);
  const rightPen = Math.abs(maxX - pos.x);
  const backPen = Math.abs(pos.z - minZ);
  const frontPen = Math.abs(maxZ - pos.z);
  const minPen = Math.min(leftPen, rightPen, backPen, frontPen);

  if (minPen === leftPen) pos.x = minX - radius;
  else if (minPen === rightPen) pos.x = maxX + radius;
  else if (minPen === backPen) pos.z = minZ - radius;
  else pos.z = maxZ + radius;
}

function clipRayBeforeAABB2D(
  origin: THREE.Vector3,
  target: THREE.Vector3,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
) {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  let tmin = 0.0;
  let tmax = 1.0;

  if (Math.abs(dx) < 1e-6) {
    if (origin.x < minX || origin.x > maxX) return;
  } else {
    let tx1 = (minX - origin.x) / dx;
    let tx2 = (maxX - origin.x) / dx;
    if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
    tmin = Math.max(tmin, tx1);
    tmax = Math.min(tmax, tx2);
  }

  if (Math.abs(dz) < 1e-6) {
    if (origin.z < minZ || origin.z > maxZ) return;
  } else {
    let tz1 = (minZ - origin.z) / dz;
    let tz2 = (maxZ - origin.z) / dz;
    if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
    tmin = Math.max(tmin, tz1);
    tmax = Math.min(tmax, tz2);
  }

  if (tmax >= tmin && tmin > 0.08 && tmin < 1.0) {
    const safeT = Math.max(0.18, tmin - 0.05);
    target.lerpVectors(origin, target, safeT);
  }
}

function smooth01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.max(0, Math.min(1, t));
}
