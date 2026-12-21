# 04. Runtime Capability API、Agent 接入协议与 REST API 契约

## 1. Runtime Capability 能力标准与授权模型

第三方资源包不得直接调用后端内部接口或执行任意脚本，所有运行时交互必须通过平台提供的 **Capability Gateway** 与白名单 `namespace.action` 完成。

### 1.1 标准能力清单
| 命名空间 | 能力 ID | 用途说明 | 风险等级 | 是否需用户确认 |
| :--- | :--- | :--- | :--- | :--- |
| `product` | `product.display` | 在标准面板展示授权产品详情与参数 | 低 | 否 |
| `product` | `product.configure` | 切换产品颜色、配置或规格选型 | 中 | 否 |
| `media` | `video.play` | 播放已审核的产品宣传视频 / HLS 流 | 中 | 否 |
| `media` | `video.call` | 发起展位一对一实时音视频咨询 | 高 | **是** |
| `agent` | `agent.chat` | 向展位专属 AI Agent 发送文本问答 | 中 | 否 |
| `agent` | `agent.voice` | 启用实时语音对话（ASR/TTS） | 高 | **是** |
| `navigation` | `navigation.anchor` | 向展厅导览系统注册展位空间锚点 | 低 | 否 |
| `navigation` | `navigation.route` | 生成访客到目标展位的导览路径 | 低 | 否 |
| `booking` | `booking.request` | 提交产品询价、样品申请或会议预约 | 中 | **是** |
| `analytics` | `analytics.event` | 上报授权范围内的交互事件 | 中 | 否 |

### 1.2 Grant 默认拒绝授权模型
安装资源包时**不自动授予**其声明的全部能力，平台按 **默认拒绝（Default Deny）** 生成显式 `CapabilityGrant`：

```json
{
  "grantId": "gr_01JPURE9X8A",
  "tenantId": "tenant_nexus_robotics",
  "worldId": "world_industrial_2026",
  "installationId": "inst_a101_001",
  "packageId": "com.example.robot-booth",
  "packageVersion": "1.0.0",
  "capabilityId": "product.display",
  "resourceScope": "booth:A-101",
  "subject": "runtime:web-visitor",
  "issuedAt": "2026-12-01T00:00:00Z",
  "expiresAt": "2027-12-01T00:00:00Z",
  "status": "ACTIVE",
  "policyVersion": "2026.1"
}
```

## 2. 声明式交互协议

完整示例见 `docs/examples/industrial-robot-booth/interactions.json`。

- 仅允许注册过的安全动作（`ui.panel.open`、`scene.animation.play`、`scene.camera.focus`、`capability.invoke`、`media.stream.open`）。
- 遇到未知动作类型时 **拒绝执行并记录审计日志**，不得回退为动态代码执行。
- 交互引擎强制限制：最大步骤数（如 16 步）、单次执行超时（≤ 500ms）、禁止无界循环与递归调用。

## 3. 实时视频与厂商接待三种模式（LiveKit 架构）

| 模式 | 名称 | 技术链路 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **Mode A** | AI 自动接待 | 访客进入展位 -> Agent 主动问候 -> 检索产品知识库 -> 推荐设备/识别需求 -> 线索入库 -> 必要时转人工 | 7×24 小时常规咨询与初步筛选 |
| **Mode B** | 厂商人工视频接待 | 点击实时咨询 -> 检测坐席在线状态 -> 在线则签发 LiveKit Room Token 建立 WebRTC SFU 双向通话；离线则回落 AI 接待与预约日程 | 高意向客户一对一商务演示、共享屏幕、产品讲解 |
| **Mode C** | 实时直播与设备远程展示 | 真实车间摄像头/编码器 -> `RTMP / WHIP` 推流 -> 媒体服务转为 `HLS` 广播分发（避免大量观众压垮 SFU）-> 展厅 3D 屏幕播放 | 工业生产线直播、机器人真机演示、新品发布会 |

## 4. 厂商自定义 Agent 平台与三级开放模式

### 4.1 Agent Studio 模块
`Agent Identity`（名称/形象/语言）、`Personality`（语气/表达）、`Knowledge Base`（产品手册/FAQ/技术规格）、`Product Integration`（绑定展位目录）、`Tool Integration`（询价/预约/库存）、`Voice & Avatar`、`Workflow`（接待转人工策略）、`Analytics`。

