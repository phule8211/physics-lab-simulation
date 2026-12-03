import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLabStore, MachineId } from '../../../store/useLabStore';
import { useMachineTelemetry } from './hooks/useMachineTelemetry';
import type { CutEdgeStatus } from '../../../utils/laserPhysicsEngine';

interface LiveTelemetryPanelProps {
  targetMachineId: MachineId;
  variant: 'guided' | 'pro';
}

const EDGE_STATUS_BADGE: Record<CutEdgeStatus, { label: string; className: string }> = {
  clean: { label: 'Sạch (Clean)', className: 'text-emerald-400' },
  charring: { label: 'Cháy xém (Charring)', className: 'text-amber-400' },
  melting_burr: { label: 'Bavia chảy (Burr)', className: 'text-orange-400' },
  cracking: { label: 'Rạn nứt (Cracking)', className: 'text-rose-400' },
  insufficient_energy: { label: 'Thiếu năng lượng', className: 'text-rose-400' },
};

function formatPeakIrradiance(wPerCm2: number): string {
  if (wPerCm2 >= 1e6) return `${(wPerCm2 / 1e6).toFixed(2)} MW/cm²`;
  if (wPerCm2 >= 1e3) return `${(wPerCm2 / 1e3).toFixed(1)} kW/cm²`;
  return `${wPerCm2.toFixed(1)} W/cm²`;
}

/**
 * Real-time physical simulation readout panel (Gaussian spot/fluence, linear energy density,
 * ablation depth, kerf width, HAZ in µm, thermal risk score, and edge status).
 */
