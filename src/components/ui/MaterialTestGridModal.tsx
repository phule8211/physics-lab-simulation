import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  Grid3X3,
  RotateCcw,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore } from '../../store/useLabStore';
import { STATIONS } from '../../data/labConfig';
import { resolveMaterialItem } from '../../data/materialsConfig';
import { isLaserMachineId, resolveCalibrationProfile } from '../../data/calibrationProfiles';
import { LaserMachineId } from '../../types/lab';
import { cadToNormalizedPoint2D } from '../../utils/cadParser';
import { GcodeFirmware } from '../../utils/camExporter';
import {
  MaterialTestGridConfig,
  MaterialTestGridResult,
  TestGridAxisParam,
  TestGridCellResult,
  exportTestGridToGcode,
  generateMaterialTestGrid,
  getDefaultTestGridRanges,
} from '../../utils/testGridGenerator';
import { runMaterialTestGridAsync } from '../../utils/simulationWorkerClient';
import {
  CompactSlider,
  LabModalShell,
  MetricTile,
  SegmentedTabs,
} from './primitives/LabUI';

type HeatmapMetricView = 'quality' | 'depth' | 'haz';

const EDGE_STATUS_LABEL: Record<TestGridCellResult['edgeStatus'], string> = {
  clean: 'Sạch',
  charring: 'Cháy xém',
  melting_burr: 'Bavia',
  cracking: 'Rạn nứt',
  insufficient_energy: '< F_th',
};

function getCellBackgroundStyle(
  cell: TestGridCellResult,
  view: HeatmapMetricView,
  maxHazInGrid: number
): { bg: string; border: string; text: string } {
  if (!cell.isAboveAblationThreshold) {
    return { bg: 'bg-slate-900/90', border: 'border-white/[0.06]', text: 'text-slate-500' };
  }

  if (view === 'depth') {
    const pct = Math.min(100, cell.cutThroughPercentage);
    if (cell.isCutThrough && cell.edgeStatus === 'clean') {
      return { bg: 'bg-emerald-600/80', border: 'border-emerald-400', text: 'text-white' };
    }
    if (cell.isCutThrough) {
      return { bg: 'bg-amber-600/75', border: 'border-amber-400', text: 'text-white' };
    }
    if (pct >= 65) return { bg: 'bg-cyan-700/70', border: 'border-cyan-400/70', text: 'text-cyan-50' };
    if (pct >= 30) return { bg: 'bg-sky-800/60', border: 'border-sky-500/60', text: 'text-sky-100' };
    return { bg: 'bg-indigo-950/75', border: 'border-indigo-700/60', text: 'text-indigo-200' };
  }

  if (view === 'haz') {
    const ratio = maxHazInGrid > 0 ? cell.hazWidthUm / maxHazInGrid : 0;
    if (ratio <= 0.25) return { bg: 'bg-emerald-700/70', border: 'border-emerald-400/80', text: 'text-emerald-50' };
    if (ratio <= 0.55) return { bg: 'bg-amber-700/70', border: 'border-amber-400/80', text: 'text-amber-50' };
    return { bg: 'bg-rose-700/75', border: 'border-rose-400/80', text: 'text-rose-50' };
  }

  if (cell.edgeStatus === 'cracking') return { bg: 'bg-rose-900/75', border: 'border-rose-500', text: 'text-rose-100' };
  if (cell.edgeStatus === 'charring') return { bg: 'bg-amber-900/75', border: 'border-amber-500/80', text: 'text-amber-100' };
  if (cell.edgeStatus === 'melting_burr') return { bg: 'bg-orange-900/75', border: 'border-orange-500/80', text: 'text-orange-100' };
  if (cell.isCutThrough && cell.edgeStatus === 'clean') return { bg: 'bg-emerald-700/85', border: 'border-emerald-400', text: 'text-white' };
  if (cell.qualityScore >= 65) return { bg: 'bg-cyan-700/80', border: 'border-cyan-400/90', text: 'text-cyan-50' };
  if (cell.qualityScore >= 35) return { bg: 'bg-sky-800/70', border: 'border-sky-500/70', text: 'text-sky-100' };
  return { bg: 'bg-slate-800/90', border: 'border-slate-600/80', text: 'text-slate-200' };
}

