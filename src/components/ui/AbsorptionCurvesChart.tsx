import React, { useMemo, useState } from 'react';
import { MachineId } from '../../types/lab';
import { useLabStore } from '../../store/useLabStore';
import {
  BUILTIN_MATERIAL_IDS,
  MATERIALS_CATALOG,
  type MaterialItem,
  type MaterialType,
} from '../../data/materialsConfig';
import { buildSmoothAbsorptionCurvePoints } from '../../utils/customMaterialRegistry';

export interface AbsorptionCurvePoint {
  wl: number;
  val: number;
  isKeyAnchor?: boolean;
}

export interface AbsorptionChartSeries {
  id: string;
  name: string;
  color: string;
  points: AbsorptionCurvePoint[];
  description: string;
  isCustom?: boolean;
  metaSummary?: string;
}

export const REFERENCE_GROUP_CURVES: readonly AbsorptionChartSeries[] = [
  {
    id: 'METAL',
    name: 'Kim loại (Thép / Nhôm)',
    color: '#f59e0b',
    points: [
      { wl: 200, val: 80 },
      { wl: 355, val: 72, isKeyAnchor: true },
      { wl: 532, val: 55, isKeyAnchor: true },
      { wl: 1064, val: 42, isKeyAnchor: true },
      { wl: 2000, val: 20 },
      { wl: 5000, val: 6 },
      { wl: 10600, val: 2, isKeyAnchor: true },
      { wl: 12000, val: 1.5 },
    ],
    description: 'Hấp thụ mạnh ở UV và Cận hồng ngoại (Fiber). Phản xạ > 98% ở 10.6 µm (CO2).',
  },
  {
    id: 'ORGANIC',
    name: 'Phi kim (Gỗ / Mica / Da)',
    color: '#06b6d4',
    points: [
      { wl: 200, val: 65 },
      { wl: 355, val: 50, isKeyAnchor: true },
      { wl: 532, val: 25, isKeyAnchor: true },
      { wl: 1064, val: 15, isKeyAnchor: true },
      { wl: 2500, val: 60 },
      { wl: 6000, val: 85 },
      { wl: 10600, val: 94, isKeyAnchor: true },
      { wl: 12000, val: 92 },
    ],
    description: 'Hấp thụ cực đại tại 10.6 µm (> 90%), biến năng lượng thành nhiệt bốc hơi hoàn hảo.',
  },
  {
    id: 'GLASS',
    name: 'Kính quang học & Thạch anh',
    color: '#a855f7',
    points: [
      { wl: 200, val: 90 },
      { wl: 355, val: 82, isKeyAnchor: true },
      { wl: 532, val: 1, isKeyAnchor: true },
      { wl: 1064, val: 0.5, isKeyAnchor: true },
      { wl: 2500, val: 20 },
      { wl: 5000, val: 80 },
      { wl: 10600, val: 95, isKeyAnchor: true },
      { wl: 12000, val: 96 },
    ],
    description: 'Trong suốt hoàn toàn ở 1064 nm (Fiber), nhưng hấp thụ gần 100% ở UV 355nm và CO2 10.6µm.',
  },
  {
    id: 'POLYMER',
    name: 'Nhựa Polymer (PE / PVC / Silicon)',
    color: '#ec4899',
    points: [
      { wl: 200, val: 95 },
      { wl: 355, val: 88, isKeyAnchor: true },
      { wl: 532, val: 40, isKeyAnchor: true },
      { wl: 1064, val: 30, isKeyAnchor: true },
      { wl: 3000, val: 75 },
      { wl: 7000, val: 85 },
      { wl: 10600, val: 88, isKeyAnchor: true },
      { wl: 12000, val: 86 },
    ],
    description: 'Năng lượng UV 355nm bẻ gãy trực tiếp mạch carbon-hydro (gia công lạnh không cháy sém).',
  },
];

export function materialToAbsorptionSeries(mat: MaterialItem): AbsorptionChartSeries {
  const { physics } = mat;
  return {
    id: mat.id,
    name: mat.name,
    color: mat.color || '#38bdf8',
    points: buildSmoothAbsorptionCurvePoints(physics.absorptionByWavelength, mat.category, 28),
    description: mat.description,
    isCustom: Boolean(mat.isCustom),
    metaSummary: `ρ=${physics.densityKgM3} kg/m³ • k=${physics.thermalConductivityWPerMK} W/(m·K) • F_th=${physics.ablationThresholdFthJPerCm2} J/cm²`,
  };
}

/**
 * Builds the complete list of SVG absorption curves dynamically combining reference/library materials
 * and all user-defined custom materials with smooth PCHIP wavelength interpolation.
 */
