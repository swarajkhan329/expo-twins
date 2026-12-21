import { useCallback, useEffect, useState } from 'react';
import {
  AppRoute,
  AuditEntry,
  BoothData,
  CertState,
  HallId,
  LeadRecord,
  MarketplaceItem,
  MeetingRecord,
  PackageSubmission,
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
import { WorldEditorView } from './components/WorldEditorView';
import { ExhibitorPortalView } from './components/ExhibitorPortalView';
import { EcosystemView } from './components/EcosystemView';
import { DocsViewer } from './components/DocsViewer';
import { LanguageProvider, useLang } from './i18n/LanguageContext';

const STORAGE_KEY = 'pureexpo_v1_prototype_state';
const MAX_HISTORY = 40;

interface PersistedState {
  booths: BoothData[];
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
  }, [booths, leads, submissions, audits, favoriteBoothIds, favoriteProductKeys, meetings]);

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

  const handleDeleteBooth = (id: string) => {
    pushHistorySnapshot();
    setBooths((prev) => prev.filter((b) => b.id !== id));
    if (selectedBoothId === id) setSelectedBoothId(null);
  };

  const handleResetLayout = () => {
    setHistoryPast([]);
    setHistoryFuture([]);
    setBooths(INITIAL_BOOTHS);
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
    const data = JSON.stringify(buildSceneSchemaJSON(booths, activeHall), null, 2);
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
            onChangeHall={setActiveHall}
            selectedBoothId={selectedBoothId}
            onSelectBooth={setSelectedBoothId}
            onToggleAnimation={handleToggleAnimation}
            onSubmitLead={handleSubmitLead}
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
            onChangeHall={setActiveHall}
            onUpdateBooth={handleUpdateBooth}
            onPushHistorySnapshot={pushHistorySnapshot}
            onUndo={handleUndo}
            onRedo={handleRedo}
            canUndo={historyPast.length > 0}
            canRedo={historyFuture.length > 0}
            onAddBooth={handleAddBooth}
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
