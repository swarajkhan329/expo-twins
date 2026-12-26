# 02. 官方空间管理与统一 Scene Schema 规范

## 1. 空间层级结构

PureExpo 采用映射真实工业会展中心的空间层级模型，所有父子关系与坐标边界均由平台官方定义。当前原型支持 **双馆合馆折叠（Multi-Hall Campus）** 与 **场馆参数实时编辑（`HallSpec`）**：

```text
Exhibition World (数字展览世界)
└── Exhibition Center Park Campus (1320m × 1320m 公园草坪 + 双环远山 + 动态云层天空)
    ├── Hall A (智能装备与核心品牌馆, 默认 140m × 100m, 侧墙 11m / 拱顶 18m, origin: -82, 0)
    │   ├── Main Entrance (南向幕墙主入口、雨棚与迎宾旗杆)
    │   ├── Reception Area (官方总服务台)
    │   ├── Public Aisle (主通道，净宽 ≥ 4.0m；次通道建议 ≥ 3.5m)
    │   ├── Standard Booth Area (S/M 标准展位区，支持“招商中”占位与一键扩建排)
    │   ├── Premium Booth Area (L/XL 旗舰大岛区，支持相邻展位合并)
    │   ├── Conference Area & Business Meeting Area (发布与洽谈区)
    │   └── Outdoor Heavy Equipment Plaza (南向露天重型装备广场, 默认进深 56m, 含双镜面水景)
    ├── Hall B (工业自动化、机器人与数字软件馆, 默认 140m × 100m, 侧墙 11m / 拱顶 18m, origin: +82, 0)
    │   ├── Industrial Machinery / Automation & Robotics / Industrial Software
    │   └── Outdoor Heavy Equipment Plaza (南向露天重型装备广场, 默认进深 56m)
    ├── Glazed Connecting Concourse (合馆模式下自动生成的双馆玻璃连廊)
    └── Surrounding Landscape (近景丘陵林带 275–405m + 远景雪线阿尔卑斯山脊 365–555m)
```

### 1.1 可编辑场馆参数（`HallSpec`）

官方管理员可在 **World Editor → 场馆编辑器** 中动态调整每座展馆的以下参数：

| 字段 | 默认值 | 可调范围 | 说明 |
| :--- | :--- | :--- | :--- |
| `width`（跨度 X） | `140m` | `80m – 200m`（步长 4m） | 室内展厅东西向总宽 |
| `depth`（进深 Z） | `100m` | `60m – 160m`（步长 4m） | 室内展厅南北向总深 |
| `height`（侧墙高） | `11m` | `8m – 16m`（步长 1m） | 侧墙檐口高度，室内展位限高基准为 `height - 1.0m` |
| `crownHeight`（拱顶高） | `18m` | `max(12, height+2) – 28m` | 拱形桁架屋顶最高点，同时作为 `scene.json` `bounds.max[1]` |
| `plazaDepth`（南向广场） | `56m` | `24m – 92m`（步长 4m） | 南侧露天花岗岩重型设备广场进深 |
| `originX` / `originZ` | `Hall A: (-82, 0)` / `Hall B: (+82, 0)` | `-160m – +160m`（步长 2m） | 合馆模式下的园区世界坐标偏移，支持“并排合拢 / 前后串联 / 重置默认” |
| `enabled` | `true` | `true / false` | 合馆模式下控制单个场馆是否显示与纳入统计 |

## 2. 统一三维坐标系基准

| 属性 | 标准规范 | 说明 |
| :--- | :--- | :--- |
| 长度单位 | 米 (`meter`) | 所有场景尺寸、高度、碰撞体与展位面积均按 1:1 真实米制 |
| 坐标系 | 右手坐标系 (`right`) | 兼容 glTF 2.0 / Three.js；Babylon.js 与 Unity 通过 Adapter 转换 |
| 上方向 | `+Y` | 地面基准面为 `Y = 0` |
| 前方向 | `+Z` | 展位主入口默认朝向局部 `+Z`（南向迎宾广场位于 `+Z` 侧） |
| 旋转存储 | 归一化四元数 `[x, y, z, w]` | 禁止使用未指定顺序的欧拉角作为规范存储 |
| 缩放 | 无量纲三元组 `[sx, sy, sz]` | 展位根节点强制 `[1, 1, 1]`，禁止非等比变形缩放 |
| 原点 | 展馆固定基准点 / 展位底面中心 | 单馆模式下居中 `(0, 0)`；合馆模式下按 `originX / originZ` 偏移 |

## 3. 展位尺寸等级与平台设计参数

| 等级 | 宽 × 深 | 面积 | 默认净高 | 典型用途 |
| :--- | :--- | :--- | :--- | :--- |
| **S** | `3m × 3m` | `9 m²` | `3.5m` | 小型供应商、传感器、标准部件 |
| **M** | `6m × 6m` | `36 m²` | `4.5m` | 普通工业企业、自动化工作站 |
| **L** | `9m × 9m` | `81 m²` | `5.0m` | 品牌厂商、数控机床与移动机器人 |
| **XL** | `12m × 12m` | `144 m²` | `6.0m` | 大型设备厂商、多轴工业机器人产线 |
| **Custom** | 官方审批 | 定制 | 室内 `≤ height - 1m` / 露天 `≤ 16m` | 特殊重型工业设备、合并特装岛型展位 |

### 3.1 展位与场馆空间约束规则（编辑器与校验器双校验）

