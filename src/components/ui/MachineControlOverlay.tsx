import React, { useEffect, useState } from 'react';
import { Eye, Maximize2, Minimize2, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore, MachineId } from '../../store/useLabStore';
import { STATIONS } from '../../data/labConfig';
import { useStationOverlayContext } from './machine-control/hooks/useMachineTelemetry';
import { FloatingToastOnly, OverlayFeedbackBanners } from './machine-control/OverlayFeedbackBanner';
import { SensorStationPanel } from './machine-control/SensorStationPanel';
import { CoatingStationPanel } from './machine-control/CoatingStationPanel';
import { MachineStatusBar } from './machine-control/MachineStatusBar';
import { LaserGuidedStepper } from './machine-control/LaserGuidedStepper';
import { MaterialAndLensSelector } from './machine-control/MaterialAndLensSelector';
import { DesignAndFramingPanel } from './machine-control/DesignAndFramingPanel';
import { LaserParameterPanel } from './machine-control/LaserParameterPanel';
import { LiveTelemetryPanel } from './machine-control/LiveTelemetryPanel';
import { ProcessExecutionControls } from './machine-control/ProcessExecutionControls';
import { ScientificRationaleModal } from './ScientificRationaleModal';

export type DrawerTab = 'params' | 'design' | 'live';

export interface MachineControlOverlayProps {
  /** Optional preview station ID used by static/SSR tests where store hydration isn't active. */
  previewStationId?: MachineId;
  /** Optional preview tab override for testing specific tabs cleanly. */
  previewTab?: DrawerTab;
}

const SHORT_MACHINE_LABELS: Record<string, string> = {
  CO2_LASER: 'CO₂ Laser',
  UV_LASER: 'UV Laser',
  FIBER_LASER: 'Fiber Laser',
  COATING_STATION: 'Coating',
  SENSOR_STATION: 'Sensors',
};

const DRAWER_TABS: ReadonlyArray<{ id: DrawerTab; label: string }> = [
  { id: 'params', label: 'Thông số' },
  { id: 'design', label: 'Thiết kế' },
  { id: 'live', label: 'Trực tiếp' },
];

/**
 * Floating Right Drawer coordinator for machine stations (Laser, Coating, Sensors).
 * Keeps ≥65–70% of the 3D viewport unobstructed and supports instant collapse while cutting.
 */
