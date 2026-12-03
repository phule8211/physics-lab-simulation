import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Flame,
  Gamepad2,
  Gauge,
  Settings,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { GraphicsQuality, LabWorkspaceMode, TargetFps } from '../../types/lab';
import { livePerformanceMetrics } from '../3d/PerformanceTracker';
import { LabModalShell, MetricTile } from './primitives/LabUI';

export function SettingsModal() {
  const isSettingsModalOpen = useLabStore((s) => s.isSettingsModalOpen);
  const closeSettingsModal = useLabStore((s) => s.closeSettingsModal);
  const appMode = useLabStore((s) => s.appMode);
  const setAppMode = useLabStore((s) => s.setAppMode);
  const graphicsQuality = useLabStore((s) => s.graphicsQuality);
  const setGraphicsQuality = useLabStore((s) => s.setGraphicsQuality);
  const targetFps = useLabStore((s) => s.targetFps);
  const setTargetFps = useLabStore((s) => s.setTargetFps);

  const [metrics, setMetrics] = useState({ ...livePerformanceMetrics });

  useEffect(() => {
    if (!isSettingsModalOpen) return;
    const interval = setInterval(() => setMetrics({ ...livePerformanceMetrics }), 400);
    return () => clearInterval(interval);
  }, [isSettingsModalOpen]);

  const MODES: { id: LabWorkspaceMode; name: string; tag: string; icon: React.ComponentType<{ className?: string }>; color: string }[] = [
    { id: 'engineering', name: 'Engineering', tag: 'Orbit CAD', icon: Wrench, color: 'text-cyan-300' },
    { id: 'training_sop', name: 'SOP', tag: 'Chấm điểm', icon: BookOpen, color: 'text-emerald-300' },
    { id: 'sandbox', name: 'Sandbox 3D', tag: 'Doraemon', icon: Gamepad2, color: 'text-violet-300' },
  ];

  const QUALITIES: { id: GraphicsQuality; name: string; tag: string; icon: React.ComponentType<{ className?: string }>; color: string }[] = [
    { id: 'LOW', name: 'Low', tag: 'DPR 1.0 · Nhẹ', icon: Zap, color: 'text-emerald-300' },
    { id: 'MEDIUM', name: 'Medium', tag: 'Cân bằng', icon: Gauge, color: 'text-sky-300' },
    { id: 'HIGH', name: 'High', tag: 'N8AO · Bloom', icon: Sparkles, color: 'text-violet-300' },
  ];

  const FPS_OPTS: { id: TargetFps; title: string; tag: string; icon: React.ComponentType<{ className?: string }>; color: string }[] = [
    { id: 30, title: '30 FPS', tag: 'Tiết kiệm pin', icon: Zap, color: 'text-amber-300' },
    { id: 60, title: '60 FPS', tag: 'Mượt tiêu chuẩn', icon: Flame, color: 'text-emerald-300' },
  ];

  return (
    <LabModalShell
      isOpen={isSettingsModalOpen}
      onClose={closeSettingsModal}
      title="Cài Đặt Hệ Thống"
      icon={<Settings className="w-4 h-4 text-lab-accent" />}
      maxWidthClass="max-w-2xl"
      heightClass="max-h-[90vh]"
      footer={
        <>
          <span className="font-mono text-[11px] text-lab-muted flex items-center gap-1.5 truncate">
            <ShieldCheck className="w-3.5 h-3.5 text-lab-accent shrink-0" />
            <span className="truncate">{metrics.gpuName || 'WebGL 2.0'}</span>
          </span>
          <button
            type="button"
            onClick={closeSettingsModal}
            className="px-4 py-1.5 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold transition-colors"
          >
            Áp dụng
          </button>
        </>
      }
    >
      <div className="p-4 sm:p-5 flex flex-col gap-4">
        {/* Workspace Mode */}
        <div className="flex flex-col gap-2">
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Chế độ làm việc
          </span>
          <div className="grid grid-cols-3 gap-2">
            {MODES.map((m) => {
              const Icon = m.icon;
              const active = appMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAppMode(m.id)}
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 ${
                    active ? 'bg-lab-accent/15 border-lab-accent/55' : 'lab-glass-subtle hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Icon className={`w-4 h-4 ${m.color}`} />
                    {active && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-xs font-semibold text-white">{m.name}</div>
                  <div className="text-[10px] font-mono text-lab-muted">{m.tag}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Graphics Quality & Target FPS 2-Column Clean Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
              Đồ họa 3D
            </span>
            <div className="flex flex-col gap-1.5">
              {QUALITIES.map((q) => {
                const Icon = q.icon;
                const active = graphicsQuality === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setGraphicsQuality(q.id)}
                    className={`px-3 py-2 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                      active ? 'bg-lab-accent/15 border-lab-accent/55 text-white' : 'lab-glass-subtle text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Icon className={`w-3.5 h-3.5 ${q.color}`} />
                      <span>{q.name}</span>
                    </span>
                    <span className="font-mono text-[10px] text-lab-muted">{q.tag}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
              Tốc độ khung hình
            </span>
            <div className="flex flex-col gap-1.5">
              {FPS_OPTS.map((f) => {
                const Icon = f.icon;
                const active = targetFps === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTargetFps(f.id)}
                    className={`px-3 py-2.5 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                      active ? 'bg-emerald-500/15 border-emerald-400/50 text-white' : 'lab-glass-subtle text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-mono font-semibold">
                      <Icon className={`w-4 h-4 ${f.color}`} />
                      <span>{f.title}</span>
                    </span>
                    <span className="text-[10px] font-mono text-lab-muted">{f.tag}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Hardware Telemetry */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <MetricTile label="FPS" value={metrics.fps || targetFps} valueClassName="text-emerald-400" />
          <MetricTile label="Render" value={metrics.frameTimeMs} unit="ms" />
          <MetricTile label="Draw Calls" value={metrics.drawCalls} valueClassName="text-cyan-300" />
          <MetricTile label="DPI" value={`${metrics.dpr}×`} valueClassName="text-violet-300" />
        </div>
      </div>
    </LabModalShell>
  );
}
