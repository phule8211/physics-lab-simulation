import { Point2D, VECTOR_GLYPHS } from '../data/vectorDesigns';
import { MaterialType } from '../data/materialsConfig';
import { MachineId, ProcessMode } from '../types/lab';
import {
  CadLayer,
  CadPolyline,
  VectorToolpath,
  recomputeCadMetrics,
} from './cadParser';
import {
  GcodeFirmware,
  GcodeValidationResult,
  validateGcodeSyntax,
} from './camExporter';
import {
  LaserPhysicsResult,
  simulateLaserPhysics,
} from './laserPhysicsEngine';

export type TestGridAxisParam = 'speed' | 'frequency';
export type TestGridSimOptions = NonNullable<Parameters<typeof simulateLaserPhysics>[6]>;

export interface MaterialTestGridConfig {
  machineId: MachineId;
  materialId: MaterialType;
  mode: ProcessMode | 'CUT' | 'ENGRAVE';
  rows: number; // Y-axis: Power (clamped 2..10)
  cols: number; // X-axis: Speed or Frequency (clamped 2..10)
  xAxisParam: TestGridAxisParam;
  xMin: number;
  xMax: number;
  yMinPowerWatts: number;
  yMaxPowerWatts: number;
  fixedParamValue: number; // Frequency (kHz) when xAxisParam='speed', or Speed (mm/s) when xAxisParam='frequency'
  cellSizeMm: number;
  cellGapMm: number;
  passes?: number;
  focalOffsetMm?: number;
  pulseWidthNs?: number;
  calibrationProfile?: TestGridSimOptions['calibrationProfile'];
  customMaterials?: TestGridSimOptions['customMaterials'];
  materialSpecOverride?: TestGridSimOptions['materialSpecOverride'];
  includeLabels?: boolean;
}

export interface TestGridCellResult {
  row: number;
  col: number;
  powerWatts: number;
  speedMmS: number;
  frequencyKhz: number;
  focalOffsetMm: number;
  passes: number;
  xValue: number;
  physics: LaserPhysicsResult;
  actualDepthMm: number;
  targetThicknessMm: number;
  isCutThrough: boolean;
  cutThroughPercentage: number;
  kerfWidthMm: number;
  hazWidthUm: number;
  edgeStatus: LaserPhysicsResult['edgeStatus'];
  thermalRiskScore: number;
  isAboveAblationThreshold: boolean;
  qualityScore: number;
  isSweetSpot: boolean;
  centerMm: { x: number; y: number };
}

export interface MaterialTestGridSummary {
  totalCells: number;
  cutThroughCount: number;
  cleanCount: number;
  charredOrBurrCount: number;
  belowThresholdCount: number;
  maxDepthMm: number;
  minHazOnCleanUm: number | null;
}

export interface MaterialTestGridResult {
  config: MaterialTestGridConfig;
  rows: number;
  cols: number;
  xValues: number[];
  yPowerValues: number[];
  cells: TestGridCellResult[];
  grid: TestGridCellResult[][];
  sweetSpot: TestGridCellResult | null;
  sweetSpotReason: string;
  summary: MaterialTestGridSummary;
  toolpath: VectorToolpath;
}

export interface TestGridGcodeOptions {
  firmware?: GcodeFirmware;
  laserPowerScaleMax?: number;
  airAssist?: boolean;
  labelPowerPercent?: number;
  labelSpeedMmS?: number;
  originOffsetMm?: { x: number; y: number };
}

export interface TestGridGcodeOutput {
  gcode: string;
  validation: GcodeValidationResult;
  estimatedSeconds: number;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function interpolateLinear(min: number, max: number, index: number, count: number): number {
  if (count <= 1) return min;
  const t = index / (count - 1);
  return min + (max - min) * t;
}

function isCutProcessMode(mode: ProcessMode | 'CUT' | 'ENGRAVE'): boolean {
  return String(mode).toUpperCase().includes('CUT');
}

function detectGlyphYDown(): boolean {
  const glyphA = VECTOR_GLYPHS['A'];
  if (!glyphA || glyphA.length === 0) return false;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const stroke of glyphA) {
    for (const pt of stroke) {
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }
  }
  const span = Math.max(1e-6, maxY - minY);
  const eps = span * 0.2;
  let topXs: number[] = [];
  let botXs: number[] = [];
  for (const stroke of glyphA) {
    for (const [x, y] of stroke) {
      if (y <= minY + eps) botXs.push(x);
      if (y >= maxY - eps) topXs.push(x);
    }
  }
  const spread = (xs: number[]) => (xs.length >= 2 ? Math.max(...xs) - Math.min(...xs) : 0);
  // Apex of 'A' has narrower horizontal spread than the two legs.
  // If minY has narrower spread than maxY, minY is visually the top => Y-down coords.
  return spread(botXs) < spread(topXs);
}

