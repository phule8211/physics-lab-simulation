import type { Point2D } from '../data/vectorDesigns';

export type CadLayerOperation = 'CUT' | 'ENGRAVE' | 'SCORE';

export interface CadLayer {
  id: string;
  name: string;
  colorHex: string;
  aciColor?: number;
  operation: CadLayerOperation;
  visible: boolean;
  strokeCount: number;
}

export interface CadPolyline {
  id: string;
  layer: string;
  operation: CadLayerOperation;
  closed: boolean;
  pointsMm: Point2D[];
}

export interface VectorToolpathBoundingBoxMm {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  widthMm: number;
  heightMm: number;
  centerX: number;
  centerY: number;
}

export interface VectorToolpath {
  sourceFormat: 'SVG' | 'DXF' | 'LAB';
  fileName: string;
  unitOriginal: 'mm' | 'cm' | 'in' | 'pt' | 'px' | 'm' | 'unitless';
  polylines: CadPolyline[];
  layers: CadLayer[];
  bboxMm: VectorToolpathBoundingBoxMm;
  cuttingLengthMm: number;
  rapidTravelLengthMm: number;
  estimatedMachiningSeconds: number;
  warnings: string[];
}

export interface CadMotionMetricsOptions {
  cuttingSpeedMmS?: number;
  rapidSpeedMmS?: number;
  accelerationMmS2?: number;
}

const ACI_HEX_COLORS: Record<number, string> = {
  1: '#ef4444', // Red -> typically CUT
  2: '#eab308', // Yellow
  3: '#22c55e', // Green -> typically SCORE
  4: '#06b6d4', // Cyan -> ENGRAVE
  5: '#3b82f6', // Blue -> ENGRAVE
  6: '#d946ef', // Magenta
  7: '#e2e8f0', // White / Light
  8: '#64748b',
  9: '#94a3b8',
};

function inferOperationFromNameAndColor(name: string, colorHint?: string, aciColor?: number): CadLayerOperation {
  const upper = name.toUpperCase();
  if (upper.includes('ENGRAVE') || upper.includes('RASTER') || upper.includes('FILL') || upper.includes('KHAC')) {
    return 'ENGRAVE';
  }
  if (upper.includes('SCORE') || upper.includes('CREASE') || upper.includes('MARK') || upper.includes('FOLD')) {
    return 'SCORE';
  }
  if (upper.includes('CUT') || upper.includes('OUTLINE') || upper.includes('THROUGH') || upper.includes('CAT')) {
    return 'CUT';
  }

  if (aciColor !== undefined) {
    if (aciColor === 1) return 'CUT';
    if (aciColor === 4 || aciColor === 5) return 'ENGRAVE';
    if (aciColor === 3 || aciColor === 6) return 'SCORE';
  }

  if (colorHint) {
    const c = colorHint.trim().toLowerCase();
    if (c === 'red' || c === '#ff0000' || c === '#f00' || c === '#ef4444') return 'CUT';
    if (c === 'blue' || c === '#0000ff' || c === '#00f' || c === '#06b6d4' || c === '#3b82f6') {
      return 'ENGRAVE';
    }
    if (c === 'green' || c === '#00ff00' || c === '#22c55e' || c === '#10b981') return 'SCORE';
  }

  return 'CUT';
}

function defaultColorForOperation(op: CadLayerOperation): string {
  if (op === 'ENGRAVE') return '#06b6d4';
  if (op === 'SCORE') return '#a855f7';
  return '#f59e0b';
}

export function computeVectorBoundingBoxMm(polylines: readonly CadPolyline[]): VectorToolpathBoundingBoxMm {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const poly of polylines) {
    for (const [x, y] of poly.pointsMm) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX)) {
    return {
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      widthMm: 0,
      heightMm: 0,
      centerX: 0,
      centerY: 0,
    };
  }

  return {
    minX: Number(minX.toFixed(4)),
    maxX: Number(maxX.toFixed(4)),
    minY: Number(minY.toFixed(4)),
    maxY: Number(maxY.toFixed(4)),
    widthMm: Number((maxX - minX).toFixed(4)),
    heightMm: Number((maxY - minY).toFixed(4)),
    centerX: Number(((minX + maxX) / 2).toFixed(4)),
    centerY: Number(((minY + maxY) / 2).toFixed(4)),
  };
}

/**
 * Estimates real segment traversal time accounting for trapezoidal/triangular gantry acceleration.
 */
function segmentTimeSeconds(distanceMm: number, maxSpeedMmS: number, accelMmS2: number): number {
  const d = Math.max(0, distanceMm);
  if (d <= 1e-6) return 0;
  const v = Math.max(0.5, maxSpeedMmS);
  const a = Math.max(50, accelMmS2);
  const dRamp = (v * v) / a;
  if (d >= dRamp) {
    return d / v + v / a;
  }
  return 2 * Math.sqrt(d / a);
}

/**
 * Recomputes cutting length, G0 rapid travel distance, bounding box, layer counts,
 * and acceleration-aware machining time estimate for a VectorToolpath.
 */
