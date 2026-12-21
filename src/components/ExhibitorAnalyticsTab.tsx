import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  FunnelChart,
  Funnel,
  Cell,
  LabelList,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Download } from 'lucide-react';
import { BoothData, LeadRecord } from '../types/pureexpo';
import { AnalyticsRange, buildAnalyticsDataset } from '../data/analyticsData';
import { useLang } from '../i18n/LanguageContext';

interface ExhibitorAnalyticsTabProps {
  booth: BoothData;
  booths: BoothData[];
  leads: LeadRecord[];
}

export const ExhibitorAnalyticsTab: React.FC<ExhibitorAnalyticsTabProps> = ({
  booth,
  booths,
  leads,
}) => {
  const { lang, t } = useLang();
  const [range, setRange] = useState<AnalyticsRange>('14d');
  const [scope, setScope] = useState<'booth' | 'all'>('booth');
  const [showUnique, setShowUnique] = useState(true);
  const [showLeadsLine, setShowLeadsLine] = useState(true);

  const data = useMemo(
    () =>
      buildAnalyticsDataset({
        selectedBooth: booth,
        allBooths: booths,
        leads,
        scope,
        range,
      }),
    [booth, booths, leads, scope, range]
  );

  const funnelData = useMemo(
    () =>
      data.funnel.map((stage) => ({
        ...stage,
        displayName: lang === 'zh' ? stage.nameZh : stage.nameEn,
      })),
    [data.funnel, lang]
  );

  const handleExportCsv = () => {
    const header = [
      'date',
      'visitors',
      'unique_visitors',
      'product_views',
      'agent_chats',
      'video_calls',
      'leads_agent',
      'leads_video',
      'leads_form',
      'total_leads',
      'avg_dwell_min',
    ].join(',');
    const rows = data.daily.map((d) =>
      [
        d.dateKey,
        d.visitors,
        d.uniqueVisitors,
        d.productViews,
        d.agentChats,
        d.videoCalls,
        d.leadsAgent,
        d.leadsVideo,
        d.leadsForm,
        d.totalLeads,
        d.avgDwellMin,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pureexpo-analytics-${scope === 'all' ? 'all-booths' : booth.code}-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rangeOptions: Array<{ id: AnalyticsRange; labelZh: string; labelEn: string }> = [
    { id: '7d', labelZh: '近 7 天', labelEn: '7D' },
    { id: '14d', labelZh: '近 14 天', labelEn: '14D' },
    { id: '30d', labelZh: '近 30 天', labelEn: '30D' },
  ];

  const formatDelta = (val: number) => `${val >= 0 ? '+' : ''}${val.toFixed(1)}%`;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-lg">
            <button
              onClick={() => setScope('booth')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scope === 'booth' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t(`当前展位 (${booth.code})`, `This Booth (${booth.code})`)}
            </button>
            <button
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('全馆汇总', 'All Booths')}
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-lg">
            {rangeOptions.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  range === opt.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(opt.labelZh, opt.labelEn)}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handleExportCsv}
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {t('导出 CSV', 'Export CSV')}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs text-slate-500">{t('总访问人次', 'Total Visits')}</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {data.kpis.visitors.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            <span className={data.kpis.visitorDeltaPct >= 0 ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
              {formatDelta(data.kpis.visitorDeltaPct)}
            </span>{' '}
            {t('较前半周期', 'vs prior half')}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500">{t('独立访客', 'Unique Visitors')}</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {data.kpis.uniqueVisitors.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {t('平均停留', 'Avg dwell')} {data.kpis.avgDwellMin} min
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500">{t('互动会话（AI + 视频）', 'Engaged Sessions')}</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {data.kpis.engagedCount.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {data.kpis.visitors > 0 ? ((data.kpis.engagedCount / data.kpis.visitors) * 100).toFixed(1) : '0.0'}%{' '}
            {t('访客互动率', 'engagement rate')}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500">{t('留资线索与转化率', 'Leads & Conversion')}</div>
          <div className="flex items-baseline gap-2.5 mt-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {data.kpis.totalLeads.toLocaleString()}
            </span>
            <span className="font-mono text-sm font-medium text-[#1D4ED8] tabular-nums">
              {data.kpis.conversionRate}%
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            <span className={data.kpis.leadDeltaPct >= 0 ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
              {formatDelta(data.kpis.leadDeltaPct)}
            </span>
            {data.kpis.liveAddedCount > 0 && (
              <>
                {' · '}
                {t(`含实时新增 ${data.kpis.liveAddedCount} 条`, `+${data.kpis.liveAddedCount} live`)}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Daily Visitor Traffic */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                {t('每日访客流量趋势', 'Daily Visitor Traffic')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {scope === 'all'
                  ? t(`覆盖 ${booths.length} 个已分配展位`, `Across ${booths.length} allocated booths`)
                  : `${booth.code} · ${booth.companyName}`}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={() => setShowUnique((v) => !v)}
                className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  showUnique
                    ? 'border-[#0F766E] bg-[#0F766E]/5 text-[#0F766E] font-medium'
                    : 'border-slate-200 text-slate-500 hover:text-slate-800'
                }`}
              >
                {t('独立访客', 'Unique')}
              </button>
              <button
                onClick={() => setShowLeadsLine((v) => !v)}
                className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  showLeadsLine
                    ? 'border-[#B45309] bg-[#B45309]/5 text-[#B45309] font-medium'
                    : 'border-slate-200 text-slate-500 hover:text-slate-800'
                }`}
              >
                {t('留资数', 'Leads')}
              </button>
            </div>
          </div>

          <div className="h-[300px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.daily} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="pureexpoVisitsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="pureexpoUniqueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F766E" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#0F766E" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                {showLeadsLine && (
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 11, fill: '#B45309' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    width={32}
                  />
                )}
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #1E293B',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                  itemStyle={{ color: '#F8FAFC', padding: '1px 0' }}
                  labelStyle={{ color: '#94A3B8', marginBottom: '4px', fontFamily: 'JetBrains Mono, monospace' }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="visitors"
                  name={t('总访问人次', 'Total Visits')}
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="url(#pureexpoVisitsGrad)"
                  activeDot={{ r: 4, fill: '#1D4ED8', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
                {showUnique && (
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="uniqueVisitors"
                    name={t('独立访客', 'Unique Visitors')}
                    stroke="#0F766E"
                    strokeWidth={1.75}
                    fill="url(#pureexpoUniqueGrad)"
                  />
                )}
                {showLeadsLine && (
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="totalLeads"
                    name={t('当日留资线索', 'Daily Leads')}
                    stroke="#B45309"
                    strokeWidth={1.75}
                    fill="transparent"
                    dot={{ r: 2, fill: '#B45309' }}
                    activeDot={{ r: 4, fill: '#B45309', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Lead Conversion Funnel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="font-display font-semibold text-base text-slate-900">
              {t('线索转化漏斗', 'Lead Conversion Funnel')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('从展位进场到高意向采购线索的逐级流失', 'Stage-by-stage drop-off from visit to qualified lead')}
            </p>
          </div>

          <div className="h-[220px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <FunnelChart margin={{ top: 4, right: 16, left: 16, bottom: 4 }}>
                <Tooltip
                  formatter={(value: unknown, _name: unknown, item: { payload?: { shareOfTop?: number; stepRate?: number; displayName?: string } }) => {
                    const num = Number(value ?? 0).toLocaleString();
                    const pct = item?.payload?.shareOfTop ?? 0;
                    const step = item?.payload?.stepRate ?? 0;
                    return [
                      `${num} (${pct}% ${t('占顶部', 'of top')} · ${step}% ${t('上一步转化', 'step')})`,
                      item?.payload?.displayName ?? '',
                    ];
                  }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #1E293B',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                  itemStyle={{ color: '#F8FAFC' }}
                />
                <Funnel dataKey="value" nameKey="displayName" data={funnelData} isAnimationActive>
                  {funnelData.map((entry) => (
                    <Cell key={entry.key} fill={entry.fill} />
                  ))}
                  <LabelList
                    position="center"
                    fill="#FFFFFF"
                    stroke="none"
                    dataKey="value"
                    formatter={(val: unknown) => Number(val ?? 0).toLocaleString()}
                    style={{ fontSize: '11px', fontWeight: 600, fontFamily: 'JetBrains Mono, monospace' }}
                  />
                </Funnel>
              </FunnelChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 divide-y divide-slate-100 text-xs">
            {funnelData.map((st, idx) => (
              <div key={st.key} className="py-1.5 flex items-center justify-between gap-2 tabular-nums">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: st.fill }}
                    aria-hidden="true"
                  />
                  <span className="text-slate-700 truncate">{st.displayName}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono">
                  <span className="text-slate-900 font-semibold">{st.value.toLocaleString()}</span>
                  <span className="text-slate-500 w-12 text-right">
                    {idx === 0 ? '100%' : `${st.stepRate}%`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Secondary Row: Daily Leads by Channel + Summary Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="font-display font-semibold text-base text-slate-900">
              {t('分渠道每日留资构成', 'Daily Leads by Channel')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('对比 AI 接待、实时视频与表单预约的获客分布', 'Compare lead volume across AI Agent, Live Video, and Booking Form')}
            </p>
          </div>
          <div className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.daily} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #1E293B',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                  itemStyle={{ color: '#F8FAFC' }}
                  labelStyle={{ color: '#94A3B8', marginBottom: '4px', fontFamily: 'JetBrains Mono, monospace' }}
                />
                <Bar dataKey="leadsAgent" stackId="leads" name={t('AI 智能接待', 'AI Agent')} fill="#1D4ED8" radius={[0, 0, 0, 0]} />
                <Bar dataKey="leadsVideo" stackId="leads" name={t('实时视频咨询', 'Live Video')} fill="#0F766E" radius={[0, 0, 0, 0]} />
                <Bar dataKey="leadsForm" stackId="leads" name={t('预约询价表单', 'Booking Form')} fill="#475569" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display font-semibold text-base text-slate-900">
              {t('获客渠道效率对比', 'Channel Conversion Breakdown')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('按接待渠道统计会话量、线索产出与转化效率', 'Session volume, captured leads, and conversion rate by channel')}
            </p>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-2.5 font-medium">{t('渠道', 'Channel')}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{t('有效会话', 'Sessions')}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{t('线索数', 'Leads')}</th>
                  <th className="px-5 py-2.5 font-medium text-right">{t('转化率', 'Conv. Rate')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.channels.map((ch) => (
                  <tr key={ch.key} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: ch.color }}
                          aria-hidden="true"
                        />
                        {t(ch.labelZh, ch.labelEn)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                      {ch.sessions.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {ch.leads.toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[#1D4ED8] font-medium tabular-nums">
                      {ch.conversionRate.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
            {t(
              '统计基于当前展位模拟演示流量；在 3D 展厅保存新报价线索会实时计入今日数据。',
              'Baseline traffic is modeled per booth tier; saving a new quote lead in the 3D showroom updates today’s totals live.'
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
