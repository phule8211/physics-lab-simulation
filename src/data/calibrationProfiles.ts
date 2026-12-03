import type { LaserMachineId, MachineCalibrationProfile, MachineId } from '../types/lab';

export interface BaselineMachineOptics {
  wavelengthNm: number;
  baseBeamWaistW0Mm: number;
  baseMSquared: number;
  baseFocalLengthMm: number;
  photonEnergyEv: number;
  operationMode: 'CW' | 'PULSED';
  defaultPulseWidthNs: number;
  interactionMechanism: string;
}

/**
 * Factory baseline optical reference constants per laser station.
 * Calibration profiles scale w0 proportional to (f / f_base) * (M^2 / M^2_base)
 * so default factory presets match exact reference optical specs.
 */
export const BASELINE_MACHINE_OPTICS: Record<LaserMachineId, BaselineMachineOptics> = {
  CO2_LASER: {
    wavelengthNm: 10600,
    baseBeamWaistW0Mm: 0.075,
    baseMSquared: 1.2,
    baseFocalLengthMm: 50.8,
    photonEnergyEv: 0.117,
    operationMode: 'CW',
    defaultPulseWidthNs: 0,
    interactionMechanism: 'Kích thích dao động nhiệt phân tử mạnh (Photothermal CW heating & vaporization)',
  },
  FIBER_LASER: {
    wavelengthNm: 1064,
    baseBeamWaistW0Mm: 0.0175,
    baseMSquared: 1.08,
    baseFocalLengthMm: 160,
    photonEnergyEv: 1.165,
    operationMode: 'PULSED',
    defaultPulseWidthNs: 45,
    interactionMechanism: 'Hấp thụ điện tử tự do trong kim loại bằng xung MOPA/Q-Switched (Free-electron plasma & annealing)',
  },
  UV_LASER: {
    wavelengthNm: 355,
    baseBeamWaistW0Mm: 0.0075,
    baseMSquared: 1.15,
    baseFocalLengthMm: 160,
    photonEnergyEv: 3.493,
    operationMode: 'PULSED',
    defaultPulseWidthNs: 15,
    interactionMechanism: 'Quang phân bẻ gãy liên kết hóa học trực tiếp bằng xung tử ngoại DPSS (Photolytic cold ablation, HAZ <= 5 um)',
  },
};

export interface CalibratedOpticsDerived {
  beamWaistRadiusW0Mm: number;
  mSquared: number;
  rayleighLengthZrMm: number;
  wavelengthNm: number;
  operationMode: 'CW' | 'PULSED';
  defaultPulseWidthNs: number;
}

/**
 * Derives focused beam waist w0 and Rayleigh range z_R for a calibrated machine profile.
 * w0(cal) = w0_base * (f / f_base) * (M^2 / M^2_base)
 * z_R(cal) = pi * w0(cal)^2 / (M^2 * lambda_mm)
 */
export function computeCalibratedBeamOptics(
  profile: Pick<
    MachineCalibrationProfile,
    'machineId' | 'focalLengthMm' | 'mSquared' | 'wavelengthNm' | 'operationMode' | 'defaultPulseWidthNs'
  >
): CalibratedOpticsDerived {
  const baseline = BASELINE_MACHINE_OPTICS[profile.machineId] || BASELINE_MACHINE_OPTICS.CO2_LASER;
  const safeMSq = Math.max(1.0, profile.mSquared);
  const safeFocal = Math.max(10, profile.focalLengthMm);
  const safeWavelengthNm = Math.max(100, profile.wavelengthNm || baseline.wavelengthNm);

  const w0 =
    baseline.baseBeamWaistW0Mm *
    (safeFocal / baseline.baseFocalLengthMm) *
    (safeMSq / baseline.baseMSquared);

  const wavelengthMm = safeWavelengthNm * 1e-6;
  const rayleighLengthZrMm = (Math.PI * w0 * w0) / (safeMSq * wavelengthMm);

  return {
    beamWaistRadiusW0Mm: Number(w0.toFixed(6)),
    mSquared: Number(safeMSq.toFixed(3)),
    rayleighLengthZrMm: Number(rayleighLengthZrMm.toFixed(4)),
    wavelengthNm: safeWavelengthNm,
    operationMode: profile.operationMode,
    defaultPulseWidthNs: profile.operationMode === 'CW' ? 0 : Math.max(1, profile.defaultPulseWidthNs),
  };
}

