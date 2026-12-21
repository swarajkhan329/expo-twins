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
} from 'lucide-react';
import { BoothData, HALL_SPECS, HallId, LeadRecord } from '../types/pureexpo';
import { ExhibitionScene3D } from './ExhibitionScene3D';
import { degToQuaternionY, generateSimulatedAgentReply } from '../utils/validators';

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
  const [drawerTab, setDrawerTab] = useState<'overview' | 'agent' | 'video'>('overview');
  const [chatInput, setChatInput] = useState('');
  const [chatLog, setChatLog] = useState<Record<string, ChatMessage[]>>({});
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
    }
  }, [selectedBoothId]);

  const handleSendChat = (textOverride?: string) => {
    if (!selectedBooth) return;
    const text = (textOverride ?? chatInput).trim();
    if (!text) return;
    const reply = generateSimulatedAgentReply(selectedBooth, text);
    setChatLog((prev) => ({
      ...prev,
      [selectedBooth.id]: [
        ...(prev[selectedBooth.id] ?? [{ role: 'agent', text: selectedBooth.agent.greeting }]),
        { role: 'visitor', text },
        { role: 'agent', text: reply },
      ],
    }));
    if (!textOverride) setChatInput('');
  };

  const handleLeadSubmit = (e: React.FormEvent, source: 'AI Agent' | 'Live Video' | 'Booking Form') => {
    e.preventDefault();
    if (!selectedBooth || !leadName.trim() || !leadEmail.trim()) return;
    onSubmitLead({
      boothId: selectedBooth.id,
      boothCode: selectedBooth.code,
      companyName: selectedBooth.companyName,
      visitorName: leadName.trim(),
      visitorOrg: leadOrg.trim() || '未填写企业',
      email: leadEmail.trim(),
      interest: leadNote.trim() || `${selectedBooth.screenHeadline} 采购与方案咨询`,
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
      {/* Main 3D Viewport */}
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

        {/* Quick booth directory strip when no booth drawer is open */}
        {!selectedBooth && (
          <div className="hidden lg:block absolute top-4 right-4 z-10 w-64 bg-white/95 border border-slate-200 rounded-lg shadow-xs overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-display font-semibold text-slate-900">
                {HALL_SPECS[activeHall].name} 展位导航
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">{hallBooths.length} 个</span>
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
              点击展位触发声明式交互与动画
            </div>
          </div>
        )}
      </div>

      {/* Right Slide-Over Booth Inspector Drawer */}
      {selectedBooth && (
        <aside className="w-full sm:w-[410px] shrink-0 h-full bg-white border-l border-slate-200 flex flex-col z-20">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <span className="font-semibold text-slate-900">{selectedBooth.code}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedBooth.tier} ({selectedBooth.width}×{selectedBooth.depth}m)</span>
                <span aria-hidden="true">·</span>
                <span>{selectedBooth.zone}</span>
              </div>
              <h2 className="font-display font-bold text-lg text-slate-900 mt-1 truncate">
                {selectedBooth.companyName}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{selectedBooth.industry}</p>
            </div>
            <button
              onClick={() => onSelectBooth(null)}
              aria-label="关闭展位面板"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Tabs (Overview / Mode A Agent / Mode B-C Video) */}
          <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50/70">
            <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-200/70 rounded-md">
              <button
                onClick={() => setDrawerTab('overview')}
                className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'overview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                展品规格
              </button>
              <button
                onClick={() => setDrawerTab('agent')}
                className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'agent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                AI 接待
              </button>
              <button
                onClick={() => setDrawerTab('video')}
                className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'video' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                视频直播
              </button>
            </div>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {drawerTab === 'overview' && (
              <>
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">主展品声明式动作</p>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">{selectedBooth.screenHeadline}</p>
                  </div>
                  <button
                    onClick={() => onToggleAnimation(selectedBooth.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {selectedBooth.animationActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {selectedBooth.animationActive ? '暂停演示' : '播放动画'}
                  </button>
                </div>

                {/* Spatial Metadata */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-2">空间坐标与已安装资源包</h3>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-mono bg-slate-50 p-3 rounded-md border border-slate-200 tabular-nums">
                    <div>
                      <dt className="text-slate-500 font-sans">世界位置 (m)</dt>
                      <dd className="text-slate-900 mt-0.5">
                        [{selectedBooth.posX.toFixed(1)}, 0.0, {selectedBooth.posZ.toFixed(1)}]
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-sans">限高净空</dt>
                      <dd className="text-slate-900 mt-0.5">{selectedBooth.height.toFixed(1)} m</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500 font-sans">旋转四元数 [x, y, z, w]</dt>
                      <dd className="text-slate-900 mt-0.5">
                        [{degToQuaternionY(selectedBooth.rotY).join(', ')}]
                      </dd>
                    </div>
                    <div className="col-span-2 pt-1 border-t border-slate-200">
                      <dt className="text-slate-500 font-sans">锁定 PRP 版本</dt>
                      <dd className="text-slate-900 mt-0.5">
                        {selectedBooth.installedPackageId}@{selectedBooth.installedPackageVersion}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Product Catalog */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 mb-2.5">授权产品目录</h3>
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
                          <span>交期 {prod.leadTime}</span>
                          <span aria-hidden="true">·</span>
                          <span>{prod.stockStatus}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Booking Form */}
                <div className="pt-2 border-t border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    预约演示 / 提交询价线索
                  </h3>
                  {leadSaved ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md flex items-center gap-2 text-xs text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>已写入企业线索库（可在 Exhibitor 后台查看）。</span>
                    </div>
                  ) : (
                    <form onSubmit={(e) => handleLeadSubmit(e, 'Booking Form')} className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          required
                          value={leadName}
                          onChange={(e) => setLeadName(e.target.value)}
                          placeholder="姓名 *"
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                        />
                        <input
                          value={leadOrg}
                          onChange={(e) => setLeadOrg(e.target.value)}
                          placeholder="所属企业"
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                      <input
                        required
                        type="email"
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        placeholder="工作邮箱 *"
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <input
                        value={leadNote}
                        onChange={(e) => setLeadNote(e.target.value)}
                        placeholder="采购数量或工况需求（可选）"
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                      >
                        提交商务询价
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
                    Mode A · 本地知识库协议模拟（无需外部大模型密钥）
                  </p>
                </div>

                {/* Quick prompts */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {['核心规格参数？', '参考价格区间？', '当前现货与交期？', '转接人工销售'].map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => handleSendChat(prompt)}
                      className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {/* Chat transcript */}
                <div className="flex-1 space-y-2.5 overflow-y-auto pr-1 max-h-[340px]">
                  {(chatLog[selectedBooth.id] ?? [{ role: 'agent', text: selectedBooth.agent.greeting }]).map(
                    (msg, i) => (
                      <div
                        key={i}
                        className={`p-3 rounded-md text-xs leading-relaxed whitespace-pre-wrap ${
                          msg.role === 'visitor'
                            ? 'bg-[#1D4ED8] text-white ml-8'
                            : 'bg-slate-100 text-slate-800 mr-6'
                        }`}
                      >
                        {msg.text}
                      </div>
                    )
                  )}
                </div>

                {/* Composer */}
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
                    placeholder="输入产品参数、交期或报价问题..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    type="submit"
                    aria-label="发送消息"
                    className="p-2 text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}

            {drawerTab === 'video' && (
              <div className="space-y-5">
                {/* Mode B: LiveKit 1:1 Consultation */}
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">Mode B · 人工实时视频咨询</span>
                    <span
                      className={`text-xs font-medium ${
                        selectedBooth.repAvailable ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {selectedBooth.repAvailable ? '坐席在线' : '当前离线'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5">{selectedBooth.onlineSalesRep}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    架构：LiveKit SFU 双向音视频（独立于 3D 渲染服务器转发）。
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
                          {selectedBooth.repAvailable ? '模拟发起 LiveKit 视频通话' : '坐席离线，前往预约表单'}
                        </button>
                      )}
                      {rtcState === 'connecting' && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 text-center">
                          正在向服务端申请短期 Room Token...
                        </div>
                      )}
                      {rtcState === 'connected' && (
                        <div className="space-y-2.5">
                          <div className="bg-slate-900 text-white rounded-md p-4 text-center">
                            <p className="text-xs font-mono text-slate-300">ROOM: booth-{selectedBooth.code.toLowerCase()}</p>
                            <p className="text-sm font-medium mt-1">已连接至 {selectedBooth.onlineSalesRep}</p>
                            <p className="text-[11px] text-slate-400 mt-1">原型演示：实际生产环境渲染 WebRTC 远端画面</p>
                          </div>
                          <button
                            onClick={() => setRtcState('idle')}
                            className="w-full py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            结束通话
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 p-2.5 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
                      当前展位未授予 <code className="font-mono">video.call</code> 能力授权（Default Deny）。
                    </div>
                  )}
                </div>

                {/* Mode C: RTMP / WHIP Live Stream */}
                <div className="border border-slate-200 rounded-md p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-slate-500" />
                      Mode C · 车间直播与设备远程展示
                    </span>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {selectedBooth.liveStreamViewers > 0 ? `${selectedBooth.liveStreamViewers} 人观看` : '回放'}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-800 mt-2">{selectedBooth.liveStreamTitle}</p>
                  <div className="mt-2.5 bg-slate-900 rounded-md aspect-video flex flex-col items-center justify-center text-center p-4">
                    <p className="text-xs font-mono text-slate-400">INGEST: RTMP / WHIP → CDN / HLS</p>
                    <p className="text-xs text-slate-200 mt-1.5">
                      广播分发架构，避免大规模观众消耗 SFU 带宽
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