export function recomputeCadMetrics(
  polylines: CadPolyline[],
  layerRegistry: Map<string, CadLayer>,
  opts: CadMotionMetricsOptions = {}
): {
  bboxMm: VectorToolpathBoundingBoxMm;
  layers: CadLayer[];
  cuttingLengthMm: number;
  rapidTravelLengthMm: number;
  estimatedMachiningSeconds: number;
} {
  const cutSpeed = Math.max(1, opts.cuttingSpeedMmS ?? 25);
  const rapidSpeed = Math.max(20, opts.rapidSpeedMmS ?? 180);
  const accel = Math.max(100, opts.accelerationMmS2 ?? 1800);

  let cuttingLengthMm = 0;
  let rapidTravelLengthMm = 0;
  let totalSeconds = 0;
  let curPos: Point2D = [0, 0];

  const countByLayer = new Map<string, number>();

  for (const poly of polylines) {
    if (poly.pointsMm.length < 2) continue;
    countByLayer.set(poly.layer, (countByLayer.get(poly.layer) ?? 0) + 1);

    const layerObj = layerRegistry.get(poly.layer);
    if (layerObj && !layerObj.visible) continue;

    const first = poly.pointsMm[0];
    const rapidDist = Math.hypot(first[0] - curPos[0], first[1] - curPos[1]);
    rapidTravelLengthMm += rapidDist;
    totalSeconds += segmentTimeSeconds(rapidDist, rapidSpeed, accel);

    const op = layerObj?.operation ?? poly.operation;
    const effectiveSpeed = op === 'ENGRAVE' ? cutSpeed * 2.2 : op === 'SCORE' ? cutSpeed * 1.5 : cutSpeed;

    for (let i = 1; i < poly.pointsMm.length; i++) {
      const prev = poly.pointsMm[i - 1];
      const next = poly.pointsMm[i];
      const segLen = Math.hypot(next[0] - prev[0], next[1] - prev[1]);
      if (segLen > 1e-6) {
        cuttingLengthMm += segLen;
        totalSeconds += segmentTimeSeconds(segLen, effectiveSpeed, accel);
      }
    }
    curPos = poly.pointsMm[poly.pointsMm.length - 1];
  }

  // Return to origin rapid move
  const returnDist = Math.hypot(curPos[0], curPos[1]);
  rapidTravelLengthMm += returnDist;
  totalSeconds += segmentTimeSeconds(returnDist, rapidSpeed, accel);

  const layers: CadLayer[] = Array.from(layerRegistry.values()).map((l) => ({
    ...l,
    strokeCount: countByLayer.get(l.name) ?? 0,
  }));

  return {
    bboxMm: computeVectorBoundingBoxMm(polylines),
    layers,
    cuttingLengthMm: Number(cuttingLengthMm.toFixed(3)),
    rapidTravelLengthMm: Number(rapidTravelLengthMm.toFixed(3)),
    estimatedMachiningSeconds: Number(totalSeconds.toFixed(2)),
  };
}

// =============================================================================
// 2D AFFINE MATRIX HELPERS FOR SVG TRANSFORMS & CURVE TESSELLATION
// =============================================================================

type Matrix2D = [number, number, number, number, number, number]; // [a, b, c, d, e, f]

const IDENTITY_MATRIX: Matrix2D = [1, 0, 0, 1, 0, 0];

function multiplyMatrix(m1: Matrix2D, m2: Matrix2D): Matrix2D {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMatrix(m: Matrix2D, x: number, y: number): Point2D {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function parseSvgTransformAttr(attr?: string): Matrix2D {
  if (!attr || !attr.trim()) return IDENTITY_MATRIX;
  let result: Matrix2D = IDENTITY_MATRIX;
  const cmdRegex = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/gi;
  let match: RegExpExecArray | null;

  while ((match = cmdRegex.exec(attr)) !== null) {
    const fn = match[1].toLowerCase();
    const nums = (match[2].match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);
    let local: Matrix2D = IDENTITY_MATRIX;

    if (fn === 'matrix' && nums.length >= 6) {
      local = [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]];
    } else if (fn === 'translate') {
      local = [1, 0, 0, 1, nums[0] ?? 0, nums[1] ?? 0];
    } else if (fn === 'scale') {
      const sx = nums[0] ?? 1;
      const sy = nums[1] ?? sx;
      local = [sx, 0, 0, sy, 0, 0];
    } else if (fn === 'rotate') {
      const rad = ((nums[0] ?? 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      if (nums.length >= 3) {
        const cx = nums[1];
        const cy = nums[2];
        const t1: Matrix2D = [1, 0, 0, 1, cx, cy];
        const rot: Matrix2D = [cos, sin, -sin, cos, 0, 0];
        const t2: Matrix2D = [1, 0, 0, 1, -cx, -cy];
        local = multiplyMatrix(multiplyMatrix(t1, rot), t2);
      } else {
        local = [cos, sin, -sin, cos, 0, 0];
      }
    } else if (fn === 'skewx' && nums.length >= 1) {
      local = [1, 0, Math.tan((nums[0] * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewy' && nums.length >= 1) {
      local = [1, Math.tan((nums[0] * Math.PI) / 180), 0, 1, 0, 0];
    }

    result = multiplyMatrix(result, local);
  }
  return result;
}

function buildEllipsePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle = 0,
  endAngle = Math.PI * 2,
  closed = true
): Point2D[] {
  const maxR = Math.max(0.1, rx, ry);
  // Multiples of 4 for full circles so exact cardinal extremes hit true radius cleanly
  const fullSegments = Math.max(72, Math.min(360, Math.ceil(Math.PI / Math.sqrt(0.002 / maxR) / 4) * 4));
  const span = endAngle - startAngle;
  const steps = closed
    ? fullSegments
    : Math.max(8, Math.ceil((Math.abs(span) / (Math.PI * 2)) * fullSegments));

  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = startAngle + (span * i) / steps;
    pts.push([cx + Math.cos(theta) * rx, cy + Math.sin(theta) * ry]);
  }
  if (closed && pts.length > 1) {
    pts[pts.length - 1] = [pts[0][0], pts[0][1]];
  }
  return pts;
}

/**
 * SVG elliptical arc endpoint-to-center parameterization (W3C SVG F.6.5/F.6.6).
 */
function approximateSvgArc(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  largeArcFlag: number,
  sweepFlag: number,
  x2: number,
  y2: number
): Point2D[] {
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-8) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-8 || ry < 1e-8) return [[x2, y2]];

  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;

  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq);
  const den = rx2 * y1pSq + ry2 * x1pSq;
  const factor = (largeArcFlag === sweepFlag ? -1 : 1) * Math.sqrt(den > 0 ? num / den : 0);

  const cxp = (factor * rx * y1p) / ry;
  const cyp = (-factor * ry * x1p) / rx;

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const ratio = len > 0 ? Math.max(-1, Math.min(1, dot / len)) : 1;
    const sign = ux * vy - uy * vx < 0 ? -1 : 1;
    return sign * Math.acos(ratio);
  };

  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );

  if (sweepFlag === 0 && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweepFlag === 1 && dTheta < 0) dTheta += Math.PI * 2;

  const segments = Math.max(8, Math.ceil((Math.abs(dTheta) / (Math.PI * 2)) * 72));
  const pts: Point2D[] = [];
  for (let i = 1; i <= segments; i++) {
    const t = theta1 + (dTheta * i) / segments;
    const px = cosPhi * rx * Math.cos(t) - sinPhi * ry * Math.sin(t) + cx;
    const py = sinPhi * rx * Math.cos(t) + cosPhi * ry * Math.sin(t) + cy;
    pts.push([px, py]);
  }
  return pts;
}

