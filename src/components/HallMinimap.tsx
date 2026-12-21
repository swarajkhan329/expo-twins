import React from 'react';
import { BoothData, HALL_SPECS, HallId } from '../types/pureexpo';
import { useLang } from '../i18n/LanguageContext';

export interface CameraPose2D {
  x: number;
  z: number;
  yaw: number; // radians, 0 faces -Z
}

interface HallMinimapProps {
  hallId: HallId;
  booths: BoothData[];
  selectedBoothId: string | null;
  cameraPose: CameraPose2D;
  onTeleport: (x: number, z: number, yaw?: number) => void;
  onSelectBooth: (boothId: string) => void;
}

export const HallMinimap: React.FC<HallMinimapProps> = ({
  hallId,
  booths,
  selectedBoothId,
  cameraPose,
  onTeleport,
  onSelectBooth,
}) => {
  const { t } = useLang();
  const hall = HALL_SPECS[hallId];
  const hallBooths = booths.filter((b) => b.hallId === hallId);

  const totalDepth = hall.depth + hall.plazaDepth;
  const minZ = -hall.depth / 2;
  const maxZ = hall.depth / 2 + hall.plazaDepth;
  const svgW = 196;
  const svgH = Math.round((totalDepth / hall.width) * svgW);
  const pad = 8;

  const toX = (wx: number) => pad + ((wx + hall.width / 2) / hall.width) * (svgW - pad * 2);
  const toY = (wz: number) => pad + ((wz - minZ) / totalDepth) * (svgH - pad * 2);
  const toW = (mw: number) => (mw / hall.width) * (svgW - pad * 2);
  const toH = (md: number) => (md / totalDepth) * (svgH - pad * 2);

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * svgW;
    const py = ((e.clientY - rect.top) / rect.height) * svgH;
    const wx = ((px - pad) / (svgW - pad * 2)) * hall.width - hall.width / 2;
    const wz = ((py - pad) / (svgH - pad * 2)) * totalDepth + minZ;
    const clampedX = Math.max(-hall.width / 2 + 2, Math.min(hall.width / 2 - 2, wx));
    const clampedZ = Math.max(minZ + 2, Math.min(maxZ - 2, wz));
    onTeleport(clampedX, clampedZ);
  };

  // Camera marker & facing cone
  const cx = Math.max(pad, Math.min(svgW - pad, toX(cameraPose.x)));
  const cy = Math.max(pad, Math.min(svgH - pad, toY(cameraPose.z)));
  const dirX = -Math.sin(cameraPose.yaw);
  const dirY = -Math.cos(cameraPose.yaw);
  const coneLen = 22;
  const spread = 0.48;
  const leftX = cx + (-Math.sin(cameraPose.yaw + spread)) * coneLen;
  const leftY = cy + (-Math.cos(cameraPose.yaw + spread)) * coneLen;
  const rightX = cx + (-Math.sin(cameraPose.yaw - spread)) * coneLen;
  const rightY = cy + (-Math.cos(cameraPose.yaw - spread)) * coneLen;

  return (
    <div className="bg-white/95 border border-slate-200 rounded-lg shadow-xs overflow-hidden w-[212px]">
      <div className="px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between text-[11px]">
        <span className="font-display font-semibold text-slate-800">
          {hall.name} · {t('平面导览', 'Minimap')}
        </span>
        <span className="font-mono text-slate-500 tabular-nums">
          {cameraPose.x.toFixed(0)}, {cameraPose.z.toFixed(0)}m
        </span>
      </div>
      <div className="p-2">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block cursor-crosshair rounded bg-[#F1F5F9] border border-slate-200"
          onClick={handleMapClick}
          role="img"
          aria-label={t('展厅与南广场平面导航地图，点击任意位置传送', 'Interactive hall and outdoor plaza minimap, click to teleport')}
        >
          {/* Indoor hall footprint */}
          <rect
            x={pad}
            y={toY(-hall.depth / 2)}
            width={svgW - pad * 2}
            height={toH(hall.depth)}
            fill="#F1F5F9"
            stroke="#CBD5E1"
            strokeWidth={0.8}
          />
          {/* South outdoor granite plaza footprint */}
          <rect
            x={pad}
            y={toY(hall.depth / 2)}
            width={svgW - pad * 2}
            height={toH(hall.plazaDepth)}
            fill="#E5ECE6"
            stroke="#94A3B8"
            strokeWidth={0.8}
            strokeDasharray="2 1.5"
          />
          {/* Main & secondary aisles */}
          <rect
            x={pad}
            y={toY(-2.8)}
            width={svgW - pad * 2}
            height={toH(5.6)}
            fill="#E2E8F0"
          />
          <rect
            x={toX(-2.8)}
            y={toY(-hall.depth / 2)}
            width={toW(5.6)}
            height={toH(hall.depth + hall.plazaDepth)}
            fill="#E2E8F0"
          />
          <rect
            x={toX(-27.8)}
            y={toY(-42)}
            width={toW(3.6)}
            height={toH(84)}
            fill="#E2E8F0"
          />
          <rect
            x={toX(24.2)}
            y={toY(-42)}
            width={toW(3.6)}
            height={toH(84)}
            fill="#E2E8F0"
          />
          {/* Twin reflecting pools on south plaza */}
          <rect
            x={toX(-53)}
            y={toY(hall.depth / 2 + 13)}
            width={toW(22)}
            height={toH(10)}
            rx={1.5}
            fill="#93C5FD"
            stroke="#2563EB"
            strokeWidth={0.6}
          />
          <rect
            x={toX(31)}
            y={toY(hall.depth / 2 + 13)}
            width={toW(22)}
            height={toH(10)}
            rx={1.5}
            fill="#93C5FD"
            stroke="#2563EB"
            strokeWidth={0.6}
          />

          {/* Booth footprints */}
          {hallBooths.map((b) => {
            const isSelected = b.id === selectedBoothId;
            const isAvail = b.status === 'Available';
            const isResv = b.status === 'Reserved';
            const bx = toX(b.posX - b.width / 2);
            const by = toY(b.posZ - b.depth / 2);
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
            const textColor = isSelected || (!isAvail && !isResv) ? '#FFFFFF' : isResv ? '#B45309' : '#1E40AF';
            return (
              <g
                key={b.id}
                className="cursor-pointer"
                onClick={(ev) => {
                  ev.stopPropagation();
                  const rad = (b.rotY * Math.PI) / 180;
                  const dist = Math.max(b.depth / 2 + 4.5, 6);
                  const tx = b.posX + Math.sin(rad) * dist;
                  const tz = b.posZ + Math.cos(rad) * dist;
                  const yawToBooth = Math.atan2(-(b.posX - tx), -(b.posZ - tz));
                  onSelectBooth(b.id);
                  onTeleport(
                    Math.max(-hall.width / 2 + 2, Math.min(hall.width / 2 - 2, tx)),
                    Math.max(minZ + 2, Math.min(maxZ - 2, tz)),
                    yawToBooth
                  );
                }}
              >
                <rect
                  x={bx}
                  y={by}
                  width={bw}
                  height={bh}
                  rx={1.5}
                  fill={fillColor}
                  fillOpacity={isSelected ? 0.94 : isAvail || isResv ? 0.72 : 0.85}
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 1.5 : 1}
                  strokeDasharray={isAvail || isResv ? '2.5 1.5' : undefined}
                />
                {bw >= 12 && (
                  <text
                    x={bx + bw / 2}
                    y={by + bh / 2 + 2}
                    textAnchor="middle"
                    fontSize={bw < 18 ? '4.8' : '5.6'}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                    fill={textColor}
                    pointerEvents="none"
                  >
                    {b.code}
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
          {/* Facing line */}
          <line
            x1={cx}
            y1={cy}
            x2={cx + dirX * 10}
            y2={cy + dirY * 10}
            stroke="#1D4ED8"
            strokeWidth={1.5}
            pointerEvents="none"
          />
          {/* Visitor marker */}
          <circle
            cx={cx}
            cy={cy}
            r={3.5}
            fill="#0F172A"
            stroke="#FFFFFF"
            strokeWidth={1.25}
            pointerEvents="none"
          />
        </svg>
        <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1.5 px-0.5">
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-[2px] border border-dashed border-[#1D4ED8] bg-blue-100" />
            {t('招商中', 'Open')}{' '}
            <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
              {hallBooths.filter((b) => b.status === 'Available').length}
            </span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-[2px] border border-dashed border-amber-600 bg-amber-100" />
            {t('意向', 'Held')}{' '}
            <span className="font-mono font-semibold text-amber-700 tabular-nums">
              {hallBooths.filter((b) => b.status === 'Reserved').length}
            </span>
          </span>
          <span className="text-slate-400">{t('点击传送', 'Click')}</span>
        </div>
      </div>
    </div>
  );
};