export function buildAbsorptionChartSeries(options?: {
  customMaterials?: readonly MaterialItem[];
  curveMode?: 'groups' | 'library';
}): AbsorptionChartSeries[] {
  const customSeries = (options?.customMaterials ?? []).map(materialToAbsorptionSeries);
  if (options?.curveMode === 'library') {
    const builtinSeries = BUILTIN_MATERIAL_IDS.map((id) =>
      materialToAbsorptionSeries(MATERIALS_CATALOG[id])
    );
    return [...builtinSeries, ...customSeries];
  }
  return [...REFERENCE_GROUP_CURVES, ...customSeries];
}

interface ChartProps {
  activeMachineId?: MachineId;
  activeMaterialId?: MaterialType;
  customMaterialsOverride?: readonly MaterialItem[];
  onOpenMaterialManager?: () => void;
}

export function AbsorptionCurvesChart({
  activeMachineId,
  activeMaterialId,
  customMaterialsOverride,
  onOpenMaterialManager,
}: ChartProps) {
  const storeCustomMaterials = useLabStore((s) => s.customMaterials);
  const customMaterials = customMaterialsOverride ?? storeCustomMaterials;

  const [selectedMaterial, setSelectedMaterial] = useState<string>('ALL');
  const [curveMode, setCurveMode] = useState<'groups' | 'library'>('groups');

  const series = useMemo(
    () => buildAbsorptionChartSeries({ customMaterials, curveMode }),
    [customMaterials, curveMode]
  );

  // Reset filter if a previously selected custom material was deleted
  const effectiveSelected =
    selectedMaterial === 'ALL' || series.some((s) => s.id === selectedMaterial)
      ? selectedMaterial
      : 'ALL';

  // SVG dimensions
  const width = 540;
  const height = 260;
  const padding = { top: 25, right: 30, bottom: 40, left: 45 };

  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;

  // Wavelength mapping (Logarithmic scale from 200 nm to 12,000 nm)
  const minLog = Math.log10(200);
  const maxLog = Math.log10(12000);

  const getX = (wl: number) => {
    const val = (Math.log10(wl) - minLog) / (maxLog - minLog);
    return padding.left + val * plotW;
  };

  const getY = (absorptionPercent: number) => {
    return padding.top + plotH - (absorptionPercent / 100) * plotH;
  };

  // Laser Wavelength Reference Markers
  const lasers = [
    { id: 'UV_LASER', name: 'UV 355nm', wl: 355, color: '#8b5cf6' },
    { id: 'FIBER_LASER', name: 'Fiber 1064nm', wl: 1064, color: '#f59e0b' },
    { id: 'CO2_LASER', name: 'CO2 10.6µm', wl: 10600, color: '#06b6d4' },
  ];

  // Build SVG polyline path across smoothed points
  const makePath = (points: AbsorptionCurvePoint[]) => {
    return points.reduce((acc, pt, idx) => {
      const x = getX(pt.wl).toFixed(2);
      const y = getY(pt.val).toFixed(2);
      return idx === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
    }, '');
  };

  return (
    <div
      data-testid="absorption-curves-chart"
      className="bg-slate-950/80 p-4 rounded-2xl border border-slate-800 space-y-4"
    >
      {/* Title & Mode Switch */}
      <div className="flex flex-col gap-2.5 border-b border-slate-800/80 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-lab-amber" />
              <span>Đồ Thị Đường Cong Hấp Thụ Năng Lượng Quang Học</span>
            </h4>
            <p className="text-[11px] text-slate-400">
              Nội suy mượt PCHIP theo bước sóng (λ = 200 nm – 12 µm) · Tự đồng bộ vật liệu tùy chỉnh
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-mono">
              <button
                onClick={() => setCurveMode('groups')}
                className={`px-2 py-0.5 rounded transition-all ${
                  curveMode === 'groups'
                    ? 'bg-cyan-500/20 text-cyan-300 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Nhóm + Custom
              </button>
              <button
                onClick={() => setCurveMode('library')}
                className={`px-2 py-0.5 rounded transition-all ${
                  curveMode === 'library'
                    ? 'bg-cyan-500/20 text-cyan-300 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Thư viện ({BUILTIN_MATERIAL_IDS.length + customMaterials.length})
              </button>
            </div>
            {onOpenMaterialManager && (
              <button
                onClick={onOpenMaterialManager}
                className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold transition-all"
              >
                + Quản lý vật liệu
              </button>
            )}
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() => setSelectedMaterial('ALL')}
            className={`px-2 py-1 rounded text-[10px] font-semibold border transition-all ${
              effectiveSelected === 'ALL'
                ? 'bg-lab-cyan text-slate-950 border-lab-cyan'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            Tất cả ({series.length})
          </button>
          {series.map((m) => {
            const isActiveSpecimen = activeMaterialId === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedMaterial(m.id)}
                className={`px-2 py-1 rounded text-[10px] font-semibold border transition-all flex items-center gap-1 ${
                  effectiveSelected === m.id
                    ? 'bg-slate-800 text-white border-slate-600 shadow'
                    : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-white'
                }`}
                style={{
                  color: effectiveSelected === m.id ? m.color : undefined,
                  borderColor:
                    effectiveSelected === m.id || isActiveSpecimen ? `${m.color}90` : undefined,
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: m.color }} />
                <span>{m.name.split('(')[0].trim()}</span>
                {m.isCustom && (
                  <span className="text-[8px] px-1 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                    CUSTOM
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SVG Plot */}
      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-w-[600px] mx-auto overflow-visible select-none"
        >
          {/* Grid lines & Y-Axis ticks */}
          {[0, 25, 50, 75, 100].map((val) => {
            const y = getY(val);
            return (
              <g key={`grid-y-${val}`}>
                <line
                  x1={padding.left}
                  y1={y}
                  x2={width - padding.right}
                  y2={y}
                  stroke="#334155"
                  strokeDasharray="3 3"
                  strokeOpacity={0.4}
                />
                <text
                  x={padding.left - 8}
                  y={y + 3}
                  fill="#94a3b8"
                  fontSize={10}
                  textAnchor="end"
                  fontFamily="monospace"
                >
                  {val}%
                </text>
              </g>
            );
          })}

          {/* X-Axis Logarithmic Ticks */}
          {[
            { wl: 200, label: '200nm' },
            { wl: 355, label: '355nm' },
            { wl: 532, label: '532nm' },
            { wl: 1064, label: '1.06µm' },
            { wl: 2500, label: '2.5µm' },
            { wl: 5000, label: '5µm' },
            { wl: 10600, label: '10.6µm' },
          ].map((tick) => {
            const x = getX(tick.wl);
            return (
              <g key={`grid-x-${tick.wl}`}>
                <line
                  x1={x}
                  y1={padding.top}
                  x2={x}
                  y2={height - padding.bottom}
                  stroke="#334155"
                  strokeDasharray="2 2"
                  strokeOpacity={0.25}
                />
                <text
                  x={x}
                  y={height - padding.bottom + 16}
                  fill="#94a3b8"
                  fontSize={9}
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  {tick.label}
                </text>
              </g>
            );
          })}

          {/* 3 Laser Vertical Position Reference Lines */}
          {lasers.map((ls) => {
            const x = getX(ls.wl);
            const isHighlight = activeMachineId === ls.id;
            return (
              <g key={ls.id}>
                <line
                  x1={x}
                  y1={padding.top - 5}
                  x2={x}
                  y2={height - padding.bottom}
                  stroke={ls.color}
                  strokeWidth={isHighlight ? 2 : 1}
                  strokeDasharray={isHighlight ? 'none' : '4 3'}
                  strokeOpacity={isHighlight ? 1 : 0.6}
                />
                <text
                  x={x}
                  y={padding.top - 10}
                  fill={ls.color}
                  fontSize={9.5}
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {ls.name}
                </text>
              </g>
            );
          })}

          {/* Material Curves */}
          {series.map((mat) => {
            if (effectiveSelected !== 'ALL' && effectiveSelected !== mat.id) return null;
            const isActiveSpecimen = activeMaterialId === mat.id;
            const anchorDots = mat.points.filter((p) => p.isKeyAnchor || mat.points.length <= 10);
            return (
              <g key={mat.id} data-curve-id={mat.id}>
                <path
                  d={makePath(mat.points)}
                  fill="none"
                  stroke={mat.color}
                  strokeWidth={mat.isCustom || isActiveSpecimen ? 3.2 : 2.5}
                  strokeDasharray={mat.isCustom ? 'none' : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={mat.isCustom || isActiveSpecimen ? 0.98 : 0.8}
                />
                {anchorDots.map((pt, pIdx) => (
                  <circle
                    key={pIdx}
                    cx={getX(pt.wl)}
                    cy={getY(pt.val)}
                    r={mat.isCustom || isActiveSpecimen ? 3.8 : 3.2}
                    fill={mat.color}
                    stroke="#0f172a"
                    strokeWidth={1.5}
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Dynamic Explanation Card */}
      <div className="grid sm:grid-cols-2 gap-2 text-xs pt-1">
        {series.map((mat) => {
          if (effectiveSelected !== 'ALL' && effectiveSelected !== mat.id) return null;
          return (
            <div
              key={mat.id}
              className={`p-2.5 rounded-xl border space-y-1 ${
                mat.isCustom
                  ? 'bg-emerald-950/20 border-emerald-700/40'
                  : 'bg-slate-900/60 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-bold" style={{ color: mat.color }}>
                <div className="flex items-center space-x-1.5 truncate">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: mat.color }} />
                  <span className="truncate">{mat.name}</span>
                </div>
                {mat.isCustom && (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex-shrink-0">
                    CUSTOM
                  </span>
                )}
              </div>
              {mat.metaSummary && (
                <div className="text-[10px] font-mono text-cyan-300/90">{mat.metaSummary}</div>
              )}
              <p className="text-[11px] text-slate-300 leading-relaxed">{mat.description}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