function sampleCubicBezier(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  segments = 20
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    const px = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
    const py = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
    pts.push([px, py]);
  }
  return pts;
}

function sampleQuadraticBezier(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments = 16
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    const px = u * u * x0 + 2 * u * t * x1 + t * t * x2;
    const py = u * u * y0 + 2 * u * t * y1 + t * t * y2;
    pts.push([px, py]);
  }
  return pts;
}

interface ParsedSvgPathSub {
  points: Point2D[];
  closed: boolean;
}

function parseSvgPathData(dAttr: string): ParsedSvgPathSub[] {
  const subpaths: ParsedSvgPathSub[] = [];
  let currentPts: Point2D[] = [];
  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;
  let lastCubicCtrl: Point2D | null = null;
  let lastQuadCtrl: Point2D | null = null;

  const cmdMatches = dAttr.match(/[a-zA-Z][^a-zA-Z]*/g) || [];
  const parseNums = (raw: string): number[] =>
    (raw.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);

  // Special tokenizer for SVG arc flags (0 or 1 may lack separators before next coordinate)
  const parseArcArgs = (raw: string): number[] => {
    const args: number[] = [];
    let i = 0;
    const s = raw.trim();
    const skipSep = () => {
      while (i < s.length && (s[i] === ' ' || s[i] === ',' || s[i] === '\t' || s[i] === '\n' || s[i] === '\r')) i++;
    };
    const readNumber = (): number | null => {
      skipSep();
      const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(s.slice(i));
      if (!m) return null;
      i += m[0].length;
      return Number(m[0]);
    };
    const readFlag = (): number | null => {
      skipSep();
      if (i < s.length && (s[i] === '0' || s[i] === '1')) {
        const v = Number(s[i]);
        i++;
        return v;
      }
      return null;
    };

    while (i < s.length) {
      const rx = readNumber();
      const ry = readNumber();
      const rot = readNumber();
      const f1 = readFlag();
      const f2 = readFlag();
      const x = readNumber();
      const y = readNumber();
      if (rx === null || ry === null || rot === null || f1 === null || f2 === null || x === null || y === null) break;
      args.push(rx, ry, rot, f1, f2, x, y);
      skipSep();
    }
    return args;
  };

  for (const token of cmdMatches) {
    const cmd = token[0];
    const upper = cmd.toUpperCase();
    const isRel = cmd !== upper;
    const paramStr = token.slice(1);
    const nums = upper === 'A' ? parseArcArgs(paramStr) : parseNums(paramStr);

    if (upper === 'Z') {
      if (currentPts.length > 0) {
        const first = currentPts[0];
        const last = currentPts[currentPts.length - 1];
        if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-6) {
          currentPts.push([first[0], first[1]]);
        }
        subpaths.push({ points: currentPts, closed: true });
        currentPts = [];
      }
      curX = startX;
      curY = startY;
      lastCubicCtrl = null;
      lastQuadCtrl = null;
      continue;
    }

    if (upper === 'M') {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const nx = (isRel ? curX : 0) + nums[i];
        const ny = (isRel ? curY : 0) + nums[i + 1];
        if (i === 0) {
          if (currentPts.length > 1) subpaths.push({ points: currentPts, closed: false });
          currentPts = [[nx, ny]];
          startX = nx;
          startY = ny;
        } else {
          currentPts.push([nx, ny]);
        }
        curX = nx;
        curY = ny;
      }
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'L') {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        curX = (isRel ? curX : 0) + nums[i];
        curY = (isRel ? curY : 0) + nums[i + 1];
        currentPts.push([curX, curY]);
      }
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'H') {
      for (const v of nums) {
        curX = (isRel ? curX : 0) + v;
        currentPts.push([curX, curY]);
      }
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'V') {
      for (const v of nums) {
        curY = (isRel ? curY : 0) + v;
        currentPts.push([curX, curY]);
      }
      lastCubicCtrl = null;
      lastQuadCtrl = null;
    } else if (upper === 'C') {
      for (let i = 0; i + 5 < nums.length; i += 6) {
        const x1 = (isRel ? curX : 0) + nums[i];
        const y1 = (isRel ? curY : 0) + nums[i + 1];
        const x2 = (isRel ? curX : 0) + nums[i + 2];
        const y2 = (isRel ? curY : 0) + nums[i + 3];
        const x3 = (isRel ? curX : 0) + nums[i + 4];
        const y3 = (isRel ? curY : 0) + nums[i + 5];
        currentPts.push(...sampleCubicBezier(curX, curY, x1, y1, x2, y2, x3, y3));
        lastCubicCtrl = [x2, y2];
        lastQuadCtrl = null;
        curX = x3;
        curY = y3;
      }
    } else if (upper === 'S') {
      for (let i = 0; i + 3 < nums.length; i += 4) {
        const x1: number = lastCubicCtrl ? 2 * curX - lastCubicCtrl[0] : curX;
        const y1: number = lastCubicCtrl ? 2 * curY - lastCubicCtrl[1] : curY;
        const x2 = (isRel ? curX : 0) + nums[i];
        const y2 = (isRel ? curY : 0) + nums[i + 1];
        const x3 = (isRel ? curX : 0) + nums[i + 2];
        const y3 = (isRel ? curY : 0) + nums[i + 3];
        currentPts.push(...sampleCubicBezier(curX, curY, x1, y1, x2, y2, x3, y3));
        lastCubicCtrl = [x2, y2];
        lastQuadCtrl = null;
        curX = x3;
        curY = y3;
      }
    } else if (upper === 'Q') {
      for (let i = 0; i + 3 < nums.length; i += 4) {
        const x1 = (isRel ? curX : 0) + nums[i];
        const y1 = (isRel ? curY : 0) + nums[i + 1];
        const x2 = (isRel ? curX : 0) + nums[i + 2];
        const y2 = (isRel ? curY : 0) + nums[i + 3];
        currentPts.push(...sampleQuadraticBezier(curX, curY, x1, y1, x2, y2));
        lastQuadCtrl = [x1, y1];
        lastCubicCtrl = null;
        curX = x2;
        curY = y2;
      }
    } else if (upper === 'T') {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const x1: number = lastQuadCtrl ? 2 * curX - lastQuadCtrl[0] : curX;
        const y1: number = lastQuadCtrl ? 2 * curY - lastQuadCtrl[1] : curY;
        const x2 = (isRel ? curX : 0) + nums[i];
        const y2 = (isRel ? curY : 0) + nums[i + 1];
        currentPts.push(...sampleQuadraticBezier(curX, curY, x1, y1, x2, y2));
        lastQuadCtrl = [x1, y1];
        lastCubicCtrl = null;
        curX = x2;
        curY = y2;
      }
    } else if (upper === 'A') {
      for (let i = 0; i + 6 < nums.length; i += 7) {
        const rx = nums[i];
        const ry = nums[i + 1];
        const phi = nums[i + 2];
        const largeArc = nums[i + 3];
        const sweep = nums[i + 4];
        const x2 = (isRel ? curX : 0) + nums[i + 5];
        const y2 = (isRel ? curY : 0) + nums[i + 6];
        currentPts.push(...approximateSvgArc(curX, curY, rx, ry, phi, largeArc, sweep, x2, y2));
        curX = x2;
        curY = y2;
        lastCubicCtrl = null;
        lastQuadCtrl = null;
      }
    }
  }

  if (currentPts.length > 1) {
    subpaths.push({ points: currentPts, closed: false });
  }
  return subpaths;
}

