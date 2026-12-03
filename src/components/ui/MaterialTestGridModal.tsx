import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  Flame,
  Grid3X3,
  Layers,
  RotateCcw,
  Sliders,
  Sparkles,
  Upload,
  X,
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

type HeatmapMetricView = 'quality' | 'depth' | 'haz';

const EDGE_STATUS_LABEL: Record<TestGridCellResult['edgeStatus'], string> = {
  clean: 'Sạch / Sắc nét',
  charring: 'Cháy xém (Charring)',
  melting_burr: 'Nóng chảy / Bavia',
  cracking: 'Rạn nứt sốc nhiệt',
  insufficient_energy: 'Chưa đủ ngưỡng bốc bay',
};

function getCellBackgroundStyle(
  cell: TestGridCellResult,
  view: HeatmapMetricView,
  maxHazInGrid: number
): { bg: string; border: string; text: string } {
  if (!cell.isAboveAblationThreshold) {
    return {
      bg: 'bg-slate-900/90',
      border: 'border-slate-800',
      text: 'text-slate-500',
    };
  }

  if (view === 'depth') {
    const pct = Math.min(100, cell.cutThroughPercentage);
    if (cell.isCutThrough && cell.edgeStatus === 'clean') {
      return { bg: 'bg-emerald-600/80', border: 'border-emerald-400', text: 'text-white' };
    }
    if (cell.isCutThrough) {
      return { bg: 'bg-amber-600/75', border: 'border-amber-400', text: 'text-white' };
    }
    if (pct >= 65) {
      return { bg: 'bg-cyan-700/70', border: 'border-cyan-500/70', text: 'text-cyan-50' };
    }
    if (pct >= 30) {
      return { bg: 'bg-sky-800/60', border: 'border-sky-600/60', text: 'text-sky-100' };
    }
    return { bg: 'bg-indigo-950/75', border: 'border-indigo-700/60', text: 'text-indigo-200' };
  }

  if (view === 'haz') {
    const ratio = maxHazInGrid > 0 ? cell.hazWidthUm / maxHazInGrid : 0;
    if (ratio <= 0.25) {
      return { bg: 'bg-emerald-700/70', border: 'border-emerald-400/80', text: 'text-emerald-50' };
    }
    if (ratio <= 0.55) {
      return { bg: 'bg-amber-700/70', border: 'border-amber-400/80', text: 'text-amber-50' };
    }
    return { bg: 'bg-rose-700/75', border: 'border-rose-400/80', text: 'text-rose-50' };
  }

  // Default: 'quality' view
  if (cell.edgeStatus === 'cracking') {
    return { bg: 'bg-rose-900/75', border: 'border-rose-500', text: 'text-rose-100' };
  }
  if (cell.edgeStatus === 'charring') {
    return { bg: 'bg-amber-900/75', border: 'border-amber-500/80', text: 'text-amber-100' };
  }
  if (cell.edgeStatus === 'melting_burr') {
    return { bg: 'bg-orange-900/75', border: 'border-orange-500/80', text: 'text-orange-100' };
  }
  if (cell.isCutThrough && cell.edgeStatus === 'clean') {
    return { bg: 'bg-emerald-700/85', border: 'border-emerald-400', text: 'text-white' };
  }
  if (cell.qualityScore >= 65) {
    return { bg: 'bg-cyan-700/80', border: 'border-cyan-400/90', text: 'text-cyan-50' };
  }
  if (cell.qualityScore >= 35) {
    return { bg: 'bg-sky-800/70', border: 'border-sky-500/70', text: 'text-sky-100' };
  }
  return { bg: 'bg-slate-800/90', border: 'border-slate-600/80', text: 'text-slate-200' };
}

interface CrossSectionSvgProps {
  cell: TestGridCellResult;
  materialColor: string;
}