### 4.2 三级开放度
1. **Level 1（可视化配置）**：厂商在后台配置人设、知识库、语言和转人工规则（开箱即用）。
2. **Level 2（API / Webhook 接入）**：连接厂商 ERP / CRM / 库存系统，实现实时查询与线索自动同步。
3. **Level 3（自定义 Agent Runtime）**：通过平台统一的 **Agent Connector Protocol** 接入厂商自建 Agent 服务（支持 BYO LLM / ASR / TTS，避免厂商锁定）。

### 4.3 Agent Connector Protocol 最低要求
- Agent 注册、短期令牌身份验证与租户隔离。
- 会话生命周期管理（创建 / 续期 / 销毁）。
- 文本与语音流输入输出标准格式。
- 受控知识检索与工具白名单调用接口。
- 业务事件回调、人工接管（Human Handoff）指令与调用审计。

## 5. REST API 详细约定（`/api/v1`）

### 5.1 通用规则
- 统一前缀 `/api/v1`，编码 `UTF-8` JSON。
- 所有写操作要求身份认证、对象级授权和 Schema 校验，并支持 `Idempotency-Key` 防止重复提交。
- 异步长任务（上传隔离、验证流水线、发布签名）统一返回 `202 Accepted` 与 `taskId`，客户端通过轮询或 Webhook 获取结果。
- 列表查询采用游标（`cursor`）或 `page/size`，强制稳定排序。

### 5.2 标准错误响应
```json
{
  "error": {
    "code": "PACKAGE_VALIDATION_FAILED",
    "message": "The package did not pass validation.",
    "traceId": "tr_01JPURE88AA",
    "details": [
      { "path": "manifest.json", "rule": "required", "message": "Missing field: license" }
    ]
  }
}
```

### 5.3 核心端点一览
| 分组 | 方法与路径 | 说明 | 典型响应 |
| :--- | :--- | :--- | :--- |
| World & Space | `GET /worlds/{worldId}/scene` | 获取官方发布版 Scene Schema | `200` + Scene JSON |
| World & Space | `PUT /worlds/{worldId}/booths/{boothId}` | 官方管理员更新展位坐标/尺寸/定价 | `200` / `403` |
| Exhibitor | `PATCH /booths/{boothId}/decoration` | 厂商管理员更新授权范围内装修与设备偏移 | `200` / `422` (越界) |
| Package | `POST /packages` | 创建资源包主体 | `201` + `packageId` |
| Package | `POST /packages/{id}/versions` | 创建版本草稿 | `201` + `version` |
| Package | `POST /packages/{id}/upload-sessions` | 获取隔离区预签名上传会话 | `201` + `uploadUrl` |
| Package | `POST /packages/{id}/versions/{v}/complete-upload` | 完成上传并进入隔离检测 | `202` + `taskId` |
| Validation | `POST /packages/{id}/versions/{v}/validate` | 提交 9 阶段自动认证 | `202` + `validationId` |
| Validation | `GET /validations/{validationId}` | 查询结构化认证结果 | `200` + `ValidationResult` |
| Certification | `POST /packages/{id}/versions/{v}/publish` | 人工通过后执行签名与发布冻结 | `202` + `taskId` |
| Installation | `POST /worlds/{worldId}/installations` | 验证授权与依赖后安装指定不可变版本 | `201` + `installationId` |
| Installation | `DELETE /installations/{installationId}` | 卸载实例并回收临时授权 | `204` |
| Capability | `GET /installations/{installationId}/capabilities` | 拉取当前有效能力授权清单 | `200` + `Grant[]` |
| Capability | `POST /capability-invocations` | 通过 Gateway 发起受控能力调用 | `200` / `403` / `429` |
| Capability | `POST /capability-grants` | 创建或更新租户能力授权 | `201` / `200` |
| Communication | `POST /booths/{boothId}/rtc-sessions` | 签发短期 LiveKit Room Token | `201` + `token` |
| Agent | `POST /agents/{agentId}/sessions` | 创建展位 AI 接待会话 | `201` + `sessionId` |
| Leads | `POST /booths/{boothId}/leads` | 记录访客询价/预约商务线索 | `201` + `leadId` |
