import { BoothData, HALL_SPECS, HallId, HallSpec, ValidationIssue, ValidationResult } from '../types/pureexpo';

export function degToQuaternionY(deg: number): [number, number, number, number] {
  const rad = (deg * Math.PI) / 180;
  const half = rad / 2;
  const y = Number(Math.sin(half).toFixed(4));
  const w = Number(Math.cos(half).toFixed(4));
  return [0, y === 0 ? 0 : y, 0, w];
}

export interface SpatialCheckReport {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export function validateHallCampusOverlap(hallSpecs: Record<HallId, HallSpec>): boolean {
  const a = hallSpecs['hall-a'];
  const b = hallSpecs['hall-b'];
  if (!a.enabled || !b.enabled) return false;
  const overlapX = Math.abs(a.originX - b.originX) < (a.width + b.width) / 2;
  const overlapZ = Math.abs(a.originZ - b.originZ) < (a.depth + b.depth) / 2;
  return overlapX && overlapZ;
}

export function validateHallSpatialRules(
  booths: BoothData[],
  hallId: HallId,
  hallOverride?: HallSpec
): SpatialCheckReport {
  const hall = hallOverride ?? HALL_SPECS[hallId];
  const hallBooths = booths.filter((b) => b.hallId === hallId);
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const halfHallW = hall.width / 2 - 1.0; // 1m wall buffer
  const halfHallD = hall.depth / 2 - 1.0;
  const maxOutdoorZ = hall.depth / 2 + hall.plazaDepth - 2.0;

  for (const b of hallBooths) {
    const hw = b.width / 2;
    const hd = b.depth / 2;
    const isOutdoor = b.zone === 'Outdoor Plaza';

    if (isOutdoor) {
      if (
        b.posX - hw < -halfHallW ||
        b.posX + hw > halfHallW ||
        b.posZ - hd < hall.depth / 2 + 4 ||
        b.posZ + hd > maxOutdoorZ
      ) {
        errors.push({
          code: 'BOOTH_OUT_OF_PLAZA_BOUNDS',
          severity: 'error',
          path: `booths.${b.code}`,
          message: `${b.code} 超出南向露天装备广场边界 (z: ${hall.depth / 2 + 4}m – ${maxOutdoorZ}m)。`,
        });
      }
      if (b.height > 16) {
        errors.push({
          code: 'OUTDOOR_HEIGHT_EXCEEDED',
          severity: 'error',
          path: `booths.${b.code}.height`,
          message: `${b.code} 露天限高 ${b.height}m 超过安全上限 (16m)。`,
        });
      }
    } else {
      if (
        b.posX - hw < -halfHallW ||
        b.posX + hw > halfHallW ||
        b.posZ - hd < -halfHallD ||
        b.posZ + hd > halfHallD
      ) {
        errors.push({
          code: 'BOOTH_OUT_OF_HALL_BOUNDS',
          severity: 'error',
          path: `booths.${b.code}`,
          message: `${b.code} 超出 ${hall.name} 室内净空边界 (${hall.width}m × ${hall.depth}m，需留 ≥1m 墙体缓冲)。`,
        });
      }

      if (b.height > hall.height - 1.0) {
        errors.push({
          code: 'BOOTH_HEIGHT_EXCEEDED',
          severity: 'error',
          path: `booths.${b.code}.height`,
          message: `${b.code} 限高 ${b.height}m 超过安全净高 (${hall.height - 1}m)。`,
        });
      }
    }

    // Check exhibitor local equipment offset stays within footprint
    const maxOffsetX = Math.max(0, hw - 1.2);
    const maxOffsetZ = Math.max(0, hd - 1.2);
    if (Math.abs(b.equipmentOffsetX) > maxOffsetX || Math.abs(b.equipmentOffsetZ) > maxOffsetZ) {
      warnings.push({
        code: 'EQUIPMENT_NEAR_BOUNDARY',
        severity: 'warning',
        path: `booths.${b.code}.equipmentOffset`,
        message: `${b.code} 展位内设备偏移 (${b.equipmentOffsetX.toFixed(1)}m, ${b.equipmentOffsetZ.toFixed(1)}m) 接近或越过授权边界。`,
      });
    }
  }

  // Pairwise AABB collision + 4.0m main aisle clearance check
  for (let i = 0; i < hallBooths.length; i++) {
    for (let j = i + 1; j < hallBooths.length; j++) {
      const a = hallBooths[i];
      const b = hallBooths[j];

      const overlapX = Math.abs(a.posX - b.posX) < (a.width + b.width) / 2;
      const overlapZ = Math.abs(a.posZ - b.posZ) < (a.depth + b.depth) / 2;

      if (overlapX && overlapZ) {
        errors.push({
          code: 'BOOTH_COLLISION_DETECTED',
          severity: 'error',
          path: `booths.${a.code}<->${b.code}`,
          message: `展位 ${a.code} 与 ${b.code} 发生空间包围盒重叠冲突。`,
        });
      } else {
        const gapX = Math.abs(a.posX - b.posX) - (a.width + b.width) / 2;
        const gapZ = Math.abs(a.posZ - b.posZ) - (a.depth + b.depth) / 2;
        const minGap = Math.max(gapX, gapZ);
        if (minGap < 3.5) {
          warnings.push({
            code: 'AISLE_CLEARANCE_LOW',
            severity: 'warning',
            path: `aisle.${a.code}-${b.code}`,
            message: `${a.code} 与 ${b.code} 间距 ${minGap.toFixed(1)}m，低于建议次通道净宽 (3.5m)。`,
          });
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function buildSceneSchemaJSON(
  booths: BoothData[],
  hallId: HallId,
  hallOverride?: HallSpec
) {
  const hall = hallOverride ?? HALL_SPECS[hallId];
  const hallBooths = booths.filter((b) => b.hallId === hallId);

  return {
    schemaVersion: '1.0.0',
    sceneId: `pureexpo-${hallId}-2026`,
    coordinateSystem: {
      unit: 'meter',
      handedness: 'right',
      up: '+Y',
      forward: '+Z',
    },
    bounds: {
      min: [-hall.width / 2, 0, -hall.depth / 2],
      max: [hall.width / 2, hall.crownHeight, hall.depth / 2 + hall.plazaDepth],
    },
    nodes: hallBooths.map((b) => ({
      nodeId: b.id,
      name: `${b.code} ${b.companyName}`,
      type: 'group',
      parentId: null,
      transform: {
        position: [Number(b.posX.toFixed(2)), 0, Number(b.posZ.toFixed(2))],
        rotation: degToQuaternionY(b.rotY),
        scale: [1, 1, 1],
      },
      bounds: {
        min: [-b.width / 2, 0, -b.depth / 2],
        max: [b.width / 2, b.height, b.depth / 2],
      },
      permissions: b.permissions,
      tags: ['booth', `tier-${b.tier.toLowerCase()}`, hallId],
      capabilityRefs: Object.entries(b.capabilitiesGranted)
        .filter(([, granted]) => granted)
        .map(([cap]) => cap),
    })),
    anchors: hallBooths.flatMap((b) => [
      { anchorId: `${b.code}-entrance`, kind: 'entrance', nodeId: b.id },
      { anchorId: `${b.code}-agent`, kind: 'agent', nodeId: b.id },
    ]),
    navigation: {
      aisleMinWidth: 4.0,
      waypoints: [
        { id: `${hallId}-entrance`, position: [0, 0, hall.depth / 2 - 2] },
        { id: `${hallId}-atrium`, position: [0, 0, 0] },
      ],
    },
    extensions: {
      'com.pureexpo.adapterHint': {
        primaryTarget: 'babylon@>=1.0.0',
        prototypeActive: 'three@r17x',
        secondaryTarget: 'unity@>=2.0.0',
      },
    },
  };
}

const VALID_TYPES = new Set([
  'asset', 'booth', 'hall', 'environment', 'decoration', 'interaction', 'agent', 'media', 'navigation',
]);

const VALID_CAPABILITIES = new Set([
  'product.display', 'product.configure', 'video.play', 'video.call',
  'agent.chat', 'agent.voice', 'navigation.anchor', 'navigation.route',
  'booking.request', 'analytics.event',
]);

const REQUIRED_FIELDS = [
  'spec', 'specVersion', 'packageId', 'name', 'version',
  'type', 'publisher', 'compatibility', 'entry', 'license',
];

function isSafeRelativePath(p: unknown): boolean {
  if (typeof p !== 'string' || p.length === 0) return false;
  if (p.startsWith('/') || p.includes('\\') || p.includes('..') || /^[A-Za-z]:/.test(p)) return false;
  if (/\.(js|mjs|cjs|exe|dll|so|sh|bat|wasm|cs)$/i.test(p)) return false;
  return true;
}

export function validatePRPManifest(rawJson: string): ValidationResult {
  const issues: ValidationIssue[] = [];
  let parsed: Record<string, unknown>;

  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      status: 'FAIL',
      validatorVersion: '1.0.3',
      policyVersion: '2026.1',
      checkedAt: new Date().toISOString(),
      issues: [
        {
          code: 'JSON_SYNTAX_ERROR',
          severity: 'error',
          path: 'manifest.json',
          message: `JSON 解析失败: ${(err as Error).message}`,
        },
      ],
    };
  }

  for (const field of REQUIRED_FIELDS) {
    if (!(field in parsed) || parsed[field] === undefined || parsed[field] === null) {
      issues.push({
        code: 'REQUIRED_FIELD_MISSING',
        severity: 'error',
        path: `manifest.${field}`,
        message: `缺少必需字段 "${field}"（Draft 2020-12 基线约束）。`,
      });
    }
  }

  if (parsed.spec !== undefined && parsed.spec !== 'PRP') {
    issues.push({
      code: 'INVALID_SPEC_CONST',
      severity: 'error',
      path: 'manifest.spec',
      message: `spec 必须固定为 "PRP"，当前为 "${String(parsed.spec)}"。`,
    });
  }

  if (parsed.specVersion !== undefined && parsed.specVersion !== '1.0.0') {
    issues.push({
      code: 'UNSUPPORTED_SPEC_VERSION',
      severity: 'error',
      path: 'manifest.specVersion',
      message: `当前验证器仅支持 specVersion "1.0.0"。`,
    });
  }

  if (typeof parsed.packageId === 'string' && !/^[a-z0-9]+([.-][a-z0-9]+)+$/.test(parsed.packageId)) {
    issues.push({
      code: 'INVALID_PACKAGE_ID',
      severity: 'error',
      path: 'manifest.packageId',
      message: `packageId 必须为反向域名格式（如 com.example.robot-booth）。`,
    });
  }

  if (typeof parsed.version === 'string' && !/^[0-9]+\.[0-9]+\.[0-9]+/.test(parsed.version)) {
    issues.push({
      code: 'INVALID_SEMVER',
      severity: 'error',
      path: 'manifest.version',
      message: `version 必须符合 SemVer 语义化版本规范（如 1.0.0）。`,
    });
  }

  if (typeof parsed.type === 'string' && !VALID_TYPES.has(parsed.type)) {
    issues.push({
      code: 'INVALID_PACKAGE_TYPE',
      severity: 'error',
      path: 'manifest.type',
      message: `不支持的资源包类型 "${parsed.type}"。`,
    });
  }

  // Entry paths security check
  if (parsed.entry && typeof parsed.entry === 'object') {
    const entry = parsed.entry as Record<string, unknown>;
    for (const [k, v] of Object.entries(entry)) {
      if (!isSafeRelativePath(v)) {
        issues.push({
          code: 'UNSAFE_PATH_OR_EXECUTABLE',
          severity: 'error',
          path: `manifest.entry.${k}`,
          message: `检测到非法路径或禁止的脚本类型 "${String(v)}"（禁止绝对路径、..穿越或可执行脚本）。`,
        });
      }
    }
  }

  // Space bounds check against XL 12x12x6 baseline
  if (parsed.requirements && typeof parsed.requirements === 'object') {
    const req = parsed.requirements as Record<string, unknown>;
    if (req.space && typeof req.space === 'object') {
      const space = req.space as Record<string, number | string>;
      if (space.unit !== 'meter') {
        issues.push({
          code: 'INVALID_UNIT',
          severity: 'error',
          path: 'manifest.requirements.space.unit',
          message: `空间单位必须统一为 "meter"。`,
        });
      }
      if (typeof space.width === 'number' && space.width > 12) {
        issues.push({
          code: 'SPACE_BOUNDS_OVERFLOW',
          severity: 'error',
          path: 'manifest.requirements.space.width',
          message: `展位宽度 ${space.width}m 超出标准最大展位 XL (12m × 12m)，需申请 Custom 豁免。`,
        });
      }
      if (typeof space.depth === 'number' && space.depth > 12) {
        issues.push({
          code: 'SPACE_BOUNDS_OVERFLOW',
          severity: 'error',
          path: 'manifest.requirements.space.depth',
          message: `展位纵深 ${space.depth}m 超出标准最大展位 XL (12m × 12m)。`,
        });
      }
      if (typeof space.height === 'number' && space.height > 6) {
        issues.push({
          code: 'HEIGHT_LIMIT_WARNING',
          severity: 'warning',
          path: 'manifest.requirements.space.height',
          message: `高度 ${space.height}m 超过默认 XL 限高 6m，发布前需经过人工复核。`,
        });
      }
    }
  }

  // Capabilities whitelist check
  if (Array.isArray(parsed.capabilities)) {
    for (const cap of parsed.capabilities) {
      if (typeof cap !== 'string' || !VALID_CAPABILITIES.has(cap)) {
        issues.push({
          code: 'UNKNOWN_CAPABILITY',
          severity: 'error',
          path: 'manifest.capabilities',
          message: `能力 "${String(cap)}" 不在平台官方白名单内，资源包禁止自行声明新能力。`,
        });
      }
    }
  }

  if (!('assets' in parsed)) {
    issues.push({
      code: 'ASSETS_INVENTORY_MISSING',
      severity: 'warning',
      path: 'manifest.assets',
      message: '建议补充 assets 资产清单及 SHA-256 哈希以便加速校验与 CDN 缓存。',
    });
  }

  const hasError = issues.some((i) => i.severity === 'error');
  const hasWarning = issues.some((i) => i.severity === 'warning');

  return {
    status: hasError ? 'FAIL' : hasWarning ? 'WARNING' : 'PASS',
    validatorVersion: '1.0.3',
    policyVersion: '2026.1',
    checkedAt: new Date().toISOString(),
    issues:
      issues.length > 0
        ? issues
        : [
            {
              code: 'ALL_CHECKS_PASSED',
              severity: 'info',
              path: 'manifest.json',
              message: 'Manifest 符合 Draft 2020-12 规范、安全路径规则与能力白名单。',
            },
          ],
  };
}

export function generateSimulatedAgentReply(booth: BoothData, userMessage: string): string {
  const q = userMessage.toLowerCase();
  const primary = booth.products[0];

  if (q.includes('价格') || q.includes('报价') || q.includes('多少钱') || q.includes('price')) {
    const list = booth.products.map((p) => `• ${p.name}（${p.sku}）：参考区间 ${p.priceRange}，交期 ${p.leadTime}`).join('\n');
    return `关于价格区间，${booth.companyName} 目前公开参考如下：\n${list}\n\n如需正式含税阶梯报价单，您可以告诉我预计采购数量，或直接提交线索表单安排「${booth.onlineSalesRep}」对接。`;
  }

  if (q.includes('交期') || q.includes('库存') || q.includes('现货') || q.includes('stock') || q.includes('发货')) {
    const list = booth.products.map((p) => `• ${p.sku}：${p.stockStatus}，标准交期 ${p.leadTime}`).join('\n');
    return `当前库存与交付周期：\n${list}\n\n若涉及定制夹具或软件私有化联调，建议在人工咨询中进一步确认排期。`;
  }

  if (q.includes('人工') || q.includes('视频') || q.includes('销售') || q.includes('联系') || q.includes('电话')) {
    return booth.repAvailable
      ? `「${booth.onlineSalesRep}」当前在线。您可以切换到右侧“视频与直播”标签页直接发起 LiveKit 实时咨询，或留下您的联系方式。`
      : `「${booth.onlineSalesRep}」当前暂时离线。您可以在右侧“视频与直播”标签页或下方预约表单留下邮箱与需求，系统将自动创建优先级线索。`;
  }

  if (q.includes('参数') || q.includes('负载') || q.includes('规格') || q.includes('精度') || q.includes('转速') || q.includes('性能')) {
    const list = booth.products.map((p) => `• ${p.name}（${p.sku}）：${p.specs}`).join('\n');
    return `${booth.companyName} 核心产品规格如下：\n${list}\n\n您希望重点对比哪一款型号的工况适配性？`;
  }

  return `感谢咨询 ${booth.companyName}！我们的核心展品是「${primary?.name ?? booth.screenHeadline}」（${primary?.specs ?? booth.tagline}）。\n\n您可以直接询问：产品规格参数、参考价格区间、现货交期，或要求转接人工销售顾问。`;
}
