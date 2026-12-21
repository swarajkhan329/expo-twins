import React, { useEffect, useState } from 'react';
import {
  X,
  MessageSquare,
  Video,
  Package,
  Send,
  Calendar,
  Radio,
  Play,
  Pause,
  CheckCircle2,
  MapPin,
  Receipt,
  Bookmark,
  BookmarkCheck,
  Clock,
  Trash2,
  Building2,
  Scan,
} from 'lucide-react';
import { BoothData, HallId, HallSpec, LeadRecord, MeetingRecord } from '../types/pureexpo';
import { ExhibitionScene3D, TeleportRequest } from './ExhibitionScene3D';
import { CameraPose2D, HallMinimap } from './HallMinimap';
import { LiveVideoRoomModal } from './LiveVideoRoomModal';
import { LeaseReservationModal, LeaseReservationPayload } from './LeaseReservationModal';
import { ARPlacementModal } from './ARPlacementModal';
import { degToQuaternionY } from '../utils/validators';
import { AgentTurnContext, QuoteDraft, runAgentTurn } from '../utils/quotingAgent';
import { useLang } from '../i18n/LanguageContext';

interface WorldVisitorViewProps {
  booths: BoothData[];
  activeHall: HallId;
  hallSpecs: Record<HallId, HallSpec>;
  multiHallMode: boolean;
  onToggleMultiHall: () => void;
  onChangeHall: (hall: HallId) => void;
  selectedBoothId: string | null;
  onSelectBooth: (id: string | null) => void;
  onToggleAnimation: (boothId: string) => void;
  onSubmitLead: (lead: Omit<LeadRecord, 'id' | 'createdAt' | 'status'>) => void;
  onReserveBooth: (boothId: string, payload: LeaseReservationPayload) => void;
  favoriteBoothIds: string[];
  favoriteProductKeys: string[];
  onToggleFavoriteBooth: (boothId: string) => void;
  onToggleFavoriteProduct: (boothId: string, productId: string) => void;
  meetings: MeetingRecord[];
  onAddMeeting: (meeting: Omit<MeetingRecord, 'id' | 'status'>) => void;
  onUpdateMeetingNotes: (meetingId: string, notes: string, markCompleted: boolean) => void;
  onRemoveMeeting: (meetingId: string) => void;
}

interface ChatMessage {
  role: 'agent' | 'visitor';
  text: string;
  quote?: QuoteDraft;
  savedLead?: boolean;
  matchedRuleTrigger?: string;
}