const KerfCrossSectionSvg: React.FC<{ cell: TestGridCellResult; materialColor: string }> = ({
  cell,
  materialColor,
}) => {
  const width = 340;
  const height = 160;
  const plateLeft = 40;
  const plateRight = 300;
  const plateTopY = 50;
  const maxPlateVisualH = 68;
  const thicknessMm = Math.max(0.2, cell.targetThicknessMm);
  const depthMm = Math.min(thicknessMm, Math.max(0, cell.actualDepthMm));
  const plateBottomY = plateTopY + maxPlateVisualH;
  const grooveBottomY = plateTopY + Math.min(1, depthMm / thicknessMm) * maxPlateVisualH;

  const mmToPx = 28;
  const kerfHalfPx = Math.max(3, Math.min(48, (cell.kerfWidthMm * mmToPx) / 2));
  const topKerfHalfPx = cell.isAboveAblationThreshold ? kerfHalfPx * 1.18 : 2;
  const botKerfHalfPx = cell.isCutThrough
    ? Math.max(2.5, kerfHalfPx * 0.72)
    : cell.isAboveAblationThreshold
      ? Math.max(2, kerfHalfPx * 0.45)
      : 1;
  const hazExtraPx = Math.max(4, Math.min(54, (cell.hazWidthUm / 1000) * mmToPx * 1.35));
  const cx = (plateLeft + plateRight) / 2;

  const hazFill =
    cell.edgeStatus === 'cracking'
      ? '#f43f5e'
      : cell.edgeStatus === 'charring'
        ? '#78350f'
        : cell.edgeStatus === 'melting_burr'
          ? '#ea580c'
          : '#f59e0b';

  const hazOpacity = !cell.isAboveAblationThreshold ? 0.08 : cell.edgeStatus === 'clean' ? 0.25 : 0.52;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-36 rounded-xl bg-lab-bg/90 border border-white/[0.08] select-none"
      role="img"
      aria-label="Mặt cắt rãnh kerf"
    >
      <defs>
        <linearGradient id="tgBeamGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id="tgHazGlow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={hazFill} stopOpacity="0" />
          <stop offset="35%" stopColor={hazFill} stopOpacity={hazOpacity} />
          <stop offset="65%" stopColor={hazFill} stopOpacity={hazOpacity} />
          <stop offset="100%" stopColor={hazFill} stopOpacity="0" />
        </linearGradient>
      </defs>

      <polygon
        points={`${cx - topKerfHalfPx * 2.1},6 ${cx + topKerfHalfPx * 2.1},6 ${cx + topKerfHalfPx},${plateTopY} ${cx - topKerfHalfPx},${plateTopY}`}
        fill="url(#tgBeamGrad)"
      />
      <rect
        x={plateLeft}
        y={plateTopY}
        width={plateRight - plateLeft}
        height={maxPlateVisualH}
        rx={3}
        fill={materialColor || '#64748b'}
        fillOpacity={0.34}
        stroke="#475569"
        strokeWidth={1.2}
      />

      {cell.isAboveAblationThreshold && (
        <>
          <polygon
            points={`${cx - topKerfHalfPx - hazExtraPx},${plateTopY} ${cx + topKerfHalfPx + hazExtraPx},${plateTopY} ${cx + botKerfHalfPx + hazExtraPx * 0.8},${Math.min(plateBottomY, grooveBottomY + 8)} ${cx - botKerfHalfPx - hazExtraPx * 0.8},${Math.min(plateBottomY, grooveBottomY + 8)}`}
            fill="url(#tgHazGlow)"
          />
          <polygon
            points={`${cx - topKerfHalfPx},${plateTopY} ${cx + topKerfHalfPx},${plateTopY} ${cx + botKerfHalfPx},${grooveBottomY} ${cx - botKerfHalfPx},${grooveBottomY}`}
            fill="#020617"
            stroke={cell.edgeStatus === 'clean' ? '#34d399' : '#fbbf24'}
            strokeWidth={1.2}
          />
        </>
      )}

      <text x={plateLeft} y={plateBottomY + 18} fill="#cbd5e1" fontSize="10" fontFamily="JetBrains Mono, monospace">
        {depthMm.toFixed(2)}/{thicknessMm.toFixed(1)}mm
      </text>
      <text x={plateRight} y={plateBottomY + 18} textAnchor="end" fill="#fbbf24" fontSize="10" fontFamily="JetBrains Mono, monospace">
        HAZ {cell.hazWidthUm.toFixed(0)}µm
      </text>
    </svg>
  );
};

