import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore } from '../../store/useLabStore';
import { PHYSICS_DATA } from '../../data/physicsData';
import { STATIONS } from '../../data/labConfig';
import { InfoTab, MachineId } from '../../types/lab';
import { MaterialType, resolveMaterialItem, getAllMaterialItems } from '../../data/materialsConfig';
import { SpectrumVisualizer } from './SpectrumVisualizer';
import { AbsorptionCurvesChart } from './AbsorptionCurvesChart';
import {
  X,
  Zap,
  Layers,
  Sliders,
  ShieldAlert,
  Play,
  Pause,
  Atom,
  CheckCircle2,
  AlertTriangle,
  Info,
  Bookmark,
  DoorOpen,
  DoorClosed,
  Square,
  Sparkles,
  Scan,
  Eye,
  ChevronRight,
  BookOpen,
  PanelRightClose,
} from 'lucide-react';
import { LabAccordionItem, SegmentedTabs } from './primitives/LabUI';

function formatFormula(raw: string) {
  if (!raw) return '';
  return raw
    .replace(/\\rightarrow/g, '→')
    .replace(/\\xrightarrow\{([^\}]+)\}/g, ' ──[$1]──> ')
    .replace(/\\nu/g, 'ν')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu\s*m/g, 'µm')
    .replace(/\\mum/g, 'µm')
    .replace(/\\mu/g, 'µ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\epsilon/g, 'ε')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\propto/g, '∝')
    .replace(/\\approx/g, '≈')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\cos/g, 'cos')
    .replace(/\\circ/g, '°')
    .replace(/\\quad/g, '   ')
    .replace(/\\,/g, ' ')
    .replace(/\\text\{([^\}]+)\}/g, '$1')
    .replace(/\\frac\{([^\}]+)\}\{([^\}]+)\}/g, '($1) / ($2)')
    .replace(/_2/g, '₂')
    .replace(/_0/g, '₀')
    .replace(/_1/g, '₁')
    .replace(/_3/g, '₃')
    .replace(/00\^01/g, '00⁰1')
    .replace(/10\^00/g, '10⁰0')
    .replace(/00\^00/g, '00⁰0')
    .replace(/\^4/g, '⁴')
    .replace(/\^2/g, '²')
    .replace(/\^0/g, '⁰')
    .replace(/\^1/g, '¹')
    .replace(/\^3/g, '³')
    .replace(/\^\{-8\}/g, '⁻⁸')
    .replace(/\^\{-1\}/g, '⁻¹')
    .replace(/\^-1/g, '⁻¹')
    .replace(/\^\*/g, '*')
    .replace(/CO_2/g, 'CO₂')
    .replace(/N_2/g, 'N₂')
    .replace(/e\^-/g, 'e⁻')
    .replace(/\\/g, '')
    .replace(/\$/g, '');
}

function formatPhysicsText(text: string) {
  if (!text) return '';
  return text
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu\s*m/g, 'µm')
    .replace(/\\mum/g, 'µm')
    .replace(/\\mu/g, 'µ')
    .replace(/\\nu/g, 'ν')
    .replace(/\\rightarrow/g, '→')
    .replace(/00\^01/g, '00⁰1')
    .replace(/10\^00/g, '10⁰0')
    .replace(/00\^00/g, '00⁰0')
    .replace(/\bCO2\b/g, 'CO₂')
    .replace(/\bN2\b/g, 'N₂')
    .replace(/cm\^-1/g, 'cm⁻¹')
    .replace(/T\^4/g, 'T⁴')
    .replace(/h\*nu/g, 'h·ν')
    .replace(/\\cdot/g, '·')
    .replace(/\$([^\$]+)\$/g, '$1')
    .replace(/\\/g, '')
    .replace(/\$/g, '');
}

