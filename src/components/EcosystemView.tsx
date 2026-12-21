import React, { useMemo, useState } from 'react';
import {
  FileCheck2,
  ShieldCheck,
  KeyRound,
  Store,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  ArrowRight,
} from 'lucide-react';
import {
  AuditEntry,
  BoothData,
  CAPABILITY_CATALOG,
  CERT_PIPELINE_STAGES,
  CertState,
  MarketplaceItem,
  PackageSubmission,
} from '../types/pureexpo';
import { VALID_MANIFEST_SAMPLE } from '../data/seedData';
import { validatePRPManifest } from '../utils/validators';

interface EcosystemViewProps {
  booths: BoothData[];
  submissions: PackageSubmission[];
  audits: AuditEntry[];
  marketplace: MarketplaceItem[];
  onAdvanceSubmission: (id: string, nextState: CertState, note: string) => void;
  onToggleCapability: (boothId: string, capId: string) => void;
  onInstallMarketplaceItem: (item: MarketplaceItem, targetBoothId: string) => void;
}

const PRESET_MISSING = JSON.stringify(
  {
    spec: 'PRP',
    specVersion: '1.0.0',
    packageId: 'com.demo.incomplete',
    name: 'Incomplete Booth Package',
    version: '1.0.0',
    type: 'booth',
    publisher: { publisherId: 'pub_demo', name: 'Demo Vendor' },
    compatibility: { pureExpo: '>=1.0.0' },
    entry: { scene: 'scene/scene.json' },
  },
  null,
  2
);

const PRESET_OVERFLOW = JSON.stringify(
  {
    spec: 'PRP',
    specVersion: '1.0.0',
    packageId: 'com.heavy.oversized-press',
    name: 'Oversized 18m Hydraulic Press',
    version: '1.0.0',
    type: 'booth',
    publisher: { publisherId: 'pub_heavy', name: 'Heavy Machinery Co.' },
    compatibility: { pureExpo: '>=1.0.0' },
    requirements: {
      space: { unit: 'meter', width: 18, depth: 14, height: 7.5 },
      performanceProfile: 'industrial-heavy',
    },
    entry: { scene: 'scene/scene.json' },
    capabilities: ['product.display', 'custom.unsafeExec'],
    license: { type: 'commercial', modifiable: false, redistributable: false },
  },
  null,
  2
);

const PRESET_TRAVERSAL = JSON.stringify(
  {
    spec: 'PRP',
    specVersion: '1.0.0',
    packageId: 'com.untrusted.script-pack',
    name: 'Untrusted Script Widget',
    version: '1.0.0',
    type: 'interaction',
    publisher: { publisherId: 'pub_unknown', name: 'Unknown Author' },
    compatibility: { pureExpo: '>=1.0.0' },
    entry: {
      scene: '../etc/passwd',
      interactions: 'scripts/inject.js',
    },
    license: { type: 'free', modifiable: true, redistributable: false },
  },
  null,
  2
);