function parseLengthAttrToMm(
  raw: string | undefined,
  unitlessIsMm = true
): { valueMm: number | null; unit: VectorToolpath['unitOriginal'] } {
  if (!raw) return { valueMm: null, unit: 'unitless' };
  const m = raw.trim().match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*(mm|cm|in|pt|pc|px|m)?$/i);
  if (!m) return { valueMm: null, unit: 'unitless' };
  const num = Number(m[1]);
  const unit = (m[2] || '').toLowerCase();
  if (!Number.isFinite(num)) return { valueMm: null, unit: 'unitless' };

  switch (unit) {
    case 'mm':
      return { valueMm: num, unit: 'mm' };
    case 'cm':
      return { valueMm: num * 10, unit: 'cm' };
    case 'm':
      return { valueMm: num * 1000, unit: 'm' };
    case 'in':
      return { valueMm: num * 25.4, unit: 'in' };
    case 'pt':
      return { valueMm: (num * 25.4) / 72, unit: 'pt' };
    case 'pc':
      return { valueMm: (num * 25.4) / 6, unit: 'pt' };
    case 'px':
      return { valueMm: (num * 25.4) / 96, unit: 'px' };
    default:
      return { valueMm: unitlessIsMm ? num : (num * 25.4) / 96, unit: 'unitless' };
  }
}

function extractXmlAttributes(attrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrStr)) !== null) {
    attrs[m[1]] = m[2] ?? m[3] ?? '';
  }
  return attrs;
}

/**
 * Pure TypeScript SVG CAD Parser (Node + Browser compatible).
 * Supports <path>, <line>, <rect>, <circle>, <ellipse>, <polyline>, <polygon>, nested <g transform>,
 * physical units (mm/cm/in/pt/px/viewBox), and stroke/group-based layer classification.
 */