export const LiveTelemetryPanel: React.FC<LiveTelemetryPanelProps> = ({
  targetMachineId,
  variant,
}) => {
  const applyRecommendedParameters = useLabStore((s) => s.applyRecommendedParameters);
  const {
    laserPowerWatts,
    effectivePowerWatts,
    scanSpeedMmS,
    pulseFrequencyKhz,
    processMode,
    linearEnergyDensity,
    matPhys,
    calibrationProfile,
    liveSim,
  } = useMachineTelemetry(targetMachineId);
  const edgeMeta = EDGE_STATUS_BADGE[liveSim.edgeStatus];

  if (variant === 'pro') {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-800 text-[10px] font-mono">
        <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
          <span className="text-slate-400 block">P_hiệu dụng:</span>
          <span className="font-bold text-emerald-300">
            {effectivePowerWatts.toFixed(1)}W ({(calibrationProfile.powerEfficiencyFactor * 100).toFixed(0)}%)
          </span>
        </div>
        <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
          <span className="text-slate-400 block">Độ sâu:</span>
          <span className="font-bold text-cyan-300">
            {liveSim.actualDepthMm.toFixed(2)} mm ({liveSim.cutThroughPercentage.toFixed(1)}%)
          </span>
        </div>
        <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
          <span className="text-slate-400 block">Fluence / I₀:</span>
          <span className="font-bold text-slate-200">
            {liveSim.fluenceJPerCm2.toFixed(1)} J/cm² • {formatPeakIrradiance(liveSim.peakPowerDensityWPerCm2)}
          </span>
        </div>
        <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
          <span className="text-slate-400 block">Kerf / HAZ:</span>
          <span className="font-bold text-amber-300">
            {liveSim.kerfWidthMm.toFixed(3)} mm • {liveSim.hazWidthUm.toFixed(1)} µm
          </span>
        </div>
        <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
          <span className="text-slate-400 block">Rủi ro nhiệt:</span>
          <span
            className={`font-bold ${
              liveSim.thermalRiskScore >= 60
                ? 'text-rose-400'
                : liveSim.thermalRiskScore >= 35
                ? 'text-amber-300'
                : 'text-emerald-400'
            }`}
          >
            {liveSim.thermalRiskScore}/100 ({edgeMeta.label})
          </span>
        </div>
        <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
          <span className="text-slate-400 block">Chất lượng:</span>
          <span
            className={`font-bold ${
              liveSim.isCutThrough ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {liveSim.qualityRating === 'PERFECT' ? '✓ Hoàn hảo' : liveSim.qualityRating}
          </span>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Formula Ribbon with Fractions & Decimals */}
      <div className="p-2.5 rounded-xl bg-slate-950/90 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3 text-xs font-mono shadow-inner">
        <div className="flex items-center space-x-2">
          <span className="text-slate-400">Năng lượng dài:</span>
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-amber-300">
            <span>E_line = </span>
            <span className="inline-flex flex-col text-center align-middle mx-1">
              <span className="border-b border-amber-400/50 pb-0.5 text-[10px] text-amber-200 font-bold">
                P_eff ({effectivePowerWatts.toFixed(1)} W
                {calibrationProfile.powerEfficiencyFactor < 0.999
                  ? ` / ${laserPowerWatts.toFixed(1)}W`
                  : ''}
                )
              </span>
              <span className="pt-0.5 text-[10px] text-cyan-200 font-bold">
                v ({scanSpeedMmS.toFixed(1)} mm/s)
              </span>
            </span>
            <span className="font-bold text-amber-400 text-xs">
              {' '}
              = {linearEnergyDensity.toFixed(3)} J/mm
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <span className="text-slate-400">Chồng lấp xung:</span>
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-emerald-300">
            <span>η = [ 1 − </span>
            <span className="inline-flex flex-col text-center align-middle mx-1">
              <span className="border-b border-emerald-400/50 pb-0.5 text-[10px] text-emerald-200 font-bold">
                v ({scanSpeedMmS.toFixed(1)})
              </span>
              <span className="pt-0.5 text-[10px] text-emerald-200 font-bold">
                2w(z)·f ({(liveSim.spotDiameterMm * pulseFrequencyKhz).toFixed(2)})
              </span>
            </span>
            <span>
              {' '}
              ] = <b className="text-emerald-400 font-bold">{liveSim.pulseOverlapPercent.toFixed(1)}%</b>
            </span>
          </div>
        </div>
      </div>

      {/* Real-time Dynamic Physical Feedback */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] font-mono">
        <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 flex flex-col justify-between">
          <span className="text-slate-400">Độ sâu dự kiến:</span>
          <span
            className={`font-bold mt-1 ${
              liveSim.isCutThrough
                ? 'text-emerald-400'
                : processMode === 'CUT'
                ? 'text-rose-400 animate-pulse'
                : 'text-cyan-300'
            }`}
          >
            {liveSim.actualDepthMm.toFixed(2)} mm / {matPhys.plateThicknessMm.toFixed(2)} mm (
            {liveSim.cutThroughPercentage.toFixed(1)}%)
          </span>
        </div>

        <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 flex flex-col justify-between">
          <span className="text-slate-400">Chồng lấp & Ra:</span>
          <span className="font-bold text-slate-200 mt-1">
            η {liveSim.pulseOverlapPercent.toFixed(1)}% • Ra {liveSim.surfaceRoughnessRaUm.toFixed(2)} µm
          </span>
        </div>

        <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 flex flex-col justify-between">
          <span className="text-slate-400">Rãnh Kerf & Năng lượng:</span>
          <span className="font-bold text-amber-300 mt-1">
            {liveSim.kerfWidthMm.toFixed(3)} mm • {linearEnergyDensity.toFixed(3)} J/mm
          </span>
        </div>

        <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 flex flex-col justify-between">
          <span className="text-slate-400">Chất lượng mép:</span>
          <span
            className={`font-bold mt-1 ${
              liveSim.qualityRating === 'PERFECT'
                ? 'text-emerald-400'
                : liveSim.qualityRating === 'POOR_OVERBURNT'
                ? 'text-amber-400'
                : liveSim.qualityRating === 'FAILED_UNCUT'
                ? 'text-rose-400'
                : 'text-cyan-300'
            }`}
          >
            {liveSim.qualityRating === 'PERFECT'
              ? '✓ Hoàn hảo (100.0%)'
              : liveSim.qualityRating === 'POOR_OVERBURNT'
              ? `⚠️ Quá nhiệt (${liveSim.hazWidthUm.toFixed(0)} µm)`
              : liveSim.qualityRating === 'FAILED_UNCUT'
              ? `❌ Chưa đứt (d < ${matPhys.plateThicknessMm.toFixed(2)}mm)`
              : '✓ Tối ưu'}
          </span>
        </div>
      </div>

      {/* Quantitative Gaussian Beam, HAZ & Thermal Risk Ribbon */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] font-mono">
        <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80 flex flex-col justify-between">
          <span className="text-slate-400">Chùm tia w(z) / I₀:</span>
          <span className="font-bold text-purple-300 mt-0.5">
            2w={(liveSim.spotDiameterMm * 1000).toFixed(0)} µm • {formatPeakIrradiance(liveSim.peakPowerDensityWPerCm2)}
          </span>
        </div>
        <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80 flex flex-col justify-between">
          <span className="text-slate-400">Fluence F / F_th:</span>
          <span
            className={`font-bold mt-0.5 ${
              liveSim.isAboveAblationThreshold ? 'text-cyan-300' : 'text-rose-400'
            }`}
          >
            {liveSim.absorbedFluenceJPerCm2.toFixed(2)} / {liveSim.ablationThresholdFthJPerCm2.toFixed(1)} J/cm²
          </span>
        </div>
        <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80 flex flex-col justify-between">
          <span className="text-slate-400">Vùng ảnh hưởng HAZ:</span>
          <span className="font-bold text-amber-300 mt-0.5">
            {liveSim.hazWidthUm.toFixed(1)} µm (t_int {liveSim.interactionTimeMs.toFixed(2)} ms)
          </span>
        </div>
        <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80 flex flex-col justify-between">
          <span className="text-slate-400">Rủi ro & Cạnh cắt:</span>
          <span className={`font-bold mt-0.5 ${edgeMeta.className}`}>
            {liveSim.thermalRiskScore}/100 • {edgeMeta.label}
          </span>
        </div>
      </div>

      {/* Cut Warning if applicable */}
      {processMode === 'CUT' && !liveSim.isCutThrough && (
        <div className="p-2 px-3 rounded-lg bg-rose-950/40 border border-rose-500/40 text-[11px] text-rose-300 flex items-center justify-between animate-pulse">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
            <span>
              CẢNH BÁO: Tia chỉ cắt sâu {liveSim.actualDepthMm.toFixed(2)} mm (chưa đứt phôi{' '}
              {matPhys.plateThicknessMm.toFixed(2)} mm).
            </span>
          </div>
          <button
            onClick={applyRecommendedParameters}
            className="underline font-bold text-cyan-300 hover:text-white flex-shrink-0 pl-2 cursor-pointer"
          >
            Khắc phục chuẩn
          </button>
        </div>
      )}
    </>
  );
};
