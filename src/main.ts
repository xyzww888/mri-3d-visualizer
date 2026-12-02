import * as THREE from 'three';
import './assets/styles/main.css';
import { Viewer } from './core/Viewer';
import { Lighting } from './core/Lighting';
import { Environment } from './core/Environment';
import { LoadingOverlay } from './ui/LoadingOverlay';
import { ModelLoader, LoadedModelResult } from './components/ModelLoader';
import { Annotations } from './components/Annotations';
import { GUIControls } from './ui/GUIControls';
import {
  BionicGraspPose,
  HumanCrewManager,
  CrewRole,
  CameraControlMode,
  CrewHUDState
} from './components/HumanCrew';
import { ServiceIETM, IetmUIState, IetmTab, SopRunMode } from './components/ServiceIETM';
import {
  DEVICE_IETM_CONFIG,
  FAULT_SCENARIOS,
  getToolDisplay,
  isIetmSupportedDevice,
  SERVICE_SOPS,
  SERVICE_TOOLS,
  ServiceToolId
} from './config/serviceSopData';
import { DEVICE_PROFILES, DeviceProfile } from './config/constants';

class App {
  public viewer: Viewer;
  public lighting: Lighting;
  public environment: Environment;
  private loadingOverlay: LoadingOverlay;
  private modelLoader: ModelLoader;
  public humanCrew: HumanCrewManager;
  public serviceIetm: ServiceIETM;
  public annotations!: Annotations;
  public guiControls!: GUIControls;
  public modelResult!: LoadedModelResult;
  public currentProfile: DeviceProfile = DEVICE_PROFILES['uexplorer-petct'];
  public isReady = false;

  private bedProgress = 0;
  private bedTargetProgress = 0;
  private isBedAnimating = false;

  private tandemProgress = 0;
  private tandemTargetProgress = 0;
  private isTandemAnimating = false;

  private isRotorSpinning = false;
  private areCoilsMounted = false;
  private isCutaway = false;
  private isLaserOn = false;
  private isDarkStudio = false;
  private isWireframe = false;
  private isHaloBreathing = true;
  private areAllCrewHidden = false;

  private floorRaycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();

  constructor() {
    const paramModel = new URLSearchParams(window.location.search).get('model');
    if (paramModel === 'mr' || paramModel === 'umr') this.currentProfile = DEVICE_PROFILES['umr-omega-30t'];
    else if (paramModel === 'uct') this.currentProfile = DEVICE_PROFILES['uct-960-plus'];
    else if (paramModel === 'uexplorer' || paramModel === 'mi') this.currentProfile = DEVICE_PROFILES['uexplorer-petct'];

    this.loadingOverlay = new LoadingOverlay();
    this.loadingOverlay.update(15, '初始化纯净白演播室渲染管线...');

    this.viewer = new Viewer('webgl');
    this.lighting = new Lighting(this.viewer.scene);
    this.environment = new Environment(this.viewer.scene);
    this.modelLoader = new ModelLoader();
    this.humanCrew = new HumanCrewManager(this.viewer, {
      getBedProgress: () => this.bedProgress,
      isLaserOn: () => this.isLaserOn,
      areCoilsMounted: () => this.areCoilsMounted,
      isCutawayOn: () => this.isCutaway,
      isRotorSpinning: () => this.isRotorSpinning,
      isTandemSeparated: () => this.tandemTargetProgress === 1,
      onEnsureBedOut: () => {
        if (this.bedTargetProgress !== 0 || this.bedProgress > 0.02) {
          this.setBedInBore(false);
        }
        if (this.tandemTargetProgress !== 0) {
          this.setTandemSeparated(false);
        }
      },
      onToggleBed: () => this.toggleBedMovement(),
      onAdvanceBed: (inBore) => this.setBedInBore(inBore),
      onSetCoils: (mounted) => this.setCoilsMounted(mounted),
      onSetLaser: (enabled) => this.setLaserMode(enabled),
      onEnterServiceState: (active) => this.setServiceState(active),
      onToggleRotor: () => this.setRotorSpinning(!this.isRotorSpinning),
      onToggleTandem: () => this.setTandemSeparated(this.tandemTargetProgress === 0),
      onHUDStateChange: (state) => this.syncCrewHUD(state)
    });

    this.serviceIetm = new ServiceIETM(this.viewer, this.humanCrew, {
      onSetCutaway: (enabled) => this.setCutawayMode(enabled),
      onSetTandemSeparated: (separated) => this.setTandemSeparated(separated),
      onUIUpdate: (state) => this.syncIetmUI(state)
    });

    this.init();
  }

