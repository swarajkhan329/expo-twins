import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Map as MapIcon } from 'lucide-react';
import { BoothData, EquipmentKind, HALL_SPECS, HallId, HallSpec } from '../types/pureexpo';
import { useLang } from '../i18n/LanguageContext';

export interface CameraPose2D {
  x: number;
  z: number;
  yaw: number; // radians, 0 faces -Z
}

interface HallMinimapProps {
  hallId: HallId;
  hallSpecs?: Record<HallId, HallSpec>;
  multiHallMode?: boolean;
  booths: BoothData[];
  selectedBoothId: string | null;
  cameraPose: CameraPose2D;
  onTeleport: (x: number, z: number, yaw?: number) => void;
  onSelectBooth: (boothId: string) => void;
}

function shortVendorName(name: string, status: BoothData['status']): string {
  if (status === 'Available') return '招商中';
  if (status === 'Reserved') return '意向锁定';
  const cleaned = name.replace(/\s+(Systems|Automation|Sensors|Fleet|Digital Twin|Robotics|GmbH)$/i, '').trim();
  return cleaned.length > 9 ? `${cleaned.slice(0, 8)}…` : cleaned;
}

function renderMiniIcon(kind: EquipmentKind, status: BoothData['status'], cx: number, cy: number, size: number, color: string) {
  const s = size * 0.45;
  if (status === 'Available' || status === 'Reserved') {
    return (
      <g stroke={color} strokeWidth={0.9} strokeLinecap="round" pointerEvents="none">
        <line x1={cx - s * 0.7} y1={cy} x2={cx + s * 0.7} y2={cy} />
        <line x1={cx} y1={cy - s * 0.7} x2={cx} y2={cy + s * 0.7} />
      </g>
    );
  }
  if (kind === 'robot-arm') {
    return (
      <g stroke={color} fill={color} strokeWidth={0.9} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
        <polyline points={`${cx - s * 0.7},${cy + s * 0.6} ${cx},${cy + s * 0.6} ${cx - s * 0.3},${cy - s * 0.2} ${cx + s * 0.6},${cy - s * 0.6}`} fill="none" />
        <circle cx={cx - s * 0.3} cy={cy - s * 0.2} r={0.85} />
      </g>
    );
  }
  if (kind === 'cnc-machine') {
    return (
      <g stroke={color} strokeWidth={0.85} fill="none" pointerEvents="none">
        <rect x={cx - s * 0.7} y={cy - s * 0.6} width={s * 1.4} height={s * 1.2} rx={0.4} />
        <line x1={cx} y1={cy - s * 0.6} x2={cx} y2={cy + s * 0.15} />
      </g>
    );
  }
  if (kind === 'agv-fleet') {
    return (
      <g stroke={color} fill={color} strokeWidth={0.8} pointerEvents="none">
        <rect x={cx - s * 0.75} y={cy - s * 0.4} width={s * 1.5} height={s * 0.7} rx={0.4} fill="none" />
        <circle cx={cx - s * 0.45} cy={cy + s * 0.5} r={0.75} />
        <circle cx={cx + s * 0.45} cy={cy + s * 0.5} r={0.75} />
      </g>
    );
  }
  if (kind === 'lidar-totem') {
    return (
      <g stroke={color} fill={color} strokeWidth={0.8} pointerEvents="none">
        <circle cx={cx} cy={cy + s * 0.25} r={0.9} />
        <path d={`M ${cx - s * 0.65} ${cy - s * 0.2} A ${s * 0.8} ${s * 0.8} 0 0 1 ${cx + s * 0.65} ${cy - s * 0.2}`} fill="none" />
      </g>
    );
  }
  return (
    <g stroke={color} strokeWidth={0.85} fill="none" pointerEvents="none">
      <rect x={cx - s * 0.68} y={cy - s * 0.48} width={s * 1.36} height={s * 0.86} rx={0.4} />
      <line x1={cx - s * 0.4} y1={cy + s * 0.62} x2={cx + s * 0.4} y2={cy + s * 0.62} />
    </g>
  );
}

