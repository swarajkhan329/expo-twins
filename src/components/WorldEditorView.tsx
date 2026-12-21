import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  RotateCcw,
  Download,
  AlertTriangle,
  CheckCircle2,
  Grid,
  Move3d,
  ChevronRight,
  Undo2,
  Redo2,
  MousePointer2,
  Move,
  RotateCw,
  Magnet,
  Upload,
  Box,
  X,
  Rows3,
  Combine,
  Building2,
  Layers,
} from 'lucide-react';
import {
  AllocationStatus,
  BoothData,
  BoothTier,
  HallId,
  HallSpec,
  TIER_PRESETS,
} from '../types/pureexpo';
import {
  CustomGlbPreview,
  ExhibitionScene3D,
  GizmoMode,
  GlbBoundsMeasurement,
} from './ExhibitionScene3D';
import { HallEditorPanel } from './HallEditorPanel';
import {
  buildSceneSchemaJSON,
  degToQuaternionY,
  validateHallCampusOverlap,
  validateHallSpatialRules,
} from '../utils/validators';
import { useLang } from '../i18n/LanguageContext';

interface WorldEditorViewProps {
  booths: BoothData[];
  activeHall: HallId;
  hallSpecs: Record<HallId, HallSpec>;
  multiHallMode: boolean;
  onUpdateHallSpec: (hallId: HallId, patch: Partial<HallSpec>) => void;
  onToggleMultiHall: (enabled: boolean) => void;
  onArrangeHalls: (mode: 'side-by-side' | 'stacked' | 'reset') => void;
  onChangeHall: (hall: HallId) => void;
  onUpdateBooth: (id: string, patch: Partial<BoothData>, skipHistory?: boolean) => void;
  onPushHistorySnapshot: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onAddBooth: (hallId: HallId) => void;
  onAddPlaceholderRow: (hallId: HallId) => void;
  onAddPlaceholderSlot: (hallId: HallId, tier: 'S' | 'M' | 'L' | 'XL') => void;
  onMergeBooths: (primaryId: string, neighborId: string) => void;
  onDeleteBooth: (id: string) => void;
  onResetLayout: () => void;
}

