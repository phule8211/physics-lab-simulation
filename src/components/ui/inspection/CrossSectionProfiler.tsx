import React, { useMemo, useState } from 'react';
import { FlaskConical, Layers, Zap } from 'lucide-react';
import { MaterialType, resolveMaterialItem } from '../../../data/materialsConfig';
import { useLabStore } from '../../../store/useLabStore';
import { EtchSolutionId, computeEtchKinetics } from '../../../utils/chemistryEngine';
import {
  CrossSectionMetrics,
  computeWetEtchCrossSectionMetrics,
} from '../../../utils/metrologyMath';

interface CrossSectionProfilerProps {
  laserMetrics: CrossSectionMetrics;
  materialId: MaterialType;
  materialColor: string;
}

const ETCH_SOLUTIONS: { id: EtchSolutionId; label: string }[] = [
  { id: 'HF_BOE', label: 'HF / BOE (SiO₂/Glass)' },
  { id: 'HNO3_HF', label: 'HNA (HNO₃ + HF)' },
  { id: 'AQUA_REGIA', label: 'Aqua Regia (3 HCl : 1 HNO₃)' },
  { id: 'HCl_H2O2', label: 'SC-2 (HCl + H₂O₂)' },
];

/**
 * 2D Cross-Section Profiler visualizing laser groove (depth, kerf taper angle, HAZ, Ra roughness)
 * and wet chemical etching profile (vertical etch depth + lateral isotropic undercut under mask).
 */