interface InlineUnitNumberInputProps {
  label: string;
  value: number;
  unit: string;
  min?: number;
  max?: number;
  step?: number;
  onChange: (v: number) => void;
}

const InlineUnitNumberInput: React.FC<InlineUnitNumberInputProps> = ({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  onChange,
}) => (
  <label className="flex flex-col gap-1">
    <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium truncate">
      {label}
    </span>
    <div className="relative">
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full bg-lab-bg/80 border border-white/[0.1] rounded-lg px-2.5 pr-10 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-lab-accent"
      />
      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 pointer-events-none">
        {unit}
      </span>
    </div>
  </label>
);

export const MaterialTestGridModal: React.FC<{ previewOpen?: boolean }> = ({
  previewOpen = false,
}) => {
  const {
    isTestGridModalOpen,
    setTestGridModalOpen,
    activeStationId,
    selectedMaterial,
    processMode,
    focalOffsetMm,
    passes,
    customMaterials,
    activeCalibrationProfileIds,
    customCalibrationProfiles,
    setLaserPowerWatts,
    setScanSpeedMmS,
    setPulseFrequencyKhz,
    setFocalOffsetMm,
    setPasses,
    setCustomToolpaths,
  } = useLabStore(
    useShallow((s) => ({
      isTestGridModalOpen: s.isTestGridModalOpen,
      setTestGridModalOpen: s.setTestGridModalOpen,
      activeStationId: s.activeStationId,
      selectedMaterial: s.selectedMaterial,
      processMode: s.processMode,
      focalOffsetMm: s.focalOffsetMm,
      passes: s.passes,
      customMaterials: s.customMaterials,
      activeCalibrationProfileIds: s.activeCalibrationProfileIds,
      customCalibrationProfiles: s.customCalibrationProfiles,
      setLaserPowerWatts: s.setLaserPowerWatts,
      setScanSpeedMmS: s.setScanSpeedMmS,
      setPulseFrequencyKhz: s.setPulseFrequencyKhz,
      setFocalOffsetMm: s.setFocalOffsetMm,
      setPasses: s.setPasses,
      setCustomToolpaths: s.setCustomToolpaths,
    }))
  );

  const initialMachineId: LaserMachineId =
    activeStationId && isLaserMachineId(activeStationId) ? activeStationId : 'CO2_LASER';

  const [machineId, setMachineId] = useState<LaserMachineId>(initialMachineId);
  const [rows, setRows] = useState<number>(5);
  const [cols, setCols] = useState<number>(5);
  const [xAxisParam, setXAxisParam] = useState<TestGridAxisParam>('speed');
  const [xMin, setXMin] = useState<number>(5);
  const [xMax, setXMax] = useState<number>(45);
  const [yMinPowerWatts, setYMinPowerWatts] = useState<number>(15);
  const [yMaxPowerWatts, setYMaxPowerWatts] = useState<number>(75);
  const [fixedParamValue, setFixedParamValue] = useState<number>(20);
  const [cellSizeMm, setCellSizeMm] = useState<number>(8);
  const [cellGapMm, setCellGapMm] = useState<number>(2);
  const [gridPasses, setGridPasses] = useState<number>(1);
  const [gridFocalOffset, setGridFocalOffset] = useState<number>(0);
  const [includeLabels, setIncludeLabels] = useState<boolean>(true);
  const [heatmapView, setHeatmapView] = useState<HeatmapMetricView>('quality');
  const [firmware, setFirmware] = useState<GcodeFirmware>('GRBL');
  const [pinnedCellKey, setPinnedCellKey] = useState<string | null>(null);
  const [hoveredCellKey, setHoveredCellKey] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const calibrationProfile = useMemo(
    () =>
      resolveCalibrationProfile(
        machineId,
        activeCalibrationProfileIds,
        customCalibrationProfiles
      ),
    [machineId, activeCalibrationProfileIds, customCalibrationProfiles]
  );

  const applyRecommendedRanges = (targetMachine: LaserMachineId, nextXAxis: TestGridAxisParam) => {
    const profile = resolveCalibrationProfile(
      targetMachine,
      activeCalibrationProfileIds,
      customCalibrationProfiles
    );
    const defaults = getDefaultTestGridRanges(
      targetMachine,
      selectedMaterial,
      processMode,
      profile,
      customMaterials
    );
    setYMinPowerWatts(defaults.yMinPowerWatts);
    setYMaxPowerWatts(defaults.yMaxPowerWatts);
    if (nextXAxis === 'speed') {
      setXMin(defaults.xMin);
      setXMax(defaults.xMax);
      setFixedParamValue(defaults.defaultFreqKhz);
    } else {
      const fMin = Math.max(1, profile.frequencyRangeKhz.min);
      const fMax = Math.max(fMin + 5, Math.min(200, profile.frequencyRangeKhz.max));
      setXMin(fMin);
      setXMax(fMax);
      setFixedParamValue(defaults.defaultSpeedMmS);
    }
  };

  useEffect(() => {
    if (!isTestGridModalOpen) return;
    const targetMachine: LaserMachineId =
      activeStationId && isLaserMachineId(activeStationId) ? activeStationId : 'CO2_LASER';
    setMachineId(targetMachine);
    setGridPasses(Math.max(1, passes || 1));
    setGridFocalOffset(Number.isFinite(focalOffsetMm) ? focalOffsetMm : 0);
    applyRecommendedRanges(targetMachine, xAxisParam);
    setPinnedCellKey(null);
    setHoveredCellKey(null);
    setStatusNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTestGridModalOpen]);

  const materialItem = useMemo(
    () => resolveMaterialItem(selectedMaterial, customMaterials),
    [selectedMaterial, customMaterials]
  );

  const gridConfig: MaterialTestGridConfig = useMemo(
    () => ({
      machineId,
      materialId: selectedMaterial,
      mode: processMode,
      rows,
      cols,
      xAxisParam,
      xMin,
      xMax,
      yMinPowerWatts,
      yMaxPowerWatts,
      fixedParamValue,
      cellSizeMm,
      cellGapMm,
      passes: gridPasses,
      focalOffsetMm: gridFocalOffset,
      calibrationProfile,
      customMaterials,
      includeLabels,
    }),
    [
      machineId,
      selectedMaterial,
      processMode,
      rows,
      cols,
      xAxisParam,
      xMin,
      xMax,
      yMinPowerWatts,
      yMaxPowerWatts,
      fixedParamValue,
      cellSizeMm,
      cellGapMm,
      gridPasses,
      gridFocalOffset,
      calibrationProfile,
      customMaterials,
      includeLabels,
    ]
  );

  const [gridResult, setGridResult] = useState<MaterialTestGridResult>(() =>
    generateMaterialTestGrid(gridConfig)
  );
  const [isGridComputing, setIsGridComputing] = useState(false);

  useEffect(() => {
    if (!isTestGridModalOpen) return;
    let cancelled = false;
    setIsGridComputing(true);
    runMaterialTestGridAsync(gridConfig)
      .then((res) => {
        if (!cancelled) setGridResult(res.data);
      })
      .catch(() => {
        if (!cancelled) setGridResult(generateMaterialTestGrid(gridConfig));
      })
      .finally(() => {
        if (!cancelled) setIsGridComputing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isTestGridModalOpen, gridConfig]);

  const gcodePreview = useMemo(
    () => exportTestGridToGcode(gridResult, { firmware }),
    [gridResult, firmware]
  );

  const maxHazInGrid = useMemo(
    () => Math.max(1, ...gridResult.cells.map((c) => c.hazWidthUm)),
    [gridResult]
  );

  const inspectedCell: TestGridCellResult | null = useMemo(() => {
    const targetKey = hoveredCellKey || pinnedCellKey;
    if (targetKey) {
      const found = gridResult.cells.find((c) => `${c.row}-${c.col}` === targetKey);
      if (found) return found;
    }
    return gridResult.sweetSpot ?? gridResult.cells[0] ?? null;
  }, [hoveredCellKey, pinnedCellKey, gridResult]);

  const handleAxisSwitch = (nextAxis: TestGridAxisParam) => {
    setXAxisParam(nextAxis);
    applyRecommendedRanges(machineId, nextAxis);
    setPinnedCellKey(null);
    setHoveredCellKey(null);
  };

  const handleMachineSwitch = (nextMachine: LaserMachineId) => {
    setMachineId(nextMachine);
    applyRecommendedRanges(nextMachine, xAxisParam);
    setPinnedCellKey(null);
    setHoveredCellKey(null);
  };

  const handleApplyCellToMachine = (cell: TestGridCellResult) => {
    setLaserPowerWatts(Number(cell.powerWatts.toFixed(1)));
    setScanSpeedMmS(Number(cell.speedMmS.toFixed(1)));
    setPulseFrequencyKhz(Number(cell.frequencyKhz.toFixed(1)));
    setFocalOffsetMm(Number(cell.focalOffsetMm.toFixed(2)));
    setPasses(cell.passes);
    setStatusNotice(`${cell.powerWatts.toFixed(1)}W · ${cell.speedMmS.toFixed(1)}mm/s đã nạp`);
  };

  const handleLoadGridOnBed = () => {
    const normalizedPaths = cadToNormalizedPoint2D(gridResult.toolpath, 100);
    setCustomToolpaths(normalizedPaths, `Test Grid ${gridResult.rows}x${gridResult.cols}`);
    setStatusNotice(`Đã nạp ${gridResult.rows}×${gridResult.cols} lên bàn 3D`);
  };

  const handleDownloadGcode = () => {
    const blob = new Blob([gcodePreview.gcode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phanulab-test-grid-${machineId.toLowerCase()}-${gridResult.rows}x${gridResult.cols}-${firmware.toLowerCase()}.gcode`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice(`Đã tải .GCODE (${firmware})`);
  };

  const rowsDescending = [...gridResult.grid].reverse();
  const machineTabs = (
    <SegmentedTabs<LaserMachineId>
      tabs={(['CO2_LASER', 'UV_LASER', 'FIBER_LASER'] as LaserMachineId[]).map((id) => ({
        id,
        label: STATIONS[id]?.shortName?.replace('Laser ', '') || id,
      }))}
      activeTab={machineId}
      onChange={handleMachineSwitch}
    />
  );

  return (
    <LabModalShell
      isOpen={previewOpen || isTestGridModalOpen}
      onClose={() => setTestGridModalOpen(false)}
      title="Material Test Grid"
      icon={<Grid3X3 className="w-4 h-4" />}
      badge={
        <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded-full bg-lab-accent/15 text-cyan-200 border border-lab-accent/35">
          {gridResult.rows}×{gridResult.cols} · {materialItem.name.split(' ')[0]}
        </span>
      }
      headerRight={machineTabs}
      maxWidthClass="max-w-6xl"
      heightClass="max-h-[92vh]"
      zIndexClass="z-[60]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5">
        {/* LEFT: Compact Parameter Sidebar */}
        <div className="lg:col-span-3 flex flex-col gap-3 lab-glass-subtle rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-wider font-medium text-lab-muted">
              Cấu hình {isGridComputing && '· Worker...'}
            </span>
            <button
              type="button"
              onClick={() => applyRecommendedRanges(machineId, xAxisParam)}
              className="text-[11px] px-2 py-0.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-300 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Chuẩn
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <CompactSlider label="Hàng Y" value={rows} min={2} max={10} onChange={setRows} />
            <CompactSlider label="Cột X" value={cols} min={2} max={10} onChange={setCols} />
          </div>

          <SegmentedTabs<TestGridAxisParam>
            fullWidth
            tabs={[
              { id: 'speed', label: 'P × v' },
              { id: 'frequency', label: 'P × f' },
            ]}
            activeTab={xAxisParam}
            onChange={handleAxisSwitch}
          />

          <div className="grid grid-cols-2 gap-2">
            <InlineUnitNumberInput
              label="P min"
              value={yMinPowerWatts}
              unit="W"
              min={0.5}
              max={calibrationProfile.nominalPowerWatts}
              onChange={setYMinPowerWatts}
            />
            <InlineUnitNumberInput
              label="P max"
              value={yMaxPowerWatts}
              unit="W"
              min={1}
              max={calibrationProfile.nominalPowerWatts}
              onChange={setYMaxPowerWatts}
            />
            <InlineUnitNumberInput
              label={xAxisParam === 'speed' ? 'v min' : 'f min'}
              value={xMin}
              unit={xAxisParam === 'speed' ? 'mm/s' : 'kHz'}
              min={0.5}
              step={xAxisParam === 'speed' ? 2 : 5}
              onChange={setXMin}
            />
            <InlineUnitNumberInput
              label={xAxisParam === 'speed' ? 'v max' : 'f max'}
              value={xMax}
              unit={xAxisParam === 'speed' ? 'mm/s' : 'kHz'}
              min={1}
              step={xAxisParam === 'speed' ? 2 : 5}
              onChange={setXMax}
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <InlineUnitNumberInput
              label={xAxisParam === 'speed' ? 'f cố định' : 'v cố định'}
              value={fixedParamValue}
              unit={xAxisParam === 'speed' ? 'kHz' : 'mm/s'}
              min={1}
              step={5}
              onChange={setFixedParamValue}
            />
            <InlineUnitNumberInput
              label="Pass"
              value={gridPasses}
              unit="×"
              min={1}
              max={20}
              onChange={setGridPasses}
            />
            <InlineUnitNumberInput
              label="Δz"
              value={gridFocalOffset}
              unit="mm"
              min={-5}
              max={5}
              step={0.5}
              onChange={setGridFocalOffset}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <InlineUnitNumberInput label="Cỡ ô" value={cellSizeMm} unit="mm" min={2} max={25} onChange={setCellSizeMm} />
            <InlineUnitNumberInput label="Khe ô" value={cellGapMm} unit="mm" min={0.5} max={15} step={0.5} onChange={setCellGapMm} />
          </div>

          <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer pt-1">
            <span>Khắc nhãn X/Y</span>
            <input
              type="checkbox"
              checked={includeLabels}
              onChange={(e) => setIncludeLabels(e.target.checked)}
              className="accent-cyan-400"
            />
          </label>

          <div className="pt-2 border-t border-white/[0.08] flex flex-col gap-2 mt-auto">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-400">
                {gridResult.toolpath.bboxMm.widthMm.toFixed(0)}×{gridResult.toolpath.bboxMm.heightMm.toFixed(0)}mm
              </span>
              <select
                value={firmware}
                onChange={(e) => setFirmware(e.target.value as GcodeFirmware)}
                className="bg-lab-bg border border-white/[0.1] rounded-lg px-2 py-1 text-[11px] text-cyan-200"
              >
                <option value="GRBL">GRBL</option>
                <option value="MARLIN">Marlin</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleLoadGridOnBed}
                className="py-2 px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-cyan-200 text-xs font-medium flex items-center justify-center gap-1"
              >
                <Upload className="w-3.5 h-3.5" /> Nạp 3D
              </button>
              <button
                type="button"
                onClick={handleDownloadGcode}
                className="py-2 px-2.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> G-Code
              </button>
            </div>
          </div>
        </div>

        {/* CENTER: Dominant Heatmap Matrix */}
        <div className="lg:col-span-6 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedTabs<HeatmapMetricView>
              tabs={[
                { id: 'quality', label: 'Chất lượng' },
                { id: 'depth', label: 'Độ sâu' },
                { id: 'haz', label: 'HAZ' },
              ]}
              activeTab={heatmapView}
              onChange={setHeatmapView}
            />

            <div className="flex items-center gap-2 font-mono tabular-nums text-[11px]">
              <span className="text-emerald-300">Xuyên {gridResult.summary.cutThroughCount}</span>
              <span className="text-cyan-300">Sạch {gridResult.summary.cleanCount}</span>
              <span className="text-amber-300">Cháy {gridResult.summary.charredOrBurrCount}</span>
            </div>
          </div>

          {/* 1-Line Sweet Spot Banner */}
          {gridResult.sweetSpot && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/35 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0 font-mono tabular-nums">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-emerald-200 font-semibold">
                  Sweet Spot {gridResult.sweetSpot.qualityScore}/100
                </span>
                <span className="text-slate-300 truncate">
                  {gridResult.sweetSpot.powerWatts.toFixed(0)}W · {gridResult.sweetSpot.speedMmS.toFixed(0)}mm/s
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!gridResult.sweetSpot) return;
                  setPinnedCellKey(`${gridResult.sweetSpot.row}-${gridResult.sweetSpot.col}`);
                  handleApplyCellToMachine(gridResult.sweetSpot);
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[11px] shrink-0"
              >
                Dùng ngay
              </button>
            </div>
          )}

          {/* Matrix Heatmap Viewport */}
          <div className="flex-1 lab-glass-subtle rounded-2xl p-3 flex flex-col justify-center overflow-x-auto">
            <div className="flex items-stretch">
              <div className="flex items-center justify-center pr-1.5">
                <span className="-rotate-90 whitespace-nowrap text-[10px] font-mono text-lab-muted uppercase tracking-wider">
                  P (W)
                </span>
              </div>
              <div className="flex-1 space-y-1.5">
                {rowsDescending.map((rowCells) => {
                  const rowIdx = rowCells[0]?.row ?? 0;
                  const rowPower = rowCells[0]?.powerWatts ?? 0;
                  return (
                    <div key={rowIdx} className="flex items-center gap-1.5">
                      <div className="w-10 shrink-0 text-right pr-1 text-[10px] font-mono tabular-nums text-slate-400">
                        {rowPower.toFixed(0)}W
                      </div>
                      <div
                        className="flex-1 grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${gridResult.cols}, minmax(0, 1fr))` }}
                      >
                        {rowCells.map((cell) => {
                          const key = `${cell.row}-${cell.col}`;
                          const style = getCellBackgroundStyle(cell, heatmapView, maxHazInGrid);
                          const isSelected =
                            inspectedCell?.row === cell.row && inspectedCell?.col === cell.col;
                          const metric = !cell.isAboveAblationThreshold
                            ? '—'
                            : heatmapView === 'depth'
                              ? `${cell.cutThroughPercentage.toFixed(0)}%`
                              : heatmapView === 'haz'
                                ? `${cell.hazWidthUm.toFixed(0)}`
                                : `${cell.qualityScore.toFixed(0)}`;

                          return (
                            <button
                              key={key}
                              type="button"
                              onMouseEnter={() => setHoveredCellKey(key)}
                              onMouseLeave={() => setHoveredCellKey(null)}
                              onClick={() => setPinnedCellKey(key)}
                              title={`${cell.powerWatts}W · ${cell.speedMmS}mm/s · ${cell.actualDepthMm.toFixed(2)}mm`}
                              className={`relative aspect-square rounded-lg border text-[10px] font-mono tabular-nums flex flex-col items-center justify-center transition-all ${style.bg} ${style.border} ${style.text} ${
                                isSelected ? 'ring-2 ring-white scale-[1.04] z-10' : 'hover:scale-[1.02]'
                              }`}
                            >
                              {cell.isSweetSpot && (
                                <Sparkles className="w-2.5 h-2.5 text-amber-300 absolute top-0.5 right-0.5" />
                              )}
                              <span className="font-semibold leading-none">{metric}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div className="flex items-center gap-1.5 pt-1">
                  <div className="w-10 shrink-0" />
                  <div
                    className="flex-1 grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${gridResult.cols}, minmax(0, 1fr))` }}
                  >
                    {gridResult.xValues.map((val, cIdx) => (
                      <div key={cIdx} className="text-center text-[10px] font-mono tabular-nums text-slate-400 truncate">
                        {val >= 10 ? val.toFixed(0) : val.toFixed(1)}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Cell Inspector Cross-Section & Metrics */}
        <div className="lg:col-span-3 flex flex-col gap-3 lab-glass-subtle rounded-2xl p-3.5">
          {inspectedCell ? (
            <>
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-amber-300 font-semibold">
                  Ô [{inspectedCell.row + 1},{inspectedCell.col + 1}]
                </span>
                <span className="text-slate-400">{EDGE_STATUS_LABEL[inspectedCell.edgeStatus]}</span>
              </div>

              <KerfCrossSectionSvg cell={inspectedCell} materialColor={materialItem.color} />

              <div className="grid grid-cols-2 gap-2">
                <MetricTile label="Công suất" value={inspectedCell.powerWatts.toFixed(1)} unit="W" valueClassName="text-amber-300" />
                <MetricTile label="Tốc độ" value={inspectedCell.speedMmS.toFixed(0)} unit="mm/s" valueClassName="text-cyan-300" />
                <MetricTile label="Độ sâu" value={inspectedCell.actualDepthMm.toFixed(2)} unit="mm" valueClassName="text-emerald-300" />
                <MetricTile label="Kerf" value={inspectedCell.kerfWidthMm.toFixed(3)} unit="mm" />
                <MetricTile label="HAZ" value={inspectedCell.hazWidthUm.toFixed(0)} unit="µm" valueClassName="text-amber-300" />
                <MetricTile label="Ra" value={inspectedCell.physics.surfaceRoughnessRaUm.toFixed(1)} unit="µm" />
              </div>

              <button
                type="button"
                onClick={() => handleApplyCellToMachine(inspectedCell)}
                className="mt-auto w-full py-2 px-3 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Zap className="w-3.5 h-3.5" /> Nạp thông số ô này
              </button>
            </>
          ) : null}

          {statusNotice && (
            <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[11px] text-emerald-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{statusNotice}</span>
            </div>
          )}

          <div className="text-[10px] font-mono text-slate-500 flex items-center gap-1.5">
            <Cpu className="w-3 h-3" />
            <span>
              {gcodePreview.validation.valid
                ? `${firmware} · ~${gcodePreview.estimatedSeconds.toFixed(0)}s`
                : `Lỗi G-code (${gcodePreview.validation.errors.length})`}
            </span>
          </div>
        </div>
      </div>
    </LabModalShell>
  );
};
