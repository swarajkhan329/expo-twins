import { useCallback, useEffect, useState } from 'react';
import {
  AppRoute,
  AuditEntry,
  BoothData,
  CertState,
  DEFAULT_HALL_SPECS,
  HallId,
  HallSpec,
  LeadRecord,
  MarketplaceItem,
  MeetingRecord,
  PackageSubmission,
  TIER_PRESETS,
} from './types/pureexpo';
import {
  INITIAL_AUDITS,
  INITIAL_BOOTHS,
  INITIAL_LEADS,
  INITIAL_SUBMISSIONS,
  MARKETPLACE_ITEMS,
} from './data/seedData';
import { buildSceneSchemaJSON } from './utils/validators';
import { WorldVisitorView } from './components/WorldVisitorView';
import { LeaseReservationPayload } from './components/LeaseReservationModal';
import { WorldEditorView } from './components/WorldEditorView';
import { ExhibitorPortalView } from './components/ExhibitorPortalView';
import { EcosystemView } from './components/EcosystemView';
import { DocsViewer } from './components/DocsViewer';
import { LanguageProvider, useLang } from './i18n/LanguageContext';

const STORAGE_KEY = 'pureexpo_v4_multihall_campus_state';
const MAX_HISTORY = 40;

interface PersistedState {
  booths: BoothData[];
  hallSpecs?: Record<HallId, HallSpec>;
  multiHallMode?: boolean;
  leads: LeadRecord[];
  submissions: PackageSubmission[];
  audits: AuditEntry[];
  favoriteBoothIds?: string[];
  favoriteProductKeys?: string[];
  meetings?: MeetingRecord[];
}

