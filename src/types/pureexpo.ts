export type AppRoute = 'world' | 'editor' | 'exhibitor' | 'ecosystem' | 'docs';

export type BoothTier = 'S' | 'M' | 'L' | 'XL' | 'Custom';
export type HallId = 'hall-a' | 'hall-b';
export type EquipmentKind = 'robot-arm' | 'cnc-machine' | 'conveyor-cell' | 'lidar-totem' | 'agv-fleet' | 'twin-island' | 'empty';
export type AllocationStatus = 'Allocated' | 'Reserved' | 'Available';
export type AgentOpenness = 'Level 1' | 'Level 2' | 'Level 3';
export type CertState =
  | 'DRAFT'
  | 'UPLOADED'
  | 'QUARANTINED'
  | 'VALIDATING'
  | 'REVIEW_PENDING'
  | 'APPROVED'
  | 'SIGNED'
  | 'PUBLISHED'
  | 'VALIDATION_FAILED'
  | 'REJECTED'
  | 'SUSPENDED';

export type CertLevel = 'Basic' | 'Verified' | 'Enterprise Ready' | 'Official';

export interface ProductItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  specs: string;
  priceRange: string;
  leadTime: string;
  stockStatus: string;
}

export interface AgentRule {
  id: string;
  trigger: string;
  response: string;
  enabled: boolean;
}

export interface AgentConfig {
  name: string;
  role: string;
  personality: string;
  greeting: string;
  openness: AgentOpenness;
  voiceEnabled: boolean;
  endpointUrl: string;
  handoffThreshold: string;
  customRules?: AgentRule[];
}

export interface BoothData {
  id: string;
  code: string;
  hallId: HallId;
  zone: string;
  tier: BoothTier;
  width: number;   // meters (X)
  depth: number;   // meters (Z)
  height: number;  // meters (Y max clearance)
  posX: number;    // world meters
  posZ: number;    // world meters
  rotY: number;    // degrees around Y axis
  status: AllocationStatus;
  priceAnnual: number; // RMB
  exhibitorId: string;
  companyName: string;
  industry: string;
  tagline: string;
  accentColor: string;
  templateName: string;
  screenHeadline: string;
  equipmentKind: EquipmentKind;
  equipmentOffsetX: number; // exhibitor-editable local offset
  equipmentOffsetZ: number; // exhibitor-editable local offset
  animationActive: boolean;
  installedPackageId: string;
  installedPackageVersion: string;
  onlineSalesRep: string;
  repAvailable: boolean;
  liveStreamTitle: string;
  liveStreamViewers: number;
  permissions: {
    owner: string;
    canMove: boolean;
    canResize: boolean;
    canDecorate: boolean;
  };
  agent: AgentConfig;
  products: ProductItem[];
  capabilitiesGranted: Record<string, boolean>;
}

export interface LeadRecord {
  id: string;
  boothId: string;
  boothCode: string;
  companyName: string;
  visitorName: string;
  visitorOrg: string;
  email: string;
  interest: string;
  source: 'AI Agent' | 'Live Video' | 'Booking Form';
  status: 'New' | 'Qualified' | 'Scheduled';
  createdAt: string;
}

export interface MeetingRecord {
  id: string;
  boothId: string;
  boothCode: string;
  companyName: string;
  repName: string;
  scheduledAt: string;
  topic: string;
  notes: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  path: string;
  message: string;
}

export interface ValidationResult {
  status: 'PASS' | 'WARNING' | 'FAIL';
  validatorVersion: string;
  policyVersion: string;
  issues: ValidationIssue[];
  checkedAt: string;
}

export interface PackageSubmission {
  id: string;
  packageId: string;
  name: string;
  version: string;
  type: string;
  publisher: string;
  sizeMB: number;
  triangles: number;
  state: CertState;
  level: CertLevel;
  updatedAt: string;
  sha256Short: string;
  notes: string;
}