export function parseSvgToVectorToolpath(
  svgContent: string,
  fileName = 'design.svg',
  options?: {
    unitlessIsMm?: boolean;
    motion?: CadMotionMetricsOptions;
  }
): VectorToolpath {
  const warnings: string[] = [];
  const unitlessIsMm = options?.unitlessIsMm ?? true;

  // Strip XML comments & <defs> / <style> blocks
  const cleaned = svgContent
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<defs[\s\S]*?<\/defs>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  const svgTagMatch = cleaned.match(/<svg\b([^>]*)>/i);
  if (!svgTagMatch) {
    return {
      sourceFormat: 'SVG',
      fileName,
      unitOriginal: 'unitless',
      polylines: [],
      layers: [],
      bboxMm: computeVectorBoundingBoxMm([]),
      cuttingLengthMm: 0,
      rapidTravelLengthMm: 0,
      estimatedMachiningSeconds: 0,
      warnings: ['Không tìm thấy thẻ gốc <svg> hợp lệ trong tệp.'],
    };
  }

  const svgAttrs = extractXmlAttributes(svgTagMatch[1] || '');
  const viewBoxNums = (svgAttrs.viewBox || '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n));

  const wParsed = parseLengthAttrToMm(svgAttrs.width, unitlessIsMm);
  const hParsed = parseLengthAttrToMm(svgAttrs.height, unitlessIsMm);

  let vbMinX = 0;
  let vbMinY = 0;
  let scaleX = unitlessIsMm ? 1 : 25.4 / 96;
  let scaleY = scaleX;

  if (viewBoxNums.length >= 4 && viewBoxNums[2] > 0 && viewBoxNums[3] > 0) {
    vbMinX = viewBoxNums[0];
    vbMinY = viewBoxNums[1];
    const vbW = viewBoxNums[2];
    const vbH = viewBoxNums[3];
    if (wParsed.valueMm && hParsed.valueMm) {
      scaleX = wParsed.valueMm / vbW;
      scaleY = hParsed.valueMm / vbH;
    } else if (wParsed.valueMm) {
      scaleX = wParsed.valueMm / vbW;
      scaleY = scaleX;
    } else if (hParsed.valueMm) {
      scaleY = hParsed.valueMm / vbH;
      scaleX = scaleY;
    }
  } else if (wParsed.unit !== 'unitless') {
    scaleX = wParsed.valueMm && svgAttrs.width ? wParsed.valueMm / parseFloat(svgAttrs.width) : scaleX;
    scaleY = scaleX;
  }

  const polylines: CadPolyline[] = [];
  const layerRegistry = new Map<string, CadLayer>();

  const ensureLayer = (name: string, strokeHint?: string): CadLayer => {
    const existing = layerRegistry.get(name);
    if (existing) return existing;
    const operation = inferOperationFromNameAndColor(name, strokeHint);
    const layer: CadLayer = {
      id: `layer_${layerRegistry.size + 1}`,
      name,
      colorHex:
        strokeHint && /^#[0-9a-f]{3,6}$/i.test(strokeHint.trim())
          ? strokeHint.trim()
          : defaultColorForOperation(operation),
      operation,
      visible: true,
      strokeCount: 0,
    };
    layerRegistry.set(name, layer);
    return layer;
  };

  interface StackFrame {
    tag: string;
    matrix: Matrix2D;
    layerName: string;
    strokeHint?: string;
  }
  const stack: StackFrame[] = [
    { tag: 'svg', matrix: IDENTITY_MATRIX, layerName: 'SVG_Default' },
  ];

  const tagRegex = /<\/?([a-zA-Z][\w:-]*)(\s[^<>]*?)?\s*\/?>/g;
  let match: RegExpExecArray | null;
  let strokeIdCounter = 0;

  while ((match = tagRegex.exec(cleaned)) !== null) {
    const full = match[0];
    const tagName = match[1].toLowerCase();
    const isClosing = full.startsWith('</');
    const isSelfClosing = full.endsWith('/>');

    if (isClosing) {
      while (stack.length > 1) {
        const popped = stack.pop()!;
        if (popped.tag === tagName) break;
      }
      continue;
    }

    if (tagName === 'svg') continue;
    const attrs = extractXmlAttributes(match[2] || '');
    const parent = stack[stack.length - 1];
    const localMatrix = parseSvgTransformAttr(attrs.transform);
    const combinedMatrix = multiplyMatrix(parent.matrix, localMatrix);

    const groupLabel = attrs['inkscape:label'] || attrs['data-name'] || attrs.id;
    const styleStroke = attrs.style?.match(/stroke\s*:\s*([^;]+)/i)?.[1]?.trim();
    const strokeHint = attrs.stroke && attrs.stroke !== 'none' ? attrs.stroke : styleStroke || parent.strokeHint;
    const currentLayerName =
      tagName === 'g' && groupLabel ? groupLabel : attrs['data-layer'] || parent.layerName;

    if (tagName === 'g') {
      if (!isSelfClosing) {
        stack.push({
          tag: 'g',
          matrix: combinedMatrix,
          layerName: currentLayerName,
          strokeHint,
        });
      }
      continue;
    }

    const pushRawStroke = (pts: Point2D[], closed: boolean) => {
      if (pts.length < 2) return;
      const layer = ensureLayer(currentLayerName, strokeHint);
      const ptsMm: Point2D[] = pts.map(([ux, uy]) => {
        const [tx, ty] = applyMatrix(combinedMatrix, ux, uy);
        return [
          Number(((tx - vbMinX) * scaleX).toFixed(4)),
          // Flip SVG top-down Y axis to CAD bottom-up Y axis
          Number((-(ty - vbMinY) * scaleY).toFixed(4)),
        ];
      });
      polylines.push({
        id: `svg_${++strokeIdCounter}`,
        layer: layer.name,
        operation: layer.operation,
        closed,
        pointsMm: ptsMm,
      });
    };

    if (tagName === 'line') {
      const x1 = Number(attrs.x1 ?? 0);
      const y1 = Number(attrs.y1 ?? 0);
      const x2 = Number(attrs.x2 ?? 0);
      const y2 = Number(attrs.y2 ?? 0);
      if ([x1, y1, x2, y2].every(Number.isFinite)) {
        pushRawStroke([[x1, y1], [x2, y2]], false);
      }
    } else if (tagName === 'rect') {
      const x = Number(attrs.x ?? 0);
      const y = Number(attrs.y ?? 0);
      const w = Number(attrs.width ?? 0);
      const h = Number(attrs.height ?? 0);
      if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
        const rx = Math.min(w / 2, Math.max(0, Number(attrs.rx ?? attrs.ry ?? 0) || 0));
        const ry = Math.min(h / 2, Math.max(0, Number(attrs.ry ?? attrs.rx ?? 0) || 0));
        if (rx > 0 && ry > 0) {
          const pts: Point2D[] = [
            ...buildEllipsePoints(x + w - rx, y + ry, rx, ry, -Math.PI / 2, 0, false),
            ...buildEllipsePoints(x + w - rx, y + h - ry, rx, ry, 0, Math.PI / 2, false),
            ...buildEllipsePoints(x + rx, y + h - ry, rx, ry, Math.PI / 2, Math.PI, false),
            ...buildEllipsePoints(x + rx, y + ry, rx, ry, Math.PI, (3 * Math.PI) / 2, false),
          ];
          if (pts.length > 0) pts.push([pts[0][0], pts[0][1]]);
          pushRawStroke(pts, true);
        } else {
          pushRawStroke(
            [
              [x, y],
              [x + w, y],
              [x + w, y + h],
              [x, y + h],
              [x, y],
            ],
            true
          );
        }
      }
    } else if (tagName === 'circle') {
      const cx = Number(attrs.cx ?? 0);
      const cy = Number(attrs.cy ?? 0);
      const r = Number(attrs.r ?? 0);
      if (Number.isFinite(r) && r > 0) {
        pushRawStroke(buildEllipsePoints(cx, cy, r, r, 0, Math.PI * 2, true), true);
      }
    } else if (tagName === 'ellipse') {
      const cx = Number(attrs.cx ?? 0);
      const cy = Number(attrs.cy ?? 0);
      const rx = Number(attrs.rx ?? 0);
      const ry = Number(attrs.ry ?? 0);
      if (Number.isFinite(rx) && Number.isFinite(ry) && rx > 0 && ry > 0) {
        pushRawStroke(buildEllipsePoints(cx, cy, rx, ry, 0, Math.PI * 2, true), true);
      }
    } else if (tagName === 'polyline' || tagName === 'polygon') {
      const nums = (attrs.points || '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.map(Number) || [];
      const pts: Point2D[] = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        pts.push([nums[i], nums[i + 1]]);
      }
      if (tagName === 'polygon' && pts.length > 2) {
        pts.push([pts[0][0], pts[0][1]]);
      }
      pushRawStroke(pts, tagName === 'polygon');
    } else if (tagName === 'path' && attrs.d) {
      const subs = parseSvgPathData(attrs.d);
      for (const s of subs) {
        pushRawStroke(s.points, s.closed);
      }
    }
  }

  if (polylines.length === 0) {
    warnings.push('Không trích xuất được đường vector nào từ SVG (kiểm tra path/shape/text đã convert sang path).');
  }

  const metrics = recomputeCadMetrics(polylines, layerRegistry, options?.motion);
  return {
    sourceFormat: 'SVG',
    fileName,
    unitOriginal: wParsed.unit !== 'unitless' ? wParsed.unit : hParsed.unit,
    polylines,
    layers: metrics.layers,
    bboxMm: metrics.bboxMm,
    cuttingLengthMm: metrics.cuttingLengthMm,
    rapidTravelLengthMm: metrics.rapidTravelLengthMm,
    estimatedMachiningSeconds: metrics.estimatedMachiningSeconds,
    warnings,
  };
}

