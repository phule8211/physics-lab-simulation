import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Box,
  Compass,
  Cpu,
  FlaskConical,
  Paintbrush,
  PenTool,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { SECOND_FLOOR_STATIONS } from '../../data/staircaseConfig';
import { MachineId } from '../../types/lab';

interface StationShortcut {
  id: string;
  label: string;
  title: string;
  icon: React.ReactNode;
  accentClass: string;
  activeCheck: (state: ReturnType<typeof useLabStore.getState>) => boolean;
  onSelect: () => void;
}

/**
 * Fixed top-center Engineering / Training SOP station launcher dock.
 * Provides 1-click camera jump + panel activation without FPS walking or Pointer Lock.
 */
export const QuickStationBar: React.FC = () => {
  const {
    appMode,
    activeStationId,
    isChemicalModalOpen,
    isDesignModalOpen,
    isSpecimenModalOpen,
    enterInspection,
    jumpToEngineeringOverview,
    setEngineeringCameraTarget,
    openChemicalModal,
    openDesignModal,
    openSpecimenModal,
  } = useLabStore(
    useShallow((s) => ({
      appMode: s.appMode,
      activeStationId: s.activeStationId,
      isChemicalModalOpen: s.isChemicalModalOpen,
      isDesignModalOpen: s.isDesignModalOpen,
      isSpecimenModalOpen: s.isSpecimenModalOpen,
      enterInspection: s.enterInspection,
      jumpToEngineeringOverview: s.jumpToEngineeringOverview,
      setEngineeringCameraTarget: s.setEngineeringCameraTarget,
      openChemicalModal: s.openChemicalModal,
      openDesignModal: s.openDesignModal,
      openSpecimenModal: s.openSpecimenModal,
    }))
  );

  if (appMode === 'sandbox') return null;

  const jumpMachine = (machineId: MachineId) => {
    useLabStore.setState({
      isChemicalModalOpen: false,
      isDesignModalOpen: false,
      isSpecimenModalOpen: false,
    });
    enterInspection(machineId);
  };

  const shortcuts: StationShortcut[] = [
    {
      id: 'overview',
      label: 'Tổng quan',
      title: 'Toàn cảnh xưởng 3D (Orbit Camera tự do)',
      icon: <Compass className="w-3.5 h-3.5" />,
      accentClass: 'text-slate-200 border-slate-600 bg-slate-800/80',
      activeCheck: (s) =>
        s.activeStationId === null &&
        !s.isChemicalModalOpen &&
        !s.isDesignModalOpen &&
        !s.isSpecimenModalOpen,
      onSelect: () => {
        useLabStore.setState({
          isChemicalModalOpen: false,
          isDesignModalOpen: false,
          isSpecimenModalOpen: false,
        });
        jumpToEngineeringOverview();
      },
    },
    {
      id: 'co2',
      label: 'Laser CO₂',
      title: 'Nhảy camera + mở điều khiển Laser CO₂ (10.6 µm)',
      icon: <Zap className="w-3.5 h-3.5" />,
      accentClass: 'text-cyan-200 border-cyan-500/60 bg-cyan-500/20',
      activeCheck: (s) => s.activeStationId === 'CO2_LASER',
      onSelect: () => jumpMachine('CO2_LASER'),
    },
    {
      id: 'uv',
      label: 'Laser UV',
      title: 'Nhảy camera + mở điều khiển Laser UV (355 nm)',
      icon: <Sparkles className="w-3.5 h-3.5" />,
      accentClass: 'text-violet-200 border-violet-500/60 bg-violet-500/20',
      activeCheck: (s) => s.activeStationId === 'UV_LASER',
      onSelect: () => jumpMachine('UV_LASER'),
    },
    {
      id: 'fiber',
      label: 'Laser Fiber',
      title: 'Nhảy camera + mở điều khiển Laser Fiber (1064 nm)',
      icon: <Cpu className="w-3.5 h-3.5" />,
      accentClass: 'text-amber-200 border-amber-500/60 bg-amber-500/20',
      activeCheck: (s) => s.activeStationId === 'FIBER_LASER',
      onSelect: () => jumpMachine('FIBER_LASER'),
    },
    {
      id: 'chemistry',
      label: 'Hóa chất / Ăn mòn',
      title: 'Nhảy camera tới bàn hóa chất tầng 2 + mở Bàn Pha Chế & Động Học Ăn Mòn',
      icon: <FlaskConical className="w-3.5 h-3.5" />,
      accentClass: 'text-emerald-200 border-emerald-500/60 bg-emerald-500/20',
      activeCheck: (s) => s.isChemicalModalOpen,
      onSelect: () => {
        const chemPos = SECOND_FLOOR_STATIONS.CHEMICAL_RACK.position;
        useLabStore.setState({
          activeStationId: null,
          mode: 'WALKING',
          isDesignModalOpen: false,
          isSpecimenModalOpen: false,
        });
        setEngineeringCameraTarget({
          position: [chemPos[0], chemPos[1] + 1.55, chemPos[2] - 2.9],
          lookAt: [chemPos[0], chemPos[1] + 0.9, chemPos[2]],
          stationKey: 'chemical_rack',
        });
        openChemicalModal();
      },
    },
    {
      id: 'coating',
      label: 'Buồng Phun phủ',
      title: 'Nhảy camera vào phòng sạch + mở Buồng Phun Phủ & Sấy UV',
      icon: <Paintbrush className="w-3.5 h-3.5" />,
      accentClass: 'text-sky-200 border-sky-500/60 bg-sky-500/20',
      activeCheck: (s) => s.activeStationId === 'COATING_STATION',
      onSelect: () => jumpMachine('COATING_STATION'),
    },
    {
      id: 'cad',
      label: 'Thiết kế Vector/CAD',
      title: 'Mở Studio CAD/CAM (Import SVG/DXF & Export G-code)',
      icon: <PenTool className="w-3.5 h-3.5" />,
      accentClass: 'text-indigo-200 border-indigo-500/60 bg-indigo-500/20',
      activeCheck: (s) => s.isDesignModalOpen,
      onSelect: () => {
        const current = useLabStore.getState();
        if (!current.activeStationId) {
          const deskPos = SECOND_FLOOR_STATIONS.COMPUTER_DESK.position;
          setEngineeringCameraTarget({
            position: [deskPos[0], deskPos[1] + 1.35, deskPos[2] - 2.4],
            lookAt: [deskPos[0], deskPos[1] + 0.85, deskPos[2]],
            stationKey: 'computer_desk',
          });
        }
        useLabStore.setState({ isChemicalModalOpen: false, isSpecimenModalOpen: false });
        openDesignModal();
      },
    },
    {
      id: 'metrology',
      label: 'Kiểm định Mẫu',
      title: 'Mở buồng Kiểm Định Mẫu 3D & Đo Lường (Metrology)',
      icon: <Box className="w-3.5 h-3.5" />,
      accentClass: 'text-teal-200 border-teal-500/60 bg-teal-500/20',
      activeCheck: (s) => s.isSpecimenModalOpen,
      onSelect: () => {
        useLabStore.setState({ isChemicalModalOpen: false, isDesignModalOpen: false });
        openSpecimenModal();
      },
    },
    {
      id: 'safety',
      label: 'Tủ điện / An toàn',
      title: 'Nhảy camera + mở Trạm Cảm Biến Interlock & Tủ Điện Aptomat',
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
      accentClass: 'text-rose-200 border-rose-500/60 bg-rose-500/20',
      activeCheck: (s) => s.activeStationId === 'SENSOR_STATION',
      onSelect: () => jumpMachine('SENSOR_STATION'),
    },
  ];

  // Snapshot read solely for active indicator highlights (subscribed via hooks above)
  const storeSnapshot = {
    activeStationId,
    isChemicalModalOpen,
    isDesignModalOpen,
    isSpecimenModalOpen,
  } as ReturnType<typeof useLabStore.getState>;

  return (
    <nav
      aria-label="Quick Station Bar — Truy cập nhanh các trạm kỹ thuật"
      className="fixed top-[4.2rem] sm:top-[4.7rem] left-1/2 -translate-x-1/2 z-30 max-w-[96vw] pointer-events-auto"
    >
      <div className="glass-panel backdrop-blur-xl bg-slate-950/88 border border-slate-700/80 rounded-2xl px-2 py-1.5 shadow-2xl flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
        <span className="hidden xl:inline-flex items-center px-2 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300">
          {appMode === 'engineering' ? 'CAD/CAM DIRECT' : 'SOP STATION BAR'}
        </span>
        {shortcuts.map((item) => {
          const isActive = item.activeCheck(storeSnapshot);
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onSelect}
              title={item.title}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border flex items-center space-x-1.5 transition-all whitespace-nowrap active:scale-95 ${
                isActive
                  ? `${item.accentClass} font-bold shadow-md`
                  : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800/90 hover:border-slate-600'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
