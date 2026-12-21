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
} from 'lucide-react';
import { BoothData, HALL_SPECS, HallId, LeadRecord } from '../types/pureexpo';
import { ExhibitionScene3D } from './ExhibitionScene3D';
import { degToQuaternionY } from '../utils/validators';
import { AgentTurnContext, QuoteDraft, runAgentTurn } from '../utils/quotingAgent';
import { useLang } from '../i18n/LanguageContext';

interface WorldVisitorViewProps {
  booths: BoothData[];
  activeHall: HallId;
  onChangeHall: (hall: HallId) => void;
  selectedBoothId: string | null;
  onSelectBooth: (id: string | null) => void;
  onToggleAnimation: (boothId: string) => void;
  onSubmitLead: (lead: Omit<LeadRecord, 'id' | 'createdAt' | 'status'>) => void;
}

interface ChatMessage {
  role: 'agent' | 'visitor';
  text: string;
  quote?: QuoteDraft;
  savedLead?: boolean;
}

export const WorldVisitorView: React.FC<WorldVisitorViewProps> = ({
  booths,
  activeHall,
  onChangeHall,
  selectedBoothId,
  onSelectBooth,
  onToggleAnimation,
  onSubmitLead,
}) => {
  const { lang, t } = useLang();
  const [drawerTab, setDrawerTab] = useState<'overview' | 'agent' | 'video'>('overview');
  const [chatInput, setChatInput] = useState('');
  const [chatLog, setChatLog] = useState<Record<string, ChatMessage[]>>({});
  const [agentCtx, setAgentCtx] = useState<Record<string, AgentTurnContext>>({});
  const [rtcState, setRtcState] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [leadName, setLeadName] = useState('');
  const [leadOrg, setLeadOrg] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadNote, setLeadNote] = useState('');
  const [leadSaved, setLeadSaved] = useState(false);

  const selectedBooth = booths.find((b) => b.id === selectedBoothId) ?? null;

  useEffect(() => {
    setRtcState('idle');
    setLeadSaved(false);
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
        { role: 'agent', text: turn.reply, quote: turn.quote },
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

  const hallBooths = booths.filter((b) => b.hallId === activeHall);

  return (
    <div className="relative flex w-full h-[calc(100vh-61px)] overflow-hidden">
      <div className="relative flex-1 h-full min-w-0">
        <ExhibitionScene3D
          booths={booths}
          activeHall={activeHall}
          onChangeHall={(h) => {
            onChangeHall(h);
            onSelectBooth(null);
          }}
          selectedBoothId={selectedBoothId}
          onSelectBooth={(id) => {
            onSelectBooth(id);
            setDrawerTab('overview');
          }}
          mode="visitor"
        />

        {!selectedBooth && (
          <div className="hidden lg:block absolute top-4 right-4 z-10 w-64 bg-white/95 border border-slate-200 rounded-lg shadow-xs overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-display font-semibold text-slate-900">
                {HALL_SPECS[activeHall].name} {t('展位导航', 'Directory')}
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">{hallBooths.length}</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {hallBooths.map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    onSelectBooth(b.id);
                    setDrawerTab('overview');
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-900">{b.code}</span>
                      <span className="text-xs text-slate-500">{b.tier}</span>
                    </div>
                    <p className="text-xs text-slate-600 truncate mt-0.5">{b.companyName}</p>
                  </div>
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
            <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
              {t('点击展位触发声明式交互与动画', 'Click a booth to inspect & trigger animation')}
            </div>
          </div>
        )}
      </div>

      {selectedBooth && (
        <aside className="w-full sm:w-[420px] shrink-0 h-full bg-white border-l border-slate-200 flex flex-col z-20">
          <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <span className="font-semibold text-slate-900">{selectedBooth.code}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedBooth.tier} ({selectedBooth.width}×{selectedBooth.depth}m)</span>
              </div>
              <h2 className="font-display font-bold text-lg text-slate-900 mt-1 truncate">
                {selectedBooth.companyName}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{selectedBooth.industry}</p>
            </div>
            <button
              onClick={() => onSelectBooth(null)}
              aria-label={t('关闭展位面板', 'Close drawer')}
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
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
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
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
                    {selectedBooth.products.map((prod) => (
                      <div key={prod.id} className="p-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900">{prod.name}</span>
                          <span className="text-xs font-mono text-slate-500">{prod.sku}</span>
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
                    ))}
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
                    {t('Mode A · 多轮产品报价引擎（实时读取展位 SKU 目录）', 'Mode A · Multi-turn Quoting Engine (live booth catalog)')}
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
              <div className="space-y-5">
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">Mode B · LiveKit 1:1</span>
                    <span className={`text-xs font-medium ${selectedBooth.repAvailable ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {selectedBooth.repAvailable ? t('坐席在线', 'Online') : t('当前离线', 'Offline')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5">{selectedBooth.onlineSalesRep}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {t('独立 SFU 双向音视频转发，不经过 3D 世界服务器。', 'Dedicated SFU media plane decoupled from the 3D world server.')}
                  </p>

                  {selectedBooth.capabilitiesGranted['video.call'] ? (
                    <div className="mt-3">
                      {rtcState === 'idle' && (
                        <button
                          onClick={() => {
                            if (!selectedBooth.repAvailable) {
                              setDrawerTab('overview');
                              return;
                            }
                            setRtcState('connecting');
                            setTimeout(() => setRtcState('connected'), 700);
                          }}
                          className="w-full py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
                        >
                          {selectedBooth.repAvailable
                            ? t('模拟发起 LiveKit 视频通话', 'Start Simulated LiveKit Call')
                            : t('坐席离线，前往预约表单', 'Offline — Schedule Demo')}
                        </button>
                      )}
                      {rtcState === 'connecting' && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 text-center">
                          {t('正在申请短期 Room Token...', 'Requesting short-lived room token...')}
                        </div>
                      )}
                      {rtcState === 'connected' && (
                        <div className="space-y-2.5">
                          <div className="bg-slate-900 text-white rounded-md p-4 text-center">
                            <p className="text-xs font-mono text-slate-300">ROOM: booth-{selectedBooth.code.toLowerCase()}</p>
                            <p className="text-sm font-medium mt-1">{selectedBooth.onlineSalesRep}</p>
                          </div>
                          <button
                            onClick={() => setRtcState('idle')}
                            className="w-full py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            {t('结束通话', 'End Call')}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 p-2.5 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
                      {t('未授予 video.call 能力授权（Default Deny）。', 'video.call capability is denied for this booth.')}
                    </div>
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
    </div>
  );
};
