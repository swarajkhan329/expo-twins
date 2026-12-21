import React, { useState } from 'react';
import {
  Lock,
  Palette,
  Bot,
  Users,
  Send,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { AgentOpenness, BoothData, LeadRecord } from '../types/pureexpo';
import { generateSimulatedAgentReply } from '../utils/validators';

interface ExhibitorPortalViewProps {
  booths: BoothData[];
  leads: LeadRecord[];
  onUpdateBooth: (id: string, patch: Partial<BoothData>) => void;
}

const ACCENT_SWATCHES = ['#1D4ED8', '#0F766E', '#334155', '#B45309', '#1E40AF', '#7C2D12'];

export const ExhibitorPortalView: React.FC<ExhibitorPortalViewProps> = ({
  booths,
  leads,
  onUpdateBooth,
}) => {
  const [activeTab, setActiveTab] = useState<'decoration' | 'agent' | 'leads'>('decoration');
  const [boothId, setBoothId] = useState<string>(booths[0]?.id ?? '');
  const [testPrompt, setTestPrompt] = useState('');
  const [testReply, setTestReply] = useState<string | null>(null);

  const booth = booths.find((b) => b.id === boothId) ?? booths[0];
  if (!booth) return null;

  const maxOffsetX = Math.max(0.5, booth.width / 2 - 1.2);
  const maxOffsetZ = Math.max(0.5, booth.depth / 2 - 1.2);
  const offsetExceeded =
    Math.abs(booth.equipmentOffsetX) > maxOffsetX || Math.abs(booth.equipmentOffsetZ) > maxOffsetZ;

  const boothLeads = leads.filter((l) => l.boothId === booth.id);

  return (
    <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-6">
      {/* Header & Tenant Selector */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500 font-medium">Exhibitor Portal · 授权区域经营后台</p>
          <h1 className="font-display font-bold text-2xl text-slate-900 mt-1">
            {booth.companyName} 数字展厅管理
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-600">当前切换租户展位</label>
          <select
            value={booth.id}
            onChange={(e) => {
              setBoothId(e.target.value);
              setTestReply(null);
            }}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          >
            {booths.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.companyName} ({b.tier})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-lg w-fit mt-5">
        <button
          onClick={() => setActiveTab('decoration')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'decoration' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          展位装修与边界
        </button>
        <button
          onClick={() => setActiveTab('agent')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'agent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          Agent Studio
        </button>
        <button
          onClick={() => setActiveTab('leads')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'leads' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          线索与数据分析
          <span className="font-mono text-slate-500 ml-1 tabular-nums">{boothLeads.length}</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="mt-6">
        {activeTab === 'decoration' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Editable Authorized Properties */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900">授权装修配置</h2>
                <p className="text-xs text-slate-500 mt-1">
                  修改会实时同步至 3D Exhibition World，并在渲染时接受包围盒越界校验。
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">品牌显示名称</label>
                  <input
                    value={booth.companyName}
                    onChange={(e) => onUpdateBooth(booth.id, { companyName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">官方允许模板</label>
                  <input
                    value={booth.templateName}
                    onChange={(e) => onUpdateBooth(booth.id, { templateName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">主屏幕展示标题</label>
                <input
                  value={booth.screenHeadline}
                  onChange={(e) => onUpdateBooth(booth.id, { screenHeadline: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">品牌主色</label>
                <div className="flex items-center gap-2.5">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => onUpdateBooth(booth.id, { accentColor: hex })}
                      aria-label={`选择品牌色 ${hex}`}
                      className={`w-7 h-7 rounded-md cursor-pointer transition-transform ${
                        booth.accentColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <span className="text-xs font-mono text-slate-500 ml-2">{booth.accentColor}</span>
                </div>
              </div>

              {/* Local equipment offset with live boundary check */}
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">设备局部偏移（相对展位中心）</h3>
                  {offsetExceeded ? (
                    <span className="flex items-center gap-1 text-xs font-medium text-red-700">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      越界告警（拦截风险）
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      在授权边界内
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1 tabular-nums">
                      <span>局部偏移 X</span>
                      <span className="font-mono">{booth.equipmentOffsetX.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      min={-(booth.width / 2)}
                      max={booth.width / 2}
                      step={0.2}
                      value={booth.equipmentOffsetX}
                      onChange={(e) => onUpdateBooth(booth.id, { equipmentOffsetX: Number(e.target.value) })}
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1 tabular-nums">
                      <span>局部偏移 Z</span>
                      <span className="font-mono">{booth.equipmentOffsetZ.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      min={-(booth.depth / 2)}
                      max={booth.depth / 2}
                      step={0.2}
                      value={booth.equipmentOffsetZ}
                      onChange={(e) => onUpdateBooth(booth.id, { equipmentOffsetZ: Number(e.target.value) })}
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  可将滑块拖至边缘以测试边界校验拦截逻辑。安全建议范围：X/Z ∈ [−{maxOffsetX.toFixed(1)}m, +{maxOffsetX.toFixed(1)}m]。
                </p>
              </div>
            </div>

            {/* Right: Locked Official Boundaries (RBAC Enforcement Demo) */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center gap-2 text-slate-900">
                <Lock className="w-4 h-4 text-slate-500" />
                <h2 className="font-display font-semibold text-base">官方锁定空间参数（只读）</h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                依据《PureExpo 空间标准与权限边界规范》，展位世界坐标、尺寸、限高与公共通道净宽由平台官方统一管理，厂商管理员不可越权修改。如需调整请向官方提交工单。
              </p>

              <dl className="divide-y divide-slate-100 border border-slate-200 rounded-md text-xs font-mono tabular-nums">
                <div className="px-3.5 py-2.5 flex justify-between bg-slate-50">
                  <dt className="text-slate-500 font-sans">展位编号 / 等级</dt>
                  <dd className="text-slate-900 font-semibold">{booth.code} · {booth.tier}</dd>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <dt className="text-slate-500 font-sans">占地尺寸（米）</dt>
                  <dd className="text-slate-900">{booth.width}m × {booth.depth}m ({booth.width * booth.depth} m²)</dd>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <dt className="text-slate-500 font-sans">最大净高限制</dt>
                  <dd className="text-slate-900">{booth.height.toFixed(1)} m</dd>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <dt className="text-slate-500 font-sans">世界坐标 (X, Y, Z)</dt>
                  <dd className="text-slate-900">[{booth.posX.toFixed(1)}, 0.0, {booth.posZ.toFixed(1)}]</dd>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <dt className="text-slate-500 font-sans">canMove / canResize</dt>
                  <dd className="text-red-700 font-semibold">false / false</dd>
                </div>
              </dl>
            </div>
          </div>
        )}

        {activeTab === 'agent' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900">Agent Studio 配置</h2>
                <p className="text-xs text-slate-500 mt-1">
                  支持三级开放模式，严禁在前端或资源包中保存长期 LLM API Key。
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">接入开放度等级</label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'Level 1', desc: '可视化人设与知识库' },
                    { id: 'Level 2', desc: 'API / Webhook 业务联动' },
                    { id: 'Level 3', desc: '自定义 Agent Runtime' },
                  ] as Array<{ id: AgentOpenness; desc: string }>).map((lvl) => (
                    <button
                      key={lvl.id}
                      onClick={() =>
                        onUpdateBooth(booth.id, { agent: { ...booth.agent, openness: lvl.id } })
                      }
                      className={`p-3 text-left rounded-md border transition-colors cursor-pointer ${
                        booth.agent.openness === lvl.id
                          ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900">{lvl.id}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{lvl.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">接待员名称</label>
                  <input
                    value={booth.agent.name}
                    onChange={(e) =>
                      onUpdateBooth(booth.id, { agent: { ...booth.agent, name: e.target.value } })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">接待风格</label>
                  <input
                    value={booth.agent.personality}
                    onChange={(e) =>
                      onUpdateBooth(booth.id, { agent: { ...booth.agent, personality: e.target.value } })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">进馆主动问候语</label>
                <textarea
                  rows={3}
                  value={booth.agent.greeting}
                  onChange={(e) =>
                    onUpdateBooth(booth.id, { agent: { ...booth.agent, greeting: e.target.value } })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">转人工规则（Human Handoff）</label>
                <input
                  value={booth.agent.handoffThreshold}
                  onChange={(e) =>
                    onUpdateBooth(booth.id, { agent: { ...booth.agent, handoffThreshold: e.target.value } })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              {booth.agent.openness !== 'Level 1' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    外部 Webhook / Agent Connector Endpoint
                  </label>
                  <input
                    value={booth.agent.endpointUrl}
                    onChange={(e) =>
                      onUpdateBooth(booth.id, { agent: { ...booth.agent, endpointUrl: e.target.value } })
                    }
                    placeholder="https://api.your-company.example/agent-hook"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
              )}
            </div>

            {/* Right: Live Test Bench */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <h2 className="font-display font-semibold text-base text-slate-900">实时测试台</h2>
              <p className="text-xs text-slate-500">基于当前展位产品目录验证回复逻辑。</p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!testPrompt.trim()) return;
                  setTestReply(generateSimulatedAgentReply(booth, testPrompt));
                }}
                className="flex gap-2"
              >
                <input
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                  placeholder="例如：你们的参考价格和交期是多少？"
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-[#1D4ED8] text-white rounded-md hover:bg-[#1E40AF] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 whitespace-pre-wrap leading-relaxed min-h-[140px]">
                {testReply ?? `默认开场白：\n${booth.agent.greeting}`}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'leads' && (
          <div className="space-y-5">
            {/* Simple KPI strip (clean typography, tabular nums) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: '当前展位线索', value: String(boothLeads.length) },
                { label: '平台总线索数', value: String(leads.length) },
                { label: '已授权产品 SKU', value: String(booth.products.length) },
                {
                  label: '已授能力项',
                  value: `${Object.values(booth.capabilitiesGranted).filter(Boolean).length} / 10`,
                },
              ].map((stat) => (
                <div key={stat.label} className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">{stat.label}</div>
                  <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{stat.value}</div>
                </div>
              ))}
            </div>

            {/* Leads Table */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-slate-900">商务采购线索记录</h2>
                <span className="text-xs text-slate-500">在 3D World 展位抽屉提交的线索会实时出现在此</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">展位</th>
                      <th className="px-5 py-2.5 font-medium">访客 / 企业</th>
                      <th className="px-5 py-2.5 font-medium">意向摘要</th>
                      <th className="px-5 py-2.5 font-medium">来源</th>
                      <th className="px-5 py-2.5 font-medium">状态</th>
                      <th className="px-5 py-2.5 font-medium text-right">时间</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {leads.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                          暂无线索记录。前往 3D World 点击任意展位即可提交预约测试。
                        </td>
                      </tr>
                    ) : (
                      leads.map((lead) => (
                        <tr key={lead.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3 font-mono font-semibold text-slate-900">{lead.boothCode}</td>
                          <td className="px-5 py-3">
                            <div className="font-medium text-slate-900">{lead.visitorName}</div>
                            <div className="text-slate-500">{lead.visitorOrg}</div>
                          </td>
                          <td className="px-5 py-3 text-slate-700 max-w-xs">{lead.interest}</td>
                          <td className="px-5 py-3 text-slate-600">{lead.source}</td>
                          <td className="px-5 py-3 font-medium text-slate-900">{lead.status}</td>
                          <td className="px-5 py-3 text-right font-mono text-slate-500 tabular-nums">{lead.createdAt}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
