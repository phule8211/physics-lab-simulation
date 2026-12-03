import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Atom,
  CheckCircle2,
  Cog,
  Cpu,
  Crosshair,
  FileCode2,
  Flame,
  Grid3X3,
  Heart,
  LayoutGrid,
  Maximize2,
  PenTool,
  Scan,
  Scissors,
  Star,
  Trash2,
  Type,
  Undo2,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import {
  PRESET_DESIGNS,
  Point2D,
  computeBoundingBox,
} from '../../data/vectorDesigns';
import { CadCamStudioTab } from './CadCamStudioTab';
import { LabModalShell, SegmentedTabs } from './primitives/LabUI';

type DesignTab = 'PRESETS' | 'TEXT' | 'DRAW' | 'CAD_CAM';

export function VectorDesignModal({ previewOpen = false }: { previewOpen?: boolean } = {}) {
  const {
    isDesignModalOpen,
    closeDesignModal,
    currentDesignId,
    selectPresetDesign,
    setCustomToolpaths,
    setCustomTextDesign,
    startCuttingJob,
    activeStationId,
    selectedMaterial,
    currentToolpaths,
    isFraming,
    startFraming,
    stopFraming,
    autoFitCurrentDesign,
    scaleCurrentDesign,
    nudgeCurrentDesign,
    processMode,
    setProcessMode,
  } = useLabStore();

  const [activeTab, setActiveTab] = useState<DesignTab>('PRESETS');
  const [customText, setCustomText] = useState('PHYSICS LAB');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokes, setStrokes] = useState<Point2D[][]>([]);
  const [currentStroke, setCurrentStroke] = useState<Point2D[]>([]);

  const bbox = useMemo(() => computeBoundingBox(currentToolpaths), [currentToolpaths]);
  const isOutOfBounds = bbox.isOutOfBounds;

  const iconMap: Record<string, React.ReactNode> = {
    Cog: <Cog className="w-4 h-4 text-amber-400" />,
    Atom: <Atom className="w-4 h-4 text-cyan-400" />,
    Cpu: <Cpu className="w-4 h-4 text-emerald-400" />,
    Star: <Star className="w-4 h-4 text-yellow-400" />,
    Heart: <Heart className="w-4 h-4 text-rose-400" />,
  };

  const getCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>): Point2D => {
    const canvas = canvasRef.current;
    if (!canvas) return [0, 0];
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    return [Math.max(-0.95, Math.min(0.95, x)), Math.max(-0.95, Math.min(0.95, y))];
  };

  const getTouchPoint = (touch: React.Touch): Point2D => {
    const canvas = canvasRef.current;
    if (!canvas) return [0, 0];
    const rect = canvas.getBoundingClientRect();
    const x = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -(((touch.clientY - rect.top) / rect.height) * 2 - 1);
    return [Math.max(-0.95, Math.min(0.95, x)), Math.max(-0.95, Math.min(0.95, y))];
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    setCurrentStroke([getCanvasPoint(e)]);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pt = getCanvasPoint(e);
    const last = currentStroke[currentStroke.length - 1];
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.02) {
      setCurrentStroke((prev) => [...prev, pt]);
    }
  };

  const handleMouseUp = () => {
    if (isDrawing && currentStroke.length > 1) {
      setStrokes((prev) => [...prev, currentStroke]);
    }
    setIsDrawing(false);
    setCurrentStroke([]);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 0) return;
    setIsDrawing(true);
    setCurrentStroke([getTouchPoint(e.touches[0])]);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || e.touches.length === 0) return;
    const pt = getTouchPoint(e.touches[0]);
    const last = currentStroke[currentStroke.length - 1];
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.02) {
      setCurrentStroke((prev) => [...prev, pt]);
    }
  };

  const handleTouchEnd = () => {
    if (isDrawing && currentStroke.length > 1) {
      setStrokes((prev) => [...prev, currentStroke]);
    }
    setIsDrawing(false);
    setCurrentStroke([]);
  };

  useEffect(() => {
    if (!isDesignModalOpen || activeTab !== 'DRAW') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const toPx = ([x, y]: Point2D): [number, number] => [((x + 1) / 2) * w, ((1 - y) / 2) * h];

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    const [p1x, p1y] = toPx([-0.82, 0.72]);
    const [p2x, p2y] = toPx([0.82, -0.72]);
    const plateW = p2x - p1x;
    const plateH = p2y - p1y;

    ctx.fillStyle = '#0d1424';
    ctx.fillRect(p1x, p1y, plateW, plateH);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(p1x, p1y, plateW, plateH);

    ctx.strokeStyle = '#152036';
    ctx.lineWidth = 1;
    for (let x = p1x; x < p2x; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, p1y);
      ctx.lineTo(x, p2y);
      ctx.stroke();
    }
    for (let y = p1y; y < p2y; y += 24) {
      ctx.beginPath();
      ctx.moveTo(p1x, y);
      ctx.lineTo(p2x, y);
      ctx.stroke();
    }

    const [safe1x, safe1y] = toPx([-0.76, 0.66]);
    const [safe2x, safe2y] = toPx([0.76, -0.66]);
    ctx.strokeStyle = '#0284c7';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(safe1x, safe1y, safe2x - safe1x, safe2y - safe1y);
    ctx.setLineDash([]);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2, p1y);
    ctx.lineTo(w / 2, p2y);
    ctx.moveTo(p1x, h / 2);
    ctx.lineTo(p2x, h / 2);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const allStrokes = [...strokes, ...(currentStroke.length ? [currentStroke] : [])];
    allStrokes.forEach((stroke) => {
      if (!stroke.length) return;
      ctx.strokeStyle = '#22b8cf';
      ctx.beginPath();
      const [startX, startY] = toPx(stroke[0]);
      ctx.moveTo(startX, startY);
      for (let i = 1; i < stroke.length; i++) {
        const [px, py] = toPx(stroke[i]);
        ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(startX, startY, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    if (allStrokes.length > 0) {
      const strokeBbox = computeBoundingBox(allStrokes);
      const [b1x, b1y] = toPx([strokeBbox.minX, strokeBbox.maxY]);
      const [b2x, b2y] = toPx([strokeBbox.maxX, strokeBbox.minY]);
      const hasSpill = strokeBbox.isOutOfBounds;
      ctx.strokeStyle = hasSpill ? '#ef4444' : '#10b981';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(b1x, b1y, b2x - b1x, b2y - b1y);
      ctx.setLineDash([]);

      const mmW = Math.round(strokeBbox.width * 100);
      const mmH = Math.round(strokeBbox.height * 100);
      ctx.fillStyle = hasSpill ? '#f87171' : '#34d399';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(`${mmW} × ${mmH} mm`, b1x, Math.max(14, b1y - 4));
    }
  }, [activeTab, strokes, currentStroke, isDesignModalOpen]);

  const handleApplyDrawing = () => {
    if (!strokes.length) return;
    setCustomToolpaths(strokes, `Freehand (${strokes.length} nét)`);
    closeDesignModal();
  };

  const handleApplyText = () => {
    if (!customText.trim()) return;
    setCustomTextDesign(customText.trim());
    closeDesignModal();
  };

  const mmWidth = Math.round(bbox.width * 100);
  const mmHeight = Math.round(bbox.height * 100);

  const tabs: ReadonlyArray<{ id: DesignTab; label: string; icon: React.ReactNode }> = [
    { id: 'PRESETS', label: 'Mẫu', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'TEXT', label: 'Chữ', icon: <Type className="w-3.5 h-3.5" /> },
    { id: 'DRAW', label: 'Vẽ', icon: <PenTool className="w-3.5 h-3.5" /> },
    { id: 'CAD_CAM', label: 'CAD/CAM', icon: <FileCode2 className="w-3.5 h-3.5" /> },
  ];

  const modeToggle = (
    <div className="p-0.5 rounded-xl bg-white/[0.04] border border-white/[0.08] inline-flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => setProcessMode('CUT')}
        className={`px-2.5 py-1 rounded-[10px] text-[11px] font-medium flex items-center gap-1 transition-colors ${
          processMode === 'CUT'
            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
            : 'text-slate-400 hover:text-white border border-transparent'
        }`}
      >
        <Scissors className="w-3 h-3 text-amber-400" />
        <span>Cắt</span>
      </button>
      <button
        type="button"
        onClick={() => setProcessMode('ENGRAVE')}
        className={`px-2.5 py-1 rounded-[10px] text-[11px] font-medium flex items-center gap-1 transition-colors ${
          processMode === 'ENGRAVE'
            ? 'bg-lab-accent/20 text-cyan-200 border border-lab-accent/40'
            : 'text-slate-400 hover:text-white border border-transparent'
        }`}
      >
        <Flame className="w-3 h-3 text-lab-accent" />
        <span>Khắc</span>
      </button>
    </div>
  );

  return (
    <LabModalShell
      isOpen={previewOpen || isDesignModalOpen}
      onClose={closeDesignModal}
      title="CAD & Vector Studio"
      icon={<PenTool className="w-4 h-4" />}
      headerCenter={<SegmentedTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />}
      headerRight={modeToggle}
      maxWidthClass="max-w-5xl"
      heightClass="h-[88vh] max-h-[820px]"
      bodyClassName="flex-1 min-h-0 flex flex-col overflow-hidden"
      footer={
        <>
          <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-slate-400">
            <span className="text-white font-semibold">{activeStationId || 'CO2_LASER'}</span>
            <span>·</span>
            <span className="text-lab-accent">{selectedMaterial}</span>
            <span>·</span>
            <span className={processMode === 'CUT' ? 'text-amber-300' : 'text-cyan-300'}>
              {processMode === 'CUT' ? 'Cắt xuyên' : 'Khắc mặt'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => useLabStore.getState().setTestGridModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-cyan-200 font-medium flex items-center gap-1.5 transition-colors"
            >
              <Grid3X3 className="w-3.5 h-3.5 text-lab-accent" />
              <span>Test Grid</span>
            </button>
            <button
              type="button"
              onClick={() => {
                closeDesignModal();
                startCuttingJob();
              }}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/50 text-white font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>{processMode === 'CUT' ? 'Cắt ngay [C]' : 'Khắc ngay [C]'}</span>
            </button>
          </div>
        </>
      }
    >
      {/* Compact Transform & Bounds Ribbon */}
      <div className="px-4 py-2 border-b border-white/[0.06] bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span className="font-semibold text-white">
            {mmWidth} × {mmHeight} mm
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              isOutOfBounds
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
            }`}
          >
            {isOutOfBounds ? (
              <>
                <AlertTriangle className="w-3 h-3" /> Tràn phôi
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3 h-3" /> Hợp lệ
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={autoFitCurrentDesign}
            title="Tự động thu phóng vừa phôi"
            className="px-2.5 py-1 rounded-lg bg-lab-accent/15 hover:bg-lab-accent/25 border border-lab-accent/35 text-cyan-200 text-[11px] font-medium flex items-center gap-1 transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Auto-Fit</span>
          </button>

          <div className="flex items-center rounded-lg bg-white/[0.04] border border-white/[0.08] overflow-hidden">
            <button
              type="button"
              onClick={() => scaleCurrentDesign(0.9)}
              className="px-2 py-1 hover:bg-white/[0.08] text-slate-300 hover:text-white"
              title="Thu nhỏ 10%"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-px h-4 bg-white/[0.08]" />
            <button
              type="button"
              onClick={() => scaleCurrentDesign(1.1)}
              className="px-2 py-1 hover:bg-white/[0.08] text-slate-300 hover:text-white"
              title="Phóng to 10%"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-0.5 bg-white/[0.04] border border-white/[0.08] rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => nudgeCurrentDesign(-0.06, 0)}
              className="p-1 hover:bg-white/[0.08] rounded text-slate-300 hover:text-white"
              title="Trái"
            >
              <ArrowLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => nudgeCurrentDesign(0, 0.06)}
              className="p-1 hover:bg-white/[0.08] rounded text-slate-300 hover:text-white"
              title="Lên"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => nudgeCurrentDesign(0, -0.06)}
              className="p-1 hover:bg-white/[0.08] rounded text-slate-300 hover:text-white"
              title="Xuống"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => nudgeCurrentDesign(0.06, 0)}
              className="p-1 hover:bg-white/[0.08] rounded text-slate-300 hover:text-white"
              title="Phải"
            >
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => nudgeCurrentDesign(-bbox.centerX, -bbox.centerY)}
            title="Căn về gốc (0,0)"
            className="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 text-[11px] font-mono flex items-center gap-1 transition-colors"
          >
            <Crosshair className="w-3 h-3 text-lab-accent" />
            <span>(0,0)</span>
          </button>

          <button
            type="button"
            onClick={() => (isFraming ? stopFraming() : startFraming())}
            title="Quét thử khung viền [F]"
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border flex items-center gap-1 transition-colors ${
              isFraming
                ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 animate-pulse'
                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-cyan-200'
            }`}
          >
            <Scan className="w-3 h-3 text-lab-accent" />
            <span>{isFraming ? 'Dừng' : 'Frame [F]'}</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
        {activeTab === 'PRESETS' && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PRESET_DESIGNS.map((item) => {
              const isSelected = currentDesignId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectPresetDesign(item.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'bg-lab-accent/15 border-lab-accent/60 shadow-lg'
                      : 'lab-glass-subtle hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center">
                      {iconMap[item.iconName] || <Cog className="w-4 h-4 text-cyan-400" />}
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.05] text-slate-300 border border-white/[0.08]">
                      {item.category}
                    </span>
                  </div>

                  <div>
                    <div className="font-display text-sm font-semibold text-white">{item.name}</div>
                    <div className="font-mono tabular-nums text-[11px] text-lab-muted mt-1 flex items-center justify-between">
                      <span>
                        {item.paths.length} nét · ~{item.estimatedTimeSec}s
                      </span>
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-lab-accent" />}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {activeTab === 'TEXT' && (
          <div className="max-w-2xl mx-auto flex flex-col gap-4 py-2">
            <div className="lab-glass-subtle rounded-2xl p-4 flex items-center gap-2">
              <input
                type="text"
                maxLength={20}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="VD: PHANULAB"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-lab-bg/80 border border-white/[0.1] text-white font-mono text-sm uppercase tracking-wider focus:outline-none focus:border-lab-accent"
              />
              <button
                type="button"
                onClick={handleApplyText}
                className="px-4 py-2.5 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Nạp chữ</span>
              </button>
            </div>

            <div className="rounded-2xl bg-lab-bg/80 border border-white/[0.08] min-h-[220px] flex flex-col items-center justify-center relative overflow-hidden p-6">
              <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#22b8cf_1px,transparent_1px)] [background-size:16px_16px]" />
              <div className="relative text-3xl sm:text-4xl font-mono font-bold text-lab-accent tracking-widest">
                {customText.toUpperCase() || '—'}
              </div>
              <span className="relative font-mono tabular-nums text-[11px] text-lab-muted mt-3">
                {customText.length}/20 ký tự
              </span>
            </div>
          </div>
        )}

        {activeTab === 'DRAW' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-9 flex justify-center">
              <div className="relative w-full rounded-2xl overflow-hidden border border-white/[0.1] bg-lab-bg cursor-crosshair">
                <canvas
                  ref={canvasRef}
                  width={560}
                  height={360}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onTouchCancel={handleTouchEnd}
                  className="block w-full h-auto touch-none"
                />
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full lab-pill text-[10px] font-mono tabular-nums text-slate-300">
                  160 × 100 mm
                </span>
                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full lab-pill text-[10px] font-mono tabular-nums text-cyan-300">
                  {strokes.length} nét
                </span>
              </div>
            </div>

            <div className="lg:col-span-3 flex flex-row lg:flex-col gap-2">
              <button
                type="button"
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                disabled={!strokes.length}
                className="flex-1 py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-40 text-slate-200 font-medium text-xs flex items-center justify-center gap-1.5 border border-white/[0.08] transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Hoàn tác</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStrokes([]);
                  setCurrentStroke([]);
                }}
                disabled={!strokes.length}
                className="flex-1 py-2.5 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 text-rose-300 font-medium text-xs flex items-center justify-center gap-1.5 border border-rose-500/30 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa</span>
              </button>
              <button
                type="button"
                onClick={handleApplyDrawing}
                disabled={!strokes.length}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-emerald-400/50 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Nạp bản vẽ</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'CAD_CAM' && <CadCamStudioTab onLoadedToMachine={closeDesignModal} />}
      </div>
    </LabModalShell>
  );
}