  private async init() {
    try {
      this.loadingOverlay.update(20, '载入 1:1 技师 · 患者 · 服务工程师骨骼模型...');
      await this.humanCrew.loadAll();
      await this.loadDeviceProfile(this.currentProfile, true);
      this.initUIEvents();
      this.initAnimationLoop();
      this.isReady = true;
      (window as unknown as Record<string, unknown>).__mriApp = this;
    } catch (err) {
      console.error('[App] 初始化失败:', err);
      this.loadingOverlay.update(100, '加载异常，请查看控制台日志');
    }
  }

  public async loadDeviceProfile(profile: DeviceProfile, firstLoad = false) {
    this.currentProfile = profile;
    this.bedProgress = 0;
    this.bedTargetProgress = 0;
    this.isBedAnimating = false;
    this.tandemProgress = 0;
    this.tandemTargetProgress = 0;
    this.isTandemAnimating = false;
    this.isRotorSpinning = false;
    this.areCoilsMounted = false;
    this.isCutaway = false;
    this.isWireframe = false;

    const loadingTitle = document.getElementById('loading-title');
    if (loadingTitle) loadingTitle.textContent = profile.title;

    if (!firstLoad) {
      const overlayEl = document.getElementById('loading-overlay');
      if (overlayEl) {
        overlayEl.style.display = 'flex';
        overlayEl.classList.remove('fade-out');
      }
      this.humanCrew.detachPatient();
      this.modelResult?.dispose();
      this.guiControls?.destroy();
    }

    this.modelResult = await this.modelLoader.load(
      this.viewer.scene,
      (percent, msg) => this.loadingOverlay.update(percent, msg),
      profile
    );

    this.syncHUDForProfile(profile);
    this.humanCrew.attachToDevice(this.modelResult, profile);

    if (firstLoad) {
      this.annotations = new Annotations(
        this.viewer,
        (item) => {
          if (profile.supportsCoils && item.id === 'rf-coil' && !this.areCoilsMounted) {
            this.setCoilsMounted(true);
          }
        },
        profile.annotations
      );
    } else {
      this.annotations.setItems(profile.annotations);
    }

    this.initGUI();
    await this.serviceIetm.attachToDevice(this.modelResult, profile.deviceId);

    if (!(this.serviceIetm.isWorkbenchOpen() && this.serviceIetm.isDeviceSupported(profile.deviceId))) {
      const pView = profile.cameraViews.perspective;
      this.viewer.animateCameraTo(pView.position, pView.target, 1.0);
    }

    requestAnimationFrame(() => {
      this.loadingOverlay.hide();
    });
  }

  private syncHUDForProfile(profile: DeviceProfile) {
    const titleEl = document.getElementById('hud-device-title');
    const subEl = document.getElementById('hud-device-subtitle');
    if (titleEl) titleEl.textContent = profile.title;
    if (subEl) subEl.textContent = profile.subtitle;

    const badge = document.getElementById('model-source-badge');
    const badgeText = document.getElementById('model-source-text');
    if (badge && badgeText) {
      badge.className = this.modelResult.isRealGLB ? 'badge badge-success' : 'badge badge-warning';
      badgeText.textContent = this.modelResult.isRealGLB ? profile.badgeLabel : '几何工程占位模式';
    }

    document.querySelectorAll<HTMLButtonElement>('.model-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.device === profile.deviceId);
    });

    const coilsBtn = document.getElementById('btn-toggle-coils');
    if (coilsBtn) {
      coilsBtn.classList.toggle('hidden-ctrl', !profile.supportsCoils);
      coilsBtn.classList.remove('active');
    }

    const rotorBtn = document.getElementById('btn-toggle-rotor');
    const rotorText = document.getElementById('rotor-btn-text');
    if (rotorBtn) {
      rotorBtn.classList.toggle('hidden-ctrl', !profile.supportsRotorSpin);
      rotorBtn.classList.remove('active');
    }
    if (rotorText) rotorText.textContent = 'CT 滑环球管旋转演示';

    const tandemBtn = document.getElementById('btn-toggle-tandem');
    const tandemText = document.getElementById('tandem-btn-text');
    if (tandemBtn) {
      tandemBtn.classList.toggle('hidden-ctrl', !profile.supportsTandemSeparation);
      tandemBtn.classList.remove('active');
    }
    if (tandemText) tandemText.textContent = 'CT/PET 导轨分离检修态';

    const cutawayBtn = document.getElementById('btn-toggle-cutaway');
    const cutawayText = document.getElementById('cutaway-btn-text');
    if (cutawayBtn) cutawayBtn.classList.remove('active');
    if (cutawayText) cutawayText.textContent = profile.cutawayLabel;

    const bedText = document.getElementById('bed-btn-text');
    if (bedText) bedText.textContent = '推进检查床 (进孔)';

