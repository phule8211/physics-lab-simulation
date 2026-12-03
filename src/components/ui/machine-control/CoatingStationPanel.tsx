import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertTriangle,
  Eye,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useLabStore } from '../../../store/useLabStore';
import { COATING_FINISHES } from '../../../data/coatingFinishes';
import { computeSprayCoatingThickness } from '../../../utils/chemistryEngine';
import type { DrawerTab } from '../MachineControlOverlay';

interface CoatingStationPanelProps {
  activeTab?: DrawerTab;
  onChangeTab?: (tab: DrawerTab) => void;
  onExit?: () => void;
}

/**
 * Streamlined electrostatic spray coating & 395nm UV curing controls organized by 3 drawer tabs.
 */
export const CoatingStationPanel: React.FC<CoatingStationPanelProps> = ({
  activeTab: controlledTab,
}) => {
  const [fallbackTab] = useState<DrawerTab>('params');
  const activeTab = controlledTab ?? fallbackTab;
  const [openHelpId, setOpenHelpId] = useState<string | null>(null);

  const {
    selectedCoatingFinish,
    sprayParams,
    setSprayParams,
    coatingCoverage,
    curingProgress,
    isSpraying,
    isCuring,
    isTurntableRotating,
    setSelectedCoatingFinish,
    startSpraying,
    stopSpraying,
    startCuring,
    stopCuring,
    resetCoating,
    toggleTurntable,
    openSpecimenModal,
  } = useLabStore(
    useShallow((s) => ({
      selectedCoatingFinish: s.selectedCoatingFinish,
      sprayParams: s.sprayParams,
      setSprayParams: s.setSprayParams,
      coatingCoverage: s.coatingCoverage,
      curingProgress: s.curingProgress,
      isSpraying: s.isSpraying,
      isCuring: s.isCuring,
      isTurntableRotating: s.isTurntableRotating,
      setSelectedCoatingFinish: s.setSelectedCoatingFinish,
      startSpraying: s.startSpraying,
      stopSpraying: s.stopSpraying,
      startCuring: s.startCuring,
      stopCuring: s.stopCuring,
      resetCoating: s.resetCoating,
      toggleTurntable: s.toggleTurntable,
      openSpecimenModal: s.openSpecimenModal,
    }))
  );

  const finishConfig = COATING_FINISHES[selectedCoatingFinish] || COATING_FINISHES.CLEAR_GLOSS;
  const finishList = Object.values(COATING_FINISHES);
  const coatingPhysics = useMemo(
    () =>
      computeSprayCoatingThickness({
        finishId: selectedCoatingFinish,
        ...sprayParams,
        coveragePercent: coatingCoverage,
      }),
    [selectedCoatingFinish, sprayParams, coatingCoverage]
  );

  if (activeTab === 'design') {
    return (
      <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          {finishList.map((finish) => {
            const isSelected = selectedCoatingFinish === finish.id;
            const shortName = finish.name.split(' (')[0];
            return (
              <button
                key={finish.id}
                type="button"
                onClick={() => setSelectedCoatingFinish(finish.id)}
                className={`p-2 rounded-xl border text-left flex flex-col gap-1 transition-colors ${
                  isSelected
                    ? 'bg-lab-accent/15 border-lab-accent/60 text-white'
                    : 'bg-white/[0.02] border-white/[0.06] text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="w-3 h-3 rounded-full border border-black/40 shrink-0"
                    style={{ backgroundColor: finish.color }}
                  />
                  <span className="font-mono tabular-nums text-[10px] text-slate-400">
                    {finish.glossUnit.split(' ')[0]}
                  </span>
                </div>
                <span className="text-xs font-medium text-slate-100 truncate">{shortName}</span>
                <span className="font-mono tabular-nums text-[10px] text-lab-muted">
                  {finish.dryFilmThickness}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06] text-[11px] font-mono tabular-nums">
          <div className="flex items-center gap-2 text-slate-300 truncate">
            <span>DFT: {finishConfig.dryFilmThickness}</span>
            <span className="text-slate-600">•</span>
            <span>{finishConfig.glossUnit}</span>
          </div>
          <button
            type="button"
            onClick={() => setOpenHelpId(openHelpId === 'finish' ? null : 'finish')}
            onMouseEnter={() => setOpenHelpId('finish')}
            onMouseLeave={() => setOpenHelpId(null)}
            aria-label="Mô tả lớp sơn"
            className="text-slate-400 hover:text-lab-accent transition-colors shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          {openHelpId === 'finish' && (
            <div
              role="tooltip"
              className="absolute right-0 bottom-full mb-1.5 z-50 w-64 lab-glass rounded-xl p-2.5 font-sans text-[11px] leading-snug text-slate-200 pointer-events-none"
            >
              {finishConfig.description}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'live') {
    return (
      <div className="flex flex-col gap-3">
        {/* 2x2 Minimalist Metric Cards */}
        <div className="grid grid-cols-2 gap-2">
          <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
              Màng khô DFT
            </span>
            <span className="font-mono tabular-nums text-base font-semibold text-cyan-300">
              {coatingPhysics.dryFilmThicknessUm} µm
            </span>
          </div>

          <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
              Màng ướt WFT
            </span>
            <span className="font-mono tabular-nums text-base font-semibold text-slate-100">
              {coatingPhysics.wetFilmThicknessUm} µm
            </span>
          </div>

          <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
              Hiệu suất η
            </span>
            <span className="font-mono tabular-nums text-base font-semibold text-emerald-300">
              {coatingPhysics.transferEfficiencyPercent}%
            </span>
          </div>

          <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
              Độ đồng đều
            </span>
            <span className="font-mono tabular-nums text-base font-semibold text-amber-300">
              {coatingPhysics.uniformityScore}/100
            </span>
          </div>
        </div>

        {(coatingPhysics.defectStatus === 'dry_spray' ||
          coatingPhysics.defectStatus === 'sagging_run') && (
          <div className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-[11px] text-amber-200 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate" title={coatingPhysics.defectMessage}>
              {coatingPhysics.defectMessage}
            </span>
          </div>
        )}

        {/* UV Curing & 360 Turntable Deck */}
        <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-slate-300 font-sans font-medium">Sấy UV 395nm</span>
            <span className={curingProgress >= 100 ? 'text-violet-300 font-semibold' : 'text-slate-300'}>
              {curingProgress.toFixed(0)}%
            </span>
          </div>
          <div className="w-full bg-white/[0.08] rounded-full h-1.5 overflow-hidden">
            <div
              className="h-full bg-violet-400 transition-all duration-100 ease-linear"
              style={{ width: `${curingProgress}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => (isCuring ? stopCuring() : startCuring())}
            disabled={coatingCoverage < 10}
            className={`w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 border transition-colors disabled:opacity-45 ${
              isCuring
                ? 'bg-violet-600 text-white border-violet-400 animate-pulse'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.1] text-violet-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            <span>
              {isCuring
                ? `Đang sấy (${curingProgress.toFixed(0)}%)`
                : curingProgress >= 100
                  ? '✓ Đã đóng rắn · Sấy lại'
                  : 'Sấy đèn UV 395nm'}
            </span>
          </button>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={toggleTurntable}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-colors ${
                isTurntableRotating
                  ? 'bg-lab-accent/20 border-lab-accent/50 text-cyan-200'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-slate-300'
              }`}
            >
              <RotateCcw className={`w-3 h-3 ${isTurntableRotating ? 'animate-spin' : ''}`} />
              <span>Xoay 360°</span>
            </button>

            <button
              type="button"
              onClick={openSpecimenModal}
              title="Soi cận cảnh 360° [Phím G]"
              className="py-1.5 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-cyan-200 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
            >
              <Eye className="w-3 h-3" />
              <span>Soi [G]</span>
            </button>

            <button
              type="button"
              onClick={resetCoating}
              className="py-1.5 px-2 rounded-lg bg-white/[0.04] hover:bg-rose-500/20 border border-white/[0.08] hover:border-rose-500/40 text-slate-300 hover:text-rose-200 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Tẩy sơn</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Default tab: 'params' (Spray parameters + hold-to-spray trigger)
  const spraySliders = [
    {
      id: 'pressure',
      label: 'Áp suất',
      value: sprayParams.pressureBar,
      display: `${sprayParams.pressureBar.toFixed(1)} bar`,
      min: 1.0,
      max: 5.0,
      step: 0.1,
      valueClass: 'text-amber-300',
      tooltip: 'Áp suất khí nén đầu béc. Quá cao dễ bắn bụi sơn khô (dry spray).',
      onChange: (v: number) => setSprayParams({ pressureBar: v }),
    },
    {
      id: 'distance',
      label: 'Khoảng cách',
      value: sprayParams.nozzleDistanceCm,
      display: `${sprayParams.nozzleDistanceCm} cm`,
      min: 10,
      max: 40,
      step: 1,
      valueClass: 'text-cyan-300',
      tooltip: 'Cự ly từ đầu phun đến mặt phôi. Chuẩn công nghiệp 18–25 cm.',
      onChange: (v: number) => setSprayParams({ nozzleDistanceCm: v }),
    },
    {
      id: 'speed',
      label: 'Tốc độ',
      value: sprayParams.scanSpeedMmS,
      display: `${sprayParams.scanSpeedMmS} mm/s`,
      min: 30,
      max: 300,
      step: 10,
      valueClass: 'text-emerald-300',
      tooltip: 'Tốc độ lia súng phun. Quá chậm dễ gây chảy xệ màng sơn (sagging).',
      onChange: (v: number) => setSprayParams({ scanSpeedMmS: v }),
    },
    {
      id: 'passes',
      label: 'Số lớp',
      value: sprayParams.passes,
      display: `${sprayParams.passes} lớp`,
      min: 1,
      max: 8,
      step: 1,
      valueClass: 'text-violet-300',
      tooltip: 'Số lượt phủ chồng tạo tổng bề dày màng khô (DFT).',
      onChange: (v: number) => setSprayParams({ passes: v }),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {/* Hold-to-Spray Trigger + Coverage Bar */}
      <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
          <span className="text-slate-300 font-sans font-medium">Độ phủ sơn</span>
          <span className={coatingCoverage >= 100 ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
            {coatingCoverage.toFixed(0)}%
          </span>
        </div>
        <div className="w-full bg-white/[0.08] rounded-full h-1.5 overflow-hidden">
          <div
            className={`h-full transition-all duration-100 ease-linear ${
              coatingCoverage >= 100 ? 'bg-emerald-400' : 'bg-lab-accent'
            }`}
            style={{ width: `${coatingCoverage}%` }}
          />
        </div>
        <button
          type="button"
          onMouseDown={startSpraying}
          onMouseUp={stopSpraying}
          onMouseLeave={stopSpraying}
          onTouchStart={startSpraying}
          onTouchEnd={stopSpraying}
          className={`w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 border select-none transition-colors ${
            isSpraying
              ? 'bg-lab-accent text-slate-950 border-cyan-300 animate-pulse'
              : coatingCoverage >= 100
                ? 'bg-emerald-600/25 border-emerald-400/45 text-emerald-200'
                : 'bg-lab-accent/20 hover:bg-lab-accent/30 border-lab-accent/45 text-cyan-100'
          }`}
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>
            {isSpraying
              ? `Đang phun (${coatingCoverage.toFixed(0)}%)`
              : coatingCoverage >= 100
                ? '✓ Đã phủ kín · Giữ để dặm'
                : 'Giữ chuột để phun sơn'}
          </span>
        </button>
      </div>

      {/* 4 Single-Row Sliders */}
      <div className="lab-glass-subtle rounded-xl p-3 flex flex-col gap-2.5">
        {spraySliders.map((s, idx) => {
          const isOpen = openHelpId === s.id;
          return (
            <div key={s.id} className="relative flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-medium text-slate-200">{s.label}</span>
                  <button
                    type="button"
                    onClick={() => setOpenHelpId(isOpen ? null : s.id)}
                    onMouseEnter={() => setOpenHelpId(s.id)}
                    onMouseLeave={() => setOpenHelpId((cur) => (cur === s.id ? null : cur))}
                    aria-label={`Giải thích ${s.label}`}
                    className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                      isOpen ? 'text-lab-accent' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <HelpCircle className="w-3 h-3" />
                  </button>
                </div>
                <span className={`font-mono tabular-nums text-xs font-semibold ${s.valueClass}`}>
                  {s.display}
                </span>
              </div>

              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={s.value}
                aria-label={s.label}
                onChange={(e) => s.onChange(parseFloat(e.target.value))}
                className="w-full"
              />

              {isOpen && (
                <div
                  role="tooltip"
                  className={`absolute left-0 z-50 w-56 lab-glass rounded-xl p-2 text-[11px] leading-snug text-slate-200 pointer-events-none ${
                    idx < 2 ? 'top-full mt-1' : 'bottom-full mb-1.5'
                  }`}
                >
                  {s.tooltip}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