const GLYPHS_ARE_Y_DOWN = detectGlyphYDown();

function measureGlyphRange(): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const key of ['0', '8', 'A', 'H']) {
    const strokes = VECTOR_GLYPHS[key];
    if (!strokes) continue;
    for (const stroke of strokes) {
      for (const [, y] of stroke) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY <= minY) {
    return { minY: 0, maxY: 1 };
  }
  return { minY, maxY };
}

const GLYPH_Y_RANGE = measureGlyphRange();

function buildTextPolylines(
  text: string,
  originXMm: number,
  baselineYMm: number,
  heightMm: number,
  idPrefix: string,
): CadPolyline[] {
  const cleanText = text.toUpperCase();
  const ySpan = Math.max(1e-6, GLYPH_Y_RANGE.maxY - GLYPH_Y_RANGE.minY);
  const charAdvanceMm = heightMm * 0.72;
  const charWidthMm = heightMm * 0.56;
  const polylines: CadPolyline[] = [];

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const strokes = VECTOR_GLYPHS[ch];
    if (!strokes || strokes.length === 0) continue;

    let gMinX = Infinity;
    let gMaxX = -Infinity;
    for (const s of strokes) {
      for (const [gx] of s) {
        if (gx < gMinX) gMinX = gx;
        if (gx > gMaxX) gMaxX = gx;
      }
    }
    const gWidth = Math.max(1e-6, gMaxX - gMinX);
    const charX = originXMm + i * charAdvanceMm;

    strokes.forEach((stroke, sIdx) => {
      if (stroke.length < 2) return;
      const pts: Point2D[] = stroke.map(([gx, gy]) => {
        const nx = gWidth > 1e-4 ? (gx - gMinX) / gWidth : 0.5;
        const rawNy = (gy - GLYPH_Y_RANGE.minY) / ySpan;
        const ny = GLYPHS_ARE_Y_DOWN ? 1 - rawNy : rawNy;
        return [
          Number((charX + nx * charWidthMm).toFixed(3)),
          Number((baselineYMm + ny * heightMm).toFixed(3)),
        ];
      });
      polylines.push({
        id: `${idPrefix}-${i}-${sIdx}`,
        layer: 'GRID_LABELS',
        operation: 'ENGRAVE',
        closed: false,
        pointsMm: pts,
      });
    });
  }

  return polylines;
}

function computeCellQualityScore(
  physics: LaserPhysicsResult,
  isCutMode: boolean,
  speedMmS: number,
  maxSpeedInGrid: number,
): number {
  if (!physics.isAboveAblationThreshold || physics.actualDepthMm <= 0.001) {
    return 0;
  }

  let score = 0;

  if (isCutMode) {
    if (physics.isCutThrough) {
      score = 82;
      if (physics.edgeStatus === 'clean') score += 15;
      else if (physics.edgeStatus === 'melting_burr') score -= 22;
      else if (physics.edgeStatus === 'charring') score -= 28;
      else if (physics.edgeStatus === 'cracking') score -= 36;
      else score -= 40;

      // Narrower HAZ and lower thermal risk yield higher score
      score -= Math.min(20, physics.hazWidthUm / 25);
      score -= Math.min(18, physics.thermalRiskScore * 0.22);

      // Slight throughput bonus when already cut-through cleanly
      if (physics.edgeStatus === 'clean' && maxSpeedInGrid > 0) {
        score += (speedMmS / maxSpeedInGrid) * 3;
      }

      // Penalty for excessive kerf widening relative to focused spot
      const kerfRatio = physics.spotDiameterMm > 0 ? physics.kerfWidthMm / physics.spotDiameterMm : 1;
      if (kerfRatio > 1.6) {
        score -= Math.min(8, (kerfRatio - 1.6) * 5);
      }
    } else {
      // Partial cut cannot beat a clean through-cut
      score = (physics.cutThroughPercentage / 100) * 44;
      if (physics.edgeStatus === 'charring') score -= 10;
      else if (physics.edgeStatus === 'melting_burr') score -= 8;
      else if (physics.edgeStatus === 'cracking') score -= 14;
      score -= Math.min(12, physics.thermalRiskScore * 0.15);
    }
  } else {
    // ENGRAVE / MARK mode
    const depthRatio =
      physics.targetThicknessMm > 0
        ? physics.actualDepthMm / physics.targetThicknessMm
        : 0.1;

    score = 54;
    score += Math.min(24, physics.contrastRatioCm * 26);

    // Ideal engraving depth is distinct (0.04mm..35% thickness) without piercing
    if (physics.isCutThrough) {
      score -= 32;
    } else if (depthRatio >= 0.03 && depthRatio <= 0.4) {
      score += 14;
    } else if (depthRatio > 0.4) {
      score += 5;
    } else {
      score += (depthRatio / 0.03) * 10;
    }

    if (physics.edgeStatus === 'clean') score += 10;
    else if (physics.edgeStatus === 'charring') score -= 24;
    else if (physics.edgeStatus === 'melting_burr') score -= 20;
    else if (physics.edgeStatus === 'cracking') score -= 34;

    score -= Math.min(18, physics.hazWidthUm / 22);
    score -= Math.min(20, physics.thermalRiskScore * 0.25);
  }

  return Number(clampNum(score, 0, 100).toFixed(1));
}

