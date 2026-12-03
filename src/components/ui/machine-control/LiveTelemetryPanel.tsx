import React from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';
import { useLabStore, MachineId } from '../../../store/useLabStore';
import { useMachineTelemetry } from './hooks/useMachineTelemetry';
import type { CutEdgeStatus } from '../../../utils/laserPhysicsEngine';

interface LiveTelemetryPanelProps {
  targetMachineId: MachineId;
  variant?: 'guided' | 'pro';
}

const EDGE_STATUS_SHORT: Record<CutEdgeStatus, { label: string; className: string }> = {
  clean: { label: 'Mép sạch', className: 'text-emerald-400' },
  charring: { label: 'Cháy xém', className: 'text-amber-400' },
  melting_burr: { label: 'Bavia chảy', className: 'text-orange-400' },
  cracking: { label: 'Rạn nứt', className: 'text-rose-400' },
  insufficient_energy: { label: 'Thiếu năng lượng', className: 'text-rose-400' },
};

function formatPeakIrradiance(wPerCm2: number): string {
  if (wPerCm2 >= 1e6) return `${(wPerCm2 / 1e6).toFixed(1)} MW/cm²`;
  if (wPerCm2 >= 1e3) return `${(wPerCm2 / 1e3).toFixed(0)} kW/cm²`;
  return `${wPerCm2.toFixed(0)} W/cm²`;
}

/**
 * Minimalist 2x3 Metric Card grid displaying live optical/thermal simulation telemetry.
 * Subscribes only to useMachineTelemetry(targetMachineId) so UI stays fast at 60 FPS.
 */
export const LiveTelemetryPanel: React.FC<LiveTelemetryPanelProps> = ({ targetMachineId }) => {
  const applyRecommendedParameters = useLabStore((s) => s.applyRecommendedParameters);
  const {
    effectivePowerWatts,
    processMode,
    linearEnergyDensity,
    matPhys,
    liveSim,
  } = useMachineTelemetry(targetMachineId);

  const edgeMeta = EDGE_STATUS_SHORT[liveSim.edgeStatus];

  const depthColor = liveSim.isCutThrough
    ? 'text-emerald-400'
    : processMode === 'CUT'
      ? 'text-rose-400'
      : 'text-cyan-300';

  const riskColor =
    liveSim.thermalRiskScore >= 60
      ? 'text-rose-400'
      : liveSim.thermalRiskScore >= 35
        ? 'text-amber-300'
        : 'text-emerald-400';

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1">
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Độ sâu
          </span>
          <div className="flex items-baseline justify-between gap-1">
            <span className={`font-mono tabular-nums text-base font-semibold ${depthColor}`}>
              {liveSim.actualDepthMm.toFixed(2)} mm
            </span>
            <span className="font-mono tabular-nums text-[10px] text-slate-400">
              {liveSim.cutThroughPercentage.toFixed(0)}%
            </span>
          </div>
        </div>

        <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1">
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Năng lượng
          </span>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-mono tabular-nums text-base font-semibold text-amber-300">
              {linearEnergyDensity.toFixed(2)} J/mm
            </span>
            <span className="font-mono tabular-nums text-[10px] text-slate-400">
              {effectivePowerWatts.toFixed(0)}W
            </span>
          </div>
        </div>

        <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1">
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Rãnh Kerf
          </span>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-mono tabular-nums text-base font-semibold text-cyan-300">
              {liveSim.kerfWidthMm.toFixed(3)} mm
            </span>
            <span className="font-mono tabular-nums text-[10px] text-amber-300/90">
              {liveSim.hazWidthUm.toFixed(0)} µm
            </span>
          </div>
        </div>

        <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1">
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Fluence
          </span>
          <div className="flex items-baseline justify-between gap-1">
            <span
              className={`font-mono tabular-nums text-base font-semibold ${
                liveSim.isAboveAblationThreshold ? 'text-slate-100' : 'text-rose-400'
              }`}
            >
              {liveSim.absorbedFluenceJPerCm2.toFixed(1)} J/cm²
            </span>
            <span className="font-mono tabular-nums text-[10px] text-slate-400 truncate">
              {formatPeakIrradiance(liveSim.peakPowerDensityWPerCm2)}
            </span>
          </div>
        </div>

        <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1">
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Chồng lấp
          </span>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-mono tabular-nums text-base font-semibold text-emerald-300">
              {liveSim.pulseOverlapPercent.toFixed(0)}%
            </span>
            <span className="font-mono tabular-nums text-[10px] text-slate-400">
              Ra {liveSim.surfaceRoughnessRaUm.toFixed(1)}µm
            </span>
          </div>
        </div>

        <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1">
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Chất lượng
          </span>
          <div className="flex items-baseline justify-between gap-1">
            <span className={`font-mono tabular-nums text-base font-semibold ${riskColor}`}>
              {liveSim.thermalRiskScore}/100
            </span>
            <span className={`text-[10px] font-medium truncate ${edgeMeta.className}`}>
              {edgeMeta.label}
            </span>
          </div>
        </div>
      </div>

      {processMode === 'CUT' && !liveSim.isCutThrough && (
        <div className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-2 text-[11px]">
          <span className="flex items-center gap-1.5 text-rose-300 font-mono tabular-nums truncate">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>
              Chưa đứt phôi ({liveSim.actualDepthMm.toFixed(2)}/{matPhys.plateThicknessMm.toFixed(1)}mm)
            </span>
          </span>
          <button
            type="button"
            onClick={applyRecommendedParameters}
            className="px-2 py-0.5 rounded-lg bg-lab-accent/20 hover:bg-lab-accent/30 text-cyan-200 font-medium flex items-center gap-1 shrink-0 transition-colors"
          >
            <Sparkles className="w-3 h-3" />
            <span>Chuẩn AI</span>
          </button>
        </div>
      )}
    </div>
  );
};
