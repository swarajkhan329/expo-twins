import { BoothData, LeadRecord } from '../types/pureexpo';

export type AnalyticsRange = '7d' | '14d' | '30d';

export interface DailyTrafficPoint {
  dateKey: string;
  label: string;
  visitors: number;
  uniqueVisitors: number;
  productViews: number;
  agentChats: number;
  videoCalls: number;
  leadsAgent: number;
  leadsVideo: number;
  leadsForm: number;
  totalLeads: number;
  avgDwellMin: number;
}

export interface FunnelStage {
  key: 'visits' | 'productViews' | 'engaged' | 'quotes' | 'qualified';
  nameZh: string;
  nameEn: string;
  value: number;
  fill: string;
  shareOfTop: number;
  stepRate: number;
}

export interface ChannelSummaryRow {
  key: 'AI Agent' | 'Live Video' | 'Booking Form';
  labelZh: string;
  labelEn: string;
  sessions: number;
  leads: number;
  conversionRate: number;
  color: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const TIER_MULTIPLIER: Record<BoothData['tier'], number> = {
  XL: 1.85,
  L: 1.35,
  M: 0.95,
  S: 0.65,
  Custom: 1.2,
};

function formatShortDate(date: Date): { dateKey: string; label: string } {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return { dateKey: `${y}-${m}-${d}`, label: `${m}/${d}` };
}

function generateSingleBoothSeries(booth: BoothData, days: number, anchorDate: Date): DailyTrafficPoint[] {
  const tierFactor = TIER_MULTIPLIER[booth.tier] ?? 1;
  const repBoost = booth.repAvailable ? 1.2 : 0.85;
  const rand = seededRand(hashSeed(`${booth.id}-${booth.code}`));
  const out: DailyTrafficPoint[] = [];

  // Always compute over 30 days so shorter windows are exact suffixes
  const fullDays = Math.max(days, 30);
  for (let i = fullDays - 1; i >= 0; i--) {
    const dt = new Date(anchorDate);
    dt.setDate(anchorDate.getDate() - i);
    const { dateKey, label } = formatShortDate(dt);
    const dow = dt.getDay();
    const isWeekend = dow === 0 || dow === 6;
    const trend = 1 + ((fullDays - i) / fullDays) * 0.28;
    const wave = 0.85 + rand() * 0.34;
    const dayFactor = isWeekend ? 0.68 : 1.05;

    const visitors = Math.max(18, Math.round(115 * tierFactor * trend * wave * dayFactor));
    const uniqueVisitors = Math.max(14, Math.round(visitors * (0.68 + rand() * 0.1)));
    const productViews = Math.max(10, Math.round(uniqueVisitors * (0.58 + rand() * 0.14)));
    const agentChats = Math.max(4, Math.round(productViews * (0.34 + rand() * 0.12)));
    const videoCalls = Math.max(
      0,
      Math.round(productViews * repBoost * (booth.capabilitiesGranted['video.call'] ? 0.12 + rand() * 0.08 : 0.01))
    );

    const leadsAgent = Math.max(0, Math.round(agentChats * (0.14 + rand() * 0.09)));
    const leadsVideo = Math.max(0, Math.round(videoCalls * (0.28 + rand() * 0.18)));
    const leadsForm = Math.max(0, Math.round(productViews * (0.04 + rand() * 0.04)));

    out.push({
      dateKey,
      label,
      visitors,
      uniqueVisitors,
      productViews,
      agentChats,
      videoCalls,
      leadsAgent,
      leadsVideo,
      leadsForm,
      totalLeads: leadsAgent + leadsVideo + leadsForm,
      avgDwellMin: Number((3.1 + rand() * 2.4 * tierFactor * 0.7).toFixed(1)),
    });
  }

  return out.slice(out.length - days);
}

export function buildAnalyticsDataset(params: {
  selectedBooth: BoothData;
  allBooths: BoothData[];
  leads: LeadRecord[];
  scope: 'booth' | 'all';
  range: AnalyticsRange;
}) {
  const { selectedBooth, allBooths, leads, scope, range } = params;
  const days = range === '7d' ? 7 : range === '14d' ? 14 : 30;
  // Anchor to current demo timeline (2026-12-21) matching seed leads
  const anchor = new Date(2026, 11, 21);

  const targetBooths = scope === 'all' ? allBooths : [selectedBooth];
  const targetIds = new Set(targetBooths.map((b) => b.id));
  const scopedLeads = leads.filter((l) => targetIds.has(l.boothId));

  // Aggregate daily series across target booths
  const dailyMap = new Map<string, DailyTrafficPoint>();
  const orderedKeys: string[] = [];

  for (const b of targetBooths) {
    const series = generateSingleBoothSeries(b, days, anchor);
    for (const pt of series) {
      if (!dailyMap.has(pt.dateKey)) {
        dailyMap.set(pt.dateKey, { ...pt });
        orderedKeys.push(pt.dateKey);
      } else {
        const cur = dailyMap.get(pt.dateKey)!;
        cur.visitors += pt.visitors;
        cur.uniqueVisitors += pt.uniqueVisitors;
        cur.productViews += pt.productViews;
        cur.agentChats += pt.agentChats;
        cur.videoCalls += pt.videoCalls;
        cur.leadsAgent += pt.leadsAgent;
        cur.leadsVideo += pt.leadsVideo;
        cur.leadsForm += pt.leadsForm;
        cur.totalLeads += pt.totalLeads;
        cur.avgDwellMin = Number(((cur.avgDwellMin + pt.avgDwellMin) / 2).toFixed(1));
      }
    }
  }

  const daily = orderedKeys.map((k) => dailyMap.get(k)!);

  // Merge newly saved live leads (beyond the 3 seeded IDs) onto the latest day so user actions visibly affect charts
  const seededIds = new Set(['lead-1001', 'lead-1002', 'lead-1003']);
  const liveAddedLeads = scopedLeads.filter((l) => !seededIds.has(l.id));
  if (liveAddedLeads.length > 0 && daily.length > 0) {
    const last = daily[daily.length - 1];
    for (const lead of liveAddedLeads) {
      if (lead.source === 'AI Agent') last.leadsAgent += 1;
      else if (lead.source === 'Live Video') last.leadsVideo += 1;
      else last.leadsForm += 1;
      last.totalLeads += 1;
    }
  }

  const sum = daily.reduce(
    (acc, d) => {
      acc.visitors += d.visitors;
      acc.uniqueVisitors += d.uniqueVisitors;
      acc.productViews += d.productViews;
      acc.agentChats += d.agentChats;
      acc.videoCalls += d.videoCalls;
      acc.leadsAgent += d.leadsAgent;
      acc.leadsVideo += d.leadsVideo;
      acc.leadsForm += d.leadsForm;
      acc.totalLeads += d.totalLeads;
      acc.dwellSum += d.avgDwellMin;
      return acc;
    },
    {
      visitors: 0,
      uniqueVisitors: 0,
      productViews: 0,
      agentChats: 0,
      videoCalls: 0,
      leadsAgent: 0,
      leadsVideo: 0,
      leadsForm: 0,
      totalLeads: 0,
      dwellSum: 0,
    }
  );

  // Compute period-over-period delta (second half vs first half of selected window)
  const mid = Math.max(1, Math.floor(daily.length / 2));
  const firstHalfVisitors = daily.slice(0, mid).reduce((s, d) => s + d.visitors, 0);
  const secondHalfVisitors = daily.slice(mid).reduce((s, d) => s + d.visitors, 0);
  const visitorDeltaPct =
    firstHalfVisitors > 0 ? ((secondHalfVisitors - firstHalfVisitors) / firstHalfVisitors) * 100 : 0;

  const firstHalfLeads = daily.slice(0, mid).reduce((s, d) => s + d.totalLeads, 0);
  const secondHalfLeads = daily.slice(mid).reduce((s, d) => s + d.totalLeads, 0);
  const leadDeltaPct = firstHalfLeads > 0 ? ((secondHalfLeads - firstHalfLeads) / firstHalfLeads) * 100 : 0;

  const engagedCount = sum.agentChats + sum.videoCalls;
  const quoteRequests = Math.max(sum.totalLeads + Math.round(sum.totalLeads * 0.45), liveAddedLeads.length);
  const qualifiedCount = Math.min(
    sum.totalLeads,
    Math.max(1, Math.round(sum.totalLeads * 0.62) + liveAddedLeads.length)
  );

  const rawStages = [
    { key: 'visits' as const, nameZh: '展位总访问', nameEn: 'Booth Visits', value: sum.visitors, fill: '#1E3A8A' },
    { key: 'productViews' as const, nameZh: '产品详情浏览', nameEn: 'Product Views', value: sum.productViews, fill: '#1D4ED8' },
    { key: 'engaged' as const, nameZh: 'AI / 视频互动', nameEn: 'Engaged Chats', value: engagedCount, fill: '#0F766E' },
    { key: 'quotes' as const, nameZh: '报价与预约请求', nameEn: 'Quote Requests', value: quoteRequests, fill: '#334155' },
    { key: 'qualified' as const, nameZh: '高意向留资线索', nameEn: 'Qualified Leads', value: qualifiedCount, fill: '#047857' },
  ];

  const topValue = rawStages[0].value || 1;
  const funnel: FunnelStage[] = rawStages.map((st, idx) => {
    const prevValue = idx === 0 ? st.value : rawStages[idx - 1].value || 1;
    return {
      ...st,
      shareOfTop: Number(((st.value / topValue) * 100).toFixed(1)),
      stepRate: idx === 0 ? 100 : Number(((st.value / prevValue) * 100).toFixed(1)),
    };
  });

  const formSessions = Math.max(sum.leadsForm * 3, Math.round(sum.productViews * 0.14));
  const channels: ChannelSummaryRow[] = [
    {
      key: 'AI Agent',
      labelZh: 'AI 智能接待',
      labelEn: 'AI Agent',
      sessions: sum.agentChats,
      leads: sum.leadsAgent,
      conversionRate: sum.agentChats > 0 ? Number(((sum.leadsAgent / sum.agentChats) * 100).toFixed(1)) : 0,
      color: '#1D4ED8',
    },
    {
      key: 'Live Video',
      labelZh: '实时视频咨询',
      labelEn: 'Live Video',
      sessions: sum.videoCalls,
      leads: sum.leadsVideo,
      conversionRate: sum.videoCalls > 0 ? Number(((sum.leadsVideo / sum.videoCalls) * 100).toFixed(1)) : 0,
      color: '#0F766E',
    },
    {
      key: 'Booking Form',
      labelZh: '预约询价表单',
      labelEn: 'Booking Form',
      sessions: formSessions,
      leads: sum.leadsForm,
      conversionRate: formSessions > 0 ? Number(((sum.leadsForm / formSessions) * 100).toFixed(1)) : 0,
      color: '#475569',
    },
  ];

  return {
    daily,
    funnel,
    channels,
    kpis: {
      visitors: sum.visitors,
      uniqueVisitors: sum.uniqueVisitors,
      engagedCount,
      totalLeads: sum.totalLeads,
      conversionRate: sum.visitors > 0 ? Number(((sum.totalLeads / sum.visitors) * 100).toFixed(2)) : 0,
      avgDwellMin: daily.length > 0 ? Number((sum.dwellSum / daily.length).toFixed(1)) : 0,
      visitorDeltaPct: Number(visitorDeltaPct.toFixed(1)),
      leadDeltaPct: Number(leadDeltaPct.toFixed(1)),
      liveAddedCount: liveAddedLeads.length,
    },
  };
}