const KerfCrossSectionSvg: React.FC<CrossSectionSvgProps> = ({ cell, materialColor }) => {
  const width = 340;
  const height = 176;
  const plateLeft = 40;
  const plateRight = 300;
  const plateWidth = plateRight - plateLeft;
  const plateTopY = 58;
  const maxPlateVisualH = 74;

  const thicknessMm = Math.max(0.2, cell.targetThicknessMm);
  const depthMm = Math.min(thicknessMm, Math.max(0, cell.actualDepthMm));
  const depthRatio = Math.min(1, depthMm / thicknessMm);
  const plateBottomY = plateTopY + maxPlateVisualH;
  const grooveBottomY = plateTopY + depthRatio * maxPlateVisualH;

  // Map mm kerf/HAZ nicely into SVG pixel width while preserving qualitative comparison
  const mmToPx = 28;
  const kerfHalfPx = Math.max(3, Math.min(48, (cell.kerfWidthMm * mmToPx) / 2));
  const topKerfHalfPx = cell.isAboveAblationThreshold ? kerfHalfPx * 1.18 : 2;
  const botKerfHalfPx = cell.isCutThrough
    ? Math.max(2.5, kerfHalfPx * 0.72)
    : cell.isAboveAblationThreshold
      ? Math.max(2, kerfHalfPx * 0.45)
      : 1;
  const hazExtraPx = Math.max(
    4,
    Math.min(54, (cell.hazWidthUm / 1000) * mmToPx * 1.35)
  );
  const cx = (plateLeft + plateRight) / 2;

  const hazFill =
    cell.edgeStatus === 'cracking'
      ? '#f43f5e'
      : cell.edgeStatus === 'charring'
        ? '#78350f'
        : cell.edgeStatus === 'melting_burr'
          ? '#ea580c'
          : '#f59e0b';

  const hazOpacity = !cell.isAboveAblationThreshold
    ? 0.08
    : cell.edgeStatus === 'clean'
      ? 0.25
      : 0.52;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-44 rounded-xl bg-slate-950/90 border border-slate-800 select-none"
      role="img"
      aria-label="Mặt cắt rãnh khắc và vùng ảnh hưởng nhiệt HAZ"
    >
      <defs>
        <linearGradient id="beamGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id="hazGlow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={hazFill} stopOpacity="0" />
          <stop offset="35%" stopColor={hazFill} stopOpacity={hazOpacity} />
          <stop offset="50%" stopColor={hazFill} stopOpacity={Math.min(0.8, hazOpacity + 0.15)} />
          <stop offset="65%" stopColor={hazFill} stopOpacity={hazOpacity} />
          <stop offset="100%" stopColor={hazFill} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Grid lines */}
      <line x1={16} y1={plateTopY} x2={width - 16} y2={plateTopY} stroke="#1e293b" strokeDasharray="3 3" />
      <line x1={16} y1={plateBottomY} x2={width - 16} y2={plateBottomY} stroke="#1e293b" strokeDasharray="3 3" />

      {/* Incoming converging laser beam */}
      <polygon
        points={`${cx - topKerfHalfPx * 2.1},6 ${cx + topKerfHalfPx * 2.1},6 ${cx + topKerfHalfPx},${plateTopY} ${cx - topKerfHalfPx},${plateTopY}`}
        fill="url(#beamGrad)"
      />
      <line
        x1={cx}
        y1={4}
        x2={cx}
        y2={cell.isAboveAblationThreshold ? grooveBottomY : plateTopY}
        stroke="#67e8f9"
        strokeWidth={1.2}
        strokeDasharray="4 2"
      />

      {/* Material Cross Section Base Plate */}
      <rect
        x={plateLeft}
        y={plateTopY}
        width={plateWidth}
        height={maxPlateVisualH}
        rx={3}
        fill={materialColor || '#64748b'}
        fillOpacity={0.34}
        stroke="#475569"
        strokeWidth={1.2}
      />

      {/* Heat-Affected Zone (HAZ) halo around the cut */}
      {cell.isAboveAblationThreshold && (
        <polygon
          points={`${cx - topKerfHalfPx - hazExtraPx},${plateTopY} ${cx + topKerfHalfPx + hazExtraPx},${plateTopY} ${cx + botKerfHalfPx + hazExtraPx * 0.8},${Math.min(plateBottomY, grooveBottomY + 8)} ${cx - botKerfHalfPx - hazExtraPx * 0.8},${Math.min(plateBottomY, grooveBottomY + 8)}`}
          fill="url(#hazGlow)"
        />
      )}

      {/* Ablated Kerf Groove / Cut */}
      {cell.isAboveAblationThreshold && (
        <polygon
          points={`${cx - topKerfHalfPx},${plateTopY} ${cx + topKerfHalfPx},${plateTopY} ${cx + botKerfHalfPx},${grooveBottomY} ${cx - botKerfHalfPx},${grooveBottomY}`}
          fill="#020617"
          stroke={cell.edgeStatus === 'clean' ? '#34d399' : '#fbbf24'}
          strokeWidth={1.2}
        />
      )}

      {/* Melting burr droplets on edges if applicable */}
      {cell.edgeStatus === 'melting_burr' && (
        <>
          <circle cx={cx - topKerfHalfPx - 2} cy={plateTopY - 1} r={3} fill="#fb923c" />
          <circle cx={cx + topKerfHalfPx + 2} cy={plateTopY - 1} r={3} fill="#fb923c" />
          {cell.isCutThrough && (
            <>
              <circle cx={cx - botKerfHalfPx - 1} cy={plateBottomY + 2} r={2.8} fill="#fb923c" />
              <circle cx={cx + botKerfHalfPx + 1} cy={plateBottomY + 2} r={2.8} fill="#fb923c" />
            </>
          )}
        </>
      )}

      {/* Thermal shock micro-cracks if cracking */}
      {cell.edgeStatus === 'cracking' && (
        <g stroke="#fb7185" strokeWidth={1.3} fill="none">
          <polyline
            points={`${cx - topKerfHalfPx - 2},${plateTopY + 12} ${cx - topKerfHalfPx - 14},${plateTopY + 22} ${cx - topKerfHalfPx - 22},${plateTopY + 18}`}
          />
          <polyline
            points={`${cx + topKerfHalfPx + 2},${plateTopY + 16} ${cx + topKerfHalfPx + 15},${plateTopY + 28} ${cx + topKerfHalfPx + 26},${plateTopY + 24}`}
          />
        </g>
      )}

      {/* Dimension Labels */}
      <text x={14} y={plateTopY + maxPlateVisualH / 2 + 4} fill="#94a3b8" fontSize="10" fontFamily="monospace">
        {thicknessMm.toFixed(1)}mm
      </text>
      <text x={cx + topKerfHalfPx + 8} y={24} fill="#67e8f9" fontSize="10" fontFamily="monospace">
        w_kerf {cell.kerfWidthMm.toFixed(3)}mm
      </text>
      <text x={plateLeft} y={plateBottomY + 22} fill="#cbd5e1" fontSize="10" fontFamily="monospace">
        {cell.isCutThrough
          ? 'Xuyên thấu 100%'
          : `Độ sâu ${cell.actualDepthMm.toFixed(2)}/${thicknessMm.toFixed(1)}mm (${cell.cutThroughPercentage.toFixed(0)}%)`}
      </text>
      <text x={plateRight - 2} y={plateBottomY + 22} textAnchor="end" fill="#fbbf24" fontSize="10" fontFamily="monospace">
        HAZ {cell.hazWidthUm.toFixed(1)}µm
      </text>
    </svg>
  );
};