export const BUILTIN_CALIBRATION_PROFILES: readonly MachineCalibrationProfile[] = [
  // ======================== CO2_LASER ========================
  {
    id: 'co2_lab_standard',
    machineId: 'CO2_LASER',
    name: 'CO₂ Chuẩn Lab (100W · f=50.8mm · 100%)',
    sourceType: 'RF / Lab Reference CO₂',
    wavelengthNm: 10600,
    nominalPowerWatts: 100,
    powerEfficiencyFactor: 1.0,
    mSquared: 1.2,
    focalLengthMm: 50.8,
    workAreaMm: { xMax: 600, yMax: 400 },
    zStepMinMm: 0.1,
    speedRangeMmS: { min: 5, max: 800 },
    frequencyRangeKhz: { min: 5, max: 100 },
    operationMode: 'CW',
    defaultPulseWidthNs: 0,
    notes: 'Hồ sơ tham chiếu chuẩn phòng thí nghiệm (hiệu suất 100%, thấu kính ZnSe 2.0 inch).',
  },
  {
    id: 'co2_60w_glass_aged15',
    machineId: 'CO2_LASER',
    name: 'CO₂ 60W Ống Thủy Tinh (Suy hao 15%)',
    sourceType: 'Glass DC Tube (1200mm)',
    wavelengthNm: 10600,
    nominalPowerWatts: 60,
    powerEfficiencyFactor: 0.85,
    mSquared: 1.35,
    focalLengthMm: 63.5,
    workAreaMm: { xMax: 600, yMax: 400 },
    zStepMinMm: 0.2,
    speedRangeMmS: { min: 5, max: 500 },
    frequencyRangeKhz: { min: 5, max: 50 },
    operationMode: 'CW',
    defaultPulseWidthNs: 0,
    notes: 'Ống thủy tinh RECI W1 60W sau ~1,800 giờ sử dụng (suy hao 15% -> P_eff max = 51W, lens 2.5").',
  },
  {
    id: 'co2_130w_rf_metal',
    machineId: 'CO2_LASER',
    name: 'CO₂ 130W Ống Kim Loại RF (High-Speed)',
    sourceType: 'Metal RF Sealed Tube',
    wavelengthNm: 10600,
    nominalPowerWatts: 130,
    powerEfficiencyFactor: 0.96,
    mSquared: 1.1,
    focalLengthMm: 50.8,
    workAreaMm: { xMax: 900, yMax: 600 },
    zStepMinMm: 0.05,
    speedRangeMmS: { min: 10, max: 1200 },
    frequencyRangeKhz: { min: 5, max: 150 },
    operationMode: 'CW',
    defaultPulseWidthNs: 0,
    notes: 'Nguồn RF chùm tia M² = 1.1 sắc nét, bàn cắt khổ rộng 900×600mm.',
  },

  // ======================== UV_LASER ========================
  {
    id: 'uv_lab_standard',
    machineId: 'UV_LASER',
    name: 'UV 15W Chuẩn Lab (F-Theta 160mm · 100%)',
    sourceType: 'UV DPSS 355nm Reference',
    wavelengthNm: 355,
    nominalPowerWatts: 15,
    powerEfficiencyFactor: 1.0,
    mSquared: 1.15,
    focalLengthMm: 160,
    workAreaMm: { xMax: 110, yMax: 110 },
    zStepMinMm: 0.05,
    speedRangeMmS: { min: 5, max: 2000 },
    frequencyRangeKhz: { min: 10, max: 200 },
    operationMode: 'PULSED',
    defaultPulseWidthNs: 15,
    notes: 'Hồ sơ tham chiếu UV chuẩn phòng lab (F-Theta f=160mm, vùng quét 110×110mm).',
  },
  {
    id: 'uv_5w_ftheta_110',
    machineId: 'UV_LASER',
    name: 'UV 5W DPSS (F-Theta 110×110mm · 92%)',
    sourceType: 'Inngu / JPT Seal 5W UV DPSS',
    wavelengthNm: 355,
    nominalPowerWatts: 5,
    powerEfficiencyFactor: 0.92,
    mSquared: 1.15,
    focalLengthMm: 160,
    workAreaMm: { xMax: 110, yMax: 110 },
    zStepMinMm: 0.02,
    speedRangeMmS: { min: 5, max: 3000 },
    frequencyRangeKhz: { min: 20, max: 150 },
    operationMode: 'PULSED',
    defaultPulseWidthNs: 15,
    notes: 'Cấu hình UV 5W công nghiệp thực tế với thấu kính trường phẳng 110×110mm (suy hao tinh thể LBO 8%).',
  },
  {
    id: 'uv_10w_micro_telecentric',
    machineId: 'UV_LASER',
    name: 'UV 10W Vi Mạch Telecentric (70×70mm)',
    sourceType: 'Ultra-Fine UV Telecentric',
    wavelengthNm: 355,
    nominalPowerWatts: 10,
    powerEfficiencyFactor: 0.95,
    mSquared: 1.08,
    focalLengthMm: 100,
    workAreaMm: { xMax: 70, yMax: 70 },
    zStepMinMm: 0.01,
    speedRangeMmS: { min: 5, max: 2500 },
    frequencyRangeKhz: { min: 30, max: 200 },
    operationMode: 'PULSED',
    defaultPulseWidthNs: 12,
    notes: 'Thấu kính telecentric f=100mm cho điểm hội tụ siêu mịn < 10 µm trên wafer/PCB.',
  },

  // ======================== FIBER_LASER ========================
  {
    id: 'fiber_lab_standard',
    machineId: 'FIBER_LASER',
    name: 'Fiber 50W Chuẩn Lab (f=160mm · 100%)',
    sourceType: 'Ytterbium Fiber Reference',
    wavelengthNm: 1064,
    nominalPowerWatts: 50,
    powerEfficiencyFactor: 1.0,
    mSquared: 1.08,
    focalLengthMm: 160,
    workAreaMm: { xMax: 110, yMax: 110 },
    zStepMinMm: 0.05,
    speedRangeMmS: { min: 5, max: 5000 },
    frequencyRangeKhz: { min: 20, max: 500 },
    operationMode: 'PULSED',
    defaultPulseWidthNs: 45,
    notes: 'Hồ sơ chuẩn Fiber 50W tham chiếu phòng lab.',
  },
  {
    id: 'fiber_30w_mopa',
    machineId: 'FIBER_LASER',
    name: 'Fiber 30W MOPA (Màu Inox · 110×110mm)',
    sourceType: 'JPT M7 30W MOPA (2–500ns)',
    wavelengthNm: 1064,
    nominalPowerWatts: 30,
    powerEfficiencyFactor: 0.94,
    mSquared: 1.15,
    focalLengthMm: 160,
    workAreaMm: { xMax: 110, yMax: 110 },
    zStepMinMm: 0.05,
    speedRangeMmS: { min: 10, max: 7000 },
    frequencyRangeKhz: { min: 1, max: 2000 },
    operationMode: 'PULSED',
    defaultPulseWidthNs: 60,
    notes: 'Nguồn Fiber MOPA 30W dải tần 1–2000 kHz chuyên ủ màu giao thoa oxit trên Inox & Nhôm đen.',
  },
  {
    id: 'fiber_100w_deep_metal',
    machineId: 'FIBER_LASER',
    name: 'Fiber 100W Khắc Sâu (F-Theta 200×200mm)',
    sourceType: 'Raycus 100W Q-Switched',
    wavelengthNm: 1064,
    nominalPowerWatts: 100,
    powerEfficiencyFactor: 0.92,
    mSquared: 1.3,
    focalLengthMm: 254,
    workAreaMm: { xMax: 200, yMax: 200 },
    zStepMinMm: 0.1,
    speedRangeMmS: { min: 5, max: 4000 },
    frequencyRangeKhz: { min: 20, max: 400 },
    operationMode: 'PULSED',
    defaultPulseWidthNs: 100,
    notes: 'Fiber 100W công suất cao trường quét 200×200mm cho khắc sâu khuôn thép & cắt kim loại mỏng.',
  },
];