1. **室内边界包含规则**（`BOOTH_OUT_OF_HALL_BOUNDS`）：室内展位世界包围盒必须完全落在所属展馆净空边界之内（留出 ≥ `1.0m` 墙体缓冲）。
2. **南向露天广场边界规则**（`BOOTH_OUT_OF_PLAZA_BOUNDS`）：`zone === 'Outdoor Plaza'` 的重型装备展位须位于 `z ∈ [depth/2 + 4, depth/2 + plazaDepth - 2]` 且满足东西向 `1.0m` 缓冲。
3. **展位防重叠规则**（`BOOTH_COLLISION_DETECTED`）：同一展馆内任意两个展位在 `XZ` 平面不得发生包围盒相交。
4. **双馆建筑防重叠规则**（`validateHallCampusOverlap`）：合馆模式下检查已启用的 Hall A 与 Hall B 室内建筑包围盒是否相交，冲突时在场馆编辑器与校验栏实时告警。
5. **通道净宽规则**（`AISLE_CLEARANCE_LOW`）：主通道设计净宽 ≥ `4.0m`；相邻展位间距低于 `3.5m` 时输出 `WARNING`。
6. **限高规则**（`BOOTH_HEIGHT_EXCEEDED` / `OUTDOOR_HEIGHT_EXCEEDED`）：室内展位限高不超过 `hall.height - 1.0m`（默认 `10m`），露天广场重型装备展位安全上限为 `16m`。
7. **设备局部偏移告警**（`EQUIPMENT_NEAR_BOUNDARY`）：厂商调整 `equipmentOffsetX / Z` 接近或越出 `halfSize - 1.2m` 授权范围时触发告警。
8. **占位招商与扩建合并规则**：未分配展位（`Available` / `Reserved`）以半透明地台、虚线边框与招商立牌呈现，支持访客端在线预约锁定、编辑器一键扩建整排及相邻展位合并为 `Custom` 大岛。
9. **锚点完备规则**：每个可运营展位必须声明 `entrance`（入口方向）、`agent`（AI 接待员站立点），并可扩展 `media` 与 `product` 展示锚点。
10. **异常豁免机制**：特装悬挑或跨层结构必须通过显式 `policy exception` 记录并由人工审核放行。

## 4. 官方与厂商的权限边界（RBAC）

此规则必须在**数据库层、API 鉴权层和编辑器 UI 层**三重强制实施：

| 角色 | 允许操作 | 明确禁止 |
| :--- | :--- | :--- |
| **Platform Administrator（官方管理员）** | 创建世界/展馆/楼层、定义展位坐标与尺寸、设置通道与公共设施、分配/定价/锁定展位、审批装修方案与认证包、控制展会开放时间 | — |
| **Exhibitor Administrator（厂商管理员）** | 在授权展位内上传 Logo 与品牌素材、选择官方模板、调整展位内部设备局部坐标（受边界约束）、配置显示屏/资料/直播/Agent、查看本企业访客与线索 | 严禁修改 `position`、`rotation`、`dimensions`、`boothCode`、展位外墙边界或访问其他租户数据 |
| **Visitor（访客）** | 进入开放展馆、浏览展位与设备、触发声明式交互、与 AI Agent 对话、请求人工视频接待、收藏产品、提交询价/预约 | 严禁修改任何空间、模型或配置 |

## 5. Scene Schema v1.0 核心结构

完整的 JSON Schema Draft 2020-12 定义见 `docs/schemas/scene.schema.json`。

### 5.1 根节点字段
- `schemaVersion`：如 `"1.0.0"`（与 PRP `specVersion` 独立演进）。
- `sceneId`：场景唯一标识。
- `coordinateSystem`：`{ unit: "meter", handedness: "right", up: "+Y", forward: "+Z" }`。
- `bounds`：`{ min: [x, y, z], max: [x, y, z] }`。
- `nodes`：场景树节点数组，每个节点拥有稳定 `nodeId`、`parentId`、`transform`（`position` / `rotation` 四元数 / `scale`）、可选 `assetRef`、`bounds`、`collider`、`tags`、`capabilityRefs`。
- `materials`：标准材质定义或包内资产引用。
- `anchors`：具名空间锚点（`entrance` / `agent` / `media` / `product` / `navigation`）。
- `navigation`：导览路径点与 NavMesh 引用。
- `extensions`：带命名空间的扩展对象（如 `com.pureexpo.materialProfile`）；标记为 `required` 的未知扩展必须被 Runtime 拒绝加载。

### 5.2 合法性校验清单
- 所有 `parentId` 必须指向存在的 `nodeId`，且严禁出现父子循环引用。
- 所有 `nodeId` 在同一场景内全局唯一。
- 严禁出现 `NaN`、`Infinity`、非有限数值或零长度四元数（校验 `|len(q) - 1| < 1e-3`）。
- `assetRef` 只能指向包内相对路径（禁止 `../`、绝对路径或未经授权的外部 URL）。

## 6. 双引擎 Adapter 转换规范

| 引擎特性 | Scene Schema 规范 | Babylon.js Adapter | Unity3D Adapter |
| :--- | :--- | :--- | :--- |
| 坐标手性 | 右手系 (RH), +Z forward | 默认左手系 (LH)，需通过 `root.scaling.z = -1` 或 `rightHandedSystem = true` 映射 | 左手系 (LH)，通过 Z 轴反转矩阵与四元数分量 `( -x, -y, z, w )` 等效转换 |
| 几何资源 | GLB / gITF 2.0 | `@babylonjs/loaders` 原生加载 | `glTFast` 或 `UnityGLTF` 导入 |
| 材质模型 | PBR Metallic-Roughness | `PBRMaterial` | URP/HDRP Lit Shader 映射 |
| 碰撞体 | `box` / `sphere` / `capsule` / `mesh` | Babylon Physics / Picking | Unity Collider 组件 |
| 专属扩展 | 仅允许在 `extensions` 下声明 | 可选读取 | 可选读取，不得作为基础场景加载前提 |