function buildTestGridToolpath(
  config: MaterialTestGridConfig,
  rows: number,
  cols: number,
  xValues: number[],
  yPowerValues: number[],
  cells: TestGridCellResult[],
): VectorToolpath {
  const includeLabels = config.includeLabels !== false;
  const cellSizeMm = Math.max(2, config.cellSizeMm);
  const cellGapMm = Math.max(0.5, config.cellGapMm);
  const pitchMm = cellSizeMm + cellGapMm;
  const isCutMode = isCutProcessMode(config.mode);

  const leftMarginMm = includeLabels ? 22 : 2;
  const bottomMarginMm = includeLabels ? 12 : 2;

  const polylines: CadPolyline[] = [];

  for (const cell of cells) {
    const x0 = Number((leftMarginMm + cell.col * pitchMm).toFixed(3));
    const y0 = Number((bottomMarginMm + cell.row * pitchMm).toFixed(3));
    const x1 = Number((x0 + cellSizeMm).toFixed(3));
    const y1 = Number((y0 + cellSizeMm).toFixed(3));

    cell.centerMm = {
      x: Number(((x0 + x1) / 2).toFixed(3)),
      y: Number(((y0 + y1) / 2).toFixed(3)),
    };

    polylines.push({
      id: `cell-r${cell.row}-c${cell.col}`,
      layer: 'TEST_CELLS',
      operation: isCutMode ? 'CUT' : 'ENGRAVE',
      closed: true,
      pointsMm: [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ],
    });
  }

  const labelLayer: CadLayer = {
    id: 'GRID_LABELS',
    name: 'GRID_LABELS',
    colorHex: '#38bdf8',
    operation: 'ENGRAVE',
    visible: true,
    strokeCount: 0,
  };

  const cellLayer: CadLayer = {
    id: 'TEST_CELLS',
    name: 'TEST_CELLS',
    colorHex: isCutMode ? '#f43f5e' : '#f59e0b',
    operation: isCutMode ? 'CUT' : 'ENGRAVE',
    visible: true,
    strokeCount: 0,
  };

  if (includeLabels) {
    const labelCharHeightMm = clampNum(Math.min(cellSizeMm * 0.42, 3.2), 1.8, 3.2);

    // Y-axis power labels to the left of each row
    for (let r = 0; r < rows; r++) {
      const yCenter = bottomMarginMm + r * pitchMm + cellSizeMm / 2;
      const yBaseline = yCenter - labelCharHeightMm / 2;
      const pStr = `${Math.round(yPowerValues[r])}W`;
      polylines.push(
        ...buildTextPolylines(pStr, 1.5, yBaseline, labelCharHeightMm, `lbl-y-${r}`),
      );
    }

    // X-axis speed or frequency labels below each column
    const xUnit = config.xAxisParam === 'speed' ? '' : 'K';
    for (let c = 0; c < cols; c++) {
      const valStr =
        xValues[c] >= 10
          ? `${Math.round(xValues[c])}${xUnit}`
          : `${xValues[c].toFixed(1)}${xUnit}`;
      const colStartX = leftMarginMm + c * pitchMm;
      polylines.push(
        ...buildTextPolylines(
          valStr,
          colStartX,
          bottomMarginMm - labelCharHeightMm - 2.5,
          labelCharHeightMm,
          `lbl-x-${c}`,
        ),
      );
    }

    // Top axis header title
    const headerY = bottomMarginMm + rows * pitchMm + 2.5;
    const headerText =
      config.xAxisParam === 'speed'
        ? `TEST P-${Math.round(config.yMinPowerWatts)}-${Math.round(config.yMaxPowerWatts)}W X V-${Math.round(config.xMin)}-${Math.round(config.xMax)}`
        : `TEST P-${Math.round(config.yMinPowerWatts)}-${Math.round(config.yMaxPowerWatts)}W X F-${Math.round(config.xMin)}-${Math.round(config.xMax)}K`;
    polylines.push(
      ...buildTextPolylines(
        headerText,
        leftMarginMm,
        headerY,
        Math.min(3.5, labelCharHeightMm * 1.1),
        'lbl-hdr',
      ),
    );
  }

  const layerRegistry = new Map<string, CadLayer>();
  if (includeLabels) {
    layerRegistry.set('GRID_LABELS', labelLayer);
  }
  layerRegistry.set('TEST_CELLS', cellLayer);

  const metrics = recomputeCadMetrics(polylines, layerRegistry);

  return {
    sourceFormat: 'LAB',
    fileName: `test-grid-${rows}x${cols}.cad`,
    unitOriginal: 'mm',
    polylines,
    layers: metrics.layers,
    bboxMm: metrics.bboxMm,
    cuttingLengthMm: metrics.cuttingLengthMm,
    rapidTravelLengthMm: metrics.rapidTravelLengthMm,
    estimatedMachiningSeconds: metrics.estimatedMachiningSeconds,
    warnings: [],
  };
}

