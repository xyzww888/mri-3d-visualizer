import * as THREE from 'three';

export type ServiceToolId = 'titanium_hex' | 'esd_kit' | 'steel_wrench_hazard';
export type IetmSupportedDeviceId = 'umr-omega-30t' | 'uexplorer-petct';

export interface ServiceToolSpec {
  id: ServiceToolId;
  name: string;
  shortName: string;
  isMagneticHazard: boolean;
  description: string;
  deviceOverrides?: Partial<
    Record<
      IetmSupportedDeviceId,
      {
        shortName: string;
        description: string;
      }
    >
  >;
}

export interface DeviceIetmConfig {
  deviceId: IetmSupportedDeviceId;
  eyebrow: string;
  fruGlbPath: string;
  fruPackageName: string;
  toolSectionTitle: string;
  hazardSelectWarning: string;
  hazardBlockError: string;
  defaultFaultCode: string;
  defaultSopId: string;
  faultCodes: string[];
  sopIds: string[];
}

export interface DiagnosticTestPoint {
  id: string;
  label: string;
  targetNode: string;
  nominalRange: string;
  normalReading: string;
  faultReading: string;
  isPassInFault: boolean;
  probeWorldPos: THREE.Vector3;
}

export interface FaultScenarioSpec {
  code: string;
  deviceId: IetmSupportedDeviceId;
  optionLabel: string;
  title: string;
  subsystem: string;
  severity: 'normal' | 'warning' | 'critical';
  symptom: string;
  faultPrimaryNodes: string[];
  suspectUpstreamNodes: string[];
  testPoints: DiagnosticTestPoint[];
  rootCauseSummary: string;
  partNumber: string;
  recommendedSopId: string;
  requiresTandemOpen?: boolean;
  focusCamera: {
    position: THREE.Vector3;
    target: THREE.Vector3;
  };
}

export interface SopStepSpec {
  stepIndex: number;
  id: string;
  title: string;
  actionType: 'disassemble' | 'replace' | 'reassemble';
  targetPartKey: string;
  clickMeshPrefixes: string[];
  requiredTool: ServiceToolId;
  torqueOrSpec: string;
  instruction: string;
  safetyNote?: string;
  targetStateValues: Record<string, number>; // partKey -> 0 (installed/docked) .. 1 (removed/open)
  marksFaultResolved?: boolean;
  arrowOrigin: THREE.Vector3;
  arrowDir: THREE.Vector3;
  engineerPos: THREE.Vector3;
  engineerYaw: number;
  ikTarget: THREE.Vector3;
  cameraView: {
    position: THREE.Vector3;
    target: THREE.Vector3;
  };
}

export interface ServiceSopSpec {
  id: string;
  deviceId: IetmSupportedDeviceId;
  optionLabel: string;
  title: string;
  fruName: string;
  partNumber: string;
  estimatedMinutes: number;
  relatedFaultCode: string;
  steps: SopStepSpec[];
}

export const DEVICE_IETM_CONFIG: Record<IetmSupportedDeviceId, DeviceIetmConfig> = {
  'uexplorer-petct': {
    deviceId: 'uexplorer-petct',
    eyebrow: 'uAI SERVICE · uEXPLORER 探索者 IETM',
    fruGlbPath: '/models/uexplorer_service_fru.glb',
    fruPackageName: 'UEXPLORER_Service_FRU_Package',
    toolSectionTitle: '当前手持工具 (精密定扭与 ESD 防呆校验)',
    hazardSelectWarning: '注意：当前手持无扭矩限位粗柄钢扳手，操作 LYSO 微晶探测器卡匣将引发过扭矩碎裂风险！',
    hazardBlockError:
      '🚨 晶体脆裂与过扭矩安全拦截！LYSO 闪烁微晶阵列与钨准直隔板严禁使用无定扭粗柄钢扳手，请切换「定扭钛合金扳手」或「ESD 光纤快插工具」。',
    defaultFaultCode: 'ERR-PET-302',
    defaultSopId: 'SOP-PET-302',
    faultCodes: ['ERR-PET-302', 'ERR-PET-408', 'ERR-PET-105', 'MI-NORMAL'],
    sopIds: ['SOP-PET-302', 'SOP-PET-408', 'SOP-PET-105']
  },
  'umr-omega-30t': {
    deviceId: 'umr-omega-30t',
    eyebrow: 'uAI SERVICE · uMR Omega 3.0T IETM',
    fruGlbPath: '/models/umr_service_fru.glb',
    fruPackageName: 'UMR_Service_FRU_Package',
    toolSectionTitle: '当前手持工具 (MRI 五高斯无磁校验)',
    hazardSelectWarning: '注意：当前手持铁磁性普通钢扳手，在 3.0T 超导磁体旁操作将触发安全拦截！',
    hazardBlockError:
      '🚨 3.0T 强磁场抛射物安全拦截！严禁在五高斯线内使用普通铬钒钢扳手，请切换「无磁钛合金扳手」或「ESD 光纤工具」。',
    defaultFaultCode: 'ERR-RF-204',
    defaultSopId: 'SOP-RF-204',
    faultCodes: ['ERR-RF-204', 'ERR-CRYO-401', 'ERR-COOL-108', 'NORMAL'],
    sopIds: ['SOP-RF-204', 'SOP-CRYO-401', 'SOP-COOL-108']
  }
};

export function isIetmSupportedDevice(deviceId: string): deviceId is IetmSupportedDeviceId {
  return deviceId in DEVICE_IETM_CONFIG;
}

export const SERVICE_TOOLS: ServiceToolSpec[] = [
  {
    id: 'titanium_hex',
    name: 'Grade-5 无磁/定扭钛合金精密工具组',
    shortName: '无磁钛合金扳手',
    isMagneticHazard: false,
    description: '联影 MRI 专用无磁钛合金内六角、门锁钥匙与铍铜开口扳手，可在 3.0T 五高斯线内安全作业。',
    deviceOverrides: {
      'uexplorer-petct': {
        shortName: '定扭钛合金扳手',
        description: '3.5 N·m 预置定扭钛合金内六角与导轨防溜锁销工具，保护 LYSO 晶体与钨屏蔽端盖免受过应力形变。'
      }
    }
  },
  {
    id: 'esd_kit',
    name: 'ESD 防静电腕带与光纤/无滴漏快插工具',
    shortName: 'ESD 光纤工具',
    isMagneticHazard: false,
    description: '用于插拔 uAIFI 光数字射频背板 MPO 光纤、Cernox 温控航插与精密电子板卡。',
    deviceOverrides: {
      'uexplorer-petct': {
        shortName: 'ESD 光纤快插工具',
        description: '用于安全操作 58.5V SiPM 偏置隔离、505ps TOF 光纤带拔插及 18℃ 无滴漏水冷快插接头。'
      }
    }
  },
  {
    id: 'steel_wrench_hazard',
    name: '普通粗柄无定扭铬钒钢扳手 (违规工具)',
    shortName: '普通钢扳手 [禁]',
    isMagneticHazard: true,
    description: '考核干扰项：铁磁性钢制工具进入 3.0T 超导磁体近场将受强磁力吸引引发抛射物事故！',
    deviceOverrides: {
      'uexplorer-petct': {
        shortName: '粗柄钢扳手 [禁]',
        description: '考核干扰项：无扭矩限位粗柄钢扳手极易压裂高脆性 LYSO 微晶阵列并导致扇区准直配准超差！'
      }
    }
  }
];

export function getToolDisplay(tool: ServiceToolSpec, deviceId: string): { shortName: string; description: string } {
  if (isIetmSupportedDevice(deviceId) && tool.deviceOverrides?.[deviceId]) {
    return tool.deviceOverrides[deviceId]!;
  }
  return { shortName: tool.shortName, description: tool.description };
}

