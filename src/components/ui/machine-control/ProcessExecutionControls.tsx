import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  DoorClosed,
  DoorOpen,
  PackageCheck,
  RotateCcw,
  Scan,
  Square,
  Zap,
} from 'lucide-react';
import { useLabStore, MachineId } from '../../../store/useLabStore';
import { useMaterialInteraction } from './hooks/useMachineTelemetry';

interface ProcessExecutionControlsProps {
  currentStationId: string;
  targetMachineId: MachineId;
  onPrev?: () => void;
}

const openSpecimenAndUnlock = (openSpecimenModal: () => void) => {
  if (typeof document !== 'undefined' && document.pointerLockElement) {
    document.exitPointerLock();
  }
  openSpecimenModal();
};

/**
 * Compact execution deck for starting/stopping laser runs, framing, resetting, and opening 360 inspection.
 */
export const ProcessExecutionControls: React.FC<ProcessExecutionControlsProps> = ({
  currentStationId,
  targetMachineId,
}) => {
  const {
    isPowered,
    isLidOpen,
    isCuttingJob,
    cutProgress,
    isFraming,
    toggleLid,
    startCuttingJob,
    stopCuttingJob,
    openSpecimenModal,
    resetWorkpiece,
    startFraming,
    stopFraming,
  } = useLabStore(
    useShallow((s) => ({
      isPowered: Boolean(s.machinePower[targetMachineId]),
      isLidOpen: s.isLidOpen,
      isCuttingJob: s.isCuttingJob,
      cutProgress: s.cutProgress,
      isFraming: s.isFraming,
      toggleLid: s.toggleLid,
      startCuttingJob: s.startCuttingJob,
      stopCuttingJob: s.stopCuttingJob,
      openSpecimenModal: s.openSpecimenModal,
      resetWorkpiece: s.resetWorkpiece,
      startFraming: s.startFraming,
      stopFraming: s.stopFraming,
    }))
  );

  const { processMode, interaction, isReflective, isIneffective } =
    useMaterialInteraction(currentStationId);

  return (
    <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-2.5">
      {/* Compact 1-line Material Compatibility + Lid Quick Toggle */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: interaction?.badgeColor || '#10b981' }}
          />
          <span className="text-slate-300 truncate">{interaction?.statusText || 'KHẢ DỤNG'}</span>
        </div>

        <button
          type="button"
          onClick={toggleLid}
          className={`px-2 py-0.5 rounded-full border text-[11px] font-medium flex items-center gap-1 shrink-0 transition-colors ${
            isLidOpen
              ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
              : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white'
          }`}
          title="Đóng/Mở nắp bảo vệ [O]"
        >
          {isLidOpen ? <DoorOpen className="w-3 h-3" /> : <DoorClosed className="w-3 h-3" />}
          <span>{isLidOpen ? 'Đóng nắp' : 'Nắp đóng'}</span>
        </button>
      </div>

      {/* Primary Progress & Action Controls */}
      {isCuttingJob ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-slate-300 font-sans font-medium">Tiến trình</span>
            <span className="text-amber-300 font-semibold">{cutProgress.toFixed(0)}%</span>
          </div>
          <div className="w-full bg-white/[0.08] rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-lab-accent h-full transition-all duration-100 ease-linear"
              style={{ width: `${cutProgress}%` }}
            />
          </div>
          <button
            type="button"
            onClick={stopCuttingJob}
            className="w-full py-2 px-3 rounded-xl bg-rose-600/85 hover:bg-rose-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors border border-rose-400/50"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Dừng ({cutProgress.toFixed(0)}%)</span>
          </button>
        </div>
      ) : cutProgress >= 100 ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => openSpecimenAndUnlock(openSpecimenModal)}
            className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors border border-emerald-400/50"
          >
            <PackageCheck className="w-4 h-4" />
            <span>Soi mẫu 360° [G]</span>
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={startCuttingJob}
              className="py-1.5 px-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition-colors"
            >
              <Zap className="w-3 h-3 text-amber-400" />
              <span>Cắt lại</span>
            </button>
            <button
              type="button"
              onClick={resetWorkpiece}
              className="py-1.5 px-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center justify-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3 h-3 text-lab-accent" />
              <span>Phôi mới</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={startCuttingJob}
            disabled={isReflective || isIneffective || !isPowered}
            className={`flex-1 py-2.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors border ${
              isReflective
                ? 'bg-rose-950/40 border-rose-500/30 text-rose-300 cursor-not-allowed opacity-70'
                : isIneffective
                  ? 'bg-amber-950/40 border-amber-500/30 text-amber-300 cursor-not-allowed opacity-70'
                  : !isPowered
                    ? 'bg-white/[0.04] border-white/[0.08] text-slate-400 cursor-not-allowed opacity-60'
                    : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400/50 text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            <span>{processMode === 'CUT' ? 'Cắt Laser [C]' : 'Khắc Laser [C]'}</span>
          </button>

          <button
            type="button"
            onClick={() => (isFraming ? stopFraming() : startFraming())}
            title="Quét thử khung viền [F]"
            className={`py-2.5 px-2.5 rounded-xl font-medium text-xs flex items-center justify-center gap-1 transition-colors border shrink-0 ${
              isFraming
                ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 animate-pulse'
                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-cyan-200'
            }`}
          >
            <Scan className="w-3.5 h-3.5 text-lab-accent" />
            <span>Frame</span>
          </button>
        </div>
      )}
    </div>
  );
};

/**
 * Isolated lid toggle button retained for external quick action bars.
 */
export const ProLidToggleButton: React.FC = () => {
  const { isLidOpen, toggleLid } = useLabStore(
    useShallow((s) => ({
      isLidOpen: s.isLidOpen,
      toggleLid: s.toggleLid,
    }))
  );

  return (
    <button
      type="button"
      onClick={toggleLid}
      className={`w-full py-2 px-3 rounded-xl border font-medium text-xs flex items-center justify-center gap-1.5 transition-colors ${
        isLidOpen
          ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/40 text-amber-200'
          : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-slate-200'
      }`}
    >
      {isLidOpen ? (
        <>
          <DoorOpen className="w-3.5 h-3.5 text-amber-400" />
          <span>Đóng nắp [O]</span>
        </>
      ) : (
        <>
          <DoorClosed className="w-3.5 h-3.5 text-slate-400" />
          <span>Mở nắp [O]</span>
        </>
      )}
    </button>
  );
};

/**
 * Isolated cutting/inspect CTA button retained for external quick action bars.
 */
export const ProExecutionButton: React.FC<{
  currentStationId: string;
  targetMachineId: MachineId;
}> = ({ currentStationId, targetMachineId }) => {
  const {
    isPowered,
    isCuttingJob,
    cutProgress,
    startCuttingJob,
    stopCuttingJob,
    openSpecimenModal,
  } = useLabStore(
    useShallow((s) => ({
      isPowered: Boolean(s.machinePower[targetMachineId]),
      isCuttingJob: s.isCuttingJob,
      cutProgress: s.cutProgress,
      startCuttingJob: s.startCuttingJob,
      stopCuttingJob: s.stopCuttingJob,
      openSpecimenModal: s.openSpecimenModal,
    }))
  );

  const { processMode, isReflective, isIneffective } = useMaterialInteraction(currentStationId);

  if (isCuttingJob) {
    return (
      <button
        type="button"
        onClick={stopCuttingJob}
        className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 animate-pulse"
      >
        <Square className="w-3.5 h-3.5 fill-current" />
        <span>Dừng ({cutProgress.toFixed(0)}%)</span>
      </button>
    );
  }

  if (cutProgress >= 100) {
    return (
      <button
        type="button"
        onClick={() => openSpecimenAndUnlock(openSpecimenModal)}
        className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5"
      >
        <PackageCheck className="w-4 h-4" />
        <span>Soi mẫu [G]</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={startCuttingJob}
      disabled={isReflective || isIneffective || !isPowered}
      className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
    >
      <Zap className="w-3.5 h-3.5 fill-current" />
      <span>{processMode === 'CUT' ? 'Cắt [C]' : 'Khắc [C]'}</span>
    </button>
  );
};
