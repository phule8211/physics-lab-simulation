import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Activity,
  BookOpen,
  Compass,
  Gamepad2,
  HelpCircle,
  PackageCheck,
  Settings,
  Wrench,
} from 'lucide-react';
import { useLabStore, StationId, MachineId, playerWorldState } from '../../store/useLabStore';
import { sound } from '../../utils/audioSystem';
import { STATIONS } from '../../data/labConfig';
import { LAB_TABLES } from '../../data/staircaseConfig';
import { CompassWidget } from './CompassWidget';
import { CatHandsDropdown } from './CatHandsDropdown';

const SECOND_FLOOR_SHORT_NAMES: Record<string, string> = {
  npc_dung: 'KS. Dũng',
  chemical_rack: 'Hóa chất',
  equipment_rack: 'Dụng cụ',
  lab_sink: 'Bồn rửa',
  computer_desk: 'Máy CAD',
};

export function CrosshairHUD() {
  const {
    appMode,
    setAppMode,
    cameraViewMode,
    mode,
    hoveredStationId,
    activeStationId,
    cutProgress,
    openSpecimenModal,
    openHelpModal,
    toggleStats,
    isStatsVisible,
    isCompassVisible,
    toggleCompass,
    toggleAptomat,
    toggleCeilingLampsAptomat,
    openWorkbenchModal,
    openNpcDialog,
    openChemicalModal,
    openEquipmentModal,
    openSinkModal,
    openDesignModal,
    openLandingPage,
    enterInspection,
    openSettingsModal,
  } = useLabStore(
    useShallow((s) => ({
      appMode: s.appMode,
      setAppMode: s.setAppMode,
      cameraViewMode: s.cameraViewMode,
      mode: s.mode,
      hoveredStationId: s.hoveredStationId,
      activeStationId: s.activeStationId,
      cutProgress: s.cutProgress,
      openSpecimenModal: s.openSpecimenModal,
      openHelpModal: s.openHelpModal,
      toggleStats: s.toggleStats,
      isStatsVisible: s.isStatsVisible,
      isCompassVisible: s.isCompassVisible,
      toggleCompass: s.toggleCompass,
      toggleAptomat: s.toggleAptomat,
      toggleCeilingLampsAptomat: s.toggleCeilingLampsAptomat,
      openWorkbenchModal: s.openWorkbenchModal,
      openNpcDialog: s.openNpcDialog,
      openChemicalModal: s.openChemicalModal,
      openEquipmentModal: s.openEquipmentModal,
      openSinkModal: s.openSinkModal,
      openDesignModal: s.openDesignModal,
      openLandingPage: s.openLandingPage,
      enterInspection: s.enterInspection,
      openSettingsModal: s.openSettingsModal,
    }))
  );

  const getShortTargetName = (id: StationId | null): string | null => {
    if (!id) return null;
    if (id === 'aptomat_tube_lights') return 'Aptomat Đèn Dài';
    if (id === 'aptomat_ceiling_lamps') return 'Aptomat Đèn Trần';
    if (id in STATIONS) return STATIONS[id as MachineId].shortName;
    if (id in SECOND_FLOOR_SHORT_NAMES) return SECOND_FLOOR_SHORT_NAMES[id];
    if (typeof id === 'string' && id.startsWith('table_')) {
      const tb = LAB_TABLES.find((t) => t.id === id);
      if (tb) return tb.name;
    }
    return id;
  };

  const hoveredShortName = getShortTargetName(hoveredStationId);

  const handleHUDInteract = () => {
    if (!hoveredStationId) return;
    playerWorldState.handTapTrigger++;
    if (hoveredStationId === 'aptomat_tube_lights') {
      toggleAptomat();
      sound.playRelayClick();
    } else if (hoveredStationId === 'aptomat_ceiling_lamps') {
      toggleCeilingLampsAptomat();
      sound.playRelayClick();
    } else if (hoveredStationId === 'npc_dung') {
      openNpcDialog();
    } else if (hoveredStationId === 'chemical_rack') {
      openChemicalModal();
    } else if (hoveredStationId === 'equipment_rack') {
      openEquipmentModal();
    } else if (hoveredStationId === 'lab_sink') {
      openSinkModal();
    } else if (hoveredStationId === 'computer_desk') {
      openDesignModal();
    } else if (typeof hoveredStationId === 'string' && hoveredStationId.startsWith('table_')) {
      openWorkbenchModal(hoveredStationId);
    } else if (hoveredStationId in STATIONS) {
      enterInspection(hoveredStationId as MachineId);
    }
  };

  const showWalkReticle =
    mode === 'WALKING' &&
    activeStationId === null &&
    (appMode === 'sandbox' || cameraViewMode !== 'free');

  const modeMeta =
    appMode === 'engineering'
      ? {
          short: 'Eng',
          full: 'Engineering Direct Mode (CAD/CAM DIRECT)',
          pillClass: 'border-lab-accent/45 bg-lab-accent/15 text-cyan-200 hover:bg-lab-accent/25',
          Icon: Wrench,
        }
      : appMode === 'training_sop'
        ? {
            short: 'SOP',
            full: 'Training / SOP Certification Mode',
            pillClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25',
            Icon: BookOpen,
          }
        : {
            short: 'Sandbox',
            full: 'Sandbox 3D Mode',
            pillClass: 'border-violet-400/45 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25',
            Icon: Gamepad2,
          };

  const ModeIcon = modeMeta.Icon;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 sm:p-4 overflow-hidden font-sans">
      {/* =========================================================================
          FLOATING TOP PILLS: Left (Brand + Mode Pill) & Right (36x36px Icon Actions)
         ========================================================================= */}
      <header role="banner" className="flex items-start justify-between gap-2 w-full">
        {/* Top-Left Minimalist Brand + Mode Switcher Pill */}
        <div
          data-testid="hud-top-left"
          className="lab-pill rounded-full px-2 py-1 flex items-center gap-1.5 pointer-events-auto"
        >
          <button
            type="button"
            onClick={openLandingPage}
            title="Phanulab 3D — Thông tin nền tảng"
            aria-label="Mở trang giới thiệu Phanulab"
            className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-0.5 rounded-full hover:bg-white/[0.06] transition-colors"
          >
            <span className="w-2 h-2 rounded-full bg-lab-accent shadow-sm shadow-lab-accent/60" />
            <span className="font-display text-xs font-semibold tracking-tight text-white">
              PHANULAB
            </span>
          </button>

          <span className="h-3.5 w-px bg-white/[0.1]" aria-hidden="true" />

          <button
            type="button"
            data-testid="workspace-mode-pill"
            onClick={() => {
              const order = ['engineering', 'training_sop', 'sandbox'] as const;
              const next = order[(order.indexOf(appMode) + 1) % order.length];
              setAppMode(next);
            }}
            aria-label={modeMeta.full}
            title={`${modeMeta.full} — Nhấn để chuyển chế độ`}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium border inline-flex items-center gap-1.5 transition-all duration-150 ${modeMeta.pillClass}`}
          >
            <ModeIcon className="w-3 h-3" />
            <span>{modeMeta.short}</span>
          </button>
        </div>

        {/* Top-Right Compact 36x36px Circular Icon Buttons + Collapsible Compass */}
        <div className="flex flex-col items-end pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <CatHandsDropdown />

            <button
              type="button"
              data-testid="toggle-compass-btn"
              onClick={toggleCompass}
              aria-pressed={isCompassVisible}
              aria-label="Bật hoặc tắt La bàn 3D"
              title="Bật/Tắt La bàn 3D"
              className={`w-9 h-9 rounded-full lab-pill flex items-center justify-center transition-all duration-150 ${
                isCompassVisible
                  ? 'text-lab-accent border-lab-accent/50 bg-lab-accent/15'
                  : 'text-slate-300 hover:text-white hover:border-white/20'
              }`}
            >
              <Compass className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="toggle-stats-btn"
              onClick={toggleStats}
              aria-pressed={isStatsVisible}
              aria-label="Bật hoặc tắt thông số FPS Stats (Phím P)"
              title="Bật/Tắt FPS & Telemetry (Phím P)"
              className={`w-9 h-9 rounded-full lab-pill flex items-center justify-center transition-all duration-150 ${
                isStatsVisible
                  ? 'text-emerald-400 border-emerald-400/50 bg-emerald-500/15'
                  : 'text-slate-300 hover:text-white hover:border-white/20'
              }`}
            >
              <Activity className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="open-help-btn"
              onClick={openHelpModal}
              aria-label="Mở tài liệu hướng dẫn và phím tắt (Phím H)"
              title="Kiến thức & Phím tắt (Phím H)"
              className="w-9 h-9 rounded-full lab-pill flex items-center justify-center text-slate-300 hover:text-white hover:border-white/20 transition-all duration-150"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="open-settings-btn"
              onClick={openSettingsModal}
              aria-label="Cài đặt đồ họa, FPS và âm thanh"
              title="Cài đặt hệ thống (Settings)"
              className="w-9 h-9 rounded-full lab-pill flex items-center justify-center text-slate-300 hover:text-white hover:border-white/20 transition-all duration-150"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          <CompassWidget />
        </div>
      </header>

      {/* =========================================================================
          MINIMALIST CENTER RETICLE + SINGLE-LINE [E] HOVER PILL
         ========================================================================= */}
      {showWalkReticle && (
        <div
          id="hud-center-reticle"
          className="fixed pointer-events-none z-20 flex flex-col items-center justify-center will-change-transform"
          style={{
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className="relative flex items-center justify-center pointer-events-none">
            <div
              className={`absolute rounded-full border transition-all duration-150 ${
                hoveredShortName
                  ? 'w-7 h-7 border-lab-accent/80 bg-lab-accent/15 scale-100 opacity-100'
                  : 'w-3 h-3 border-transparent scale-50 opacity-0'
              }`}
            />
            <div
              className={`rounded-full transition-all duration-150 ${
                hoveredShortName
                  ? 'w-2 h-2 bg-lab-accent opacity-100'
                  : 'w-1.5 h-1.5 bg-white/75 opacity-60'
              }`}
            />
          </div>

          {hoveredShortName && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleHUDInteract();
              }}
              data-testid="reticle-interact-pill"
              title={`Nhấn [E] để mở ${hoveredShortName}`}
              className="mt-6 lab-pill px-3 py-1 rounded-full flex items-center gap-1.5 text-xs text-white whitespace-nowrap pointer-events-auto hover:border-lab-accent/60 transition-colors"
            >
              <span className="px-1.5 py-0.5 rounded bg-lab-accent/25 border border-lab-accent/40 text-lab-accent font-mono tabular-nums text-[10px] font-semibold">
                E
              </span>
              <span className="font-medium">{hoveredShortName}</span>
            </button>
          )}
        </div>
      )}

      {/* Compact Specimen Ready CTA Pill above Bottom Dock */}
      {cutProgress >= 100 && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              openSpecimenModal();
            }}
            className="lab-glass px-3.5 py-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 font-medium text-xs flex items-center gap-2 transition-colors"
            title="Lấy mẫu ra quan sát 360° (Phím G)"
          >
            <PackageCheck className="w-3.5 h-3.5 text-emerald-300" />
            <span>Hoàn tất</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-400/20 text-emerald-200">
              G
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
