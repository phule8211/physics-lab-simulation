import React, { useMemo, useRef, useState } from 'react';
import { Crosshair, Microscope, Ruler, Trash2 } from 'lucide-react';
import {
  CaliperMeasurement,
  MICROSCOPE_MAGNIFICATIONS,
  MicroscopeMagnification,
  PointPx,
  computeMicroscopeCalibration,
  formatLengthUmOrMm,
  measureCaliperDistance,
} from '../../../utils/metrologyMath';
import type { CutEdgeStatus } from '../../../utils/laserPhysicsEngine';

interface OpticalMicroscopePanelProps {
  materialColor: string;
  materialName: string;
  kerfWidthMm: number;
  hazWidthUm: number;
  roughnessRaUm: number;
  edgeStatus: CutEdgeStatus;
  isCutThrough: boolean;
  measurements: CaliperMeasurement[];
  onAddMeasurement: (m: CaliperMeasurement) => void;
  onRemoveMeasurement: (id: string) => void;
  onClearMeasurements: () => void;
}

const VIEWPORT_W = 480;
const VIEWPORT_H = 300;

/**
 * Interactive Virtual Optical Microscope (10x - 500x) with calibrated reticle grid,
 * dynamic scale bar, physical kerf/HAZ morphology, and 2-point interactive Caliper tool.
 */
