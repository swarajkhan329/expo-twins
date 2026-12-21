# 06. 交互原型设计说明与 V1.0 验收标准

## 1. 原型定位与四大工作台设计

本次构建的 **PureExpo V1.0 交互原型** 围绕“**一套统一数据状态 + 五个实时联动视图**”打造，所有在 **World Editor**、**Exhibitor Portal** 与 **Marketplace** 中的修改都会即时持久化至浏览器 `localStorage` 并实时反映到 **3D Exhibition World** 与导出的 `scene.json` 中。

| 顶栏模块 | 对应规范门户 | 核心可交互原型能力 |
| :--- | :--- | :--- |
| **3D World** | 01 — Visitor Portal | 实时 WebGL 三维工业展览中心（Hall A / Hall B，1:1 米制比例）；多部件组合式工业设备模型（六轴机器人、CNC 加工中心、自动化输送检测线、LiDAR 塔、AGV 车队、数字孪生中控岛）；可折叠底部控制栏（机位预设、展馆切换、边界框/锚点/通道叠加层、隐藏 HUD）；点击展位触发声明式交互（`scene.animation.play` + `ui.panel.open`）；右侧滑出式展位抽屉集成 **Mode A（AI 自动接待模拟）**、**Mode B（一对一视频咨询与预约）** 与 **Mode C（车间直播预览）** |
| **World Editor** | 03 — Official Administration | 左侧空间层级树（World → Center → Hall A/B → Booths）；中央同步 3D 视口（支持**透视 3D / 正交俯视平面图**切换、点选高亮）；右侧属性面板支持坐标 X/Z、旋转 Y°（实时计算归一化四元数 `[x,y,z,w]`）、S/M/L/XL/Custom 规格、高度、价格、租赁状态编辑；内置**实时空间规则校验器**（展位重叠、展馆越界、限高、通道净宽）；支持新增/删除展位、重置默认布局与导出 `scene.json` |
| **Exhibitor** | 02 — Exhibitor Portal + Agent Studio | 严格模拟 **RBAC 权限边界**（锁定坐标与尺寸，提示须由官方修改）；支持授权区域内的品牌名称、主色、展位模板、设备局部偏移（超边界即时 `FAIL` 拦截）与屏幕文案配置；**Agent Studio** 支持三级开放度切换、人设配置、产品知识库维护与即时接待测试；**Leads & Analytics** 展示来自 3D 世界提交的真实交互线索（`tabular-nums` 对齐） |
| **Ecosystem** | 04 — Open Ecosystem / Dev Portal / Marketplace | **PRP Manifest Validator**：内置完整客户端校验引擎，提供合法与异常预设（缺失字段、边界越界、路径穿越），输出结构化 `PASS / WARNING / FAIL` `ValidationResult`；**Certification Pipeline**：可视化状态机与审核队列，支持推进/驳回/签名发布并写入审计记录；**Capability Grants**：默认拒绝模型逐项授权开关；**Marketplace**：分类筛选、70%/30% 分成测算与一键安装至指定展位 |
| **Docs** | 系统设计文档中心 | 直接渲染 `docs/` 下的真实 Markdown 设计文档与 `docs/schemas/`、`docs/examples/` 机器可读规范，支持搜索筛选与单文件下载 |

## 2. 设计语言与视觉系统

- **视觉气质**：工业精密工程 + 建筑策展风格（冷静、克制、高信息密度但无冗余装饰）。
- **配色（60-30-10 原则）**：
  - 60% 主画布：冷灰白 `#F6F7F9`
  - 30% 结构表面：纯白 `#FFFFFF` 与极细分割线 `#E2E8F0`、深石板墨色 `#0F172A`
  - 10% 强调色：工业钴蓝 `#1D4ED8`（语义色：`#15803D` PASS、`#B45309` WARNING、`#B91C1C` FAIL）
- **字体**：
  - 标题 / 导航：`Plus Jakarta Sans`
  - 正文：`DM Sans`
  - 坐标 / Schema / 数据表：`JetBrains Mono`（开启 `tabular-nums`）
- **3D 视口沉浸原则**：中央 3D 画布保持完全无遮挡；控制栏收敛至底部可折叠 Dock；所有金属与工业表面配备程序化 `RoomEnvironment` 反射、冷暖三点布光与米制网格地面贴图。

## 3. V1.0 验收标准（Definition of Done）

- [x] 标准规范文件包含版本化 `prp-manifest.schema.json`、`scene.schema.json` 与 `capability.schema.json`（Draft 2020-12）。
- [x] 原型具备完整的 3D 展览中心（Hall A + Hall B）、4 种标准展位（S/M/L/XL）与 6 个工业设备组合展位。
- [x] 官方管理员可在 World Editor 中新增、编辑、移动展位并实时检测重叠/越界/限高异常，导出合法 `scene.json`。
- [x] 厂商管理员无法越权修改展位坐标与尺寸，仅能在授权边界内调整品牌装修与设备偏移，越界即时告警。
- [x] 访客无需安装客户端即可在浏览器进入展厅，点击设备触发动画与参数面板，完成 AI 接待问答、预约线索提交（线索同步至 Exhibitor 后台）。
- [x] PRP Manifest Validator 可针对合法与非法输入输出规范的 `PASS / WARNING / FAIL` 结构化校验结果。
- [x] 认证流水线完整呈现状态机流转、安全隔离与发布签名审计记录。
- [x] Capability Grants 演示默认拒绝原则，Marketplace 演示资源购买与展位安装闭环。
- [ ] *（生产化阶段 V1.0 目标）*：对接后端 Java Spring Boot + PostgreSQL/PostGIS + MinIO 隔离桶 + LiveKit 真实 SFU 集群 + Babylon.js 生产 Adapter + KMS 非对称签名。

## 4. 端到端核心验收场景

1. 第三方在 Blender 制作工业机器人展位并导出 GLB。
2. 使用 Creator Kit 打包为 `Industrial-Robot-Booth.prp` 并运行 `pureexpo validate`。
3. 上传 Developer Portal，经过隔离检测与人工复核，生成 `Verified` 证书与发布签名。
4. 参展企业在 Marketplace 购买单展位授权（记录 70% / 30% 分成）。
5. 企业在自身展位安装固定版本资源包并按需授予 `product.display` / `agent.chat` 权限。
6. 访客进入 3D 展厅，点击机器人播放运行动画并查看规格参数。
7. 访客向企业 Agent 询问负载与交期，识别采购意向并落库为商务线索。
8. 访客点击人工视频咨询，在线状态连通 LiveKit 双向视频，离线自动转预约。