export const WorldVisitorView: React.FC<WorldVisitorViewProps> = ({
  booths,
  activeHall,
  hallSpecs,
  multiHallMode,
  onToggleMultiHall,
  onChangeHall,
  selectedBoothId,
  onSelectBooth,
  onToggleAnimation,
  onSubmitLead,
  onReserveBooth,
  favoriteBoothIds,
  favoriteProductKeys,
  onToggleFavoriteBooth,
  onToggleFavoriteProduct,
  meetings,
  onAddMeeting,
  onUpdateMeetingNotes,
  onRemoveMeeting,
}) => {
  const { lang, t } = useLang();
  const [drawerTab, setDrawerTab] = useState<'overview' | 'agent' | 'video'>('overview');
  const [dirFilter, setDirFilter] = useState<'all' | 'allocated' | 'open'>('all');
  const [reservingBooth, setReservingBooth] = useState<BoothData | null>(null);
  const [arModalOpen, setArModalOpen] = useState(false);
  const [showSavedPanel, setShowSavedPanel] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLog, setChatLog] = useState<Record<string, ChatMessage[]>>({});
  const [agentCtx, setAgentCtx] = useState<Record<string, AgentTurnContext>>({});
  const [leadName, setLeadName] = useState('');
  const [leadOrg, setLeadOrg] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadNote, setLeadNote] = useState('');
  const [leadSaved, setLeadSaved] = useState(false);

  // Minimap & camera state
  const [cameraPose, setCameraPose] = useState<CameraPose2D>({ x: 0, z: 30, yaw: 0 });
  const [teleportTarget, setTeleportTarget] = useState<TeleportRequest | null>(null);

  // LiveKit Video Room modal & Meeting booking
  const [activeVideoRoom, setActiveVideoRoom] = useState<{
    booth: BoothData;
    meeting: MeetingRecord | null;
  } | null>(null);
  const [meetingTime, setMeetingTime] = useState('2026-12-22 14:00');
  const [meetingTopic, setMeetingTopic] = useState('');
  const [meetingBooked, setMeetingBooked] = useState(false);

  const selectedBooth = booths.find((b) => b.id === selectedBoothId) ?? null;

  useEffect(() => {
    setLeadSaved(false);
    setMeetingBooked(false);
    if (selectedBooth && !chatLog[selectedBooth.id]) {
      setChatLog((prev) => ({
        ...prev,
        [selectedBooth.id]: [{ role: 'agent', text: selectedBooth.agent.greeting }],
      }));
      setAgentCtx((prev) => ({
        ...prev,
        [selectedBooth.id]: {
          selectedSku: selectedBooth.products[0]?.sku ?? null,
          quantity: null,
          awaitingQuantity: false,
        },
      }));
    }
  }, [selectedBoothId]);

  const handleTeleport = (x: number, z: number, yaw?: number) => {
    setTeleportTarget({ x, z, yaw, token: Date.now() });
  };

  const handleSendChat = (textOverride?: string) => {
    if (!selectedBooth) return;
    const text = (textOverride ?? chatInput).trim();
    if (!text) return;

    const prevCtx: AgentTurnContext = agentCtx[selectedBooth.id] ?? {
      selectedSku: selectedBooth.products[0]?.sku ?? null,
      quantity: null,
      awaitingQuantity: false,
    };
    const turn = runAgentTurn(selectedBooth, text, prevCtx, lang);

    setAgentCtx((prev) => ({ ...prev, [selectedBooth.id]: turn.nextContext }));
    setChatLog((prev) => ({
      ...prev,
      [selectedBooth.id]: [
        ...(prev[selectedBooth.id] ?? [{ role: 'agent', text: selectedBooth.agent.greeting }]),
        { role: 'visitor', text },
        {
          role: 'agent',
          text: turn.reply,
          quote: turn.quote,
          matchedRuleTrigger: turn.matchedRuleTrigger,
        },
      ],
    }));
    if (!textOverride) setChatInput('');
  };

  const handleSaveQuoteAsLead = (booth: BoothData, quote: QuoteDraft, msgIndex: number) => {
    onSubmitLead({
      boothId: booth.id,
      boothCode: booth.code,
      companyName: booth.companyName,
      visitorName: t('AI 询价访客', 'AI Quote Visitor'),
      visitorOrg: t('线上展厅咨询', 'Virtual Expo Visitor'),
      email: 'quote-inquiry@visitor.example',
      interest: `${quote.productName} (${quote.sku}) × ${quote.quantity} · ¥${quote.totalMin.toLocaleString()}–¥${quote.totalMax.toLocaleString()}`,
      source: 'AI Agent',
    });
    setChatLog((prev) => ({
      ...prev,
      [booth.id]: (prev[booth.id] ?? []).map((m, i) => (i === msgIndex ? { ...m, savedLead: true } : m)),
    }));
  };

  const handleLeadSubmit = (e: React.FormEvent, source: 'AI Agent' | 'Live Video' | 'Booking Form') => {
    e.preventDefault();
    if (!selectedBooth || !leadName.trim() || !leadEmail.trim()) return;
    onSubmitLead({
      boothId: selectedBooth.id,
      boothCode: selectedBooth.code,
      companyName: selectedBooth.companyName,
      visitorName: leadName.trim(),
      visitorOrg: leadOrg.trim() || t('未填写企业', 'Unspecified'),
      email: leadEmail.trim(),
      interest: leadNote.trim() || `${selectedBooth.screenHeadline}`,
      source,
    });
    setLeadSaved(true);
    setLeadName('');
    setLeadOrg('');
    setLeadEmail('');
    setLeadNote('');
  };

  const handleBookMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooth || !meetingTime.trim()) return;
    onAddMeeting({
      boothId: selectedBooth.id,
      boothCode: selectedBooth.code,
      companyName: selectedBooth.companyName,
      repName: selectedBooth.onlineSalesRep,
      scheduledAt: meetingTime.trim(),
      topic: meetingTopic.trim() || selectedBooth.screenHeadline,
      notes: '',
    });
    setMeetingBooked(true);
    setMeetingTopic('');
  };

  const jumpToBooth = (booth: BoothData) => {
    if (booth.hallId !== activeHall) onChangeHall(booth.hallId);
    onSelectBooth(booth.id);
    setDrawerTab('overview');
    setShowSavedPanel(false);
    const ox = multiHallMode ? hallSpecs[booth.hallId].originX : 0;
    const oz = multiHallMode ? hallSpecs[booth.hallId].originZ : 0;
    const bx = ox + booth.posX;
    const bz = oz + booth.posZ;
    const rad = (booth.rotY * Math.PI) / 180;
    const dist = Math.max(booth.depth / 2 + 4.5, 6);
    const tx = bx + Math.sin(rad) * dist;
    const tz = bz + Math.cos(rad) * dist;
    const yawToBooth = Math.atan2(-(bx - tx), -(bz - tz));
    handleTeleport(tx, tz, yawToBooth);
  };

  const hallBooths = multiHallMode
    ? booths.filter((b) => hallSpecs[b.hallId].enabled)
    : booths.filter((b) => b.hallId === activeHall);
  const filteredHallBooths = hallBooths.filter((b) => {
    if (dirFilter === 'allocated') return b.status === 'Allocated';
    if (dirFilter === 'open') return b.status === 'Available' || b.status === 'Reserved';
    return true;
  });
  const savedBooths = booths.filter((b) => favoriteBoothIds.includes(b.id));
  const savedProducts = favoriteProductKeys
    .map((key) => {
      const [bId, pId] = key.split('::');
      const b = booths.find((x) => x.id === bId);
      const p = b?.products.find((x) => x.id === pId);
      return b && p ? { key, booth: b, product: p } : null;
    })
    .filter((x): x is { key: string; booth: BoothData; product: BoothData['products'][number] } => Boolean(x));

  const savedTotalCount = savedBooths.length + savedProducts.length + meetings.filter((m) => m.status === 'Scheduled').length;

  return (
    <div className="relative flex w-full h-[calc(100vh-61px)] overflow-hidden">
      <div className="relative flex-1 h-full min-w-0">
        <ExhibitionScene3D
          booths={booths}
          activeHall={activeHall}
          hallSpecs={hallSpecs}
          multiHallMode={multiHallMode}
          onToggleMultiHall={onToggleMultiHall}
          onChangeHall={(h) => {
            onChangeHall(h);
            if (!multiHallMode) onSelectBooth(null);
          }}
          selectedBoothId={selectedBoothId}
          onSelectBooth={(id) => {
            onSelectBooth(id);
            setDrawerTab('overview');
            setShowSavedPanel(false);
          }}
          mode="visitor"
          teleportTarget={teleportTarget}
          onCameraPoseChange={setCameraPose}
          onOpenAR={() => setArModalOpen(true)}
        />

        {/* Interactive 2D Floorplan Minimap */}
        <div className="hidden md:block absolute bottom-4 left-4 z-10">
          <HallMinimap
            hallId={activeHall}
            hallSpecs={hallSpecs}
            multiHallMode={multiHallMode}
            booths={booths}
            selectedBoothId={selectedBoothId}
            cameraPose={cameraPose}
            onTeleport={handleTeleport}
            onSelectBooth={(id) => {
              onSelectBooth(id);
              setDrawerTab('overview');
              setShowSavedPanel(false);
            }}
          />
        </div>

        {/* Top-right Saved & Directory cluster */}
        {!selectedBooth && !showSavedPanel && (
          <div className="hidden lg:flex flex-col gap-2.5 absolute top-4 right-4 z-10 w-64">
            <button
              onClick={() => setShowSavedPanel(true)}
              className="w-full px-3.5 py-2 bg-white/95 hover:bg-white border border-slate-200 rounded-lg shadow-xs flex items-center justify-between text-xs font-medium text-slate-900 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Bookmark className="w-3.5 h-3.5 text-[#1D4ED8]" />
                {t('我的收藏与日程', 'Saved & Schedule')}
              </span>
              <span className="font-mono text-slate-500 tabular-nums">{savedTotalCount}</span>
            </button>

            <div className="bg-white/95 border border-slate-200 rounded-lg shadow-xs overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-display font-semibold text-slate-900 truncate">
                  {multiHallMode
                    ? `${hallSpecs['hall-a'].name} + ${hallSpecs['hall-b'].name}`
                    : `${hallSpecs[activeHall].name} ${t('展位导航', 'Directory')}`}
                </span>
                <span className="text-xs font-mono text-slate-500 tabular-nums">{filteredHallBooths.length}</span>
              </div>
              <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-100 grid grid-cols-3 gap-1 text-[11px]">
                <button
                  onClick={() => setDirFilter('all')}
                  className={`py-1 rounded font-medium cursor-pointer transition-colors ${
                    dirFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {t('全部', 'All')}
                </button>
                <button
                  onClick={() => setDirFilter('allocated')}
                  className={`py-1 rounded font-medium cursor-pointer transition-colors ${
                    dirFilter === 'allocated' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {t('已入驻', 'Active')}
                </button>
                <button
                  onClick={() => setDirFilter('open')}
                  className={`py-1 rounded font-medium cursor-pointer transition-colors ${
                    dirFilter === 'open' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-slate-500 hover:text-[#1D4ED8]'
                  }`}
                >
                  {t('招商中', 'Open')}
                </button>
              </div>
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {filteredHallBooths.map((b) => {
                  const statusDot =
                    b.status === 'Available'
                      ? 'bg-[#1D4ED8]'
                      : b.status === 'Reserved'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500';
                  return (
                    <button
                      key={b.id}
                      onClick={() => jumpToBooth(b)}
                      className="w-full px-3.5 py-2 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot}`} />
                          <span className="text-xs font-mono font-semibold text-slate-900">{b.code}</span>
                          <span className="text-[11px] text-slate-500">{b.tier}</span>
                          {b.status === 'Available' && (
                            <span className="text-[10px] font-medium text-[#1D4ED8]">{t('招商中', 'Open')}</span>
                          )}
                          {b.status === 'Reserved' && (
                            <span className="text-[10px] font-medium text-amber-700">{t('意向', 'Held')}</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 truncate mt-0.5 pl-3">{b.companyName}</p>
                      </div>
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
              <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
                {t('点击招商展位可直接在线预约占位', 'Click an open booth to reserve online')}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Saved Favorites & Meeting Schedule Drawer */}
      {showSavedPanel && !selectedBooth && (
        <aside className="w-full sm:w-[400px] shrink-0 h-full bg-white border-l border-slate-200 flex flex-col z-20">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                {t('我的收藏与会议日程', 'Saved Favorites & Meetings')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('本地持久化存储 · 一键直达 3D 展位或会议室', 'Stored locally · jump straight to booths or calls')}
              </p>
            </div>
            <button
              onClick={() => setShowSavedPanel(false)}
              aria-label={t('关闭面板', 'Close panel')}
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
            {/* Scheduled Meetings */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900 flex items-center justify-between mb-2.5">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  {t('已预约视频会议', 'Scheduled Video Meetings')}
                </span>
                <span className="font-mono text-slate-500 tabular-nums">{meetings.length}</span>
              </h3>
              {meetings.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md p-3">
                  {t('暂无预约。进入任意展位“视频直播”页签即可预约一对一会议。', 'No meetings yet. Open any booth’s Live tab to schedule a 1:1 session.')}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {meetings.map((m) => {
                    const targetBooth = booths.find((b) => b.id === m.boothId);
                    return (
                      <div key={m.id} className="p-3 border border-slate-200 rounded-md bg-white space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {m.boothCode} · {m.companyName}
                            </div>
                            <div className="text-slate-500 mt-0.5 flex items-center gap-1.5 font-mono tabular-nums">
                              <Clock className="w-3 h-3" />
                              {m.scheduledAt} · {m.status}
                            </div>
                          </div>
                          <button
                            onClick={() => onRemoveMeeting(m.id)}
                            aria-label={t('移除会议', 'Remove meeting')}
                            className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-slate-700">{m.topic}</p>
                        {m.notes && (
                          <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-100 line-clamp-2">
                            {m.notes}
                          </p>
                        )}
                        {targetBooth && (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => setActiveVideoRoom({ booth: targetBooth, meeting: m })}
                              className="flex-1 py-1.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-medium rounded transition-colors cursor-pointer"
                            >
                              {t('进入视频会议室', 'Join Video Room')}
                            </button>
                            <button
                              onClick={() => jumpToBooth(targetBooth)}
                              className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded cursor-pointer"
                            >
                              {t('定位', 'Locate')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Favorite Booths */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900 flex items-center justify-between mb-2.5">
                <span>{t('收藏展位', 'Saved Booths')}</span>
                <span className="font-mono text-slate-500 tabular-nums">{savedBooths.length}</span>
              </h3>
              {savedBooths.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md p-3">
                  {t('点击展位右上角书签即可收藏。', 'Bookmark any booth header to save it here.')}
                </p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                  {savedBooths.map((b) => (
                    <div key={b.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                      <button
                        onClick={() => jumpToBooth(b)}
                        className="min-w-0 text-left hover:text-[#1D4ED8] cursor-pointer"
                      >
                        <div className="font-semibold text-slate-900 truncate">
                          {b.code} · {b.companyName}
                        </div>
                        <div className="text-slate-500 truncate mt-0.5">{b.industry}</div>
                      </button>
                      <button
                        onClick={() => onToggleFavoriteBooth(b.id)}
                        aria-label={t('取消收藏', 'Remove bookmark')}
                        className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Favorite Products */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900 flex items-center justify-between mb-2.5">
                <span>{t('收藏产品 SKU', 'Saved Products')}</span>
                <span className="font-mono text-slate-500 tabular-nums">{savedProducts.length}</span>
              </h3>
              {savedProducts.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md p-3">
                  {t('可在展位“展品规格”页签收藏感兴趣的产品。', 'Bookmark products in any booth’s Specs tab.')}
                </p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                  {savedProducts.map(({ key, booth: b, product: p }) => (
                    <div key={key} className="p-3 flex items-start justify-between gap-2 text-xs">
                      <button
                        onClick={() => jumpToBooth(b)}
                        className="min-w-0 text-left hover:text-[#1D4ED8] cursor-pointer"
                      >
                        <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                        <div className="text-slate-500 font-mono mt-0.5 tabular-nums">
                          {p.sku} · {b.code} · {p.priceRange}
                        </div>
                      </button>
                      <button
                        onClick={() => onToggleFavoriteProduct(b.id, p.id)}
                        aria-label={t('取消收藏产品', 'Remove saved product')}
                        className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Selected Booth Drawer */}
      {selectedBooth && (
        <aside className="w-full sm:w-[420px] shrink-0 h-full bg-white border-l border-slate-200 flex flex-col z-20">
          <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <span className="font-semibold text-slate-900">{selectedBooth.code}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedBooth.tier} ({selectedBooth.width}×{selectedBooth.depth}m)</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    selectedBooth.status === 'Available'
                      ? 'text-[#1D4ED8] font-semibold'
                      : selectedBooth.status === 'Reserved'
                        ? 'text-amber-700 font-semibold'
                        : 'text-emerald-700 font-medium'
                  }
                >
                  {selectedBooth.status === 'Available'
                    ? t('招商中', 'For Lease')
                    : selectedBooth.status === 'Reserved'
                      ? t('意向锁定', 'Reserved')
                      : t('已入驻', 'Allocated')}
                </span>
              </div>
              <h2 className="font-display font-bold text-lg text-slate-900 mt-1 truncate">
                {selectedBooth.companyName}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{selectedBooth.industry}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => onToggleFavoriteBooth(selectedBooth.id)}
                aria-label={t('收藏展位', 'Bookmark booth')}
                title={favoriteBoothIds.includes(selectedBooth.id) ? t('已收藏展位', 'Saved') : t('收藏展位', 'Save booth')}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  favoriteBoothIds.includes(selectedBooth.id)
                    ? 'text-[#1D4ED8] bg-[#1D4ED8]/10'
                    : 'text-slate-400 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {favoriteBoothIds.includes(selectedBooth.id) ? (
                  <BookmarkCheck className="w-4 h-4" />
                ) : (
                  <Bookmark className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={() => onSelectBooth(null)}
                aria-label={t('关闭展位面板', 'Close drawer')}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50/70">
            <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-200/70 rounded-md">
              <button
                onClick={() => setDrawerTab('overview')}
                className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'overview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                {t('展品规格', 'Specs')}
              </button>
              <button
                onClick={() => setDrawerTab('agent')}
                className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'agent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                {t('AI 询价', 'AI Quote')}
              </button>
              <button
                onClick={() => setDrawerTab('video')}
                className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'video' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                {t('视频直播', 'Live')}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {drawerTab === 'overview' && (
              <>
                {(selectedBooth.status === 'Available' || selectedBooth.status === 'Reserved') && (
                  <div
                    className={`p-4 rounded-lg border space-y-2.5 ${
                      selectedBooth.status === 'Available'
                        ? 'bg-blue-50/80 border-blue-200'
                        : 'bg-amber-50/80 border-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-semibold flex items-center gap-1.5 ${
                          selectedBooth.status === 'Available' ? 'text-[#1D4ED8]' : 'text-amber-800'
                        }`}
                      >
                        <Building2 className="w-4 h-4" />
                        {selectedBooth.status === 'Available'
                          ? t('该展位正在招商中', 'Available for Lease')
                          : t('该展位已意向锁定', 'Reservation Held')}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                        ¥{selectedBooth.priceAnnual.toLocaleString()}/yr
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed tabular-nums">
                      {t(
                        `规划面积 ${Math.round(selectedBooth.width * selectedBooth.depth)}㎡（${selectedBooth.width}×${selectedBooth.depth}m，限高 ${selectedBooth.height}m）。支持独立装修模板、GLB 模型上架与 AI 接待配置。`,
                        `${Math.round(selectedBooth.width * selectedBooth.depth)}㎡ (${selectedBooth.width}×${selectedBooth.depth}m, max ${selectedBooth.height}m). Supports custom templates, GLB assets, and AI reception.`
                      )}
                    </p>
                    {selectedBooth.status === 'Available' ? (
                      <button
                        onClick={() => setReservingBooth(selectedBooth)}
                        className="w-full py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
                      >
                        {t('立即预约占位', 'Reserve This Slot')}
                      </button>
                    ) : (
                      <p className="text-[11px] text-amber-900/90 font-medium">
                        {t('如需替补候补或申请扩建合并，请在下方提交商务咨询。', 'Submit an inquiry below for waitlist or expansion requests.')}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2.5 pb-4 border-b border-slate-100">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">{t('主展品声明式动作', 'Declarative Action')}</p>
                      <p className="text-sm font-medium text-slate-900 mt-0.5">{selectedBooth.screenHeadline}</p>
                    </div>
                    <button
                      onClick={() => onToggleAnimation(selectedBooth.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {selectedBooth.animationActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {selectedBooth.animationActive ? t('暂停演示', 'Pause') : t('播放动画', 'Play')}
                    </button>
                  </div>
                  <button
                    onClick={() => setArModalOpen(true)}
                    className="w-full py-2 px-3 flex items-center justify-center gap-2 text-xs font-semibold text-[#1D4ED8] bg-[#1D4ED8]/8 hover:bg-[#1D4ED8]/14 border border-[#1D4ED8]/25 rounded-md transition-colors cursor-pointer"
                  >
                    <Scan className="w-3.5 h-3.5" />
                    {t('AR 实景投射到我的房间（WebXR 模拟）', 'Project Equipment in Your Room (Simulated AR)')}
                  </button>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-2">{t('空间坐标与已安装资源包', 'Spatial & Package Info')}</h3>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-mono bg-slate-50 p-3 rounded-md border border-slate-200 tabular-nums">
                    <div>
                      <dt className="text-slate-500 font-sans">{t('世界位置 (m)', 'World Pos (m)')}</dt>
                      <dd className="text-slate-900 mt-0.5">
                        [{selectedBooth.posX.toFixed(1)}, 0.0, {selectedBooth.posZ.toFixed(1)}]
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-sans">{t('限高净空', 'Max Height')}</dt>
                      <dd className="text-slate-900 mt-0.5">{selectedBooth.height.toFixed(1)} m</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500 font-sans">{t('旋转四元数 [x, y, z, w]', 'Quaternion [x, y, z, w]')}</dt>
                      <dd className="text-slate-900 mt-0.5">[{degToQuaternionY(selectedBooth.rotY).join(', ')}]</dd>
                    </div>
                    <div className="col-span-2 pt-1 border-t border-slate-200">
                      <dt className="text-slate-500 font-sans">{t('锁定 PRP 版本', 'Pinned PRP Version')}</dt>
                      <dd className="text-slate-900 mt-0.5">
                        {selectedBooth.installedPackageId}@{selectedBooth.installedPackageVersion}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
                    {t('授权产品目录', 'Product Catalog')} ({selectedBooth.products.length})
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                    {selectedBooth.products.map((prod) => {
                      const isSavedProd = favoriteProductKeys.includes(`${selectedBooth.id}::${prod.id}`);
                      return (
                        <div key={prod.id} className="p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-baseline gap-2">
                                <span className="text-sm font-semibold text-slate-900">{prod.name}</span>
                                <span className="text-xs font-mono text-slate-500">{prod.sku}</span>
                              </div>
                            </div>
                            <button
                              onClick={() => onToggleFavoriteProduct(selectedBooth.id, prod.id)}
                              aria-label={t('收藏产品', 'Save product')}
                              className={`p-1 rounded shrink-0 cursor-pointer ${
                                isSavedProd ? 'text-[#1D4ED8]' : 'text-slate-400 hover:text-slate-900'
                              }`}
                            >
                              {isSavedProd ? (
                                <BookmarkCheck className="w-3.5 h-3.5" />
                              ) : (
                                <Bookmark className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">{prod.specs}</p>
                          <div className="flex items-center gap-2 text-xs text-slate-500 mt-2 tabular-nums">
                            <span>{prod.priceRange}</span>
                            <span aria-hidden="true">·</span>
                            <span>{prod.leadTime}</span>
                            <span aria-hidden="true">·</span>
                            <span>{prod.stockStatus}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    {t('预约演示 / 提交询价线索', 'Request Quote or Demo')}
                  </h3>
                  {leadSaved ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md flex items-center gap-2 text-xs text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{t('已写入企业线索库（可在 Exhibitor 后台查看）。', 'Saved to leads (visible in Exhibitor Portal).')}</span>
                    </div>
                  ) : (
                    <form onSubmit={(e) => handleLeadSubmit(e, 'Booking Form')} className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          required
                          value={leadName}
                          onChange={(e) => setLeadName(e.target.value)}
                          placeholder={t('姓名 *', 'Name *')}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                        />
                        <input
                          value={leadOrg}
                          onChange={(e) => setLeadOrg(e.target.value)}
                          placeholder={t('所属企业', 'Company')}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                      <input
                        required
                        type="email"
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        placeholder={t('工作邮箱 *', 'Work email *')}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <input
                        value={leadNote}
                        onChange={(e) => setLeadNote(e.target.value)}
                        placeholder={t('采购数量或工况需求', 'Quantity or application notes')}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                      >
                        {t('提交商务询价', 'Submit Inquiry')}
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}

            {drawerTab === 'agent' && (
              <div className="flex flex-col h-full min-h-[420px]">
                <div className="pb-3 border-b border-slate-200 mb-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{selectedBooth.agent.name}</span>
                    <span className="text-[11px] font-mono text-slate-500">{selectedBooth.agent.openness}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t('Mode A · 规则引擎 + 多轮报价（含自定义关键词规则）', 'Mode A · Deterministic Rules + Multi-Turn Quoting')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-3">
                  {(lang === 'zh'
                    ? ['核心规格参数？', '参考价格区间？', `报价 5 台 ${selectedBooth.products[0]?.sku ?? ''}`, '现货与交期？']
                    : ['Specs?', 'Price range?', `Quote 5 units ${selectedBooth.products[0]?.sku ?? ''}`, 'Stock & lead time?']
                  ).map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => handleSendChat(prompt)}
                      className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto pr-1 max-h-[360px]">
                  {(chatLog[selectedBooth.id] ?? [{ role: 'agent', text: selectedBooth.agent.greeting }]).map(
                    (msg, i) => (
                      <div key={i} className="space-y-2">
                        <div
                          className={`p-3 rounded-md text-xs leading-relaxed whitespace-pre-wrap ${
                            msg.role === 'visitor'
                              ? 'bg-[#1D4ED8] text-white ml-8'
                              : 'bg-slate-100 text-slate-800 mr-4'
                          }`}
                        >
                          {msg.text.replace(/\*\*/g, '')}
                          {msg.matchedRuleTrigger && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 text-[10px] font-mono text-slate-500">
                              {t('命中自定义规则：', 'Matched rule: ')}{msg.matchedRuleTrigger}
                            </div>
                          )}
                        </div>

                        {msg.quote && (
                          <div className="mr-4 p-3 bg-white border border-slate-200 rounded-md space-y-2 text-xs">
                            <div className="flex items-center justify-between font-semibold text-slate-900">
                              <span className="flex items-center gap-1.5">
                                <Receipt className="w-3.5 h-3.5 text-[#1D4ED8]" />
                                {msg.quote.sku} × {msg.quote.quantity}
                              </span>
                              <span className="font-mono text-[#1D4ED8] tabular-nums">
                                ¥{msg.quote.totalMin.toLocaleString()}–¥{msg.quote.totalMax.toLocaleString()}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex justify-between tabular-nums">
                              <span>
                                {msg.quote.discountRate > 0
                                  ? t(`阶梯折扣 -${Math.round(msg.quote.discountRate * 100)}%`, `Volume discount -${Math.round(msg.quote.discountRate * 100)}%`)
                                  : t('标准单价', 'Standard unit tier')}
                              </span>
                              <span>{msg.quote.leadTime}</span>
                            </div>
                            {msg.savedLead ? (
                              <div className="text-[11px] text-emerald-700 flex items-center gap-1 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {t('已推送至企业线索库', 'Saved to Exhibitor leads')}
                              </div>
                            ) : (
                              <button
                                onClick={() => handleSaveQuoteAsLead(selectedBooth, msg.quote!, i)}
                                className="w-full py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                              >
                                {t('一键转存为报价线索', 'Save Quote as Lead')}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendChat();
                  }}
                  className="mt-3 pt-3 border-t border-slate-200 flex items-center gap-2"
                >
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={t('例如：3 台、报价 10 台、交期...', 'e.g. 3 units, Quote 10 units, lead time...')}
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    type="submit"
                    aria-label={t('发送', 'Send')}
                    className="p-2 text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}

            {drawerTab === 'video' && (
              <div className="space-y-4">
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">Mode B · LiveKit 1:1</span>
                    <span className={`text-xs font-medium ${selectedBooth.repAvailable ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {selectedBooth.repAvailable ? t('坐席在线', 'Online') : t('当前离线', 'Offline')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5">{selectedBooth.onlineSalesRep}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {t('独立 SFU 双向音视频转发，内置会议纪要与线索同步。', 'Dedicated SFU media plane with structured meeting notes and lead sync.')}
                  </p>

                  {selectedBooth.capabilitiesGranted['video.call'] ? (
                    <button
                      onClick={() => setActiveVideoRoom({ booth: selectedBooth, meeting: null })}
                      className="mt-3 w-full py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
                    >
                      {t('打开 LiveKit 模拟视频会议室', 'Open Simulated Video Room')}
                    </button>
                  ) : (
                    <div className="mt-3 p-2.5 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
                      {t('未授予 video.call 能力授权（Default Deny）。', 'video.call capability is denied for this booth.')}
                    </div>
                  )}
                </div>

                {/* Book 1:1 Meeting into Visitor Schedule */}
                <div className="border border-slate-200 rounded-md p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    {t('预约一对一视频会议', 'Schedule 1:1 Video Meeting')}
                  </h3>
                  {meetingBooked ? (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      {t('已加入“我的收藏与日程”', 'Added to Saved & Schedule')}
                    </div>
                  ) : (
                    <form onSubmit={handleBookMeeting} className="space-y-2 text-xs">
                      <input
                        value={meetingTime}
                        onChange={(e) => setMeetingTime(e.target.value)}
                        placeholder="YYYY-MM-DD HH:MM"
                        className="w-full px-2.5 py-1.5 font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <input
                        value={meetingTopic}
                        onChange={(e) => setMeetingTopic(e.target.value)}
                        placeholder={t('沟通议题（可选）', 'Discussion topic (optional)')}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="submit"
                        className="w-full py-1.5 font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                      >
                        {t('添加到会议日程', 'Add to Schedule')}
                      </button>
                    </form>
                  )}
                </div>

                <div className="border border-slate-200 rounded-md p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-slate-500" />
                      Mode C · RTMP / HLS
                    </span>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {selectedBooth.liveStreamViewers > 0
                        ? `${selectedBooth.liveStreamViewers} ${t('人观看', 'watching')}`
                        : t('回放', 'VOD')}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-800 mt-2">{selectedBooth.liveStreamTitle}</p>
                  <div className="mt-2.5 bg-slate-900 rounded-md aspect-video flex flex-col items-center justify-center text-center p-4">
                    <p className="text-xs font-mono text-slate-400">INGEST: RTMP / WHIP → CDN / HLS</p>
                    <p className="text-xs text-slate-200 mt-1.5">
                      {t('广播分发架构，避免大规模观众消耗 SFU 带宽', 'Broadcast fan-out avoids SFU bandwidth spikes')}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Simulated LiveKit Video Room Modal */}
      {activeVideoRoom && (
        <LiveVideoRoomModal
          booth={activeVideoRoom.booth}
          meeting={activeVideoRoom.meeting}
          onClose={() => setActiveVideoRoom(null)}
          onSaveLead={onSubmitLead}
          onUpdateMeetingNotes={onUpdateMeetingNotes}
        />
      )}

      {/* Booth Leasing Reservation Modal */}
      {reservingBooth && (
        <LeaseReservationModal
          booth={reservingBooth}
          onClose={() => setReservingBooth(null)}
          onConfirm={onReserveBooth}
        />
      )}

      {/* Simulated WebXR AR Placement Modal */}
      {arModalOpen && (
        <ARPlacementModal
          initialBooth={selectedBooth}
          allBooths={booths}
          onClose={() => setArModalOpen(false)}
        />
      )}
    </div>
  );
};