export const HallMinimap: React.FC<HallMinimapProps> = ({
  hallId,
  hallSpecs,
  multiHallMode = false,
  booths,
  selectedBoothId,
  cameraPose,
  onTeleport,
  onSelectBooth,
}) => {
  const { t } = useLang();
  const [collapsed, setCollapsed] = useState(false);
  const specs = hallSpecs ?? HALL_SPECS;
  const visibleHallIds: HallId[] = multiHallMode
    ? (['hall-a', 'hall-b'] as HallId[]).filter((id) => specs[id].enabled)
    : [hallId];

  // World bounding box across visible hall(s)
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const hid of visibleHallIds) {
    const h = specs[hid];
    const ox = multiHallMode ? h.originX : 0;
    const oz = multiHallMode ? h.originZ : 0;
    minX = Math.min(minX, ox - h.width / 2);
    maxX = Math.max(maxX, ox + h.width / 2);
    minZ = Math.min(minZ, oz - h.depth / 2);
    maxZ = Math.max(maxZ, oz + h.depth / 2 + h.plazaDepth);
  }

  if (!isFinite(minX)) {
    minX = -70;
    maxX = 70;
    minZ = -50;
    maxZ = 106;
  }

  const worldW = Math.max(40, maxX - minX);
  const worldD = Math.max(40, maxZ - minZ);
  const svgW = multiHallMode ? 268 : 228;
  const pad = 8;
  const innerW = svgW - pad * 2;
  const scale = innerW / worldW;
  const svgH = Math.min(280, Math.max(120, Math.round(worldD * scale + pad * 2)));
  const innerH = svgH - pad * 2;
  const fitScale = Math.min(innerW / worldW, innerH / worldD);
  const drawW = worldW * fitScale;
  const drawH = worldD * fitScale;
  const offX = pad + (innerW - drawW) / 2;
  const offY = pad + (innerH - drawH) / 2;

  const toX = (wx: number) => offX + (wx - minX) * fitScale;
  const toY = (wz: number) => offY + (wz - minZ) * fitScale;
  const toW = (mw: number) => mw * fitScale;
  const toH = (md: number) => md * fitScale;

  const visibleBooths = booths.filter((b) => visibleHallIds.includes(b.hallId));

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * svgW;
    const py = ((e.clientY - rect.top) / rect.height) * svgH;
    const wx = (px - offX) / fitScale + minX;
    const wz = (py - offY) / fitScale + minZ;
    const clampedX = Math.max(minX + 2, Math.min(maxX - 2, wx));
    const clampedZ = Math.max(minZ + 2, Math.min(maxZ - 2, wz));
    onTeleport(clampedX, clampedZ);
  };

  // Camera marker & facing cone
  const cx = Math.max(pad, Math.min(svgW - pad, toX(cameraPose.x)));
  const cy = Math.max(pad, Math.min(svgH - pad, toY(cameraPose.z)));
  const dirX = -Math.sin(cameraPose.yaw);
  const dirY = -Math.cos(cameraPose.yaw);
  const coneLen = 20;
  const spread = 0.48;
  const leftX = cx + -Math.sin(cameraPose.yaw + spread) * coneLen;
  const leftY = cy + -Math.cos(cameraPose.yaw + spread) * coneLen;
  const rightX = cx + -Math.sin(cameraPose.yaw - spread) * coneLen;
  const rightY = cy + -Math.cos(cameraPose.yaw - spread) * coneLen;

  return (
    <div
      className={`bg-white/95 border border-slate-200 rounded-lg shadow-xs overflow-hidden ${
        collapsed ? 'w-auto' : multiHallMode ? 'w-[284px]' : 'w-[244px]'
      }`}
    >
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        aria-expanded={!collapsed}
        title={collapsed ? t('展开平面导览', 'Expand floorplan') : t('收起平面导览', 'Collapse floorplan')}
        className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] hover:bg-slate-50 transition-colors cursor-pointer ${
          collapsed ? '' : 'border-b border-slate-200'
        }`}
      >
        <span className="font-display font-semibold text-slate-800 flex items-center gap-1.5 truncate">
          <MapIcon className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
          {multiHallMode
            ? t('双馆合图 · 平面导览', 'Campus Plan')
            : `${specs[hallId].name} · ${t('平面导览', 'Minimap')}`}
        </span>
        <span className="flex items-center gap-1 font-mono text-slate-500 tabular-nums shrink-0">
          {!collapsed && <span>{cameraPose.x.toFixed(0)}, {cameraPose.z.toFixed(0)}m</span>}
          {collapsed ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
        </span>
      </button>
      {!collapsed && (
      <div className="p-2">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block cursor-crosshair rounded bg-[#E6EFE7] border border-slate-200"
          onClick={handleMapClick}
          role="img"
          aria-label={t('展厅平面导航地图，点击任意位置传送', 'Interactive floorplan minimap, click to teleport')}
        >
          {/* Connecting concourse bridge when both halls enabled in multi-hall mode */}
          {multiHallMode && specs['hall-a'].enabled && specs['hall-b'].enabled && (
            <rect
              x={toX(Math.min(specs['hall-a'].originX, specs['hall-b'].originX))}
              y={toY(Math.min(specs['hall-a'].originZ, specs['hall-b'].originZ) - 12)}
              width={toW(Math.abs(specs['hall-b'].originX - specs['hall-a'].originX))}
              height={toH(Math.max(24, Math.abs(specs['hall-b'].originZ - specs['hall-a'].originZ)))}
              fill="#DBEAFE"
              stroke="#60A5FA"
              strokeWidth={0.7}
            />
          )}

          {/* Render each visible hall shell, plaza & reflecting pools */}
          {visibleHallIds.map((hid) => {
            const h = specs[hid];
            const ox = multiHallMode ? h.originX : 0;
            const oz = multiHallMode ? h.originZ : 0;
            return (
              <g key={hid}>
                {/* Indoor floor */}
                <rect
                  x={toX(ox - h.width / 2)}
                  y={toY(oz - h.depth / 2)}
                  width={toW(h.width)}
                  height={toH(h.depth)}
                  fill="#F1F5F9"
                  stroke="#94A3B8"
                  strokeWidth={0.8}
                />
                {/* South outdoor granite plaza */}
                <rect
                  x={toX(ox - h.width / 2)}
                  y={toY(oz + h.depth / 2)}
                  width={toW(h.width)}
                  height={toH(h.plazaDepth)}
                  fill="#E5ECE6"
                  stroke="#94A3B8"
                  strokeWidth={0.6}
                  strokeDasharray="2 1.5"
                />
                {/* Aisles */}
                <rect
                  x={toX(ox - h.width / 2)}
                  y={toY(oz - 2.8)}
                  width={toW(h.width)}
                  height={toH(5.6)}
                  fill="#E2E8F0"
                />
                <rect
                  x={toX(ox - 2.8)}
                  y={toY(oz - h.depth / 2)}
                  width={toW(5.6)}
                  height={toH(h.depth + h.plazaDepth)}
                  fill="#E2E8F0"
                />
                {/* Twin reflecting pools */}
                {h.plazaDepth >= 32 && (
                  <>
                    <rect
                      x={toX(ox - Math.min(53, h.width * 0.38))}
                      y={toY(oz + h.depth / 2 + 13)}
                      width={toW(Math.min(22, h.width * 0.16))}
                      height={toH(10)}
                      rx={1.2}
                      fill="#93C5FD"
                      stroke="#2563EB"
                      strokeWidth={0.5}
                    />
                    <rect
                      x={toX(ox + Math.min(31, h.width * 0.22))}
                      y={toY(oz + h.depth / 2 + 13)}
                      width={toW(Math.min(22, h.width * 0.16))}
                      height={toH(10)}
                      rx={1.2}
                      fill="#93C5FD"
                      stroke="#2563EB"
                      strokeWidth={0.5}
                    />
                  </>
                )}
                {/* Subtle Hall name watermark */}
                <text
                  x={toX(ox)}
                  y={toY(oz - h.depth / 2 + 7)}
                  textAnchor="middle"
                  fontSize="5.5"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="700"
                  fill="#64748B"
                  pointerEvents="none"
                >
                  {h.name}
                </text>
              </g>
            );
          })}

          {/* Booth footprints with vendor icons & names */}
          {visibleBooths.map((b) => {
            const h = specs[b.hallId];
            const ox = multiHallMode ? h.originX : 0;
            const oz = multiHallMode ? h.originZ : 0;
            const wx = ox + b.posX;
            const wz = oz + b.posZ;
            const isSelected = b.id === selectedBoothId;
            const isAvail = b.status === 'Available';
            const isResv = b.status === 'Reserved';
            const bx = toX(wx - b.width / 2);
            const by = toY(wz - b.depth / 2);
            const bw = toW(b.width);
            const bh = toH(b.depth);
            const fillColor = isSelected
              ? '#1D4ED8'
              : isAvail
                ? '#DBEAFE'
                : isResv
                  ? '#FEF3C7'
                  : b.accentColor;
            const strokeColor = isSelected
              ? '#0F172A'
              : isAvail
                ? '#1D4ED8'
                : isResv
                  ? '#D97706'
                  : '#FFFFFF';
            const fgColor = isSelected || (!isAvail && !isResv) ? '#FFFFFF' : isResv ? '#B45309' : '#1E40AF';
            const showIcon = bw >= 7 && bh >= 7;
            const showVendor = bw >= 12 && bh >= 10 && !multiHallMode;
            const showVendorCompact = bw >= 9 && bh >= 8 && multiHallMode;

            return (
              <g
                key={b.id}
                className="cursor-pointer"
                onClick={(ev) => {
                  ev.stopPropagation();
                  const rad = (b.rotY * Math.PI) / 180;
                  const dist = Math.max(b.depth / 2 + 4.5, 6);
                  const tx = wx + Math.sin(rad) * dist;
                  const tz = wz + Math.cos(rad) * dist;
                  const yawToBooth = Math.atan2(-(wx - tx), -(wz - tz));
                  onSelectBooth(b.id);
                  onTeleport(tx, tz, yawToBooth);
                }}
              >
                <title>
                  {b.code} · {b.companyName} ({b.tier} · {b.width}×{b.depth}m)
                </title>
                <rect
                  x={bx}
                  y={by}
                  width={bw}
                  height={bh}
                  rx={1.4}
                  fill={fillColor}
                  fillOpacity={isSelected ? 0.96 : isAvail || isResv ? 0.78 : 0.9}
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 1.4 : 0.8}
                  strokeDasharray={isAvail || isResv ? '2 1.2' : undefined}
                />
                {showIcon &&
                  renderMiniIcon(
                    b.equipmentKind,
                    b.status,
                    bx + bw / 2,
                    showVendor || showVendorCompact ? by + bh * 0.36 : by + bh / 2,
                    Math.min(bw, bh) * 0.55,
                    fgColor
                  )}
                {(showVendor || showVendorCompact) && (
                  <text
                    x={bx + bw / 2}
                    y={by + bh * 0.76}
                    textAnchor="middle"
                    fontSize={multiHallMode ? '3.1' : bw < 16 ? '3.4' : '4.2'}
                    fontFamily="Plus Jakarta Sans, PingFang SC, sans-serif"
                    fontWeight="700"
                    fill={fgColor}
                    pointerEvents="none"
                  >
                    {shortVendorName(b.companyName, b.status)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Viewing cone */}
          <polygon
            points={`${cx},${cy} ${leftX},${leftY} ${rightX},${rightY}`}
            fill="#1D4ED8"
            fillOpacity={0.22}
            pointerEvents="none"
          />
          <line
            x1={cx}
            y1={cy}
            x2={cx + dirX * 9}
            y2={cy + dirY * 9}
            stroke="#1D4ED8"
            strokeWidth={1.3}
            pointerEvents="none"
          />
          <circle
            cx={cx}
            cy={cy}
            r={3.2}
            fill="#0F172A"
            stroke="#FFFFFF"
            strokeWidth={1.2}
            pointerEvents="none"
          />
        </svg>
        <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1.5 px-0.5">
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-[2px] border border-dashed border-[#1D4ED8] bg-blue-100" />
            {t('招商中', 'Open')}{' '}
            <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
              {visibleBooths.filter((b) => b.status === 'Available').length}
            </span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-[2px] border border-dashed border-amber-600 bg-amber-100" />
            {t('意向', 'Held')}{' '}
            <span className="font-mono font-semibold text-amber-700 tabular-nums">
              {visibleBooths.filter((b) => b.status === 'Reserved').length}
            </span>
          </span>
          <span className="text-slate-400">{t('点击传送', 'Click')}</span>
        </div>
      </div>
      )}
    </div>
  );
};
