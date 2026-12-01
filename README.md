# UNITED IMAGING · uMR Omega 3.0T — MRI 3D Digital Twin (Three.js + Blender)

高保真联影风格（uMR Omega 3.0T · 75cm 超大孔径）核磁共振大型医疗设备真实 3D 数字化孪生工程。

![uMR Omega 3.0T 3D Preview](./docs/preview_hero.png)

本项目构建了 **Blender 工业级 3D 资产管线** 与 **Three.js WebGL 真实感渲染引擎** 的无缝协作工程架构。内置 1:1 公制联影风格纯白极简 3D 高模（`public/models/mri_scanner.glb`）、Blender 源工程（`blender/mri_scanner.blend`）及全套自动化建模与贴图生成脚本。

---

## 🌟 核心特性 (Features)

* **联影 uMR Omega 3.0T 极简工业设计还原 (`Blender 4.x` + `glTF 2.0`)**:
  * 对标联影官方实机摄影与 Apple 级极简工业美学：左侧垂直落地纯白方体与右侧同心圆弧相切过渡（标志性非对称 P-Arch 建筑体块），顶部采用全封闭圆角纯白恒温冷头舱，底部与顶部镶嵌纤细喷砂阳极氧化银铝饰边。
  * 外凸纯白圆形前盘外圈环绕一整圈喷砂阳极氧化铝饰环；正面 3 点与 9 点位 **0 凸起纯平嵌入** 同心圆弧梯形曜石黑晶 OLED 触控屏；机身字符与联影 `U` 盾徽采用 2K Alpha 镂空银灰金属贴花直接印制于纯白表面。
  * **75cm 超大孔径 + 纯白三段式升降床**：纯白一体渐扩喇叭口与底部 U 型床槽、纤细月牙氛围灯条、顶部 Starlight 星空穹顶；三段圆角跑道型纯白套筒升降床搭配喷砂银铝地台、浅鸽灰抗菌软垫与一体环状扶手。
* **极速加载优化（仅 746 KB）**:
  * 全四边面精简拓扑 + 高压缩比内嵌贴图，GLB 模型体积缩减至 **746 KB**（较初代缩减近 77%），配合 Vite 分块生产构建实现秒级载入。
* **纯净白演播室 / 星空暗场双模式 & 97cm 净磁体透视**:
  * 默认采用联影/Apple 摄影棚无影纯白环氧地坪与柔光箱负补光 IBL；支持一键切换 **星空暗场模式**、**装配/卸下纯白 uAIFI 射频线圈**、**97cm 超导磁体透视剖析** 与 **激光十字定位**。

---

## 📁 项目目录结构 (Directory Structure)

```text
mri-3d-visualizer/
├── .gitignore                    # Git 忽略配置
├── package.json                  # 依赖配置 (Three.js, lil-gui, Vite, TypeScript)
├── tsconfig.json                 # TypeScript 严格模式配置
├── vite.config.ts                # Vite 前端构建配置
├── index.html                    # 宿主页面与医疗工作站 HUD 界面
├── README.md                     # 项目技术文档与开发指引
│
├── blender/                      # Blender 工业建模资产与自动化脚本
│   ├── README.md                 # 3D 建模尺寸规范、PBR 材质与层级指南
│   ├── generate_textures.py      # 高清 PBR 贴图程序化生成器 (触控屏UI/铭牌/吸音孔/皮革)
│   ├── build_mri_scanner.py      # Blender 4.x 全自动工业级 MRI 3D 建模与导出脚本
│   ├── export_gltf.py            # 独立 glTF/GLB 导出辅助脚本
│   ├── mri_scanner.blend         # 可直接打开二次编辑的 Blender 源工程文件
│   └── textures/                 # 高清 PBR 贴图素材
│
├── public/                       # 静态资源
│   ├── favicon.svg               # 设备 SVG 图标
│   └── models/                   # WebGL 运行期 3D 模型资产目录
│       └── mri_scanner.glb       # 高保真 3.0T MRI glTF 2.0 二进制模型 (已内嵌贴图)
│
└── src/                          # 前端源码
    ├── assets/styles/main.css    # 现代医用工作站深色玻璃态主题
    ├── config/constants.ts       # 6 组视角预设与 6 大核心部件工程标注数据
    ├── core/
    │   ├── Viewer.ts             # 渲染器核心、演播室 HDRI IBL 与摄像机过渡
    │   ├── Lighting.ts           # 医用演播室多点照明、孔环呼吸光与激光十字准直
    │   └── Environment.ts        # 洁净室反光地坪、五高斯安全警戒线与参考网格
    ├── components/
    │   ├── ModelLoader.ts        # GLTF 加载器、部件绑定、透视剖析与线圈显隐
    │   ├── PlaceholderMRI.ts     # 几何工程占位回退模型
    │   └── Annotations.ts        # 3D 空间交互热点标签与视口平滑聚焦
    ├── ui/
    │   ├── GUIControls.ts        # lil-gui 材质、线圈、透视与光照实时参数面板
    │   └── LoadingOverlay.ts     # 动态加载进度遮罩
    └── main.ts                   # 应用程序主入口
```

