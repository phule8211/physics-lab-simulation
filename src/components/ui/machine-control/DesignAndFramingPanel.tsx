import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AlertTriangle, PenTool, Scan } from 'lucide-react';
import { useLabStore } from '../../../store/useLabStore';
import { useDesignBoundingBox } from './hooks/useMachineTelemetry';

interface DesignAndFramingPanelProps {
  onPrev?: () => void;
  onNext?: () => void;
}

/**
 * Compact CAD vector bounds preview and framing action bar inside the Thiết kế tab.
 */
export const DesignAndFramingPanel: React.FC<DesignAndFramingPanelProps> = () => {
  const {
    currentDesignName,
    isFraming,
    openDesignModal,
    startFraming,
    stopFraming,
    autoFitCurrentDesign,
  } = useLabStore(
    useShallow((s) => ({
      currentDesignName: s.currentDesignName,
      isFraming: s.isFraming,
      openDesignModal: s.openDesignModal,
      startFraming: s.startFraming,
      stopFraming: s.stopFraming,
      autoFitCurrentDesign: s.autoFitCurrentDesign,
    }))
  );

  const bbox = useDesignBoundingBox();
  const isOutOfBounds = bbox.isOutOfBounds;

  return (
    <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-2.5">
      {/* Top 1-Line Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isOutOfBounds ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
            }`}
          />
          <span className="text-xs font-medium text-white truncate">{currentDesignName}</span>
          <span
            className={`text-[10px] font-medium shrink-0 ${
              isOutOfBounds ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {isOutOfBounds ? 'Tràn' : 'Vừa'}
          </span>
        </div>

        <button
          type="button"
          onClick={openDesignModal}
          title="Mở CAD Vector Studio [Phím T]"
          className="px-2 py-1 rounded-lg bg-lab-accent/15 hover:bg-lab-accent/25 border border-lab-accent/40 text-cyan-200 text-[11px] font-medium flex items-center gap-1 shrink-0 transition-colors"
        >
          <PenTool className="w-3 h-3" />
          <span>CAD [T]</span>
        </button>
      </div>

      {/* Compact Schematic Bed Preview */}
      <div className="relative h-20 rounded-lg bg-lab-bg/75 border border-white/[0.06] overflow-hidden flex flex-col items-center justify-center px-2">
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#22b8cf_1px,transparent_1px)] [background-size:10px_10px]" />
        <div className="relative z-10 flex items-center gap-4 font-mono tabular-nums text-[11px]">
          <div className="flex flex-col items-center">
            <span className="text-[9px] uppercase tracking-wider text-lab-muted">Kích thước</span>
            <span className="text-white font-semibold">
              {bbox.width.toFixed(0)} × {bbox.height.toFixed(0)} mm
            </span>
          </div>
          <span className="h-5 w-px bg-white/[0.08]" aria-hidden="true" />
          <div className="flex flex-col items-center">
            <span className="text-[9px] uppercase tracking-wider text-lab-muted">Tâm (X,Y)</span>
            <span className="text-cyan-300 font-semibold">
              {bbox.centerX.toFixed(0)}, {bbox.centerY.toFixed(0)} mm
            </span>
          </div>
        </div>
        <span className="relative z-10 text-[9px] font-mono tabular-nums text-slate-500 mt-1">
          Bàn phôi 300 × 200 mm
        </span>
      </div>

      {/* Compact Framing Action Bar */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => (isFraming ? stopFraming() : startFraming())}
          title="Quét thử khung viền bằng tia đỏ dẫn hướng [F]"
          className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
            isFraming
              ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 animate-pulse'
              : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-cyan-200'
          }`}
        >
          <Scan className="w-3.5 h-3.5 text-lab-accent" />
          <span>{isFraming ? 'Dừng Frame' : 'Frame [F]'}</span>
        </button>

        {isOutOfBounds && (
          <button
            type="button"
            onClick={autoFitCurrentDesign}
            title="Thu nhỏ vừa vùng cắt hợp lệ"
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-medium flex items-center gap-1 transition-colors"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Thu vừa</span>
          </button>
        )}
      </div>
    </div>
  );
};
