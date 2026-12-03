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

const VIEWPORT_W = 540;
const VIEWPORT_H = 340;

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
  const kerfHalfPx = Math.max(2, Math.min(180, kerfUm / cal.umPerPx / 2));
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
        `#${measurements.length + 1} (${magnification}×)`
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
        measureCaliperDistance(p1, p2, magnification, VIEWPORT_W, VIEWPORT_H, `Kerf (${magnification}×)`)
      );
    } else {
      const p1 = { x: Number((cx + kerfHalfPx).toFixed(1)), y: y + 26 };
      const p2 = { x: Number((cx + kerfHalfPx + Math.max(2, hazPx)).toFixed(1)), y: y + 26 };
      onAddMeasurement(
        measureCaliperDistance(p1, p2, magnification, VIEWPORT_W, VIEWPORT_H, `HAZ (${magnification}×)`)
      );
    }
  };

  const livePreview = useMemo(() => {
    if (!firstPoint || !hoverPoint) return null;
    return measureCaliperDistance(firstPoint, hoverPoint, magnification, VIEWPORT_W, VIEWPORT_H);
  }, [firstPoint, hoverPoint, magnification]);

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
    <div className="flex flex-col h-full p-3 sm:p-4 bg-lab-bg/60 gap-2.5 overflow-y-auto">
      {/* Compact Microscope Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-lab-accent flex items-center gap-1.5">
            <Microscope className="w-4 h-4" /> Kính Hiển Vi Quang Học Ảo
          </span>
          <span className="text-[10px] font-mono tabular-nums text-slate-400">
            {formatLengthUmOrMm(cal.fovWidthUm)} · {cal.umPerPx.toFixed(2)}µm/px
          </span>
        </div>

        <div className="flex items-center gap-1">
          {MICROSCOPE_MAGNIFICATIONS.map((mag) => (
            <button
              key={mag}
              type="button"
              onClick={() => {
                setMagnification(mag);
                setFirstPoint(null);
              }}
              className={`px-2 py-1 rounded-lg text-[11px] font-mono tabular-nums border transition-colors ${
                magnification === mag
                  ? 'bg-lab-accent/20 border-lab-accent/50 text-cyan-200 font-semibold'
                  : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
              }`}
            >
              {mag}×
            </button>
          ))}
        </div>
      </div>

      {/* Caliper Quick Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowReticle(!showReticle)}
            className={`px-2 py-1 rounded-lg border flex items-center gap-1 font-mono ${
              showReticle
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                : 'bg-white/[0.04] border-white/[0.08] text-slate-400'
            }`}
          >
            <Crosshair className="w-3 h-3" /> Reticle
          </button>
          <button
            type="button"
            onClick={() => handleQuickPresetMeasure('KERF')}
            className="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-cyan-300 font-mono flex items-center gap-1"
          >
            <Ruler className="w-3 h-3" /> +Kerf
          </button>
          <button
            type="button"
            onClick={() => handleQuickPresetMeasure('HAZ')}
            className="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-amber-300 font-mono flex items-center gap-1"
          >
            <Ruler className="w-3 h-3" /> +HAZ
          </button>
        </div>

        <span className="font-mono text-[10px] text-lab-muted">
          {firstPoint ? 'Click điểm #2' : 'Click 2 điểm để đo'}
        </span>
      </div>

      {/* Large Optical Viewport */}
      <div className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-slate-950 flex-1 min-h-[240px]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEWPORT_W} ${VIEWPORT_H}`}
          onClick={handleSvgClick}
          onMouseMove={(e) => {
            if (firstPoint) setHoverPoint(toViewportCoords(e));
          }}
          className="w-full h-full cursor-crosshair select-none block"
          role="img"
          aria-label="Kính Hiển Vi Quang Học Ảo"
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

          <rect x={0} y={0} width={VIEWPORT_W} height={VIEWPORT_H} fill={materialColor || '#475569'} fillOpacity={0.38} />

          {hazPx > 0.5 && (
            <>
              <rect x={cx - kerfHalfPx - hazPx} y={0} width={hazPx} height={VIEWPORT_H} fill="url(#leftHaz)" />
              <rect x={cx + kerfHalfPx} y={0} width={hazPx} height={VIEWPORT_H} fill="url(#rightHaz)" />
            </>
          )}

          <rect
            x={cx - kerfHalfPx}
            y={0}
            width={kerfHalfPx * 2}
            height={VIEWPORT_H}
            fill={isCutThrough ? '#020617' : '#0f172a'}
          />

          <path d={buildEdgeWallPath(-1)} fill="none" stroke={edgeStatus === 'clean' ? '#38bdf8' : '#fbbf24'} strokeWidth={1.6} />
          <path d={buildEdgeWallPath(1)} fill="none" stroke={edgeStatus === 'clean' ? '#38bdf8' : '#fbbf24'} strokeWidth={1.6} />

          {edgeStatus === 'cracking' && (
            <g stroke="#fb7185" strokeWidth={1.3} fill="none">
              <polyline points={`${cx - kerfHalfPx},90 ${cx - kerfHalfPx - 24},106 ${cx - kerfHalfPx - 45},98`} />
              <polyline points={`${cx + kerfHalfPx},220 ${cx + kerfHalfPx + 28},235 ${cx + kerfHalfPx + 50},227`} />
            </g>
          )}

          {showReticle && (
            <g stroke="#22d3ee" strokeOpacity={0.25} strokeWidth={0.75}>
              <line x1={cx} y1={0} x2={cx} y2={VIEWPORT_H} strokeDasharray="4 4" />
              <line x1={0} y1={VIEWPORT_H / 2} x2={VIEWPORT_W} y2={VIEWPORT_H / 2} strokeDasharray="4 4" />
              <circle cx={cx} cy={VIEWPORT_H / 2} r={Math.min(95, VIEWPORT_H * 0.3)} fill="none" strokeOpacity={0.18} />
            </g>
          )}

          {measurements.map((m) => {
            const midX = (m.p1.x + m.p2.x) / 2;
            const midY = (m.p1.y + m.p2.y) / 2;
            return (
              <g key={m.id}>
                <line x1={m.p1.x} y1={m.p1.y} x2={m.p2.x} y2={m.p2.y} stroke="#34d399" strokeWidth={1.8} />
                <circle cx={m.p1.x} cy={m.p1.y} r={3.2} fill="#34d399" />
                <circle cx={m.p2.x} cy={m.p2.y} r={3.2} fill="#34d399" />
                <rect x={midX - 34} y={midY - 18} width={68} height={15} rx={3} fill="#020617" fillOpacity={0.85} stroke="#10b981" strokeWidth={0.8} />
                <text x={midX} y={midY - 8} textAnchor="middle" fill="#6ee7b7" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                  {formatLengthUmOrMm(m.distanceUm)}
                </text>
              </g>
            );
          })}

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
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatLengthUmOrMm(livePreview.distanceUm)}
                  </text>
                </>
              )}
            </g>
          )}

          <rect x={0} y={0} width={VIEWPORT_W} height={VIEWPORT_H} fill="url(#vignette)" pointerEvents="none" />
          <text x={12} y={18} fill="#cbd5e1" fontSize="10" fontFamily="JetBrains Mono, monospace">
            {materialName} · {magnification}× · Kerf {kerfUm.toFixed(0)}µm · HAZ {hazWidthUm.toFixed(0)}µm
          </text>

          <g transform={`translate(${VIEWPORT_W - cal.scaleBarPx - 18}, ${VIEWPORT_H - 22})`}>
            <rect x={-6} y={-14} width={cal.scaleBarPx + 12} height={22} rx={4} fill="#020617" fillOpacity={0.78} />
            <line x1={0} y1={0} x2={cal.scaleBarPx} y2={0} stroke="#f8fafc" strokeWidth={2.5} />
            <line x1={0} y1={-4} x2={0} y2={4} stroke="#f8fafc" strokeWidth={1.5} />
            <line x1={cal.scaleBarPx} y1={-4} x2={cal.scaleBarPx} y2={4} stroke="#f8fafc" strokeWidth={1.5} />
            <text x={cal.scaleBarPx / 2} y={-5} textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="bold">
              {cal.scaleBarLabel}
            </text>
          </g>
        </svg>
      </div>

      {/* Compact Recorded Measurements Strip */}
      {measurements.length > 0 && (
        <div className="lab-glass-subtle rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto">
          {measurements.map((m) => (
            <span
              key={m.id}
              className="px-2 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] font-mono tabular-nums text-[11px] text-emerald-300 inline-flex items-center gap-1.5 shrink-0"
            >
              <span className="text-slate-400">{m.label}:</span>
              <b>{formatLengthUmOrMm(m.distanceUm)}</b>
              <button
                type="button"
                onClick={() => onRemoveMeasurement(m.id)}
                className="text-slate-500 hover:text-rose-400"
              >
                ×
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onClearMeasurements}
            className="ml-auto px-2 py-1 text-[10px] text-slate-400 hover:text-rose-300 flex items-center gap-1 shrink-0"
          >
            <Trash2 className="w-3 h-3" /> Xóa
          </button>
        </div>
      )}
    </div>
  );
};
