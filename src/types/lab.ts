export type MachineId = 'CO2_LASER' | 'UV_LASER' | 'FIBER_LASER' | 'SENSOR_STATION' | 'COATING_STATION';
export type LaserMachineId = 'CO2_LASER' | 'UV_LASER' | 'FIBER_LASER';
export type MaterialCategory = 'Phi kim hữu cơ' | 'Kim loại' | 'Vật liệu vô cơ / Bán dẫn';

export interface MaterialWavelengthAbsorption {
  nm355: number;
  nm532: number;
  nm1064: number;
  nm10600: number;
}

export interface MaterialThermophysicalProps {
  plateThicknessMm: number;
  densityKgM3: number;
  heatCapacityCp: number;
  thermalConductivityWPerMK: number;
  meltingPointC: number;
  vaporizationTempC: number;
  vaporizationEnergyJPerMm3: number;
  ablationThresholdFthJPerCm2: number;
  absorptionByWavelength: MaterialWavelengthAbsorption;
}

export interface MachineCalibrationProfile {
  id: string;
  machineId: LaserMachineId;
  name: string;
  sourceType: string;
  wavelengthNm: number;
  nominalPowerWatts: number;
  powerEfficiencyFactor: number; // 0.50 - 1.00
  mSquared: number;
  focalLengthMm: number;
  workAreaMm: {
    xMax: number;
    yMax: number;
  };
  zStepMinMm: number;
  speedRangeMmS: {
    min: number;
    max: number;
  };
  frequencyRangeKhz: {
    min: number;
    max: number;
  };
  operationMode: 'CW' | 'PULSED';
  defaultPulseWidthNs: number;
  notes?: string;
  isCustom?: boolean;
  updatedAt?: number;
}
export type SecondFloorStationId =
  | 'computer_desk'
  | 'npc_dung'
  | 'lab_sink'
  | 'chemical_rack'
  | 'equipment_rack'
  | `table_${string}`;
export type WallSwitchId = 'aptomat_tube_lights' | 'aptomat_ceiling_lamps';
export type StationId = MachineId | SecondFloorStationId | WallSwitchId;

export type AppMode = 'WALKING' | 'TRANSITIONING' | 'INSPECTING';

/** High-level laboratory workspace mode: direct engineering workstation, guided SOP training, or 3D walkthrough sandbox. */
export type LabWorkspaceMode = 'engineering' | 'training_sop' | 'sandbox';

/** Unified camera perspective mode usable across all workspace modes. */
export type CameraViewMode = 'free' | 'doraemon_fpv' | 'doraemon_tpv';

export interface EngineeringCameraTarget {
  position: [number, number, number];
  lookAt: [number, number, number];
  stationKey?: string;
}

export type InfoTab = 'OVERVIEW' | 'PHYSICS_PRINCIPLE' | 'COMPONENTS' | 'SPECTRUM_MATERIALS' | 'SAFETY';

export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export interface AABBBox {
  id: string;
  name: string;
  min: [number, number, number];
  max: [number, number, number];
}

export interface StationConfig {
  id: MachineId;
  name: string;
  shortName: string;
  category: string;
  wavelength: string;
  accentColor: string;
  position: [number, number, number];
  rotation: [number, number, number];
  inspectCameraPosition: [number, number, number];
  inspectLookAt: [number, number, number];
  collider: AABBBox;
}

export type CoatingFinishId =
  | 'CLEAR_GLOSS'
  | 'MATTE_BLACK'
  | 'CANDY_RED'
  | 'SAFETY_ORANGE'
  | 'TITANIUM_GOLD'
  | 'NEON_CYAN_GLOW'
  | 'NANO_HYDROPHOBIC';

export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH';
export type TargetFps = 30 | 60;

export interface CoatingFinishConfig {
  id: CoatingFinishId;
  name: string;
  category: string;
  color: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  glossUnit: string;
  dryFilmThickness: string;
  cureTimeSec: number;
  description: string;
}

/**
 * Laser micro-machining and engraving operational modes
 */
export type ProcessMode =
  | 'through-cut'
  | 'surface-engrave'
  | 'color-annealing'
  | 'relief-2.5d'
  | 'CUT'
  | 'ENGRAVE';

/**
 * Cleanroom and laser safety personal protective equipment (PPE)
 */
export interface OperatorPPE {
  gogglesWavelength: string;
  gogglesODRating?: number;
  glovesESD: boolean;
  hardhat?: boolean;
  coatCleanroom?: boolean;
}

/**
 * CW-5200 industrial recirculating chiller operational status
 */
export type ChillerStatus = 'normal' | 'overheat';

/**
 * Backwards-compatible mode check helpers
 */
export const isThroughCut = (mode: ProcessMode): boolean =>
  mode === 'through-cut' || mode === 'CUT';

export const isSurfaceEngrave = (mode: ProcessMode): boolean =>
  mode === 'surface-engrave' || mode === 'ENGRAVE';

export interface ProcessedJobInfo {
  machineId: MachineId;
  machineName: string;
  wavelength: string;
  material: string;
  materialName: string;
  designName: string;
  processMode: ProcessMode;
  powerWatts: number;
  speedMmS: number;
  frequencyKhz: number;
  energyDensityJPerMm: number;
  kerfWidthMm: number;
  hazQuality: string;
  actualDepthMm: number;
  targetThicknessMm: number;
  isCutThrough: boolean;
  cutThroughPercentage: number;
  pulseOverlapPercent: number;
  surfaceRoughnessRaUm: number;
  contrastRatioCm: number;
  surfaceFinishDescription: string;
  qualityRating: 'PERFECT' | 'OPTIMAL' | 'ACCEPTABLE' | 'POOR_OVERBURNT' | 'FAILED_UNCUT';
  scientificFeedback: string;
  timestamp: number;
  focalOffsetMm?: number;
  passes?: number;
  fluenceJPerCm2?: number;
  hazWidthUm?: number;
  thermalRiskScore?: number;
  edgeStatus?: 'clean' | 'charring' | 'melting_burr' | 'cracking' | 'insufficient_energy';
  effectivePowerWatts?: number;
  powerEfficiencyFactor?: number;
  calibrationProfileId?: string;
  calibrationProfileName?: string;
}