export const WorldEditorView: React.FC<WorldEditorViewProps> = ({
  booths,
  activeHall,
  hallSpecs,
  multiHallMode,
  onUpdateHallSpec,
  onToggleMultiHall,
  onArrangeHalls,
  onChangeHall,
  onUpdateBooth,
  onPushHistorySnapshot,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onAddBooth,
  onAddPlaceholderRow,
  onAddPlaceholderSlot,
  onMergeBooths,
  onDeleteBooth,
  onResetLayout,
}) => {
  const { t } = useLang();
  const [selectedId, setSelectedId] = useState<string | null>(
    booths.find((b) => b.hallId === activeHall)?.id ?? null
  );
  const [inspectorTab, setInspectorTab] = useState<'booth' | 'hall'>('booth');
  const [viewMode, setViewMode] = useState<'top' | 'perspective'>('perspective');
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showJson, setShowJson] = useState(false);

  const [customGlb, setCustomGlb] = useState<CustomGlbPreview | null>(null);
  const [glbMeasurement, setGlbMeasurement] = useState<GlbBoundsMeasurement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hallSpec = hallSpecs[activeHall];
  const maxSliderX = Math.floor(hallSpec.width / 2 - 2);
  const maxSliderZ = Math.floor(hallSpec.depth / 2 - 2);
  const maxPlazaZ = Math.floor(hallSpec.depth / 2 + hallSpec.plazaDepth - 3);
  const hallBooths = useMemo(() => booths.filter((b) => b.hallId === activeHall), [booths, activeHall]);
  const visibleHallIds: HallId[] = useMemo(
    () => (multiHallMode ? (['hall-a', 'hall-b'] as HallId[]).filter((id) => hallSpecs[id].enabled) : [activeHall]),
    [multiHallMode, hallSpecs, activeHall]
  );
  const selectedBooth = booths.find((b) => b.id === selectedId) ?? hallBooths[0] ?? null;
  const nearestNeighbor = useMemo(() => {
    if (!selectedBooth) return null;
    const sameHall = booths.filter((b) => b.hallId === selectedBooth.hallId);
    let best: BoothData | null = null;
    let bestDist = Infinity;
    for (const b of sameHall) {
      if (b.id === selectedBooth.id) continue;
      const dist = Math.hypot(b.posX - selectedBooth.posX, b.posZ - selectedBooth.posZ);
      if (dist < bestDist) {
        bestDist = dist;
        best = b;
      }
    }
    return best && bestDist <= 22 ? best : null;
  }, [booths, selectedBooth]);
  const campusOverlap = useMemo(
    () => multiHallMode && validateHallCampusOverlap(hallSpecs),
    [multiHallMode, hallSpecs]
  );
  const spatialReport = useMemo(
    () => validateHallSpatialRules(booths, activeHall, hallSpecs[activeHall]),
    [booths, activeHall, hallSpecs]
  );
  const sceneJson = useMemo(
    () => JSON.stringify(buildSceneSchemaJSON(booths, activeHall, hallSpecs[activeHall]), null, 2),
    [booths, activeHall, hallSpecs]
  );

  // Keyboard shortcuts: G (move), R (rotate), Esc (select), Ctrl+Z (undo), Ctrl+Shift+Z (redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          if (canRedo) onRedo();
        } else {
          if (canUndo) onUndo();
        }
        return;
      }
      if (e.key.toLowerCase() === 'g') setGizmoMode('translate');
      if (e.key.toLowerCase() === 'r') setGizmoMode('rotate');
      if (e.key === 'Escape') setGizmoMode('select');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canUndo, canRedo, onUndo, onRedo]);

  // Cleanup GLB Object URL on unmount or replace
  useEffect(() => {
    return () => {
      if (customGlb?.url) URL.revokeObjectURL(customGlb.url);
    };
  }, [customGlb?.url]);

  const handleGlbUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedBooth) return;
    if (customGlb?.url) URL.revokeObjectURL(customGlb.url);
    const url = URL.createObjectURL(file);
    setCustomGlb({
      boothId: selectedBooth.id,
      url,
      fileName: file.name,
      scale: 1,
    });
    e.target.value = '';
  };

  const handleClearGlb = () => {
    if (customGlb?.url) URL.revokeObjectURL(customGlb.url);
    setCustomGlb(null);
    setGlbMeasurement(null);
  };

  const handleExportScene = () => {
    const blob = new Blob([sceneJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pureexpo-${activeHall}-scene.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyTier = (tier: BoothTier) => {
    if (!selectedBooth) return;
    if (tier === 'Custom') {
      onUpdateBooth(selectedBooth.id, { tier: 'Custom' });
    } else {
      const p = TIER_PRESETS[tier];
      onUpdateBooth(selectedBooth.id, {
        tier,
        width: p.width,
        depth: p.depth,
        height: p.height,
        priceAnnual: p.price,
      });
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-61px)] bg-[#F6F7F9]">
      {/* Editor Toolbar */}
      <div className="px-4 lg:px-6 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Hall switch + Multi-Hall Campus folding toggle */}
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(['hall-a', 'hall-b'] as HallId[]).map((hid) => (
              <button
                key={hid}
                onClick={() => {
                  onChangeHall(hid);
                  const first = booths.find((b) => b.hallId === hid);
                  setSelectedId(first?.id ?? null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  activeHall === hid ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {hallSpecs[hid].name}
              </button>
            ))}
            <button
              onClick={() => onToggleMultiHall(!multiHallMode)}
              title={t('折叠合馆：同时显示 Hall A 与 Hall B', 'Fold Hall A & Hall B into one campus')}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                multiHallMode
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#1D4ED8]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {t('合馆', 'Campus')}
            </button>
          </div>

          {/* Gizmo Tools */}
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
            <button
              onClick={() => setGizmoMode('select')}
              title={t('选择 (Esc)', 'Select (Esc)')}
              className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                gizmoMode === 'select' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              {t('选择', 'Select')}
            </button>
            <button
              onClick={() => setGizmoMode('translate')}
              title={t('拖拽移动 (G)', 'Move Gizmo (G)')}
              className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                gizmoMode === 'translate' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              {t('移动', 'Move')}
            </button>
            <button
              onClick={() => setGizmoMode('rotate')}
              title={t('旋转朝向 (R)', 'Rotate Gizmo (R)')}
              className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                gizmoMode === 'rotate' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              {t('旋转', 'Rotate')}
            </button>
          </div>

          {/* Snap Toggle */}
          <button
            onClick={() => setSnapEnabled((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
              snapEnabled
                ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            {t('吸附', 'Snap')}
          </button>

          {/* Undo / Redo */}
          <div className="flex items-center gap-1">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              title={t('撤销 (Ctrl+Z)', 'Undo (Ctrl+Z)')}
              className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {t('撤销', 'Undo')}
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title={t('重做 (Ctrl+Shift+Z)', 'Redo (Ctrl+Shift+Z)')}
              className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
              {t('重做', 'Redo')}
            </button>
          </div>

          {/* View Mode */}
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
            <button
              onClick={() => setViewMode('top')}
              className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                viewMode === 'top' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              {t('平面', 'Plan')}
            </button>
            <button
              onClick={() => setViewMode('perspective')}
              className={`flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                viewMode === 'perspective' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Move3d className="w-3.5 h-3.5" />
              3D
            </button>
          </div>

          {/* Validation Summary */}
          <div className="flex items-center gap-1.5 text-xs font-medium pl-1">
            {campusOverlap ? (
              <span className="flex items-center gap-1 text-red-700">
                <AlertTriangle className="w-3.5 h-3.5" />
                {t('场馆边界重叠', 'Halls overlap')}
              </span>
            ) : spatialReport.valid && spatialReport.warnings.length === 0 ? (
              <span className="flex items-center gap-1 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t('校验通过', 'Valid')}
              </span>
            ) : spatialReport.errors.length > 0 ? (
              <span className="flex items-center gap-1 text-red-700 tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5" />
                {spatialReport.errors.length} {t('项冲突', 'errors')}
              </span>
            ) : (
              <span className="flex items-center gap-1 text-amber-700 tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5" />
                {spatialReport.warnings.length} {t('项提醒', 'warnings')}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onAddPlaceholderRow(activeHall)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#1D4ED8]/8 hover:bg-[#1D4ED8]/15 border border-[#1D4ED8]/25 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Rows3 className="w-3.5 h-3.5" />
            {t('扩建一排', 'Add Row')}
          </button>
          <button
            onClick={() => onAddBooth(activeHall)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('新增展位', 'Add Booth')}
          </button>
          <button
            onClick={() => setShowJson((v) => !v)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showJson ? t('返回画布', 'Canvas') : 'JSON'}
          </button>
          <button
            onClick={handleExportScene}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t('导出', 'Export')}
          </button>
          <button
            onClick={onResetLayout}
            className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t('重置', 'Reset')}
          </button>
        </div>
      </div>

      {/* Main 3-Pane Editor Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Scene Hierarchy */}
        <aside className="hidden md:flex w-60 shrink-0 bg-white border-r border-slate-200 flex-col">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-xs font-display font-semibold text-slate-900">{t('场景层级树', 'Scene Hierarchy')}</h2>
            <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
              {hallSpec.width}×{hallSpec.depth}m · {t(`拱${hallSpec.crownHeight}m + 广场${hallSpec.plazaDepth}m`, `V${hallSpec.crownHeight}m + P${hallSpec.plazaDepth}m`)}
            </p>
          </div>
          <div className="flex-1 overflow-y-auto p-2 text-xs">
            <div className="px-2 py-1.5 text-slate-500 font-medium">
              {multiHallMode ? t('PureExpo 合馆园区', 'PureExpo Campus') : 'Exhibition World'}
            </div>
            {visibleHallIds.map((hid) => {
              const hs = hallSpecs[hid];
              const list = booths.filter((b) => b.hallId === hid);
              return (
                <div key={hid} className="pl-3 mb-2">
                  <button
                    onClick={() => {
                      onChangeHall(hid);
                      setInspectorTab('hall');
                    }}
                    className={`w-full flex items-center justify-between px-2 py-1 rounded text-left font-medium cursor-pointer ${
                      activeHall === hid && inspectorTab === 'hall'
                        ? 'bg-[#1D4ED8]/10 text-[#1D4ED8]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-1 truncate">
                      <ChevronRight className="w-3 h-3 rotate-90 text-slate-400 shrink-0" />
                      {hs.name} ({list.length})
                    </span>
                    <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                  </button>
                  <div className="pl-4 space-y-0.5 mt-1">
                    {list.map((b) => {
                      const hasErr = spatialReport.errors.some((e) => e.path.includes(b.code));
                      const isSel = selectedBooth?.id === b.id && inspectorTab === 'booth';
                      return (
                        <button
                          key={b.id}
                          onClick={() => {
                            if (b.hallId !== activeHall) onChangeHall(b.hallId);
                            setSelectedId(b.id);
                            setInspectorTab('booth');
                          }}
                          className={`w-full px-2 py-1.5 rounded-md text-left flex items-center justify-between transition-colors cursor-pointer ${
                            isSel ? 'bg-[#1D4ED8]/10 text-[#1D4ED8] font-medium' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="truncate flex items-center gap-1.5">
                            <span className="font-mono">{b.code}</span>
                            <span className="text-slate-400">{b.tier}</span>
                            {b.status === 'Available' && (
                              <span className="text-[9px] font-semibold text-[#1D4ED8]">{t('招商', 'Open')}</span>
                            )}
                            {b.status === 'Reserved' && (
                              <span className="text-[9px] font-semibold text-amber-700">{t('意向', 'Held')}</span>
                            )}
                          </span>
                          <span
                            className={`text-[10px] font-mono ${
                              hasErr ? 'text-red-600 font-semibold' : 'text-slate-400'
                            }`}
                          >
                            {hasErr ? 'ERR' : `${b.width}×${b.depth}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {(spatialReport.errors.length > 0 || spatialReport.warnings.length > 0) && (
            <div className="border-t border-slate-200 p-3 bg-slate-50 max-h-44 overflow-y-auto space-y-2">
              {spatialReport.errors.map((err, i) => (
                <div key={`e-${i}`} className="text-[11px] text-red-700 leading-snug">
                  <span className="font-mono font-semibold">[{err.code}]</span> {err.message}
                </div>
              ))}
              {spatialReport.warnings.map((w, i) => (
                <div key={`w-${i}`} className="text-[11px] text-amber-800 leading-snug">
                  <span className="font-mono font-semibold">[{w.code}]</span> {w.message}
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Center: 3D Viewport with live Gizmo */}
        <div className="flex-1 min-w-0 h-full relative">
          {showJson ? (
            <div className="w-full h-full overflow-auto bg-[#0F172A] text-slate-100 p-6 font-mono text-xs leading-relaxed">
              <pre>{sceneJson}</pre>
            </div>
          ) : (
            <ExhibitionScene3D
              booths={booths}
              activeHall={activeHall}
              hallSpecs={hallSpecs}
              multiHallMode={multiHallMode}
              onChangeHall={(hid) => onChangeHall(hid)}
              selectedBoothId={selectedBooth?.id ?? null}
              onSelectBooth={(id) => {
                setSelectedId(id);
                setInspectorTab('booth');
              }}
              mode="editor"
              showControlsDock={false}
              cameraModeOverride={viewMode}
              gizmoMode={gizmoMode}
              snapEnabled={snapEnabled}
              onDragStart={onPushHistorySnapshot}
              onDragTransform={(id, patch) => onUpdateBooth(id, patch, true)}
              customGlb={customGlb}
              onGlbMeasured={setGlbMeasurement}
            />
          )}

          {!showJson && selectedBooth && gizmoMode !== 'select' && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 bg-white/95 border border-slate-200 rounded-md text-[11px] text-slate-700 font-mono">
              {gizmoMode === 'translate'
                ? t('拖拽 XZ 轴移动展位 · G 移动 / R 旋转 / Ctrl+Z 撤销', 'Drag X/Z arrows to move · G Move / R Rotate / Ctrl+Z Undo')
                : t('拖拽 Y 轴旋转环调整朝向 · 步进 15°', 'Drag Y ring to rotate · 15° snap')}
            </div>
          )}
        </div>

        {/* Right: Official Property Inspector / Hall Editor */}
        <aside className="w-full sm:w-80 shrink-0 bg-white border-l border-slate-200 flex flex-col overflow-y-auto">
          <div className="px-3 py-2.5 border-b border-slate-200 bg-slate-50/70">
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/70 rounded-md">
              <button
                onClick={() => setInspectorTab('booth')}
                className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  inspectorTab === 'booth' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('展位编辑', 'Booth Inspector')}
              </button>
              <button
                onClick={() => setInspectorTab('hall')}
                className={`flex items-center justify-center gap-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  inspectorTab === 'hall' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-slate-600 hover:text-[#1D4ED8]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                {t('场馆编辑器', 'Venue Editor')}
              </button>
            </div>
          </div>

          {inspectorTab === 'hall' ? (
            <HallEditorPanel
              hallSpecs={hallSpecs}
              activeHall={activeHall}
              multiHallMode={multiHallMode}
              booths={booths}
              onSelectHall={onChangeHall}
              onUpdateHallSpec={onUpdateHallSpec}
              onToggleMultiHall={onToggleMultiHall}
              onArrangeHalls={onArrangeHalls}
            />
          ) : (
          <>
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-display font-semibold text-slate-900">{t('官方属性检查器', 'Property Inspector')}</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">Platform Administrator</p>
            </div>
            {selectedBooth && (
              <button
                onClick={() => {
                  onDeleteBooth(selectedBooth.id);
                  setSelectedId(null);
                }}
                aria-label={t('删除展位', 'Delete Booth')}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {!selectedBooth ? (
            <div className="p-6 text-xs text-slate-500 text-center">
              {t('请选择展位以编辑空间属性或预览 GLB 模型。', 'Select a booth to inspect transforms or preview a GLB model.')}
            </div>
          ) : (
            <div className="p-4 space-y-5 text-xs">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="font-semibold text-slate-900">{t('展位编号与归属', 'Code & Tenant')}</label>
                  <span className="font-mono text-slate-500">{selectedBooth.code}</span>
                </div>
                <input
                  value={selectedBooth.companyName}
                  onChange={(e) => onUpdateBooth(selectedBooth.id, { companyName: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">{t('租赁状态', 'Status')}</label>
                    <select
                      value={selectedBooth.status}
                      onChange={(e) => onUpdateBooth(selectedBooth.id, { status: e.target.value as AllocationStatus })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                    >
                      <option value="Allocated">{t('已入驻 · Allocated', 'Allocated')}</option>
                      <option value="Reserved">{t('意向锁定 · Reserved', 'Reserved')}</option>
                      <option value="Available">{t('招商中 · Available', 'Available (For Lease)')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">{t('年租定价 (¥)', 'Annual Price')}</label>
                    <input
                      type="number"
                      step={500}
                      value={selectedBooth.priceAnnual}
                      onChange={(e) => onUpdateBooth(selectedBooth.id, { priceAnnual: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>
              </div>

              {/* Tier Preset */}
              <div className="pt-3 border-t border-slate-100">
                <label className="block font-semibold text-slate-900 mb-2">{t('官方展位等级', 'Booth Tier')}</label>
                <div className="grid grid-cols-5 gap-1 p-0.5 bg-slate-100 rounded-md">
                  {(['S', 'M', 'L', 'XL', 'Custom'] as BoothTier[]).map((tr) => (
                    <button
                      key={tr}
                      onClick={() => applyTier(tr)}
                      className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                        selectedBooth.tier === tr ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">X (m)</label>
                    <input
                      type="number"
                      min={2}
                      max={32}
                      step={0.5}
                      value={selectedBooth.width}
                      onChange={(e) => onUpdateBooth(selectedBooth.id, { tier: 'Custom', width: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Z (m)</label>
                    <input
                      type="number"
                      min={2}
                      max={32}
                      step={0.5}
                      value={selectedBooth.depth}
                      onChange={(e) => onUpdateBooth(selectedBooth.id, { tier: 'Custom', depth: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Y (m)</label>
                    <input
                      type="number"
                      min={2}
                      max={selectedBooth.zone === 'Outdoor Plaza' ? 15 : 10}
                      step={0.5}
                      value={selectedBooth.height}
                      onChange={(e) => onUpdateBooth(selectedBooth.id, { height: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Expansion, Merge & Placeholder Slots */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <label className="block font-semibold text-slate-900">
                  {t('占位扩建与合并', 'Expand & Merge Slots')}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() =>
                      onUpdateBooth(selectedBooth.id, {
                        tier: 'Custom',
                        width: Math.min(32, selectedBooth.width + 3),
                        priceAnnual: Math.round(selectedBooth.priceAnnual * ((selectedBooth.width + 3) / selectedBooth.width)),
                      })
                    }
                    className="py-1.5 px-2 text-[11px] font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-md cursor-pointer"
                  >
                    +3m {t('宽', 'W')}
                  </button>
                  <button
                    onClick={() =>
                      onUpdateBooth(selectedBooth.id, {
                        tier: 'Custom',
                        depth: Math.min(32, selectedBooth.depth + 3),
                        priceAnnual: Math.round(selectedBooth.priceAnnual * ((selectedBooth.depth + 3) / selectedBooth.depth)),
                      })
                    }
                    className="py-1.5 px-2 text-[11px] font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-md cursor-pointer"
                  >
                    +3m {t('深', 'D')}
                  </button>
                </div>

                <button
                  disabled={!nearestNeighbor}
                  onClick={() => {
                    if (nearestNeighbor) onMergeBooths(selectedBooth.id, nearestNeighbor.id);
                  }}
                  className="w-full py-1.5 px-2.5 text-[11px] font-medium flex items-center justify-center gap-1.5 rounded-md border border-[#1D4ED8]/30 text-[#1D4ED8] bg-[#1D4ED8]/5 hover:bg-[#1D4ED8]/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Combine className="w-3.5 h-3.5" />
                  {nearestNeighbor
                    ? t(`合并相邻展位 (${nearestNeighbor.code})`, `Merge Adjacent (${nearestNeighbor.code})`)
                    : t('附近无相邻可合并展位', 'No adjacent booth within 22m')}
                </button>

                <div>
                  <span className="block text-[11px] text-slate-500 mb-1">
                    {t('快速新增招商占位符', 'Quick Add Placeholder')}
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {(['S', 'M', 'L', 'XL'] as const).map((tier) => (
                      <button
                        key={tier}
                        onClick={() => onAddPlaceholderSlot(activeHall, tier)}
                        className="py-1 text-[11px] font-mono font-medium bg-blue-50 hover:bg-blue-100 text-[#1D4ED8] border border-blue-200 rounded cursor-pointer"
                      >
                        +{tier}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Transform */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <label className="block font-semibold text-slate-900">{t('世界坐标与旋转', 'World Transform')}</label>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                    <span>X</span>
                    <span className="font-mono">{selectedBooth.posX.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-maxSliderX}
                    max={maxSliderX}
                    step={0.5}
                    value={selectedBooth.posX}
                    onChange={(e) => onUpdateBooth(selectedBooth.id, { posX: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                    <span>Z</span>
                    <span className="font-mono">{selectedBooth.posZ.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-maxSliderZ}
                    max={maxPlazaZ}
                    step={0.5}
                    value={selectedBooth.posZ}
                    onChange={(e) => onUpdateBooth(selectedBooth.id, { posZ: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                    <span>{t('Y 轴旋转', 'Rotation Y')}</span>
                    <span className="font-mono">{selectedBooth.rotY}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={15}
                    value={selectedBooth.rotY}
                    onChange={(e) => onUpdateBooth(selectedBooth.id, { rotY: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md font-mono text-[11px] text-slate-600 tabular-nums">
                  quat: [{degToQuaternionY(selectedBooth.rotY).join(', ')}]
                </div>
              </div>

              {/* Local GLB/glTF Upload Preview & Box3 Bounds Check */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-slate-500" />
                    {t('本地 GLB / glTF 模型预览', 'Local GLB/glTF Preview')}
                  </label>
                  {customGlb && customGlb.boothId === selectedBooth.id && (
                    <button
                      onClick={handleClearGlb}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      title={t('移除预览模型', 'Clear preview')}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".glb,.gltf"
                  onChange={handleGlbUpload}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-dashed border-slate-300 hover:border-[#1D4ED8] hover:text-[#1D4ED8] rounded-md transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {t('选择 .glb / .gltf 加载至此展位', 'Load .glb / .gltf into Booth')}
                </button>

                {customGlb && customGlb.boothId === selectedBooth.id && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                    <div className="font-mono text-[11px] text-slate-800 truncate">{customGlb.fileName}</div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-500 mb-0.5 tabular-nums">
                        <span>{t('缩放倍率', 'Scale')}</span>
                        <span className="font-mono">{customGlb.scale.toFixed(2)}×</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={4}
                        step={0.05}
                        value={customGlb.scale}
                        onChange={(e) =>
                          setCustomGlb((prev) => (prev ? { ...prev, scale: Number(e.target.value) } : null))
                        }
                        className="w-full accent-[#1D4ED8]"
                      />
                    </div>
                    {glbMeasurement && (
                      <div className="pt-1.5 border-t border-slate-200 text-[11px] space-y-1">
                        {glbMeasurement.error ? (
                          <p className="text-red-700">{glbMeasurement.error}</p>
                        ) : (
                          <>
                            <div className="flex justify-between font-mono tabular-nums text-slate-700">
                              <span>Box3 (m):</span>
                              <span>
                                {glbMeasurement.width}×{glbMeasurement.depth}×{glbMeasurement.height}
                              </span>
                            </div>
                            <div className="flex justify-between font-mono tabular-nums text-slate-500">
                              <span>Triangles:</span>
                              <span>{glbMeasurement.triangles.toLocaleString()}</span>
                            </div>
                            <div
                              className={`font-medium flex items-center gap-1 ${
                                glbMeasurement.fitsBooth ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {glbMeasurement.fitsBooth ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {t('PASS · 未超出展位包围盒', 'PASS · Fits within booth bounds')}
                                </>
                              ) : (
                                <>
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {t('FAIL · 模型尺寸超出展位净空', 'FAIL · Exceeds booth footprint')}
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Permission Locks */}
              <div className="pt-3 border-t border-slate-100">
                <label className="block font-semibold text-slate-900 mb-2">{t('厂商权限锁 (RBAC)', 'Permission Locks')}</label>
                <div className="space-y-1.5 text-[11px] font-mono text-slate-600 bg-slate-50 p-2.5 rounded-md border border-slate-200">
                  <div className="flex justify-between">
                    <span>canMove</span>
                    <span className="text-red-700 font-semibold">{String(selectedBooth.permissions.canMove)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>canResize</span>
                    <span className="text-red-700 font-semibold">{String(selectedBooth.permissions.canResize)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>canDecorate</span>
                    <span className="text-emerald-700 font-semibold">{String(selectedBooth.permissions.canDecorate)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
          </>
          )}
        </aside>
      </div>
    </div>
  );
};
