# 03. PRP 开放资源包、Creator Kit 与认证协议规范

## 1. PRP 资源包定义与容器约束

**PRP（PureExpo Resource Package）** 是 PureExpo Open Ecosystem 的标准内容分发与安装单位。

- **容器格式**：标准 `ZIP` 归档，扩展名为 **`.prp`**，包内文件名使用 `UTF-8` 编码。
- **核心定位**：内容数据容器（模型、材质、场景描述、声明式交互、Agent 配置），**严禁作为任意代码执行容器**。
- **支持类型（9 种）**：`asset`、`booth`、`hall`、`environment`、`decoration`、`interaction`、`agent`、`media`、`navigation`。

### 1.1 目录规范
```text
Industrial-Robot-Booth.prp
├── manifest.json                 # [必须] 身份、版本、类型、兼容性、入口与能力声明
├── checksums.sha256              # [必须] 包内文件原始字节 SHA-256 清单（不对自身哈希）
├── signature.json                # [正式发布必须] 平台 KMS 签发的不可变发布签名
├── preview/
│   ├── thumbnail.webp            # [建议] 市场缩略图
│   └── preview.png               # [可选]
├── scene/
│   └── scene.json                # [场景型必须] 引擎无关 Scene Schema
├── models/
│   └── robot.glb                 # [可选] glTF 2.0 / GLB 资产
├── materials/textures/           # [可选] KTX2 / PNG / JPEG
├── animations/                   # [可选] glTF 动画片段
├── interactions/
│   └── interactions.json         # [可选] 白名单声明式交互
├── navigation/                   # [可选] 导览路径与锚点
├── agent/
│   └── agent-config.json         # [可选] Agent 身份与知识库引用（不含密钥）
└── documentation/README.md       # [建议] 使用说明与限制
```

### 1.2 容器安全约束（MUST）
1. 路径分隔符统一使用 `/`，禁止绝对路径（如 `/etc/...` 或 `C:\...`）、禁止 `..` 路径穿越（Zip Slip）。
2. 禁止符号链接（Symlink）、重复路径、大小写冲突路径以及包外本地路径引用。
3. 解压前必须检查压缩后大小、解压后总大小、文件数量、单文件大小与压缩比（防 ZIP 炸弹）。
4. 禁止携带 `.js`、`.mjs`、`.exe`、`.dll`、`.so`、`.sh`、`.bat`、`.wasm`、`.cs` 等可执行脚本或二进制。
5. 正式发布包必须由平台重新计算哈希并签名，**上传区（Quarantine）与发布区（Registry/CDN）严格分离**。

## 2. Manifest 规范（Draft 2020-12）

完整 Schema 见 `docs/schemas/prp-manifest.schema.json`。核心校验约束：
- `spec`：固定为 `"PRP"`；`specVersion`：当前 `"1.0.0"`。
- `packageId`：反向域名风格（`^[a-z0-9]+([.-][a-z0-9]+)+$`），发布后不可变更。
- `version`：严格语义化版本（`SemVer`），正式发布版本不可原地覆盖。
- `compatibility`：声明支持的 `pureExpo` 与各 `runtimes`（如 `babylon`、`unity`）版本范围。
- `requirements.space`：声明资源所需空间（`unit: "meter"`, `width`, `depth`, `height`）与 `performanceProfile`。
- `capabilities`：仅可声明平台已注册白名单能力（`namespace.action`）。
- `license`：明确授权类型（`free` / `commercial` / `enterprise`）、`modifiable` 与 `redistributable`。

## 3. PureExpo Creator Kit V1.0

### 3.1 工具链
`Blender / CAD -> GLB/gITF 2.0 导出 -> Creator Kit 优化与校验 -> PRP 打包 -> Developer Portal 上传 -> 认证与签名 -> Marketplace 发布`

### 3.2 核心 SDK 接口（TypeScript）
```ts
export type PRPType =
  | 'asset' | 'booth' | 'hall' | 'environment'
  | 'decoration' | 'interaction' | 'agent' | 'media' | 'navigation';

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  path?: string;
  message: string;
}

export interface ValidationResult {
  status: 'PASS' | 'WARNING' | 'FAIL';
  issues: ValidationIssue[];
}

export interface PRPValidator {
  validateManifest(pkg: PRPPackage): ValidationResult;
  validateScene(pkg: PRPPackage): ValidationResult;
  validateAssets(pkg: PRPPackage): ValidationResult;
  validateBounds(pkg: PRPPackage): ValidationResult;
}
```

