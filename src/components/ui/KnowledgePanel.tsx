import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore } from '../../store/useLabStore';
import { PHYSICS_DATA } from '../../data/physicsData';
import { STATIONS } from '../../data/labConfig';
import { InfoTab } from '../../types/lab';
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
  ChevronLeft,
  BookOpen,
  PanelRightClose,
} from 'lucide-react';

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

export function KnowledgePanel() {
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
    toggleKnowledgePanelCollapsed,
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
      toggleKnowledgePanelCollapsed: s.toggleKnowledgePanelCollapsed,
      setKnowledgePanelCollapsed: s.setKnowledgePanelCollapsed,
    }))
  );

  // Ensure pointer lock is released when entering station inspection so user has cursor to scroll & click tabs
  React.useEffect(() => {
    if (activeStationId && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [activeStationId]);

  if (!activeStationId) return null;

  const data = PHYSICS_DATA[activeStationId];
  if (!data) return null;
  const stationConfig = STATIONS[activeStationId];

  // If collapsed: show compact, unobtrusive floating button to reopen anytime
  if (isKnowledgePanelCollapsed) {
    return (
      <div className="pointer-events-auto fixed top-20 right-4 z-50 flex items-center gap-2 animate-in fade-in slide-in-from-right-4 duration-200">
        <button
          onClick={() => setKnowledgePanelCollapsed(false)}
          className="flex items-center space-x-2 px-3.5 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-lab-cyan border border-lab-cyan/50 shadow-2xl shadow-cyan-950/60 backdrop-blur-xl transition-all duration-200 hover:scale-105 active:scale-95 group cursor-pointer"
          title="Mở lại bảng thông tin lý thuyết & cấu tạo máy [Phím Tab]"
        >
          <BookOpen className="w-4 h-4 text-lab-cyan group-hover:rotate-6 transition-transform" />
          <span className="text-xs font-bold text-white tracking-wide">
            {stationConfig?.shortName || data.title}
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-800 text-cyan-300">
            Tab
          </span>
          <ChevronLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-cyan-300 group-hover:-translate-x-0.5 transition-transform" />
        </button>
      </div>
    );
  }

  const tabs: { id: InfoTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'PHYSICS_PRINCIPLE', label: 'Nguyên Lý Hoạt Động', icon: Zap },
    { id: 'COMPONENTS', label: 'Cấu Tạo Bộ Phận', icon: Layers },
    { id: 'OVERVIEW', label: 'Phân Loại & So Sánh', icon: Sliders },
    { id: 'SAFETY', label: 'Vật Liệu & An Toàn', icon: ShieldAlert },
  ];

  return (
    <aside
      aria-label={`Bảng tri thức chi tiết: ${data.title}`}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed inset-y-0 right-0 w-full md:w-[540px] lg:w-[620px] z-50 flex flex-col bg-slate-900/95 backdrop-blur-2xl border-l border-slate-700/80 shadow-2xl text-slate-100 animate-in slide-in-from-right duration-300 select-text"
    >
      {/* Quick Collapse Tab Handle on left border */}
      <button
        onClick={() => setKnowledgePanelCollapsed(true)}
        className="absolute -left-9 top-24 z-50 p-2 rounded-l-xl bg-slate-900/95 hover:bg-slate-800 text-slate-400 hover:text-cyan-300 border-l border-y border-slate-700/80 shadow-xl backdrop-blur-xl transition-all duration-150 cursor-pointer flex items-center justify-center group"
        title="Thu gọn bảng thông tin để xem rõ máy cắt [Phím Tab]"
        aria-label="Thu gọn bảng thông tin"
      >
        <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
      </button>

      {/* =========================================================================
          1. HEADER
         ========================================================================= */}
      <header className="p-5 border-b border-slate-800 bg-slate-950/60 relative flex-shrink-0">
        {/* Top Badges */}
        <div className="flex flex-wrap items-center gap-2 mb-2 pr-36 sm:pr-40">
          <span
            className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border"
            style={{
              borderColor: `${data.accentColor}60`,
              backgroundColor: `${data.accentColor}15`,
              color: data.accentColor,
            }}
          >
            {data.wavelengthBadge}
          </span>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-800/80 text-slate-300 border border-slate-700">
            {data.categoryBadge}
          </span>
        </div>

        {/* Title & Subtitle */}
        <h2 className="text-xl font-bold tracking-tight text-white mb-1 pr-28">
          {data.title}
        </h2>
        <p className="text-xs text-lab-muted leading-relaxed">
          {data.subtitle}
        </p>

        {/* Inventor Info */}
        <div className="mt-2.5 flex items-center space-x-1.5 text-[11px] text-slate-400 font-mono">
          <Bookmark className="w-3.5 h-3.5 text-lab-cyan flex-shrink-0" />
          <span>{data.inventorInfo}</span>
        </div>

        {/* Header Action Buttons: Collapse [Tab] + Close [ESC/X] */}
        <div className="absolute top-4 right-4 flex items-center space-x-2">
          {/* Collapse Button (stays in machine inspection) */}
          <button
            onClick={() => setKnowledgePanelCollapsed(true)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 transition-all duration-150 border border-slate-700 hover:border-cyan-500/50 flex items-center space-x-1.5 text-xs font-medium cursor-pointer"
            title="Thu gọn bảng thông tin để quan sát mô phỏng 3D [Phím Tab]"
          >
            <PanelRightClose className="w-4 h-4 text-cyan-400" />
            <span className="hidden sm:inline">Thu gọn</span>
            <kbd className="text-[10px] font-mono px-1 py-0.2 rounded bg-slate-900 text-slate-400 border border-slate-800">
              Tab
            </kbd>
          </button>

          {/* Close & Exit to Workshop Button */}
          <button
            onClick={() => {
              useLabStore.getState().closeActiveLabUI();
            }}
            className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-all duration-150 border border-slate-700 hover:border-rose-500/50 cursor-pointer"
            aria-label="Đóng bảng kiến thức và quay lại xưởng (Phím X / ESC)"
            title="Quay lại xưởng (X / ESC)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toggle Simulation Run */}
        <div className="mt-3 flex items-center justify-between pt-2.5 border-t border-slate-800/60">
          <div className="flex items-center space-x-2 text-xs text-slate-300">
            <span className="w-2 h-2 rounded-full animate-ping bg-emerald-400" />
            <span>Trạng thái mô phỏng 3D:</span>
            <span className="font-semibold text-emerald-400">
              {isMachineRunning ? 'Đang hoạt động' : 'Tạm dừng'}
            </span>
          </div>

          <button
            onClick={toggleMachineRunning}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all duration-200 border ${
              isMachineRunning
                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
            }`}
          >
            {isMachineRunning ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Tạm dừng máy</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Kích hoạt tia laser</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* =========================================================================
          2. TAB NAVIGATION
         ========================================================================= */}
      <nav
        aria-label="Điều hướng tab nội dung"
        className="flex border-b border-slate-800 bg-slate-900/90 px-3 py-1.5 flex-shrink-0 overflow-x-auto gap-1"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all duration-200 ${
                isActive
                  ? 'bg-lab-cyan/15 text-lab-cyan border border-lab-cyan/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* =========================================================================
          3. SCROLLABLE TAB CONTENT AREA
         ========================================================================= */}
      <div
        className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-6 text-sm scrollbar-thin scrollbar-thumb-slate-700 hover:scrollbar-thumb-slate-600 scrollbar-track-slate-900/60"
        onWheel={(e) => e.stopPropagation()}
      >
        {/* =====================================================================
            TAB 1: NGUYÊN LÝ HOẠT ĐỘNG (PHYSICS_PRINCIPLE)
           ===================================================================== */}
        {activeTab === 'PHYSICS_PRINCIPLE' && (
          <div className="space-y-6">
            {/* Core Concept Box */}
            <section className="bg-slate-800/50 rounded-2xl p-4 border border-slate-700/60">
              <div className="flex items-center space-x-2 text-lab-cyan font-bold text-xs uppercase tracking-wider mb-2">
                <Atom className="w-4 h-4" />
                <span>Nguyên Lý Cốt Lõi</span>
              </div>
              <p className="text-slate-200 text-xs sm:text-sm leading-relaxed">
                {formatPhysicsText(data.principles.coreConcept)}
              </p>
            </section>

            {/* Gas Mixture or Medium if applicable */}
            {data.principles.gasMixtureOrMedium && (
              <section className="space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                  <span className="w-1.5 h-4 bg-lab-cyan rounded-full" />
                  <span>{formatPhysicsText(data.principles.gasMixtureOrMedium.title)}</span>
                </h3>

                <div className="grid gap-2.5">
                  {data.principles.gasMixtureOrMedium.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800 flex flex-col space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white text-xs sm:text-sm">
                          {formatPhysicsText(item.name)}
                        </span>
                        {item.percentage && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-lab-cyan/10 text-lab-cyan border border-lab-cyan/30">
                            {item.percentage}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {formatPhysicsText(item.role)}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 4-Step Energy Cycle */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                <span className="w-1.5 h-4 bg-lab-violet rounded-full" />
                <span>Chu Trình Năng Lượng & Cơ Chế Phát Xạ</span>
              </h3>

              <div className="space-y-3">
                {data.principles.energyCycleSteps.map((step) => (
                  <div
                    key={step.step}
                    className="p-4 rounded-xl bg-slate-950/50 border border-slate-800/80 hover:border-slate-700 transition-all duration-200"
                  >
                    <div className="flex items-center space-x-2.5 mb-1.5">
                      <span className="w-5 h-5 rounded-full bg-lab-cyan/20 border border-lab-cyan/40 text-lab-cyan font-mono text-xs flex items-center justify-center font-bold">
                        {step.step}
                      </span>
                      <h4 className="font-bold text-white text-xs sm:text-sm">
                        {formatPhysicsText(step.name)}
                      </h4>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed pl-7">
                      {formatPhysicsText(step.description)}
                    </p>

                    {step.formula && (
                      <div className="mt-2.5 ml-7 p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 font-mono text-xs text-lab-cyan/95 overflow-x-auto shadow-inner flex items-center">
                        <span className="text-slate-500 select-none mr-2 font-bold flex-shrink-0">fx =</span>
                        <div className="overflow-x-auto py-1">
                          {renderFractionFormula(step.formula)}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Wavelength Interaction Detail */}
            <section className="p-4 rounded-xl bg-cyan-950/20 border border-cyan-800/40 text-xs leading-relaxed text-cyan-200">
              <div className="flex items-center space-x-2 font-bold mb-1.5 text-cyan-400">
                <Info className="w-4 h-4" />
                <span>Đặc Tính Bước Sóng & Tương Tác Vật Liệu</span>
              </div>
              <p>{formatPhysicsText(data.principles.wavelengthDetails)}</p>
            </section>

            {/* Interactive Electromagnetic Spectrum Visualizer */}
            <SpectrumVisualizer activeId={activeStationId} />
          </div>
        )}

        {/* =====================================================================
            TAB 2: CẤU TẠO CHI TIẾT BỘ PHẬN (COMPONENTS) - X-RAY ANATOMY MODE
           ===================================================================== */}
        {activeTab === 'COMPONENTS' && (
          <div className="space-y-5">
            {/* X-Ray Anatomy Mode Interactive Banner */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-cyan-950/60 to-slate-900 border border-cyan-500/40 flex items-center justify-between shadow-xl">
              <div className="flex items-center space-x-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-all ${
                  isXRayMode ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 animate-pulse' : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}>
                  <Scan className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-white flex items-center space-x-1.5">
                    <span>Chế Độ Giải Phẫu Máy (X-Ray View)</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">3D</span>
                  </span>
                  <span className="text-[11px] text-cyan-200 block">
                    {isXRayMode ? 'Vỏ máy đang trong suốt • Rê chuột vào linh kiện bên dưới để soi vị trí 3D' : 'Vỏ máy đóng kín • Bấm nút bên cạnh để xem quang học bên trong'}
                  </span>
                </div>
              </div>

              <button
                onClick={toggleXRayMode}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold font-mono transition-all border active:scale-95 flex items-center space-x-1.5 ${
                  isXRayMode
                    ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 border-cyan-300 shadow-md shadow-cyan-950/50'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
                title="Bật / tắt chế độ nhìn xuyên thấu buồng máy 3D"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{isXRayMode ? 'BẬT X-RAY' : 'TẮT'}</span>
              </button>
            </div>

            {data.components.map((group, groupIndex) => (
              <section key={groupIndex} className="space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                  <span className="w-1.5 h-4 bg-lab-amber rounded-full" />
                  <span>{group.category}</span>
                </h3>

                <div className="space-y-2.5">
                  {group.parts.map((part, partIndex) => {
                    const isHovered = hoveredComponentId === part.name || hoveredComponentId === part.englishName;

                    return (
                      <div
                        key={partIndex}
                        onMouseEnter={() => setHoveredComponentId(part.name)}
                        onMouseLeave={() => setHoveredComponentId(null)}
                        className={`p-3.5 rounded-xl border transition-all duration-200 space-y-1.5 cursor-pointer ${
                          isHovered
                            ? 'bg-cyan-950/50 border-cyan-400 shadow-lg shadow-cyan-950/50 ring-1 ring-cyan-400/60 scale-[1.01]'
                            : 'bg-slate-950/40 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-1">
                          <span className={`font-bold text-xs sm:text-sm ${isHovered ? 'text-cyan-300' : 'text-white'}`}>
                            {part.name}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">
                            {part.englishName}
                          </span>
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed">
                          {formatPhysicsText(part.description)}
                        </p>

                        <div className="pt-1.5 flex items-center justify-between text-[11px] font-mono border-t border-slate-800/60">
                          {part.materialOrSpec ? (
                            <div className="text-lab-cyan">
                              <span className="text-slate-400 font-sans">Quy cách: </span>
                              <span>{formatPhysicsText(part.materialOrSpec)}</span>
                            </div>
                          ) : (
                            <span />
                          )}

                          {isHovered ? (
                            <span className="text-cyan-300 font-bold flex items-center space-x-1 animate-pulse">
                              <span>⚡ ĐANG PHÁT SÁNG TRONG MÁY 3D</span>
                            </span>
                          ) : (
                            <span className="text-slate-500 text-[10px] flex items-center space-x-1">
                              <span>Rê chuột để soi 3D</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* =====================================================================
            TAB 3: PHÂN LOẠI & SO SÁNH (OVERVIEW)
           ===================================================================== */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">
            <div className="text-xs text-lab-muted leading-relaxed">
              Các biến thể công nghệ phổ biến trên thị trường và bảng so sánh chi tiết ưu - nhược điểm kỹ thuật:
            </div>

            <div className="space-y-4">
              {data.classifications.map((item, index) => (
                <div
                  key={index}
                  className="p-4 rounded-2xl bg-slate-950/50 border border-slate-800 space-y-3"
                >
                  <h3 className="font-bold text-sm text-white flex items-center space-x-2">
                    <span className="w-2 h-2 rounded-full bg-lab-cyan" />
                    <span>{item.type}</span>
                  </h3>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {formatPhysicsText(item.features)}
                  </p>

                  <div className="grid sm:grid-cols-2 gap-3 pt-2">
                    {/* Pros */}
                    <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-800/30 space-y-1.5">
                      <span className="text-xs font-bold text-emerald-400 flex items-center space-x-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Ưu điểm:</span>
                      </span>
                      <ul className="text-[11px] text-emerald-200/90 space-y-1 list-disc list-inside">
                        {item.pros.map((pro, pIdx) => (
                          <li key={pIdx}>{formatPhysicsText(pro)}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Cons */}
                    <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-800/30 space-y-1.5">
                      <span className="text-xs font-bold text-rose-400 flex items-center space-x-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Nhược điểm:</span>
                      </span>
                      <ul className="text-[11px] text-rose-200/90 space-y-1 list-disc list-inside">
                        {item.cons.map((con, cIdx) => (
                          <li key={cIdx}>{formatPhysicsText(con)}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 4: VẬT LIỆU TƯƠNG THÍCH & QUY CHUẨN AN TOÀN (SAFETY)
           ===================================================================== */}
        {activeTab === 'SAFETY' && (
          <div className="space-y-6">
            {/* Safety Class Badge */}
            <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-600/40 flex items-start space-x-3">
              <AlertTriangle className="w-6 h-6 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-amber-300 text-sm">
                  {data.materialsAndSafety.safetyClass}
                </h4>
                <p className="text-xs text-amber-200/80 mt-1 leading-relaxed">
                  Thiết bị phát bức xạ quang học cường độ cao. Bắt buộc tuân thủ nghiêm ngặt các quy tắc an toàn tiêu chuẩn phòng thí nghiệm.
                </p>
              </div>
            </div>

            {/* Real-Time Material Testing & Machine Control */}
            {activeStationId !== 'SENSOR_STATION' && (
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-700/80 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-lab-cyan" />
                    <h4 className="text-xs font-bold text-white tracking-wide uppercase font-mono">
                      Thao Tác Máy 3D & Đặt Phôi Vật Liệu
                    </h4>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                      isLidOpen
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    }`}
                  >
                    {isLidOpen ? 'Nắp đang mở [Interlock ngắt]' : 'Nắp đóng [Sẵn sàng]'}
                  </span>
                </div>

                {/* Quick Buttons: Lid & Cut */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={toggleLid}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center space-x-2 transition-all ${
                      isLidOpen
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                  >
                    {isLidOpen ? (
                      <>
                        <DoorOpen className="w-4 h-4 text-amber-400" />
                        <span>Đóng nắp [O]</span>
                      </>
                    ) : (
                      <>
                        <DoorClosed className="w-4 h-4 text-slate-400" />
                        <span>Mở nắp [O]</span>
                      </>
                    )}
                  </button>

                  {isCuttingJob ? (
                    <button
                      onClick={stopCuttingJob}
                      className="py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center space-x-1.5 border border-rose-500 animate-pulse"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Dừng cắt ({cutProgress.toFixed(0)}%)</span>
                    </button>
                  ) : (
                    <button
                      onClick={startCuttingJob}
                      className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center space-x-1.5 border border-emerald-400 shadow-md shadow-emerald-950/60"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>Bắt đầu cắt [C]</span>
                    </button>
                  )}
                </div>

                {/* Material Choice Pills */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] text-slate-400 font-mono">
                    Chọn loại phôi thử nghiệm:
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {getAllMaterialItems(customMaterials).map((matItem) => {
                      const matKey = matItem.id as MaterialType;
                      const inter = matItem?.interactions?.[activeStationId] || {
                        status: 'COMPATIBLE' as const,
                        statusText: 'KHẢ DỤNG',
                        badgeColor: '#10b981',
                        effectDescription: 'Tương thích gia công tiêu chuẩn.',
                      };
                      const isSel = selectedMaterial === matKey;

                      return (
                        <button
                          key={matKey}
                          onClick={() => setSelectedMaterial(matKey)}
                          className={`p-2 rounded-lg border text-left text-[11px] transition-all flex flex-col justify-between ${
                            isSel
                              ? 'bg-lab-cyan/15 border-lab-cyan text-white shadow-md shadow-lab-cyan/10'
                              : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center space-x-1.5 font-medium">
                            <span
                              className="w-2 h-2 rounded-full flex-shrink-0"
                              style={{ backgroundColor: matItem?.color || '#cbd5e1' }}
                            />
                            <span className="truncate">{matItem?.name ? matItem.name.split(' ')[0] : matKey}</span>
                          </div>
                          <span
                            className="text-[9px] font-mono mt-1 font-semibold truncate"
                            style={{ color: inter.badgeColor }}
                          >
                            {inter.statusText.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Material Reaction Explanation */}
                {(() => {
                  const selMat = resolveMaterialItem(selectedMaterial, customMaterials);
                  const selInter = selMat.interactions?.[activeStationId];
                  return (
                    <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{selMat.name}</span>
                        <span
                          className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded"
                          style={{
                            color: selInter?.badgeColor || '#10b981',
                            backgroundColor: `${selInter?.badgeColor || '#10b981'}20`,
                          }}
                        >
                          {selInter?.statusText || 'KHẢ DỤNG'}
                        </span>
                      </div>
                      <p className="text-slate-300 text-[11px] leading-relaxed">
                        {selInter?.effectDescription || 'Tương thích hoạt động bình thường.'}
                      </p>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Material Compatibility Grid */}
            <div className="grid sm:grid-cols-2 gap-3.5">
              {/* Recommended */}
              <div className="p-4 rounded-xl bg-slate-950/50 border border-emerald-900/40 space-y-2">
                <span className="text-xs font-bold text-emerald-400 flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Vật liệu khuyên dùng:</span>
                </span>
                <ul className="text-xs text-slate-300 space-y-1.5 pl-2">
                  {data.materialsAndSafety.recommendedMaterials.map((mat, mIdx) => (
                    <li key={mIdx} className="flex items-center space-x-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span>{formatPhysicsText(mat)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Restricted */}
              <div className="p-4 rounded-xl bg-slate-950/50 border border-rose-900/40 space-y-2">
                <span className="text-xs font-bold text-rose-400 flex items-center space-x-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Vật liệu cấm kỵ / Lưu ý:</span>
                </span>
                <ul className="text-xs text-slate-300 space-y-1.5 pl-2">
                  {data.materialsAndSafety.restrictedMaterials.map((mat, rIdx) => (
                    <li key={rIdx} className="flex items-center space-x-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                      <span>{formatPhysicsText(mat)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Interactive Optical Absorption Curves Chart */}
            <AbsorptionCurvesChart
              activeMachineId={activeStationId}
              activeMaterialId={selectedMaterial}
              onOpenMaterialManager={() => setMaterialManagerOpen(true)}
            />

            {/* Safety Protocols */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                <span className="w-1.5 h-4 bg-rose-500 rounded-full" />
                <span>Quy trình vận hành an toàn bắt buộc:</span>
              </h4>

              <div className="space-y-2">
                {data.materialsAndSafety.safetyProtocols.map((protocol, pIdx) => (
                  <div
                    key={pIdx}
                    className="p-3 rounded-xl bg-slate-950/40 border border-slate-800 flex items-start space-x-2.5 text-xs text-slate-300 leading-relaxed"
                  >
                    <span className="font-mono text-rose-400 font-bold text-xs mt-0.5">
                      0{pIdx + 1}.
                    </span>
                    <span>{formatPhysicsText(protocol)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          4. FOOTER QUICK ACTION
         ========================================================================= */}
      <footer className="p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between flex-shrink-0 text-xs">
        <span className="text-slate-400 font-mono">
          Phím tắt: <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-lab-cyan">ESC</kbd> để thoát
        </span>
        <button
          onClick={() => {
            exitInspection();
            if (useLabStore.getState().appMode === 'sandbox') {
              document.querySelector('canvas')?.requestPointerLock();
            }
          }}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold transition-all duration-200 border border-slate-700 active:scale-95"
        >
          Quay lại xưởng
        </button>
      </footer>
    </aside>
  );
}

