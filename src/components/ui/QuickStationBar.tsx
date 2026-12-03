import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Box,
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

export interface QuickStationBarProps {
  embedded?: boolean;
}

/**
 * Compact 1-word Quick Station Launcher Dock for direct 1-click access to every station.
 */
export const QuickStationBar: React.FC<QuickStationBarProps> = ({ embedded = false }) => {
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

  const jumpMachine = (machineId: MachineId) => {
    try {
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore in headless environments
    }

    if (activeStationId === machineId) {
      useLabStore.setState({
        isChemicalModalOpen: false,
        isDesignModalOpen: false,
        isSpecimenModalOpen: false,
      });
      jumpToEngineeringOverview();
      return;
    }

    useLabStore.setState({
      isChemicalModalOpen: false,
      isDesignModalOpen: false,
      isSpecimenModalOpen: false,
    });
    enterInspection(machineId);
  };

  const shortcuts: StationShortcut[] = [
    {
      id: 'co2',
      label: 'CO₂',
      title: 'Laser CO₂ (10.6 µm) — Cắt & Khắc phi kim',
      icon: <Zap className="w-3.5 h-3.5" />,
      accentClass: 'text-lab-accent border-lab-accent/50 bg-lab-accent/15',
      activeCheck: (s) => s.activeStationId === 'CO2_LASER',
      onSelect: () => jumpMachine('CO2_LASER'),
    },
    {
      id: 'uv',
      label: 'UV',
      title: 'Laser UV (355 nm) — Vi gia công lạnh',
      icon: <Sparkles className="w-3.5 h-3.5" />,
      accentClass: 'text-violet-300 border-violet-400/50 bg-violet-500/15',
      activeCheck: (s) => s.activeStationId === 'UV_LASER',
      onSelect: () => jumpMachine('UV_LASER'),
    },
    {
      id: 'fiber',
      label: 'Fiber',
      title: 'Laser Fiber (1064 nm) — Kim loại & Khắc màu',
      icon: <Cpu className="w-3.5 h-3.5" />,
      accentClass: 'text-amber-300 border-amber-400/50 bg-amber-500/15',
      activeCheck: (s) => s.activeStationId === 'FIBER_LASER',
      onSelect: () => jumpMachine('FIBER_LASER'),
    },
    {
      id: 'coating',
      label: 'Phủ',
      title: 'Buồng Phun phủ & Sấy UV',
      icon: <Paintbrush className="w-3.5 h-3.5" />,
      accentClass: 'text-sky-300 border-sky-400/50 bg-sky-500/15',
      activeCheck: (s) => s.activeStationId === 'COATING_STATION',
      onSelect: () => jumpMachine('COATING_STATION'),
    },
    {
      id: 'safety',
      label: 'Cảm biến',
      title: 'Tủ điện / An toàn & Cảm biến Interlock',
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
      accentClass: 'text-rose-300 border-rose-400/50 bg-rose-500/15',
      activeCheck: (s) => s.activeStationId === 'SENSOR_STATION',
      onSelect: () => jumpMachine('SENSOR_STATION'),
    },
    {
      id: 'chemistry',
      label: 'Hóa chất',
      title: 'Hóa chất / Ăn mòn (Wet Etching & SDS)',
      icon: <FlaskConical className="w-3.5 h-3.5" />,
      accentClass: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15',
      activeCheck: (s) => s.isChemicalModalOpen,
      onSelect: () => {
        const chemPos = SECOND_FLOOR_STATIONS.CHEMICAL_RACK.position;
        useLabStore.setState({
          activeStationId: null,
          mode: 'WALKING',
          isDesignModalOpen: false,
          isSpecimenModalOpen: false,
        });
        if (appMode !== 'sandbox') {
          setEngineeringCameraTarget({
            position: [chemPos[0], chemPos[1] + 1.55, chemPos[2] - 2.9],
            lookAt: [chemPos[0], chemPos[1] + 0.9, chemPos[2]],
            stationKey: 'chemical_rack',
          });
        }
        openChemicalModal();
      },
    },
    {
      id: 'cad',
      label: 'CAD',
      title: 'Thiết kế Vector/CAD (Import SVG/DXF & Export G-code)',
      icon: <PenTool className="w-3.5 h-3.5" />,
      accentClass: 'text-indigo-300 border-indigo-400/50 bg-indigo-500/15',
      activeCheck: (s) => s.isDesignModalOpen,
      onSelect: () => {
        const current = useLabStore.getState();
        if (!current.activeStationId && appMode !== 'sandbox') {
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
      label: 'Đo',
      title: 'Kiểm định Mẫu 3D & Kính hiển vi Đo lường (Metrology)',
      icon: <Box className="w-3.5 h-3.5" />,
      accentClass: 'text-teal-300 border-teal-400/50 bg-teal-500/15',
      activeCheck: (s) => s.isSpecimenModalOpen,
      onSelect: () => {
        useLabStore.setState({ isChemicalModalOpen: false, isDesignModalOpen: false });
        openSpecimenModal();
      },
    },
  ];

  const storeSnapshot = {
    activeStationId,
    isChemicalModalOpen,
    isDesignModalOpen,
    isSpecimenModalOpen,
  } as ReturnType<typeof useLabStore.getState>;

  const buttons = (
    <div className="flex items-center gap-0.5 sm:gap-1 font-sans">
      {shortcuts.map((item) => {
        const isActive = item.activeCheck(storeSnapshot);
        return (
          <button
            key={item.id}
            type="button"
            data-testid={`station-pill-${item.id}`}
            onClick={item.onSelect}
            title={item.title}
            aria-label={item.title}
            aria-pressed={isActive}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition-all duration-150 whitespace-nowrap ${
              isActive
                ? `${item.accentClass} shadow-sm`
                : 'border-transparent text-lab-muted hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  if (embedded) {
    return (
      <nav
        aria-label="Truy cập nhanh trạm kỹ thuật (CAD/CAM DIRECT)"
        className="flex items-center"
      >
        {buttons}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Truy cập nhanh trạm kỹ thuật (CAD/CAM DIRECT)"
      className="pointer-events-auto"
    >
      <div className="lab-glass rounded-full px-2 py-1 flex items-center">{buttons}</div>
    </nav>
  );
};
