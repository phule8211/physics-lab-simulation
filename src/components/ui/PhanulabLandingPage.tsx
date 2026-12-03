import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  Gamepad2,
  Orbit,
  Wrench,
  X,
} from 'lucide-react';
import { LabWorkspaceMode, useLabStore } from '../../store/useLabStore';

interface ModeCardSpec {
  id: LabWorkspaceMode;
  title: string;
  ariaTitle: string;
  testId: string;
  chips: readonly [string, string, string];
  icon: React.ComponentType<{ className?: string }>;
  activeBorderClass: string;
  activeIconClass: string;
}

const WORKSPACE_MODES: readonly ModeCardSpec[] = [
  {
    id: 'engineering',
    title: 'Engineering',
    ariaTitle: 'Engineering Direct Mode',
    testId: 'landing-mode-engineering',
    chips: ['CAD/CAM', 'G-Code', 'Mô phỏng'],
    icon: Wrench,
    activeBorderClass: 'border-lab-accent/60 bg-lab-accent/[0.07]',
    activeIconClass: 'bg-lab-accent/20 text-lab-accent border-lab-accent/40',
  },
  {
    id: 'training_sop',
    title: 'SOP Training',
    ariaTitle: 'Training / SOP Mode',
    testId: 'landing-mode-training-sop',
    chips: ['An toàn', 'Chấm điểm', 'Sự cố'],
    icon: BookOpen,
    activeBorderClass: 'border-emerald-400/60 bg-emerald-500/[0.07]',
    activeIconClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  },
  {
    id: 'sandbox',
    title: 'Sandbox 3D',
    ariaTitle: 'Sandbox 3D',
    testId: 'landing-mode-sandbox',
    chips: ['Tự do', 'Doraemon', 'Khám phá'],
    icon: Gamepad2,
    activeBorderClass: 'border-violet-400/60 bg-violet-500/[0.07]',
    activeIconClass: 'bg-violet-500/20 text-violet-300 border-violet-400/40',
  },
];

export function PhanulabLandingPage() {
  const {
    isLandingPageOpen,
    closeLandingPage,
    appMode,
    setAppMode,
    cameraViewMode,
    setCameraViewMode,
  } = useLabStore(
    useShallow((s) => ({
      isLandingPageOpen: s.isLandingPageOpen,
      closeLandingPage: s.closeLandingPage,
      appMode: s.appMode,
      setAppMode: s.setAppMode,
      cameraViewMode: s.cameraViewMode,
      setCameraViewMode: s.setCameraViewMode,
    }))
  );

  if (!isLandingPageOpen) return null;

  const isDoraemonCamera = cameraViewMode !== 'free';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Phanulab — Chọn chế độ khởi động"
      className="fixed inset-0 z-50 h-screen w-screen overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6 bg-lab-bg/92 backdrop-blur-2xl select-none font-sans"
    >
      {/* Top-Right Close Button */}
      <button
        type="button"
        onClick={closeLandingPage}
        className="fixed top-4 right-4 w-9 h-9 rounded-full lab-pill flex items-center justify-center text-lab-muted hover:text-white hover:border-white/20 transition-colors"
        title="Đóng (ESC / X)"
        aria-label="Đóng màn hình khởi động"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Main Centered Single-Screen Stack */}
      <div className="w-full max-w-[840px] flex flex-col items-center gap-7 sm:gap-8">
        {/* Minimalist Header */}
        <header className="text-center flex flex-col items-center gap-2">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.14em] text-white">
            PHANULAB
          </h1>
          <p className="text-xs sm:text-sm text-lab-muted font-normal">
            Xưởng mô phỏng gia công Laser và Hóa ướt 3D
          </p>
        </header>

        {/* 3 Compact Horizontal Mode Cards */}
        <div className="w-full flex flex-col sm:flex-row items-stretch justify-center gap-3.5">
          {WORKSPACE_MODES.map((m) => {
            const Icon = m.icon;
            const selected = appMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={m.testId}
                aria-label={m.ariaTitle}
                aria-pressed={selected}
                onClick={() => setAppMode(m.id)}
                className={`lab-glass w-full sm:max-w-[260px] rounded-2xl p-4 sm:p-5 text-left flex flex-col justify-between gap-4 border transition-all duration-200 hover:-translate-y-[2px] cursor-pointer ${
                  selected
                    ? `${m.activeBorderClass} shadow-lg`
                    : 'border-white/[0.08] hover:border-white/[0.2]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                      selected
                        ? m.activeIconClass
                        : 'bg-white/[0.04] border-white/[0.08] text-lab-muted'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  {selected && (
                    <span className="w-5 h-5 rounded-full bg-white text-lab-bg flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="font-display text-base font-semibold text-white tracking-tight">
                    {m.title}
                  </h2>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {m.chips.map((chip) => (
                    <span
                      key={chip}
                      className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/[0.05] border border-white/[0.08] text-slate-300"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Primary Action CTA + Initial View Pill */}
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            data-testid="landing-enter-btn"
            onClick={closeLandingPage}
            className="px-7 py-3 rounded-full bg-lab-accent hover:bg-cyan-400 text-slate-950 font-display font-semibold text-sm tracking-wide flex items-center gap-2.5 shadow-lg shadow-cyan-950/50 transition-all duration-150 hover:-translate-y-[1px] active:scale-[0.98] cursor-pointer group"
          >
            <span>Vào xưởng thí nghiệm</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>

          {/* Compact Initial Camera Perspective Pill Switch */}
          <div
            data-testid="landing-camera-toggle"
            role="group"
            aria-label="Chọn góc nhìn khởi đầu"
            className="lab-pill rounded-full p-1 inline-flex items-center gap-0.5 text-[11px]"
          >
            <button
              type="button"
              data-testid="landing-cam-free"
              aria-pressed={!isDoraemonCamera}
              onClick={() => setCameraViewMode('free')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-medium transition-colors ${
                !isDoraemonCamera
                  ? 'bg-white/[0.12] text-white'
                  : 'text-lab-muted hover:text-white'
              }`}
            >
              <Orbit className="w-3 h-3" />
              <span>Camera tự do</span>
            </button>
            <button
              type="button"
              data-testid="landing-cam-doraemon"
              aria-pressed={isDoraemonCamera}
              onClick={() => setCameraViewMode('doraemon_fpv')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-medium transition-colors ${
                isDoraemonCamera
                  ? 'bg-lab-accent/25 text-white border border-lab-accent/40'
                  : 'text-lab-muted hover:text-white'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Doraemon</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
