import React from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Columns2,
  Layers,
  RotateCcw,
  Rows2,
} from 'lucide-react';
import { BoothData, HallId, HallSpec } from '../types/pureexpo';
import { validateHallCampusOverlap } from '../utils/validators';
import { useLang } from '../i18n/LanguageContext';

interface HallEditorPanelProps {
  hallSpecs: Record<HallId, HallSpec>;
  activeHall: HallId;
  multiHallMode: boolean;
  booths: BoothData[];
  onSelectHall: (hallId: HallId) => void;
  onUpdateHallSpec: (hallId: HallId, patch: Partial<HallSpec>) => void;
  onToggleMultiHall: (enabled: boolean) => void;
  onArrangeHalls: (mode: 'side-by-side' | 'stacked' | 'reset') => void;
}

export const HallEditorPanel: React.FC<HallEditorPanelProps> = ({
  hallSpecs,
  activeHall,
  multiHallMode,
  booths,
  onSelectHall,
  onUpdateHallSpec,
  onToggleMultiHall,
  onArrangeHalls,
}) => {
  const { t } = useLang();
  const spec = hallSpecs[activeHall];
  const hasOverlap = multiHallMode && validateHallCampusOverlap(hallSpecs);

  const indoorAreaTotal = (['hall-a', 'hall-b'] as HallId[])
    .filter((id) => (multiHallMode ? hallSpecs[id].enabled : id === activeHall))
    .reduce((sum, id) => sum + hallSpecs[id].width * hallSpecs[id].depth, 0);

  const plazaAreaTotal = (['hall-a', 'hall-b'] as HallId[])
    .filter((id) => (multiHallMode ? hallSpecs[id].enabled : id === activeHall))
    .reduce((sum, id) => sum + hallSpecs[id].width * hallSpecs[id].plazaDepth, 0);

  const activeBoothCount = booths.filter((b) =>
    multiHallMode ? hallSpecs[b.hallId].enabled : b.hallId === activeHall
  ).length;

  return (
    <div className="p-4 space-y-5 text-xs">
      {/* Multi-Hall Spatial Folding Controls */}
      <div className="space-y-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-display font-semibold text-slate-900">
            <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" />
            {t('多场馆空间合并', 'Multi-Hall Folding')}
          </div>
          <button
            onClick={() => onToggleMultiHall(!multiHallMode)}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
              multiHallMode
                ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {multiHallMode ? t('已合馆', 'Combined') : t('开启合馆', 'Combine')}
          </button>
        </div>

        <p className="text-[11px] text-slate-600 leading-relaxed">
          {t(
            '开启后将 Hall A 与 Hall B 折叠在同一 3D 园区内，自动生成玻璃连廊通道并支持跨馆平面导览。',
            'Fold Hall A and Hall B into a single continuous 3D campus with a glazed connecting concourse.'
          )}
        </p>

        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <button
            onClick={() => onArrangeHalls('side-by-side')}
            className="flex flex-col items-center gap-1 py-2 px-1 bg-white hover:bg-blue-50 border border-slate-200 hover:border-[#1D4ED8]/40 rounded-md text-[10px] font-medium text-slate-700 hover:text-[#1D4ED8] cursor-pointer"
          >
            <Columns2 className="w-3.5 h-3.5" />
            {t('并排合拢', 'Side-by-Side')}
          </button>
          <button
            onClick={() => onArrangeHalls('stacked')}
            className="flex flex-col items-center gap-1 py-2 px-1 bg-white hover:bg-blue-50 border border-slate-200 hover:border-[#1D4ED8]/40 rounded-md text-[10px] font-medium text-slate-700 hover:text-[#1D4ED8] cursor-pointer"
          >
            <Rows2 className="w-3.5 h-3.5" />
            {t('前后串联', 'Front-Back')}
          </button>
          <button
            onClick={() => onArrangeHalls('reset')}
            className="flex flex-col items-center gap-1 py-2 px-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-md text-[10px] font-medium text-slate-700 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t('重置默认', 'Reset')}
          </button>
        </div>

        <div
          className={`flex items-center gap-1.5 text-[11px] font-medium pt-1 ${
            hasOverlap ? 'text-red-700' : 'text-emerald-700'
          }`}
        >
          {hasOverlap ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {t('Hall A 与 Hall B 建筑边界重叠，请调整坐标或点击并排合拢。', 'Hall A & Hall B footprints overlap. Adjust origin or auto-arrange.')}
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">
                {t('室内', 'Indoor')} {(indoorAreaTotal / 1000).toFixed(1)}k㎡ · {t('广场', 'Plaza')}{' '}
                {(plazaAreaTotal / 1000).toFixed(1)}k㎡ · {activeBoothCount} {t('展位', 'booths')}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Target Hall Selector */}
      <div>
        <label className="block font-semibold text-slate-900 mb-2">
          {t('选择要编辑的场馆', 'Select Venue to Edit')}
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {(['hall-a', 'hall-b'] as HallId[]).map((hid) => {
            const h = hallSpecs[hid];
            const isActive = activeHall === hid;
            return (
              <button
                key={hid}
                onClick={() => onSelectHall(hid)}
                className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between font-display font-semibold">
                  <span className="flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" />
                    {h.name}
                  </span>
                  <span className={`text-[10px] font-mono ${h.enabled ? 'text-emerald-700' : 'text-slate-400'}`}>
                    {h.enabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums">
                  {h.width}×{h.depth}m · ({h.originX}, {h.originZ})
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Editable Venue Properties */}
      <div className="space-y-3 pt-3 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <label className="font-semibold text-slate-900">{t('场馆基本信息', 'Venue Metadata')}</label>
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={spec.enabled}
              onChange={(e) => onUpdateHallSpec(activeHall, { enabled: e.target.checked })}
              className="accent-[#1D4ED8]"
            />
            {t('合馆时显示', 'Visible in campus')}
          </label>
        </div>

        <div>
          <span className="block text-[11px] text-slate-500 mb-1">{t('场馆名称', 'Name')}</span>
          <input
            value={spec.name}
            onChange={(e) => onUpdateHallSpec(activeHall, { name: e.target.value })}
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <span className="block text-[11px] text-slate-500 mb-1">{t('展馆副标题 / 主题', 'Subtitle / Theme')}</span>
          <input
            value={spec.subtitle}
            onChange={(e) => onUpdateHallSpec(activeHall, { subtitle: e.target.value })}
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Editable Venue Dimensions */}
      <div className="space-y-3 pt-3 border-t border-slate-100">
        <label className="block font-semibold text-slate-900">{t('建筑尺度参数 (m)', 'Architectural Scale (m)')}</label>

        <div>
          <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
            <span>{t('室内跨度 (Width X)', 'Span Width (X)')}</span>
            <span className="font-mono font-semibold text-slate-900">{spec.width} m</span>
          </div>
          <input
            type="range"
            min={80}
            max={200}
            step={4}
            value={spec.width}
            onChange={(e) => onUpdateHallSpec(activeHall, { width: Number(e.target.value) })}
            className="w-full accent-[#1D4ED8]"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
            <span>{t('室内进深 (Depth Z)', 'Hall Depth (Z)')}</span>
            <span className="font-mono font-semibold text-slate-900">{spec.depth} m</span>
          </div>
          <input
            type="range"
            min={60}
            max={160}
            step={4}
            value={spec.depth}
            onChange={(e) => onUpdateHallSpec(activeHall, { depth: Number(e.target.value) })}
            className="w-full accent-[#1D4ED8]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
              <span>{t('侧墙高', 'Wall H')}</span>
              <span className="font-mono">{spec.height}m</span>
            </div>
            <input
              type="range"
              min={8}
              max={16}
              step={1}
              value={spec.height}
              onChange={(e) => {
                const nextH = Number(e.target.value);
                onUpdateHallSpec(activeHall, {
                  height: nextH,
                  crownHeight: Math.max(nextH + 3, spec.crownHeight),
                });
              }}
              className="w-full accent-[#1D4ED8]"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
              <span>{t('拱顶高', 'Vault H')}</span>
              <span className="font-mono">{spec.crownHeight}m</span>
            </div>
            <input
              type="range"
              min={Math.max(12, spec.height + 2)}
              max={28}
              step={1}
              value={spec.crownHeight}
              onChange={(e) => onUpdateHallSpec(activeHall, { crownHeight: Number(e.target.value) })}
              className="w-full accent-[#1D4ED8]"
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
            <span>{t('南向露天广场进深', 'South Plaza Depth')}</span>
            <span className="font-mono font-semibold text-slate-900">{spec.plazaDepth} m</span>
          </div>
          <input
            type="range"
            min={24}
            max={92}
            step={4}
            value={spec.plazaDepth}
            onChange={(e) => onUpdateHallSpec(activeHall, { plazaDepth: Number(e.target.value) })}
            className="w-full accent-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Campus Origin Position (for spatial folding) */}
      <div className="space-y-3 pt-3 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <label className="font-semibold text-slate-900">
            {t('园区世界坐标偏移', 'Campus Origin Offset')}
          </label>
          <span className="text-[10px] font-mono text-slate-400">
            {multiHallMode ? t('实时生效', 'Live') : t('合馆后生效', 'Campus mode')}
          </span>
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
            <span>Origin X</span>
            <span className="font-mono">{spec.originX} m</span>
          </div>
          <input
            type="range"
            min={-160}
            max={160}
            step={2}
            value={spec.originX}
            onChange={(e) => onUpdateHallSpec(activeHall, { originX: Number(e.target.value) })}
            className="w-full accent-[#1D4ED8]"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
            <span>Origin Z</span>
            <span className="font-mono">{spec.originZ} m</span>
          </div>
          <input
            type="range"
            min={-160}
            max={160}
            step={2}
            value={spec.originZ}
            onChange={(e) => onUpdateHallSpec(activeHall, { originZ: Number(e.target.value) })}
            className="w-full accent-[#1D4ED8]"
          />
        </div>
      </div>
    </div>
  );
};
