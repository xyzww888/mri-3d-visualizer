import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MODEL_CONFIG } from '../config/constants';
import {
  DEVICE_IETM_CONFIG,
  FAULT_SCENARIOS,
  FaultScenarioSpec,
  getToolDisplay,
  isIetmSupportedDevice,
  SERVICE_SOPS,
  SERVICE_TOOLS,
  ServiceSopSpec,
  ServiceToolId,
  SopStepSpec
} from '../config/serviceSopData';
import { Viewer } from '../core/Viewer';
import { LoadedModelResult } from './ModelLoader';
import { BionicGraspPose, HumanCrewManager } from './HumanCrew';

export type IetmTab = 'diagnostics' | 'sop';
export type SopRunMode = 'guided' | 'training';

export interface IetmAlertBanner {
  level: 'info' | 'warning' | 'danger' | 'success';
  message: string;
}

export interface IetmUIState {
  isOpen: boolean;
  deviceId: string;
  isSupportedDevice: boolean;
  activeTab: IetmTab;
  activeFaultCode: string;
  isFaultResolved: boolean;
  probedTestPointIds: string[];
  activeSopId: string;
  sopMode: SopRunMode;
  currentStepIdx: number; // 0-based index into sop.steps, or === sop.steps.length when completed
  selectedTool: ServiceToolId;
  alert: IetmAlertBanner | null;
}

interface ControlledPartEntry {
  key: string;
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  meshes: {
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    origEmissive: THREE.Color;
    origEmissiveIntensity: number;
  }[];
}

const PART_KEYS = [
  // Sample A: uMR Omega 3.0T Left Cabinet & Top 4K Coldhead Turret
  'Door_Left_Cabinet',
  'Gantry_Top_Cryo_Shroud',
  'Switch_Main_LOTO_Breaker',
  'Breaker_Rotary_Handle',
  'Conn_Fiber_Backplane_Plug',
  'Fastener_Rack_Thumbscrews',
  'FRU_RF_Optical_Receiver',
  'FRU_Cryo_Compressor_Ctrl',
  'Manifold_Chilled_Water',
  'FRU_Coolant_Filter',
  'Fastener_TopShroud_Bolts',
  'Conn_Coldhead_Motor_Cable',
  'Conn_Helium_Flex_Lines',
  'Fastener_Coldhead_Flange',
  'FRU_Coldhead_4K_Assembly',

  // Sample B: uEXPLORER 55cm Separation Channel, Ring-1 LYSO/SiPM Cassette & 505ps TOF Sync Hub
  'Latch_Tandem_Seam_Clamp',
  'Lock_Tandem_Rail_Pin',
  'Switch_PET_Bias_LOTO',
  'PET_Bias_Rotary_Handle',
  'Fastener_Sector_Cover_Bolts',
  'Cover_PET_Sector_Shield',
  'Conn_Cassette_Optical_HV',
  'Conn_Cassette_Coolant_QD',
  'Fastener_Cassette_WedgeLocks',
  'FRU_PET_Detector_Cassette',
  'Manifold_PET_Ring1_Coolant',
  'FRU_PET_Coolant_Strainer',
  'FRU_TOF_Clock_Sync',
  'Fastener_TOF_Sync_Bolts',
  'Conn_TOF_Sync_QSFP'
] as const;

const VIRTUAL_TANDEM_KEY = 'Tandem_Gantry_Separation';

export class ServiceIETM {
  private viewer: Viewer;
  private humanCrew: HumanCrewManager;
  private onSetCutaway: (enabled: boolean) => void;
  private onSetTandemSeparated: (separated: boolean) => void;
  private onUIUpdate: (state: IetmUIState) => void;

  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;

  private currentModel: LoadedModelResult | null = null;
  private deviceId = 'uexplorer-petct';
  private isSupportedDevice = true;
  private fruRoot: THREE.Object3D | null = null;
  private isLoadingFru = false;

  private parts = new Map<string, ControlledPartEntry>();
  private interactiveMeshes: THREE.Mesh[] = [];
  private secondaryClickMeshes: THREE.Mesh[] = [];
  private rfLedMat: THREE.MeshStandardMaterial | null = null;
  private petLedMat: THREE.MeshStandardMaterial | null = null;
  private tofLedMat: THREE.MeshStandardMaterial | null = null;

  private partProgress: Record<string, number> = {};
  private partTarget: Record<string, number> = {};

  // 3D Directional Disassembly Guide Arrow Gizmo
  private guideArrow: THREE.Group;
  private arrowBasePos = new THREE.Vector3();
  private arrowAxis = new THREE.Vector3(0, 1, 0);