export const OpticalMicroscopePanel: React.FC<OpticalMicroscopePanelProps> = ({
  materialColor,
  materialName,
  kerfWidthMm,
  hazWidthUm,
  roughnessRaUm,
  edgeStatus,
  isCutThrough,
  measurements,
  onAddMeasurement,
  onRemoveMeasurement,
  onClearMeasurements,
}) => {
  const [magnification, setMagnification] = useState<MicroscopeMagnification>(50);
  const [showReticle, setShowReticle] = useState(true);
  const [firstPoint, setFirstPoint] = useState<PointPx | null>(null);
  const [hoverPoint, setHoverPoint] = useState<PointPx | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const cal = useMemo(
    () => computeMicroscopeCalibration(magnification, VIEWPORT_W, VIEWPORT_H),
    [magnification]
  );

  const kerfUm = Math.max(5, kerfWidthMm * 1000);
  const kerfHalfPx = Math.max(2, Math.min(180, (kerfUm / cal.umPerPx) / 2));
  const hazPx = Math.min(200, hazWidthUm / cal.umPerPx);
  const cx = VIEWPORT_W / 2;

  const toViewportCoords = (e: React.MouseEvent<SVGSVGElement>): PointPx => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: cx, y: VIEWPORT_H / 2 };
    const x = Math.max(0, Math.min(VIEWPORT_W, ((e.clientX - rect.left) / rect.width) * VIEWPORT_W));
    const y = Math.max(0, Math.min(VIEWPORT_H, ((e.clientY - rect.top) / rect.height) * VIEWPORT_H));
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = toViewportCoords(e);
    if (!firstPoint) {
      setFirstPoint(pt);
    } else {
      const m = measureCaliperDistance(
        firstPoint,
        pt,
        magnification,
        VIEWPORT_W,
        VIEWPORT_H,
        `Đo #${measurements.length + 1} (${magnification}×)`
      );
      onAddMeasurement(m);
      setFirstPoint(null);
      setHoverPoint(null);
    }
  };

  const handleQuickPresetMeasure = (kind: 'KERF' | 'HAZ') => {
    const y = VIEWPORT_H * 0.5;
    if (kind === 'KERF') {
      const p1 = { x: Number((cx - kerfHalfPx).toFixed(1)), y };
      const p2 = { x: Number((cx + kerfHalfPx).toFixed(1)), y };
      onAddMeasurement(
        measureCaliperDistance(p1, p2, magnification, VIEWPORT_W, VIEWPORT_H, `Rãnh Kerf (${magnification}×)`)
      );
    } else {
      const p1 = { x: Number((cx + kerfHalfPx).toFixed(1)), y: y + 26 };
      const p2 = { x: Number((cx + kerfHalfPx + Math.max(2, hazPx)).toFixed(1)), y: y + 26 };
      onAddMeasurement(
        measureCaliperDistance(p1, p2, magnification, VIEWPORT_W, VIEWPORT_H, `Vùng HAZ (${magnification}×)`)
      );
    }
  };

  const livePreview = useMemo(() => {
    if (!firstPoint || !hoverPoint) return null;
    return measureCaliperDistance(firstPoint, hoverPoint, magnification, VIEWPORT_W, VIEWPORT_H);
  }, [firstPoint, hoverPoint, magnification]);

  // Rippled edge micro-roughness SVG path along kerf wall
  const buildEdgeWallPath = (side: -1 | 1): string => {
    const pts: string[] = [];
    const amp = Math.min(5, Math.max(0.4, (roughnessRaUm / cal.umPerPx) * 1.4));
    for (let y = 0; y <= VIEWPORT_H; y += 12) {
      const jitter = Math.sin(y * 0.19 + side) * amp + Math.cos(y * 0.43) * (amp * 0.5);
      const x = cx + side * (kerfHalfPx + jitter);
      pts.push(`${y === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y}`);
    }
    return pts.join(' ');
  };

  const hazFill =
    edgeStatus === 'charring'
      ? '#451a03'
      : edgeStatus === 'melting_burr'
        ? '#ea580c'
        : edgeStatus === 'cracking'
          ? '#be123c'
          : '#d97706';

  return (
    <div className="flex flex-col h-full p-4 bg-slate-950/90 space-y-3 overflow-y-auto">
      {/* Top Microscope Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
            <Microscope className="w-4 h-4" /> Kính Hiển Vi Quang Học Ảo
          </span>
          <span className="text-[10px] font-mono text-slate-400">
            FOV: {formatLengthUmOrMm(cal.fovWidthUm)} · {cal.umPerPx.toFixed(2)} µm/px
          </span>
        </div>

        <div className="flex items-center space-x-1">
          {MICROSCOPE_MAGNIFICATIONS.map((mag) => (
            <button
              key={mag}
              type="button"
              onClick={() => {
                setMagnification(mag);
                setFirstPoint(null);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-all ${
                magnification === mag
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-bold'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              {mag}×
            </button>
          ))}
        </div>
      </div>

      {/* Sub-toolbar: Reticle, Caliper Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowReticle(!showReticle)}
            className={`px-2 py-1 rounded-md border flex items-center gap-1 font-mono ${
              showReticle
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            <Crosshair className="w-3 h-3" /> Lưới Reticle
          </button>
          <button
            type="button"
            onClick={() => handleQuickPresetMeasure('KERF')}
            className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-mono flex items-center gap-1"
          >
            <Ruler className="w-3 h-3" /> Đo rãnh Kerf
          </button>
          <button
            type="button"
            onClick={() => handleQuickPresetMeasure('HAZ')}
            className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-mono flex items-center gap-1"
          >
            <Ruler className="w-3 h-3" /> Đo vùng HAZ
          </button>
        </div>
        <span className="text-slate-400 font-mono">
          {firstPoint
            ? '👆 Click điểm thứ 2 trên mẫu để chốt khoảng cách'
            : 'Click 2 điểm bất kỳ trên ảnh kính hiển vi để đo'}
        </span>
      </div>

      {/* Microscope Optical Viewport */}
      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-700/90 bg-slate-950 shadow-inner">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEWPORT_W} ${VIEWPORT_H}`}
          onClick={handleSvgClick}
          onMouseMove={(e) => {
            if (firstPoint) setHoverPoint(toViewportCoords(e));
          }}
          className="w-full h-auto cursor-crosshair select-none block"
          role="img"
          aria-label="Mặt phẳng soi kính hiển vi quang học ảo"
        >
          <defs>
            <linearGradient id="leftHaz" x1="1" y1="0" x2="0" y2="0">
              <stop offset="0%" stopColor={hazFill} stopOpacity="0.72" />
              <stop offset="100%" stopColor={hazFill} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="rightHaz" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={hazFill} stopOpacity="0.72" />
              <stop offset="100%" stopColor={hazFill} stopOpacity="0" />
            </linearGradient>
            <radialGradient id="vignette" cx="50%" cy="50%" r="70%">
              <stop offset="65%" stopColor="#000000" stopOpacity="0" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0.55" />
            </radialGradient>
          </defs>

          {/* Material Substrate Surface */}
          <rect x={0} y={0} width={VIEWPORT_W} height={VIEWPORT_H} fill={materialColor || '#475569'} fillOpacity={0.38} />

          {/* Subtle grain / surface texture lines */}
          {Array.from({ length: 14 }).map((_, i) => (
            <line
              key={`grain-${i}`}
              x1={0}
              y1={(i + 0.5) * (VIEWPORT_H / 14)}
              x2={VIEWPORT_W}
              y2={(i + 0.5) * (VIEWPORT_H / 14) + (i % 2 === 0 ? 4 : -4)}
              stroke="#ffffff"
              strokeOpacity={0.04}
              strokeWidth={1}
            />
          ))}

          {/* Left & Right Heat-Affected Zone (HAZ) Halos */}
          {hazPx > 0.5 && (
            <>
              <rect x={cx - kerfHalfPx - hazPx} y={0} width={hazPx} height={VIEWPORT_H} fill="url(#leftHaz)" />
              <rect x={cx + kerfHalfPx} y={0} width={hazPx} height={VIEWPORT_H} fill="url(#rightHaz)" />
            </>
          )}

          {/* Central Kerf Groove / Cut Slot */}
          <rect
            x={cx - kerfHalfPx}
            y={0}
            width={kerfHalfPx * 2}
            height={VIEWPORT_H}
            fill={isCutThrough ? '#020617' : '#0f172a'}
          />

          {/* Roughness / Edge Morphology Wall Lines */}
          <path d={buildEdgeWallPath(-1)} fill="none" stroke={edgeStatus === 'clean' ? '#38bdf8' : '#fbbf24'} strokeWidth={1.6} />
          <path d={buildEdgeWallPath(1)} fill="none" stroke={edgeStatus === 'clean' ? '#38bdf8' : '#fbbf24'} strokeWidth={1.6} />

          {/* Thermal shock micro-cracks when cracking */}
          {edgeStatus === 'cracking' && (
            <g stroke="#fb7185" strokeWidth={1.3} fill="none">
              <polyline points={`${cx - kerfHalfPx},80 ${cx - kerfHalfPx - 24},96 ${cx - kerfHalfPx - 45},88`} />
              <polyline points={`${cx + kerfHalfPx},195 ${cx + kerfHalfPx + 28},210 ${cx + kerfHalfPx + 50},202`} />
            </g>
          )}

          {/* Calibrated Reticle Grid */}
          {showReticle && (
            <g stroke="#22d3ee" strokeOpacity={0.25} strokeWidth={0.75}>
              <line x1={cx} y1={0} x2={cx} y2={VIEWPORT_H} strokeDasharray="4 4" />
              <line x1={0} y1={VIEWPORT_H / 2} x2={VIEWPORT_W} y2={VIEWPORT_H / 2} strokeDasharray="4 4" />
              {[0.25, 0.75].map((f) => (
                <React.Fragment key={f}>
                  <line x1={VIEWPORT_W * f} y1={0} x2={VIEWPORT_W * f} y2={VIEWPORT_H} strokeOpacity={0.12} />
                  <line x1={0} y1={VIEWPORT_H * f} x2={VIEWPORT_W} y2={VIEWPORT_H * f} strokeOpacity={0.12} />
                </React.Fragment>
              ))}
              <circle cx={cx} cy={VIEWPORT_H / 2} r={Math.min(85, VIEWPORT_H * 0.3)} fill="none" strokeOpacity={0.18} />
            </g>
          )}

          {/* Recorded Caliper Measurements */}
          {measurements.map((m) => {
            const midX = (m.p1.x + m.p2.x) / 2;
            const midY = (m.p1.y + m.p2.y) / 2;
            return (
              <g key={m.id}>
                <line x1={m.p1.x} y1={m.p1.y} x2={m.p2.x} y2={m.p2.y} stroke="#34d399" strokeWidth={1.8} />
                <circle cx={m.p1.x} cy={m.p1.y} r={3.2} fill="#34d399" />
                <circle cx={m.p2.x} cy={m.p2.y} r={3.2} fill="#34d399" />
                <rect x={midX - 34} y={midY - 18} width={68} height={15} rx={3} fill="#020617" fillOpacity={0.85} stroke="#10b981" strokeWidth={0.8} />
                <text x={midX} y={midY - 8} textAnchor="middle" fill="#6ee7b7" fontSize="9.5" fontFamily="monospace">
                  {formatLengthUmOrMm(m.distanceUm)}
                </text>
              </g>
            );
          })}

          {/* Pending Caliper Point & Live Line */}
          {firstPoint && (
            <g>
              <circle cx={firstPoint.x} cy={firstPoint.y} r={4} fill="#fbbf24" />
              {hoverPoint && livePreview && (
                <>
                  <line
                    x1={firstPoint.x}
                    y1={firstPoint.y}
                    x2={hoverPoint.x}
                    y2={hoverPoint.y}
                    stroke="#fbbf24"
                    strokeDasharray="3 2"
                    strokeWidth={1.5}
                  />
                  <text
                    x={(firstPoint.x + hoverPoint.x) / 2}
                    y={(firstPoint.y + hoverPoint.y) / 2 - 8}
                    textAnchor="middle"
                    fill="#fde68a"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {formatLengthUmOrMm(livePreview.distanceUm)}
                  </text>
                </>
              )}
            </g>
          )}

          {/* Optical Vignette + Info Header */}
          <rect x={0} y={0} width={VIEWPORT_W} height={VIEWPORT_H} fill="url(#vignette)" pointerEvents="none" />
          <text x={12} y={18} fill="#cbd5e1" fontSize="10" fontFamily="monospace">
            {materialName} · {magnification}× · Kerf {kerfUm.toFixed(1)} µm · HAZ {hazWidthUm.toFixed(1)} µm
          </text>

          {/* Calibrated Scale Bar (Bottom Right) */}
          <g transform={`translate(${VIEWPORT_W - cal.scaleBarPx - 18}, ${VIEWPORT_H - 22})`}>
            <rect x={-6} y={-14} width={cal.scaleBarPx + 12} height={22} rx={4} fill="#020617" fillOpacity={0.78} />
            <line x1={0} y1={0} x2={cal.scaleBarPx} y2={0} stroke="#f8fafc" strokeWidth={2.5} />
            <line x1={0} y1={-4} x2={0} y2={4} stroke="#f8fafc" strokeWidth={1.5} />
            <line x1={cal.scaleBarPx} y1={-4} x2={cal.scaleBarPx} y2={4} stroke="#f8fafc" strokeWidth={1.5} />
            <text x={cal.scaleBarPx / 2} y={-5} textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
              {cal.scaleBarLabel}
            </text>
          </g>
        </svg>
      </div>

      {/* Recorded Caliper Measurements Table */}
      <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-mono font-bold text-emerald-300">
            Phép đo thước kẹp đã ghi ({measurements.length})
          </span>
          {measurements.length > 0 && (
            <button
              type="button"
              onClick={onClearMeasurements}
              className="text-slate-400 hover:text-rose-300 flex items-center gap-1 text-[10px] font-mono"
            >
              <Trash2 className="w-3 h-3" /> Xóa tất cả
            </button>
          )}
        </div>

        {measurements.length === 0 ? (
          <div className="text-[11px] text-slate-400">
            Click 2 điểm trên mặt mẫu hoặc dùng nút &quot;Đo rãnh Kerf&quot; / &quot;Đo vùng HAZ&quot;.
          </div>
        ) : (
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {measurements.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px] font-mono"
              >
                <span className="text-slate-300 truncate">{m.label}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-emerald-300 font-bold">
                    {formatLengthUmOrMm(m.distanceUm)}
                  </span>
                  <span className="text-slate-500 text-[10px]">({m.angleDeg}°)</span>
                  <button
                    type="button"
                    onClick={() => onRemoveMeasurement(m.id)}
                    className="text-slate-500 hover:text-rose-400"
                    title="Xóa phép đo này"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
