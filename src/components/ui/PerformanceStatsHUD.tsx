import React, { useEffect, useState } from 'react';
import { Activity, Cpu, Gauge, Layers, X, Zap } from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { livePerformanceMetrics } from '../3d/PerformanceTracker';

export function PerformanceStatsHUD({ forceVisible = false }: { forceVisible?: boolean } = {}) {
  const isStatsVisible = useLabStore((state) => state.isStatsVisible);
  const toggleStats = useLabStore((state) => state.toggleStats);
  const graphicsQuality = useLabStore((state) => state.graphicsQuality);
  const setGraphicsQuality = useLabStore((state) => state.setGraphicsQuality);
  const targetFps = useLabStore((state) => state.targetFps);
  const setTargetFps = useLabStore((state) => state.setTargetFps);

  const [metrics, setMetrics] = useState({ ...livePerformanceMetrics });

  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics({ ...livePerformanceMetrics });
    }, isStatsVisible ? 400 : 800);

    return () => clearInterval(interval);
  }, [isStatsVisible]);

  const fpsVal = metrics.fps || 60;
  const fpsTextColor =
    fpsVal >= 55 ? 'text-emerald-400' : fpsVal >= 40 ? 'text-amber-400' : 'text-rose-400';

  if (!isStatsVisible && !forceVisible) {
    return (
      <button
        type="button"
        onClick={toggleStats}
        data-testid="perf-mini-badge"
        title="Nhấn hoặc bấm [P] để mở chi tiết WebGL & Telemetry"
        aria-label={`Hiệu năng hiện tại ${fpsVal} FPS — nhấn để mở chi tiết`}
        className={`pointer-events-auto fixed top-[4.1rem] right-3 sm:right-4 z-30 lab-pill px-2.5 py-1 rounded-full font-mono tabular-nums text-[11px] font-medium flex items-center gap-1.5 hover:border-lab-accent/40 transition-colors ${fpsTextColor}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-current" />
        <span>{fpsVal} FPS</span>
      </button>
    );
  }

  const drawCallsOk = metrics.drawCalls <= 120;

  return (
    <aside
      aria-label="Bảng theo dõi hiệu năng WebGL thời gian thực"
      className="pointer-events-auto fixed top-[4.1rem] right-3 sm:right-4 z-40 w-72 lab-glass rounded-2xl p-3.5 text-slate-100 select-none font-sans"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-lab-accent/15 border border-lab-accent/30 flex items-center justify-center text-lab-accent">
            <Activity className="w-3.5 h-3.5" />
          </div>
          <div>
            <h3 className="font-display text-xs font-semibold text-white tracking-tight">
              WebGL Telemetry
            </h3>
            <span className="text-[10px] font-mono text-lab-muted">{metrics.dpr}x DPR</span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleStats}
          className="p-1 rounded-lg hover:bg-white/[0.06] text-lab-muted hover:text-white transition-colors"
          aria-label="Thu gọn bảng hiệu năng (Phím P)"
          title="Thu gọn (P)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-2 gap-2 mt-3">
        <div className="p-2 rounded-xl lab-glass-subtle flex flex-col items-center justify-center">
          <div className={`flex items-center gap-1 text-[10px] font-mono uppercase ${fpsTextColor}`}>
            <Gauge className="w-3 h-3" />
            <span>FPS</span>
          </div>
          <span className={`text-xl font-semibold font-mono tabular-nums mt-0.5 ${fpsTextColor}`}>
            {fpsVal}
          </span>
          <span className="text-[9px] font-mono tabular-nums text-lab-muted">
            {metrics.frameTimeMs} ms
          </span>
        </div>

        <div className="p-2 rounded-xl lab-glass-subtle flex flex-col items-center justify-center">
          <div
            className={`flex items-center gap-1 text-[10px] font-mono uppercase ${
              drawCallsOk ? 'text-lab-accent' : 'text-amber-400'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>Draws</span>
          </div>
          <span
            className={`text-xl font-semibold font-mono tabular-nums mt-0.5 ${
              drawCallsOk ? 'text-white' : 'text-amber-400'
            }`}
          >
            {metrics.drawCalls}
          </span>
          <span className="text-[9px] font-mono tabular-nums text-lab-muted">≤ 100 mục tiêu</span>
        </div>
      </div>

      {/* Compact Secondary Rows */}
      <div className="mt-2.5 space-y-1 text-[11px] font-mono tabular-nums">
        <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-white/[0.03]">
          <span className="text-lab-muted font-sans">Triangles</span>
          <span className="text-slate-100">{(metrics.triangles || 0).toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-white/[0.03]">
          <span className="text-lab-muted font-sans">Geo / Tex</span>
          <span className="text-slate-100">
            {metrics.geometries} / {metrics.textures}
          </span>
        </div>
        <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-white/[0.03]">
          <span className="text-lab-muted font-sans">Worker Compute:</span>
          <span
            className="text-emerald-400 truncate max-w-[140px]"
            title={metrics.workerLastTaskLabel}
          >
            {metrics.workerJobsCompleted > 0
              ? `${metrics.workerLastDurationMs.toFixed(1)} ms (${metrics.workerLastTaskLabel})`
              : 'Idle'}
          </span>
        </div>
      </div>

      {/* Graphics Quality & FPS Cap */}
      <div className="mt-2.5 pt-2.5 border-t border-white/[0.08] space-y-1.5 text-[10px] font-mono">
        <div className="flex items-center justify-between gap-1">
          <span className="text-lab-muted flex items-center gap-1 font-sans">
            <Zap className="w-3 h-3 text-amber-400" /> Đồ họa
          </span>
          <div className="flex items-center gap-1">
            {(['LOW', 'MEDIUM', 'HIGH'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setGraphicsQuality(q)}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  graphicsQuality === q
                    ? 'bg-lab-accent/25 text-white border border-lab-accent/50'
                    : 'text-lab-muted hover:text-white bg-white/[0.04]'
                }`}
              >
                {q === 'LOW' ? 'Thấp' : q === 'MEDIUM' ? 'Vừa' : 'Cao'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-1">
          <span className="text-lab-muted flex items-center gap-1 font-sans">
            <Cpu className="w-3 h-3 text-lab-accent" /> Khóa FPS
          </span>
          <div className="flex items-center gap-1 tabular-nums">
            {([30, 60] as const).map((cap) => (
              <button
                key={cap}
                type="button"
                onClick={() => setTargetFps(cap)}
                className={`px-2.5 py-0.5 rounded-md transition-colors ${
                  targetFps === cap
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/50'
                    : 'text-lab-muted hover:text-white bg-white/[0.04]'
                }`}
              >
                {cap}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