export const FAULT_SCENARIOS: Record<string, FaultScenarioSpec> = {
  // ===========================================================================
  // SAMPLE A: uMR Omega 3.0T Fault Tree Scenarios
  // ===========================================================================
  NORMAL: {
    code: 'NORMAL',
    deviceId: 'umr-omega-30t',
    optionLabel: 'NORMAL · 整机正常健康基线',
    title: '整机运行正常 (Zero Boil-Off Healthy)',
    subsystem: 'uAIFI 全系统在线',
    severity: 'normal',
    symptom: '96 通道全数字光射频链路锁定，4K 二级冷头稳定于 4.18 K，杜瓦压力 1.03 bar，冷冻水流量 7.8 L/min。',
    faultPrimaryNodes: [],
    suspectUpstreamNodes: [],
    testPoints: [
      {
        id: 'TP-RF-OPT',
        label: 'TP-RF-OPT 光接收功率',
        targetNode: 'FRU_RF_Optical_Receiver',
        nominalRange: '-10.0 ~ -3.0 dBm',
        normalReading: '-5.6 dBm',
        faultReading: '-5.6 dBm',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(-1.20, 1.38, -0.05)
      },
      {
        id: 'TP-CH-4K',
        label: 'TP-CH-4K 二级冷端温度',
        targetNode: 'FRU_Coldhead_4K_Assembly',
        nominalRange: '4.12 ~ 4.25 K',
        normalReading: '4.18 K',
        faultReading: '4.18 K',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(-0.54, 2.28, -0.04)
      },
      {
        id: 'TP-CW-FLOW',
        label: 'TP-CW-FLOW 次级水流量',
        targetNode: 'Manifold_Chilled_Water',
        nominalRange: '>= 6.5 L/min',
        normalReading: '7.8 L/min',
        faultReading: '7.8 L/min',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(-1.13, 0.52, -0.22)
      }
    ],
    rootCauseSummary: '全部核心 FRU 遥测指标均在公差带内，无需更换备件。',
    partNumber: '—',
    recommendedSopId: 'SOP-RF-204',
    focusCamera: {
      position: new THREE.Vector3(-3.35, 1.75, 2.95),
      target: new THREE.Vector3(-0.85, 1.15, 0.05)
    }
  },

  'ERR-RF-204': {
    code: 'ERR-RF-204',
    deviceId: 'umr-omega-30t',
    optionLabel: 'ERR-RF-204 · 1–32 通道光射频失锁',
    title: 'ERR-RF-204 · 1–32 通道光射频接收失锁',
    subsystem: '左机柜 · uAIFI 数字射频链',
    severity: 'critical',
    symptom: '头颈/体部相控阵 1–32 通道本底噪声骤升、扫描序列报错中断，机柜状态灯转红。',
    faultPrimaryNodes: ['FRU_RF_Optical_Receiver'],
    suspectUpstreamNodes: ['Conn_Fiber_Backplane_Plug', 'Switch_Main_LOTO_Breaker'],
    testPoints: [
      {
        id: 'TP-RF-DC',
        label: 'TP-RF-DC 插箱背板母线电压',
        targetNode: 'Switch_Main_LOTO_Breaker',
        nominalRange: '48.0 ± 1.5 V DC',
        normalReading: '48.1 V DC',
        faultReading: '48.0 V DC',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(-1.19, 1.76, 0.18)
      },
      {
        id: 'TP-FIBER-IN',
        label: 'TP-FIBER-IN 本振参考光输入',
        targetNode: 'Conn_Fiber_Backplane_Plug',
        nominalRange: '-8.0 ~ -2.0 dBm',
        normalReading: '-4.2 dBm',
        faultReading: '-4.4 dBm',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(-1.21, 1.38, 0.23)
      },
      {
        id: 'TP-RF-OPT',
        label: 'TP-RF-OPT 插箱光模块回传光强',
        targetNode: 'FRU_RF_Optical_Receiver',
        nominalRange: '-10.0 ~ -3.0 dBm',
        normalReading: '-5.6 dBm',
        faultReading: '-29.8 dBm (失锁)',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(-1.20, 1.38, -0.08)
      }
    ],
    rootCauseSummary:
      '背板供电 (48.0V) 与输入参考光 (-4.4 dBm) 均正常；插箱光收发激光器老化衰减至 -29.8 dBm，判定需整体抽换 96 通道光射频接收插箱。',
    partNumber: 'UIH-MR-50821 (FRU_RF_Optical_Receiver)',
    recommendedSopId: 'SOP-RF-204',
    focusCamera: {
      position: new THREE.Vector3(-2.65, 1.48, 1.35),
      target: new THREE.Vector3(-1.02, 1.24, -0.05)
    }
  },

  'ERR-CRYO-401': {
    code: 'ERR-CRYO-401',
    deviceId: 'umr-omega-30t',
    optionLabel: 'ERR-CRYO-401 · 4K 冷头二级超温预警',
    title: 'ERR-CRYO-401 · 4K 冷头二级温区超温预警',
    subsystem: '机顶舱 · 零液氦闭环超导恒温',
    severity: 'warning',
    symptom: '零挥发闭环加热器占空比降至 0%，二级冷指温度由 4.18 K 漂移至 5.86 K，液氦杜瓦压力缓升至 1.19 bar。',
    faultPrimaryNodes: ['FRU_Coldhead_4K_Assembly'],
    suspectUpstreamNodes: ['Conn_Helium_Flex_Lines', 'FRU_Cryo_Compressor_Ctrl'],
    testPoints: [
      {
        id: 'TP-HE-DIFF',
        label: 'TP-HE-DIFF 氦压机高低压差',
        targetNode: 'FRU_Cryo_Compressor_Ctrl',
        nominalRange: '13.2 ~ 14.6 bar',
        normalReading: '13.8 bar',
        faultReading: '13.7 bar',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(-1.18, 0.94, -0.18)
      },
      {
        id: 'TP-CH-VALVE',
        label: 'TP-CH-VALVE 旋转配气阀电机电流',
        targetNode: 'Conn_Coldhead_Motor_Cable',
        nominalRange: '0.45 ~ 0.65 A (无卡滞)',
        normalReading: '0.52 A',
        faultReading: '1.18 A (配气盘磨损)',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(-0.54, 2.30, 0.08)
      },
      {
        id: 'TP-CH-4K',
        label: 'TP-CH-4K 二级 Cernox 温度',
        targetNode: 'FRU_Coldhead_4K_Assembly',
        nominalRange: '4.12 ~ 4.25 K',
        normalReading: '4.18 K',
        faultReading: '5.86 K (超温)',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(-0.54, 2.26, -0.04)
      }
    ],
    rootCauseSummary:
      '氦压缩机压差 (13.7 bar) 正常，排除氦气泄漏；冷头旋转阀电流偏高且二级温区升至 5.86 K，判定为 4K 脉管冷头阀芯磨损，需执行冷头总成更换。',
    partNumber: 'UIH-CRYO-4009 (FRU_Coldhead_4K_Assembly)',
    recommendedSopId: 'SOP-CRYO-401',
    focusCamera: {
      position: new THREE.Vector3(-2.35, 2.68, 1.55),
      target: new THREE.Vector3(-0.58, 2.18, -0.04)
    }
  },

  'ERR-COOL-108': {
    code: 'ERR-COOL-108',
    deviceId: 'umr-omega-30t',
    optionLabel: 'ERR-COOL-108 · 次级冷冻水低流量',
    title: 'ERR-COOL-108 · 次级冷冻水回路低流量降额',
    subsystem: '左柜底层 · 梯度与射频液冷歧管',
    severity: 'warning',
    symptom: '高梯度序列触发热保护降额，次级水回路进回水温差 ΔT 达 9.4 ℃。',
    faultPrimaryNodes: ['FRU_Coolant_Filter'],
    suspectUpstreamNodes: ['Manifold_Chilled_Water'],
    testPoints: [
      {
        id: 'TP-CW-FLOW',
        label: 'TP-CW-FLOW 歧管流量传感器',
        targetNode: 'Manifold_Chilled_Water',
        nominalRange: '>= 6.5 L/min',
        normalReading: '7.8 L/min',
        faultReading: '1.6 L/min (阻塞)',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(-1.13, 0.52, -0.22)
      },
      {
        id: 'TP-CW-DP',
        label: 'TP-CW-DP 精密滤芯前后压差',
        targetNode: 'FRU_Coolant_Filter',
        nominalRange: '<= 0.45 bar',
        normalReading: '0.18 bar',
        faultReading: '2.35 bar (滤网堵塞)',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(-1.12, 0.42, 0.18)
      }
    ],
    rootCauseSummary: '滤芯前后压差高达 2.35 bar 导致水流量跌至 1.6 L/min，需关闭隔离球阀并拆换清洗次级水精密滤芯。',
    partNumber: 'UIH-COOL-1104 (FRU_Coolant_Filter)',
    recommendedSopId: 'SOP-COOL-108',
    focusCamera: {
      position: new THREE.Vector3(-2.35, 0.92, 1.25),
      target: new THREE.Vector3(-1.06, 0.48, -0.02)
    }
  },

  // ===========================================================================
  // SAMPLE B: uEXPLORER® Total-Body PET/CT (55cm Separation Channel) Scenarios
  // ===========================================================================
  'MI-NORMAL': {
    code: 'MI-NORMAL',
    deviceId: 'uexplorer-petct',
    optionLabel: 'MI-NORMAL · 194cm 8 环全景符合链路健康基线',
    title: '8 环全景 PET/CT 运行健康 (505ps TOF Locked)',
    subsystem: '194cm 8 环 LYSO/SiPM 全景符合系统',
    severity: 'normal',
    symptom: '全机 8 环 × 24 扇区共 564,480 根 LYSO 微晶与 53,760 通道 SiPM 增益锁定，TOF 符合时间分辨率 505 ps，恒温水 18.0 ℃。',
    faultPrimaryNodes: [],
    suspectUpstreamNodes: [],
    requiresTandemOpen: false,
    testPoints: [
      {
        id: 'TP-PET-CW',
        label: 'TP-PET-CW 环路恒温水进水温度',
        targetNode: 'Manifold_PET_Ring1_Coolant',
        nominalRange: '18.0 ± 0.2 ℃',
        normalReading: '18.0 ℃',
        faultReading: '18.0 ℃',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(0.64, 0.90, 0.52)
      },
      {
        id: 'TP-PET-HV',
        label: 'TP-PET-HV 扇区 SiPM 偏置母线',
        targetNode: 'Switch_PET_Bias_LOTO',
        nominalRange: '58.5 ± 0.3 V DC',
        normalReading: '58.5 V DC',
        faultReading: '58.5 V DC',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(0.75, 1.33, 0.52)
      },
      {
        id: 'TP-PET-TOF',
        label: 'TP-PET-TOF R1-M02 符合时间/能谱',
        targetNode: 'FRU_PET_Detector_Cassette',
        nominalRange: '505 ± 15 ps · ΔE <= 12%',
        normalReading: '504 ps · 11.2%',
        faultReading: '504 ps · 11.2%',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(0.44, 1.24, 0.51)
      }
    ],
    rootCauseSummary: '全部 192 块数字探测器卡匣与 18℃ 精密水冷指标均处于最优区间，无需滑开导轨更换备件。',
    partNumber: '—',
    recommendedSopId: 'SOP-PET-302',
    focusCamera: {
      position: new THREE.Vector3(3.45, 1.95, 2.35),
      target: new THREE.Vector3(0.15, 1.15, 0.25)
    }
  },

  'ERR-PET-302': {
    code: 'ERR-PET-302',
    deviceId: 'uexplorer-petct',
    optionLabel: 'ERR-PET-302 · R1-M02 探测器卡匣 SiPM/TOF 失步',
    title: 'ERR-PET-302 · 第1环02扇区 LYSO/SiPM 卡匣失步',
    subsystem: '55cm 分离舱 · 第1环 R1-M02 数字探测扇区',
    severity: 'critical',
    symptom: 'R1-M02 扇区 511 keV 光电峰能量分辨率劣化至 19.8%，TOF 符合时间抖动升至 940 ps，全身灵敏度正弦图出现斜向暗带。',
    faultPrimaryNodes: ['FRU_PET_Detector_Cassette'],
    suspectUpstreamNodes: ['Conn_Cassette_Optical_HV', 'Conn_Cassette_Coolant_QD', 'Switch_PET_Bias_LOTO'],
    requiresTandemOpen: true,
    testPoints: [
      {
        id: 'TP-PET-CW',
        label: 'TP-PET-CW R1 冷板恒温进水温度',
        targetNode: 'Manifold_PET_Ring1_Coolant',
        nominalRange: '18.0 ± 0.2 ℃ (排除温漂)',
        normalReading: '18.0 ℃',
        faultReading: '18.0 ℃',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(0.64, 0.90, 0.52)
      },
      {
        id: 'TP-PET-HV',
        label: 'TP-PET-HV SiPM 偏置母线电压',
        targetNode: 'Switch_PET_Bias_LOTO',
        nominalRange: '58.5 ± 0.3 V DC',
        normalReading: '58.5 V DC',
        faultReading: '58.4 V DC',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(0.75, 1.33, 0.52)
      },
      {
        id: 'TP-PET-TOF',
        label: 'TP-PET-TOF R1-M02 光符合回传链路',
        targetNode: 'FRU_PET_Detector_Cassette',
        nominalRange: '505 ± 15 ps · 暗计数正常',
        normalReading: '504 ps · 11.2% ΔE',
        faultReading: '940 ps · 3组 SiPM 雪崩击穿',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(0.43, 1.24, 0.51)
      }
    ],
    rootCauseSummary:
      '18.0℃ 恒温水冷与 58.4V 外部偏置供电均正常，排除温漂与电源故障；R1-M02 卡匣内部 3 组 SiPM 阵列击穿且 ASIC 时钟失锁，需在 55cm 导轨分离通道内轴向抽换单块探测器卡匣。',
    partNumber: 'UIH-MI-80204 (FRU_PET_Detector_Cassette)',
    recommendedSopId: 'SOP-PET-302',
    focusCamera: {
      position: new THREE.Vector3(2.28, 1.68, 1.48),
      target: new THREE.Vector3(0.42, 1.18, 0.36)
    }
  },

  'ERR-PET-105': {
    code: 'ERR-PET-105',
    deviceId: 'uexplorer-petct',
    optionLabel: 'ERR-PET-105 · 18℃ 恒温水环路微滤芯压差预警',
    title: 'ERR-PET-105 · SiPM 18℃ 恒温水环路压差偏高',
    subsystem: '55cm 分离舱 · 前环恒温水冷分配歧管',
    severity: 'warning',
    symptom: '第 1–2 环 SiPM 冷板温控精度由 ±0.08 ℃ 扩大至 ±0.36 ℃，增益温度补偿逼近上限。',
    faultPrimaryNodes: ['FRU_PET_Coolant_Strainer'],
    suspectUpstreamNodes: ['Manifold_PET_Ring1_Coolant'],
    requiresTandemOpen: true,
    testPoints: [
      {
        id: 'TP-MI-FLOW',
        label: 'TP-MI-FLOW 前环恒温水支路流量',
        targetNode: 'Manifold_PET_Ring1_Coolant',
        nominalRange: '>= 8.0 L/min',
        normalReading: '9.2 L/min',
        faultReading: '3.1 L/min (偏低)',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(0.65, 0.90, 0.52)
      },
      {
        id: 'TP-MI-DP',
        label: 'TP-MI-DP 25μm 精密微滤芯压差',
        targetNode: 'FRU_PET_Coolant_Strainer',
        nominalRange: '<= 0.35 bar',
        normalReading: '0.14 bar',
        faultReading: '1.92 bar (滤芯堵塞)',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(0.68, 0.76, 0.52)
      }
    ],
    rootCauseSummary:
      '25μm 微滤芯压差升至 1.92 bar 导致第 1 环微通道冷板水流量不足，需开启 55cm 分离通道拆换精密微滤芯并排气。',
    partNumber: 'UIH-MI-80912 (FRU_PET_Coolant_Strainer)',
    recommendedSopId: 'SOP-PET-105',
    focusCamera: {
      position: new THREE.Vector3(2.12, 1.32, 1.38),
      target: new THREE.Vector3(0.60, 0.82, 0.48)
    }
  },

  'ERR-PET-408': {
    code: 'ERR-PET-408',
    deviceId: 'uexplorer-petct',
    optionLabel: 'ERR-PET-408 · 505ps TOF 主时钟与光符合汇聚失锁',
    title: 'ERR-PET-408 · 8 环 505ps TOF 主时钟分发与光汇聚失锁',
    subsystem: '55cm 分离舱 · 右上扇区 TOF 主时钟枢纽',
    severity: 'critical',
    symptom: 'Ring-1 与 Ring-2 环间符合事件时间窗漂移至 1.4 ns，505ps TOF 重建增益下降且面板状态灯转红。',
    faultPrimaryNodes: ['FRU_TOF_Clock_Sync'],
    suspectUpstreamNodes: ['Conn_TOF_Sync_QSFP', 'Switch_PET_Bias_LOTO'],
    requiresTandemOpen: true,
    testPoints: [
      {
        id: 'TP-TOF-OPT',
        label: 'TP-TOF-OPT QSFP+ 上行光功率',
        targetNode: 'Conn_TOF_Sync_QSFP',
        nominalRange: '-6.0 ~ -1.0 dBm',
        normalReading: '-2.8 dBm',
        faultReading: '-2.9 dBm',
        isPassInFault: true,
        probeWorldPos: new THREE.Vector3(0.64, 1.65, 0.52)
      },
      {
        id: 'TP-TOF-JITTER',
        label: 'TP-TOF-JITTER 156.25MHz 时钟抖动',
        targetNode: 'FRU_TOF_Clock_Sync',
        nominalRange: '<= 2.0 ps RMS',
        normalReading: '1.1 ps RMS',
        faultReading: '48.6 ps RMS (锁相环失锁)',
        isPassInFault: false,
        probeWorldPos: new THREE.Vector3(0.58, 1.62, 0.52)
      }
    ],
    rootCauseSummary:
      '上行 QSFP+ 光强 (-2.9 dBm) 正常；TOF 时钟分发枢纽内飞秒锁相环晶振失锁 (48.6 ps RMS)，需滑开 55cm 通道更换主时钟汇聚 FRU。',
    partNumber: 'UIH-MI-80518 (FRU_TOF_Clock_Sync)',
    recommendedSopId: 'SOP-PET-408',
    focusCamera: {
      position: new THREE.Vector3(2.15, 1.82, 1.42),
      target: new THREE.Vector3(0.56, 1.56, 0.50)
    }
  }
};