export const DEFAULT_CALIBRATION_PROFILE_IDS: Record<LaserMachineId, string> = {
  CO2_LASER: 'co2_lab_standard',
  UV_LASER: 'uv_lab_standard',
  FIBER_LASER: 'fiber_lab_standard',
};

export function isLaserMachineId(id: MachineId): id is LaserMachineId {
  return id === 'CO2_LASER' || id === 'UV_LASER' || id === 'FIBER_LASER';
}

export function resolveCalibrationProfile(
  machineId: MachineId,
  activeProfileIds: Record<string, string>,
  customProfiles: MachineCalibrationProfile[]
): MachineCalibrationProfile {
  const laserId: LaserMachineId = isLaserMachineId(machineId) ? machineId : 'CO2_LASER';
  const targetId = activeProfileIds[laserId] || DEFAULT_CALIBRATION_PROFILE_IDS[laserId];

  const allProfiles = [...BUILTIN_CALIBRATION_PROFILES, ...customProfiles];
  const exact = allProfiles.find((p) => p.id === targetId && p.machineId === laserId);
  if (exact) return exact;

  const machineDefault = allProfiles.find(
    (p) => p.id === DEFAULT_CALIBRATION_PROFILE_IDS[laserId]
  );
  return machineDefault || BUILTIN_CALIBRATION_PROFILES[0];
}