---

## 🚀 快速启动 (Quick Start)

### 1. 安装依赖

确保已安装 [Node.js](https://nodejs.org/) (推荐 v18+ 或最新 LTS 版)：

```bash
cd mri-3d-visualizer
npm install
```

### 2. 启动本地开发服务

```bash
npm run dev
```

终端将输出本地访问地址（例如 `http://localhost:3000/`），在浏览器中打开即可查看当前高保真 MRI 3D 交互场景。

### 3. 构建生产版本

```bash
npm run build
```

打包产物将输出至 `dist/` 目录，可直接部署至任何静态 Web 服务器（如 Nginx、GitHub Pages、Vercel 等）。

---

## 🎨 Blender 制作与模型替换流程 (Blender Workflow)

详细的建模工艺与层级规范请参阅 [blender/README.md](./blender/README.md)。

1. **建模制作**:
   在 Blender 中遵循 1:1 公制尺寸建模，确保物体原点统一位于机架底面中心，并完成 `Ctrl + A` -> `Apply All Transforms`。
2. **材质规范**:
   使用标准 `Principled BSDF` 节点制作 PBR 材质（金属度、粗糙度、法线贴图、自发光）。
3. **一键导出**:
   * 打开 `blender/export_gltf.py` 脚本并在 Blender Scripting 窗口中运行；
   * 或手动导出为 `glTF Binary (.glb)`，启用 Draco 压缩；
   * 将导出的文件保存为：`public/models/mri_scanner.glb`。
4. **刷新浏览器**:
   页面将自动检测到该文件，顶部状态徽章变更为绿色 **“Blender GLB 真实模型已挂载”**，无缝呈现高模效果。

---

## 📤 提交至 GitHub 仓库说明 (Pushing to GitHub)

本地已完成 Git 初始化与初次代码提交。若要推送到您自己的 GitHub 仓库，请执行以下命令：

```bash
# 1. 在 GitHub 上新建一个仓库（例如名为 mri-3d-visualizer）
# 2. 将本地分支关联到您的远程仓库 (将 YOUR_USERNAME 替换为您的 GitHub 用户名)
git remote add origin https://github.com/YOUR_USERNAME/mri-3d-visualizer.git

# 3. 推送主分支代码到 GitHub
git branch -M main
git push -u origin main
```

---

## 📄 开源许可证 (License)

本项目采用 [MIT License](https://opensource.org/licenses/MIT) 开源许可证。


---

## 🔬 MI / MR / CT 三模态旗舰设备矩阵（默认首屏展示 MI `uEXPLORER® 探索者`）

本仓库完整支持联影三大旗舰模态设备，默认以 **MI `uEXPLORER® 探索者`** 作为旗舰首发场景，顶部导航栏可直接切换预览（亦可通过 `?model=mr` 或 `?model=uct` 参数直达）：

| 模态 | 机型 | 运行时模型路径 | Blender 自动化生成脚本 |
| :--- | :--- | :--- | :--- |
| **MI (默认旗舰)** | **uEXPLORER® 探索者**（76cm 孔径 · 194cm 8环全景 PET + 160层 CT） | `public/models/uexplorer.glb` | `blender/generate_uexplorer_textures.py` + `blender/build_uexplorer.py` |
| **MR** | **uMR Omega 3.0T**（75cm 孔径 · 97cm 超导磁体） | `public/models/mri_scanner.glb` | `blender/generate_textures.py` + `blender/build_mri_scanner.py` |
| **CT** | **uCT 960+ 宽体螺旋CT**（82cm 孔径 · 320排宽体探测器） | `public/models/uct_scanner.glb` | `blender/build_uexplorer.py -- --ct-only` |

### 云端 Blender 一键重烘焙命令 (`uEXPLORER` & `uCT 960+`)

在云端工作站完成 `build_uexplorer.py` 细节调优后，执行以下命令即可更新 `.blend` 源工程并直接覆盖 `public/models/` 下的 `.glb` 模型：

```bash
# 1. 生成 2K 联影品牌贴花、四联触控屏 UI 与星空孔道贴图
python blender/generate_uexplorer_textures.py

# 2. 烘焙导出 MI 旗舰：uEXPLORER 探索者 -> public/models/uexplorer.glb & blender/uexplorer.blend
blender --background --python blender/build_uexplorer.py

# 3. 烘焙导出派生 CT：uCT 960+ -> public/models/uct_scanner.glb & blender/uct_scanner.blend
blender --background --python blender/build_uexplorer.py -- --ct-only
```

---

## 🧑‍⚕️ 新增：1:1 真实比例人机三角色与操作模拟系统 (`HumanCrew`)

内置三名 `1 单位 = 1 米` 工业极简关节数字人（含 23 骨骼 `Armature`、角色身份配色与手部/食指独立关节），支持实时双骨骼解析 **IK 触屏/巡检** 与多机型自动锚点对齐：

| 角色 | 标准身高 | 运行时模型路径 | 临床与服务联动能力 |
| :--- | :--- | :--- | :--- |
| **操作技师 (Technician)** | `1.74 m` | `public/models/human_technician.glb` | 床旁患者摆位、自动装配射频线圈、右手食指 **IK 精准点击黑晶触控屏** 开启十字激光与一键进床（支持 `1.55m–1.92m` 人机身高调节） |
| **受检患者 (Patient)** | `1.70 m` | `public/models/human_patient.glb` | 佩戴无磁降噪耳罩仰卧于移动床板，呼吸起伏，随检查床平滑进出 `75cm/76cm/82cm` 孔道并与线圈自动避让贴合 |
| **服务工程师 (Service Engineer)** | `1.78 m` | `public/models/human_engineer.glb` | 左手托持发光诊断平板 `Engineer_Diagnostic_Pad`，联动磁体透视 / `uEXPLORER` 55cm 导轨分离检修态执行右手 **IK 部件巡检** |

### 漫游操控与近距交互快捷键

* **`1` / `2` / `3`**：切换当前操控角色（`1` 技师 · `2` 患者 · `3` 服务工程师）
* **`W / A / S / D` 或 `方向键`**（按住 `Shift` 快步走）：控制当前角色在机房自由走动（内置机架、检查床与人员碰撞滑移避让）
* **双击地面任意位置**：角色自动朝目标点行走
* **`E` / `F`（或点击底部悬浮交互栏）**：靠近黑晶触控屏、检查床旁或机架检修侧时触发对应 IK 伸手操作（触屏进退床、开关十字激光、床旁装卸线圈、患者上下床躺平、工程师开盖透视/分离导轨巡检）
* **`V`**：一键循环切换 **自由全景视角 (`Orbit`)** / **肩后第三人称跟随 (`Third-Person`)** / **1:1 第一人称主视角 (`First-Person`，含患者孔内星空视野)**

```bash
# 一键重烘焙三角色带骨骼 GLB 与可编辑源工程 blender/human_crew.blend
blender --background --python blender/build_human_crew.py
```

---

## 🛠️ 新增：样板 A — `uMR Omega 3.0T` IETM 可视化拆装、故障诊断与安全防呆工坊

面向现场服务工程师（FSE）实训与远程维修指导，在 `uMR Omega 3.0T` 上实现了完整的 **FRU（现场可更换件）级内胆建模与闭环 SOP 引擎**：

* **高精度可动检修结构（`mri_scanner.glb` + 按需懒加载 `umr_service_fru.glb`）**：
  * **左侧内凹电子与水冷检修舱**：102° 后合页屏蔽检修门（`Door_Left_Cabinet`）、LOTO 主电源旋转隔离开关、96 通道光数字射频接收插箱（`FRU_RF_Optical_Receiver`）、天青色 MPO 光纤束、钛合金松不脱手拧螺钉、冷头变频控制器及次级冷冻水歧管/滤芯。
  * **机顶 4K 零液氦冷头检修塔**：可拆纯白降噪顶罩、双级 4.18K 脉管制冷冷头总成（`FRU_Coldhead_4K_Assembly`，抽出可见 50K 紫铜热冠与 4K 镀金冷指）、高低压氦气编织波纹管 Aeroquip 自封快插及 Cernox 温控航插。
* **三大故障码诊断树 & 测点遥测**：内置 `ERR-RF-204`（光射频失锁）、`ERR-CRYO-401`（4K 冷头超温）、`ERR-COOL-108`（次级水低流量），支持 X-Ray 病灶脉冲高亮、点击测点读取实测值/PASS-FAIL 判定并一键跳转对应维修 SOP。
* **引导教学 (`Guided`) & 实训考核 (`Training`) 双模式防呆**：支持 3D 动态拔插方向箭头、工程师右手双骨骼 IK 协同作业、**LOTO 带电拔插工序拦截** 以及 **3.0T 五高斯线铁磁性钢扳手抛射物安全告警**。

```bash
# 重烘焙 uMR Omega 左检修门腔体与 FRU 高精度内胆包
blender --background --python blender/build_mri_scanner.py
blender --background --python blender/build_umr_service_fru.py
```

---

## 🧬 新增：样板 B — `uEXPLORER® 探索者` 55cm 分离通道 `LYSO/SiPM` 探测器卡匣拆装工坊

同一套 `ServiceIETM` 可视化诊断与拆装引擎现已无缝横向扩充至分子影像旗舰 **`uEXPLORER® 探索者`（194cm 8 环全景 PET/CT）**：

* **55cm 双机架导轨分离检修舱（按需挂载 `public/models/uexplorer_service_fru.glb`）**：
  * **导轨防溜与高压安全联锁**：赤道合拢快拆锁扣（`Latch_Tandem_Seam_Clamp`）、地面重型导轨机械防溜插销（`Lock_Tandem_Rail_Pin`）与右侧端板 **58.5V SiPM 高压偏置 LOTO 隔离开关**（`Switch_PET_Bias_LOTO`）。
  * **第 1 环 02 扇区（`R1-M02`）全数字 `LYSO/SiPM` 探测器卡匣（`FRU_PET_Detector_Cassette`）**：移除弧形钨/坡莫合金扇区屏蔽端盖（`Cover_PET_Sector_Shield`）、分离 `505 ps` MPO 光符合光纤带（`Conn_Cassette_Optical_HV`）与 `18.0 ℃` 双色 CPC 无滴漏水冷快插（`Conn_Cassette_Coolant_QD`）后，可沿轴向 V 型导轨平稳平抽 **39 cm** 悬停于 **55cm 分离通道** 正中央，完整展示 **5 组香槟金 `LYSO(Ce)` 闪烁微晶阵列、青色 `SiPM` 硅光电层、TOF 读出 PCB 与无氧紫铜微通道冷板**。
  * **505 ps TOF 主时钟分发与光符合汇聚枢纽（`FRU_TOF_Clock_Sync`）**：支持 `ERR-PET-408` 时钟抖动失锁遥测点检（`TP-TOF-OPT` / `TP-TOF-JITTER`）与 `SOP-MI-03` QSFP+ 光纤插拔及背板更换流程。
  * **18.0 ℃ 精密恒温水环路微滤器（`FRU_PET_Coolant_Strainer`）**：支持 `ERR-PET-105` 恒温支路压差预警诊断与 25μm 旋装微滤杯更换排气 SOP。
* **模态自适应物理安全防呆**：切换至 `uEXPLORER` 时自动启用 **3.5 N·m 精密定扭与 ESD 防护校验**（拦截无扭矩限位粗柄钢扳手导致的 `LYSO` 晶体脆裂与 `SiPM` 带电雪崩击穿风险），并支持顶部 `MR` / `MI` 标签在 IETM 开启状态下热切换。

```bash
# 一键重烘焙 uEXPLORER 55cm 通道 FRU 内胆包 -> public/models/uexplorer_service_fru.glb
blender --background --python blender/build_uexplorer_service_fru.py
```