export const SERVICE_SOPS: Record<string, ServiceSopSpec> = {
  // ===========================================================================
  // SAMPLE A: uMR Omega 3.0T Disassembly & Replacement SOPs
  // ===========================================================================
  'SOP-RF-204': {
    id: 'SOP-RF-204',
    deviceId: 'umr-omega-30t',
    optionLabel: 'SOP-01 · 更换 96 通道光射频接收机',
    title: 'SOP-01 · 更换 96 通道光数字射频接收机',
    fruName: 'FRU_RF_Optical_Receiver',
    partNumber: 'UIH-MR-50821',
    estimatedMinutes: 25,
    relatedFaultCode: 'ERR-RF-204',
    steps: [
      {
        stepIndex: 1,
        id: 'rf-step-1',
        title: '解锁并旋开左侧电子检修门',
        actionType: 'disassemble',
        targetPartKey: 'Door_Left_Cabinet',
        clickMeshPrefixes: ['door_left_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '四分之一转门锁 · 开门角 102°',
        instruction: '使用无磁门锁钥匙旋开前侧上下两枚锁扣，将左侧屏蔽检修门向后平稳敞开 102°。',
        safetyNote: '进入 5-Gauss 线前请确认身上无铁磁钥匙、硬币及钢制工具。',
        targetStateValues: { Door_Left_Cabinet: 1 },
        arrowOrigin: new THREE.Vector3(-1.26, 1.15, 0.42),
        arrowDir: new THREE.Vector3(-1, 0, -0.25),
        engineerPos: new THREE.Vector3(-1.72, 0, 0.32),
        engineerYaw: Math.PI * 0.46,
        ikTarget: new THREE.Vector3(-1.24, 1.12, 0.42),
        cameraView: {
          position: new THREE.Vector3(-2.85, 1.48, 1.55),
          target: new THREE.Vector3(-1.08, 1.15, 0.0)
        }
      },
      {
        stepIndex: 2,
        id: 'rf-step-2',
        title: '断开机柜 LOTO 主电源隔离开关',
        actionType: 'disassemble',
        targetPartKey: 'Breaker_Rotary_Handle',
        clickMeshPrefixes: ['loto_', 'breaker_', 'tp_dc_'],
        requiredTool: 'esd_kit',
        torqueOrSpec: 'OFF 档位挂锁验电 (0 V)',
        instruction: '佩戴防静电腕带，将左上角红黄隔离开关旋至水平 OFF 位执行 LOTO 上锁挂牌，防止带电插拔烧毁背板。',
        safetyNote: '防呆约束：未断电前严禁拔除背板光纤电源复合插头！',
        targetStateValues: { Door_Left_Cabinet: 1, Breaker_Rotary_Handle: 1 },
        arrowOrigin: new THREE.Vector3(-1.26, 1.76, 0.26),
        arrowDir: new THREE.Vector3(0, -1, 0),
        engineerPos: new THREE.Vector3(-1.62, 0, 0.24),
        engineerYaw: Math.PI * 0.48,
        ikTarget: new THREE.Vector3(-1.20, 1.76, 0.26),
        cameraView: {
          position: new THREE.Vector3(-2.15, 1.68, 0.92),
          target: new THREE.Vector3(-1.10, 1.56, 0.12)
        }
      },
      {
        stepIndex: 3,
        id: 'rf-step-3',
        title: '拔除 uAIFI 光纤与供电复合插头',
        actionType: 'disassemble',
        targetPartKey: 'Conn_Fiber_Backplane_Plug',
        clickMeshPrefixes: ['fiber_'],
        requiredTool: 'esd_kit',
        torqueOrSpec: '捏合解锁片平直拔出 · 盖防尘帽',
        instruction: '使用光纤拔插夹捏住 MPO 护套解锁弹片，沿 -X 方向水平拔出天青色光纤束，立即套上无尘端帽。',
        targetStateValues: {
          Door_Left_Cabinet: 1,
          Breaker_Rotary_Handle: 1,
          Conn_Fiber_Backplane_Plug: 1
        },
        arrowOrigin: new THREE.Vector3(-1.24, 1.38, 0.23),
        arrowDir: new THREE.Vector3(-1, 0, 0),
        engineerPos: new THREE.Vector3(-1.62, 0, 0.18),
        engineerYaw: Math.PI * 0.48,
        ikTarget: new THREE.Vector3(-1.21, 1.38, 0.23),
        cameraView: {
          position: new THREE.Vector3(-2.05, 1.48, 0.82),
          target: new THREE.Vector3(-1.08, 1.36, 0.05)
        }
      },
      {
        stepIndex: 4,
        id: 'rf-step-4',
        title: '旋松 4 颗无磁钛合金机柜手拧螺钉',
        actionType: 'disassemble',
        targetPartKey: 'Fastener_Rack_Thumbscrews',
        clickMeshPrefixes: ['rf_thumbscrew_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: 'M5 松不脱钛合金螺钉 × 4',
        instruction: '使用无磁钛合金内六角逆时针旋松插箱面板四角固定螺钉，直至浮动脱开机柜立柱螺纹。',
        safetyNote: '考核要点：切勿使用普通钢制内六角扳手！',
        targetStateValues: {
          Door_Left_Cabinet: 1,
          Breaker_Rotary_Handle: 1,
          Conn_Fiber_Backplane_Plug: 1,
          Fastener_Rack_Thumbscrews: 1
        },
        arrowOrigin: new THREE.Vector3(-1.25, 1.52, -0.08),
        arrowDir: new THREE.Vector3(-1, 0, 0),
        engineerPos: new THREE.Vector3(-1.62, 0, -0.04),
        engineerYaw: Math.PI * 0.50,
        ikTarget: new THREE.Vector3(-1.20, 1.44, -0.08),
        cameraView: {
          position: new THREE.Vector3(-2.12, 1.46, 0.68),
          target: new THREE.Vector3(-1.06, 1.36, -0.06)
        }
      },
      {
        stepIndex: 5,
        id: 'rf-step-5',
        title: '抽出故障射频插箱并装入新备件',
        actionType: 'replace',
        targetPartKey: 'FRU_RF_Optical_Receiver',
        clickMeshPrefixes: ['rf_crate_', 'rf_front_', 'rf_heatsink_', 'rf_pull_', 'rf_sma_', 'rf_status_'],
        requiredTool: 'esd_kit',
        torqueOrSpec: '备件号 UIH-MR-50821 · 导轨水平抽拉',
        instruction: '双手握持面板左右拉手，沿机柜导轨向外水平抽出 36 cm 取下故障插箱，核对新备件序列号后平稳推入背板。',
        targetStateValues: {
          Door_Left_Cabinet: 1,
          Breaker_Rotary_Handle: 1,
          Conn_Fiber_Backplane_Plug: 1,
          Fastener_Rack_Thumbscrews: 1,
          FRU_RF_Optical_Receiver: 1
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(-1.26, 1.38, -0.08),
        arrowDir: new THREE.Vector3(-1, 0, 0),
        engineerPos: new THREE.Vector3(-1.70, 0, -0.06),
        engineerYaw: Math.PI * 0.50,
        ikTarget: new THREE.Vector3(-1.32, 1.38, -0.08),
        cameraView: {
          position: new THREE.Vector3(-2.38, 1.52, 0.92),
          target: new THREE.Vector3(-1.18, 1.36, -0.08)
        }
      },
      {
        stepIndex: 6,
        id: 'rf-step-6',
        title: '推入新插箱、复装光纤合闸并关门消警',
        actionType: 'reassemble',
        targetPartKey: 'Door_Left_Cabinet',
        clickMeshPrefixes: ['rf_', 'fiber_', 'loto_', 'breaker_', 'door_left_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '对角锁紧 4.5 N·m · 光功率复测 -5.6 dBm',
        instruction: '将新插箱推入到位，对角紧固 4 颗螺钉 (4.5 N·m)，插回 MPO 光纤，合上断路器确认状态灯转绿后关闭屏蔽门。',
        targetStateValues: {
          Door_Left_Cabinet: 0,
          Breaker_Rotary_Handle: 0,
          Conn_Fiber_Backplane_Plug: 0,
          Fastener_Rack_Thumbscrews: 0,
          FRU_RF_Optical_Receiver: 0
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(-1.38, 1.25, 0.15),
        arrowDir: new THREE.Vector3(1, 0, 0),
        engineerPos: new THREE.Vector3(-1.68, 0, 0.22),
        engineerYaw: Math.PI * 0.48,
        ikTarget: new THREE.Vector3(-1.24, 1.25, 0.18),
        cameraView: {
          position: new THREE.Vector3(-2.85, 1.55, 1.75),
          target: new THREE.Vector3(-0.95, 1.22, 0.05)
        }
      }
    ]
  },

  'SOP-CRYO-401': {
    id: 'SOP-CRYO-401',
    deviceId: 'umr-omega-30t',
    optionLabel: 'SOP-02 · 更换机顶 4K 脉管冷头总成',
    title: 'SOP-02 · 更换机顶 4K 脉管制冷冷头总成',
    fruName: 'FRU_Coldhead_4K_Assembly',
    partNumber: 'UIH-CRYO-4009',
    estimatedMinutes: 45,
    relatedFaultCode: 'ERR-CRYO-401',
    steps: [
      {
        stepIndex: 1,
        id: 'cryo-step-1',
        title: '旋出机顶整流罩 4 颗无磁钛螺钉并移开顶罩',
        actionType: 'disassemble',
        targetPartKey: 'Gantry_Top_Cryo_Shroud',
        clickMeshPrefixes: ['gantry_top_cryo_shroud', 'topshroud_tibolt_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: 'M6 无磁钛合金内六角 × 4',
        instruction: '使用无磁钛合金扳手旋出顶部降噪罩四角紧固螺钉，双手抬起并后移纯白整流罩暴露冷头舱。',
        safetyNote: '机顶接近磁体高梯度区，严禁携带任何铁磁性工具登高作业！',
        targetStateValues: {
          Fastener_TopShroud_Bolts: 1,
          Gantry_Top_Cryo_Shroud: 1
        },
        arrowOrigin: new THREE.Vector3(-0.62, 2.42, -0.05),
        arrowDir: new THREE.Vector3(0, 1, 0),
        engineerPos: new THREE.Vector3(-1.58, 0, 0.05),
        engineerYaw: Math.PI * 0.48,
        ikTarget: new THREE.Vector3(-1.05, 1.92, -0.02),
        cameraView: {
          position: new THREE.Vector3(-2.35, 2.75, 1.58),
          target: new THREE.Vector3(-0.62, 2.24, -0.05)
        }
      },
      {
        stepIndex: 2,
        id: 'cryo-step-2',
        title: '关停氦压机并拔除冷头旋转阀与 4K 温控航插',
        actionType: 'disassemble',
        targetPartKey: 'Conn_Coldhead_Motor_Cable',
        clickMeshPrefixes: ['ch_deutsch_', 'ch_sensor_'],
        requiredTool: 'esd_kit',
        torqueOrSpec: '卡口航插逆时针解锁',
        instruction: '确认冷头控制器已停机后，逆时针旋转 Deutsch 卡口锁环，沿 +Z 拔下旋转阀驱动与 Cernox 温控电缆。',
        targetStateValues: {
          Fastener_TopShroud_Bolts: 1,
          Gantry_Top_Cryo_Shroud: 1,
          Conn_Coldhead_Motor_Cable: 1
        },
        arrowOrigin: new THREE.Vector3(-0.54, 2.30, 0.14),
        arrowDir: new THREE.Vector3(0, 0, 1),
        engineerPos: new THREE.Vector3(-1.55, 0, 0.14),
        engineerYaw: Math.PI * 0.46,
        ikTarget: new THREE.Vector3(-0.98, 1.92, 0.08),
        cameraView: {
          position: new THREE.Vector3(-1.68, 2.58, 1.05),
          target: new THREE.Vector3(-0.56, 2.24, -0.02)
        }
      },
      {
        stepIndex: 3,
        id: 'cryo-step-3',
        title: '分离高低压氦气编织波纹管自封快插',
        actionType: 'disassemble',
        targetPartKey: 'Conn_Helium_Flex_Lines',
        clickMeshPrefixes: ['he_aeroquip_', 'he_braided_', 'he_pressure_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: 'Aeroquip 自密封快插 · 21.5 / 7.8 bar',
        instruction: '使用两把无磁铍铜开口扳手对持，先断开低压回气管（蓝环）再断开高压供气管（红环），自封阀自动闭锁氦气。',
        targetStateValues: {
          Fastener_TopShroud_Bolts: 1,
          Gantry_Top_Cryo_Shroud: 1,
          Conn_Coldhead_Motor_Cable: 1,
          Conn_Helium_Flex_Lines: 1
        },
        arrowOrigin: new THREE.Vector3(-0.74, 2.27, -0.04),
        arrowDir: new THREE.Vector3(-1, 0, 0),
        engineerPos: new THREE.Vector3(-1.55, 0, -0.04),
        engineerYaw: Math.PI * 0.50,
        ikTarget: new THREE.Vector3(-0.98, 1.92, -0.04),
        cameraView: {
          position: new THREE.Vector3(-1.72, 2.55, 0.88),
          target: new THREE.Vector3(-0.62, 2.24, -0.04)
        }
      },
      {
        stepIndex: 4,
        id: 'cryo-step-4',
        title: '对角旋松 6 颗冷头杜瓦颈管法兰螺栓',
        actionType: 'disassemble',
        targetPartKey: 'Fastener_Coldhead_Flange',
        clickMeshPrefixes: ['ch_flange_bolt_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: 'M8 钛合金内六角 × 6 · 微正压氦气保护',
        instruction: '确认杜瓦维持 1.05 bar 微正压（防止空气倒吸结冰）后，按星形对角顺序旋出 6 颗法兰紧固螺栓。',
        targetStateValues: {
          Fastener_TopShroud_Bolts: 1,
          Gantry_Top_Cryo_Shroud: 1,
          Conn_Coldhead_Motor_Cable: 1,
          Conn_Helium_Flex_Lines: 1,
          Fastener_Coldhead_Flange: 1
        },
        arrowOrigin: new THREE.Vector3(-0.54, 2.34, -0.04),
        arrowDir: new THREE.Vector3(0, 1, 0),
        engineerPos: new THREE.Vector3(-1.55, 0, -0.04),
        engineerYaw: Math.PI * 0.50,
        ikTarget: new THREE.Vector3(-0.96, 1.92, -0.04),
        cameraView: {
          position: new THREE.Vector3(-1.58, 2.58, 0.78),
          target: new THREE.Vector3(-0.54, 2.22, -0.04)
        }
      },
      {
        stepIndex: 5,
        id: 'cryo-step-5',
        title: '垂直抽出旧 4K 双级脉管冷头并更换新冷头',
        actionType: 'replace',
        targetPartKey: 'FRU_Coldhead_4K_Assembly',
        clickMeshPrefixes: ['ch_motor_', 'ch_valve_', 'ch_mounting_', 'ch_vacuum_', 'ch_stage1_', 'ch_stage2_', 'ch_pulsetube_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '备件号 UIH-CRYO-4009 · 垂直同轴度 < 1°',
        instruction: '沿 +Y 轴垂直平稳拔出 38 cm（可见 50K 紫铜热冠与 4.18K 镀金冷指），清洁法兰密封槽后迅速垂直装入预吹扫新冷头。',
        targetStateValues: {
          Fastener_TopShroud_Bolts: 1,
          Gantry_Top_Cryo_Shroud: 1,
          Conn_Coldhead_Motor_Cable: 1,
          Conn_Helium_Flex_Lines: 1,
          Fastener_Coldhead_Flange: 1,
          FRU_Coldhead_4K_Assembly: 1
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(-0.54, 2.48, -0.04),
        arrowDir: new THREE.Vector3(0, 1, 0),
        engineerPos: new THREE.Vector3(-1.55, 0, -0.04),
        engineerYaw: Math.PI * 0.50,
        ikTarget: new THREE.Vector3(-0.96, 1.95, -0.04),
        cameraView: {
          position: new THREE.Vector3(-1.85, 2.65, 1.15),
          target: new THREE.Vector3(-0.54, 2.34, -0.04)
        }
      },
      {
        stepIndex: 6,
        id: 'cryo-step-6',
        title: '锁紧法兰 (12 N·m)、接回氦管与航插并扣回顶罩',
        actionType: 'reassemble',
        targetPartKey: 'Gantry_Top_Cryo_Shroud',
        clickMeshPrefixes: ['ch_', 'he_', 'gantry_top_cryo_shroud', 'topshroud_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '法兰扭矩 12.0 N·m · 降温稳态 4.18 K',
        instruction: '星形紧固法兰螺栓至 12.0 N·m，接回高低压氦管与温控插头，启机确认二级冷指回落至 4.18 K 后锁紧机顶罩。',
        targetStateValues: {
          Fastener_TopShroud_Bolts: 0,
          Gantry_Top_Cryo_Shroud: 0,
          Conn_Coldhead_Motor_Cable: 0,
          Conn_Helium_Flex_Lines: 0,
          Fastener_Coldhead_Flange: 0,
          FRU_Coldhead_4K_Assembly: 0
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(-0.62, 2.55, -0.05),
        arrowDir: new THREE.Vector3(0, -1, 0),
        engineerPos: new THREE.Vector3(-1.60, 0, 0.06),
        engineerYaw: Math.PI * 0.48,
        ikTarget: new THREE.Vector3(-1.02, 1.90, 0.0),
        cameraView: {
          position: new THREE.Vector3(-2.55, 2.62, 1.75),
          target: new THREE.Vector3(-0.62, 2.15, -0.05)
        }
      }
    ]
  },

  'SOP-COOL-108': {
    id: 'SOP-COOL-108',
    deviceId: 'umr-omega-30t',
    optionLabel: 'SOP-03 · 拆洗更换次级水精密滤芯',
    title: 'SOP-03 · 拆洗更换次级冷冻水精密滤芯',
    fruName: 'FRU_Coolant_Filter',
    partNumber: 'UIH-COOL-1104',
    estimatedMinutes: 15,
    relatedFaultCode: 'ERR-COOL-108',
    steps: [
      {
        stepIndex: 1,
        id: 'cool-step-1',
        title: '旋开左侧电子与水冷检修门',
        actionType: 'disassemble',
        targetPartKey: 'Door_Left_Cabinet',
        clickMeshPrefixes: ['door_left_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '开门角 102°',
        instruction: '使用无磁钥匙打开左侧检修门，暴露底层梯度与射频次级冷冻水分配歧管。',
        targetStateValues: { Door_Left_Cabinet: 1 },
        arrowOrigin: new THREE.Vector3(-1.26, 0.85, 0.42),
        arrowDir: new THREE.Vector3(-1, 0, -0.25),
        engineerPos: new THREE.Vector3(-1.70, 0, 0.28),
        engineerYaw: Math.PI * 0.46,
        ikTarget: new THREE.Vector3(-1.24, 0.95, 0.35),
        cameraView: {
          position: new THREE.Vector3(-2.45, 1.05, 1.35),
          target: new THREE.Vector3(-1.05, 0.55, 0.0)
        }
      },
      {
        stepIndex: 2,
        id: 'cool-step-2',
        title: '关闭球阀并旋下次级冷冻水阻塞滤杯',
        actionType: 'replace',
        targetPartKey: 'FRU_Coolant_Filter',
        clickMeshPrefixes: ['cw_filter_', 'cw_isolation_', 'cw_flow_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '底端六角 24mm · 备件 UIH-COOL-1104',
        instruction: '关闭红色进水隔离球阀并垫好吸水布，用无磁套筒扳手旋下蓝色精密滤杯更换 50μm 滤芯。',
        targetStateValues: { Door_Left_Cabinet: 1, FRU_Coolant_Filter: 1 },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(-1.18, 0.35, 0.18),
        arrowDir: new THREE.Vector3(0, -1, 0),
        engineerPos: new THREE.Vector3(-1.62, 0, 0.18),
        engineerYaw: Math.PI * 0.48,
        ikTarget: new THREE.Vector3(-1.14, 0.52, 0.18),
        cameraView: {
          position: new THREE.Vector3(-1.95, 0.78, 0.88),
          target: new THREE.Vector3(-1.08, 0.42, 0.08)
        }
      },
      {
        stepIndex: 3,
        id: 'cool-step-3',
        title: '复装滤杯排气、开阀验证流量 7.8 L/min 并关门',
        actionType: 'reassemble',
        targetPartKey: 'Door_Left_Cabinet',
        clickMeshPrefixes: ['cw_', 'door_left_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '密封扭矩 15 N·m · 压差恢复 0.18 bar',
        instruction: '旋紧新滤杯并打开球阀排气，确认无渗漏且流量恢复至 7.8 L/min 后锁闭左侧检修门。',
        targetStateValues: { Door_Left_Cabinet: 0, FRU_Coolant_Filter: 0 },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(-1.26, 0.75, 0.25),
        arrowDir: new THREE.Vector3(1, 0, 0),
        engineerPos: new THREE.Vector3(-1.68, 0, 0.22),
        engineerYaw: Math.PI * 0.48,
        ikTarget: new THREE.Vector3(-1.24, 0.92, 0.22),
        cameraView: {
          position: new THREE.Vector3(-2.55, 1.18, 1.48),
          target: new THREE.Vector3(-1.02, 0.65, 0.05)
        }
      }
    ]
  },

  // ===========================================================================
  // SAMPLE B: uEXPLORER® 55cm Separation Channel Disassembly & Replacement SOPs
  // ===========================================================================
  'SOP-PET-302': {
    id: 'SOP-PET-302',
    deviceId: 'uexplorer-petct',
    optionLabel: 'SOP-MI-01 · 55cm 通道内更换 LYSO/SiPM 探测器卡匣',
    title: 'SOP-MI-01 · 更换 R1-M02 全数字 LYSO/SiPM 探测器卡匣',
    fruName: 'FRU_PET_Detector_Cassette',
    partNumber: 'UIH-MI-80204',
    estimatedMinutes: 35,
    relatedFaultCode: 'ERR-PET-302',
    steps: [
      {
        stepIndex: 1,
        id: 'pet-step-1',
        title: '解锁双机架锁扣，沿导轨前移 CT 机架 55 cm 并落锁',
        actionType: 'disassemble',
        targetPartKey: 'Latch_Tandem_Seam_Clamp',
        clickMeshPrefixes: ['tandem_latch_', 'tandem_lock_', 'ct_shell_main', 'medallion_', 'pet_tandem_rail'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '导轨分离行程 550 mm · 插入防溜机械锁销',
        instruction: '释放右侧赤道合拢快拆锁扣，驱动前段 160 层螺旋 CT 沿重型地面导轨平稳前滑 55 cm，并在右侧导轨落下红黄防溜插销。',
        safetyNote: '分离前确认碳纤维悬臂床已完全退出孔道 (0.00 m)，通道开启后严禁未落锁进入作业！',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1
        },
        arrowOrigin: new THREE.Vector3(1.08, 1.12, 0.56),
        arrowDir: new THREE.Vector3(0, 0, 1),
        engineerPos: new THREE.Vector3(1.36, 0, 0.42),
        engineerYaw: -1.32,
        ikTarget: new THREE.Vector3(1.04, 1.12, 0.54),
        cameraView: {
          position: new THREE.Vector3(2.85, 1.72, 2.05),
          target: new THREE.Vector3(0.42, 1.05, 0.65)
        }
      },
      {
        stepIndex: 2,
        id: 'pet-step-2',
        title: '断开 PET 扇区 LOTO 高压偏置电源开关 (58.5V OFF)',
        actionType: 'disassemble',
        targetPartKey: 'PET_Bias_Rotary_Handle',
        clickMeshPrefixes: ['pet_loto_', 'pet_bias_', 'pet_tp_hv_'],
        requiredTool: 'esd_kit',
        torqueOrSpec: '58.5V SiPM 偏置归零 · 佩戴 ESD 腕带',
        instruction: '在 55cm 检修通道右侧端板找到高压偏置配电盒，将红色旋钮旋至 OFF 位并验电确认 58.5V SiPM 偏压归零。',
        safetyNote: '防呆约束：带电插拔将引发 SiPM 硅光电倍增管阵列雪崩击穿！',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1,
          PET_Bias_Rotary_Handle: 1
        },
        arrowOrigin: new THREE.Vector3(0.70, 1.32, 0.56),
        arrowDir: new THREE.Vector3(0, -1, 0),
        engineerPos: new THREE.Vector3(1.20, 0, 0.46),
        engineerYaw: -1.30,
        ikTarget: new THREE.Vector3(0.72, 1.33, 0.53),
        cameraView: {
          position: new THREE.Vector3(1.98, 1.62, 1.36),
          target: new THREE.Vector3(0.56, 1.24, 0.52)
        }
      },
      {
        stepIndex: 3,
        id: 'pet-step-3',
        title: '旋出 4 颗定扭钛螺钉并卸下前环钨合金扇区端盖',
        actionType: 'disassemble',
        targetPartKey: 'Cover_PET_Sector_Shield',
        clickMeshPrefixes: ['sector_cover_', 'sector_bolt_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: 'M5 定扭钛合金内六角 × 4 · 3.5 N·m',
        instruction: '使用 3.5 N·m 定扭钛合金扳手对角松开 4 颗扇区紧固螺钉，握持端盖把手取下弧形钨/坡莫合金屏蔽盖板，暴露 R1-M02 卡匣舱口。',
        safetyNote: '考核要点：切勿使用无扭矩限位粗柄钢扳手！',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1,
          PET_Bias_Rotary_Handle: 1,
          Fastener_Sector_Cover_Bolts: 1,
          Cover_PET_Sector_Shield: 1
        },
        arrowOrigin: new THREE.Vector3(0.45, 1.24, 0.57),
        arrowDir: new THREE.Vector3(0, 0, 1),
        engineerPos: new THREE.Vector3(1.16, 0, 0.50),
        engineerYaw: -1.34,
        ikTarget: new THREE.Vector3(0.54, 1.24, 0.54),
        cameraView: {
          position: new THREE.Vector3(1.88, 1.58, 1.32),
          target: new THREE.Vector3(0.44, 1.22, 0.52)
        }
      },
      {
        stepIndex: 4,
        id: 'pet-step-4',
        title: '分离 505ps 光符合 MPO 光纤带与 18℃ 无滴漏水冷快插',
        actionType: 'disassemble',
        targetPartKey: 'Conn_Cassette_Optical_HV',
        clickMeshPrefixes: ['pet_fiber_', 'pet_qd_'],
        requiredTool: 'esd_kit',
        torqueOrSpec: 'MPO 防尘护帽 + CPC 双自封无滴漏快插',
        instruction: '先用光纤夹拔下天青色 TOF 光纤带并加盖防尘帽，再按压蓝/青双色 CPC 自封锁扣分离 18℃ 恒温冷板进回水软管（零滴漏设计）。',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1,
          PET_Bias_Rotary_Handle: 1,
          Fastener_Sector_Cover_Bolts: 1,
          Cover_PET_Sector_Shield: 1,
          Conn_Cassette_Optical_HV: 1,
          Conn_Cassette_Coolant_QD: 1
        },
        arrowOrigin: new THREE.Vector3(0.44, 1.25, 0.56),
        arrowDir: new THREE.Vector3(0.35, 0, 0.94),
        engineerPos: new THREE.Vector3(1.14, 0, 0.52),
        engineerYaw: -1.36,
        ikTarget: new THREE.Vector3(0.52, 1.23, 0.55),
        cameraView: {
          position: new THREE.Vector3(1.78, 1.54, 1.28),
          target: new THREE.Vector3(0.44, 1.22, 0.54)
        }
      },
      {
        stepIndex: 5,
        id: 'pet-step-5',
        title: '松开楔形锁螺钉，沿 55cm 通道轴向抽出 LYSO/SiPM 卡匣',
        actionType: 'replace',
        targetPartKey: 'FRU_PET_Detector_Cassette',
        clickMeshPrefixes: ['cassette_', 'pet_cassette_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '备件号 UIH-MI-80204 · 轴向导轨平抽 390 mm',
        instruction: '旋松上下 2 颗 M5 楔形导轨锁紧螺钉，握持前端拱形拉手沿 +Z 轴平稳将卡匣抽出 39 cm 至 55cm 通道中央（可见 5 组金色 LYSO 微晶阵列、青色 SiPM 硅光电层与紫铜微通道冷板），换入新卡匣。',
        safetyNote: 'LYSO 晶体高密度高脆性（单匣重 4.8 kg），抽出导轨末端时须双手托持严防磕碰！',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1,
          PET_Bias_Rotary_Handle: 1,
          Fastener_Sector_Cover_Bolts: 1,
          Cover_PET_Sector_Shield: 1,
          Conn_Cassette_Optical_HV: 1,
          Conn_Cassette_Coolant_QD: 1,
          Fastener_Cassette_WedgeLocks: 1,
          FRU_PET_Detector_Cassette: 1
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(0.43, 1.24, 0.58),
        arrowDir: new THREE.Vector3(0, 0, 1),
        engineerPos: new THREE.Vector3(1.16, 0, 0.60),
        engineerYaw: -1.26,
        ikTarget: new THREE.Vector3(0.50, 1.23, 0.72),
        cameraView: {
          position: new THREE.Vector3(1.92, 1.60, 1.38),
          target: new THREE.Vector3(0.46, 1.22, 0.68)
        }
      },
      {
        stepIndex: 6,
        id: 'pet-step-6',
        title: '推入新卡匣定扭锁紧、复装水冷光纤并合拢 CT/PET 双机架',
        actionType: 'reassemble',
        targetPartKey: 'Latch_Tandem_Seam_Clamp',
        clickMeshPrefixes: ['cassette_', 'pet_', 'sector_', 'tandem_', 'ct_shell_main'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '楔形锁 3.5 N·m · 505ps TOF 归一化通过并合拢导轨',
        instruction: '将新卡匣沿 V 型导轨推入盲插背板，3.5 N·m 锁紧螺钉，插回水冷快插与 MPO 光纤，扣回钨屏蔽端盖；合上 58.5V 开关确认状态灯转绿后拔起导轨锁销，合拢 55cm 检修通道。',
        targetStateValues: {
          Tandem_Gantry_Separation: 0,
          Latch_Tandem_Seam_Clamp: 0,
          Lock_Tandem_Rail_Pin: 0,
          PET_Bias_Rotary_Handle: 0,
          Fastener_Sector_Cover_Bolts: 0,
          Cover_PET_Sector_Shield: 0,
          Conn_Cassette_Optical_HV: 0,
          Conn_Cassette_Coolant_QD: 0,
          Fastener_Cassette_WedgeLocks: 0,
          FRU_PET_Detector_Cassette: 0
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(0.52, 1.24, 0.82),
        arrowDir: new THREE.Vector3(0, 0, -1),
        engineerPos: new THREE.Vector3(1.36, 0, 0.44),
        engineerYaw: -1.32,
        ikTarget: new THREE.Vector3(1.04, 1.12, 0.54),
        cameraView: {
          position: new THREE.Vector3(2.85, 1.72, 2.05),
          target: new THREE.Vector3(0.38, 1.12, 0.55)
        }
      }
    ]
  },

  'SOP-PET-105': {
    id: 'SOP-PET-105',
    deviceId: 'uexplorer-petct',
    optionLabel: 'SOP-MI-02 · 55cm 通道内更换 18℃ 恒温水微滤芯',
    title: 'SOP-MI-02 · 更换 SiPM 18℃ 精密恒温水微滤芯',
    fruName: 'FRU_PET_Coolant_Strainer',
    partNumber: 'UIH-MI-80912',
    estimatedMinutes: 20,
    relatedFaultCode: 'ERR-PET-105',
    steps: [
      {
        stepIndex: 1,
        id: 'mi-cool-1',
        title: '滑开前段 CT 机架 55 cm 并落锁导轨防溜销',
        actionType: 'disassemble',
        targetPartKey: 'Latch_Tandem_Seam_Clamp',
        clickMeshPrefixes: ['tandem_latch_', 'tandem_lock_', 'ct_shell_main', 'medallion_', 'pet_tandem_rail'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '导轨分离行程 550 mm',
        instruction: '解锁赤道快拆扣并将前段 CT 沿导轨滑出 55 cm，落下地面导轨防溜销暴露右下侧 18℃ 恒温水冷歧管。',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1
        },
        arrowOrigin: new THREE.Vector3(1.08, 1.05, 0.56),
        arrowDir: new THREE.Vector3(0, 0, 1),
        engineerPos: new THREE.Vector3(1.36, 0, 0.44),
        engineerYaw: -1.32,
        ikTarget: new THREE.Vector3(1.04, 1.10, 0.54),
        cameraView: {
          position: new THREE.Vector3(2.65, 1.58, 1.85),
          target: new THREE.Vector3(0.52, 0.92, 0.58)
        }
      },
      {
        stepIndex: 2,
        id: 'mi-cool-2',
        title: '关闭恒温支路隔离阀并旋下 25μm 精密微滤杯',
        actionType: 'replace',
        targetPartKey: 'FRU_PET_Coolant_Strainer',
        clickMeshPrefixes: ['pet_strainer_', 'pet_cw_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '底端钛六角 20mm · 备件 UIH-MI-80912',
        instruction: '关闭歧管红色隔离手柄，用定扭套筒逆时针旋下蓝色精密微滤杯，更换全新 25μm 无尘滤芯。',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1,
          FRU_PET_Coolant_Strainer: 1
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(0.68, 0.68, 0.56),
        arrowDir: new THREE.Vector3(0, -1, 0),
        engineerPos: new THREE.Vector3(1.16, 0, 0.46),
        engineerYaw: -1.35,
        ikTarget: new THREE.Vector3(0.68, 0.78, 0.54),
        cameraView: {
          position: new THREE.Vector3(1.98, 1.25, 1.32),
          target: new THREE.Vector3(0.64, 0.78, 0.52)
        }
      },
      {
        stepIndex: 3,
        id: 'mi-cool-3',
        title: '复装滤杯微正压排气、验证 9.2 L/min 并合拢双机架',
        actionType: 'reassemble',
        targetPartKey: 'Latch_Tandem_Seam_Clamp',
        clickMeshPrefixes: ['pet_strainer_', 'pet_cw_', 'tandem_', 'ct_shell_main'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '密封扭矩 12 N·m · 恒温恢复 18.0 ± 0.08 ℃',
        instruction: '旋紧新滤杯并开启球阀循环排气，确认流量恢复 9.2 L/min 且无渗漏后，拔除导轨锁销合拢 CT/PET 双机架。',
        targetStateValues: {
          Tandem_Gantry_Separation: 0,
          Latch_Tandem_Seam_Clamp: 0,
          Lock_Tandem_Rail_Pin: 0,
          FRU_PET_Coolant_Strainer: 0
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(0.68, 0.76, 0.72),
        arrowDir: new THREE.Vector3(0, 0, -1),
        engineerPos: new THREE.Vector3(1.36, 0, 0.44),
        engineerYaw: -1.32,
        ikTarget: new THREE.Vector3(1.04, 1.10, 0.54),
        cameraView: {
          position: new THREE.Vector3(2.65, 1.58, 1.85),
          target: new THREE.Vector3(0.48, 0.95, 0.55)
        }
      }
    ]
  },

  'SOP-PET-408': {
    id: 'SOP-PET-408',
    deviceId: 'uexplorer-petct',
    optionLabel: 'SOP-MI-03 · 55cm 通道内更换 505ps TOF 主时钟枢纽',
    title: 'SOP-MI-03 · 更换 505ps TOF 主时钟分发与光汇聚单元',
    fruName: 'FRU_TOF_Clock_Sync',
    partNumber: 'UIH-MI-80518',
    estimatedMinutes: 22,
    relatedFaultCode: 'ERR-PET-408',
    steps: [
      {
        stepIndex: 1,
        id: 'tof-step-1',
        title: '滑开前段 CT 机架 55 cm 并落下机械防溜销',
        actionType: 'disassemble',
        targetPartKey: 'Latch_Tandem_Seam_Clamp',
        clickMeshPrefixes: ['tandem_latch_', 'tandem_lock_', 'ct_shell_main', 'medallion_', 'pet_tandem_rail'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '导轨分离行程 550 mm',
        instruction: '解锁赤道快拆锁扣，驱动前段 CT 沿导轨前滑 55 cm 并在地面导轨插入防溜销，暴露右上象限 TOF 时钟枢纽。',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1
        },
        arrowOrigin: new THREE.Vector3(1.08, 1.12, 0.56),
        arrowDir: new THREE.Vector3(0, 0, 1),
        engineerPos: new THREE.Vector3(1.36, 0, 0.44),
        engineerYaw: -1.32,
        ikTarget: new THREE.Vector3(1.04, 1.12, 0.54),
        cameraView: {
          position: new THREE.Vector3(2.75, 1.82, 1.92),
          target: new THREE.Vector3(0.48, 1.32, 0.55)
        }
      },
      {
        stepIndex: 2,
        id: 'tof-step-2',
        title: '断开 58.5V 偏置 LOTO 电源开关',
        actionType: 'disassemble',
        targetPartKey: 'PET_Bias_Rotary_Handle',
        clickMeshPrefixes: ['pet_loto_', 'pet_bias_', 'pet_tp_hv_'],
        requiredTool: 'esd_kit',
        torqueOrSpec: 'LOTO OFF 位挂牌',
        instruction: '佩戴 ESD 防静电腕带并将右下侧 LOTO 主开关旋至 OFF 位，切断扇区高压及时钟背板偏置。',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1,
          PET_Bias_Rotary_Handle: 1
        },
        arrowOrigin: new THREE.Vector3(0.70, 1.32, 0.56),
        arrowDir: new THREE.Vector3(0, -1, 0),
        engineerPos: new THREE.Vector3(1.20, 0, 0.46),
        engineerYaw: -1.30,
        ikTarget: new THREE.Vector3(0.72, 1.33, 0.53),
        cameraView: {
          position: new THREE.Vector3(2.05, 1.65, 1.38),
          target: new THREE.Vector3(0.62, 1.44, 0.52)
        }
      },
      {
        stepIndex: 3,
        id: 'tof-step-3',
        title: '拔除 QSFP+ 上行光符合主干插头',
        actionType: 'disassemble',
        targetPartKey: 'Conn_TOF_Sync_QSFP',
        clickMeshPrefixes: ['tof_qsfp_'],
        requiredTool: 'esd_kit',
        torqueOrSpec: 'QSFP+ 拉环解锁 · 端面洁净防尘',
        instruction: '使用 ESD 光纤工具轻拉天青色 QSFP+ 解锁拉环，沿 +Z 拔出光符合汇聚主干光纤并套防尘帽。',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1,
          PET_Bias_Rotary_Handle: 1,
          Conn_TOF_Sync_QSFP: 1
        },
        arrowOrigin: new THREE.Vector3(0.64, 1.65, 0.55),
        arrowDir: new THREE.Vector3(0, 0, 1),
        engineerPos: new THREE.Vector3(1.16, 0, 0.48),
        engineerYaw: -1.32,
        ikTarget: new THREE.Vector3(0.64, 1.64, 0.54),
        cameraView: {
          position: new THREE.Vector3(1.88, 1.78, 1.28),
          target: new THREE.Vector3(0.58, 1.60, 0.52)
        }
      },
      {
        stepIndex: 4,
        id: 'tof-step-4',
        title: '旋松 4 颗定扭螺钉并抽出更换 TOF 时钟枢纽',
        actionType: 'replace',
        targetPartKey: 'FRU_TOF_Clock_Sync',
        clickMeshPrefixes: ['tof_sync_'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: 'M4 定扭螺钉 × 4 · 备件 UIH-MI-80518',
        instruction: '用定扭钛合金扳手旋出四角螺钉，沿 +Z 平稳抽出故障时钟板更换新备件。',
        targetStateValues: {
          Tandem_Gantry_Separation: 1,
          Latch_Tandem_Seam_Clamp: 1,
          Lock_Tandem_Rail_Pin: 1,
          PET_Bias_Rotary_Handle: 1,
          Conn_TOF_Sync_QSFP: 1,
          Fastener_TOF_Sync_Bolts: 1,
          FRU_TOF_Clock_Sync: 1
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(0.58, 1.62, 0.56),
        arrowDir: new THREE.Vector3(0, 0, 1),
        engineerPos: new THREE.Vector3(1.16, 0, 0.52),
        engineerYaw: -1.28,
        ikTarget: new THREE.Vector3(0.58, 1.62, 0.62),
        cameraView: {
          position: new THREE.Vector3(1.92, 1.78, 1.32),
          target: new THREE.Vector3(0.58, 1.60, 0.58)
        }
      },
      {
        stepIndex: 5,
        id: 'tof-step-5',
        title: '复装锁紧、插回 QSFP+ 合闸校验 1.1 ps 并合拢双机架',
        actionType: 'reassemble',
        targetPartKey: 'Latch_Tandem_Seam_Clamp',
        clickMeshPrefixes: ['tof_', 'pet_loto_', 'pet_bias_', 'tandem_', 'ct_shell_main'],
        requiredTool: 'titanium_hex',
        torqueOrSpec: '定扭 2.2 N·m · 时钟抖动 <= 1.2 ps RMS',
        instruction: '装回新时钟枢纽并定扭紧固，插回 QSFP+ 光纤与合上 LOTO 电源，确认状态灯转绿后合拢 55cm 检修通道。',
        targetStateValues: {
          Tandem_Gantry_Separation: 0,
          Latch_Tandem_Seam_Clamp: 0,
          Lock_Tandem_Rail_Pin: 0,
          PET_Bias_Rotary_Handle: 0,
          Conn_TOF_Sync_QSFP: 0,
          Fastener_TOF_Sync_Bolts: 0,
          FRU_TOF_Clock_Sync: 0
        },
        marksFaultResolved: true,
        arrowOrigin: new THREE.Vector3(0.58, 1.62, 0.72),
        arrowDir: new THREE.Vector3(0, 0, -1),
        engineerPos: new THREE.Vector3(1.36, 0, 0.44),
        engineerYaw: -1.32,
        ikTarget: new THREE.Vector3(1.04, 1.12, 0.54),
        cameraView: {
          position: new THREE.Vector3(2.75, 1.78, 1.95),
          target: new THREE.Vector3(0.48, 1.30, 0.55)
        }
      }
    ]
  }
};