    const wireBtn = document.getElementById('btn-toggle-wireframe');
    if (wireBtn) wireBtn.classList.remove('active');
  }

  private initGUI() {
    this.guiControls = new GUIControls(
      this.viewer,
      this.lighting,
      this.environment,
      this.modelResult,
      this.currentProfile,
      {
        onBedToggle: () => this.toggleBedMovement(),
        onCoilsToggle: (enabled) => this.setCoilsMounted(enabled),
        onRotorToggle: (enabled) => this.setRotorSpinning(enabled),
        onTandemToggle: (separated) => this.setTandemSeparated(separated),
        onCutawayToggle: (enabled) => this.setCutawayMode(enabled),
        onLaserToggle: (enabled) => this.setLaserMode(enabled),
        onStudioThemeToggle: (dark) => this.setStudioTheme(dark),
        onHaloPulseToggle: (enabled) => {
          this.isHaloBreathing = enabled;
          if (!enabled) this.lighting.setHaloBreathingScale(1.0);
        },
        onCrewRoleToggle: (role, visible) => this.setCrewRoleVisible(role, visible),
        onTechHeightChange: (h) => this.humanCrew.setTechnicianHeight(h),
        onClinicalSimToggle: () => this.humanCrew.toggleClinicalWorkflow(),
        onServiceSimToggle: () => this.humanCrew.toggleServiceWorkflow()
      }
    );
  }

  private initUIEvents() {
    // 0. Device Switcher Tabs (MR / MI / CT)
    document.querySelectorAll<HTMLButtonElement>('.model-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const devId = tab.dataset.device;
        if (devId && DEVICE_PROFILES[devId] && devId !== this.currentProfile.deviceId) {
          void this.loadDeviceProfile(DEVICE_PROFILES[devId]);
        }
      });
    });

    // 1. Camera View Presets (returns camera mode to Free Orbit smoothly)
    const viewButtons = document.querySelectorAll<HTMLButtonElement>('.btn-view');
    viewButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        viewButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        const viewKey = btn.dataset.view;
        if (viewKey && this.currentProfile.cameraViews[viewKey]) {
          this.humanCrew.handleOrbitPresetSelected();
          const preset = this.currentProfile.cameraViews[viewKey];
          this.viewer.animateCameraTo(preset.position, preset.target, 1.15);
        }
      });
    });

    // 2. Active Controlled Role Selector (1 / 2 / 3) & Camera Mode Switcher (V)
    document.querySelectorAll<HTMLButtonElement>('.btn-role').forEach((btn) => {
      btn.addEventListener('click', () => {
        const role = btn.dataset.role as CrewRole | undefined;
        if (!role) return;
        this.areAllCrewHidden = false;
        const hideAllBtn = document.getElementById('btn-toggle-all-crew');
        if (hideAllBtn) hideAllBtn.textContent = '隐藏人物';
        this.humanCrew.setActiveRole(role);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('.btn-role-vis').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const role = btn.dataset.roleVis as CrewRole | undefined;
        if (!role) return;
        const nextVis = !this.humanCrew.isRoleVisible(role);
        this.humanCrew.setRoleVisible(role, nextVis);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('.btn-cam-mode').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.cammode as CameraControlMode | undefined;
        if (mode) {
          this.humanCrew.setCameraMode(mode);
        }
      });
    });

    const toggleAllBtn = document.getElementById('btn-toggle-all-crew');
    toggleAllBtn?.addEventListener('click', () => {
      this.areAllCrewHidden = !this.areAllCrewHidden;
      const vis = !this.areAllCrewHidden;
      this.humanCrew.setRoleVisible('technician', vis);
      this.humanCrew.setRoleVisible('patient', vis);
      this.humanCrew.setRoleVisible('engineer', vis);
      if (this.areAllCrewHidden && this.humanCrew.getCameraMode() !== 'orbit') {
        this.humanCrew.setCameraMode('orbit');
      }
      toggleAllBtn.textContent = this.areAllCrewHidden ? '显示人物' : '隐藏人物';
    });

    // Double-click anywhere on the gallery floor to walk the active character there
    this.viewer.canvas.addEventListener('dblclick', (e) => {
      const rect = this.viewer.canvas.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.floorRaycaster.setFromCamera(this.pointerNDC, this.viewer.camera);
      const hits = this.floorRaycaster.intersectObject(this.environment.floorMesh, false);
      if (hits.length > 0) {
        this.humanCrew.walkActiveRoleTo(hits[0].point);
      }
    });

    document.getElementById('btn-sim-clinical')?.addEventListener('click', () => {
      this.areAllCrewHidden = false;
      const hideAllBtn = document.getElementById('btn-toggle-all-crew');
      if (hideAllBtn) hideAllBtn.textContent = '隐藏人物';
      this.humanCrew.toggleClinicalWorkflow();
    });

    document.getElementById('btn-sim-service')?.addEventListener('click', () => {
      this.areAllCrewHidden = false;
      const hideAllBtn = document.getElementById('btn-toggle-all-crew');
      if (hideAllBtn) hideAllBtn.textContent = '隐藏人物';
      this.humanCrew.toggleServiceWorkflow();
    });

    document.querySelectorAll<HTMLButtonElement>('.btn-grasp').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pose = btn.dataset.grasp as BionicGraspPose | undefined;
        if (!pose) return;
        const cur = this.humanCrew.getEngineerHandGraspPreview();
        const next = cur === pose ? null : pose;
        this.humanCrew.setEngineerHandGraspPreview(next);
        document.querySelectorAll<HTMLButtonElement>('.btn-grasp').forEach((b) => {
          b.classList.toggle('active', b.dataset.grasp === next);
        });
      });
    });

    document.getElementById('btn-focus-eng-hand')?.addEventListener('click', () => {
      if (!this.humanCrew.getEngineerHandGraspPreview()) {
        this.humanCrew.setEngineerHandGraspPreview('pinch');
        document.querySelectorAll<HTMLButtonElement>('.btn-grasp').forEach((b) => {
          b.classList.toggle('active', b.dataset.grasp === 'pinch');
        });
      }
      // Wait one animation frame for showcase arm pose before flying macro camera
      requestAnimationFrame(() => this.humanCrew.focusCameraOnEngineerHand('R'));
    });

    document.getElementById('btn-toggle-bed')?.addEventListener('click', () => this.toggleBedMovement());

    // 3. IETM Visual Disassembly & Diagnostics Workbench (Supports uMR Omega 3.0T & uEXPLORER)
    document.getElementById('btn-toggle-ietm')?.addEventListener('click', async () => {
      const nextOpen = !this.serviceIetm.isWorkbenchOpen();
      if (nextOpen && !this.serviceIetm.isDeviceSupported(this.currentProfile.deviceId)) {
        await this.loadDeviceProfile(DEVICE_PROFILES['uexplorer-petct']);
      }
      await this.serviceIetm.setOpen(nextOpen);
    });

    document.getElementById('btn-close-ietm')?.addEventListener('click', () => {
      void this.serviceIetm.setOpen(false);
    });

    document.querySelectorAll<HTMLButtonElement>('.ietm-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const t = tab.dataset.ietmtab as IetmTab | undefined;
        if (t) this.serviceIetm.setTab(t);
      });
    });

    document.getElementById('ietm-fault-select')?.addEventListener('change', (e) => {
      this.serviceIetm.selectFaultScenario((e.target as HTMLSelectElement).value);
    });

    document.getElementById('btn-ietm-goto-sop')?.addEventListener('click', () => {
      this.serviceIetm.jumpToRecommendedSop();
    });

    document.querySelectorAll<HTMLButtonElement>('.ietm-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.sopmode as SopRunMode | undefined;
        if (m) this.serviceIetm.setSopMode(m);
      });
    });

    document.getElementById('ietm-sop-select')?.addEventListener('change', (e) => {
      this.serviceIetm.selectSop((e.target as HTMLSelectElement).value, true);
    });

    document.getElementById('btn-sop-prev')?.addEventListener('click', () => {
      this.serviceIetm.stepBackwardSop();
    });

    document.getElementById('btn-sop-exec')?.addEventListener('click', () => {
      this.serviceIetm.executeCurrentSopStep(true);
    });

    document.getElementById('btn-sop-reset')?.addEventListener('click', () => {
      this.serviceIetm.resetAssembly();
    });

    document.getElementById('btn-toggle-coils')?.addEventListener('click', () => this.setCoilsMounted(!this.areCoilsMounted));
    document.getElementById('btn-toggle-cutaway')?.addEventListener('click', () => this.setCutawayMode(!this.isCutaway));
    document.getElementById('btn-toggle-laser')?.addEventListener('click', () => this.setLaserMode(!this.isLaserOn));
    document.getElementById('btn-toggle-studio')?.addEventListener('click', () => this.setStudioTheme(!this.isDarkStudio));

    document.getElementById('btn-toggle-rotor')?.addEventListener('click', () => {
      this.setRotorSpinning(!this.isRotorSpinning);
    });

    document.getElementById('btn-toggle-tandem')?.addEventListener('click', () => {
      this.setTandemSeparated(this.tandemTargetProgress === 0);
    });

    const annoBtn = document.getElementById('btn-toggle-annotations');
    annoBtn?.addEventListener('click', () => {
      const visible = this.annotations.toggleVisibility();
      annoBtn.classList.toggle('active', visible);
    });

    const wireBtn = document.getElementById('btn-toggle-wireframe');
    wireBtn?.addEventListener('click', () => {
      this.isWireframe = !this.isWireframe;
      this.modelResult.setWireframe(this.isWireframe);
      this.humanCrew.setWireframe(this.isWireframe);
      wireBtn.classList.toggle('active', this.isWireframe);
    });
  }

  private syncIetmUI(state: IetmUIState) {
    const drawer = document.getElementById('ietm-drawer');
    const toggleBtn = document.getElementById('btn-toggle-ietm');
    if (drawer) drawer.classList.toggle('hidden', !state.isOpen || !state.isSupportedDevice);
    if (toggleBtn) toggleBtn.classList.toggle('active', state.isOpen && state.isSupportedDevice);

    if (!state.isOpen || !state.isSupportedDevice) return;

    const devCfg = isIetmSupportedDevice(state.deviceId) ? DEVICE_IETM_CONFIG[state.deviceId] : null;
    if (devCfg) {
      const eyebrowEl = document.getElementById('ietm-eyebrow');
      if (eyebrowEl) eyebrowEl.textContent = devCfg.eyebrow;
      const toolTitleEl = document.getElementById('ietm-tool-section-title');
      if (toolTitleEl) toolTitleEl.textContent = devCfg.toolSectionTitle;
    }

    document.querySelectorAll<HTMLButtonElement>('.ietm-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.ietmtab === state.activeTab);
    });
    document.getElementById('ietm-panel-diag')?.classList.toggle('hidden', state.activeTab !== 'diagnostics');
    document.getElementById('ietm-panel-sop')?.classList.toggle('hidden', state.activeTab !== 'sop');

    const alertEl = document.getElementById('ietm-alert');
    if (alertEl) {
      if (state.alert) {
        alertEl.className = `ietm-alert alert-${state.alert.level}`;
        alertEl.textContent = state.alert.message;
      } else {
        alertEl.className = 'ietm-alert hidden';
      }
    }

    // 1. Diagnostics Tab Sync (Rebuild <select> options when device switches)
    const faultSel = document.getElementById('ietm-fault-select') as HTMLSelectElement | null;
    if (faultSel && devCfg && faultSel.dataset.device !== state.deviceId) {
      faultSel.innerHTML = '';
      devCfg.faultCodes.forEach((code) => {
        const fSpec = FAULT_SCENARIOS[code];
        if (!fSpec) return;
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = fSpec.optionLabel;
        faultSel.appendChild(opt);
      });
      faultSel.dataset.device = state.deviceId;
    }
    if (faultSel && faultSel.value !== state.activeFaultCode) {
      faultSel.value = state.activeFaultCode;
    }

    const fault = FAULT_SCENARIOS[state.activeFaultCode];
    if (fault) {
      const isHealthyBaseline = fault.severity === 'normal';
      const subEl = document.getElementById('ietm-diag-subsystem');
      if (subEl) subEl.textContent = fault.subsystem;

      const stEl = document.getElementById('ietm-diag-status');
      if (stEl) {
        if (state.isFaultResolved || isHealthyBaseline) {
          stEl.className = 'ietm-state-pill state-ok';
          stEl.textContent = isHealthyBaseline ? '运行健康' : '已修复消警';
        } else if (fault.severity === 'critical') {
          stEl.className = 'ietm-state-pill state-critical';
          stEl.textContent = '严重告警 · 待排故';
        } else {
          stEl.className = 'ietm-state-pill state-warning';
          stEl.textContent = '预警降额 · 待排故';
        }
      }

      const symEl = document.getElementById('ietm-diag-symptom');
      if (symEl) symEl.textContent = fault.symptom;

      const tpList = document.getElementById('ietm-tp-list');
      if (tpList) {
        tpList.innerHTML = '';
        fault.testPoints.forEach((tp) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ietm-tp-btn';
          const probed = state.probedTestPointIds.includes(tp.id);
          const isPass = state.isFaultResolved || tp.isPassInFault;
          const valStr = state.isFaultResolved ? tp.normalReading : tp.faultReading;

          const nameSpan = document.createElement('span');
          nameSpan.textContent = tp.label;

          const rightSpan = document.createElement('span');
          if (!probed) {
            rightSpan.className = 'tp-val-probe';
            rightSpan.textContent = '点击点测 ▸';
          } else {
            rightSpan.className = isPass ? 'tp-val-pass' : 'tp-val-fail';
            rightSpan.textContent = `${valStr} (${isPass ? 'PASS' : 'FAIL'})`;
          }

          btn.appendChild(nameSpan);
          btn.appendChild(rightSpan);
          btn.addEventListener('click', () => this.serviceIetm.probeTestPoint(tp.id));
          tpList.appendChild(btn);
        });
      }

      const rcEl = document.getElementById('ietm-diag-rootcause');
      if (rcEl) rcEl.textContent = fault.rootCauseSummary;
      const pnEl = document.getElementById('ietm-diag-partno');
      if (pnEl) pnEl.textContent = `目标备件：${fault.partNumber}`;

      const gotoBtn = document.getElementById('btn-ietm-goto-sop');
      if (gotoBtn) gotoBtn.classList.toggle('hidden-ctrl', isHealthyBaseline);
    }

    // 2. SOP Disassembly & Training Tab Sync
    document.querySelectorAll<HTMLButtonElement>('.ietm-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.sopmode === state.sopMode);
    });

    const sopSel = document.getElementById('ietm-sop-select') as HTMLSelectElement | null;
    if (sopSel && devCfg && sopSel.dataset.device !== state.deviceId) {
      sopSel.innerHTML = '';
      devCfg.sopIds.forEach((sopId) => {
        const sSpec = SERVICE_SOPS[sopId];
        if (!sSpec) return;
        const opt = document.createElement('option');
        opt.value = sopId;
        opt.textContent = sSpec.optionLabel;
        sopSel.appendChild(opt);
      });
      sopSel.dataset.device = state.deviceId;
    }
    if (sopSel && sopSel.value !== state.activeSopId) {
      sopSel.value = state.activeSopId;
    }

    const toolGrid = document.getElementById('ietm-tool-grid');
    if (toolGrid) {
      toolGrid.innerHTML = '';
      SERVICE_TOOLS.forEach((tool) => {
        const disp = getToolDisplay(tool, state.deviceId);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn ietm-tool-btn ${tool.isMagneticHazard ? 'hazard-tool' : ''} ${
          state.selectedTool === tool.id ? 'active' : ''
        }`;
        b.title = disp.description;
        b.textContent = disp.shortName;
        b.addEventListener('click', () => this.serviceIetm.selectTool(tool.id as ServiceToolId));
        toolGrid.appendChild(b);
      });
    }

    const sop = SERVICE_SOPS[state.activeSopId];
    if (sop) {
      const detailBox = document.getElementById('ietm-active-step-box');
      if (detailBox) {
        detailBox.innerHTML = '';
        if (state.currentStepIdx < sop.steps.length) {
          const st = sop.steps[state.currentStepIdx];
          const head = document.createElement('div');
          head.className = 'step-detail-head';
          head.innerHTML = `<span>步骤 ${st.stepIndex}/${sop.steps.length} · ${st.title}</span>`;

          const specTag = document.createElement('div');
          specTag.className = 'step-spec-tag';
          const reqToolSpec = SERVICE_TOOLS.find((t) => t.id === st.requiredTool);
          const reqTool = reqToolSpec ? getToolDisplay(reqToolSpec, state.deviceId).shortName : st.requiredTool;
          specTag.textContent =
            state.sopMode === 'guided'
              ? `工具：${reqTool} ｜ 工艺：${st.torqueOrSpec}`
              : `考核要求：请选对专用工具后，直接在 3D 视图中点击目标部件拆装`;

          const desc = document.createElement('p');
          desc.className = 'ietm-desc';
          desc.textContent = st.instruction;

          detailBox.appendChild(head);
          detailBox.appendChild(specTag);
          detailBox.appendChild(desc);

          if (st.safetyNote) {
            const safe = document.createElement('div');
            safe.className = 'step-safety-note';
            safe.textContent = `⚡ ${st.safetyNote}`;
            detailBox.appendChild(safe);
          }
        } else {
          const doneTitle = document.createElement('div');
          doneTitle.className = 'step-detail-head';
          doneTitle.textContent = `🎉 工单闭环完成 · ${sop.partNumber} 已复测上线`;
          const doneSub = document.createElement('p');
          doneSub.className = 'ietm-desc';
          doneSub.textContent = '全流程扭矩校验与上电自检均已通过，可点击下方按钮重新演练。';
          detailBox.appendChild(doneTitle);
          detailBox.appendChild(doneSub);
        }
      }

      const stepList = document.getElementById('ietm-step-list');
      if (stepList) {
        stepList.innerHTML = '';
        sop.steps.forEach((st, idx) => {
          const row = document.createElement('div');
          const isDone = idx < state.currentStepIdx;
          const isCur = idx === state.currentStepIdx;
          row.className = `ietm-step-item ${isDone ? 'step-done' : ''} ${isCur ? 'step-current' : ''}`;

          const badge = document.createElement('span');
          badge.className = 'step-num-badge';
          badge.textContent = isDone ? '✓' : String(st.stepIndex);

          const txt = document.createElement('span');
          txt.textContent = st.title;

          row.appendChild(badge);
          row.appendChild(txt);
          stepList.appendChild(row);
        });
      }

      const execBtn = document.getElementById('btn-sop-exec');
      if (execBtn) {
        if (state.currentStepIdx >= sop.steps.length) {
          execBtn.textContent = '重新演练 SOP';
        } else if (state.sopMode === 'training') {
          execBtn.textContent = '考核中(请点3D部件)';
        } else {
          execBtn.textContent = `执行第 ${state.currentStepIdx + 1} 步 (Space)`;
        }
      }
    }
  }

  public setCrewRoleVisible(role: CrewRole, visible: boolean) {
    this.humanCrew.setRoleVisible(role, visible);
  }

  private syncCrewHUD(state: CrewHUDState) {
    const roleLabels: Record<CrewRole, string> = {
      technician: '技师',
      patient: '患者',
      engineer: '工程师'
    };

    document.querySelectorAll<HTMLButtonElement>('.btn-role').forEach((btn) => {
      const role = btn.dataset.role as CrewRole | undefined;
      if (!role) return;
      const vis = this.humanCrew.isRoleVisible(role);
      btn.classList.toggle('active', role === state.activeRole && vis);
    });

    document.querySelectorAll<HTMLElement>('.crew-role-item').forEach((item) => {
      const role = item.dataset.role as CrewRole | undefined;
      if (!role) return;
      const vis = this.humanCrew.isRoleVisible(role);
      item.classList.toggle('is-hidden', !vis);
      const eyeBtn = item.querySelector<HTMLButtonElement>('.btn-role-vis');
      if (eyeBtn) {
        eyeBtn.title = `${vis ? '隐藏' : '显示'}${roleLabels[role]}`;
        eyeBtn.setAttribute('aria-pressed', String(!vis));
      }
    });

    const anyVisible =
      this.humanCrew.isRoleVisible('technician') ||
      this.humanCrew.isRoleVisible('patient') ||
      this.humanCrew.isRoleVisible('engineer');
    this.areAllCrewHidden = !anyVisible;
    const hideAllBtn = document.getElementById('btn-toggle-all-crew');
    if (hideAllBtn) {
      hideAllBtn.textContent = this.areAllCrewHidden ? '显示人物' : '隐藏人物';
    }

    document.querySelectorAll<HTMLButtonElement>('.btn-cam-mode').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cammode === state.cameraMode);
    });

    const dotEl = document.getElementById('hud-active-dot');
    if (dotEl) {
      dotEl.className = `role-dot ${
        state.activeRole === 'technician'
          ? 'role-dot-tech'
          : state.activeRole === 'patient'
            ? 'role-dot-patient'
            : 'role-dot-eng'
      }`;
    }

    const statusEl = document.getElementById('crew-status-text');
    if (statusEl) statusEl.textContent = state.statusLabel;

    const clinBtn = document.getElementById('btn-sim-clinical');
    const clinTxt = document.getElementById('sim-clinical-text');
    if (clinBtn) clinBtn.classList.toggle('active', state.workflowMode === 'clinical_scan');
    if (clinTxt) {
      clinTxt.textContent =
        state.workflowMode === 'clinical_scan' ? '停止自动摆位演示' : '自动演示：技师摆位进床';
    }

    const srvBtn = document.getElementById('btn-sim-service');
    const srvTxt = document.getElementById('sim-service-text');
    if (srvBtn) srvBtn.classList.toggle('active', state.workflowMode === 'service_maint');
    if (srvTxt) {
      srvTxt.textContent =
        state.workflowMode === 'service_maint' ? '结束工程师检修演示' : '自动演示：工程师检修';
    }

    const graspBox = document.getElementById('engineer-grasp-box');
    if (graspBox) {
      const engVisible = this.humanCrew.isRoleVisible('engineer');
      graspBox.classList.toggle('hidden-ctrl', state.activeRole !== 'engineer' || !engVisible);
      const curGrasp = this.humanCrew.getEngineerHandGraspPreview();
      graspBox.querySelectorAll<HTMLButtonElement>('.btn-grasp').forEach((b) => {
        b.classList.toggle('active', b.dataset.grasp === curGrasp);
      });
    }

    const proxContainer = document.getElementById('proximity-actions');
    if (proxContainer) {
      proxContainer.innerHTML = '';
      state.proximityActions.forEach((act) => {
        const btn = document.createElement('button');
        btn.className = 'prox-btn';
        btn.type = 'button';
        const kbd = document.createElement('span');
        kbd.className = 'prox-kbd';
        kbd.textContent = act.key;
        const lbl = document.createElement('span');
        lbl.textContent = act.label;
        btn.appendChild(kbd);
        btn.appendChild(lbl);
        btn.addEventListener('click', () => act.execute());
        proxContainer.appendChild(btn);
      });
    }
  }

  public setRotorSpinning(spinning: boolean) {
    this.isRotorSpinning = spinning;
    if (this.isRotorSpinning && !this.isCutaway) this.setCutawayMode(true);
    document.getElementById('btn-toggle-rotor')?.classList.toggle('active', this.isRotorSpinning);
    const txt = document.getElementById('rotor-btn-text');
    if (txt) txt.textContent = this.isRotorSpinning ? '停止 CT 滑环旋转' : 'CT 滑环球管旋转演示';
  }

  public setTandemSeparated(separated: boolean) {
    if (!this.currentProfile.supportsTandemSeparation) return;
    this.tandemTargetProgress = separated ? 1 : 0;
    this.isTandemAnimating = true;
    if (separated && this.bedProgress > 0.05) {
      this.setBedInBore(false);
    }
    document.getElementById('btn-toggle-tandem')?.classList.toggle('active', separated);
    const txt = document.getElementById('tandem-btn-text');
    if (txt) txt.textContent = separated ? '合拢 CT/PET 双机架' : 'CT/PET 导轨分离检修态';
  }

  public setServiceState(active: boolean) {
    this.setCutawayMode(active);
    if (this.currentProfile.supportsTandemSeparation) {
      this.setTandemSeparated(active);
    }
    if (this.currentProfile.supportsRotorSpin) {
      this.setRotorSpinning(active);
    }
  }

  public setCoilsMounted(enabled: boolean) {
    this.areCoilsMounted = enabled;
    this.modelResult.setCoilVisibility('head', enabled);
    this.modelResult.setCoilVisibility('body', enabled);
    document.getElementById('btn-toggle-coils')?.classList.toggle('active', enabled);
  }

  public setCutawayMode(enabled: boolean) {
    this.isCutaway = enabled;
    this.modelResult.setCutaway(enabled);
    document.getElementById('btn-toggle-cutaway')?.classList.toggle('active', enabled);
  }

  public setLaserMode(enabled: boolean) {
    this.isLaserOn = enabled;
    this.lighting.setLaserVisible(enabled);
    document.getElementById('btn-toggle-laser')?.classList.toggle('active', enabled);
  }

  public setStudioTheme(dark: boolean) {
    this.isDarkStudio = dark;
    this.viewer.setStudioTheme(dark);
    this.lighting.setStudioTheme(dark);
    this.environment.setStudioTheme(dark);

    document.getElementById('app')?.classList.toggle('theme-dark', dark);
    document.getElementById('btn-toggle-studio')?.classList.toggle('active', dark);
    const studioText = document.getElementById('studio-btn-text');
    if (studioText) studioText.textContent = dark ? '切换纯净白演播室' : '切换星空暗场模式';
  }

  public setBedInBore(inBore: boolean) {
    const target = inBore ? 1 : 0;
    this.bedTargetProgress = target;
    this.isBedAnimating = true;
    const bedBtnText = document.getElementById('bed-btn-text');
    if (bedBtnText) {
      bedBtnText.textContent = target === 1 ? '退回检查床 (出孔)' : '推进检查床 (进孔)';
    }
  }

  public toggleBedMovement() {
    this.setBedInBore(this.bedTargetProgress === 0);
  }

  private initAnimationLoop() {
    this.viewer.registerUpdate((delta, elapsed) => {
      if (this.isBedAnimating) {
        const step = delta * 0.85;
        if (Math.abs(this.bedProgress - this.bedTargetProgress) < step) {
          this.bedProgress = this.bedTargetProgress;
          this.isBedAnimating = false;
        } else {
          this.bedProgress += Math.sign(this.bedTargetProgress - this.bedProgress) * step;
        }
        const eased = this.bedProgress * this.bedProgress * (3 - 2 * this.bedProgress);
        this.modelResult.setBedProgress(eased);
      }

      if (this.isTandemAnimating) {
        const step = delta * 0.9;
        if (Math.abs(this.tandemProgress - this.tandemTargetProgress) < step) {
          this.tandemProgress = this.tandemTargetProgress;
          this.isTandemAnimating = false;
        } else {
          this.tandemProgress += Math.sign(this.tandemTargetProgress - this.tandemProgress) * step;
        }
        const eased = this.tandemProgress * this.tandemProgress * (3 - 2 * this.tandemProgress);
        this.modelResult.setTandemSeparation(eased);
      }

      if (this.isRotorSpinning && this.modelResult?.ctRotor) {
        this.modelResult.ctRotor.rotation.z -= delta * 3.6;
      }

      if (this.isHaloBreathing) {
        const breath = 0.88 + 0.12 * Math.sin(elapsed * 1.3);
        this.lighting.setHaloBreathingScale(breath);
      }

      this.serviceIetm.update(delta, elapsed);
      this.humanCrew.update(delta, elapsed);
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new App();
});
