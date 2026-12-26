# 01. PureExpo V1.0 总体系统架构设计

## 1. 产品定位与五层战略架构

PureExpo 不是传统 VR 展厅或普通线上展会网站，而是定位为面向工业领域的长期在线 **Online 3D Industrial Exhibition World（工业数字商业世界）**。

| 层次 | 英文标识 | 职责定义 |
| :--- | :--- | :--- |
| 空间层 | Digital Space | 官方建设和管理数字展览世界、空间、尺寸、位置、通道与环境标准 |
| 企业层 | Digital Enterprise | 每家参展企业拥有独立数字展厅、产品目录、工业设备 3D 模型与品牌资料 |
| 智能层 | Agent Economy | 每个展位配置独立企业 AI 接待员，提供产品讲解、参数问答、采购识别与业务执行 |
| 通信层 | Real-time Interaction | 实现人与人、人与 Agent、人与真实工业生产线/设备的实时音视频交互 |
| 商业层 | Digital Commerce | 承载展位交易、企业订阅、数字资产交易（Marketplace）、产品询价与商务线索转化 |

### 1.1 六大核心能力域

1. **3D Exhibition World**：浏览器免安装直达的在线三维展览世界（Web 优先）。
2. **Official Spatial Management**：官方统一空间规划、展馆坐标体系、展位尺寸与合规审核。
3. **Exhibitor Digital Showroom**：厂商自主装修（模板化、受边界约束）、产品模型展示与品牌呈现。
4. **Live Communication**：基于 LiveKit SFU 与 RTMP/WHIP 的实时音视频接待与设备直播。
5. **Custom AI Agent**：独立 Agent Studio，支持三级开放度（可视化配置 / API & Webhook / 自定义 Runtime）。
6. **Exhibition Operations & Open Ecosystem**：运营分析、账单分成、PRP 开放资源包标准与数字资产交易市场。

## 2. 整体系统分层与技术架构

```text
+---------------------------------------------------------------------------------+
|                              表现层 (4 Major Portals)                            |
|  [01 Visitor Portal]  [02 Exhibitor Portal]  [03 Official Admin]  [04 Ops/Dev]  |
+------------------------------------+--------------------------------------------+
                                     |
+------------------------------------v--------------------------------------------+
|                        运行时与适配层 (Runtime & Adapters)                       |
|  World Runtime SDK  |  Scene Schema v1.0  |  Capability Runtime  |  Agent Avatar |
|  [Phase 1: Babylon.js Web Adapter]  |  [Prototype: Three.js Adapter]            |
|  [Phase 2: Unity3D Client Adapter]                                              |
+------------------------------------+--------------------------------------------+
                                     |
+------------------------------------v--------------------------------------------+
|                       网关与实时通信层 (Gateways & Media)                        |
|  API Gateway (REST /api/v1) | Capability Gateway | Agent Gateway | LiveKit SFU  |
|  Auth: OAuth 2.1 / OIDC (Keycloak)  |  Media Ingest: RTMP / WHIP -> CDN / HLS   |
+------------------------------------+--------------------------------------------+
                                     |
+------------------------------------v--------------------------------------------+
|                       核心业务域服务 (V1.0 模块化单体建议)                       |
|  World & Scene | Booth & Allocation | Exhibitor & Product | Package Registry    |
|  Certification & Audit | Marketplace & Order/License | Agent Platform | Analytics|
+------------------------------------+--------------------------------------------+
                                     |
+------------------------------------v--------------------------------------------+
|                       数据与基础设施层 (Data & Infra)                            |
|  PostgreSQL + PostGIS + JSONB  |  Redis  |  MinIO / S3 + CDN  |  ClickHouse     |
|  OpenSearch  |  RabbitMQ / Kafka  |  Blender Python Worker  |  Prometheus/OTel  |
+---------------------------------------------------------------------------------+
```

### 2.1 V1.0 模块化单体 vs 微服务演进

