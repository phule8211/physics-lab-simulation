import type { EtchSimulationResult } from './chemistryEngine';
import type { LaserPhysicsResult } from './laserPhysicsEngine';

export type MicroscopeMagnification = 10 | 50 | 200 | 500;

export const MICROSCOPE_MAGNIFICATIONS: MicroscopeMagnification[] = [10, 50, 200, 500];

/** Base optical field-of-view width at 10x objective in millimeters (5.0 mm = 5000 um). */
export const BASE_FOV_WIDTH_MM_AT_10X = 5.0;

export interface MicroscopeCalibration {
  magnification: MicroscopeMagnification;
  viewportWidthPx: number;
  viewportHeightPx: number;
  fovWidthMm: number;
  fovWidthUm: number;
  umPerPx: number;
  mmPerPx: number;
  scaleBarUm: number;
  scaleBarPx: number;
  scaleBarLabel: string;
}

export interface PointPx {
  x: number;
  y: number;
}

export interface CaliperMeasurement {
  id: string;
  label: string;
  p1: PointPx;
  p2: PointPx;
  magnification: MicroscopeMagnification;
  dxUm: number;
  dyUm: number;
  distanceUm: number;
  distanceMm: number;
  angleDeg: number;
}

export interface CrossSectionMetrics {
  topWidthUm: number;
  bottomWidthUm: number;
  depthUm: number;
  plateThicknessUm: number;
  isCutThrough: boolean;
  taperAngleDeg: number;
  hazWidthUm: number;
  roughnessRaUm: number;
  undercutUm: number;
  isotropyRatio: number;
}

const NICE_SCALE_VALUES_UM = [
  1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000,
];

export function formatLengthUmOrMm(um: number): string {
  if (!Number.isFinite(um)) return '0 µm';
  if (Math.abs(um) >= 1000) {
    return `${(um / 1000).toFixed(3)} mm`;
  }
  if (Math.abs(um) >= 10) {
    return `${um.toFixed(1)} µm`;
  }
  return `${um.toFixed(2)} µm`;
}

/**
 * Computes exact optical FOV & µm/px calibration for the virtual microscope at a given zoom.
 * Guaranteed invariant: doubling magnification halves FOV and halves µm/px linearly.
 */
export function computeMicroscopeCalibration(
  magnification: MicroscopeMagnification,
  viewportWidthPx = 480,
  viewportHeightPx = 300
): MicroscopeCalibration {
  const safeW = Math.max(100, viewportWidthPx);
  const safeH = Math.max(80, viewportHeightPx);
  const fovWidthMm = BASE_FOV_WIDTH_MM_AT_10X * (10 / magnification);
  const fovWidthUm = fovWidthMm * 1000;
  const umPerPx = fovWidthUm / safeW;
  const mmPerPx = fovWidthMm / safeW;

  // Target dynamic scale bar visually ~80..120 px wide on viewport
  const targetBarPx = safeW * 0.22;
  const rawBarUm = targetBarPx * umPerPx;
  let scaleBarUm = NICE_SCALE_VALUES_UM[0];
  let bestDiff = Infinity;
  for (const candidate of NICE_SCALE_VALUES_UM) {
    const px = candidate / umPerPx;
    if (px >= 45 && px <= 165) {
      const diff = Math.abs(px - targetBarPx);
      if (diff < bestDiff) {
        bestDiff = diff;
        scaleBarUm = candidate;
      }
    }
  }
  if (!Number.isFinite(bestDiff)) {
    scaleBarUm = Math.max(5, Math.round(rawBarUm));
  }

  const scaleBarPx = Number((scaleBarUm / umPerPx).toFixed(2));
  const scaleBarLabel = scaleBarUm >= 1000 ? `${(scaleBarUm / 1000).toFixed(1)} mm` : `${scaleBarUm} µm`;

  return {
    magnification,
    viewportWidthPx: safeW,
    viewportHeightPx: safeH,
    fovWidthMm: Number(fovWidthMm.toFixed(4)),
    fovWidthUm: Number(fovWidthUm.toFixed(2)),
    umPerPx: Number(umPerPx.toFixed(6)),
    mmPerPx: Number(mmPerPx.toFixed(8)),
    scaleBarUm,
    scaleBarPx,
    scaleBarLabel,
  };
}

/**
 * Converts 2 viewport pixel points into exact physical distance (µm & mm) at active magnification.
 */
