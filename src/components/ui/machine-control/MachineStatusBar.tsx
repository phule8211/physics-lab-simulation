import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore, MachineId } from '../../../store/useLabStore';
import { STATIONS } from '../../../data/labConfig';
import { isLaserMachineId } from '../../../data/calibrationProfiles';

interface MachineStatusBarProps {
  stationId: MachineId;
  title?: string;
  badgeText?: string;
  badgeClassName?: string;
  accentColor?: string;
  offlineWarningText?: string;
  compactPowerLabel?: boolean;
  extraStatusContent?: React.ReactNode;
  dockViewMode?: 'GUIDED' | 'PRO';
  onChangeDockViewMode?: (mode: 'GUIDED' | 'PRO') => void;
  onExit?: () => void;
}

/**
 * Compact colored-dot hardware status chip strip (Nguồn, Nắp, Chiller, Hút khói).
 * Clicking each chip directly toggles the underlying machine subsystem.
 */
export const MachineStatusBar: React.FC<MachineStatusBarProps> = ({
  stationId,
  extraStatusContent,
}) => {
  const {
    isPowered,
    isLidOpen,
    chillerStatus,
    chillerFlowRate,
    isFumeExtractorOn,
    smokeDensity,
    toggleMachinePower,
    toggleLid,
    toggleChillerStatus,
    toggleFumeExtractor,
  } = useLabStore(
    useShallow((s) => ({
      isPowered: stationId in STATIONS ? Boolean(s.machinePower[stationId]) : true,
      isLidOpen: s.isLidOpen,
      chillerStatus: s.chillerStatus,
      chillerFlowRate: s.chillerFlowRate,
      isFumeExtractorOn: s.isFumeExtractorOn,
      smokeDensity: s.smokeDensity,
      toggleMachinePower: s.toggleMachinePower,
      toggleLid: s.toggleLid,
      toggleChillerStatus: s.toggleChillerStatus,
      toggleFumeExtractor: s.toggleFumeExtractor,
    }))
  );

  const isLaser = isLaserMachineId(stationId);
  const isChillerOk = chillerStatus === 'normal' && chillerFlowRate >= 2.0;
  const isExtractorOk = isFumeExtractorOn && smokeDensity <= 60;

  return (
    <div
      data-testid="machine-status-bar"
      className="px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between gap-1.5 flex-wrap shrink-0"
    >
      <div className="flex items-center flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => toggleMachinePower(stationId)}
          title={isPowered ? 'Nguồn: BẬT (Nhấn để tắt)' : 'Nguồn: TẮT (Nhấn để bật ngay)'}
          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border flex items-center gap-1.5 transition-colors ${
            isPowered
              ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/20'
              : 'bg-rose-500/15 border-rose-500/45 text-rose-200 hover:bg-rose-500/25'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isPowered ? 'bg-emerald-400' : 'bg-rose-400 animate-pulse'
            }`}
          />
          <span>Nguồn</span>
        </button>

        {isLaser && (
          <button
            type="button"
            onClick={toggleLid}
            title={
              isLidOpen
                ? 'Nắp: Đang mở — Ngắt tia (Nhấn để đóng [O])'
                : 'Nắp: Đã đóng an toàn (Nhấn để mở [O])'
            }
            className={`px-2 py-0.5 rounded-full text-[11px] font-medium border flex items-center gap-1.5 transition-colors ${
              isLidOpen
                ? 'bg-amber-500/15 border-amber-400/35 text-amber-200 hover:bg-amber-500/25'
                : 'bg-white/[0.04] border-white/[0.08] text-slate-200 hover:bg-white/[0.08]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isLidOpen ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'
              }`}
            />
            <span>Nắp</span>
          </button>
        )}

        <button
          type="button"
          onClick={toggleChillerStatus}
          title={`Chiller: ${chillerFlowRate.toFixed(1)} L/min (${
            isChillerOk ? 'Ổn định' : 'Quá nhiệt / Thiếu nước'
          })`}
          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border flex items-center gap-1.5 transition-colors ${
            isChillerOk
              ? 'bg-white/[0.04] border-white/[0.08] text-slate-200 hover:bg-white/[0.08]'
              : 'bg-rose-500/15 border-rose-500/45 text-rose-200 hover:bg-rose-500/25'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isChillerOk ? 'bg-lab-accent' : 'bg-rose-400 animate-pulse'
            }`}
          />
          <span>Chiller</span>
        </button>

        <button
          type="button"
          onClick={toggleFumeExtractor}
          title={`Hút khói: ${isFumeExtractorOn ? 'BẬT' : 'TẮT'} • ${smokeDensity.toFixed(0)} ppm`}
          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border flex items-center gap-1.5 transition-colors ${
            isExtractorOk
              ? 'bg-white/[0.04] border-white/[0.08] text-slate-200 hover:bg-white/[0.08]'
              : 'bg-amber-500/15 border-amber-400/35 text-amber-200 hover:bg-amber-500/25'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isExtractorOk ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
          />
          <span>Hút khói</span>
        </button>
      </div>

      {extraStatusContent}
    </div>
  );
};