// =============================================================================
// ASCII DXF PARSER (HEADER $INSUNITS, LAYER TABLE, LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC)
// =============================================================================

function bulgeArcPoints(p1: Point2D, p2: Point2D, bulge: number): Point2D[] {
  if (Math.abs(bulge) < 1e-6) return [p2];
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-8) return [p2];

  const theta = 4 * Math.atan(bulge);
  const radius = chord / (2 * Math.sin(Math.abs(theta) / 2));
  const midX = (p1[0] + p2[0]) / 2;
  const midY = (p1[1] + p2[1]) / 2;
  const distToCenter = (chord / 2) / Math.tan(theta / 2);
  const nx = -dy / chord;
  const ny = dx / chord;
  const cx = midX + nx * distToCenter;
  const cy = midY + ny * distToCenter;

  const startAngle = Math.atan2(p1[1] - cy, p1[0] - cx);
  const steps = Math.max(8, Math.ceil((Math.abs(theta) / (Math.PI * 2)) * 72));
  const pts: Point2D[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = startAngle + (theta * i) / steps;
    pts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
  }
  return pts;
}

/**
 * Pure TypeScript ASCII DXF Parser supporting HEADER $INSUNITS, LAYER tables,
 * and ENTITIES: LINE, LWPOLYLINE (with bulge), POLYLINE/VERTEX, CIRCLE, and ARC.
 */