export function MachineControlOverlay({
  previewStationId,
  previewTab,
}: MachineControlOverlayProps = {}) {
  const {
    currentStationId: storeStationId,
    currentStation: storeStation,
    targetMachineId: storeTargetMachineId,
    isOverlayHidden: storeOverlayHidden,
    isKnowledgePanelOpen,
    stopUsingMachine,
  } = useStationOverlayContext();

  const currentStationId = previewStationId ?? storeStationId;
  const currentStation =
    previewStationId && previewStationId in STATIONS ? STATIONS[previewStationId] : storeStation;
  const targetMachineId = (previewStationId ?? storeTargetMachineId) as MachineId;
  const isOverlayHidden = previewStationId ? false : storeOverlayHidden;

  const {
    isPowered,
    isCuttingJob,
    cutProgress,
    isXRayMode,
    toggleXRayMode,
    isAlarmBuzzerActive,
  } = useLabStore(
    useShallow((s) => ({
      isPowered: targetMachineId in STATIONS ? Boolean(s.machinePower[targetMachineId]) : true,
      isCuttingJob: s.isCuttingJob,
      cutProgress: s.cutProgress,
      isXRayMode: s.isXRayMode,
      toggleXRayMode: s.toggleXRayMode,
      isAlarmBuzzerActive: s.isAlarmBuzzerActive,
    }))
  );

  const [activeTab, setActiveTab] = useState<DrawerTab>(
    () => previewTab ?? (currentStationId === 'SENSOR_STATION' ? 'live' : 'params')
  );
  const [isDrawerCollapsed, setIsDrawerCollapsed] = useState(false);
  const prevCuttingRef = React.useRef(isCuttingJob);
  const prevCompleteRef = React.useRef(cutProgress >= 100);

  // Pick optimal default tab when switching between station classes
  useEffect(() => {
    if (!currentStationId) return;
    setIsDrawerCollapsed(false);
    setActiveTab(previewTab ?? (currentStationId === 'SENSOR_STATION' ? 'live' : 'params'));
  }, [currentStationId, previewTab]);

  // Switch to Live tab automatically when cutting job begins or transitions to 100%
  useEffect(() => {
    const isCompleteNow = cutProgress >= 100;
    if (
      (isCuttingJob && !prevCuttingRef.current) ||
      (isCompleteNow && !prevCompleteRef.current)
    ) {
      setActiveTab('live');
    }
    prevCuttingRef.current = isCuttingJob;
    prevCompleteRef.current = isCompleteNow;
  }, [isCuttingJob, cutProgress]);

  if (isOverlayHidden || !currentStationId || !currentStation) {
    return <FloatingToastOnly />;
  }

  const shortTitle = SHORT_MACHINE_LABELS[currentStationId] || currentStation.shortName;
  const isLaserStation =
    currentStationId !== 'COATING_STATION' && currentStationId !== 'SENSOR_STATION';

  const statusDotClass = isAlarmBuzzerActive
    ? 'bg-rose-400 animate-ping'
    : !isPowered
      ? 'bg-rose-400'
      : isCuttingJob
        ? 'bg-amber-400 animate-pulse'
        : 'bg-emerald-400';

  // Shift drawer cleanly left of KnowledgePanel whenever the expanded sidebar is open
  const drawerRightPos = isKnowledgePanelOpen
    ? 'right-4 md:right-[556px] lg:right-[636px]'
    : 'right-4';

  // Map DrawerTab <-> compact 4-dot stepper highlight cleanly
  const stepperStage: 1 | 2 | 3 | 4 =
    isCuttingJob || cutProgress >= 100
      ? 4
      : activeTab === 'live'
        ? 4
        : activeTab === 'params'
          ? 3
          : 2;

  const handleSelectStepper = (step: 1 | 2 | 3 | 4) => {
    if (step === 1 || step === 2) setActiveTab('design');
    else if (step === 3) setActiveTab('params');
    else setActiveTab('live');
  };

  return (
    <>
      <OverlayFeedbackBanners />

      {isDrawerCollapsed ? (
        <aside
          data-testid="machine-control-drawer"
          aria-label={`Thanh thu gọn ${shortTitle}`}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className={`fixed top-[6.25rem] ${drawerRightPos} z-40 pointer-events-auto lab-glass rounded-2xl px-3 py-2 flex items-center gap-2.5 text-slate-100 transition-all duration-200`}
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} />
          <span className="font-display text-xs font-semibold text-white tracking-tight whitespace-nowrap">
            {shortTitle}
          </span>
          {isCuttingJob && (
            <span className="font-mono tabular-nums text-[11px] font-semibold text-amber-300">
              {cutProgress.toFixed(0)}%
            </span>
          )}
          <div className="flex items-center gap-1 pl-1 border-l border-white/[0.08]">
            <button
              type="button"
              data-testid="drawer-xray-btn"
              onClick={toggleXRayMode}
              aria-pressed={isXRayMode}
              title="Chế độ X-Ray (nhìn xuyên vỏ máy)"
              className={`w-7 h-7 rounded-lg flex items-center justify-center border transition-colors ${
                isXRayMode
                  ? 'bg-lab-accent/20 border-lab-accent/50 text-lab-accent'
                  : 'bg-white/[0.04] border-white/[0.06] text-slate-300 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="drawer-collapse-btn"
              onClick={() => setIsDrawerCollapsed(false)}
              title="Mở rộng bảng điều khiển"
              aria-label="Mở rộng bảng điều khiển"
              className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.06] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="drawer-close-btn"
              onClick={stopUsingMachine}
              title="Đóng bảng điều khiển [ESC]"
              aria-label="Đóng bảng điều khiển"
              className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-rose-500/20 border border-white/[0.06] hover:border-rose-500/40 text-slate-300 hover:text-rose-300 flex items-center justify-center transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      ) : (
        <aside
          data-testid="machine-control-drawer"
          aria-label={`Điều khiển ${shortTitle}`}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className={`fixed top-[6.25rem] ${drawerRightPos} z-40 pointer-events-auto w-[348px] sm:w-[368px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-11.5rem)] rounded-2xl lab-glass text-slate-100 flex flex-col overflow-hidden transition-all duration-200`}
        >
          {/* 1-Line Minimalist Header */}
          <header className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`}
                title={isPowered ? 'Thiết bị đang cấp nguồn' : 'Thiết bị đang tắt nguồn'}
              />
              <h3 className="font-display text-sm font-semibold tracking-tight text-white truncate">
                {shortTitle}
              </h3>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="drawer-xray-btn"
                onClick={toggleXRayMode}
                aria-pressed={isXRayMode}
                title="Chế độ X-Ray (nhìn xuyên vỏ máy)"
                aria-label="Bật tắt chế độ X-Ray"
                className={`w-7 h-7 rounded-lg flex items-center justify-center border transition-colors ${
                  isXRayMode
                    ? 'bg-lab-accent/20 border-lab-accent/50 text-lab-accent'
                    : 'bg-white/[0.04] border-white/[0.06] text-slate-300 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                data-testid="drawer-collapse-btn"
                onClick={() => setIsDrawerCollapsed(true)}
                title="Thu gọn thành thanh mảnh để xem laser chạy"
                aria-label="Thu gọn bảng điều khiển"
                className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.06] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                data-testid="drawer-close-btn"
                onClick={stopUsingMachine}
                title="Đóng [ESC / WASD]"
                aria-label="Đóng bảng điều khiển"
                className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-rose-500/20 border border-white/[0.06] hover:border-rose-500/40 text-slate-300 hover:text-rose-300 flex items-center justify-center transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          {/* Compact Status Chips Strip */}
          <MachineStatusBar stationId={targetMachineId} />

          {/* Compact Connected-Dot Stepper for Laser Stations */}
          {isLaserStation && (
            <LaserGuidedStepper laserStep={stepperStage} onSelectStep={handleSelectStepper} />
          )}

          {/* 3-Tab Segmented Control */}
          <div className="px-3 pt-2.5 pb-1 shrink-0">
            <div
              role="tablist"
              aria-label="Phân khu điều khiển máy"
              className="grid grid-cols-3 p-0.5 rounded-xl bg-white/[0.04] border border-white/[0.06]"
            >
              {DRAWER_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    data-testid={`drawer-tab-${tab.id}`}
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-1.5 px-2 rounded-[10px] text-xs font-medium transition-all duration-150 ${
                      isActive
                        ? 'bg-lab-accent/20 text-white border border-lab-accent/40 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Tab Content Area */}
          <div className="p-3 overflow-y-auto flex-1 flex flex-col gap-3">
            {currentStationId === 'SENSOR_STATION' ? (
              <SensorStationPanel activeTab={activeTab} onChangeTab={setActiveTab} />
            ) : currentStationId === 'COATING_STATION' ? (
              <CoatingStationPanel activeTab={activeTab} onChangeTab={setActiveTab} />
            ) : (
              <>
                {activeTab === 'params' && (
                  <LaserParameterPanel
                    targetMachineId={targetMachineId}
                    onNext={() => setActiveTab('live')}
                  />
                )}
                {activeTab === 'design' && (
                  <div className="flex flex-col gap-3">
                    <MaterialAndLensSelector stationId={currentStationId} />
                    <DesignAndFramingPanel />
                  </div>
                )}
                {activeTab === 'live' && (
                  <div className="flex flex-col gap-3">
                    <LiveTelemetryPanel targetMachineId={targetMachineId} variant="guided" />
                    <ProcessExecutionControls
                      currentStationId={currentStationId}
                      targetMachineId={targetMachineId}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      )}

      {isLaserStation && <ScientificRationaleModal />}
    </>
  );
}
