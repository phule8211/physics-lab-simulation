import React from 'react';
import { Eye, Orbit, User } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { CameraViewMode, useLabStore } from '../../store/useLabStore';

interface CameraModeOption {
  id: CameraViewMode;
  label: string;
  testId: string;
  title: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const CAMERA_MODE_OPTIONS: readonly CameraModeOption[] = [
  {
    id: 'free',
    label: 'Tự do',
    testId: 'camera-mode-free',
    title: 'Camera tự do / Toàn cảnh [Phím V]',
    Icon: Orbit,
  },
  {
    id: 'doraemon_fpv',
    label: '1P',
    testId: 'camera-mode-doraemon-fpv',
    title: 'Doraemon 1P — Góc nhìn thứ nhất (~1.18m) [Phím V]',
    Icon: Eye,
  },
  {
    id: 'doraemon_tpv',
    label: '3P',
    testId: 'camera-mode-doraemon-tpv',
    title: 'Doraemon 3P — Góc nhìn thứ ba toàn thân [Phím V]',
    Icon: User,
  },
];

export interface CameraModeSwitcherProps {
  embedded?: boolean;
}

export function CameraModeSwitcher({ embedded = false }: CameraModeSwitcherProps = {}) {
  const { cameraViewMode, setCameraViewMode, cycleCameraViewMode } = useLabStore(
    useShallow((s) => ({
      cameraViewMode: s.cameraViewMode,
      setCameraViewMode: s.setCameraViewMode,
      cycleCameraViewMode: s.cycleCameraViewMode,
    }))
  );

  return (
    <div
      data-testid="camera-mode-switcher"
      role="group"
      aria-label="Chuyển đổi góc nhìn Camera"
      className={
        embedded
          ? 'inline-flex items-center gap-0.5 pointer-events-auto font-sans'
          : 'lab-pill inline-flex items-center gap-0.5 p-1 rounded-full pointer-events-auto font-sans'
      }
    >
      {CAMERA_MODE_OPTIONS.map(({ id, label, testId, title, Icon }) => {
        const isActive = cameraViewMode === id;
        return (
          <button
            key={id}
            type="button"
            data-testid={testId}
            aria-pressed={isActive}
            aria-label={title}
            title={title}
            onClick={() => setCameraViewMode(id)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition-all duration-150 ${
              isActive
                ? 'bg-lab-accent/20 text-white border-lab-accent/50 shadow-sm'
                : 'text-lab-muted border-transparent hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-lab-accent' : 'text-lab-muted'}`} />
            <span className="whitespace-nowrap">{label}</span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={cycleCameraViewMode}
        title="Bấm phím [V] để xoay vòng góc nhìn Camera"
        aria-label="Xoay vòng chế độ Camera (Phím V)"
        className="hidden sm:inline-flex items-center justify-center w-5 h-5 ml-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] font-mono tabular-nums text-[10px] font-semibold text-lab-muted hover:text-white hover:border-lab-accent/40 transition-colors"
      >
        V
      </button>
    </div>
  );
}