export function measureCaliperDistance(
  p1: PointPx,
  p2: PointPx,
  magnification: MicroscopeMagnification,
  viewportWidthPx = 480,
  viewportHeightPx = 300,
  label = 'Đo thủ công'
): CaliperMeasurement {
  const cal = computeMicroscopeCalibration(magnification, viewportWidthPx, viewportHeightPx);
  const dxPx = p2.x - p1.x;
  const dyPx = p2.y - p1.y;
  const dxUm = Number((Math.abs(dxPx) * cal.umPerPx).toFixed(2));
  const dyUm = Number((Math.abs(dyPx) * cal.umPerPx).toFixed(2));
  const distPx = Math.hypot(dxPx, dyPx);
  const distanceUm = Number((distPx * cal.umPerPx).toFixed(2));
  const distanceMm = Number((distanceUm / 1000).toFixed(5));
  const angleDeg = Number((((Math.atan2(dyPx, dxPx) * 180) / Math.PI + 360) % 180).toFixed(1));

  return {
    id: `cal-${Date.now()}-${Math.round(Math.random() * 1e5)}`,
    label,
    p1,
    p2,
    magnification,
    dxUm,
    dyUm,
    distanceUm,
    distanceMm,
    angleDeg,
  };
}

/**
 * Derives 2D Cross-Section groove metrics (taper angle, top/bottom kerf, depth, HAZ, Ra)
 * from quantitative laser simulation results.
 */
export function computeLaserCrossSectionMetrics(
  sim: Pick<
    LaserPhysicsResult,
    | 'kerfWidthMm'
    | 'actualDepthMm'
    | 'targetThicknessMm'
    | 'isCutThrough'
    | 'hazWidthUm'
    | 'surfaceRoughnessRaUm'
    | 'spotDiameterMm'
    | 'focalOffsetMm'
  >
): CrossSectionMetrics {
  const topWidthUm = Math.max(5, sim.kerfWidthMm * 1000);
  const depthUm = Math.max(0, sim.actualDepthMm * 1000);
  const plateThicknessUm = Math.max(10, sim.targetThicknessMm * 1000);

  // Taper depends on aspect ratio + defocus; through cuts preserve wider exit orifice
  const defocusFactor = Math.min(0.28, Math.abs(sim.focalOffsetMm) * 0.04);
  const exitFraction = sim.isCutThrough ? Math.max(0.55, 0.86 - defocusFactor) : Math.max(0.28, 0.62 - defocusFactor);
  const bottomWidthUm = Number((topWidthUm * exitFraction).toFixed(2));

  const taperAngleRad =
    depthUm > 1 ? Math.atan(Math.max(0, (topWidthUm - bottomWidthUm) / 2) / depthUm) : 0;
  const taperAngleDeg = Number(((taperAngleRad * 180) / Math.PI).toFixed(2));

  return {
    topWidthUm: Number(topWidthUm.toFixed(2)),
    bottomWidthUm,
    depthUm: Number(depthUm.toFixed(1)),
    plateThicknessUm: Number(plateThicknessUm.toFixed(1)),
    isCutThrough: sim.isCutThrough,
    taperAngleDeg,
    hazWidthUm: Number(sim.hazWidthUm.toFixed(1)),
    roughnessRaUm: Number(sim.surfaceRoughnessRaUm.toFixed(2)),
    undercutUm: 0,
    isotropyRatio: 0,
  };
}

/**
 * Derives 2D Wet Chemical Etch Cross-Section profile including isotropic lateral undercut.
 */
export function computeWetEtchCrossSectionMetrics(
  etch: EtchSimulationResult,
  plateThicknessMm: number
): CrossSectionMetrics {
  const plateThicknessUm = Math.max(10, plateThicknessMm * 1000);
  const depthUm = Math.min(plateThicknessUm, Math.max(0, etch.verticalDepthUm));
  const undercutUm = Math.max(0, etch.lateralUndercutUm);
  const topWidthUm = Number(Math.max(etch.initialFeatureWidthUm, etch.finalFeatureWidthUm).toFixed(2));
  const bottomWidthUm = Number(Math.max(etch.initialFeatureWidthUm * 0.85, etch.initialFeatureWidthUm + undercutUm * 0.9).toFixed(2));

  const taperAngleRad =
    depthUm > 1 ? Math.atan((undercutUm * 0.45) / depthUm) : 0;

  return {
    topWidthUm,
    bottomWidthUm,
    depthUm: Number(depthUm.toFixed(1)),
    plateThicknessUm: Number(plateThicknessUm.toFixed(1)),
    isCutThrough: depthUm >= plateThicknessUm * 0.99,
    taperAngleDeg: Number(((taperAngleRad * 180) / Math.PI).toFixed(2)),
    hazWidthUm: 0, // Chemical wet etching has zero thermal HAZ
    roughnessRaUm: Number((0.15 + depthUm * 0.002).toFixed(2)),
    undercutUm: Number(undercutUm.toFixed(2)),
    isotropyRatio: etch.isotropyRatio,
  };
}