function renderFractionFormula(raw: string): React.ReactNode {
  const formatted = formatFormula(raw);
  const fractionRegex = /(\([^)]+\)|[a-zA-Z0-9₀-₉_λh·q|]+)\s*\/\s*(\([^)]+\)|[a-zA-Z0-9₀-₉_λr²t⁴]+)/g;

  if (!fractionRegex.test(formatted)) {
    return <span className="font-semibold tracking-wide text-cyan-300">{formatted}</span>;
  }

  fractionRegex.lastIndex = 0;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = fractionRegex.exec(formatted)) !== null) {
    if (match.index > lastIdx) {
      parts.push(
        <span key={`text-${keyIdx++}`}>
          {formatted.substring(lastIdx, match.index)}
        </span>
      );
    }

    const num = match[1].replace(/^\((.*)\)$/, '$1').trim();
    const den = match[2].replace(/^\((.*)\)$/, '$1').trim();

    if (/^\d+\/\d+$/.test(match[0])) {
      parts.push(
        <span
          key={`frac-pill-${keyIdx++}`}
          className="inline-flex items-center px-1.5 py-0.5 mx-1 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold text-xs"
        >
          {match[0]}
        </span>
      );
    } else {
      parts.push(
        <span
          key={`frac-vert-${keyIdx++}`}
          className="inline-flex flex-col text-center align-middle mx-1.5 font-mono"
        >
          <span className="border-b border-cyan-400/50 pb-0.5 text-xs text-amber-200 font-bold px-1">
            {num}
          </span>
          <span className="pt-0.5 text-xs text-cyan-200 font-bold px-1">
            {den}
          </span>
        </span>
      );
    }

    lastIdx = fractionRegex.lastIndex;
  }

  if (lastIdx < formatted.length) {
    parts.push(
      <span key={`text-${keyIdx++}`}>
        {formatted.substring(lastIdx)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center flex-wrap gap-0.5 text-cyan-300 font-semibold">
      {parts}
    </span>
  );
}

export function KnowledgePanel({
  previewStationId = null,
}: { previewStationId?: MachineId | null } = {}) {
  const {
    activeStationId,
    activeTab,
    setActiveTab,
    exitInspection,
    isMachineRunning,
    toggleMachineRunning,
    isLidOpen,
    toggleLid,
    selectedMaterial,
    customMaterials,
    setSelectedMaterial,
    setMaterialManagerOpen,
    isCuttingJob,
    cutProgress,
    startCuttingJob,
    stopCuttingJob,
    isXRayMode,
    toggleXRayMode,
    hoveredComponentId,
    setHoveredComponentId,
    isKnowledgePanelCollapsed,
    setKnowledgePanelCollapsed,
  } = useLabStore(
    useShallow((s) => ({
      activeStationId: s.activeStationId,
      activeTab: s.activeTab,
      setActiveTab: s.setActiveTab,
      exitInspection: s.exitInspection,
      isMachineRunning: s.isMachineRunning,
      toggleMachineRunning: s.toggleMachineRunning,
      isLidOpen: s.isLidOpen,
      toggleLid: s.toggleLid,
      selectedMaterial: s.selectedMaterial,
      customMaterials: s.customMaterials,
      setSelectedMaterial: s.setSelectedMaterial,
      setMaterialManagerOpen: s.setMaterialManagerOpen,
      isCuttingJob: s.isCuttingJob,
      cutProgress: s.cutProgress,
      startCuttingJob: s.startCuttingJob,
      stopCuttingJob: s.stopCuttingJob,
      isXRayMode: s.isXRayMode,
      toggleXRayMode: s.toggleXRayMode,
      hoveredComponentId: s.hoveredComponentId,
      setHoveredComponentId: s.setHoveredComponentId,
      isKnowledgePanelCollapsed: s.isKnowledgePanelCollapsed,
      setKnowledgePanelCollapsed: s.setKnowledgePanelCollapsed,
    }))
  );

  React.useEffect(() => {
    if (activeStationId && typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [activeStationId]);

  const resolvedStationId = previewStationId ?? activeStationId;
  if (!resolvedStationId) return null;

  const data = PHYSICS_DATA[resolvedStationId];
  if (!data) return null;
  const stationConfig = STATIONS[resolvedStationId];

  // If collapsed: show compact unobtrusive pill aligned cleanly above the right drawer
  if (isKnowledgePanelCollapsed && !previewStationId) {
    return (
      <div className="pointer-events-auto fixed top-[4.1rem] right-[5.75rem] z-30 flex items-center animate-in fade-in slide-in-from-right-4 duration-200">
        <button
          onClick={() => setKnowledgePanelCollapsed(false)}
          className="lab-pill flex items-center gap-1.5 px-2.5 py-1 rounded-full text-lab-accent hover:border-lab-accent/50 transition-all duration-150 group cursor-pointer"
          title="Mở bảng thông tin lý thuyết & cấu tạo máy [Phím Tab]"
        >
          <BookOpen className="w-3.5 h-3.5 text-lab-accent" />
          <span className="text-[11px] font-medium text-white">
            {stationConfig?.shortName || data.title}
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/[0.06] text-slate-300">
            Tab
          </span>
        </button>
      </div>
    );
  }

  const tabs: { id: InfoTab; label: string; icon: React.ReactNode }[] = [
    { id: 'PHYSICS_PRINCIPLE', label: 'Nguyên lý', icon: <Zap className="w-3.5 h-3.5" /> },
    { id: 'COMPONENTS', label: 'Cấu tạo', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'OVERVIEW', label: 'Phân loại', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'SAFETY', label: 'An toàn', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  ];

  return (
    <aside
      aria-label={`Bảng tri thức chi tiết: ${data.title}`}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed inset-y-0 right-0 w-full md:w-[500px] lg:w-[560px] z-50 flex flex-col lab-glass border-l border-white/10 shadow-2xl text-slate-100 animate-in slide-in-from-right duration-300 select-text"
    >
      {/* Quick Collapse Tab Handle */}
      <button
        type="button"
        onClick={() => setKnowledgePanelCollapsed(true)}
        className="absolute -left-9 top-24 z-50 p-2 rounded-l-xl lab-glass text-slate-400 hover:text-lab-accent border-r-0 transition-all duration-150 cursor-pointer flex items-center justify-center group"
        title="Thu gọn bảng [Tab]"
        aria-label="Thu gọn bảng thông tin"
      >
        <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
      </button>

      {/* Header */}
      <header className="px-4 py-3.5 border-b border-white/[0.08] bg-white/[0.02] flex-shrink-0 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border"
                style={{
                  borderColor: `${data.accentColor}55`,
                  backgroundColor: `${data.accentColor}15`,
                  color: data.accentColor,
                }}
              >
                {data.wavelengthBadge}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.05] text-slate-300 border border-white/10">
                {data.categoryBadge}
              </span>
            </div>
            <h2 className="text-base font-display font-semibold tracking-tight text-white truncate">
              {data.title}
            </h2>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono truncate">
              <Bookmark className="w-3 h-3 text-lab-accent flex-shrink-0" />
              <span className="truncate">{data.inventorInfo}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setKnowledgePanelCollapsed(true)}
              className="px-2 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 hover:text-lab-accent border border-white/10 flex items-center gap-1 text-[11px] font-medium transition-colors"
              title="Thu gọn [Tab]"
            >
              <PanelRightClose className="w-3.5 h-3.5 text-lab-accent" />
              <kbd className="text-[10px] font-mono text-slate-400">Tab</kbd>
            </button>
            <button
              type="button"
              onClick={() => useLabStore.getState().closeActiveLabUI()}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 transition-colors"
              aria-label="Đóng bảng kiến thức"
              title="Đóng (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Simulation control row + Segmented tabs */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-1.5 text-[11px] font-mono">
            <span
              className={`w-2 h-2 rounded-full ${
                isMachineRunning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
              }`}
            />
            <span className={isMachineRunning ? 'text-emerald-300' : 'text-slate-400'}>
              {isMachineRunning ? 'Mô phỏng chạy' : 'Tạm dừng'}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleMachineRunning}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
              isMachineRunning
                ? 'bg-amber-500/15 text-amber-300 border-amber-400/30 hover:bg-amber-500/25'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30 hover:bg-emerald-500/25'
            }`}
          >
            {isMachineRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isMachineRunning ? 'Tạm dừng' : 'Kích hoạt'}</span>
          </button>
        </div>

        <SegmentedTabs
          tabs={tabs}
          activeTab={activeTab}
          onChange={(t) => setActiveTab(t)}
          size="sm"
          fullWidth
        />
      </header>

      {/* Scrollable Body */}
      <div
        className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3 text-sm"
        onWheel={(e) => e.stopPropagation()}
      >
        {/* TAB 1: PHYSICS PRINCIPLE */}
        {activeTab === 'PHYSICS_PRINCIPLE' && (
          <div className="space-y-3">
            <section className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-1.5">
              <div className="flex items-center gap-1.5 text-lab-accent font-mono text-[10px] uppercase tracking-wider font-semibold">
                <Atom className="w-3.5 h-3.5" />
                <span>Nguyên lý cốt lõi</span>
              </div>
              <p className="text-slate-200 text-xs leading-relaxed">
                {formatPhysicsText(data.principles.coreConcept)}
              </p>
            </section>

            <SpectrumVisualizer activeId={resolvedStationId} />

            {data.principles.gasMixtureOrMedium && (
              <LabAccordionItem
                title={formatPhysicsText(data.principles.gasMixtureOrMedium.title)}
                badge={
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {data.principles.gasMixtureOrMedium.items.length}
                  </span>
                }
                defaultOpen={true}
              >
                <div className="grid gap-2 pt-1">
                  {data.principles.gasMixtureOrMedium.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white text-xs">
                          {formatPhysicsText(item.name)}
                        </span>
                        {item.percentage && (
                          <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
                            {item.percentage}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {formatPhysicsText(item.role)}
                      </p>
                    </div>
                  ))}
                </div>
              </LabAccordionItem>
            )}

            <LabAccordionItem
              title="Chu trình năng lượng & phát xạ"
              subtitle={`${data.principles.energyCycleSteps.length} bước`}
              defaultOpen={false}
            >
              <div className="space-y-2.5 pt-1">
                {data.principles.energyCycleSteps.map((step) => (
                  <div
                    key={step.step}
                    className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-mono text-[11px] flex items-center justify-center font-bold">
                        {step.step}
                      </span>
                      <h4 className="font-semibold text-white text-xs">
                        {formatPhysicsText(step.name)}
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed pl-7">
                      {formatPhysicsText(step.description)}
                    </p>
                    {step.formula && (
                      <div className="ml-7 p-2 rounded-lg bg-slate-950/80 border border-white/[0.06] font-mono text-xs text-cyan-200 overflow-x-auto flex items-center">
                        <span className="text-slate-500 select-none mr-2 font-bold">fx =</span>
                        <div className="overflow-x-auto">{renderFractionFormula(step.formula)}</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </LabAccordionItem>

            <LabAccordionItem
              title="Đặc tính bước sóng & vật liệu"
              icon={<Info className="w-3.5 h-3.5 text-cyan-300" />}
              defaultOpen={false}
            >
              <p className="text-xs text-slate-300 leading-relaxed pt-1">
                {formatPhysicsText(data.principles.wavelengthDetails)}
              </p>
            </LabAccordionItem>
          </div>
        )}

        {/* TAB 2: COMPONENTS + X-RAY ANATOMY */}
        {activeTab === 'COMPONENTS' && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-cyan-500/[0.07] border border-cyan-400/25 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center border flex-shrink-0 ${
                    isXRayMode
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 animate-pulse'
                      : 'bg-white/[0.04] border-white/10 text-slate-400'
                  }`}
                >
                  <Scan className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <span>Giải phẫu X-Ray 3D</span>
                  </div>
                  <div className="text-[10px] text-cyan-200/80 truncate">
                    {isXRayMode ? 'Rê chuột vào linh kiện để soi 3D' : 'Bật để nhìn thấu buồng máy'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleXRayMode}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-colors flex items-center gap-1 flex-shrink-0 ${
                  isXRayMode
                    ? 'bg-lab-accent text-slate-950 border-cyan-300'
                    : 'bg-white/[0.05] text-slate-300 border-white/10 hover:bg-white/[0.1]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{isXRayMode ? 'BẬT' : 'TẮT'}</span>
              </button>
            </div>

            {data.components.map((group, groupIndex) => (
              <LabAccordionItem
                key={groupIndex}
                title={group.category}
                badge={
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {group.parts.length}
                  </span>
                }
                defaultOpen={groupIndex === 0}
              >
                <div className="space-y-2 pt-1">
                  {group.parts.map((part, partIndex) => {
                    const isHovered =
                      hoveredComponentId === part.name || hoveredComponentId === part.englishName;

                    return (
                      <div
                        key={partIndex}
                        onMouseEnter={() => setHoveredComponentId(part.name)}
                        onMouseLeave={() => setHoveredComponentId(null)}
                        className={`p-3 rounded-lg border transition-all duration-150 space-y-1 cursor-pointer ${
                          isHovered
                            ? 'bg-cyan-500/15 border-cyan-400 ring-1 ring-cyan-400/50'
                            : 'bg-white/[0.02] border-white/[0.06] hover:border-white/20'
                        }`}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-1">
                          <span className={`font-semibold text-xs ${isHovered ? 'text-cyan-300' : 'text-white'}`}>
                            {part.name}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{part.englishName}</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {formatPhysicsText(part.description)}
                        </p>
                        <div className="pt-1 flex items-center justify-between text-[10px] font-mono border-t border-white/[0.06]">
                          <span className="text-cyan-300 truncate">
                            {part.materialOrSpec ? formatPhysicsText(part.materialOrSpec) : '—'}
                          </span>
                          <span className={isHovered ? 'text-cyan-300 font-semibold' : 'text-slate-500'}>
                            {isHovered ? 'Đang soi 3D' : 'Rê chuột soi 3D'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </LabAccordionItem>
            ))}
          </div>
        )}

        {/* TAB 3: OVERVIEW / CLASSIFICATIONS */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-2.5">
            {data.classifications.map((item, index) => (
              <LabAccordionItem
                key={index}
                title={item.type}
                defaultOpen={index === 0}
              >
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {formatPhysicsText(item.features)}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-emerald-500/[0.07] border border-emerald-400/25 space-y-1">
                      <span className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Ưu điểm</span>
                      </span>
                      <ul className="text-[11px] text-emerald-100/90 space-y-0.5 list-disc list-inside">
                        {item.pros.map((pro, pIdx) => (
                          <li key={pIdx}>{formatPhysicsText(pro)}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-2.5 rounded-lg bg-rose-500/[0.07] border border-rose-400/25 space-y-1">
                      <span className="text-[11px] font-semibold text-rose-300 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Nhược điểm</span>
                      </span>
                      <ul className="text-[11px] text-rose-100/90 space-y-0.5 list-disc list-inside">
                        {item.cons.map((con, cIdx) => (
                          <li key={cIdx}>{formatPhysicsText(con)}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </LabAccordionItem>
            ))}
          </div>
        )}

        {/* TAB 4: MATERIALS & SAFETY */}
        {activeTab === 'SAFETY' && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-300 flex-shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-amber-200 text-xs">{data.materialsAndSafety.safetyClass}</div>
                <div className="text-[10px] text-amber-200/75 truncate">
                  Bức xạ quang học công suất cao · Tuân thủ Interlock &amp; kính OD
                </div>
              </div>
            </div>

            {resolvedStationId !== 'SENSOR_STATION' && (
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-lab-accent" />
                    <span>Buồng cắt 3D &amp; Phôi</span>
                  </span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                      isLidOpen
                        ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                    }`}
                  >
                    {isLidOpen ? 'Nắp mở' : 'Nắp đóng'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={toggleLid}
                    className="py-1.5 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5"
                  >
                    {isLidOpen ? <DoorOpen className="w-3.5 h-3.5 text-amber-300" /> : <DoorClosed className="w-3.5 h-3.5 text-slate-400" />}
                    <span>{isLidOpen ? 'Đóng nắp [O]' : 'Mở nắp [O]'}</span>
                  </button>

                  {isCuttingJob ? (
                    <button
                      type="button"
                      onClick={stopCuttingJob}
                      className="py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Dừng ({cutProgress.toFixed(0)}%)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startCuttingJob}
                      className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>Cắt ngay [C]</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {getAllMaterialItems(customMaterials).map((matItem) => {
                    const matKey = matItem.id as MaterialType;
                    const inter = matItem?.interactions?.[resolvedStationId] || {
                      statusText: 'KHẢ DỤNG',
                      badgeColor: '#10b981',
                    };
                    const isSel = selectedMaterial === matKey;
                    return (
                      <button
                        type="button"
                        key={matKey}
                        onClick={() => setSelectedMaterial(matKey)}
                        className={`p-2 rounded-lg border text-left text-[11px] transition-colors ${
                          isSel
                            ? 'bg-cyan-500/15 border-cyan-400/50 text-white'
                            : 'bg-white/[0.02] border-white/[0.06] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-medium truncate">
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: matItem?.color || '#cbd5e1' }}
                          />
                          <span className="truncate">{matItem?.name ? matItem.name.split(' ')[0] : matKey}</span>
                        </div>
                        <span className="text-[9px] font-mono block mt-0.5 truncate" style={{ color: inter.badgeColor }}>
                          {inter.statusText.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {(() => {
                  const selMat = resolveMaterialItem(selectedMaterial, customMaterials);
                  const selInter = selMat.interactions?.[resolvedStationId];
                  return (
                    <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.06] text-[11px] flex items-center justify-between gap-2">
                      <span className="text-slate-300 truncate">{selMat.name}</span>
                      <span
                        className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded flex-shrink-0"
                        style={{
                          color: selInter?.badgeColor || '#10b981',
                          backgroundColor: `${selInter?.badgeColor || '#10b981'}20`,
                        }}
                      >
                        {selInter?.statusText || 'KHẢ DỤNG'}
                      </span>
                    </div>
                  );
                })()}
              </div>
            )}

            <AbsorptionCurvesChart
              activeMachineId={resolvedStationId}
              activeMaterialId={selectedMaterial}
              onOpenMaterialManager={() => setMaterialManagerOpen(true)}
            />

            <LabAccordionItem title="Vật liệu khuyên dùng & Cấm kỵ" defaultOpen={true}>
              <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                <div className="p-2.5 rounded-lg bg-emerald-500/[0.06] border border-emerald-400/25 space-y-1">
                  <span className="text-[11px] font-semibold text-emerald-300">Khuyên dùng</span>
                  <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside">
                    {data.materialsAndSafety.recommendedMaterials.map((mat, mIdx) => (
                      <li key={mIdx}>{formatPhysicsText(mat)}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-2.5 rounded-lg bg-rose-500/[0.06] border border-rose-400/25 space-y-1">
                  <span className="text-[11px] font-semibold text-rose-300">Hạn chế / Cấm kỵ</span>
                  <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside">
                    {data.materialsAndSafety.restrictedMaterials.map((mat, rIdx) => (
                      <li key={rIdx}>{formatPhysicsText(mat)}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </LabAccordionItem>

            <LabAccordionItem
              title="Quy trình an toàn bắt buộc"
              badge={
                <span className="text-[10px] font-mono tabular-nums text-rose-300">
                  {data.materialsAndSafety.safetyProtocols.length}
                </span>
              }
              defaultOpen={false}
            >
              <div className="space-y-1.5 pt-1">
                {data.materialsAndSafety.safetyProtocols.map((protocol, pIdx) => (
                  <div
                    key={pIdx}
                    className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.06] flex items-start gap-2 text-xs text-slate-300"
                  >
                    <span className="font-mono text-rose-400 font-semibold text-[11px] tabular-nums">
                      0{pIdx + 1}.
                    </span>
                    <span>{formatPhysicsText(protocol)}</span>
                  </div>
                ))}
              </div>
            </LabAccordionItem>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="px-4 py-3 border-t border-white/[0.08] bg-white/[0.02] flex items-center justify-between flex-shrink-0 text-xs">
        <span className="text-slate-400 font-mono text-[11px]">
          <kbd className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/10 text-lab-accent">ESC</kbd> thoát
        </span>
        <button
          type="button"
          onClick={() => {
            exitInspection();
            if (typeof document !== 'undefined' && useLabStore.getState().appMode === 'sandbox') {
              document.querySelector('canvas')?.requestPointerLock();
            }
          }}
          className="px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-medium transition-colors"
        >
          Quay lại xưởng
        </button>
      </footer>
    </aside>
  );
}
