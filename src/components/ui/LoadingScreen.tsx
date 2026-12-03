import React, { useEffect, useState } from 'react';
import { useProgress } from '@react-three/drei';

export function LoadingScreen() {
  const { active, progress } = useProgress();
  const [visible, setVisible] = useState(true);
  const [fakeProgress, setFakeProgress] = useState(0);

  // Smooth progress ramp combined with real R3F asset progress
  useEffect(() => {
    const timer = setInterval(() => {
      setFakeProgress((prev) => {
        const target = Math.max(prev, Math.round(progress));
        if (prev < 90) return prev + Math.floor(Math.random() * 8) + 4;
        if (progress >= 100) return 100;
        return target;
      });
    }, 120);

    return () => clearInterval(timer);
  }, [progress]);

  // Dismiss smoothly once assets finish loading
  useEffect(() => {
    if ((progress >= 100 || fakeProgress >= 100) && !active) {
      const dismissTimer = setTimeout(() => {
        setVisible(false);
      }, 450);
      return () => clearTimeout(dismissTimer);
    }
  }, [active, progress, fakeProgress]);

  // Auto-dismiss fallback so slow environments never stall
  useEffect(() => {
    const forceDismissTimer = setTimeout(() => {
      setVisible(false);
    }, 2200);
    return () => clearTimeout(forceDismissTimer);
  }, []);

  if (!visible) return null;

  const currentPercent = Math.min(100, Math.max(fakeProgress, Math.round(progress)));
  const statusLabel = currentPercent >= 100 ? 'Sẵn sàng vận hành' : 'Đang nạp phòng lab';

  return (
    <div
      role="progressbar"
      aria-label="Khởi tạo phòng thí nghiệm 3D"
      aria-valuenow={currentPercent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-lab-bg text-slate-100 select-none px-6 font-sans"
    >
      <div className="w-full max-w-xs flex flex-col items-center gap-4">
        {/* Minimal Brand Label */}
        <span className="font-display text-xs font-semibold tracking-[0.24em] text-lab-muted uppercase">
          PHANULAB
        </span>

        {/* Thin 2.5px Progress Bar */}
        <div className="w-full h-[2.5px] rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full bg-lab-accent rounded-full transition-all duration-200 ease-out"
            style={{ width: `${Math.max(8, currentPercent)}%` }}
          />
        </div>

        {/* Short Status (3-4 words) + Monospace Percentage */}
        <div className="w-full flex items-center justify-between text-xs">
          <span className="text-lab-muted">{statusLabel}</span>
          <span className="font-mono tabular-nums font-medium text-white">
            {currentPercent}%
          </span>
        </div>

        {/* Quiet instant skip button */}
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="mt-2 text-[11px] text-lab-muted hover:text-white transition-colors"
          aria-label="Bỏ qua màn hình tải"
        >
          Bỏ qua
        </button>
      </div>
    </div>
  );
}
