# 05. 数据库实体设计、权限边界与安全治理方案

## 1. 存储选型原则

- **主事务库**：PostgreSQL 16+（启用 `PostGIS` 用于二维/三维空间范围查询，启用 `JSONB` 存储可扩展 Manifest 与 Scene 节点元数据）。
- **对象存储**：MinIO / S3（严格区分 `quarantine-bucket` 隔离区与 `registry-bucket` 正式只读发布区）。
- **分析与搜索**：ClickHouse（访客漫游热力、展位停留、Agent 转化漏斗）、OpenSearch（企业与产品全文检索）、Redis（在线状态、会话缓存与速率限制）。
- **金额精度约束**：所有订单、租金与分成金额 **严禁使用浮点数**，必须使用定点整数（最小货币单位“分”）或 `DECIMAL(18, 2)`。

## 2. 核心业务域实体（Exhibition World）

| 表名 | 核心字段 | 约束 / 索引说明 |
| :--- | :--- | :--- |
| `world` | `id`, `name`, `status`, `active_scene_version` | `PK(id)` |
| `exhibition` | `id`, `world_id`, `title`, `start_time`, `end_time`, `status` | `FK(world_id)` |
| `hall` | `id`, `exhibition_id`, `code`, `width`, `height`, `crown_height`, `depth`, `plaza_depth`, `origin_x`, `origin_z`, `enabled` | `UNIQUE(exhibition_id, code)`；支撑双馆合馆折叠 |
| `space_object` | `id`, `hall_id`, `node_id`, `type`, `transform(JSONB)`, `bounds(JSONB)` | `UNIQUE(hall_id, node_id)` |
| `booth` | `id`, `hall_id`, `booth_code`, `zone`, `tier`, `width`, `depth`, `height`, `pos_x`, `pos_z`, `rot_y`, `price_cents` | `UNIQUE(hall_id, booth_code)`；空间 GIST 索引 |
| `booth_allocation` | `id`, `booth_id`, `exhibitor_id`, `status`, `valid_from`, `valid_to` | 防止同展期重复出租 |
| `booth_decoration` | `booth_id`, `template_id`, `config(JSONB)`, `updated_at` | 受展位边界校验约束 |
| `exhibitor` | `id`, `tenant_id`, `company_name`, `industry`, `profile(JSONB)`, `status` | 多租户强制带 `tenant_id` |
| `product` | `id`, `exhibitor_id`, `sku`, `name`, `specs(JSONB)`, `model_asset_id` | `INDEX(exhibitor_id)` |
| `agent` | `id`, `exhibitor_id`, `openness_level`, `config(JSONB)`, `status` | 含自定义规则配置；不得明文存储第三方 LLM Key |
| `agent_knowledge` | `id`, `agent_id`, `doc_id`, `chunk_status`, `updated_at` | 租户向量空间逻辑隔离 |
| `visitor_session` | `id`, `visitor_id`, `world_id`, `started_at`, `ended_at` | 分析表同步至 ClickHouse |
| `booth_visit` | `id`, `visitor_id`, `booth_id`, `duration_sec`, `entered_at` | — |
| `interaction` | `id`, `visitor_id`, `booth_id`, `target_id`, `event_type`, `payload(JSONB)` | — |
| `business_lead` | `id`, `visitor_id`, `exhibitor_id`, `booth_id`, `intent_summary`, `lead_status`, `source` | `INDEX(exhibitor_id, lead_status)` |
| `meeting_record` | `id`, `booth_id`, `rep_name`, `scheduled_at`, `topic`, `notes`, `status` | 支持视频室纪要与日程追踪 |

## 3. 开放生态域实体（Open Ecosystem）

