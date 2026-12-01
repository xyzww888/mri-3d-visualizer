import * as THREE from 'three';
import GUI from 'lil-gui';
import { Viewer } from '../core/Viewer';
import { Lighting } from '../core/Lighting';
import { Environment } from '../core/Environment';
import { LoadedModelResult } from '../components/ModelLoader';
import { CrewRole } from '../components/HumanCrew';
import { DeviceProfile } from '../config/constants';

export interface GUICallbacks {
  onBedToggle: () => void;
  onCoilsToggle: (enabled: boolean) => void;
  onRotorToggle: (enabled: boolean) => void;
  onTandemToggle: (separated: boolean) => void;
  onCutawayToggle: (enabled: boolean) => void;
  onLaserToggle: (enabled: boolean) => void;
  onStudioThemeToggle: (dark: boolean) => void;
  onHaloPulseToggle: (enabled: boolean) => void;
  onCrewRoleToggle: (role: CrewRole, visible: boolean) => void;
  onTechHeightChange: (heightMeters: number) => void;
  onClinicalSimToggle: () => void;
  onServiceSimToggle: () => void;
}

export class GUIControls {
  private gui: GUI;

  constructor(
    viewer: Viewer,
    lighting: Lighting,
    environment: Environment,
    model: LoadedModelResult,
    profile: DeviceProfile,
    callbacks: GUICallbacks
  ) {
    this.gui = new GUI({ title: '光影与工程微调' });
    this.gui.close();

    const crewFolder = this.gui.addFolder('1:1 人体角色与人机模拟');
    const crewParams = {
      showTech: true,
      showPatient: true,
      showEngineer: true,
      techHeight: 1.74,
      simClinical: () => callbacks.onClinicalSimToggle(),
      simService: () => callbacks.onServiceSimToggle()
    };
    crewFolder
      .add(crewParams, 'showTech')
      .name('操作技师 (1.74m)')
      .onChange((v: boolean) => callbacks.onCrewRoleToggle('technician', v));
    crewFolder
      .add(crewParams, 'showPatient')
      .name('受检患者 (1.70m)')
      .onChange((v: boolean) => callbacks.onCrewRoleToggle('patient', v));
    crewFolder
      .add(crewParams, 'showEngineer')
      .name('服务工程师 (1.78m)')
      .onChange((v: boolean) => callbacks.onCrewRoleToggle('engineer', v));
    crewFolder
      .add(crewParams, 'techHeight', 1.55, 1.92, 0.01)
      .name('技师人机身高 (m)')
      .onChange((h: number) => callbacks.onTechHeightChange(h));
    crewFolder.add(crewParams, 'simClinical').name('自动演示：技师摆位进床');
    crewFolder.add(crewParams, 'simService').name('自动演示：工程师检修');

    const mechFolder = this.gui.addFolder('检查床与组件控制');
    const mechParams = {
      progress: 0,
      toggleAction: () => callbacks.onBedToggle(),
      mountCoils: false,
      rotorSpin: false,
      tandemOpen: false,
      cutawayMode: false,
      laserAlignment: false,
      darkStudio: false
    };
    mechFolder
      .add(mechParams, 'progress', 0, 1, 0.01)
      .name('检查床进孔行程')
      .onChange((v: number) => model.setBedProgress(v));
    mechFolder.add(mechParams, 'toggleAction').name('推进 / 退回检查床');

    if (profile.supportsCoils) {
      mechFolder
        .add(mechParams, 'mountCoils')
        .name('装配 uAIFI 射频线圈')
        .onChange((v: boolean) => callbacks.onCoilsToggle(v));
    }
    if (profile.supportsRotorSpin) {
      mechFolder
        .add(mechParams, 'rotorSpin')
        .name('CT 滑环球管旋转')
        .onChange((v: boolean) => callbacks.onRotorToggle(v));
    }
    if (profile.supportsTandemSeparation) {
      mechFolder
        .add(mechParams, 'tandemOpen')
        .name('55cm 导轨分离检修')
        .onChange((v: boolean) => callbacks.onTandemToggle(v));
    }
    mechFolder
      .add(mechParams, 'cutawayMode')
      .name(profile.cutawayLabel)
      .onChange((v: boolean) => callbacks.onCutawayToggle(v));
    mechFolder
      .add(mechParams, 'laserAlignment')
      .name('激光十字定位线')
      .onChange((v: boolean) => callbacks.onLaserToggle(v));
    mechFolder
      .add(mechParams, 'darkStudio')
      .name('星空暗场演播室')
      .onChange((v: boolean) => callbacks.onStudioThemeToggle(v));

    const matFolder = this.gui.addFolder('极简材质与光晕');
    const matParams = {
      color: '#f7f8fa',
      roughness: 0.20,
      haloColor: '#6ad8ff',
      haloIntensity: 2.8,
      haloBreathing: true
    };
    matFolder
      .addColor(matParams, 'color')
      .name('珠光白机壳色温')
      .onChange((c: string) => model.setShellColor(c));
    matFolder
      .add(matParams, 'roughness', 0.05, 0.85, 0.01)
      .name('缎面粗糙度')
      .onChange((v: number) => model.setShellRoughness(v));
    matFolder
      .addColor(matParams, 'haloColor')
      .name('孔内月牙光色')
      .onChange((c: string) => {
        lighting.setHaloColor(c);
        model.setHaloColor(c);
      });
    matFolder
      .add(matParams, 'haloIntensity', 0, 6, 0.1)
      .name('孔内光晕强度')
      .onChange((v: number) => {
        lighting.setHaloIntensity(v * 0.65);
        model.setHaloIntensity(v);
      });
    matFolder
      .add(matParams, 'haloBreathing')
      .name('呼吸柔和调光')
      .onChange((v: boolean) => callbacks.onHaloPulseToggle(v));

    const envFolder = this.gui.addFolder('摄影棚光照与地坪');
    const envParams = {
      exposure: viewer.renderer.toneMappingExposure,
      envIntensity: viewer.scene.environmentIntensity,
      showGrid: false,
      floorRoughness: 0.28
    };
    envFolder
      .add(envParams, 'exposure', 0.6, 1.8, 0.02)
      .name('曝光度')
      .onChange((v: number) => {
        viewer.renderer.toneMappingExposure = v;
      });
    envFolder
      .add(envParams, 'envIntensity', 0.2, 1.6, 0.05)
      .name('柔光箱反射强度')
      .onChange((v: number) => {
        viewer.scene.environmentIntensity = v;
      });
    envFolder
      .add(envParams, 'showGrid')
      .name('显示辅助测量网格')
      .onChange((show: boolean) => {
        environment.gridHelper.visible = show;
      });
    envFolder
      .add(envParams, 'floorRoughness', 0.05, 0.85, 0.05)
      .name('环氧地坪粗糙度')
      .onChange((v: number) => {
        (environment.floorMesh.material as THREE.MeshStandardMaterial).roughness = v;
      });

    const viewFolder = this.gui.addFolder('快速视角切换');
    Object.keys(profile.cameraViews).forEach((k) => {
      const preset = profile.cameraViews[k];
      viewFolder
        .add(
          {
            fn: () => viewer.animateCameraTo(preset.position, preset.target, 1.15)
          },
          'fn'
        )
        .name(preset.name);
    });
  }

  public destroy() {
    this.gui.destroy();
  }
}
