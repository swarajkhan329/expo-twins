import React, { useMemo, useRef, useState } from 'react';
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
  PackageOpen,
  Download,
  Upload,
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
import { buildSceneSchemaJSON, validatePRPManifest } from '../utils/validators';
import { buildPRPZip, inspectPRPZip, PRPInspectReport } from '../utils/prpPackager';
import { useLang } from '../i18n/LanguageContext';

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
  const { t } = useLang();
  const [tab, setTab] = useState<'packager' | 'validator' | 'certification' | 'capabilities' | 'marketplace'>('packager');
  const [manifestText, setManifestText] = useState(VALID_MANIFEST_SAMPLE);
  const [capBoothId, setCapBoothId] = useState(booths[0]?.id ?? '');
  const [mktCategory, setMktCategory] = useState<string>('All');
  const [mktQuery, setMktQuery] = useState('');
  const [installTargetId, setInstallTargetId] = useState(booths[0]?.id ?? '');
  const [installedToast, setInstalledToast] = useState<string | null>(null);

  // Real .prp packager / unpacker state
  const [buildBusy, setBuildBusy] = useState(false);
  const [lastBuilt, setLastBuilt] = useState<{
    fileName: string;
    sizeBytes: number;
    entries: Array<{ path: string; sizeBytes: number; sha256: string }>;
  } | null>(null);
  const [inspectReport, setInspectReport] = useState<PRPInspectReport | null>(null);
  const [inspectBusy, setInspectBusy] = useState(false);
  const prpUploadRef = useRef<HTMLInputElement>(null);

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
    setInstalledToast(
      t(
        `已将 ${item.packageId}@${item.version} 安装至展位 ${target?.code ?? ''}`,
        `Installed ${item.packageId}@${item.version} to booth ${target?.code ?? ''}`
      )
    );
    setTimeout(() => setInstalledToast(null), 4000);
  };

  const handleBuildDownloadPRP = async () => {
    setBuildBusy(true);
    try {
      const targetHall = booths[0]?.hallId ?? 'hall-a';
      const sceneJson = JSON.stringify(buildSceneSchemaJSON(booths, targetHall), null, 2);
      const interactionsJson = JSON.stringify(
        {
          schemaVersion: '1.0.0',
          interactions: [
            {
              interactionId: 'booth-inspect',
              trigger: { event: 'pointer.click', targetNodeId: booths[0]?.id ?? 'booth-a101' },
              steps: [
                { action: 'scene.animation.play', input: { animationId: 'demo_cycle' } },
                { action: 'ui.panel.open', input: { panelId: 'booth-inspector' } },
              ],
            },
          ],
        },
        null,
        2
      );
      const readmeText = `# PureExpo Resource Package\n\nGenerated in-browser using JSZip + Web Crypto SHA-256.\nFollows PureExpo Core Specification V1.0.\n`;
      const result = await buildPRPZip({
        manifestJson: manifestText,
        sceneJson,
        interactionsJson,
        readmeText,
      });

      setLastBuilt({ fileName: result.fileName, sizeBytes: result.blob.size, entries: result.entries });

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBuildBusy(false);
    }
  };

  const handleUploadInspectPRP = async (file: File) => {
    setInspectBusy(true);
    try {
      const report = await inspectPRPZip(file);
      setInspectReport(report);
      if (report.manifestRaw) setManifestText(report.manifestRaw);
    } finally {
      setInspectBusy(false);
    }
  };

  const handleRoundTripTest = async () => {
    setInspectBusy(true);
    try {
      const targetHall = booths[0]?.hallId ?? 'hall-a';
      const sceneJson = JSON.stringify(buildSceneSchemaJSON(booths, targetHall), null, 2);
      const result = await buildPRPZip({
        manifestJson: manifestText,
        sceneJson,
        readmeText: '# Round-trip verification package\n',
      });
      const file = new File([result.blob], result.fileName, { type: 'application/zip' });
      const report = await inspectPRPZip(file);
      setLastBuilt({ fileName: result.fileName, sizeBytes: result.blob.size, entries: result.entries });
      setInspectReport(report);
    } finally {
      setInspectBusy(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 lg:px-8 py-6">
      <div className="pb-5 border-b border-slate-200 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 font-medium">PureExpo Open Ecosystem V1.0</p>
          <h1 className="font-display font-bold text-2xl text-slate-900 mt-1">
            {t('开放资源标准、认证流水线与数字资产市场', 'Open Resource Standard, Certification & Marketplace')}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/60 rounded-lg">
          {[
            { id: 'packager', label: t('.prp 打包验签', '.prp Packager'), icon: PackageOpen },
            { id: 'validator', label: t('Manifest 校验', 'Validator'), icon: FileCheck2 },
            { id: 'certification', label: t('认证审核', 'Certification'), icon: ShieldCheck },
            { id: 'capabilities', label: t('能力授权', 'Capabilities'), icon: KeyRound },
            { id: 'marketplace', label: t('资源市场', 'Marketplace'), icon: Store },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 0: Real .prp ZIP Packager, Unpacker & SHA-256 Verifier */}
      {tab === 'packager' && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Build & Download .prp */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                {t('构建标准 .prp 资源包 (ZIP + SHA-256)', 'Build .prp Archive (ZIP + SHA-256)')}
              </h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                {t(
                  '基于当前 Manifest 与实时 Scene Schema 确定性打包，并使用浏览器 Web Crypto 计算所有文件原始字节的 SHA-256 写入 checksums.sha256。',
                  'Deterministically bundles the active manifest and live Scene Schema with real Web Crypto SHA-256 digests in checksums.sha256.'
                )}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={handleBuildDownloadPRP}
                disabled={buildBusy}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {buildBusy ? t('正在打包...', 'Building...') : t('打包并下载 .prp 文件', 'Build & Download .prp')}
              </button>
              <button
                onClick={handleRoundTripTest}
                disabled={inspectBusy}
                className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                {t('一键打包并执行回环解包验签', 'Run Build + Verify Round-Trip')}
              </button>
            </div>

            {lastBuilt && (
              <div className="pt-4 border-t border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-slate-900 truncate">{lastBuilt.fileName}</span>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0 ml-2">
                    {(lastBuilt.sizeBytes / 1024).toFixed(1)} KB
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-md divide-y divide-slate-200 max-h-48 overflow-y-auto">
                  {lastBuilt.entries.map((ent) => (
                    <div key={ent.path} className="px-3 py-2 text-[11px] font-mono">
                      <div className="flex justify-between text-slate-800">
                        <span>{ent.path}</span>
                        <span className="text-slate-400 tabular-nums">{ent.sizeBytes} B</span>
                      </div>
                      <div className="text-slate-500 truncate mt-0.5">{ent.sha256}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Upload, Unpack & Verify .prp */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900">
                  {t('解包与完整性校验 (.prp / .zip)', 'Unpack & Verify (.prp / .zip)')}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {t(
                    '执行容器安全扫描（Zip Slip 穿越 / 非法可执行脚本 / 压缩比炸弹）、SHA-256 逐文件比对与 Manifest Draft 2020-12 校验。',
                    'Runs container security scans (Zip Slip, forbidden executables, bomb ratio), SHA-256 digest matching, and Draft 2020-12 validation.'
                  )}
                </p>
              </div>
              <input
                ref={prpUploadRef}
                type="file"
                accept=".prp,.zip"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadInspectPRP(f);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                onClick={() => prpUploadRef.current?.click()}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {t('上传 .prp 校验', 'Upload .prp')}
              </button>
            </div>

            {!inspectReport ? (
              <div className="p-10 bg-slate-50 border border-dashed border-slate-300 rounded-md text-center text-xs text-slate-500">
                {inspectBusy
                  ? t('正在解包并计算 SHA-256...', 'Unpacking & hashing...')
                  : t('请上传本地 .prp / .zip 文件，或点击左侧“一键打包并执行回环解包验签”。', 'Upload a .prp / .zip archive, or run the round-trip verification on the left.')}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    {inspectReport.validation.status === 'PASS' && <CheckCircle2 className="w-5 h-5 text-emerald-700" />}
                    {inspectReport.validation.status === 'WARNING' && <AlertTriangle className="w-5 h-5 text-amber-600" />}
                    {inspectReport.validation.status === 'FAIL' && <XCircle className="w-5 h-5 text-red-700" />}
                    <span
                      className={`font-display font-bold text-base ${
                        inspectReport.validation.status === 'PASS'
                          ? 'text-emerald-700'
                          : inspectReport.validation.status === 'WARNING'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {inspectReport.validation.status}
                    </span>
                    <span className="text-xs font-mono text-slate-600">{inspectReport.fileName}</span>
                  </div>
                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                    {(inspectReport.archiveSizeBytes / 1024).toFixed(1)} KB → {(inspectReport.totalUncompressedBytes / 1024).toFixed(1)} KB ({inspectReport.compressionRatio}x)
                  </div>
                </div>

                {/* Extracted files hash verification table */}
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 font-medium">{t('包内路径', 'Path')}</th>
                        <th className="px-3 py-2 font-medium">SHA-256</th>
                        <th className="px-3 py-2 font-medium text-right">{t('体积', 'Size')}</th>
                        <th className="px-3 py-2 font-medium text-right">{t('哈希校验', 'Digest')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                      {inspectReport.files.map((f) => (
                        <tr key={f.path}>
                          <td className="px-3 py-2 text-slate-900">{f.path}</td>
                          <td className="px-3 py-2 text-slate-500 truncate max-w-[180px]">{f.sha256.slice(0, 18)}…</td>
                          <td className="px-3 py-2 text-right text-slate-500 tabular-nums">{f.sizeBytes} B</td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {f.checksumMatch === 'match' && <span className="text-emerald-700">MATCH</span>}
                            {f.checksumMatch === 'mismatch' && <span className="text-red-700">MISMATCH</span>}
                            {f.checksumMatch === 'unlisted' && <span className="text-amber-700">UNLISTED</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Validation Issues */}
                <div className="space-y-1.5">
                  {inspectReport.validation.issues.map((iss, i) => (
                    <div
                      key={i}
                      className={`p-2.5 rounded border text-xs ${
                        iss.severity === 'error'
                          ? 'bg-red-50 border-red-200 text-red-800'
                          : iss.severity === 'warning'
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      <span className="font-mono font-semibold mr-2">[{iss.code}]</span>
                      {iss.message}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: PRP Manifest Validator */}
      {tab === 'validator' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">{t('测试样本：', 'Presets:')}</span>
              <button onClick={() => setManifestText(VALID_MANIFEST_SAMPLE)} className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer">
                {t('合法机器人展位', 'Valid Robot Booth')}
              </button>
              <button onClick={() => setManifestText(PRESET_MISSING)} className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer">
                {t('缺失必需字段', 'Missing Field')}
              </button>
              <button onClick={() => setManifestText(PRESET_OVERFLOW)} className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer">
                {t('尺寸越界 & 非法能力', 'Bounds Overflow')}
              </button>
              <button onClick={() => setManifestText(PRESET_TRAVERSAL)} className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer">
                {t('路径穿越 & 可执行脚本', 'Path Traversal')}
              </button>
            </div>
            <div className="text-xs font-mono text-slate-500">validator@1.0.3 · policy@2026.1</div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 flex flex-col">
              <textarea
                value={manifestText}
                onChange={(e) => setManifestText(e.target.value)}
                spellCheck={false}
                className="flex-1 min-h-[420px] w-full p-4 font-mono text-xs leading-relaxed bg-[#0F172A] text-slate-100 rounded-lg border border-slate-800 focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="lg:col-span-5 flex flex-col">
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
                  <span className="text-xs text-slate-500 tabular-nums">{validation.issues.length}</span>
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
          <div className="bg-white border border-slate-200 rounded-lg p-5 overflow-x-auto">
            <h2 className="text-xs font-semibold text-slate-900 mb-3">{t('认证状态机（不可变版本冻结流程）', 'Certification State Machine')}</h2>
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
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="font-display font-semibold text-sm text-slate-900">{t('资源包审核队列', 'Review Queue')}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">{t('资源包', 'Package')}</th>
                    <th className="px-5 py-2.5 font-medium">{t('类型 / 等级', 'Type / Level')}</th>
                    <th className="px-5 py-2.5 font-medium text-right">{t('体积 / 面数', 'Size / Tris')}</th>
                    <th className="px-5 py-2.5 font-medium">{t('当前状态', 'State')}</th>
                    <th className="px-5 py-2.5 font-medium text-right">{t('操作', 'Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{sub.name}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">{sub.packageId}@{sub.version}</div>
                      </td>
                      <td className="px-5 py-3 text-slate-700">{sub.type} · {sub.level}</td>
                      <td className="px-5 py-3 text-right font-mono text-slate-600 tabular-nums">
                        {sub.sizeMB.toFixed(1)} MB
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
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                        {sub.state === 'VALIDATING' && (
                          <button
                            onClick={() => onAdvanceSubmission(sub.id, 'REVIEW_PENDING', t('自动检测通过，进入人工复核。', 'Passed auto-checks.'))}
                            className="px-2.5 py-1 bg-[#1D4ED8] text-white rounded cursor-pointer"
                          >
                            {t('通过校验', 'Pass Checks')}
                          </button>
                        )}
                        {sub.state === 'REVIEW_PENDING' && (
                          <>
                            <button
                              onClick={() => onAdvanceSubmission(sub.id, 'PUBLISHED', t('人工复核通过，KMS 签名发布。', 'Approved & signed for CDN.'))}
                              className="px-2.5 py-1 bg-emerald-700 text-white rounded cursor-pointer"
                            >
                              {t('签名发布', 'Sign & Publish')}
                            </button>
                            <button
                              onClick={() => onAdvanceSubmission(sub.id, 'REJECTED', t('人工驳回。', 'Rejected in review.'))}
                              className="px-2.5 py-1 border border-red-200 text-red-700 rounded cursor-pointer"
                            >
                              {t('驳回', 'Reject')}
                            </button>
                          </>
                        )}
                        {sub.state === 'PUBLISHED' && (
                          <button
                            onClick={() => onAdvanceSubmission(sub.id, 'SUSPENDED', t('临时暂停。', 'Suspended.'))}
                            className="px-2.5 py-1 border border-slate-300 text-slate-700 rounded cursor-pointer"
                          >
                            {t('暂停', 'Suspend')}
                          </button>
                        )}
                        {sub.state === 'SUSPENDED' && (
                          <button
                            onClick={() => onAdvanceSubmission(sub.id, 'PUBLISHED', t('恢复发布。', 'Restored.'))}
                            className="px-2.5 py-1 bg-[#1D4ED8] text-white rounded cursor-pointer"
                          >
                            {t('恢复', 'Restore')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm text-slate-900">{t('追加写入审计日志', 'Append-Only Audit Log')}</h2>
              <span className="text-xs text-slate-500 tabular-nums">{audits.length}</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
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
            <h2 className="font-display font-semibold text-base text-slate-900">
              {t('Runtime Capability 默认拒绝授权矩阵', 'Runtime Capability Grant Matrix (Default Deny)')}
            </h2>
            <select
              value={capBooth.id}
              onChange={(e) => setCapBoothId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md"
            >
              {booths.map((b) => (
                <option key={b.id} value={b.id}>{b.code} · {b.companyName}</option>
              ))}
            </select>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-2.5 font-medium">{t('能力 ID', 'Capability')}</th>
                  <th className="px-5 py-2.5 font-medium">{t('用途说明', 'Description')}</th>
                  <th className="px-5 py-2.5 font-medium">{t('风险等级', 'Risk')}</th>
                  <th className="px-5 py-2.5 font-medium text-right">{t('状态', 'Grant')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {CAPABILITY_CATALOG.map((cap) => {
                  const granted = Boolean(capBooth.capabilitiesGranted[cap.id]);
                  return (
                    <tr key={cap.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-semibold text-slate-900">{cap.id}</td>
                      <td className="px-5 py-3 text-slate-600">{cap.description}</td>
                      <td className={`px-5 py-3 font-medium ${cap.risk === 'High' ? 'text-red-700' : cap.risk === 'Medium' ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {cap.risk}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => onToggleCapability(capBooth.id, cap.id)}
                          className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                            granted ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {granted ? t('已授予', 'Granted') : t('已拒绝', 'Denied')}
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
                  placeholder={t('搜索展位或模型...', 'Search packages...')}
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-52"
                />
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
                {['All', 'Booth', 'Industrial Model', 'Agent', 'Interaction'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setMktCategory(c)}
                    className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                      mktCategory === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">{t('安装目标：', 'Target booth:')}</span>
              <select
                value={installTargetId}
                onChange={(e) => setInstallTargetId(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-medium"
              >
                {booths.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} · {b.companyName}</option>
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
                      <span className="font-mono">{item.tierFit}</span>
                    </div>
                    <h3 className="font-display font-semibold text-base text-slate-900 mt-2">{item.name}</h3>
                    <p className="text-xs font-mono text-slate-500 mt-0.5">{item.packageId}@{item.version}</p>
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">{item.summary}</p>
                  </div>
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <div className="flex items-baseline justify-between mb-2">
                      <span className="font-display font-bold text-lg text-slate-900 tabular-nums">
                        {item.priceRMB === 0 ? t('免费', 'Free') : `¥${item.priceRMB.toLocaleString()}`}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">{item.installs} installs</span>
                    </div>
                    {item.priceRMB > 0 && (
                      <p className="text-[11px] text-slate-500 mb-3 tabular-nums">
                        70/30: ¥{creatorShare.toLocaleString()} / ¥{platformShare.toLocaleString()}
                      </p>
                    )}
                    <button
                      onClick={() => handleInstall(item)}
                      className="w-full py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                    >
                      {t('模拟授权并安装至展位', 'License & Install to Booth')}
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
