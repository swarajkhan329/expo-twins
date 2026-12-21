import React, { useMemo, useState } from 'react';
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
} from 'lucide-react';
import {
  AllocationStatus,
  BoothData,
  BoothTier,
  HALL_SPECS,
  HallId,
  TIER_PRESETS,
} from '../types/pureexpo';
import { ExhibitionScene3D } from './ExhibitionScene3D';
import {
  buildSceneSchemaJSON,
  degToQuaternionY,
  validateHallSpatialRules,
} from '../utils/validators';

interface WorldEditorViewProps {
  booths: BoothData[];
  activeHall: HallId;
  onChangeHall: (hall: HallId) => void;
  onUpdateBooth: (id: string, patch: Partial<BoothData>) => void;
  onAddBooth: (hallId: HallId) => void;
  onDeleteBooth: (id: string) => void;
  onResetLayout: () => void;
}

export const WorldEditorView: React.FC<WorldEditorViewProps> = ({
  booths,
  activeHall,
  onChangeHall,
  onUpdateBooth,
  onAddBooth,
  onDeleteBooth,
  onResetLayout,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(
    booths.find((b) => b.hallId === activeHall)?.id ?? null
  );
  const [viewMode, setViewMode] = useState<'top' | 'perspective'>('top');
  const [showJson, setShowJson] = useState(false);

  const hallBooths = useMemo(() => booths.filter((b) => b.hallId === activeHall), [booths, activeHall]);
  const selectedBooth = booths.find((b) => b.id === selectedId) ?? hallBooths[0] ?? null;
  const spatialReport = useMemo(() => validateHallSpatialRules(booths, activeHall), [booths, activeHall]);
  const sceneJson = useMemo(() => JSON.stringify(buildSceneSchemaJSON(booths, activeHall), null, 2), [booths, activeHall]);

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
      <div className="px-4 lg:px-6 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(['hall-a', 'hall-b'] as HallId[]).map((hid) => (
              <button
                key={hid}
                onClick={() => {
                  onChangeHall(hid);
                  const first = booths.find((b) => b.hallId === hid);
                  setSelectedId(first?.id ?? null);
                }}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  activeHall === hid ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {HALL_SPECS[hid].name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            <button
              onClick={() => setViewMode('top')}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                viewMode === 'top' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              俯视平面图
            </button>
            <button
              onClick={() => setViewMode('perspective')}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                viewMode === 'perspective' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Move3d className="w-3.5 h-3.5" />
              3D 透视
            </button>
          </div>

          {/* Spatial Validation Status */}
          <div className="flex items-center gap-2 text-xs font-medium pl-2">
            {spatialReport.valid && spatialReport.warnings.length === 0 ? (
              <span className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                空间校验通过
              </span>
            ) : spatialReport.errors.length > 0 ? (
              <span className="flex items-center gap-1.5 text-red-700 tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5" />
                {spatialReport.errors.length} 项空间冲突
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-amber-700 tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5" />
                {spatialReport.warnings.length} 项通道提示
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onAddBooth(activeHall)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            新增标准展位
          </button>
          <button
            onClick={() => setShowJson((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showJson ? '返回画布' : '查看 Scene JSON'}
          </button>
          <button
            onClick={handleExportScene}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            导出 scene.json
          </button>
          <button
            onClick={onResetLayout}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重置
          </button>
        </div>
      </div>

      {/* Main 3-Pane Editor Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Scene Hierarchy */}
        <aside className="hidden md:flex w-64 shrink-0 bg-white border-r border-slate-200 flex-col">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-xs font-display font-semibold text-slate-900">场景层级树</h2>
            <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
              {HALL_SPECS[activeHall].width}m × {HALL_SPECS[activeHall].depth}m × {HALL_SPECS[activeHall].height}m
            </p>
          </div>
          <div className="flex-1 overflow-y-auto p-2 text-xs">
            <div className="px-2 py-1.5 text-slate-500 font-medium">Exhibition World</div>
            <div className="pl-3">
              <div className="flex items-center gap-1 px-2 py-1 text-slate-700 font-medium">
                <ChevronRight className="w-3 h-3 rotate-90 text-slate-400" />
                {HALL_SPECS[activeHall].name}
              </div>
              <div className="pl-4 space-y-0.5 mt-1">
                {hallBooths.map((b) => {
                  const hasErr = spatialReport.errors.some((e) => e.path.includes(b.code));
                  const isSel = selectedBooth?.id === b.id;
                  return (
                    <button
                      key={b.id}
                      onClick={() => setSelectedId(b.id)}
                      className={`w-full px-2.5 py-2 rounded-md text-left flex items-center justify-between transition-colors cursor-pointer ${
                        isSel ? 'bg-[#1D4ED8]/10 text-[#1D4ED8] font-medium' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">
                        <span className="font-mono">{b.code}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>{b.tier}</span>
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
          </div>

          {/* Spatial Issues Feed */}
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

        {/* Center: Synchronized 3D Viewport or Scene JSON Preview */}
        <div className="flex-1 min-w-0 h-full relative">
          {showJson ? (
            <div className="w-full h-full overflow-auto bg-[#0F172A] text-slate-100 p-6 font-mono text-xs leading-relaxed">
              <pre>{sceneJson}</pre>
            </div>
          ) : (
            <ExhibitionScene3D
              booths={booths}
              activeHall={activeHall}
              selectedBoothId={selectedBooth?.id ?? null}
              onSelectBooth={(id) => setSelectedId(id)}
              mode="editor"
              showControlsDock={false}
              cameraModeOverride={viewMode}
            />
          )}
        </div>

        {/* Right: Official Property Inspector */}
        <aside className="w-full sm:w-80 shrink-0 bg-white border-l border-slate-200 flex flex-col overflow-y-auto">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-display font-semibold text-slate-900">官方属性检查器</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">角色：Platform Administrator</p>
            </div>
            {selectedBooth && (
              <button
                onClick={() => {
                  onDeleteBooth(selectedBooth.id);
                  setSelectedId(null);
                }}
                aria-label="删除展位"
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {!selectedBooth ? (
            <div className="p-6 text-xs text-slate-500 text-center">请选择左侧或画布中的展位以编辑空间属性。</div>
          ) : (
            <div className="p-4 space-y-5 text-xs">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="font-semibold text-slate-900">展位编号与归属</label>
                  <span className="font-mono text-slate-500">{selectedBooth.code}</span>
                </div>
                <input
                  value={selectedBooth.companyName}
                  onChange={(e) => onUpdateBooth(selectedBooth.id, { companyName: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">租赁状态</label>
                    <select
                      value={selectedBooth.status}
                      onChange={(e) => onUpdateBooth(selectedBooth.id, { status: e.target.value as AllocationStatus })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                    >
                      <option value="Allocated">Allocated</option>
                      <option value="Reserved">Reserved</option>
                      <option value="Available">Available</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">年租定价 (¥)</label>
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
                <label className="block font-semibold text-slate-900 mb-2">官方展位等级（米制标准）</label>
                <div className="grid grid-cols-5 gap-1 p-0.5 bg-slate-100 rounded-md">
                  {(['S', 'M', 'L', 'XL', 'Custom'] as BoothTier[]).map((t) => (
                    <button
                      key={t}
                      onClick={() => applyTier(t)}
                      className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                        selectedBooth.tier === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">宽 X (m)</label>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      step={0.5}
                      value={selectedBooth.width}
                      onChange={(e) =>
                        onUpdateBooth(selectedBooth.id, { tier: 'Custom', width: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">深 Z (m)</label>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      step={0.5}
                      value={selectedBooth.depth}
                      onChange={(e) =>
                        onUpdateBooth(selectedBooth.id, { tier: 'Custom', depth: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">限高 Y (m)</label>
                    <input
                      type="number"
                      min={2}
                      max={8}
                      step={0.5}
                      value={selectedBooth.height}
                      onChange={(e) => onUpdateBooth(selectedBooth.id, { height: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Transform */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <label className="block font-semibold text-slate-900">世界空间变换（右手系 · 米）</label>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                    <span>位置 X</span>
                    <span className="font-mono">{selectedBooth.posX.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-26}
                    max={26}
                    step={0.5}
                    value={selectedBooth.posX}
                    onChange={(e) => onUpdateBooth(selectedBooth.id, { posX: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                    <span>位置 Z</span>
                    <span className="font-mono">{selectedBooth.posZ.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-18}
                    max={18}
                    step={0.5}
                    value={selectedBooth.posZ}
                    onChange={(e) => onUpdateBooth(selectedBooth.id, { posZ: Number(e.target.value) })}
                    className="w-full accent-[#1D4ED8]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                    <span>朝向 Y 轴旋转</span>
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

              {/* Permission Locks */}
              <div className="pt-3 border-t border-slate-100">
                <label className="block font-semibold text-slate-900 mb-2">厂商权限锁（RBAC）</label>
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
        </aside>
      </div>
    </div>
  );
};