export function parseDxfToVectorToolpath(
  dxfContent: string,
  fileName = 'drawing.dxf',
  options?: { motion?: CadMotionMetricsOptions }
): VectorToolpath {
  const lines = dxfContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const pairs: { code: number; value: string }[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i].trim());
    if (!Number.isFinite(code)) continue;
    pairs.push({ code, value: lines[i + 1].trim() });
  }

  let insUnitsCode = 4; // Default mm
  const layerRegistry = new Map<string, CadLayer>();
  const polylines: CadPolyline[] = [];
  const warnings: string[] = [];

  const getOrCreateLayer = (name: string, aciColor?: number): CadLayer => {
    const cleanName = name.trim() || '0';
    const existing = layerRegistry.get(cleanName);
    if (existing) return existing;
    const op = inferOperationFromNameAndColor(cleanName, undefined, aciColor);
    const layer: CadLayer = {
      id: `dxf_layer_${layerRegistry.size + 1}`,
      name: cleanName,
      aciColor,
      colorHex: (aciColor !== undefined && ACI_HEX_COLORS[aciColor]) || defaultColorForOperation(op),
      operation: op,
      visible: true,
      strokeCount: 0,
    };
    layerRegistry.set(cleanName, layer);
    return layer;
  };

  let section = '';
  let inHeaderVar = '';
  let inTablesLayer = false;
  let pendingLayerName = '';
  let pendingLayerAci: number | undefined;
  let idx = 0;

  while (idx < pairs.length) {
    const { code, value } = pairs[idx];
    const upperVal = value.toUpperCase();

    if (code === 0 && upperVal === 'SECTION') {
      const next = pairs[idx + 1];
      if (next && next.code === 2) {
        section = next.value.toUpperCase();
        idx += 2;
        continue;
      }
    }
    if (code === 0 && upperVal === 'ENDSEC') {
      if (inTablesLayer && pendingLayerName) {
        getOrCreateLayer(pendingLayerName, pendingLayerAci);
        pendingLayerName = '';
        pendingLayerAci = undefined;
      }
      inTablesLayer = false;
      section = '';
      idx++;
      continue;
    }

    // 1. HEADER ($INSUNITS)
    if (section === 'HEADER') {
      if (code === 9) inHeaderVar = upperVal;
      else if (inHeaderVar === '$INSUNITS' && code === 70) {
        const parsedUnit = Number(value);
        if (Number.isFinite(parsedUnit) && parsedUnit > 0) insUnitsCode = parsedUnit;
      }
      idx++;
      continue;
    }

    // 2. TABLES -> LAYER definitions
    if (section === 'TABLES') {
      if (code === 0 && upperVal === 'LAYER') {
        if (inTablesLayer && pendingLayerName) {
          getOrCreateLayer(pendingLayerName, pendingLayerAci);
        }
        inTablesLayer = true;
        pendingLayerName = '';
        pendingLayerAci = undefined;
      } else if (inTablesLayer) {
        if (code === 2) pendingLayerName = value;
        else if (code === 62) pendingLayerAci = Math.abs(Number(value));
        else if (code === 0) {
          if (pendingLayerName) getOrCreateLayer(pendingLayerName, pendingLayerAci);
          inTablesLayer = false;
        }
      }
      idx++;
      continue;
    }

    // 3. ENTITIES (also parse entity records if minimal DXF skips SECTION header)
    if ((section === 'ENTITIES' || section === '') && code === 0) {
      const entityType = upperVal;
      if (!['LINE', 'LWPOLYLINE', 'POLYLINE', 'CIRCLE', 'ARC'].includes(entityType)) {
        idx++;
        continue;
      }

      const records: { code: number; value: string }[] = [];
      let j = idx + 1;
      while (j < pairs.length && pairs[j].code !== 0) {
        records.push(pairs[j]);
        j++;
      }

      const unitScale =
        insUnitsCode === 1
          ? 25.4
          : insUnitsCode === 5
          ? 10
          : insUnitsCode === 6
          ? 1000
          : 1;

      const layerRec = records.find((r) => r.code === 8);
      const aciRec = records.find((r) => r.code === 62);
      const entityLayer = getOrCreateLayer(
        layerRec?.value || '0',
        aciRec ? Math.abs(Number(aciRec.value)) : undefined
      );

      const getNum = (c: number, fallback = 0): number => {
        const found = records.find((r) => r.code === c);
        if (!found) return fallback;
        const n = Number(found.value);
        return Number.isFinite(n) ? n : fallback;
      };

      const pushDxfStroke = (rawPts: Point2D[], closed: boolean) => {
        if (rawPts.length < 2) return;
        const ptsMm: Point2D[] = rawPts.map(([x, y]) => [
          Number((x * unitScale).toFixed(4)),
          Number((y * unitScale).toFixed(4)),
        ]);
        polylines.push({
          id: `dxf_${polylines.length + 1}`,
          layer: entityLayer.name,
          operation: entityLayer.operation,
          closed,
          pointsMm: ptsMm,
        });
      };

      if (entityType === 'LINE') {
        pushDxfStroke(
          [
            [getNum(10), getNum(20)],
            [getNum(11), getNum(21)],
          ],
          false
        );
      } else if (entityType === 'CIRCLE') {
        const cx = getNum(10);
        const cy = getNum(20);
        const r = Math.abs(getNum(40));
        if (r > 0) {
          pushDxfStroke(buildEllipsePoints(cx, cy, r, r, 0, Math.PI * 2, true), true);
        }
      } else if (entityType === 'ARC') {
        const cx = getNum(10);
        const cy = getNum(20);
        const r = Math.abs(getNum(40));
        const startDeg = getNum(50);
        let endDeg = getNum(51);
        if (endDeg <= startDeg) endDeg += 360;
        if (r > 0) {
          pushDxfStroke(
            buildEllipsePoints(
              cx,
              cy,
              r,
              r,
              (startDeg * Math.PI) / 180,
              (endDeg * Math.PI) / 180,
              false
            ),
            false
          );
        }
      } else if (entityType === 'LWPOLYLINE') {
        const closed = (getNum(70, 0) & 1) === 1;
        const vertices: { x: number; y: number; bulge: number }[] = [];
        let curV: { x?: number; y?: number; bulge: number } | null = null;
        for (const r of records) {
          if (r.code === 10) {
            if (curV && curV.x !== undefined && curV.y !== undefined) {
              vertices.push({ x: curV.x, y: curV.y, bulge: curV.bulge });
            }
            curV = { x: Number(r.value), bulge: 0 };
          } else if (r.code === 20 && curV) {
            curV.y = Number(r.value);
          } else if (r.code === 42 && curV) {
            curV.bulge = Number(r.value) || 0;
          }
        }
        if (curV && curV.x !== undefined && curV.y !== undefined) {
          vertices.push({ x: curV.x, y: curV.y, bulge: curV.bulge });
        }

        if (vertices.length >= 2) {
          const expanded: Point2D[] = [[vertices[0].x, vertices[0].y]];
          for (let vi = 0; vi < vertices.length - 1; vi++) {
            const p1: Point2D = [vertices[vi].x, vertices[vi].y];
            const p2: Point2D = [vertices[vi + 1].x, vertices[vi + 1].y];
            expanded.push(...bulgeArcPoints(p1, p2, vertices[vi].bulge));
          }
          if (closed) {
            const last = vertices[vertices.length - 1];
            const first = vertices[0];
            expanded.push(...bulgeArcPoints([last.x, last.y], [first.x, first.y], last.bulge));
          }
          pushDxfStroke(expanded, closed);
        }
      } else if (entityType === 'POLYLINE') {
        const closed = (getNum(70, 0) & 1) === 1;
        const vertices: { x: number; y: number; bulge: number }[] = [];
        while (j < pairs.length) {
          if (pairs[j].code === 0 && pairs[j].value.toUpperCase() === 'SEQEND') {
            j++;
            break;
          }
          if (pairs[j].code === 0 && pairs[j].value.toUpperCase() === 'VERTEX') {
            let vx = 0;
            let vy = 0;
            let bulge = 0;
            let k = j + 1;
            while (k < pairs.length && pairs[k].code !== 0) {
              if (pairs[k].code === 10) vx = Number(pairs[k].value) || 0;
              else if (pairs[k].code === 20) vy = Number(pairs[k].value) || 0;
              else if (pairs[k].code === 42) bulge = Number(pairs[k].value) || 0;
              k++;
            }
            vertices.push({ x: vx, y: vy, bulge });
            j = k;
          } else {
            j++;
          }
        }
        if (vertices.length >= 2) {
          const expanded: Point2D[] = [[vertices[0].x, vertices[0].y]];
          for (let vi = 0; vi < vertices.length - 1; vi++) {
            expanded.push(
              ...bulgeArcPoints(
                [vertices[vi].x, vertices[vi].y],
                [vertices[vi + 1].x, vertices[vi + 1].y],
                vertices[vi].bulge
              )
            );
          }
          if (closed) {
            const last = vertices[vertices.length - 1];
            const first = vertices[0];
            expanded.push(...bulgeArcPoints([last.x, last.y], [first.x, first.y], last.bulge));
          }
          pushDxfStroke(expanded, closed);
        }
      }

      idx = j;
      continue;
    }

    idx++;
  }

  if (polylines.length === 0) {
    warnings.push('Không tìm thấy entity vector (LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC) trong DXF.');
  }

  const unitLabel: VectorToolpath['unitOriginal'] =
    insUnitsCode === 1 ? 'in' : insUnitsCode === 5 ? 'cm' : insUnitsCode === 6 ? 'm' : 'mm';

  const metrics = recomputeCadMetrics(polylines, layerRegistry, options?.motion);
  return {
    sourceFormat: 'DXF',
    fileName,
    unitOriginal: unitLabel,
    polylines,
    layers: metrics.layers,
    bboxMm: metrics.bboxMm,
    cuttingLengthMm: metrics.cuttingLengthMm,
    rapidTravelLengthMm: metrics.rapidTravelLengthMm,
    estimatedMachiningSeconds: metrics.estimatedMachiningSeconds,
    warnings,
  };
}