为避免过早微服务化带来的分布式复杂度，V1.0 后端建议采用 **模块化单体（Modular Monolith）+ 独立异步工作进程** 形态：
- 主应用内按清晰边界划分：`Developer`、`World/Scene`、`Booth`、`Exhibitor`、`Package Registry`、`Validation`、`Certification`、`Marketplace & Order/License`、`Capability`、`Audit` 模块。
- 重算力与有状态能力独立部署：
  - **3D 资产处理 Worker**：Blender Python 无头转换、Meshopt 几何压缩、KTX2 贴图压缩、包围盒校验与 LOD 生成。
  - **AI Agent 服务**：Python FastAPI（RAG 检索、工具调用、多模型路由、Token 配额控制）。
  - **实时音视频服务**：LiveKit SFU 集群（双向互动）+ RTMP/WHIP 直播分发（面向大量观众，避免浪费 SFU 带宽）。

## 3. Web 与 Unity 双引擎统一架构

| 层级 | 职责 | 关键约束 |
| :--- | :--- | :--- |
| 资产规范层 | `.prp` + `GLB/gITF 2.0` + `KTX2` + `Meshopt` | 第三方仅需按 PureExpo 标准制作一套资源 |
| 场景描述层 | 引擎无关 `Scene Schema v1.0` | 右手坐标系、Y-up、+Z forward、米、归一化四元数 |
| 能力协议层 | 声明式白名单交互与 `Capability API` | 禁止任意 JS / C# 代码入包 |
| 引擎适配层 | `Babylon Adapter`（首发）/ `Unity Adapter`（V2.0） | 负责坐标手性、材质/Shader 与物理引擎转换，不改变真实尺寸和锚点语义 |

> **本次原型说明**：当前交互原型前端内置 **Three.js Runtime Adapter**（模块：`src/components/ExhibitionScene3D.tsx`、`src/three/outdoorPark.ts`、`src/three/hallAtmosphere.ts`、`src/three/proceduralTextures.ts`），直接消费标准化的 `PureExpo Scene Schema v1.0`（右手坐标系、Y-up、+Z forward、米制尺寸、四元数朝向），支持：
> - **多场馆空间折叠（Multi-Hall Campus）**：Hall A 与 Hall B 可单独切换或折叠在同一园区（自动生成玻璃连廊桥接），并支持在场馆编辑器中实时调整建筑尺度与原点偏移；
> - **自然景观与程序化天空穹顶**：1320m×1320m 园区草坪、南向花岗岩迎宾广场与镜面水景、双环 ridged-fBM 写实山脉（含海拔/坡度顶点着色与大气透视）及 GLSL 双层动态体积云天空穹顶；
> - **室内大气粒子与体积光束**：每座展馆独立构建 5 跨×3 列共 15 道天窗体积光束、地面柔光斑与最多 920 颗悬浮尘埃粒子，支持强度/密度/飘速/色调实时调节与俯视平面图自动淡出；
> - **俯视平面图语义标牌与 WebXR AR 预览**：3D 屋顶生成朝北厂商名称与设备图标贴图卡片（`createPlanLabelTexture`），并内置模拟 WebXR AR 空间放置弹窗（`ARPlacementModal`）。
> - **浏览器持久化**：主业务状态持久化于 `localStorage`（`pureexpo_v4_multihall_campus_state`），光束浮尘参数独立保存于 `pureexpo_atmosphere_v1`。
>
> 生产环境 Phase 1 仍以 **Babylon.js + TypeScript** 为首发渲染引擎基线。

## 4. 建议技术栈（生产基线）