### 3.3 CLI 标准命令与退出码
| 命令 | 职责 | 退出码 |
| :--- | :--- | :--- |
| `pureexpo init` | 初始化资源工程骨架与 `manifest.json` | `0` / 非 `0` |
| `pureexpo validate ./dir` | 执行本地 Schema、路径、尺寸、哈希与性能校验 | `0`=PASS, `1`=WARNING, `2`=FAIL |
| `pureexpo optimize ./dir` | 调用 Meshopt 减面与 KTX2 贴图压缩，生成 LOD | `0` / 非 `0` |
| `pureexpo preview ./dir` | 启动本地 Web 3D 预览器并显示边界框与锚点 | `0` / 非 `0` |
| `pureexpo build ./dir` | 按确定性规则排序文件、生成 `checksums.sha256` 并输出 `.prp` | `0` / 非 `0` |
| `pureexpo upload ./pkg.prp` | 上传至隔离存储区并触发异步认证流水线 | `0` / 非 `0` |
| `pureexpo status <package-id>` | 查询认证进度、签名状态与审核意见 | `0` / 非 `0` |

## 4. 工业 3D 资产优化与 LOD 基线

- **几何与贴图**：原始 CAD（STEP / SolidWorks / FBX）须经过几何清理、减面、UV 重建与材质烘焙后导出 `GLB/gITF 2.0`，纹理优先 `KTX2`。
- **三级 LOD 策略**：
  - `LOD0`：近距离高精度展示（< 10m）
  - `LOD1`：常规漫游展示（10m – 28m）
  - `LOD2`：远距离低面数轮廓（> 28m）
- **分级性能 Profile**：按资源类型（`asset` / `booth` / `hall`）与设备档位制定面数、Draw Call、贴图显存预算（例如 `industrial-medium` 建议单展位面数 ≤ 120K 三角面，贴图估算显存 ≤ 128MB），超标时输出 `WARNING`（如 `TEXTURE_BUDGET_WARNING`）或阻断发布。

## 5. 认证状态机与 9 阶段审核流水线

### 5.1 状态机流转
```text
DRAFT ──► UPLOADED ──► QUARANTINED ──► VALIDATING ──► REVIEW_PENDING ──► APPROVED ──► SIGNED ──► PUBLISHED
                                           │                 │
                                           ▼                 ▼
                                   VALIDATION_FAILED      REJECTED
已发布异常状态：SUSPENDED（安全暂停）/ DEPRECATED（弃用但保留已购授权）
```

每次状态变更必须记录：**操作者 ID、时间戳、原因说明、规则版本（`policyVersion`）与证据快照**。

### 5.2 九阶段检测流水线
1. **接收检查**：身份鉴权、租户配额、包体积上限与扩展名核验。
2. **容器安全检查**：ZIP 路径穿越、符号链接、重复路径、压缩比与解压上限。
3. **Manifest 校验**：Draft 2020-12 Schema、SemVer、入口存在性与能力白名单。
4. **资产完整性检查**：`checksums.sha256` 逐文件比对、GLB/贴图/Scene JSON 语法合法性。
5. **几何与空间校验**：包围盒越界、展位锚点缺失、碰撞体与通行区冲突检测。
6. **性能画像检查**：三角面数、贴图估算显存、LOD 层级与加载预算评估。
7. **安全扫描**：恶意脚本、可疑外链、异常文件头检查。
8. **人工复核（按认证等级）**：版权证明、商标合规、误导性宣传、特装豁免复核。
9. **签名发布与版本冻结**：KMS 私钥签发发布签名（支持 `keyId` 轮换），写入不可变 Registry 并推送 CDN。

### 5.3 认证等级
- **Basic**：自动校验全部通过（无 FAIL）。
- **Verified**：自动校验通过 + 平台人工审核通过。
- **Enterprise Ready**：完成企业级多设备/高并发专项验证。
- **Official**：平台官方出品基础资源库。