export type CadOriginMode = 'CENTER' | 'BOTTOM_LEFT' | 'KEEP';

export function transformCadToolpath(
  doc: VectorToolpath,
  options: {
    scaleFactor?: number;
    originMode?: CadOriginMode;
    offsetXMm?: number;
    offsetYMm?: number;
    motion?: CadMotionMetricsOptions;
  }
): VectorToolpath {
  const scale = Math.max(0.01, options.scaleFactor ?? 1.0);
  const originMode = options.originMode ?? 'CENTER';
  const offsetXMm = options.offsetXMm ?? 0;
  const offsetYMm = options.offsetYMm ?? 0;

  const rawBbox = computeVectorBoundingBoxMm(doc.polylines);
  const refX =
    originMode === 'CENTER'
      ? rawBbox.centerX
      : originMode === 'BOTTOM_LEFT'
      ? rawBbox.minX
      : 0;
  const refY =
    originMode === 'CENTER'
      ? rawBbox.centerY
      : originMode === 'BOTTOM_LEFT'
      ? rawBbox.minY
      : 0;

  const transformedPolylines: CadPolyline[] = doc.polylines.map((p) => ({
    ...p,
    pointsMm: p.pointsMm.map(([x, y]) => [
      Number(((x - refX) * scale + offsetXMm).toFixed(4)),
      Number(((y - refY) * scale + offsetYMm).toFixed(4)),
    ]),
  }));

  const layerMap = new Map<string, CadLayer>();
  doc.layers.forEach((l) => layerMap.set(l.name, { ...l }));
  const metrics = recomputeCadMetrics(transformedPolylines, layerMap, options.motion);

  return {
    ...doc,
    polylines: transformedPolylines,
    layers: metrics.layers,
    bboxMm: metrics.bboxMm,
    cuttingLengthMm: metrics.cuttingLengthMm,
    rapidTravelLengthMm: metrics.rapidTravelLengthMm,
    estimatedMachiningSeconds: metrics.estimatedMachiningSeconds,
  };
}

export function updateCadLayerOperation(
  doc: VectorToolpath,
  layerName: string,
  operation: CadLayerOperation,
  motion?: CadMotionMetricsOptions
): VectorToolpath {
  const layerMap = new Map<string, CadLayer>();
  doc.layers.forEach((l) => {
    layerMap.set(
      l.name,
      l.name === layerName
        ? { ...l, operation, colorHex: defaultColorForOperation(operation) }
        : { ...l }
    );
  });
  const nextPolylines = doc.polylines.map((p) =>
    p.layer === layerName ? { ...p, operation } : p
  );
  const metrics = recomputeCadMetrics(nextPolylines, layerMap, motion);
  return {
    ...doc,
    polylines: nextPolylines,
    layers: metrics.layers,
    bboxMm: metrics.bboxMm,
    cuttingLengthMm: metrics.cuttingLengthMm,
    rapidTravelLengthMm: metrics.rapidTravelLengthMm,
    estimatedMachiningSeconds: metrics.estimatedMachiningSeconds,
  };
}

/**
 * Converts real mm CAD polylines into normalized [-1, 1] lab workpiece Point2D[][]
 * (1 normalized unit = 100 mm in simulation studio by default).
 */
export function cadToNormalizedPoint2D(
  doc: VectorToolpath,
  bedScaleMmPerUnit = 100
): Point2D[][] {
  const bbox = doc.bboxMm;
  const layerVis = new Map(doc.layers.map((l) => [l.name, l.visible]));
  return doc.polylines
    .filter((p) => layerVis.get(p.layer) !== false && p.pointsMm.length >= 2)
    .map((p) =>
      p.pointsMm.map(([x, y]) => [
        Number(((x - bbox.centerX) / bedScaleMmPerUnit).toFixed(5)),
        Number(((y - bbox.centerY) / bedScaleMmPerUnit).toFixed(5)),
      ])
    );
}

/**
 * Wraps normalized lab Point2D[][] into a VectorToolpath (mm) for CAM export.
 */
export function normalizedPoint2DToCad(
  paths: readonly Point2D[][],
  fileName = 'lab-design',
  operation: CadLayerOperation = 'CUT',
  bedScaleMmPerUnit = 100,
  motion?: CadMotionMetricsOptions
): VectorToolpath {
  const layerName = operation === 'CUT' ? 'CUT_PRIMARY' : operation === 'SCORE' ? 'SCORE' : 'ENGRAVE';
  const layerMap = new Map<string, CadLayer>([
    [
      layerName,
      {
        id: 'lab_layer_1',
        name: layerName,
        colorHex: defaultColorForOperation(operation),
        operation,
        visible: true,
        strokeCount: paths.length,
      },
    ],
  ]);

  const polylines: CadPolyline[] = paths
    .filter((s) => s.length >= 2)
    .map((s, idx) => ({
      id: `lab_stroke_${idx + 1}`,
      layer: layerName,
      operation,
      closed:
        s.length > 2 &&
        Math.hypot(s[0][0] - s[s.length - 1][0], s[0][1] - s[s.length - 1][1]) < 1e-4,
      pointsMm: s.map(([x, y]) => [
        Number((x * bedScaleMmPerUnit).toFixed(4)),
        Number((y * bedScaleMmPerUnit).toFixed(4)),
      ]),
    }));

  const metrics = recomputeCadMetrics(polylines, layerMap, motion);
  return {
    sourceFormat: 'LAB',
    fileName,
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