export const EcosystemView: React.FC<EcosystemViewProps> = ({
  booths,
  submissions,
  audits,
  marketplace,
  onAdvanceSubmission,
  onToggleCapability,
  onInstallMarketplaceItem,
}) => {
  const [tab, setTab] = useState<'validator' | 'certification' | 'capabilities' | 'marketplace'>('validator');
  const [manifestText, setManifestText] = useState(VALID_MANIFEST_SAMPLE);
  const [capBoothId, setCapBoothId] = useState(booths[0]?.id ?? '');
  const [mktCategory, setMktCategory] = useState<string>('All');
  const [mktQuery, setMktQuery] = useState('');
  const [installTargetId, setInstallTargetId] = useState(booths[0]?.id ?? '');
  const [installedToast, setInstalledToast] = useState<string | null>(null);

  const validation = useMemo(() => validatePRPManifest(manifestText), [manifestText]);
  const capBooth = booths.find((b) => b.id === capBoothId) ?? booths[0];

  const filteredMarket = marketplace.filter((item) => {
    const catOk = mktCategory === 'All' || item.category === mktCategory;
    const q = mktQuery.trim().toLowerCase();
    const qOk =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.publisher.toLowerCase().includes(q) ||
      item.packageId.toLowerCase().includes(q);
    return catOk && qOk;
  });

  const handleInstall = (item: MarketplaceItem) => {
    if (!installTargetId) return;
    onInstallMarketplaceItem(item, installTargetId);
    const target = booths.find((b) => b.id === installTargetId);
    setInstalledToast(`已将 ${item.packageId}@${item.version} 安装至展位 ${target?.code ?? ''}（可前往 3D World 查看）`);
    setTimeout(() => setInstalledToast(null), 4000);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-6">
      <div className="pb-5 border-b border-slate-200 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 font-medium">PureExpo Open Ecosystem V1.0</p>
          <h1 className="font-display font-bold text-2xl text-slate-900 mt-1">
            开放资源标准、认证流水线与数字资产市场
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/60 rounded-lg">
          {[
            { id: 'validator', label: 'PRP 校验器', icon: FileCheck2 },
            { id: 'certification', label: '认证审核', icon: ShieldCheck },
            { id: 'capabilities', label: '能力授权', icon: KeyRound },
            { id: 'marketplace', label: '资源市场', icon: Store },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PRP Manifest Validator */}
      {tab === 'validator' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">测试样本：</span>
              <button
                onClick={() => setManifestText(VALID_MANIFEST_SAMPLE)}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
              >
                合法机器人展位
              </button>
              <button
                onClick={() => setManifestText(PRESET_MISSING)}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
              >
                缺失必需字段
              </button>
              <button
                onClick={() => setManifestText(PRESET_OVERFLOW)}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
              >
                尺寸越界 & 非法能力
              </button>
              <button
                onClick={() => setManifestText(PRESET_TRAVERSAL)}
                className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
              >
                路径穿越 & 可执行脚本
              </button>
            </div>
            <div className="text-xs font-mono text-slate-500">
              validator@1.0.3 · policy@2026.1
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 flex flex-col">
              <div className="text-xs font-medium text-slate-600 mb-2">manifest.json（可实时编辑）</div>
              <textarea
                value={manifestText}
                onChange={(e) => setManifestText(e.target.value)}
                spellCheck={false}
                className="flex-1 min-h-[420px] w-full p-4 font-mono text-xs leading-relaxed bg-[#0F172A] text-slate-100 rounded-lg border border-slate-800 focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="lg:col-span-5 flex flex-col">
              <div className="text-xs font-medium text-slate-600 mb-2">结构化 ValidationResult 输出</div>
              <div className="flex-1 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    {validation.status === 'PASS' && <CheckCircle2 className="w-5 h-5 text-emerald-700" />}
                    {validation.status === 'WARNING' && <AlertTriangle className="w-5 h-5 text-amber-600" />}
                    {validation.status === 'FAIL' && <XCircle className="w-5 h-5 text-red-700" />}
                    <span
                      className={`font-display font-bold text-lg ${
                        validation.status === 'PASS'
                          ? 'text-emerald-700'
                          : validation.status === 'WARNING'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {validation.status}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {validation.issues.length} 条检测项
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 mt-2">
                  {validation.issues.map((issue, idx) => (
                    <div key={idx} className="py-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono font-semibold ${
                            issue.severity === 'error'
                              ? 'text-red-700'
                              : issue.severity === 'warning'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {issue.code}
                        </span>
                        <span className="font-mono text-slate-400 text-[11px]">{issue.path}</span>
                      </div>
                      <p className="text-slate-600 mt-1 leading-relaxed">{issue.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Certification Pipeline */}
      {tab === 'certification' && (
        <div className="mt-6 space-y-6">
          {/* State Machine Strip */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 overflow-x-auto">
            <h2 className="text-xs font-semibold text-slate-900 mb-3">认证状态机（不可变版本冻结流程）</h2>
            <div className="flex items-center gap-2 min-w-max">
              {CERT_PIPELINE_STAGES.map((st, idx) => (
                <React.Fragment key={st}>
                  <span className="px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded text-[11px] font-mono font-medium text-slate-800">
                    {st}
                  </span>
                  {idx < CERT_PIPELINE_STAGES.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                </React.Fragment>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-3">
              异常终止状态：<span className="font-mono">VALIDATION_FAILED</span> / <span className="font-mono">REJECTED</span> / <span className="font-mono">SUSPENDED</span> / <span className="font-mono">DEPRECATED</span>（保留已购合法授权）。
            </p>
          </div>

          {/* Review Queue Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="font-display font-semibold text-sm text-slate-900">资源包审核队列</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">资源包</th>
                    <th className="px-5 py-2.5 font-medium">类型 / 等级</th>
                    <th className="px-5 py-2.5 font-medium text-right">体积 / 面数</th>
                    <th className="px-5 py-2.5 font-medium">当前状态</th>
                    <th className="px-5 py-2.5 font-medium">审核说明</th>
                    <th className="px-5 py-2.5 font-medium text-right">管理员操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{sub.name}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {sub.packageId}@{sub.version}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-700">
                        {sub.type} · {sub.level}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-600 tabular-nums">
                        {sub.sizeMB.toFixed(1)} MB
                        <div className="text-[11px] text-slate-400">{sub.triangles.toLocaleString()} tris</div>
                      </td>
                      <td className="px-5 py-3 font-mono font-semibold text-[11px]">
                        <span
                          className={
                            sub.state === 'PUBLISHED' || sub.state === 'APPROVED'
                              ? 'text-emerald-700'
                              : sub.state === 'VALIDATION_FAILED' || sub.state === 'REJECTED' || sub.state === 'SUSPENDED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {sub.state}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-600 max-w-xs">{sub.notes}</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                        {sub.state === 'VALIDATING' && (
                          <button
                            onClick={() => onAdvanceSubmission(sub.id, 'REVIEW_PENDING', '自动检测通过，进入人工复核。')}
                            className="px-2.5 py-1 bg-[#1D4ED8] text-white rounded hover:bg-[#1E40AF] cursor-pointer"
                          >
                            通过自动校验
                          </button>
                        )}
                        {sub.state === 'REVIEW_PENDING' && (
                          <>
                            <button
                              onClick={() => onAdvanceSubmission(sub.id, 'PUBLISHED', '人工复核通过，KMS 签名并发布 CDN。')}
                              className="px-2.5 py-1 bg-emerald-700 text-white rounded hover:bg-emerald-800 cursor-pointer"
                            >
                              签名发布
                            </button>
                            <button
                              onClick={() => onAdvanceSubmission(sub.id, 'REJECTED', '人工驳回：请补充版权来源证明。')}
                              className="px-2.5 py-1 border border-red-200 text-red-700 rounded hover:bg-red-50 cursor-pointer"
                            >
                              驳回
                            </button>
                          </>
                        )}
                        {sub.state === 'PUBLISHED' && (
                          <button
                            onClick={() => onAdvanceSubmission(sub.id, 'SUSPENDED', '安全策略临时暂停新安装。')}
                            className="px-2.5 py-1 border border-slate-300 text-slate-700 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            暂停
                          </button>
                        )}
                        {sub.state === 'SUSPENDED' && (
                          <button
                            onClick={() => onAdvanceSubmission(sub.id, 'PUBLISHED', '复查完毕，恢复发布状态。')}
                            className="px-2.5 py-1 bg-[#1D4ED8] text-white rounded hover:bg-[#1E40AF] cursor-pointer"
                          >
                            恢复
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Append-only Audit Logs */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm text-slate-900">追加写入审计日志（Append-Only）</h2>
              <span className="text-xs text-slate-500 tabular-nums">{audits.length} 条记录</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
              {audits.map((a) => (
                <div key={a.id} className="px-5 py-2.5 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-slate-900">{a.action}</span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="font-mono text-slate-600">{a.target}</span>
                    <p className="text-slate-500 mt-0.5">{a.detail}</p>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    {a.actor} · {a.timestamp}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Capability Grants */}
      {tab === 'capabilities' && capBooth && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">Runtime Capability 默认拒绝授权矩阵</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                安装资源包不会自动授予全部能力；切换开关即实时更新该展位运行时的 Capability Grant（如关闭 <code className="font-mono">video.call</code> 后 3D World 会拦截通话）。
              </p>
            </div>
            <select
              value={capBooth.id}
              onChange={(e) => setCapBoothId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md"
            >
              {booths.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-2.5 font-medium">能力 ID</th>
                  <th className="px-5 py-2.5 font-medium">用途说明</th>
                  <th className="px-5 py-2.5 font-medium">风险等级</th>
                  <th className="px-5 py-2.5 font-medium">用户确认</th>
                  <th className="px-5 py-2.5 font-medium text-right">授权状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {CAPABILITY_CATALOG.map((cap) => {
                  const granted = Boolean(capBooth.capabilitiesGranted[cap.id]);
                  return (
                    <tr key={cap.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-semibold text-slate-900">{cap.id}</td>
                      <td className="px-5 py-3 text-slate-600">{cap.description}</td>
                      <td
                        className={`px-5 py-3 font-medium ${
                          cap.risk === 'High'
                            ? 'text-red-700'
                            : cap.risk === 'Medium'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {cap.risk}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{cap.userConsent ? '必需' : '否'}</td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => onToggleCapability(capBooth.id, cap.id)}
                          className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                            granted
                              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          {granted ? '已授予' : '已拒绝'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Marketplace */}
      {tab === 'marketplace' && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={mktQuery}
                  onChange={(e) => setMktQuery(e.target.value)}
                  placeholder="搜索展位、模型或创作者..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-56 focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
                {['All', 'Booth', 'Industrial Model', 'Agent', 'Interaction'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setMktCategory(c)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                      mktCategory === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">安装目标展位：</span>
              <select
                value={installTargetId}
                onChange={(e) => setInstallTargetId(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-medium"
              >
                {booths.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.companyName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {installedToast && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{installedToast}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredMarket.map((item) => {
              const creatorShare = Math.round(item.priceRMB * 0.7);
              const platformShare = item.priceRMB - creatorShare;
              return (
                <div key={item.id} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{item.category} · {item.level}</span>
                      <span className="font-mono tabular-nums">{item.tierFit === 'Any' ? '全规格' : `适配 ${item.tierFit}`}</span>
                    </div>
                    <h3 className="font-display font-semibold text-base text-slate-900 mt-2">{item.name}</h3>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">
                      {item.packageId}@{item.version}
                    </p>
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">{item.summary}</p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <div className="flex items-baseline justify-between mb-3">
                      <div>
                        <span className="font-display font-bold text-lg text-slate-900 tabular-nums">
                          {item.priceRMB === 0 ? '免费' : `¥${item.priceRMB.toLocaleString()}`}
                        </span>
                        <span className="text-xs text-slate-500 ml-1.5">{item.licenseType}</span>
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums">{item.installs} 次安装</span>
                    </div>
                    {item.priceRMB > 0 && (
                      <p className="text-[11px] text-slate-500 mb-3 tabular-nums">
                        分成测算（70/30）：创作者 ¥{creatorShare.toLocaleString()} · 平台 ¥{platformShare.toLocaleString()}
                      </p>
                    )}
                    <button
                      onClick={() => handleInstall(item)}
                      className="w-full py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                    >
                      模拟授权并安装至选定展位
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