  // Workbench State
  private isOpen = false;
  private activeTab: IetmTab = 'diagnostics';
  private activeFaultCode = 'ERR-PET-302';
  private isFaultResolved = false;
  private probedTestPoints = new Set<string>();

  private activeSopId = 'SOP-PET-302';
  private sopMode: SopRunMode = 'guided';
  private currentStepIdx = 0;
  private selectedTool: ServiceToolId = 'titanium_hex';
  private alertBanner: IetmAlertBanner | null = null;

  // Pointer raycast for 3D part click-to-disassemble (ignores orbit drags)
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private downX = 0;
  private downY = 0;

  constructor(
    viewer: Viewer,
    humanCrew: HumanCrewManager,
    callbacks: {
      onSetCutaway: (enabled: boolean) => void;
      onSetTandemSeparated: (separated: boolean) => void;
      onUIUpdate: (state: IetmUIState) => void;
    }
  ) {
    this.viewer = viewer;
    this.humanCrew = humanCrew;
    this.onSetCutaway = callbacks.onSetCutaway;
    this.onSetTandemSeparated = callbacks.onSetTandemSeparated;
    this.onUIUpdate = callbacks.onUIUpdate;

    this.gltfLoader = new GLTFLoader();
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(MODEL_CONFIG.dracoDecoderPath);
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.guideArrow = this.buildGuideArrowGizmo();
    this.guideArrow.visible = false;
    this.viewer.scene.add(this.guideArrow);

    this.bindViewportEvents();
  }