export interface MarketplaceItem {
  id: string;
  packageId: string;
  name: string;
  version: string;
  category: 'Booth' | 'Industrial Model' | 'Environment' | 'Agent' | 'Interaction';
  publisher: string;
  level: CertLevel;
  tierFit: BoothTier | 'Any';
  priceRMB: number;
  licenseType: 'Single Booth' | 'Single Exhibition' | 'Enterprise' | 'Free';
  equipmentKind: EquipmentKind;
  accentColor: string;
  summary: string;
  capabilities: string[];
  installs: number;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
}

export const TIER_PRESETS: Record<Exclude<BoothTier, 'Custom'>, { width: number; depth: number; height: number; price: number }> = {
  S: { width: 3, depth: 3, height: 3.5, price: 3000 },
  M: { width: 6, depth: 6, height: 4.5, price: 8000 },
  L: { width: 9, depth: 9, height: 5.0, price: 18000 },
  XL: { width: 12, depth: 12, height: 6.0, price: 30000 },
};

export interface HallSpec {
  id: HallId;
  name: string;
  subtitle: string;
  width: number;
  depth: number;
  height: number;
  crownHeight: number;
  plazaDepth: number;
  originX: number;
  originZ: number;
  enabled: boolean;
}

export const DEFAULT_HALL_SPECS: Record<HallId, HallSpec> = {
  'hall-a': {
    id: 'hall-a',
    name: 'Hall A',
    subtitle: '智能装备与核心品牌馆 · 140×100m',
    width: 140,
    depth: 100,
    height: 11,
    crownHeight: 18,
    plazaDepth: 56,
    originX: -82,
    originZ: 0,
    enabled: true,
  },
  'hall-b': {
    id: 'hall-b',
    name: 'Hall B',
    subtitle: '工业自动化、机器人与数字软件馆 · 140×100m',
    width: 140,
    depth: 100,
    height: 11,
    crownHeight: 18,
    plazaDepth: 56,
    originX: 82,
    originZ: 0,
    enabled: true,
  },
};

export const HALL_SPECS: Record<HallId, HallSpec> = DEFAULT_HALL_SPECS;

export const CAPABILITY_CATALOG: Array<{
  id: string;
  namespace: string;
  description: string;
  risk: 'Low' | 'Medium' | 'High';
  userConsent: boolean;
}> = [
  { id: 'product.display', namespace: 'product', description: '在标准面板展示授权产品详情与规格参数', risk: 'Low', userConsent: false },
  { id: 'product.configure', namespace: 'product', description: '允许访客切换配色、夹具或配置项', risk: 'Medium', userConsent: false },
  { id: 'video.play', namespace: 'media', description: '播放经审核的企业宣传视频或 HLS 直播流', risk: 'Medium', userConsent: false },
  { id: 'video.call', namespace: 'media', description: '发起展位一对一 LiveKit 实时视频咨询', risk: 'High', userConsent: true },
  { id: 'agent.chat', namespace: 'agent', description: '连接企业专属 AI Agent 进行知识库问答', risk: 'Medium', userConsent: false },
  { id: 'agent.voice', namespace: 'agent', description: '启用实时语音问答与播报（ASR/TTS）', risk: 'High', userConsent: true },
  { id: 'navigation.anchor', namespace: 'navigation', description: '向展厅导览系统注册空间入口锚点', risk: 'Low', userConsent: false },
  { id: 'navigation.route', namespace: 'navigation', description: '生成访客到目标展位的导览路径', risk: 'Low', userConsent: false },
  { id: 'booking.request', namespace: 'booking', description: '提交采购询价、样品申请或会议预约', risk: 'Medium', userConsent: true },
  { id: 'analytics.event', namespace: 'analytics', description: '上报当前展位授权范围内的交互事件', risk: 'Medium', userConsent: false },
];

export const CERT_PIPELINE_STAGES: CertState[] = [
  'DRAFT',
  'UPLOADED',
  'QUARANTINED',
  'VALIDATING',
  'REVIEW_PENDING',
  'APPROVED',
  'SIGNED',
  'PUBLISHED',
];