export const MaterialTestGridModal: React.FC = () => {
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

  const applyRecommendedRanges = (
    targetMachine: LaserMachineId,
    nextXAxis: TestGridAxisParam
  ) => {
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

  // Sync defaults when opening modal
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
        if (!cancelled) {
          setGridResult(res.data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGridResult(generateMaterialTestGrid(gridConfig));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsGridComputing(false);
        }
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

  if (!isTestGridModalOpen) return null;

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
    setStatusNotice(
      `Đã áp dụng ô [Hàng ${cell.row + 1}, Cột ${cell.col + 1}]: ${cell.powerWatts.toFixed(1)}W · ${cell.speedMmS.toFixed(1)}mm/s · ${cell.frequencyKhz.toFixed(1)}kHz.`
    );
  };

  const handleLoadGridOnBed = () => {
    const normalizedPaths = cadToNormalizedPoint2D(gridResult.toolpath, 100);
    setCustomToolpaths(normalizedPaths, `Test Grid ${gridResult.rows}x${gridResult.cols}`);
    setStatusNotice(
      `Đã nạp ma trận ${gridResult.rows}×${gridResult.cols} (${gridResult.toolpath.bboxMm.widthMm.toFixed(0)}×${gridResult.toolpath.bboxMm.heightMm.toFixed(0)} mm) lên bàn cắt 3D.`
    );
  };

  const handleDownloadGcode = () => {
    const blob = new Blob([gcodePreview.gcode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phanulab-test-grid-${machineId.toLowerCase()}-${gridResult.rows}x${gridResult.cols}-${firmware.toLowerCase()}.gcode`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice(
      `Đã xuất file .GCODE (${firmware}, ${gcodePreview.gcode.split('\n').length} dòng, ~${gcodePreview.estimatedSeconds.toFixed(0)}s chạy thử).`
    );
  };

  const rowsDescending = [...gridResult.grid].reverse();

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 md:p-6">
      <div className="w-full max-w-6xl max-h-[92vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/40">
              <Grid3X3 className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-bold tracking-wide flex items-center gap-2">
                <span>Bảng Thử Thông Số Vật Liệu (Material Test Grid)</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {gridResult.rows}×{gridResult.cols} Ma trận
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Vật liệu: <span className="text-slate-200 font-semibold">{materialItem.name}</span> · Chế độ:{' '}
                <span className="text-cyan-300 font-mono">{String(processMode)}</span> · Hồ sơ máy:{' '}
                <span className="text-amber-300 font-mono">{calibrationProfile.name}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {(['CO2_LASER', 'UV_LASER', 'FIBER_LASER'] as LaserMachineId[]).map((id) => (
              <button
                key={id}
                onClick={() => handleMachineSwitch(id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-all ${
                  machineId === id
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                    : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                {STATIONS[id]?.shortName || id}
              </button>
            ))}
            <button
              onClick={() => setTestGridModalOpen(false)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 ml-2"
              aria-label="Đóng bảng thử thông số"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 md:p-5">
          {/* Left Panel: Matrix Parameters */}
          <div className="lg:col-span-4 space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5" /> Cấu hình ma trận
                {isGridComputing && (
                  <span className="ml-1 px-1.5 py-0.5 rounded bg-cyan-500/20 text-[9px] text-cyan-200 animate-pulse">
                    Worker...
                  </span>
                )}
              </span>
              <button
                onClick={() => applyRecommendedRanges(machineId, xAxisParam)}
                className="text-[11px] px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Dải gợi ý
              </button>
            </div>

            {/* Rows & Cols */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Số hàng Y (Công suất): <span className="text-cyan-300 font-mono">{rows}</span>
                </label>
                <input
                  type="range"
                  min={2}
                  max={10}
                  value={rows}
                  onChange={(e) => setRows(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Số cột X ({xAxisParam === 'speed' ? 'Tốc độ' : 'Tần số'}):{' '}
                  <span className="text-cyan-300 font-mono">{cols}</span>
                </label>
                <input
                  type="range"
                  min={2}
                  max={10}
                  value={cols}
                  onChange={(e) => setCols(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>

            {/* X-Axis Parameter Selector */}
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Tham số trục X</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleAxisSwitch('speed')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-all ${
                    xAxisParam === 'speed'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Power × Speed
                </button>
                <button
                  onClick={() => handleAxisSwitch('frequency')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-all ${
                    xAxisParam === 'frequency'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Power × Frequency
                </button>
              </div>
            </div>

            {/* Power Range */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Công suất Min (W)</label>
                <input
                  type="number"
                  min={0.5}
                  max={calibrationProfile.nominalPowerWatts}
                  step={1}
                  value={yMinPowerWatts}
                  onChange={(e) => setYMinPowerWatts(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Công suất Max (W)</label>
                <input
                  type="number"
                  min={1}
                  max={calibrationProfile.nominalPowerWatts}
                  step={1}
                  value={yMaxPowerWatts}
                  onChange={(e) => setYMaxPowerWatts(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            {/* X-axis Range */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  {xAxisParam === 'speed' ? 'Tốc độ Min (mm/s)' : 'Tần số Min (kHz)'}
                </label>
                <input
                  type="number"
                  min={0.5}
                  step={xAxisParam === 'speed' ? 2 : 5}
                  value={xMin}
                  onChange={(e) => setXMin(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  {xAxisParam === 'speed' ? 'Tốc độ Max (mm/s)' : 'Tần số Max (kHz)'}
                </label>
                <input
                  type="number"
                  min={1}
                  step={xAxisParam === 'speed' ? 2 : 5}
                  value={xMax}
                  onChange={(e) => setXMax(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            {/* Fixed Parameter, Passes, Focal Offset */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  {xAxisParam === 'speed' ? 'Tần số cố định (kHz)' : 'Tốc độ cố định (mm/s)'}
                </label>
                <input
                  type="number"
                  min={1}
                  step={5}
                  value={fixedParamValue}
                  onChange={(e) => setFixedParamValue(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Số lượt (Pass)</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={gridPasses}
                  onChange={(e) => setGridPasses(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Lệch Δz (mm)</label>
                <input
                  type="number"
                  min={-5}
                  max={5}
                  step={0.5}
                  value={gridFocalOffset}
                  onChange={(e) => setGridFocalOffset(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            {/* Cell Geometry + Labels */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Cạnh ô vuông (mm)</label>
                <input
                  type="number"
                  min={2}
                  max={25}
                  step={1}
                  value={cellSizeMm}
                  onChange={(e) => setCellSizeMm(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Khoảng cách ô (mm)</label>
                <input
                  type="number"
                  min={0.5}
                  max={15}
                  step={0.5}
                  value={cellGapMm}
                  onChange={(e) => setCellGapMm(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeLabels}
                  onChange={(e) => setIncludeLabels(e.target.checked)}
                  className="rounded border-slate-600 accent-cyan-400"
                />
                <span>Khắc nhãn giá trị trục X/Y (.GCODE / 3D)</span>
              </label>
            </div>

            {/* G-code Export Controls */}
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">
                  Kích thước phôi:{' '}
                  <span className="text-slate-200 font-mono">
                    {gridResult.toolpath.bboxMm.widthMm.toFixed(1)}×{gridResult.toolpath.bboxMm.heightMm.toFixed(1)} mm
                  </span>
                </span>
                <select
                  value={firmware}
                  onChange={(e) => setFirmware(e.target.value as GcodeFirmware)}
                  className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-xs font-mono text-cyan-200"
                >
                  <option value="GRBL">GRBL (G21/M4)</option>
                  <option value="MARLIN">Marlin (M3/S255)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleLoadGridOnBed}
                  className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                >
                  <Upload className="w-3.5 h-3.5" /> Nạp lên bàn 3D
                </button>
                <button
                  onClick={handleDownloadGcode}
                  className="py-2 px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border border-emerald-500/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                >
                  <Download className="w-3.5 h-3.5" /> Tải .GCODE
                </button>
              </div>
            </div>
          </div>

          {/* Center Panel: Interactive Heatmap + Sweet Spot Banner */}
          <div className="lg:col-span-5 flex flex-col space-y-3">
            {/* Sweet Spot Callout */}
            <div
              className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${
                gridResult.sweetSpot
                  ? 'bg-emerald-950/35 border-emerald-500/50'
                  : 'bg-amber-950/30 border-amber-500/40'
              }`}
            >
              <div className="space-y-1">
                <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>
                    {gridResult.sweetSpot
                      ? `Sweet Spot Đề Xuất (${gridResult.sweetSpot.qualityScore}/100)`
                      : 'Chưa tìm thấy Sweet Spot'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {gridResult.sweetSpotReason}
                </p>
              </div>
              {gridResult.sweetSpot && (
                <button
                  onClick={() => {
                    if (gridResult.sweetSpot) {
                      setPinnedCellKey(`${gridResult.sweetSpot.row}-${gridResult.sweetSpot.col}`);
                      handleApplyCellToMachine(gridResult.sweetSpot);
                    }
                  }}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] transition-all"
                >
                  Dùng ngay
                </button>
              )}
            </div>

            {/* View Switcher + Summary Counts */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                {(
                  [
                    ['quality', 'Chất lượng'],
                    ['depth', 'Độ sâu'],
                    ['haz', 'Vùng nhiệt HAZ'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setHeatmapView(key)}
                    className={`px-2 py-1 rounded-md font-medium transition-all ${
                      heatmapView === key
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center space-x-2 font-mono text-slate-400">
                <span className="text-emerald-300">Xuyên: {gridResult.summary.cutThroughCount}</span>
                <span className="text-cyan-300">Sạch: {gridResult.summary.cleanCount}</span>
                <span className="text-amber-300">Cháy: {gridResult.summary.charredOrBurrCount}</span>
              </div>
            </div>

            {/* 2D Matrix Grid */}
            <div className="flex-1 bg-slate-950/75 border border-slate-800 rounded-xl p-3 flex flex-col justify-center overflow-x-auto">
              <div className="flex items-stretch">
                {/* Y-axis label */}
                <div className="flex items-center justify-center pr-1.5">
                  <span className="-rotate-90 whitespace-nowrap text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                    Công suất (W)
                  </span>
                </div>
                <div className="flex-1">
                  <div className="space-y-1.5">
                    {rowsDescending.map((rowCells) => {
                      const rowIdx = rowCells[0]?.row ?? 0;
                      const rowPower = rowCells[0]?.powerWatts ?? 0;
                      return (
                        <div key={rowIdx} className="flex items-center gap-1.5">
                          <div className="w-11 shrink-0 text-right pr-1 text-[10px] font-mono text-slate-400">
                            {rowPower.toFixed(0)}W
                          </div>
                          <div
                            className="flex-1 grid gap-1.5"
                            style={{
                              gridTemplateColumns: `repeat(${gridResult.cols}, minmax(0, 1fr))`,
                            }}
                          >
                            {rowCells.map((cell) => {
                              const key = `${cell.row}-${cell.col}`;
                              const style = getCellBackgroundStyle(cell, heatmapView, maxHazInGrid);
                              const isSelected =
                                inspectedCell?.row === cell.row && inspectedCell?.col === cell.col;

                              const primaryMetric =
                                !cell.isAboveAblationThreshold
                                  ? '<Fth'
                                  : heatmapView === 'depth'
                                    ? cell.isCutThrough
                                      ? '100%'
                                      : `${cell.cutThroughPercentage.toFixed(0)}%`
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
                                  title={`P=${cell.powerWatts}W, v=${cell.speedMmS}mm/s, f=${cell.frequencyKhz}kHz | Độ sâu ${cell.actualDepthMm.toFixed(2)}mm | Điểm ${cell.qualityScore}`}
                                  className={`relative aspect-square rounded-lg border text-[10px] font-mono flex flex-col items-center justify-center transition-all ${style.bg} ${style.border} ${style.text} ${
                                    isSelected
                                      ? 'ring-2 ring-white scale-[1.04] z-10 shadow-lg'
                                      : 'hover:scale-[1.03]'
                                  }`}
                                >
                                  {cell.isSweetSpot && (
                                    <Sparkles className="w-3 h-3 text-amber-300 absolute top-0.5 right-0.5" />
                                  )}
                                  <span className="font-bold leading-none">{primaryMetric}</span>
                                  {cell.isCutThrough && heatmapView === 'quality' && (
                                    <span className="text-[8px] opacity-85 mt-0.5">CUT</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* X-axis tick values */}
                  <div className="flex items-center gap-1.5 mt-2">
                    <div className="w-11 shrink-0" />
                    <div
                      className="flex-1 grid gap-1.5"
                      style={{
                        gridTemplateColumns: `repeat(${gridResult.cols}, minmax(0, 1fr))`,
                      }}
                    >
                      {gridResult.xValues.map((val, cIdx) => (
                        <div
                          key={cIdx}
                          className="text-center text-[10px] font-mono text-slate-400 truncate"
                        >
                          {val >= 10 ? val.toFixed(0) : val.toFixed(1)}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="text-center text-[10px] font-mono text-slate-400 uppercase tracking-wider mt-1">
                    {xAxisParam === 'speed' ? 'Tốc độ quét (mm/s)' : 'Tần số xung (kHz)'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Inspected Cell Cross-Section & Apply Button */}
          <div className="lg:col-span-3 flex flex-col space-y-3 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Mô phỏng mặt cắt
              </span>
              {inspectedCell && (
                <span className="text-[11px] font-mono text-slate-400">
                  Ô [{inspectedCell.row + 1}, {inspectedCell.col + 1}]
                  {inspectedCell.isSweetSpot ? ' ★' : ''}
                </span>
              )}
            </div>

            {inspectedCell ? (
              <>
                <KerfCrossSectionSvg
                  cell={inspectedCell}
                  materialColor={materialItem.color}
                />

                <div className="space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2 font-mono">
                    <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
                      <div className="text-[10px] text-slate-400">Công suất / Tốc độ</div>
                      <div className="text-cyan-300 font-bold">
                        {inspectedCell.powerWatts.toFixed(1)}W · {inspectedCell.speedMmS.toFixed(1)}mm/s
                      </div>
                    </div>
                    <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
                      <div className="text-[10px] text-slate-400">Tần số / Tiêu cự</div>
                      <div className="text-slate-200 font-bold">
                        {inspectedCell.frequencyKhz.toFixed(1)}kHz · Δz {inspectedCell.focalOffsetMm}
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Fluence F / F_th:</span>
                      <span
                        className={
                          inspectedCell.isAboveAblationThreshold
                            ? 'text-emerald-300'
                            : 'text-rose-400'
                        }
                      >
                        {inspectedCell.physics.absorbedFluenceJPerCm2.toFixed(2)} /{' '}
                        {inspectedCell.physics.ablationThresholdFthJPerCm2.toFixed(2)} J/cm²
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Độ sâu / Phôi:</span>
                      <span className="text-slate-100">
                        {inspectedCell.actualDepthMm.toFixed(2)} /{' '}
                        {inspectedCell.targetThicknessMm.toFixed(2)} mm (
                        {inspectedCell.cutThroughPercentage.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Bề rộng Kerf / HAZ:</span>
                      <span className="text-amber-300">
                        {inspectedCell.kerfWidthMm.toFixed(3)} mm · {inspectedCell.hazWidthUm.toFixed(1)} µm
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Độ nhám Ra / Điểm:</span>
                      <span className="text-cyan-300">
                        {inspectedCell.physics.surfaceRoughnessRaUm.toFixed(1)} µm ·{' '}
                        {inspectedCell.qualityScore}/100
                      </span>
                    </div>
                    <div className="pt-1 border-t border-slate-800 flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Flame className="w-3 h-3 text-amber-400" /> Mép cắt:
                      </span>
                      <span
                        className={`font-semibold ${
                          inspectedCell.edgeStatus === 'clean'
                            ? 'text-emerald-300'
                            : inspectedCell.edgeStatus === 'insufficient_energy'
                              ? 'text-slate-400'
                              : 'text-rose-300'
                        }`}
                      >
                        {EDGE_STATUS_LABEL[inspectedCell.edgeStatus]}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => handleApplyCellToMachine(inspectedCell)}
                  className="mt-auto w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-bold text-xs shadow-lg flex items-center justify-center gap-2 transition-all"
                >
                  <Zap className="w-4 h-4" /> Áp dụng thông số ô này vào máy
                </button>
              </>
            ) : (
              <div className="text-xs text-slate-400 py-8 text-center">
                Rê chuột hoặc bấm vào một ô để xem mô phỏng mặt cắt và thông số.
              </div>
            )}

            {statusNotice && (
              <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-[11px] text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{statusNotice}</span>
              </div>
            )}

            <div className="text-[10px] text-slate-500 font-mono flex items-center gap-1.5 pt-1">
              <Cpu className="w-3.5 h-3.5" />
              <span>
                {gcodePreview.validation.valid
                  ? `G-code sẵn sàng (${firmware}, ~${gcodePreview.estimatedSeconds.toFixed(0)}s)`
                  : `Cảnh báo G-code (${gcodePreview.validation.errors.length})`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
