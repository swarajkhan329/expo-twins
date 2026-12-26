# PureExpo V1.0 — 系统设计与原型设计文档索引

> 正式项目名称：**《Industrial Exhibition World V1.0：工业数字展览世界总体架构、空间管理、3D 展位系统、实时通信与企业 AI Agent 平台设计规范》**
>
> 英文品牌：**PureExpo — Industrial Digital Exhibition World**

本目录汇集基于三份基线规范文档整合、细化并工程化的完整系统设计与原型设计资产，直接作为研发、3D 管线、前端原型与生态合作方的统一基线。

## 来源基线文档

1. 《Online 3D Industrial Exhibition Platform V1.0》（26 页）：产品核心定位、行业调研、官方空间标准、Babylon.js/Unity 统一架构、LiveKit 音视频、Agent Studio、四大门户、商业模式与 V1.0 范围。
2. 《PureExpo Open Ecosystem V1.0》（19 页）：开放式三维资源包标准（`.prp`）、Creator Kit V1.0、认证与审核体系、Runtime 插件能力体系、Marketplace 数字资产交易市场、Developer Portal 与安全版权治理。
3. 《PureExpo Core Specification V1.0》（16 页）：PRP Manifest JSON Schema（Draft 2020-12）、统一 Scene Schema、Runtime Capability API 与 Grant 授权模型、声明式交互协议、Creator SDK/CLI、认证状态机、REST API `/api/v1/*` 与数据库约束。

## 文档清单

| 编号 | 文件路径 | 核心内容 |
| :--- | :--- | :--- |
| 00 | `docs/README.md` | 本索引文件、阅读指南与版本基线 |
| 01 | `docs/01-system-architecture.md` | 总体系统架构、五层战略模型、四大门户、双引擎统一架构、Three.js 原型渲染子系统（室外公园、穹顶云层、光束浮尘、AR 预览）、微服务与模块化单体边界、商业化与路线图 |
| 02 | `docs/02-spatial-and-scene-spec.md` | 官方空间层级（默认 140m×100m 拱顶展馆 + 56m 南向露天广场）、可编辑 `HallSpec` 与双馆合馆折叠规则、右手坐标系基准、展位尺寸体系、占位招商/扩建/合并规则、RBAC 权限边界与 Scene Schema 契约 |
| 03 | `docs/03-prp-open-ecosystem-spec.md` | `.prp` 资源包容器规范、安全检查、Manifest 校验规则、Creator Kit SDK/CLI、9 阶段认证审核流水线、签名与供应链安全 |
| 04 | `docs/04-capability-agent-and-api-spec.md` | Runtime Capability API、Grant 默认拒绝模型、声明式交互协议、Agent 三级开放与 Connector Protocol、LiveKit 三种接待模式、REST API `/api/v1/*` |
| 05 | `docs/05-database-and-security-design.md` | 核心业务库与开放生态库实体设计、ER 关系、约束与索引、多租户隔离、审计日志、版权/分成治理与风险矩阵 |
| 06 | `docs/06-prototype-design-and-ux.md` | 交互原型结构说明、五大联动工作台、多场馆编辑器、可收起双馆平面导览、自然山脉云层与可调光束浮尘、WebXR AR 模拟放置、设计系统与 V1.0 验收场景 |

## 机器可读规范与示例（可直接用于校验）

| 类别 | 文件路径 | 说明 |
| :--- | :--- | :--- |
| JSON Schema | `docs/schemas/prp-manifest.schema.json` | 完整 PRP Manifest Draft 2020-12 Schema |
| JSON Schema | `docs/schemas/scene.schema.json` | 统一引擎无关 Scene Schema Draft 2020-12 |
| JSON Schema | `docs/schemas/capability.schema.json` | Runtime Capability 描述文件 Schema |
| 示例 Manifest | `docs/examples/industrial-robot-booth/manifest.json` | 工业机器人标准展位资源包清单示例 |
| 示例 Scene | `docs/examples/industrial-robot-booth/scene.json` | 9m×9m 机器人展位场景描述示例 |
| 示例 Interactions | `docs/examples/industrial-robot-booth/interactions.json` | 白名单声明式交互示例 |

## 五项必须坚持的架构原则

1. **官方定义空间，厂商经营空间**：展馆坐标、展位尺寸与通道边界由平台统一约束，厂商仅可在授权区域内装修和经营。
2. **3D 引擎只是展示层**：业务数据、空间对象、展位权限、订单与 Agent 必须完全独立于 Babylon.js、Three.js 或 Unity3D。
3. **内容与代码严格分离**：模型、场景、动画与声明式交互可进入 `.prp` 资源包，任何任意脚本或可执行程序不得入包。
4. **平台掌握运行时控制权**：所有能力调用经过 Capability Gateway 校验，采用默认拒绝、最小权限、租户隔离和可审计原则。
5. **展会活动与永久数字展厅统一**：同一展位既可服务于限时行业展会，也可长期保持在线开放运营。