  private buildGuideArrowGizmo(): THREE.Group {
    const grp = new THREE.Group();
    grp.name = 'IETM_3D_Guide_Arrow';

    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92
    });

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 18), arrowMat);
    shaft.position.y = 0.07;
    grp.add(shaft);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.072, 20), arrowMat);
    head.position.y = 0.175;
    grp.add(head);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0045, 10, 28), arrowMat);
    ring.rotation.x = Math.PI / 2;
    grp.add(ring);

    return grp;
  }

  private bindViewportEvents() {
    const canvas = this.viewer.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      this.downX = e.clientX;
      this.downY = e.clientY;
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!this.isOpen || !this.isSupportedDevice || this.activeTab !== 'sop') return;
      if (e.button !== 0) return;
      if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 5) return;
      this.handleViewportPartClick(e.clientX, e.clientY);
    });

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || !this.isSupportedDevice || this.activeTab !== 'sop') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        this.executeCurrentSopStep(true);
      }
    });
  }

  public isDeviceSupported(deviceId: string): boolean {
    return isIetmSupportedDevice(deviceId);
  }

  public async attachToDevice(modelResult: LoadedModelResult, deviceId: string) {
    this.resetAllPartsImmediate();
    this.parts.clear();
    this.interactiveMeshes = [];
    this.secondaryClickMeshes = [];
    this.fruRoot = null;
    this.rfLedMat = null;
    this.petLedMat = null;
    this.tofLedMat = null;
    this.currentModel = modelResult;
    this.deviceId = deviceId;
    this.isSupportedDevice = isIetmSupportedDevice(deviceId);
    this.guideArrow.visible = false;
    this.alertBanner = null;

    if (isIetmSupportedDevice(deviceId)) {
      const cfg = DEVICE_IETM_CONFIG[deviceId];
      if (FAULT_SCENARIOS[this.activeFaultCode]?.deviceId !== deviceId) {
        this.activeFaultCode = cfg.defaultFaultCode;
        this.isFaultResolved = false;
        this.probedTestPoints.clear();
      }
      if (SERVICE_SOPS[this.activeSopId]?.deviceId !== deviceId) {
        this.activeSopId = cfg.defaultSopId;
        this.currentStepIdx = 0;
        const sop = SERVICE_SOPS[this.activeSopId];
        if (this.sopMode === 'guided' && sop?.steps.length) {
          this.selectedTool = sop.steps[0].requiredTool;
        }
      }
    }

    if (this.isSupportedDevice && this.isOpen) {
      await this.ensureServiceFruLoaded();
      this.syncSceneToCurrentMode(true);
    }
    this.emitUI();
  }

  private async ensureServiceFruLoaded(): Promise<void> {
    if (!this.currentModel || !isIetmSupportedDevice(this.deviceId)) return;
    if (this.fruRoot || this.isLoadingFru) return;

    const cfg = DEVICE_IETM_CONFIG[this.deviceId];
    const targetDeviceAtStart = this.deviceId;
    this.isLoadingFru = true;
    try {
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        this.gltfLoader.load(
          cfg.fruGlbPath,
          (g) => resolve(g),
          undefined,
          (err) => reject(err)
        );
      });

      if (!this.currentModel || this.deviceId !== targetDeviceAtStart) return;

      // On uEXPLORER, hide coarse placeholder prisms PET_R1_M1..M3 inside MRI_Internal_Cryostat
      // so high-detail R1-M02 LYSO/SiPM cassette & M1/M3 neighbors have zero Z-fighting in Cutaway mode.
      if (this.deviceId === 'uexplorer-petct') {
        this.currentModel.root.traverse((node) => {
          if (node.name === 'PET_R1_M1' || node.name === 'PET_R1_M2' || node.name === 'PET_R1_M3') {
            node.visible = false;
          }
        });
      }

      this.fruRoot = gltf.scene;
      this.fruRoot.name = cfg.fruPackageName;
      this.currentModel.root.add(this.fruRoot);
      this.indexControllableParts(this.currentModel.root);
    } catch (err) {
      console.error('[ServiceIETM] 加载高精度 FRU 内胆包失败:', err);
    } finally {
      this.isLoadingFru = false;
    }
  }

  private indexControllableParts(scannerRoot: THREE.Object3D) {
    this.parts.clear();
    this.interactiveMeshes = [];
    this.secondaryClickMeshes = [];

    const keyLookup = new Map<string, string>();
    PART_KEYS.forEach((k) => keyLookup.set(k.toLowerCase(), k));

    scannerRoot.traverse((node) => {
      const lname = node.name.toLowerCase();

      // Allow clicking Front CT Gantry / Floor Tandem Rail in Training Mode on uEXPLORER
      // without cloning outer shell materials managed by ModelLoader.setCutaway.
      if (
        this.deviceId === 'uexplorer-petct' &&
        (node as THREE.Mesh).isMesh &&
        (lname.startsWith('ct_shell_main') || lname.startsWith('medallion_') || lname.startsWith('pet_tandem_rail'))
      ) {
        this.secondaryClickMeshes.push(node as THREE.Mesh);
      }

      const exactKey = keyLookup.get(lname);
      if (exactKey && !this.parts.has(exactKey)) {
        const meshes: ControlledPartEntry['meshes'] = [];
        node.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const origMat = mesh.material as THREE.MeshStandardMaterial;
            if (origMat && origMat.clone) {
              const cloned = origMat.clone();
              mesh.material = cloned;
              if (child.name === 'RF_Status_LED_Strip') {
                this.rfLedMat = cloned;
              } else if (child.name === 'PET_Cassette_Status_LED') {
                this.petLedMat = cloned;
              } else if (child.name === 'TOF_Sync_Status_LED') {
                this.tofLedMat = cloned;
              }
              meshes.push({
                mesh,
                mat: cloned,
                origEmissive: cloned.emissive ? cloned.emissive.clone() : new THREE.Color(0x000000),
                origEmissiveIntensity: cloned.emissiveIntensity ?? 0
              });
              this.interactiveMeshes.push(mesh);
            }
          }
        });

        this.parts.set(exactKey, {
          key: exactKey,
          obj: node,
          basePos: node.position.clone(),
          baseRot: node.rotation.clone(),
          meshes
        });
        this.partProgress[exactKey] = 0;
        this.partTarget[exactKey] = 0;
      }
    });

    this.partTarget[VIRTUAL_TANDEM_KEY] = 0;
  }

  private isNormalCode(code: string): boolean {
    return code === 'NORMAL' || code === 'MI-NORMAL';
  }

  private resolveStepGraspMode(step: SopStepSpec): BionicGraspPose {
    const key = `${step.targetPartKey} ${step.title}`.toLowerCase();
    if (
      key.includes('cassette') ||
      key.includes('卡匣') ||
      key.includes('panel') ||
      key.includes('cover') ||
      key.includes('舱门') ||
      key.includes('盖') ||
      key.includes('fan') ||
      key.includes('模块') ||
      key.includes('抽出') ||
      key.includes('拉')
    ) {
      return 'power_grip';
    }
    if (step.requiredTool === 'titanium_hex') {
      return 'tool_grip';
    }
    if (key.includes('自检') || key.includes('复位') || key.includes('校准') || key.includes('核验')) {
      return 'point_tap';
    }
    return 'pinch';
  }

  private placeEngineerForTelemetryProbe(probeWorldPos: THREE.Vector3) {
    if (this.deviceId === 'uexplorer-petct') {
      this.humanCrew.setExternalEngineerWorkstation({
        pos: new THREE.Vector3(1.16, 0, 0.56),
        yaw: -1.32,
        ikTarget: probeWorldPos,
        graspMode: 'point_tap'
      });
    } else {
      this.humanCrew.setExternalEngineerWorkstation({
        pos: new THREE.Vector3(-1.65, 0, THREE.MathUtils.clamp(probeWorldPos.z + 0.12, -0.35, 0.55)),
        yaw: Math.PI * 0.48,
        ikTarget: probeWorldPos,
        graspMode: 'point_tap'
      });
    }
  }

  public async setOpen(open: boolean) {
    this.isOpen = open;
    this.alertBanner = null;

    if (!open) {
      this.guideArrow.visible = false;
      this.clearAllHighlights();
      this.resetAllPartsTargets();
      this.onSetCutaway(false);
      if (this.deviceId === 'uexplorer-petct') {
        this.onSetTandemSeparated(false);
      }
      this.humanCrew.setExternalEngineerWorkstation(null);
      this.emitUI();
      return;
    }

    if (this.isSupportedDevice) {
      await this.ensureServiceFruLoaded();
      this.syncSceneToCurrentMode(true);
    }
    this.emitUI();
  }

  public isWorkbenchOpen(): boolean {
    return this.isOpen;
  }

  public setTab(tab: IetmTab) {
    this.activeTab = tab;
    this.alertBanner = null;
    this.syncSceneToCurrentMode(true);
    this.emitUI();
  }

  public selectFaultScenario(faultCode: string) {
    const spec = FAULT_SCENARIOS[faultCode];
    if (!spec || spec.deviceId !== this.deviceId) return;

    this.activeFaultCode = faultCode;
    this.isFaultResolved = this.isNormalCode(faultCode);
    this.probedTestPoints.clear();
    this.alertBanner = null;
    this.resetAllPartsTargets();

    if (this.activeTab === 'diagnostics') {
      const isFault = !this.isNormalCode(faultCode);
      this.onSetCutaway(isFault);
      if (this.deviceId === 'uexplorer-petct') {
        this.onSetTandemSeparated(Boolean(spec.requiresTandemOpen && isFault));
      }
      this.viewer.animateCameraTo(spec.focusCamera.position, spec.focusCamera.target, 1.0);
      if (spec.testPoints.length > 0 && isFault) {
        this.placeEngineerForTelemetryProbe(spec.testPoints[0].probeWorldPos);
      } else {
        this.humanCrew.setExternalEngineerWorkstation(null);
      }
    }
    this.emitUI();
  }

  public probeTestPoint(tpId: string) {
    const fault = FAULT_SCENARIOS[this.activeFaultCode];
    if (!fault) return;
    const tp = fault.testPoints.find((t) => t.id === tpId);
    if (!tp) return;

    this.probedTestPoints.add(tpId);
    this.onSetCutaway(true);
    if (this.deviceId === 'uexplorer-petct') {
      this.onSetTandemSeparated(true);
    }
    this.placeEngineerForTelemetryProbe(tp.probeWorldPos);

    const reading = this.isFaultResolved ? tp.normalReading : tp.faultReading;
    const pass = this.isFaultResolved || tp.isPassInFault;
    this.alertBanner = {
      level: pass ? 'success' : 'danger',
      message: `${tp.label} 实测值：${reading}（标准范围 ${tp.nominalRange}）`
    };
    this.emitUI();
  }

  public jumpToRecommendedSop() {
    const fault = FAULT_SCENARIOS[this.activeFaultCode];
    if (!fault) return;
    this.selectSop(fault.recommendedSopId, false);
    this.setTab('sop');
  }

  public selectSop(sopId: string, resetFault = false) {
    const sop = SERVICE_SOPS[sopId];
    if (!sop || sop.deviceId !== this.deviceId) return;

    this.activeSopId = sopId;
    this.currentStepIdx = 0;
    this.alertBanner = null;
    this.resetAllPartsTargets();

    if (resetFault) {
      this.activeFaultCode = sop.relatedFaultCode;
      this.isFaultResolved = false;
    }
    if (this.sopMode === 'guided' && sop.steps.length > 0) {
      this.selectedTool = sop.steps[0].requiredTool;
    }
    if (this.activeTab === 'sop') {
      this.syncSceneToCurrentMode(true);
    }
    this.emitUI();
  }

  public setSopMode(mode: SopRunMode) {
    this.sopMode = mode;
    this.alertBanner = {
      level: 'info',
      message:
        mode === 'training'
          ? '已进入实训考核模式：3D 引导箭头已隐藏，请先选对专用工具，再按正确工序直接点击 3D 部件拆装！'
          : '已切换引导教学模式：高亮当前目标部件并显示 3D 拆装轨迹箭头。'
    };
    this.syncGuideArrow();
    this.emitUI();
  }

  public selectTool(toolId: ServiceToolId) {
    this.selectedTool = toolId;
    const spec = SERVICE_TOOLS.find((t) => t.id === toolId);
    if (spec?.isMagneticHazard && isIetmSupportedDevice(this.deviceId)) {
      this.alertBanner = {
        level: 'warning',
        message: DEVICE_IETM_CONFIG[this.deviceId].hazardSelectWarning
      };
    } else {
      this.alertBanner = null;
    }
    this.emitUI();
  }

  private applyStepTargetStates(values: Record<string, number>) {
    Object.keys(this.partTarget).forEach((k) => {
      this.partTarget[k] = values[k] ?? 0;
    });
    if (this.deviceId === 'uexplorer-petct') {
      this.onSetTandemSeparated((this.partTarget[VIRTUAL_TANDEM_KEY] ?? 0) >= 0.5);
    }
  }

  public executeCurrentSopStep(fromGuidedButton = false) {
    const sop: ServiceSopSpec | undefined = SERVICE_SOPS[this.activeSopId];
    if (!sop) return;
    if (this.currentStepIdx >= sop.steps.length) {
      // Restart SOP from step 1 if already finished
      this.selectSop(this.activeSopId, false);
      return;
    }

    const step: SopStepSpec = sop.steps[this.currentStepIdx];

    // Check prohibited tool hazard (MR 5-Gauss projectile hazard OR MI LYSO over-torque fracture hazard)
    if (this.selectedTool === 'steel_wrench_hazard') {
      if (this.sopMode === 'training' || !fromGuidedButton) {
        const msg = isIetmSupportedDevice(this.deviceId)
          ? DEVICE_IETM_CONFIG[this.deviceId].hazardBlockError
          : '严禁使用违规粗柄钢扳手！';
        this.alertBanner = {
          level: 'danger',
          message: msg
        };
        this.emitUI();
        return;
      }
      this.selectedTool = step.requiredTool;
    } else if (this.sopMode === 'training' && this.selectedTool !== step.requiredTool) {
      const reqSpec = SERVICE_TOOLS.find((t) => t.id === step.requiredTool);
      const disp = reqSpec ? getToolDisplay(reqSpec, this.deviceId).shortName : step.requiredTool;
      this.alertBanner = {
        level: 'warning',
        message: `🔧 专用工具不匹配：本步骤要求使用「${disp}」（${step.torqueOrSpec}）。`
      };
      this.emitUI();
      return;
    } else if (fromGuidedButton) {
      this.selectedTool = step.requiredTool;
    }

    // Apply target part kinematic values (including uEXPLORER 55cm Tandem Separation!)
    this.applyStepTargetStates(step.targetStateValues);

    if (step.marksFaultResolved) {
      this.isFaultResolved = true;
    }

    // Move Service Engineer & Right-Arm IK to work on this component
    this.humanCrew.setExternalEngineerWorkstation({
      pos: step.engineerPos,
      yaw: step.engineerYaw,
      ikTarget: step.ikTarget,
      graspMode: this.resolveStepGraspMode(step)
    });
    this.viewer.animateCameraTo(step.cameraView.position, step.cameraView.target, 0.95);

    const finishedStepNum = step.stepIndex;
    const finishedTitle = step.title;
    this.currentStepIdx += 1;

    if (this.currentStepIdx >= sop.steps.length) {
      this.alertBanner = {
        level: 'success',
        message: `✅ ${sop.title} 全部 ${sop.steps.length} 道工序已完成！自检通过，故障码 ${sop.relatedFaultCode} 已消除。`
      };
    } else {
      const nextStep = sop.steps[this.currentStepIdx];
      if (this.sopMode === 'guided') {
        this.selectedTool = nextStep.requiredTool;
      }
      this.alertBanner = {
        level: 'info',
        message: `已完成第 ${finishedStepNum} 步「${finishedTitle}」 → 请继续第 ${nextStep.stepIndex} 步。`
      };
    }

    this.syncGuideArrow();
    this.emitUI();
  }

  public stepBackwardSop() {
    const sop = SERVICE_SOPS[this.activeSopId];
    if (!sop || this.currentStepIdx <= 0) return;

    this.currentStepIdx = Math.max(0, this.currentStepIdx - 1);
    if (this.currentStepIdx > 0) {
      const prevStep = sop.steps[this.currentStepIdx - 1];
      this.applyStepTargetStates(prevStep.targetStateValues);
    } else {
      this.applyStepTargetStates({});
    }

    const cur = sop.steps[this.currentStepIdx];
    if (this.sopMode === 'guided') {
      this.selectedTool = cur.requiredTool;
    }
    this.humanCrew.setExternalEngineerWorkstation({
      pos: cur.engineerPos,
      yaw: cur.engineerYaw,
      ikTarget: cur.ikTarget,
      graspMode: this.resolveStepGraspMode(cur)
    });
    this.viewer.animateCameraTo(cur.cameraView.position, cur.cameraView.target, 0.9);
    this.alertBanner = null;
    this.syncGuideArrow();
    this.emitUI();
  }

  public resetAssembly() {
    this.currentStepIdx = 0;
    this.applyStepTargetStates({});
    this.alertBanner = {
      level: 'info',
      message: '整机检修舱盖、紧固件、导轨锁销与 FRU 模块已全部复位锁紧。'
    };
    this.syncSceneToCurrentMode(true);
    this.emitUI();
  }

  private handleViewportPartClick(clientX: number, clientY: number) {
    const sop = SERVICE_SOPS[this.activeSopId];
    if (!sop || this.currentStepIdx >= sop.steps.length) return;

    const rect = this.viewer.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.viewer.camera);

    const targets =
      this.secondaryClickMeshes.length > 0
        ? [...this.interactiveMeshes, ...this.secondaryClickMeshes]
        : this.interactiveMeshes;
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const hitName = hits[0].object.name.toLowerCase();
    const curStep = sop.steps[this.currentStepIdx];
    const matchesCurrent = curStep.clickMeshPrefixes.some((prefix) => hitName.startsWith(prefix));

    if (!matchesCurrent) {
      this.alertBanner = {
        level: 'warning',
        message: `⚠️ 拆装顺序防呆拦截：不可越序操作该零件！请先完成「第 ${curStep.stepIndex} 步：${curStep.title}」。`
      };
      this.emitUI();
      return;
    }

    this.executeCurrentSopStep(false);
  }

  private syncSceneToCurrentMode(animateCam: boolean) {
    if (!this.isOpen || !this.isSupportedDevice) {
      this.guideArrow.visible = false;
      return;
    }

    if (this.activeTab === 'diagnostics') {
      this.guideArrow.visible = false;
      const fault = FAULT_SCENARIOS[this.activeFaultCode];
      const isFault = !this.isNormalCode(this.activeFaultCode);
      this.onSetCutaway(isFault);
      if (this.deviceId === 'uexplorer-petct') {
        this.onSetTandemSeparated(Boolean(fault?.requiresTandemOpen && isFault));
      }
      if (fault && isFault && fault.testPoints.length > 0) {
        this.placeEngineerForTelemetryProbe(fault.testPoints[0].probeWorldPos);
      } else {
        this.humanCrew.setExternalEngineerWorkstation(null);
      }
      if (animateCam && fault) {
        this.viewer.animateCameraTo(fault.focusCamera.position, fault.focusCamera.target, 1.0);
      }
      return;
    }

    // SOP Disassembly Mode: Solid realistic panels + 3D directional arrow on current target
    this.onSetCutaway(false);
    const sop = SERVICE_SOPS[this.activeSopId];
    if (sop) {
      if (this.deviceId === 'uexplorer-petct') {
        this.onSetTandemSeparated((this.partTarget[VIRTUAL_TANDEM_KEY] ?? 0) >= 0.5);
      }
      if (this.currentStepIdx < sop.steps.length) {
        const step = sop.steps[this.currentStepIdx];
        if (animateCam) {
          this.viewer.animateCameraTo(step.cameraView.position, step.cameraView.target, 1.0);
        }
        this.humanCrew.setExternalEngineerWorkstation({
          pos: step.engineerPos,
          yaw: step.engineerYaw,
          ikTarget: step.ikTarget,
          graspMode: this.resolveStepGraspMode(step)
        });
      }
    }
    this.syncGuideArrow();
  }

  private syncGuideArrow() {
    if (!this.isOpen || !this.isSupportedDevice || this.activeTab !== 'sop' || this.sopMode === 'training') {
      this.guideArrow.visible = false;
      return;
    }

    const sop = SERVICE_SOPS[this.activeSopId];
    if (!sop || this.currentStepIdx >= sop.steps.length) {
      this.guideArrow.visible = false;
      return;
    }

    const step = sop.steps[this.currentStepIdx];
    this.arrowBasePos.copy(step.arrowOrigin);
    this.arrowAxis.copy(step.arrowDir).normalize();
    this.guideArrow.position.copy(this.arrowBasePos);
    this.guideArrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.arrowAxis);
    this.guideArrow.visible = true;
  }

  private resetAllPartsTargets() {
    Object.keys(this.partTarget).forEach((k) => {
      this.partTarget[k] = 0;
    });
  }

  private resetAllPartsImmediate() {
    this.parts.forEach((entry) => {
      entry.obj.position.copy(entry.basePos);
      entry.obj.rotation.copy(entry.baseRot);
      this.partProgress[entry.key] = 0;
      this.partTarget[entry.key] = 0;
    });
    this.partTarget[VIRTUAL_TANDEM_KEY] = 0;
  }

  private clearAllHighlights() {
    this.parts.forEach((entry) => {
      entry.meshes.forEach((m) => {
        m.mat.emissive.copy(m.origEmissive);
        m.mat.emissiveIntensity = m.origEmissiveIntensity;
      });
    });
  }

  public update(delta: number, elapsed: number) {
    if (!this.isSupportedDevice || this.parts.size === 0) return;

    // 1. Update Status LEDs (Red on Active Fault, Emerald Green when Healthy/Repaired)
    if (this.rfLedMat) {
      const rfFaultActive = this.activeFaultCode === 'ERR-RF-204' && !this.isFaultResolved;
      this.rfLedMat.color.setHex(rfFaultActive ? 0xef4444 : 0x10b981);
      this.rfLedMat.emissive.setHex(rfFaultActive ? 0xef4444 : 0x10b981);
      this.rfLedMat.emissiveIntensity = rfFaultActive ? 2.8 : 2.0;
    }
    if (this.petLedMat) {
      const petFaultActive = this.activeFaultCode === 'ERR-PET-302' && !this.isFaultResolved;
      this.petLedMat.color.setHex(petFaultActive ? 0xef4444 : 0x10b981);
      this.petLedMat.emissive.setHex(petFaultActive ? 0xef4444 : 0x10b981);
      this.petLedMat.emissiveIntensity = petFaultActive ? 3.0 : 2.2;
    }
    if (this.tofLedMat) {
      const tofFaultActive = this.activeFaultCode === 'ERR-PET-408' && !this.isFaultResolved;
      this.tofLedMat.color.setHex(tofFaultActive ? 0xef4444 : 0x10b981);
      this.tofLedMat.emissive.setHex(tofFaultActive ? 0xef4444 : 0x10b981);
      this.tofLedMat.emissiveIntensity = tofFaultActive ? 3.0 : 2.2;
    }

    // 2. Smooth Kinematic Interpolation for Doors, Shrouds, Latches, Bolts, QDs & FRUs
    const speed = delta * 1.45;
    this.parts.forEach((entry, key) => {
      const cur = this.partProgress[key] ?? 0;
      const tgt = this.partTarget[key] ?? 0;
      if (Math.abs(cur - tgt) < 1e-4) return;

      const next = Math.abs(tgt - cur) <= speed ? tgt : cur + Math.sign(tgt - cur) * speed;
      this.partProgress[key] = next;
      const e = next * next * (3 - 2 * next);
      const o = entry.obj;
      const bp = entry.basePos;
      const br = entry.baseRot;

      switch (key) {
        // --- Sample A: uMR Omega 3.0T ---
        case 'Door_Left_Cabinet':
          o.rotation.y = br.y - 1.78 * e;
          break;
        case 'Breaker_Rotary_Handle':
          o.rotation.x = br.x + (Math.PI / 2) * e;
          break;
        case 'Conn_Fiber_Backplane_Plug':
          o.position.x = bp.x - 0.14 * e;
          break;
        case 'Fastener_Rack_Thumbscrews':
          o.position.x = bp.x - 0.055 * e;
          o.rotation.x = br.x - Math.PI * 6.0 * next;
          break;
        case 'FRU_RF_Optical_Receiver':
          o.position.x = bp.x - 0.36 * e;
          break;
        case 'Fastener_TopShroud_Bolts':
          o.position.y = bp.y + 0.085 * e;
          o.rotation.y = br.y + Math.PI * 6.0 * next;
          break;
        case 'Gantry_Top_Cryo_Shroud':
          o.position.y = bp.y + 0.32 * e;
          o.position.z = bp.z - 0.72 * e;
          break;
        case 'Conn_Coldhead_Motor_Cable':
          o.position.z = bp.z + 0.11 * e;
          break;
        case 'Conn_Helium_Flex_Lines':
          o.position.x = bp.x - 0.11 * e;
          break;
        case 'Fastener_Coldhead_Flange':
          o.position.y = bp.y + 0.065 * e;
          o.rotation.y = br.y + Math.PI * 6.0 * next;
          break;
        case 'FRU_Coldhead_4K_Assembly':
          o.position.y = bp.y + 0.38 * e;
          break;
        case 'FRU_Coolant_Filter':
          o.position.y = bp.y - 0.14 * e;
          o.position.x = bp.x - 0.06 * e;
          o.rotation.y = br.y + Math.PI * 6.0 * next;
          break;

        // --- Sample B: uEXPLORER 55cm Separation Channel ---
        case 'Latch_Tandem_Seam_Clamp':
          o.position.x = bp.x + 0.036 * e;
          o.rotation.x = br.x - 0.72 * e;
          break;
        case 'Lock_Tandem_Rail_Pin':
          o.position.y = bp.y - 0.036 * e;
          break;
        case 'PET_Bias_Rotary_Handle':
          o.rotation.z = br.z + (Math.PI / 2) * e;
          break;
        case 'Fastener_Sector_Cover_Bolts':
          o.position.z = bp.z + 0.065 * e;
          break;
        case 'Cover_PET_Sector_Shield':
          o.position.z = bp.z + 0.16 * e;
          o.position.x = bp.x + 0.38 * e;
          o.position.y = bp.y - 0.82 * e;
          break;
        case 'Conn_Cassette_Optical_HV':
          o.position.z = bp.z + 0.11 * e;
          o.position.y = bp.y + 0.045 * e;
          o.position.x = bp.x + 0.045 * e;
          break;
        case 'Conn_Cassette_Coolant_QD':
          o.position.z = bp.z + 0.11 * e;
          o.position.x = bp.x + 0.08 * e;
          o.position.y = bp.y - 0.035 * e;
          break;
        case 'Fastener_Cassette_WedgeLocks':
          o.position.z = bp.z + 0.055 * e;
          break;
        case 'FRU_PET_Detector_Cassette':
          o.position.z = bp.z + 0.39 * e;
          break;
        case 'FRU_PET_Coolant_Strainer':
          o.position.y = bp.y - 0.13 * e;
          o.position.z = bp.z + 0.08 * e;
          o.rotation.y = br.y + Math.PI * 6.0 * next;
          break;
        case 'Conn_TOF_Sync_QSFP':
          o.position.z = bp.z + 0.11 * e;
          o.position.x = bp.x + 0.04 * e;
          break;
        case 'Fastener_TOF_Sync_Bolts':
          o.position.z = bp.z + 0.06 * e;
          break;
        case 'FRU_TOF_Clock_Sync':
          o.position.z = bp.z + 0.16 * e;
          break;
      }
    });

    // 3. Animate 3D Guide Arrow Bobbing & Emissive Component Highlights
    if (!this.isOpen) return;

    if (this.guideArrow.visible) {
      const bob = Math.sin(elapsed * 4.4) * 0.032;
      this.guideArrow.position.copy(this.arrowBasePos).addScaledVector(this.arrowAxis, bob);
    }

    this.clearAllHighlights();
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);

    if (this.activeTab === 'diagnostics') {
      const fault: FaultScenarioSpec | undefined = FAULT_SCENARIOS[this.activeFaultCode];
      if (fault && !this.isFaultResolved) {
        fault.faultPrimaryNodes.forEach((nodeKey) => {
          this.tintPartEmissive(nodeKey, 0xef4444, 0.38 + 0.95 * pulse);
        });
        fault.suspectUpstreamNodes.forEach((nodeKey) => {
          this.tintPartEmissive(nodeKey, 0xf59e0b, 0.22 + 0.48 * pulse);
        });
      } else if (fault && this.isFaultResolved && !this.isNormalCode(this.activeFaultCode)) {
        fault.faultPrimaryNodes.forEach((nodeKey) => {
          this.tintPartEmissive(nodeKey, 0x10b981, 0.32 + 0.35 * pulse);
        });
      }
    } else if (this.activeTab === 'sop' && this.sopMode === 'guided') {
      const sop = SERVICE_SOPS[this.activeSopId];
      if (sop && this.currentStepIdx < sop.steps.length) {
        const targetKey = sop.steps[this.currentStepIdx].targetPartKey;
        this.tintPartEmissive(targetKey, 0x0ea5e9, 0.28 + 0.72 * pulse);
      }
    }
  }

  private tintPartEmissive(partKey: string, hexColor: number, intensity: number) {
    const entry = this.parts.get(partKey);
    if (!entry) return;
    entry.meshes.forEach((m) => {
      m.mat.emissive.setHex(hexColor);
      m.mat.emissiveIntensity = intensity;
    });
  }

  public getState(): IetmUIState {
    return {
      isOpen: this.isOpen,
      deviceId: this.deviceId,
      isSupportedDevice: this.isSupportedDevice,
      activeTab: this.activeTab,
      activeFaultCode: this.activeFaultCode,
      isFaultResolved: this.isFaultResolved,
      probedTestPointIds: Array.from(this.probedTestPoints),
      activeSopId: this.activeSopId,
      sopMode: this.sopMode,
      currentStepIdx: this.currentStepIdx,
      selectedTool: this.selectedTool,
      alert: this.alertBanner
    };
  }

  private emitUI() {
    this.onUIUpdate(this.getState());
  }
}