export const CrossSectionProfiler: React.FC<CrossSectionProfilerProps> = ({
  laserMetrics,
  materialId,
  materialColor,
}) => {
  const [profileMode, setProfileMode] = useState<'LASER' | 'WET_ETCH'>('LASER');
  const [etchSolution, setEtchSolution] = useState<EtchSolutionId>('HNO3_HF');

  const customMaterials = useLabStore((s) => s.customMaterials);
  const etchBathTempC = useLabStore((s) => s.etchBathTempC);
  const etchConcentrationPercent = useLabStore((s) => s.etchConcentrationPercent);
  const etchTargetDurationSec = useLabStore((s) => s.etchTargetDurationSec);
  const etchFeatureWidthUm = useLabStore((s) => s.etchFeatureWidthUm);

  const mat = resolveMaterialItem(materialId, customMaterials);

  const wetEtchResult = useMemo(
    () =>
      computeEtchKinetics({
        materialId,
        solutionId: etchSolution,
        concentrationPercent: etchConcentrationPercent,
        bathTempC: etchBathTempC,
        immersionSeconds: etchTargetDurationSec,
        initialFeatureWidthUm: etchFeatureWidthUm,
        customMaterials,
      }),
    [
      materialId,
      etchSolution,
      etchConcentrationPercent,
      etchBathTempC,
      etchTargetDurationSec,
      etchFeatureWidthUm,
      customMaterials,
    ]
  );

  const wetMetrics = useMemo(
    () => computeWetEtchCrossSectionMetrics(wetEtchResult, mat.physics.plateThicknessMm),
    [wetEtchResult, mat.physics.plateThicknessMm]
  );

  const active = profileMode === 'LASER' ? laserMetrics : wetMetrics;

  // SVG coordinates
  const W = 460;
  const H = 250;
  const plateLeft = 44;
  const plateRight = W - 44;
  const plateTop = 58;
  const plateH = 115;
  const plateBottom = plateTop + plateH;
  const cx = W / 2;

  const depthFrac = Math.min(1, active.depthUm / Math.max(1, active.plateThicknessUm));
  const grooveBotY = plateTop + depthFrac * plateH;
  const umScale = Math.min(130 / Math.max(60, active.topWidthUm), 0.75);
  const topHalfPx = Math.max(14, (active.topWidthUm * umScale) / 2);
  const botHalfPx = Math.max(6, (active.bottomWidthUm * umScale) / 2);
  const hazPx = Math.min(72, active.hazWidthUm * umScale * 0.75);
  const undercutPx = Math.min(54, active.undercutUm * umScale);

  // Build wavy bottom roughness path for laser groove
  const buildBottomWave = () => {
    const pts: string[] = [];
    const steps = 10;
    const waveAmp = Math.min(4.5, Math.max(0.5, active.roughnessRaUm * 0.9));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = cx - botHalfPx + t * (2 * botHalfPx);
      const y = grooveBotY - (i % 2 === 0 ? 0 : waveAmp);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return (
    <div className="flex flex-col h-full p-4 bg-slate-950/90 space-y-3 overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
          <Layers className="w-4 h-4" /> Đồ Thị Mặt Cắt Ngang (Cross-Section Profiler)
        </span>

        <div className="flex items-center space-x-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-[11px]">
          <button
            type="button"
            onClick={() => setProfileMode('LASER')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 font-semibold ${
              profileMode === 'LASER'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Zap className="w-3 h-3" /> Rãnh Laser
          </button>
          <button
            type="button"
            onClick={() => setProfileMode('WET_ETCH')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 font-semibold ${
              profileMode === 'WET_ETCH'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FlaskConical className="w-3 h-3" /> Ăn mòn ướt
          </button>
        </div>
      </div>

      {profileMode === 'WET_ETCH' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-900/80 border border-slate-800 p-2 rounded-xl">
          <span className="text-slate-300 font-mono">
            Dung dịch: {etchBathTempC}°C · {etchConcentrationPercent}% · {etchTargetDurationSec}s
          </span>
          <select
            value={etchSolution}
            onChange={(e) => setEtchSolution(e.target.value as EtchSolutionId)}
            className="bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-[11px] font-mono text-emerald-300"
          >
            {ETCH_SOLUTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* 2D Cross Section SVG */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950 p-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="Biểu đồ mặt cắt ngang rãnh">
          <defs>
            <linearGradient id="profHaz" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0" />
              <stop offset="30%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="70%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Depth scale grid */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const gy = plateTop + frac * plateH;
            return (
              <g key={frac}>
                <line x1={plateLeft} y1={gy} x2={plateRight} y2={gy} stroke="#1e293b" strokeDasharray="3 3" />
                <text x={plateLeft - 6} y={gy + 3} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
                  {((frac * active.plateThicknessUm) / 1000).toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* Substrate Plate */}
          <rect
            x={plateLeft}
            y={plateTop}
            width={plateRight - plateLeft}
            height={plateH}
            rx={4}
            fill={materialColor || '#64748b'}
            fillOpacity={0.35}
            stroke="#475569"
          />

          {profileMode === 'LASER' ? (
            <>
              {hazPx > 1 && (
                <polygon
                  points={`${cx - topHalfPx - hazPx},${plateTop} ${cx + topHalfPx + hazPx},${plateTop} ${cx + botHalfPx + hazPx * 0.75},${Math.min(plateBottom, grooveBotY + 8)} ${cx - botHalfPx - hazPx * 0.75},${Math.min(plateBottom, grooveBotY + 8)}`}
                  fill="url(#profHaz)"
                />
              )}
              <polygon
                points={`${cx - topHalfPx},${plateTop} ${cx + topHalfPx},${plateTop} ${cx + botHalfPx},${grooveBotY} ${cx - botHalfPx},${grooveBotY}`}
                fill="#020617"
              />
              {!active.isCutThrough && (
                <polyline points={buildBottomWave()} fill="none" stroke="#38bdf8" strokeWidth={1.5} />
              )}
              <line x1={cx - topHalfPx} y1={plateTop} x2={cx - botHalfPx} y2={grooveBotY} stroke="#38bdf8" strokeWidth={1.6} />
              <line x1={cx + topHalfPx} y1={plateTop} x2={cx + botHalfPx} y2={grooveBotY} stroke="#38bdf8" strokeWidth={1.6} />

              {/* Taper angle annotation */}
              <line x1={cx - topHalfPx} y1={plateTop} x2={cx - topHalfPx} y2={grooveBotY} stroke="#fbbf24" strokeDasharray="3 2" strokeWidth={1} />
              <text x={cx - topHalfPx - 6} y={plateTop + 26} textAnchor="end" fill="#fde68a" fontSize="9.5" fontFamily="monospace">
                θ={active.taperAngleDeg}°
              </text>
            </>
          ) : (
            <>
              {/* Mask / Photoresist Overhang Layer */}
              <rect x={plateLeft} y={plateTop - 10} width={cx - plateLeft - (topHalfPx - undercutPx * 0.6)} height={10} fill="#a855f7" fillOpacity={0.75} />
              <rect x={cx + (topHalfPx - undercutPx * 0.6)} y={plateTop - 10} width={plateRight - (cx + (topHalfPx - undercutPx * 0.6))} height={10} fill="#a855f7" fillOpacity={0.75} />

              {/* Curved Isotropic Wet Etch Undercut Trench */}
              <path
                d={`M ${cx - topHalfPx} ${plateTop} Q ${cx - topHalfPx - undercutPx * 0.35} ${grooveBotY}, ${cx - botHalfPx} ${grooveBotY} L ${cx + botHalfPx} ${grooveBotY} Q ${cx + topHalfPx + undercutPx * 0.35} ${grooveBotY}, ${cx + topHalfPx} ${plateTop} Z`}
                fill="#020617"
                stroke="#34d399"
                strokeWidth={1.6}
              />
              <text x={cx} y={plateTop - 16} textAnchor="middle" fill="#c084fc" fontSize="9.5" fontFamily="monospace">
                Mặt nạ / Photoresist · Undercut = {active.undercutUm} µm
              </text>
            </>
          )}

          {/* Top Width Dimension Arrow */}
          <line x1={cx - topHalfPx} y1={plateTop - 26} x2={cx + topHalfPx} y2={plateTop - 26} stroke="#38bdf8" strokeWidth={1.2} />
          <text x={cx} y={plateTop - 32} textAnchor="middle" fill="#7dd3fc" fontSize="10" fontFamily="monospace">
            W_top = {active.topWidthUm.toFixed(1)} µm
          </text>

          {/* Summary Footer */}
          <text x={plateLeft} y={plateBottom + 24} fill="#cbd5e1" fontSize="10" fontFamily="monospace">
            Độ sâu: {(active.depthUm / 1000).toFixed(3)} mm ({((active.depthUm / active.plateThicknessUm) * 100).toFixed(0)}%)
          </text>
          <text x={plateRight} y={plateBottom + 24} textAnchor="end" fill="#fbbf24" fontSize="10" fontFamily="monospace">
            R_a = {active.roughnessRaUm} µm · HAZ = {active.hazWidthUm} µm
          </text>
        </svg>
      </div>

      {/* Precision Numerical Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
        <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
          <span className="text-[10px] text-slate-400 block">Chiều sâu thực</span>
          <span className="text-emerald-300 font-bold">{(active.depthUm / 1000).toFixed(3)} mm</span>
        </div>
        <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
          <span className="text-[10px] text-slate-400 block">Góc vách Taper</span>
          <span className="text-amber-300 font-bold">{active.taperAngleDeg}°</span>
        </div>
        <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
          <span className="text-[10px] text-slate-400 block">
            {profileMode === 'LASER' ? 'Vùng HAZ' : 'Ăn mòn ngang'}
          </span>
          <span className="text-cyan-300 font-bold">
            {profileMode === 'LASER' ? `${active.hazWidthUm} µm` : `${active.undercutUm} µm`}
          </span>
        </div>
        <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
          <span className="text-[10px] text-slate-400 block">Độ nhám R_a</span>
          <span className="text-slate-100 font-bold">{active.roughnessRaUm} µm</span>
        </div>
      </div>
    </div>
  );
};