function loadPersisted(): PersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.booths) && parsed.booths.length > 0) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function AppShell() {
  const { lang, toggleLang, t } = useLang();
  const saved = loadPersisted();
  const [route, setRoute] = useState<AppRoute>('world');
  const [activeHall, setActiveHall] = useState<HallId>('hall-a');
  const [selectedBoothId, setSelectedBoothId] = useState<string | null>(null);

  const [booths, setBooths] = useState<BoothData[]>(saved?.booths ?? INITIAL_BOOTHS);
  const [hallSpecs, setHallSpecs] = useState<Record<HallId, HallSpec>>(
    saved?.hallSpecs ?? DEFAULT_HALL_SPECS
  );
  const [multiHallMode, setMultiHallMode] = useState<boolean>(saved?.multiHallMode ?? false);
  const [historyPast, setHistoryPast] = useState<BoothData[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<BoothData[][]>([]);

  const [leads, setLeads] = useState<LeadRecord[]>(saved?.leads ?? INITIAL_LEADS);
  const [submissions, setSubmissions] = useState<PackageSubmission[]>(
    saved?.submissions ?? INITIAL_SUBMISSIONS
  );
  const [audits, setAudits] = useState<AuditEntry[]>(saved?.audits ?? INITIAL_AUDITS);
  const [favoriteBoothIds, setFavoriteBoothIds] = useState<string[]>(saved?.favoriteBoothIds ?? ['booth-a101']);
  const [favoriteProductKeys, setFavoriteProductKeys] = useState<string[]>(saved?.favoriteProductKeys ?? []);
  const [meetings, setMeetings] = useState<MeetingRecord[]>(
    saved?.meetings ?? [
      {
        id: 'mtg-seed-1',
        boothId: 'booth-a101',
        boothCode: 'A-101',
        companyName: 'Nexus Robotics',
        repName: '陈伟 · 华东区技术顾问',
        scheduledAt: '2026-12-22 10:30',
        topic: 'NX-R50 焊接工作站节拍与交付周期确认',
        notes: '',
        status: 'Scheduled',
      },
    ]
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          booths,
          hallSpecs,
          multiHallMode,
          leads,
          submissions,
          audits,
          favoriteBoothIds,
          favoriteProductKeys,
          meetings,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [booths, hallSpecs, multiHallMode, leads, submissions, audits, favoriteBoothIds, favoriteProductKeys, meetings]);

  const handleUpdateHallSpec = (hallId: HallId, patch: Partial<HallSpec>) => {
    setHallSpecs((prev) => ({
      ...prev,
      [hallId]: { ...prev[hallId], ...patch },
    }));
  };

  const handleToggleMultiHall = (enabled?: boolean) => {
    setMultiHallMode((prev) => (typeof enabled === 'boolean' ? enabled : !prev));
  };

  const handleArrangeHalls = (mode: 'side-by-side' | 'stacked' | 'reset') => {
    if (mode === 'reset') {
      setHallSpecs(DEFAULT_HALL_SPECS);
      return;
    }
    setMultiHallMode(true);
    setHallSpecs((prev) => {
      const a = prev['hall-a'];
      const b = prev['hall-b'];
      if (mode === 'side-by-side') {
        const gap = 22;
        const total = a.width + gap + b.width;
        return {
          'hall-a': { ...a, enabled: true, originX: Math.round(-total / 2 + a.width / 2), originZ: 0 },
          'hall-b': { ...b, enabled: true, originX: Math.round(total / 2 - b.width / 2), originZ: 0 },
        };
      }
      const gap = 24;
      const zShift = Math.round((a.depth + gap + b.depth) / 4);
      return {
        'hall-a': { ...a, enabled: true, originX: 0, originZ: -zShift },
        'hall-b': { ...b, enabled: true, originX: 0, originZ: zShift },
      };
    });
  };

  const pushHistorySnapshot = useCallback(() => {
    setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), booths]);
    setHistoryFuture([]);
  }, [booths]);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((fut) => [booths, ...fut.slice(0, MAX_HISTORY - 1)]);
      setBooths(previous);
      return past.slice(0, -1);
    });
  }, [booths]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setHistoryPast((past) => [...past.slice(-(MAX_HISTORY - 1)), booths]);
      setBooths(next);
      return fut.slice(1);
    });
  }, [booths]);

  const nowStamp = () => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleUpdateBooth = (id: string, patch: Partial<BoothData>, skipHistory = false) => {
    if (!skipHistory) {
      setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), booths]);
      setHistoryFuture([]);
    }
    setBooths((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const handleToggleAnimation = (boothId: string) => {
    setBooths((prev) =>
      prev.map((b) => (b.id === boothId ? { ...b, animationActive: !b.animationActive } : b))
    );
  };

  const handleAddBooth = (hallId: HallId) => {
    pushHistorySnapshot();
    const count = booths.filter((b) => b.hallId === hallId).length + 1;
    const prefix = hallId === 'hall-a' ? 'A' : 'B';
    const newCode = `${prefix}-${100 + count}`;
    const newBooth: BoothData = {
      id: `booth-${Date.now()}`,
      code: newCode,
      hallId,
      zone: 'Standard Booth Area',
      tier: 'M',
      width: 6,
      depth: 6,
      height: 4.5,
      posX: 0,
      posZ: 9.5,
      rotY: 180,
      status: 'Available',
      priceAnnual: 8000,
      exhibitorId: `tenant_${newCode.toLowerCase()}`,
      companyName: '待招商标准展位',
      industry: '工业装备',
      tagline: '官方预置 6m × 6m 标准展位',
      accentColor: '#334155',
      templateName: 'M Standard Shell',
      screenHeadline: `${newCode} 展位可租赁`,
      equipmentKind: 'empty',
      equipmentOffsetX: 0,
      equipmentOffsetZ: 0,
      animationActive: false,
      installedPackageId: 'com.pureexpo.shell-m',
      installedPackageVersion: '1.0.0',
      onlineSalesRep: '平台招商专员',
      repAvailable: false,
      liveStreamTitle: '暂无直播排期',
      liveStreamViewers: 0,
      permissions: { owner: 'platform_official', canMove: false, canResize: false, canDecorate: true },
      agent: {
        name: '官方展位助手',
        role: '招商咨询',
        personality: '专业简洁',
        greeting: '此标准展位开放租赁，支持安装已认证的 PRP 资源包。',
        openness: 'Level 1',
        voiceEnabled: false,
        endpointUrl: '',
        handoffThreshold: '需要合同条款时转官方',
      },
      products: [
        {
          id: `p-${Date.now()}`,
          sku: 'STD-M-01',
          name: 'M 级标准展位使用权',
          category: 'Booth Allocation',
          specs: '6m × 6m × 4.5m · 含标准 AI 接待',
          priceRange: '¥8,000 – ¥12,000',
          leadTime: '即时开通',
          stockStatus: '可分配',
        },
      ],
      capabilitiesGranted: {
        'product.display': true,
        'product.configure': false,
        'video.play': false,
        'video.call': false,
        'agent.chat': true,
        'agent.voice': false,
        'navigation.anchor': true,
        'navigation.route': false,
        'booking.request': true,
        'analytics.event': true,
      },
    };
    setBooths((prev) => [...prev, newBooth]);
  };

  const makePlaceholder = (
    hallId: HallId,
    code: string,
    tier: 'S' | 'M' | 'L' | 'XL',
    posX: number,
    posZ: number,
    rotY = 0
  ): BoothData => {
    const p = TIER_PRESETS[tier];
    return {
      id: `booth-ph-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      code,
      hallId,
      zone: 'Expansion Placeholder Zone',
      tier,
      width: p.width,
      depth: p.depth,
      height: p.height,
      posX,
      posZ,
      rotY,
      status: 'Available',
      priceAnnual: p.price,
      exhibitorId: `open_${code.toLowerCase()}`,
      companyName: '招商中 · 预留占位',
      industry: '待入驻企业',
      tagline: `官方扩建 ${p.width}m × ${p.depth}m 招商占位`,
      accentColor: '#1D4ED8',
      templateName: `${tier} Open Slot`,
      screenHeadline: `${code} 招商中`,
      equipmentKind: 'empty',
      equipmentOffsetX: 0,
      equipmentOffsetZ: 0,
      animationActive: false,
      installedPackageId: 'com.pureexpo.placeholder',
      installedPackageVersion: '1.0.0',
      onlineSalesRep: '平台招商顾问',
      repAvailable: true,
      liveStreamTitle: '暂无直播排期',
      liveStreamViewers: 0,
      permissions: { owner: 'platform_official', canMove: false, canResize: false, canDecorate: true },
      agent: {
        name: '官方招商顾问',
        role: '展位租赁咨询',
        personality: '专业高效',
        greeting: `展位 ${code}（${p.width}×${p.depth}m）目前开放招商，年租 ¥${p.price.toLocaleString()}，支持在线预约占位与扩建合并。`,
        openness: 'Level 1',
        voiceEnabled: false,
        endpointUrl: '',
        handoffThreshold: '需要合同报价时转官方招商专员',
      },
      products: [
        {
          id: `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          sku: `SLOT-${tier}-${code}`,
          name: `${tier} 级招商展位 (${p.width}×${p.depth}m)`,
          category: 'Booth Leasing',
          specs: `${p.width * p.depth}㎡ · 限高 ${p.height}m · 含 AI 接待与 3D 装修模板`,
          priceRange: `¥${p.price.toLocaleString()}/年`,
          leadTime: '即时锁位',
          stockStatus: '招商中',
        },
      ],
      capabilitiesGranted: {
        'product.display': true,
        'product.configure': false,
        'video.play': false,
        'video.call': false,
        'agent.chat': true,
        'agent.voice': false,
        'navigation.anchor': true,
        'navigation.route': true,
        'booking.request': true,
        'analytics.event': true,
      },
    };
  };

  const isAreaClear = (hallBooths: BoothData[], cx: number, cz: number, w: number, d: number, gap = 2.0) => {
    for (const b of hallBooths) {
      const overlapX = Math.abs(cx - b.posX) < (w + b.width) / 2 + gap;
      const overlapZ = Math.abs(cz - b.posZ) < (d + b.depth) / 2 + gap;
      if (overlapX && overlapZ) return false;
    }
    return true;
  };

  const handleAddPlaceholderSlot = (hallId: HallId, tier: 'S' | 'M' | 'L' | 'XL') => {
    pushHistorySnapshot();
    const p = TIER_PRESETS[tier];
    const hallBooths = booths.filter((b) => b.hallId === hallId);
    const prefix = hallId === 'hall-a' ? 'A' : 'B';
    const code = `${prefix}-${500 + hallBooths.length + 1}`;
    const xs = [-41, -30, -14, 14, 30, 41, -6, 6];
    const zs = [-26, -22, -11, 11, 22, 26];
    let placedX = 0;
    let placedZ = 22;
    outer: for (const z of zs) {
      for (const x of xs) {
        if (Math.abs(x) < p.width / 2 + 3.2 && Math.abs(z) < 28) continue;
        if (Math.abs(z) < p.depth / 2 + 3.2) continue;
        if (Math.abs(x) > 48 - p.width / 2 || Math.abs(z) > 34 - p.depth / 2) continue;
        if (isAreaClear(hallBooths, x, z, p.width, p.depth, 1.8)) {
          placedX = x;
          placedZ = z;
          break outer;
        }
      }
    }
    const slot = makePlaceholder(hallId, code, tier, placedX, placedZ, 0);
    setBooths((prev) => [...prev, slot]);
    setAudits((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStamp(),
        actor: 'admin.platform',
        action: 'PLACEHOLDER_ADDED',
        target: `${code} (${hallId})`,
        detail: `${tier} ${p.width}×${p.depth}m @ [${placedX}, ${placedZ}]`,
      },
      ...prev,
    ]);
  };

  const handleAddPlaceholderRow = (hallId: HallId) => {
    pushHistorySnapshot();
    const hallBooths = booths.filter((b) => b.hallId === hallId);
    const prefix = hallId === 'hall-a' ? 'A' : 'B';
    const baseNum = 600 + hallBooths.length;
    const candidateZs = [-25, 25, -28, 28, -11, 11];
    const candidateXs = [-41, -30, 30, 41];
    const added: BoothData[] = [];

    for (const z of candidateZs) {
      for (const x of candidateXs) {
        if (isAreaClear([...hallBooths, ...added], x, z, 6, 6, 1.6)) {
          const code = `${prefix}-${baseNum + added.length + 1}`;
          added.push(makePlaceholder(hallId, code, 'M', x, z, x < 0 ? 90 : -90));
          if (added.length >= 3) break;
        }
      }
      if (added.length >= 3) break;
    }

    if (added.length === 0) {
      const code = `${prefix}-${baseNum + 1}`;
      added.push(makePlaceholder(hallId, code, 'S', -15, 26, 180));
    }

    setBooths((prev) => [...prev, ...added]);
    setAudits((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStamp(),
        actor: 'admin.platform',
        action: 'ROW_EXPANDED',
        target: `${hallId} (+${added.length} slots)`,
        detail: added.map((a) => a.code).join(', '),
      },
      ...prev,
    ]);
  };

  const handleMergeBooths = (primaryId: string, neighborId: string) => {
    const a = booths.find((b) => b.id === primaryId);
    const b = booths.find((x) => x.id === neighborId);
    if (!a || !b || a.id === b.id || a.hallId !== b.hallId) return;
    pushHistorySnapshot();
    const minX = Math.min(a.posX - a.width / 2, b.posX - b.width / 2);
    const maxX = Math.max(a.posX + a.width / 2, b.posX + b.width / 2);
    const minZ = Math.min(a.posZ - a.depth / 2, b.posZ - b.depth / 2);
    const maxZ = Math.max(a.posZ + a.depth / 2, b.posZ + b.depth / 2);
    const newW = Math.min(32, Number((maxX - minX).toFixed(1)));
    const newD = Math.min(32, Number((maxZ - minZ).toFixed(1)));
    const newX = Number(((minX + maxX) / 2).toFixed(1));
    const newZ = Number(((minZ + maxZ) / 2).toFixed(1));
    const mergedPrice = a.priceAnnual + b.priceAnnual;

    setBooths((prev) =>
      prev
        .filter((item) => item.id !== neighborId)
        .map((item) =>
          item.id === primaryId
            ? {
                ...item,
                tier: 'Custom',
                width: newW,
                depth: newD,
                height: Math.max(a.height, b.height),
                posX: newX,
                posZ: newZ,
                priceAnnual: mergedPrice,
                companyName:
                  a.status === 'Allocated'
                    ? a.companyName
                    : `${a.code}+${b.code} 合并扩建展位`,
              }
            : item
        )
    );
    setAudits((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStamp(),
        actor: 'admin.platform',
        action: 'BOOTHS_MERGED',
        target: `${a.code} + ${b.code}`,
        detail: `Merged to ${newW}×${newD}m @ [${newX}, ${newZ}]`,
      },
      ...prev,
    ]);
  };

  const handleReserveBooth = (boothId: string, payload: LeaseReservationPayload) => {
    const target = booths.find((b) => b.id === boothId);
    if (!target) return;
    pushHistorySnapshot();
    setBooths((prev) =>
      prev.map((b) =>
        b.id === boothId
          ? {
              ...b,
              status: 'Reserved',
              companyName: payload.companyName,
              industry: payload.industry,
              tagline: `意向锁定 · 联系人 ${payload.contactName}`,
              screenHeadline: `${b.code} 意向锁定`,
            }
          : b
      )
    );
    handleSubmitLead({
      boothId: target.id,
      boothCode: target.code,
      companyName: payload.companyName,
      visitorName: payload.contactName,
      visitorOrg: payload.companyName,
      email: payload.email,
      interest: `[展位预约占位] ${target.width}×${target.depth}m · ¥${target.priceAnnual.toLocaleString()}/年${payload.notes ? ` · ${payload.notes}` : ''}`,
      source: 'Booking Form',
    });
    setAudits((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStamp(),
        actor: 'visitor.leasing',
        action: 'SLOT_RESERVED',
        target: `${target.code} -> ${payload.companyName}`,
        detail: `${payload.contactName} (${payload.email})`,
      },
      ...prev,
    ]);
  };

  const handleDeleteBooth = (id: string) => {
    pushHistorySnapshot();
    setBooths((prev) => prev.filter((b) => b.id !== id));
    if (selectedBoothId === id) setSelectedBoothId(null);
  };

  const handleResetLayout = () => {
    setHistoryPast([]);
    setHistoryFuture([]);
    setBooths(INITIAL_BOOTHS);
    setHallSpecs(DEFAULT_HALL_SPECS);
    setMultiHallMode(false);
    setLeads(INITIAL_LEADS);
    setSubmissions(INITIAL_SUBMISSIONS);
    setAudits(INITIAL_AUDITS);
    setSelectedBoothId(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const handleSubmitLead = (lead: Omit<LeadRecord, 'id' | 'createdAt' | 'status'>) => {
    const newLead: LeadRecord = {
      ...lead,
      id: `lead-${Date.now()}`,
      status: 'New',
      createdAt: nowStamp(),
    };
    setLeads((prev) => [newLead, ...prev]);
    setAudits((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStamp(),
        actor: 'visitor.runtime',
        action: 'LEAD_CAPTURED',
        target: `${lead.boothCode} (${lead.companyName})`,
        detail: `${lead.visitorName} · ${lead.source}`,
      },
      ...prev,
    ]);
  };

  const handleToggleFavoriteBooth = (boothId: string) => {
    setFavoriteBoothIds((prev) =>
      prev.includes(boothId) ? prev.filter((id) => id !== boothId) : [...prev, boothId]
    );
  };

  const handleToggleFavoriteProduct = (boothId: string, productId: string) => {
    const key = `${boothId}::${productId}`;
    setFavoriteProductKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAddMeeting = (meeting: Omit<MeetingRecord, 'id' | 'status'>) => {
    setMeetings((prev) => [
      {
        ...meeting,
        id: `mtg-${Date.now()}`,
        status: 'Scheduled',
      },
      ...prev,
    ]);
  };

  const handleUpdateMeetingNotes = (meetingId: string, notes: string, markCompleted: boolean) => {
    setMeetings((prev) =>
      prev.map((m) =>
        m.id === meetingId
          ? { ...m, notes, status: markCompleted ? 'Completed' : m.status }
          : m
      )
    );
  };

  const handleRemoveMeeting = (meetingId: string) => {
    setMeetings((prev) => prev.filter((m) => m.id !== meetingId));
  };

  const handleAdvanceSubmission = (id: string, nextState: CertState, note: string) => {
    const target = submissions.find((s) => s.id === id);
    if (!target) return;
    setSubmissions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, state: nextState, notes: note, updatedAt: nowStamp() } : s))
    );
    setAudits((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStamp(),
        actor: 'admin.platform',
        action: `STATE_${nextState}`,
        target: `${target.packageId}@${target.version}`,
        detail: note,
      },
      ...prev,
    ]);
  };

  const handleToggleCapability = (boothId: string, capId: string) => {
    const b = booths.find((x) => x.id === boothId);
    if (!b) return;
    const nextVal = !b.capabilitiesGranted[capId];
    setBooths((prev) =>
      prev.map((x) =>
        x.id === boothId ? { ...x, capabilitiesGranted: { ...x.capabilitiesGranted, [capId]: nextVal } } : x
      )
    );
    setAudits((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStamp(),
        actor: 'admin.platform',
        action: nextVal ? 'CAPABILITY_GRANTED' : 'CAPABILITY_REVOKED',
        target: `${b.code} -> ${capId}`,
        detail: `${nextVal ? 'ACTIVE' : 'DENIED'}`,
      },
      ...prev,
    ]);
  };

  const handleInstallMarketplaceItem = (item: MarketplaceItem, targetBoothId: string) => {
    const b = booths.find((x) => x.id === targetBoothId);
    if (!b) return;
    pushHistorySnapshot();
    const nextCaps = { ...b.capabilitiesGranted };
    for (const c of item.capabilities) nextCaps[c] = true;
    setBooths((prev) =>
      prev.map((x) =>
        x.id === targetBoothId
          ? {
              ...x,
              installedPackageId: item.packageId,
              installedPackageVersion: item.version,
              equipmentKind: item.category === 'Agent' ? x.equipmentKind : item.equipmentKind,
              accentColor: item.category === 'Agent' ? x.accentColor : item.accentColor,
              capabilitiesGranted: nextCaps,
            }
          : x
      )
    );
    setAudits((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStamp(),
        actor: 'marketplace.installer',
        action: 'PACKAGE_INSTALLED',
        target: `${item.packageId}@${item.version} -> ${b.code}`,
        detail: item.licenseType,
      },
      ...prev,
    ]);
  };

  const handleExportActiveScene = () => {
    const data = JSON.stringify(buildSceneSchemaJSON(booths, activeHall, hallSpecs[activeHall]), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pureexpo-${activeHall}-scene.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const navItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'world', label: t('3D 展厅', '3D World') },
    { id: 'editor', label: t('空间编辑器', 'World Editor') },
    { id: 'exhibitor', label: t('厂商后台', 'Exhibitor') },
    { id: 'ecosystem', label: t('开放生态', 'Ecosystem') },
    { id: 'docs', label: t('规范文档', 'Docs') },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#0F172A]">
      <header className="h-[61px] shrink-0 bg-white border-b border-slate-200 px-5 lg:px-8 flex items-center justify-between gap-8 z-30">
        <button
          onClick={() => setRoute('world')}
          className="font-display font-bold text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          PureExpo
        </button>

        <nav className="flex items-center gap-5 lg:gap-7 overflow-x-auto h-full">
          {navItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setRoute(item.id)}
                className={`relative h-full flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
                {active && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1D4ED8]" />}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={toggleLang}
            className="px-2 py-1 text-xs font-mono font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            title="Switch Language"
          >
            {lang === 'zh' ? '中 / EN' : 'EN / 中'}
          </button>
          <button
            onClick={handleExportActiveScene}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('导出场景', 'Export Scene')}
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0">
        {route === 'world' && (
          <WorldVisitorView
            booths={booths}
            activeHall={activeHall}
            hallSpecs={hallSpecs}
            multiHallMode={multiHallMode}
            onToggleMultiHall={() => handleToggleMultiHall()}
            onChangeHall={setActiveHall}
            selectedBoothId={selectedBoothId}
            onSelectBooth={setSelectedBoothId}
            onToggleAnimation={handleToggleAnimation}
            onSubmitLead={handleSubmitLead}
            onReserveBooth={handleReserveBooth}
            favoriteBoothIds={favoriteBoothIds}
            favoriteProductKeys={favoriteProductKeys}
            onToggleFavoriteBooth={handleToggleFavoriteBooth}
            onToggleFavoriteProduct={handleToggleFavoriteProduct}
            meetings={meetings}
            onAddMeeting={handleAddMeeting}
            onUpdateMeetingNotes={handleUpdateMeetingNotes}
            onRemoveMeeting={handleRemoveMeeting}
          />
        )}

        {route === 'editor' && (
          <WorldEditorView
            booths={booths}
            activeHall={activeHall}
            hallSpecs={hallSpecs}
            multiHallMode={multiHallMode}
            onUpdateHallSpec={handleUpdateHallSpec}
            onToggleMultiHall={handleToggleMultiHall}
            onArrangeHalls={handleArrangeHalls}
            onChangeHall={setActiveHall}
            onUpdateBooth={handleUpdateBooth}
            onPushHistorySnapshot={pushHistorySnapshot}
            onUndo={handleUndo}
            onRedo={handleRedo}
            canUndo={historyPast.length > 0}
            canRedo={historyFuture.length > 0}
            onAddBooth={handleAddBooth}
            onAddPlaceholderRow={handleAddPlaceholderRow}
            onAddPlaceholderSlot={handleAddPlaceholderSlot}
            onMergeBooths={handleMergeBooths}
            onDeleteBooth={handleDeleteBooth}
            onResetLayout={handleResetLayout}
          />
        )}

        {route === 'exhibitor' && (
          <ExhibitorPortalView
            booths={booths}
            leads={leads}
            onUpdateBooth={handleUpdateBooth}
            onSubmitLead={handleSubmitLead}
          />
        )}

        {route === 'ecosystem' && (
          <EcosystemView
            booths={booths}
            submissions={submissions}
            audits={audits}
            marketplace={MARKETPLACE_ITEMS}
            onAdvanceSubmission={handleAdvanceSubmission}
            onToggleCapability={handleToggleCapability}
            onInstallMarketplaceItem={handleInstallMarketplaceItem}
          />
        )}

        {route === 'docs' && <DocsViewer />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  );
}