export function generateMaterialTestGrid(
  rawConfig: MaterialTestGridConfig,
): MaterialTestGridResult {
  const rows = clampInt(rawConfig.rows, 2, 10);
  const cols = clampInt(rawConfig.cols, 2, 10);
  const yMin = Math.max(0.5, Math.min(rawConfig.yMinPowerWatts, rawConfig.yMaxPowerWatts));
  const yMax = Math.max(yMin, rawConfig.yMaxPowerWatts);
  const xMin = Math.max(0.1, Math.min(rawConfig.xMin, rawConfig.xMax));
  const xMax = Math.max(xMin, rawConfig.xMax);
  const passes = clampInt(rawConfig.passes ?? 1, 1, 20);
  const focalOffsetMm = Number.isFinite(rawConfig.focalOffsetMm)
    ? (rawConfig.focalOffsetMm as number)
    : 0;
  const fixedParamValue = Math.max(0.5, rawConfig.fixedParamValue);

  const config: MaterialTestGridConfig = {
    ...rawConfig,
    rows,
    cols,
    xMin,
    xMax,
    yMinPowerWatts: yMin,
    yMaxPowerWatts: yMax,
    fixedParamValue,
    passes,
    focalOffsetMm,
    cellSizeMm: Math.max(2, rawConfig.cellSizeMm),
    cellGapMm: Math.max(0.5, rawConfig.cellGapMm),
  };

  const xValues: number[] = Array.from({ length: cols }, (_, c) =>
    Number(interpolateLinear(xMin, xMax, c, cols).toFixed(2)),
  );
  const yPowerValues: number[] = Array.from({ length: rows }, (_, r) =>
    Number(interpolateLinear(yMin, yMax, r, rows).toFixed(2)),
  );

  const isCutMode = isCutProcessMode(config.mode);
  const maxSpeedInGrid =
    config.xAxisParam === 'speed' ? Math.max(...xValues) : fixedParamValue;

  const simOptions: TestGridSimOptions = {
    focalOffsetMm,
    passes,
    pulseWidthNs: config.pulseWidthNs,
    calibrationProfile: config.calibrationProfile,
    customMaterials: config.customMaterials,
    materialSpecOverride: config.materialSpecOverride,
  };

  const cells: TestGridCellResult[] = [];
  const grid: TestGridCellResult[][] = [];

  for (let r = 0; r < rows; r++) {
    const rowArr: TestGridCellResult[] = [];
    const powerWatts = yPowerValues[r];

    for (let c = 0; c < cols; c++) {
      const xValue = xValues[c];
      const speedMmS = config.xAxisParam === 'speed' ? xValue : fixedParamValue;
      const frequencyKhz = config.xAxisParam === 'frequency' ? xValue : fixedParamValue;

      const physics = simulateLaserPhysics(
        powerWatts,
        speedMmS,
        frequencyKhz,
        config.machineId,
        config.materialId,
        config.mode,
        simOptions,
      );

      const qualityScore = computeCellQualityScore(
        physics,
        isCutMode,
        speedMmS,
        maxSpeedInGrid,
      );

      const cell: TestGridCellResult = {
        row: r,
        col: c,
        powerWatts,
        speedMmS,
        frequencyKhz,
        focalOffsetMm,
        passes,
        xValue,
        physics,
        actualDepthMm: physics.actualDepthMm,
        targetThicknessMm: physics.targetThicknessMm,
        isCutThrough: physics.isCutThrough,
        cutThroughPercentage: physics.cutThroughPercentage,
        kerfWidthMm: physics.kerfWidthMm,
        hazWidthUm: physics.hazWidthUm,
        edgeStatus: physics.edgeStatus,
        thermalRiskScore: physics.thermalRiskScore,
        isAboveAblationThreshold: physics.isAboveAblationThreshold,
        qualityScore,
        isSweetSpot: false,
        centerMm: { x: 0, y: 0 },
      };

      cells.push(cell);
      rowArr.push(cell);
    }

    grid.push(rowArr);
  }

  // Pick optimal sweet spot
  let sweetSpot: TestGridCellResult | null = null;
  const viableCells = cells.filter((cell) => cell.qualityScore > 0);
  if (viableCells.length > 0) {
    const ranked = [...viableCells].sort((a, b) => {
      if (Math.abs(b.qualityScore - a.qualityScore) > 0.05) {
        return b.qualityScore - a.qualityScore;
      }
      if (isCutMode && a.isCutThrough !== b.isCutThrough) {
        return a.isCutThrough ? -1 : 1;
      }
      if ((a.edgeStatus === 'clean') !== (b.edgeStatus === 'clean')) {
        return a.edgeStatus === 'clean' ? -1 : 1;
      }
      if (Math.abs(a.hazWidthUm - b.hazWidthUm) > 1) {
        return a.hazWidthUm - b.hazWidthUm;
      }
      return b.speedMmS - a.speedMmS;
    });

    sweetSpot = ranked[0];
    sweetSpot.isSweetSpot = true;
  }

  const cutThroughCount = cells.filter((c) => c.isCutThrough).length;
  const cleanCount = cells.filter((c) => c.edgeStatus === 'clean').length;
  const charredOrBurrCount = cells.filter(
    (c) =>
      c.edgeStatus === 'charring' ||
      c.edgeStatus === 'melting_burr' ||
      c.edgeStatus === 'cracking',
  ).length;
  const belowThresholdCount = cells.filter((c) => !c.isAboveAblationThreshold).length;
  const maxDepthMm = Number(
    Math.max(0, ...cells.map((c) => c.actualDepthMm)).toFixed(3),
  );
  const cleanHazList = cells
    .filter((c) => c.edgeStatus === 'clean' && c.isAboveAblationThreshold)
    .map((c) => c.hazWidthUm);
  const minHazOnCleanUm =
    cleanHazList.length > 0 ? Number(Math.min(...cleanHazList).toFixed(1)) : null;

  let sweetSpotReason =
    'Chưa có ô nào đạt ngưỡng bốc bay (F < F_th). Hãy tăng công suất hoặc giảm tốc độ quét.';
  if (sweetSpot) {
    if (isCutMode) {
      sweetSpotReason = sweetSpot.isCutThrough
        ? `Cắt xuyên ${sweetSpot.targetThicknessMm.toFixed(2)} mm ở ${sweetSpot.powerWatts.toFixed(1)} W × ${sweetSpot.speedMmS.toFixed(1)} mm/s (HAZ ${sweetSpot.hazWidthUm.toFixed(1)} µm, mép ${sweetSpot.edgeStatus}).`
        : `Đạt độ sâu tối đa ${sweetSpot.actualDepthMm.toFixed(2)}/${sweetSpot.targetThicknessMm.toFixed(2)} mm (${sweetSpot.cutThroughPercentage.toFixed(0)}%) — chưa xuyên hoàn toàn, nên tăng công suất hoặc số lượt.`;
    } else {
      sweetSpotReason = `Khắc sắc nét nhất tại ${sweetSpot.powerWatts.toFixed(1)} W × ${sweetSpot.speedMmS.toFixed(1)} mm/s (độ sâu ${sweetSpot.actualDepthMm.toFixed(3)} mm, HAZ ${sweetSpot.hazWidthUm.toFixed(1)} µm).`;
    }
  }

  const toolpath = buildTestGridToolpath(
    config,
    rows,
    cols,
    xValues,
    yPowerValues,
    cells,
  );

  return {
    config,
    rows,
    cols,
    xValues,
    yPowerValues,
    cells,
    grid,
    sweetSpot,
    sweetSpotReason,
    summary: {
      totalCells: cells.length,
      cutThroughCount,
      cleanCount,
      charredOrBurrCount,
      belowThresholdCount,
      maxDepthMm,
      minHazOnCleanUm,
    },
    toolpath,
  };
}