| 层级 | 推荐选型 | 备注 |
| :--- | :--- | :--- |
| 前端门户 & 编辑器 | React + TypeScript + Vite + Tailwind CSS | 四个门户可按路由或微前端拆分 |
| Web 3D 渲染引擎 | Babylon.js（支持 WebGL / WebGPU 双路径） | 原型验证采用 Three.js 同协议 Adapter |
| Creator Kit | TypeScript + Node.js CLI（`pureexpo`） | 支持 `init / validate / optimize / preview / build / upload / status` |
| 核心业务后端 | Java 21 + Spring Boot + Spring Security | 严格遵循 OpenAPI 与 Idempotency-Key |
| AI Agent 服务 | Python + FastAPI | 支持租户级隔离与 BYO LLM |
| 数据库与检索 | PostgreSQL（JSONB + PostGIS）、ClickHouse、OpenSearch、Redis | 业务强一致 + 空间计算 + 行为分析 + 搜索 |
| 对象存储与分发 | MinIO / AWS S3 + CDN | 隔离区（Quarantine）与正式发布区物理分离 |
| 实时通信 | LiveKit SFU + WebRTC + TURN/STUN + RTMP/WHIP | 音视频流不经过 3D 世界服务器 |
| 监控与部署 | Docker / K8s + Prometheus + Grafana + OpenTelemetry | 规模化后平滑扩容 |

## 5. 商业模式与产品矩阵

1. **产品 A — Exhibition as a Service**（面向主办方）：¥10万–50万元 / 项目，含独立展览世界、官方编辑器、招商管理与运营后台。
2. **产品 B — Exhibitor Digital Showroom**（面向工业企业）：¥3,000–30,000 / 年，含永久在线展位、设备模型与 AI 接待。
3. **产品 C — AI Business Agent**（面向销售转化）：¥500–5,000 / 月，含知识库、语音接待、采购识别与 CRM 集成。
4. **生态交易市场（Marketplace）**：模型、展位、动画、交互与 Agent 交易，初期测算假设为 **70% 创作者 / 30% 平台**（需结合通道费、税务与售后进一步验证）。

> **市场切入策略**：先切入**单一工业垂直展会**（如工业自动化 / 机器人 / 机床），打磨真实展位、真实设备与真实采购线索闭环，再逐步演进为全年开放的永久工业数字世界。

## 6. 研发路线图与阶段划分

| 阶段 | 周期参考 | 核心交付物 |
| :--- | :--- | :--- |
| P0 标准冻结 | 1–4 周 | PRP Manifest / Scene / Capability Schema 冻结、核心技术验证 |
| P1 空间与 3D 世界 | 8–10 周 | 展览中心、2 个展馆、4 类标准展位、Babylon Runtime Adapter |
| P2 编辑器与厂商后台 | 8–10 周 | 官方 3D World Editor、Exhibitor Portal、Creator Kit Alpha |
| P3 生态认证与 Agent | 6–8 周 | 上传隔离、自动检测、签名发布、LiveKit 实时视频、Agent Studio |
| P4 市场与商业化运营 | 4–6 周 | Marketplace、订单/授权、数据分析、多租户审计 |
| P5 V2.0 Unity 扩展 | 3–5 个月 | Unity3D 客户端 Adapter、双引擎一致性测试、Agent Marketplace |

## 7. 附录：V1.0 冻结决策与待决事项

### 7.1 必须冻结的技术决策（Baseline A）
- 资源容器：`ZIP` + `.prp` 扩展名；校验算法：`SHA-256`；版本策略：`SemVer` 且已发布版本不可变。
- 模型与压缩：`glTF 2.0 / GLB`，纹理 `KTX2`，几何 `Meshopt`。
- 数据契约：Manifest 采用 `JSON Schema Draft 2020-12`；场景描述采用引擎无关 `Scene Schema JSON`。
- 空间基准：右手坐标系、`Y-up`、`+Z forward`、米制单位、归一化四元数 `[x, y, z, w]`。
- 安全边界：声明式白名单交互，外部 Agent 经 `Agent Gateway` 接入，禁止包内执行任意代码。

### 7.2 待产品最终决策事项（Open Questions B）
1. 是否允许特定资源类型引用远程托管资产，及其缓存与失效策略。
2. Agent Package 的知识库采用平台托管、厂商自托管，还是双模式并存。
3. 数字商品支付、税务、退款和创作者结算由 PureExpo 自营还是接入第三方支付服务。
4. 资源认证中哪些类别必须人工审核，哪些允许自动通过发布。
5. 原生工业 CAD 格式（STEP / SolidWorks / IGES）在线自动转换在 V1.5 还是 V2.0 引入。
