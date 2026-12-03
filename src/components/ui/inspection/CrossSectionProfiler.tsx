import React, { useMemo, useState } from 'react';
import { FlaskConical, Layers, Zap } from 'lucide-react';
import { MaterialType, resolveMaterialItem } from '../../../data/materialsConfig';
import { useLabStore } from '../../../store/useLabStore';
import { EtchSolutionId, computeEtchKinetics } from '../../../utils/chemistryEngine';
import {
  CrossSectionMetrics,
  computeWetEtchCrossSectionMetrics,
} from '../../../utils/metrologyMath';
import { MetricTile, SegmentedTabs } from '../primitives/LabUI';

interface CrossSectionProfilerProps {
  laserMetrics: CrossSectionMetrics;
  materialId: MaterialType;
  materialColor: string;
}

const ETCH_SOLUTIONS: { id: EtchSolutionId; label: string }[] = [
  { id: 'HF_BOE', label: 'HF / BOE' },
  { id: 'HNO3_HF', label: 'HNO₃ + HF' },
  { id: 'AQUA_REGIA', label: 'Aqua Regia' },
  { id: 'HCl_H2O2', label: 'HCl + H₂O₂' },
];

/**
 * 2D Cross-Section Profiler visualizing laser groove (depth, taper angle, HAZ, Ra)
 * and wet chemical etching isotropic undercut geometry.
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

  const W = 520;
  const H = 280;
  const plateLeft = 44;
  const plateRight = W - 44;
  const plateTop = 64;
  const plateH = 132;
  const plateBottom = plateTop + plateH;
  const cx = W / 2;

  const depthFrac = Math.min(1, active.depthUm / Math.max(1, active.plateThicknessUm));
  const grooveBotY = plateTop + depthFrac * plateH;
  const umScale = Math.min(140 / Math.max(60, active.topWidthUm), 0.75);
  const topHalfPx = Math.max(14, (active.topWidthUm * umScale) / 2);
  const botHalfPx = Math.max(6, (active.bottomWidthUm * umScale) / 2);
  const hazPx = Math.min(72, active.hazWidthUm * umScale * 0.75);
  const undercutPx = Math.min(54, active.undercutUm * umScale);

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
    <div className="flex flex-col h-full p-3 sm:p-4 bg-lab-bg/60 gap-2.5 overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
          <Layers className="w-4 h-4" /> Cross-Section Profiler
        </span>

        <SegmentedTabs<'LASER' | 'WET_ETCH'>
          tabs={[
            { id: 'LASER', label: 'Laser', icon: <Zap className="w-3 h-3" /> },
            { id: 'WET_ETCH', label: 'Wet Etch', icon: <FlaskConical className="w-3 h-3" /> },
          ]}
          activeTab={profileMode}
          onChange={setProfileMode}
        />
      </div>

      {profileMode === 'WET_ETCH' && (
        <div className="flex items-center justify-between gap-2 text-[11px] lab-glass-subtle px-3 py-1.5 rounded-xl font-mono tabular-nums">
          <span className="text-slate-300">
            {etchBathTempC}°C · {etchConcentrationPercent}% · {etchTargetDurationSec}s
          </span>
          <select
            value={etchSolution}
            onChange={(e) => setEtchSolution(e.target.value as EtchSolutionId)}
            className="bg-lab-bg border border-white/[0.1] rounded-lg px-2 py-0.5 text-[11px] text-emerald-300"
          >
            {ETCH_SOLUTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Large 2D Cross-Section SVG */}
      <div className="rounded-2xl border border-white/[0.08] bg-slate-950 p-2 flex-1 min-h-[210px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full block" role="img" aria-label="Cross-Section Profiler">
          <defs>
            <linearGradient id="profHaz" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0" />
              <stop offset="30%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="70%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const gy = plateTop + frac * plateH;
            return (
              <g key={frac}>
                <line x1={plateLeft} y1={gy} x2={plateRight} y2={gy} stroke="#1e293b" strokeDasharray="3 3" />
                <text x={plateLeft - 6} y={gy + 3} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="JetBrains Mono, monospace">
                  {((frac * active.plateThicknessUm) / 1000).toFixed(2)}
                </text>
              </g>
            );
          })}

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
              <line x1={cx - topHalfPx} y1={plateTop} x2={cx - topHalfPx} y2={grooveBotY} stroke="#fbbf24" strokeDasharray="3 2" strokeWidth={1} />
              <text x={cx - topHalfPx - 6} y={plateTop + 26} textAnchor="end" fill="#fde68a" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                θ={active.taperAngleDeg}°
              </text>
            </>
          ) : (
            <>
              <rect x={plateLeft} y={plateTop - 10} width={cx - plateLeft - (topHalfPx - undercutPx * 0.6)} height={10} fill="#a855f7" fillOpacity={0.75} />
              <rect x={cx + (topHalfPx - undercutPx * 0.6)} y={plateTop - 10} width={plateRight - (cx + (topHalfPx - undercutPx * 0.6))} height={10} fill="#a855f7" fillOpacity={0.75} />
              <path
                d={`M ${cx - topHalfPx} ${plateTop} Q ${cx - topHalfPx - undercutPx * 0.35} ${grooveBotY}, ${cx - botHalfPx} ${grooveBotY} L ${cx + botHalfPx} ${grooveBotY} Q ${cx + topHalfPx + undercutPx * 0.35} ${grooveBotY}, ${cx + topHalfPx} ${plateTop} Z`}
                fill="#020617"
                stroke="#34d399"
                strokeWidth={1.6}
              />
              <text x={cx} y={plateTop - 16} textAnchor="middle" fill="#c084fc" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                Undercut {active.undercutUm} µm
              </text>
            </>
          )}

          <line x1={cx - topHalfPx} y1={plateTop - 26} x2={cx + topHalfPx} y2={plateTop - 26} stroke="#38bdf8" strokeWidth={1.2} />
          <text x={cx} y={plateTop - 32} textAnchor="middle" fill="#7dd3fc" fontSize="10" fontFamily="JetBrains Mono, monospace">
            W_top {active.topWidthUm.toFixed(1)} µm
          </text>
        </svg>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <MetricTile label="Depth" value={(active.depthUm / 1000).toFixed(3)} unit="mm" valueClassName="text-emerald-300" />
        <MetricTile label="Taper" value={`${active.taperAngleDeg}°`} valueClassName="text-amber-300" />
        <MetricTile
          label={profileMode === 'LASER' ? 'HAZ' : 'Undercut'}
          value={profileMode === 'LASER' ? active.hazWidthUm : active.undercutUm}
          unit="µm"
          valueClassName="text-cyan-300"
        />
        <MetricTile label="Ra" value={active.roughnessRaUm} unit="µm" />
      </div>
    </div>
  );
};