export function exportTestGridToGcode(
  result: MaterialTestGridResult,
  options: TestGridGcodeOptions = {},
): TestGridGcodeOutput {
  const firmware: GcodeFirmware = options.firmware ?? 'GRBL';
  const sMax = options.laserPowerScaleMax ?? (firmware === 'MARLIN' ? 255 : 1000);
  const airAssist = options.airAssist !== false;
  const originX = options.originOffsetMm?.x ?? 0;
  const originY = options.originOffsetMm?.y ?? 0;

  const nominalPowerWatts = Math.max(
    1,
    result.cells[0]?.physics.nominalPowerWatts ?? result.config.yMaxPowerWatts,
  );

  const labelPowerPercent = clampNum(options.labelPowerPercent ?? 20, 5, 100);
  const labelS = Math.max(1, Math.round((labelPowerPercent / 100) * sMax));
  const labelFeedMmMin = Math.round(clampNum(options.labelSpeedMmS ?? 80, 5, 400) * 60);
  const rapidFeedMmMin = 12000;
  const isCutMode = isCutProcessMode(result.config.mode);

  const lines: string[] = [
    `; PhanuLab Material Test Grid`,
    `; Machine=${result.config.machineId} Material=${result.config.materialId} Mode=${result.config.mode}`,
    `; Grid=${result.rows}x${result.cols} Y=Power(${result.config.yMinPowerWatts}-${result.config.yMaxPowerWatts}W) X=${result.config.xAxisParam}(${result.config.xMin}-${result.config.xMax})`,
    `; Firmware=${firmware} S_max=${sMax}`,
    'G21 ; Millimeters',
    'G90 ; Absolute positioning',
  ];

  if (airAssist) {
    lines.push(firmware === 'MARLIN' ? 'M106 S255 ; Air assist / fan ON' : 'M8 ; Air assist ON');
  }

  let estimatedSeconds = 0;

  // 1. Engrave axis tick labels first
  const labelPolylines = result.toolpath.polylines.filter(
    (p) => p.layer === 'GRID_LABELS' && p.pointsMm.length >= 2,
  );
  if (labelPolylines.length > 0) {
    lines.push(`; --- Engraved Axis Labels (${labelPolylines.length} strokes) ---`);
    const labelLaserCmd = firmware === 'GRBL' ? `M4 S${labelS}` : `M3 S${labelS}`;
    for (const poly of labelPolylines) {
      const [sx, sy] = poly.pointsMm[0];
      lines.push(`G0 X${(sx + originX).toFixed(3)} Y${(sy + originY).toFixed(3)} F${rapidFeedMmMin}`);
      lines.push(labelLaserCmd);
      for (let i = 1; i < poly.pointsMm.length; i++) {
        const [px, py] = poly.pointsMm[i];
        const [prevX, prevY] = poly.pointsMm[i - 1];
        const dist = Math.hypot(px - prevX, py - prevY);
        estimatedSeconds += dist / (labelFeedMmMin / 60);
        lines.push(`G1 X${(px + originX).toFixed(3)} Y${(py + originY).toFixed(3)} F${labelFeedMmMin}`);
      }
      lines.push('M5');
    }
  }

  // 2. Machine each test grid cell with its own exact power (S) and speed (F)
  const cellPolyMap = new Map<string, CadPolyline>();
  for (const poly of result.toolpath.polylines) {
    if (poly.layer === 'TEST_CELLS') {
      cellPolyMap.set(poly.id, poly);
    }
  }

  lines.push(`; --- Test Grid Cells (${result.cells.length} cells) ---`);
  for (const cell of result.cells) {
    const poly = cellPolyMap.get(`cell-r${cell.row}-c${cell.col}`);
    if (!poly || poly.pointsMm.length < 2) continue;

    const powerRatio = clampNum(cell.powerWatts / nominalPowerWatts, 0.01, 1);
    const cellS = Math.max(1, Math.round(powerRatio * sMax));
    const cellFeedMmMin = Math.max(30, Math.round(cell.speedMmS * 60));
    const laserOnCmd = isCutMode || firmware === 'MARLIN' ? `M3 S${cellS}` : `M4 S${cellS}`;

    lines.push(
      `; Cell r${cell.row}c${cell.col}: P=${cell.powerWatts.toFixed(1)}W F=${cell.speedMmS.toFixed(1)}mm/s Freq=${cell.frequencyKhz.toFixed(1)}kHz Q=${cell.qualityScore}`,
    );

    for (let pass = 0; pass < cell.passes; pass++) {
      const [sx, sy] = poly.pointsMm[0];
      lines.push(`G0 X${(sx + originX).toFixed(3)} Y${(sy + originY).toFixed(3)} F${rapidFeedMmMin}`);
      lines.push(laserOnCmd);
      for (let i = 1; i < poly.pointsMm.length; i++) {
        const [px, py] = poly.pointsMm[i];
        const [prevX, prevY] = poly.pointsMm[i - 1];
        const dist = Math.hypot(px - prevX, py - prevY);
        estimatedSeconds += dist / cell.speedMmS;
        lines.push(`G1 X${(px + originX).toFixed(3)} Y${(py + originY).toFixed(3)} F${cellFeedMmMin}`);
      }
      lines.push('M5');
    }
  }

  lines.push('M5 ; Laser OFF');
  if (airAssist) {
    lines.push(firmware === 'MARLIN' ? 'M107 ; Air assist / fan OFF' : 'M9 ; Air assist OFF');
  }
  lines.push(`G0 X${originX.toFixed(3)} Y${originY.toFixed(3)} F${rapidFeedMmMin}`);
  lines.push(firmware === 'MARLIN' ? 'M84 ; Disable steppers' : 'M2 ; End of program');

  const gcode = lines.join('\n');
  const validation = validateGcodeSyntax(gcode);

  return {
    gcode,
    validation,
    estimatedSeconds: Number(estimatedSeconds.toFixed(2)),
  };
}

