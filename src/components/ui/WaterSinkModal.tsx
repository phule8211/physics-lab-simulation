import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  CheckCircle2,
  Droplets,
  Play,
  ShieldAlert,
  Square,
  Waves,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { evaluateChemicalSafety } from '../../utils/chemistryEngine';
import { CompactSlider, LabModalShell, MetricTile } from './primitives/LabUI';

export function WaterSinkModal({ previewOpen = false }: { previewOpen?: boolean } = {}) {
  const {
    isSinkModalOpen,
    closeSinkModal,
    sinkWaterFlowRate,
    setSinkWaterFlowRate,
    isSinkTapRunning,
    toggleSinkTap,
    dispenseWaterIntoBeaker,
    performEmergencySinkRinse,
    emergencyWashProgress,
    chemicalBeaker,
    chemicalSafetyPpe,
  } = useLabStore(
    useShallow((s) => ({
      isSinkModalOpen: s.isSinkModalOpen,
      closeSinkModal: s.closeSinkModal,
      sinkWaterFlowRate: s.sinkWaterFlowRate,
      setSinkWaterFlowRate: s.setSinkWaterFlowRate,
      isSinkTapRunning: s.isSinkTapRunning,
      toggleSinkTap: s.toggleSinkTap,
      dispenseWaterIntoBeaker: s.dispenseWaterIntoBeaker,
      performEmergencySinkRinse: s.performEmergencySinkRinse,
      emergencyWashProgress: s.emergencyWashProgress,
      chemicalBeaker: s.chemicalBeaker,
      chemicalSafetyPpe: s.chemicalSafetyPpe,
    }))
  );

  const safety = useMemo(
    () => evaluateChemicalSafety(chemicalBeaker, chemicalSafetyPpe, chemicalBeaker.pourHistory),
    [chemicalBeaker, chemicalSafetyPpe]
  );

  const handleClose = () => {
    closeSinkModal();
    if (useLabStore.getState().appMode === 'sandbox' && typeof document !== 'undefined') {
      document.querySelector('canvas')?.requestPointerLock();
    }
  };

  return (
    <LabModalShell
      isOpen={previewOpen || isSinkModalOpen}
      onClose={handleClose}
      testId="water-sink-modal"
      title="Bồn Nước DI & Rửa SDS"
      icon={<Droplets className="w-4 h-4 text-lab-accent" />}
      badge={
        <span className="font-mono tabular-nums text-[10px] px-2 py-0.5 rounded-full bg-lab-accent/15 text-cyan-200 border border-lab-accent/35">
          {((sinkWaterFlowRate * 1.8) / 100).toFixed(2)} L/phút
        </span>
      }
      maxWidthClass="max-w-2xl"
      heightClass="max-h-[90vh]"
      footer={
        <>
          <span className="font-mono tabular-nums text-[11px] text-lab-muted">
            Cốc DI hiện tại: <b className="text-cyan-300">{chemicalBeaker.water} mL</b>
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-1.5 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold transition-colors"
          >
            Hoàn tất
          </button>
        </>
      }
    >
      <div className="p-4 sm:p-5 flex flex-col gap-3">
        {(safety.alerts.length > 0 || safety.totalVolumeMl > 0 || emergencyWashProgress >= 100) && (
          <div
            className={`p-3 rounded-2xl border flex flex-col gap-2 ${
              safety.overallRisk === 'CRITICAL'
                ? 'bg-rose-500/15 border-rose-500/50'
                : safety.overallRisk === 'DANGER'
                  ? 'bg-amber-500/15 border-amber-500/45'
                  : 'bg-emerald-500/10 border-emerald-400/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white flex items-center gap-1.5 truncate">
                {emergencyWashProgress >= 100 && safety.totalVolumeMl === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span className="truncate">
                  {safety.totalVolumeMl === 0 && emergencyWashProgress >= 100
                    ? 'Đã khử nhiễm an toàn'
                    : `${safety.detectedMixtureName} (${safety.totalVolumeMl} mL)`}
                </span>
              </span>
              <span className="font-mono tabular-nums text-[10px] px-2 py-0.5 rounded bg-black/40 text-cyan-300 shrink-0">
                SDS ≥ {safety.recommendedSinkFlowPercent}%
              </span>
            </div>

            {safety.alerts.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {safety.alerts.slice(0, 2).map((al) => (
                  <span
                    key={al.id}
                    className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-black/35 border border-white/10 text-amber-200"
                  >
                    [{al.ghsCodes.join('/')}] {al.title}
                  </span>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => performEmergencySinkRinse(true)}
              className="w-full py-2 px-3 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors"
            >
              Xả rửa khẩn cấp & Trung hòa
            </button>
          </div>
        )}

        {/* Tap Status Card */}
        <div className="lab-glass-subtle rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                isSinkTapRunning
                  ? 'bg-lab-accent/20 border-lab-accent/50 text-lab-accent'
                  : 'bg-white/[0.04] border-white/[0.08] text-slate-400'
              }`}
            >
              <Waves className={`w-5 h-5 ${isSinkTapRunning ? 'animate-pulse' : ''}`} />
            </div>
            <div>
              <div className="text-xs font-semibold text-white">
                {isSinkTapRunning ? 'Đang xả nước DI' : 'Van đang khóa'}
              </div>
              <div className="font-mono text-[11px] text-lab-muted">&gt; 18.2 MΩ·cm</div>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleSinkTap}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              isSinkTapRunning
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-lab-accent hover:bg-cyan-400 text-slate-950'
            }`}
          >
            {isSinkTapRunning ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Khóa van</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Mở van</span>
              </>
            )}
          </button>
        </div>

        {/* Flow Rate */}
        <div className="lab-glass-subtle rounded-2xl p-3.5 flex flex-col gap-3">
          <CompactSlider
            label="Lưu lượng van"
            value={sinkWaterFlowRate}
            min={10}
            max={100}
            step={5}
            unit="%"
            displayValue={`${sinkWaterFlowRate}% (${((sinkWaterFlowRate * 1.8) / 100).toFixed(2)} L/m)`}
            onChange={setSinkWaterFlowRate}
          />
          <div className="grid grid-cols-2 gap-2">
            <MetricTile label="Lưu lượng" value={sinkWaterFlowRate} unit="%" valueClassName="text-cyan-300" />
            <MetricTile
              label="Tốc độ dòng"
              value={((sinkWaterFlowRate * 1.8) / 100).toFixed(2)}
              unit="L/min"
              valueClassName="text-emerald-300"
            />
          </div>
        </div>

        {/* Quick DI Water Dispense */}
        <div className="lab-glass-subtle rounded-2xl p-3.5 flex flex-col gap-2">
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Rót nhanh nước DI vào cốc (500 mL)
          </span>
          <div className="grid grid-cols-4 gap-2">
            {[50, 100, 200, 300].map((amt) => (
              <button
                key={`dispense_${amt}`}
                type="button"
                onClick={() => dispenseWaterIntoBeaker(amt)}
                className="py-2 px-2 rounded-xl bg-white/[0.05] hover:bg-lab-accent/20 border border-white/[0.08] hover:border-lab-accent/45 text-cyan-200 font-mono tabular-nums text-xs font-semibold transition-colors"
              >
                +{amt} mL
              </button>
            ))}
          </div>
        </div>
      </div>
    </LabModalShell>
  );
}