| 表名 | 核心字段 | 约束 / 索引说明 |
| :--- | :--- | :--- |
| `developers` | `id`, `name`, `type`, `kyc_status`, `created_at` | 区分个人与企业开发者 |
| `developer_apps` | `id`, `developer_id`, `app_key_hash`, `scopes`, `status` | 密钥仅存单向哈希 |
| `resource_packages` | `id`, `package_id`, `type`, `owner_id`, `status` | `UNIQUE(package_id)`；`owner_id` 非空 |
| `package_versions` | `id`, `package_id`, `version`, `manifest(JSONB)`, `state`, `published_at` | `UNIQUE(package_id, version)`；发布后不可变 |
| `package_assets` | `id`, `version_id`, `path`, `size_bytes`, `sha256`, `mime_type` | `UNIQUE(version_id, path)`；`INDEX(sha256)` |
| `package_dependencies` | `version_id`, `dependency_package_id`, `version_range` | 防止循环依赖 |
| `validations` | `id`, `version_id`, `validator_version`, `policy_version`, `status`, `result(JSONB)` | 保留每次认证历史记录 |
| `certifications` | `id`, `version_id`, `level`, `status`, `signature_ref`, `key_id`, `issued_at` | 历史证书不可删除 |
| `marketplace_items` | `id`, `version_id`, `category`, `price_cents`, `currency`, `status` | 固定指向不可变版本 |
| `orders` | `id`, `order_no`, `buyer_id`, `amount_cents`, `currency`, `status`, `created_at` | `UNIQUE(order_no)`；支持幂等 |
| `licenses` | `id`, `order_id`, `tenant_id`, `package_id`, `scope`, `expires_at`, `modifiable` | 资源下架不删除已购合法授权 |
| `revenue_shares` | `id`, `order_id`, `creator_amount_cents`, `platform_amount_cents`, `status` | 初始测算：70% 创作者 / 30% 平台 |
| `package_installations` | `id`, `world_id`, `booth_id`, `package_id`, `version_id`, `status` | 版本锁定，升级需显式审批 |
| `capability_grants` | `id`, `tenant_id`, `installation_id`, `capability_id`, `scope`, `expires_at`, `status` | `INDEX(tenant_id, installation_id, capability_id)` |
| `audit_logs` | `id`, `actor_id`, `tenant_id`, `action`, `resource_type`, `resource_id`, `diff(JSONB)`, `created_at` | **追加写入（Append-Only）**，禁止修改/删除 |

## 4. 核心关系概览

```text
Developer ──┬── DeveloperApp
            └── ResourcePackage
                  └── PackageVersion (Immutable once PUBLISHED)
                        ├── PackageAssets (SHA-256)
                        ├── PackageDependencies
                        ├── Validation (9-stage result)
                        ├── Certification (Signature + keyId)
                        └── MarketplaceItem
                              └── Order (Fixed-point cents)
                                    ├── License (Scope & Expiry)
                                    └── RevenueShare (70 / 30)

World ── Hall ── Booth ──┬── BoothAllocation ── Exhibitor ── Agent / Product / Lead
                         └── PackageInstallation (Pinned Version)
                               └── CapabilityGrant (Default Deny)
```

## 5. 安全治理与版权合规原则

1. **隔离优先**：未经认证的 `.prp` 文件永远停留在隔离桶，线上 Runtime 绝对无法直接读取。
2. **多租户强隔离**：所有查询和 Capability 调用均在服务端注入 `tenant_id` 约束，禁止前端透传决定权限。
3. **凭据零暴露**：`.prp` 资源包、浏览器端与 Scene JSON 中严禁出现任何 LLM API Key、LiveKit Secret 或对象存储写密钥；短期令牌由后端签发并快速过期。
4. **版权与下架治理**：
   - 资源包必须记录原创/授权来源、版权持有人、是否允许商用、修改、二次分发及 AI 训练。
   - 建立 **投诉 -> 核查 -> 暂停/下架 -> 申诉 -> 恢复** 闭环。
   - 普通下架禁止新销售但保留已购合法授权；高危安全事件可强制暂停运行并通知受影响租户。
5. **合规隐私**：区分**商务采购线索服务**与**出售访客个人数据**，线索采集必须获得访客明确授权并限定用途。

## 6. 主要技术与业务风险矩阵

| 风险项 | 影响 | 缓解策略 |
| :--- | :--- | :--- |
| 工业 3D 模型过大 | Web 加载慢、帧率骤降 | GLB + Meshopt + KTX2 + LOD0/1/2 + 分区视锥裁剪 |
| 多租户越权修改空间 | 展厅秩序崩溃、展位重叠 | 服务端 RBAC + AABB 碰撞与通道净宽双校验 |
| 第三方包恶意代码 | XSS / 数据泄露 | 禁止任意脚本入包、声明式白名单动作、ZIP 安全校验 |
| 实时视频带宽成本 | SFU 费用失控 | 双向咨询用 LiveKit SFU，大规模直播分流至 RTMP/HLS CDN |
| Agent Token 成本 | 毛利下降 | 多模型路由、高频问答缓存、配额限流与 BYO LLM |
| 双引擎渲染差异 | 跨端表现不一致 | 统一 Scene Schema + 标准 Adapter + 自动化一致性回归 |