export function getDefaultTestGridRanges(
  machineId: MachineId,
  materialId: MaterialType,
  mode: ProcessMode | 'CUT' | 'ENGRAVE',
  calibrationProfile?: TestGridSimOptions['calibrationProfile'],
  customMaterials?: TestGridSimOptions['customMaterials'],
): {
  xMin: number;
  xMax: number;
  yMinPowerWatts: number;
  yMaxPowerWatts: number;
  defaultFreqKhz: number;
  defaultSpeedMmS: number;
} {
  // Probe baseline physics at mid-scale to extract calibrated nominal power & threshold cues
  const baseline = simulateLaserPhysics(40, 25, 30, machineId, materialId, mode, {
    calibrationProfile,
    customMaterials,
  });
  const nominalW = Math.max(10, baseline.nominalPowerWatts);
  const isCutMode = isCutProcessMode(mode);

  const yMinPowerWatts = Number(Math.max(3, nominalW * 0.2).toFixed(1));
  const yMaxPowerWatts = Number(Math.max(yMinPowerWatts + 5, nominalW * 0.95).toFixed(1));

  if (isCutMode) {
    return {
      xMin: 5,
      xMax: 45,
      yMinPowerWatts,
      yMaxPowerWatts,
      defaultFreqKhz: String(machineId).includes('CO2') ? 20 : 40,
      defaultSpeedMmS: 18,
    };
  }

  return {
    xMin: 40,
    xMax: 300,
    yMinPowerWatts: Number(Math.max(2, nominalW * 0.1).toFixed(1)),
    yMaxPowerWatts: Number(Math.max(8, nominalW * 0.7).toFixed(1)),
    defaultFreqKhz: String(machineId).includes('CO2') ? 25 : 60,
    defaultSpeedMmS: 140,
  };
}
